import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Loader2, CheckCircle2 } from 'lucide-react';
import { useOrganization } from '../lib/context';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  isError?: boolean;
}

interface ConsultationState {
  messages: Message[];
  sessionId: string | null;
  phase: 'connecting' | 'greeting' | 'chatting' | 'complete';
  extractedData: any;
}

interface AIConsultationStepProps {
  receptionistName: string;
  agentType?: 'receptionist' | 'custom';
  onComplete: (extractedData: any, sessionId: string | null) => void;
  onSkip?: () => void;
  // State persistence props
  initialState?: ConsultationState;
  onStateChange?: (state: ConsultationState) => void;
}

export function AIConsultationStep({ 
  receptionistName, 
  agentType = 'receptionist',
  onComplete: _onComplete,
  onSkip: _onSkip,
  initialState,
  onStateChange
}: AIConsultationStepProps) {
  // Note: _onComplete and _onSkip are kept for API compatibility but state changes are handled via onStateChange
  const { organization } = useOrganization();
  
  // Use initial state if provided (resuming session), otherwise start fresh
  const hasInitialState = initialState && initialState.messages.length > 0;
  
  const [phase, setPhase] = useState<'connecting' | 'greeting' | 'chatting' | 'complete'>(
    hasInitialState ? initialState.phase : 'connecting'
  );
  const [messages, setMessages] = useState<Message[]>(
    hasInitialState ? initialState.messages : []
  );
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(
    hasInitialState ? initialState.sessionId : null
  );
  const [extractedData, setExtractedData] = useState<any>(
    hasInitialState ? initialState.extractedData : null
  );
  const [streamingContent, setStreamingContent] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  
  // Notify parent of state changes for persistence
  // Use a ref to avoid onStateChange in dependency array (prevents infinite loops)
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;
  
  useEffect(() => {
    if (onStateChangeRef.current) {
      onStateChangeRef.current({
        messages,
        sessionId,
        phase,
        extractedData
      });
    }
  }, [messages, sessionId, phase, extractedData]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingContent]);

  const getPersonalizedGreeting = () => {
    const orgName = organization?.name || 'your business';
    if (agentType === 'custom') {
      return `Hi there! I'm excited to help you create a custom AI agent named **${receptionistName}** for ${orgName}. Custom agents are tailored specifically to your unique needs.\n\nLet's start with the big picture: What kind of tasks or conversations do you envision ${receptionistName} handling for you?`;
    }
    return `Hello! I'm here to help you set up **${receptionistName}** as your AI receptionist for ${orgName}. I'll ask a few questions to understand exactly what you need.\n\nFirst off, tell me a bit about your business - what type of company do you run?`;
  };

  useEffect(() => {
    // Skip initialization animations if we have restored state
    if (hasInitialState) {
      // Just focus the input if we're in chatting mode
      if (initialState.phase === 'chatting' || initialState.phase === 'complete') {
        setTimeout(() => {
          inputRef.current?.focus();
        }, 100);
      }
      return;
    }
    
    const timer1 = setTimeout(() => {
      setPhase('greeting');
    }, 2000);

    const timer2 = setTimeout(() => {
      setIsTyping(true);
    }, 2500);

    const timer3 = setTimeout(() => {
      setIsTyping(false);
      const greeting = getPersonalizedGreeting();
      setMessages([{
        role: 'assistant',
        content: greeting,
        timestamp: new Date().toISOString()
      }]);
      setPhase('chatting');
      
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }, 4000);

    initSession();

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, []);

  const initSession = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/agents/intake/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || ''
        },
        body: JSON.stringify({
          agent_type: agentType,
          organization_name: organization?.name
        })
      });

      if (response.ok) {
        const data = await response.json();
        setSessionId(data.session_id);
      }
    } catch (error) {
      console.error('Failed to init session:', error);
    }
  };

  const sendMessage = useCallback(async () => {
    if (!inputValue.trim() || isTyping || !sessionId) return;

    const userMessage = inputValue.trim();
    setInputValue('');
    
    setMessages(prev => [...prev, {
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    }]);

    setIsTyping(true);
    setStreamingContent('');

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/agents/intake/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || ''
        },
        body: JSON.stringify({
          session_id: sessionId,
          message: userMessage,
          agent_type: agentType
        })
      });

      if (!response.ok) throw new Error('Failed to send message');

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let accumulated = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6));
                if (data.type === 'content') {
                  accumulated = data.accumulated || accumulated + (data.content || '');
                  setStreamingContent(accumulated);
                } else if (data.type === 'complete') {
                  if (data.isComplete && data.extractedData) {
                    setExtractedData(data.extractedData);
                    setPhase('complete');
                  }
                }
              } catch (e) {
              }
            }
          }
        }
      }

      setMessages(prev => [...prev, {
        role: 'assistant',
        content: accumulated,
        timestamp: new Date().toISOString()
      }]);
      setStreamingContent('');
      setIsTyping(false);
      
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);

    } catch (error) {
      console.error('Error sending message:', error);
      setIsTyping(false);
      setStreamingContent('');
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: "This system is currently down. Please try again later.",
        timestamp: new Date().toISOString(),
        isError: true
      }]);
      
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [inputValue, isTyping, sessionId, agentType, organization?.id]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const formatMessage = (content: string) => {
    return content.replace(/\*\*(.*?)\*\*/g, '<strong class="text-blue-300">$1</strong>');
  };

  return (
    <div className="h-full flex flex-col relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl animate-pulse" 
             style={{ animationDelay: '1s' }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px]">
          {[...Array(20)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-1 h-1 bg-blue-400/30 rounded-full"
              initial={{ 
                x: Math.random() * 600, 
                y: Math.random() * 600,
                opacity: 0 
              }}
              animate={{ 
                y: [null, Math.random() * -100],
                opacity: [0, 0.6, 0]
              }}
              transition={{ 
                duration: 3 + Math.random() * 2,
                repeat: Infinity,
                delay: Math.random() * 2
              }}
            />
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {phase === 'connecting' && (
          <motion.div
            key="connecting"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex-1 min-h-[400px] grid place-items-center translate-y-8"
          >
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ 
                scale: [0, 1.2, 1],
                opacity: 1
              }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              className="relative w-24 h-24 mt-8"
            >
              <motion.div
                className="absolute inset-0 rounded-full bg-gradient-to-br from-orange-500/20 to-amber-500/20"
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.div
                className="absolute inset-2 rounded-full bg-gradient-to-br from-orange-500/30 to-amber-500/30"
                animate={{ scale: [1, 1.15, 1] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
              />
              <motion.div
                animate={{ 
                  boxShadow: ['0 0 30px 8px rgba(249, 115, 22, 0.6)', '0 0 50px 15px rgba(249, 115, 22, 0.3)', '0 0 30px 8px rgba(249, 115, 22, 0.6)']
                }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                className="absolute inset-4 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-amber-500 
                          shadow-2xl shadow-orange-500/50"
              />
              {[0, 1, 2].map((i) => (
                <motion.div
                  key={i}
                  className="absolute w-2 h-2 bg-orange-300 rounded-full"
                  style={{ 
                    left: '50%', 
                    top: '50%',
                    marginLeft: -4,
                    marginTop: -4
                  }}
                  animate={{
                    x: [0, Math.cos((i * 120) * Math.PI / 180) * 40, 0],
                    y: [0, Math.sin((i * 120) * Math.PI / 180) * 40, 0],
                    opacity: [0.3, 1, 0.3]
                  }}
                  transition={{
                    duration: 3,
                    repeat: Infinity,
                    delay: i * 0.5,
                    ease: "easeInOut"
                  }}
                />
              ))}
              <motion.div
                className="absolute -inset-4 border-2 border-orange-400/20 rounded-full"
                animate={{ scale: [1, 1.3, 1], opacity: [0.5, 0, 0.5] }}
                transition={{ duration: 2, repeat: Infinity }}
              />
              <motion.div
                className="absolute -inset-8 border border-amber-400/10 rounded-full"
                animate={{ scale: [1, 1.4, 1], opacity: [0.3, 0, 0.3] }}
                transition={{ duration: 2, repeat: Infinity, delay: 0.5 }}
              />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="mt-8 text-center"
            >
              <h3 className="text-xl font-semibold text-white mb-2">
                Connecting you with your AI consultant...
              </h3>
              <p className="text-slate-400 text-sm">
                Preparing a personalized experience for <span className="text-orange-400 font-medium">{receptionistName}</span>
              </p>
              <div className="flex items-center justify-center gap-1 mt-4">
                <motion.div
                  className="w-2 h-2 bg-orange-400 rounded-full"
                  animate={{ scale: [1, 1.5, 1] }}
                  transition={{ duration: 0.6, repeat: Infinity, delay: 0 }}
                />
                <motion.div
                  className="w-2 h-2 bg-orange-400 rounded-full"
                  animate={{ scale: [1, 1.5, 1] }}
                  transition={{ duration: 0.6, repeat: Infinity, delay: 0.2 }}
                />
                <motion.div
                  className="w-2 h-2 bg-orange-400 rounded-full"
                  animate={{ scale: [1, 1.5, 1] }}
                  transition={{ duration: 0.6, repeat: Infinity, delay: 0.4 }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}

        {(phase === 'greeting' || phase === 'chatting' || phase === 'complete') && (
          <motion.div
            key="chat"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex-1 flex flex-col min-h-0"
          >
            <div className="px-6 py-4 border-b border-slate-700/50 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="relative w-12 h-12">
                  <motion.div
                    className="absolute inset-0 rounded-full bg-gradient-to-br from-orange-500/30 to-amber-500/30"
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <motion.div
                    className="absolute inset-1 rounded-full bg-gradient-to-br from-orange-500/40 to-amber-500/40"
                    animate={{ scale: [1, 1.15, 1] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
                  />
                  <motion.div
                    animate={{ 
                      boxShadow: ['0 0 15px 3px rgba(249, 115, 22, 0.5)', '0 0 25px 6px rgba(249, 115, 22, 0.3)', '0 0 15px 3px rgba(249, 115, 22, 0.5)']
                    }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute inset-2 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-amber-500 
                             flex items-center justify-center shadow-lg shadow-orange-500/40"
                  />
                  {[0, 1, 2].map((i) => (
                    <motion.div
                      key={i}
                      className="absolute w-1.5 h-1.5 bg-orange-300 rounded-full"
                      style={{ 
                        left: '50%', 
                        top: '50%',
                        marginLeft: -3,
                        marginTop: -3
                      }}
                      animate={{
                        x: [0, Math.cos((i * 120) * Math.PI / 180) * 20, 0],
                        y: [0, Math.sin((i * 120) * Math.PI / 180) * 20, 0],
                        opacity: [0.4, 1, 0.4]
                      }}
                      transition={{
                        duration: 2.5,
                        repeat: Infinity,
                        delay: i * 0.3,
                        ease: "easeInOut"
                      }}
                    />
                  ))}
                </div>
                <div>
                  <h3 className="text-white font-medium">AI Consultant</h3>
                  <p className="text-xs text-slate-400">
                    {isTyping ? 'Typing...' : 'Online'}
                  </p>
                </div>
                {phase === 'complete' && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="ml-auto flex items-center gap-2 text-emerald-400 text-sm"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Consultation Complete</span>
                  </motion.div>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 min-h-0">
              <AnimatePresence>
                {messages.map((message, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.3 }}
                    className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                        message.role === 'user'
                          ? 'bg-blue-600 text-white rounded-br-sm'
                          : message.isError
                            ? 'bg-red-900/60 text-red-200 rounded-bl-sm backdrop-blur-sm border border-red-500/50'
                            : 'bg-slate-700/60 text-slate-100 rounded-bl-sm backdrop-blur-sm border border-slate-600/30'
                      }`}
                    >
                      <p 
                        className={`text-sm leading-relaxed whitespace-pre-wrap ${message.isError ? 'text-red-200' : ''}`}
                        dangerouslySetInnerHTML={{ __html: formatMessage(message.content) }}
                      />
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>

              {streamingContent && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-start"
                >
                  <div className="max-w-[80%] px-4 py-3 rounded-2xl bg-slate-700/60 text-slate-100 
                                rounded-bl-sm backdrop-blur-sm border border-slate-600/30">
                    <p 
                      className="text-sm leading-relaxed whitespace-pre-wrap"
                      dangerouslySetInnerHTML={{ __html: formatMessage(streamingContent) }}
                    />
                    <span className="inline-block w-2 h-4 bg-blue-400 animate-pulse ml-1" />
                  </div>
                </motion.div>
              )}

              {isTyping && !streamingContent && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-start"
                >
                  <div className="px-4 py-3 rounded-2xl bg-slate-700/60 rounded-bl-sm 
                                backdrop-blur-sm border border-slate-600/30">
                    <div className="flex items-center gap-1">
                      <motion.div
                        className="w-2 h-2 bg-slate-400 rounded-full"
                        animate={{ opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 1, repeat: Infinity, delay: 0 }}
                      />
                      <motion.div
                        className="w-2 h-2 bg-slate-400 rounded-full"
                        animate={{ opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 1, repeat: Infinity, delay: 0.2 }}
                      />
                      <motion.div
                        className="w-2 h-2 bg-slate-400 rounded-full"
                        animate={{ opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 1, repeat: Infinity, delay: 0.4 }}
                      />
                    </div>
                  </div>
                </motion.div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="px-6 py-4 border-t border-slate-700/50 flex-shrink-0">
              {phase === 'complete' ? (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="w-full py-3 bg-slate-700/50 border border-emerald-500/30 
                           rounded-xl flex items-center justify-center gap-2 text-emerald-400"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="font-medium">Consultation complete - click Next to continue</span>
                </motion.div>
              ) : (
                <div className="flex items-center gap-3">
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={isTyping || phase !== 'chatting' || !sessionId}
                    placeholder={!sessionId ? "Connecting..." : "Type your message..."}
                    className="flex-1 bg-slate-700/50 border border-slate-600/50 rounded-xl px-4 py-3
                             text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 
                             focus:ring-blue-500/50 focus:border-blue-500/50 transition-all
                             disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={sendMessage}
                    disabled={!inputValue.trim() || isTyping || phase !== 'chatting' || !sessionId}
                    className="p-3 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-xl
                             text-white shadow-lg shadow-blue-500/25 disabled:opacity-50 
                             disabled:cursor-not-allowed hover:shadow-blue-500/40 transition-shadow"
                  >
                    {isTyping ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Send className="w-5 h-5" />
                    )}
                  </motion.button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
