import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Send, 
  Bot, 
  User, 
  Sparkles, 
  Loader2,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { useOrganization } from '../lib/context';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface AgentIntakeChatModalProps {
  agentType: 'receptionist' | 'custom';
  onClose: () => void;
  onComplete: (intakeData: any) => void;
}

export function AgentIntakeChatModal({ agentType, onClose, onComplete }: AgentIntakeChatModalProps) {
  const { organization } = useOrganization();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isComplete, setIsComplete] = useState(false);
  const [intakeSummary, setIntakeSummary] = useState<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingContent]);

  useEffect(() => {
    initializeChat();
  }, []);

  const initializeChat = async () => {
    try {
      setIsLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/agents/intake/start`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization?.id || ''
          },
          body: JSON.stringify({
            agent_type: agentType,
            organization_name: organization?.name || ''
          })
        }
      );

      if (!response.ok) {
        throw new Error('Failed to start intake session');
      }

      const data = await response.json();
      setSessionId(data.session_id);
      
      if (data.initial_message) {
        setMessages([{
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.initial_message,
          timestamp: new Date()
        }]);
      }
    } catch (error) {
      console.error('Error initializing chat:', error);
      setMessages([{
        id: crypto.randomUUID(),
        role: 'assistant',
        content: agentType === 'custom' 
          ? "Hi! I'm excited to help you create a custom AI agent. Let's start with the basics - what type of business do you run, and what would you like your AI agent to help with?"
          : "Hello! I'm here to help you set up your AI receptionist. Could you start by telling me a bit about your business and what kind of calls you typically receive?",
        timestamp: new Date()
      }]);
      setSessionId('local-' + crypto.randomUUID());
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const sendMessage = async () => {
    if (!inputValue.trim() || isLoading || isStreaming) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: inputValue.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsStreaming(true);
    setStreamingContent('');

    try {
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/agents/intake/message`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization?.id || ''
          },
          body: JSON.stringify({
            session_id: sessionId,
            message: userMessage.content,
            agent_type: agentType
          })
        }
      );

      if (!response.ok) {
        throw new Error('Failed to send message');
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullContent = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              if (data === '[DONE]') {
                continue;
              }
              try {
                const parsed = JSON.parse(data);
                if (parsed.content) {
                  fullContent += parsed.content;
                  setStreamingContent(fullContent);
                }
                if (parsed.is_complete) {
                  setIsComplete(true);
                  setIntakeSummary(parsed.summary);
                }
              } catch (e) {
                if (data.trim() && data !== '[DONE]') {
                  fullContent += data;
                  setStreamingContent(fullContent);
                }
              }
            }
          }
        }
      }

      if (fullContent) {
        setMessages(prev => [...prev, {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: fullContent,
          timestamp: new Date()
        }]);
      }
    } catch (error) {
      console.error('Error sending message:', error);
      setMessages(prev => [...prev, {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: "I apologize, but I encountered an issue. Could you please try again?",
        timestamp: new Date()
      }]);
    } finally {
      setIsStreaming(false);
      setStreamingContent('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleProceed = () => {
    onComplete({
      session_id: sessionId,
      messages: messages,
      summary: intakeSummary,
      agent_type: agentType
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="w-full max-w-2xl bg-slate-900 rounded-3xl border border-slate-700/50 
                 shadow-2xl overflow-hidden flex flex-col"
        style={{ maxHeight: '85vh' }}
      >
        {/* Header */}
        <div className={`px-6 py-4 border-b border-slate-700/50 flex items-center justify-between
                      ${agentType === 'custom' ? 'bg-gradient-to-r from-amber-900/30 to-orange-900/20' : 'bg-gradient-to-r from-indigo-900/30 to-purple-900/20'}`}>
          <div className="flex items-center gap-3">
            <motion.div
              animate={{ rotate: [0, 5, -5, 0] }}
              transition={{ duration: 3, repeat: Infinity }}
              className={`w-10 h-10 rounded-xl flex items-center justify-center
                        ${agentType === 'custom' ? 'bg-gradient-to-br from-amber-500 to-orange-600' : 'bg-gradient-to-br from-indigo-500 to-purple-600'}`}
            >
              {agentType === 'custom' ? (
                <Sparkles className="w-5 h-5 text-white" />
              ) : (
                <Bot className="w-5 h-5 text-white" />
              )}
            </motion.div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                {agentType === 'custom' ? 'Custom Agent Setup' : 'Receptionist Setup'}
              </h2>
              <p className="text-sm text-slate-400">Tell us about your needs</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {isLoading && messages.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <div className="flex items-center gap-3 text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Starting conversation...</span>
              </div>
            </div>
          ) : (
            <>
              <AnimatePresence>
                {messages.map((message) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {message.role === 'assistant' && (
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0
                                    ${agentType === 'custom' ? 'bg-amber-500/20' : 'bg-indigo-500/20'}`}>
                        {agentType === 'custom' ? (
                          <Sparkles className="w-4 h-4 text-amber-400" />
                        ) : (
                          <Bot className="w-4 h-4 text-indigo-400" />
                        )}
                      </div>
                    )}
                    <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                      message.role === 'user'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-200 border border-slate-700/50'
                    }`}>
                      <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    </div>
                    {message.role === 'user' && (
                      <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center flex-shrink-0">
                        <User className="w-4 h-4 text-indigo-400" />
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>

              {/* Streaming message */}
              {isStreaming && streamingContent && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex gap-3 justify-start"
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0
                                ${agentType === 'custom' ? 'bg-amber-500/20' : 'bg-indigo-500/20'}`}>
                    {agentType === 'custom' ? (
                      <Sparkles className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Bot className="w-4 h-4 text-indigo-400" />
                    )}
                  </div>
                  <div className="max-w-[80%] rounded-2xl px-4 py-3 bg-slate-800 text-slate-200 border border-slate-700/50">
                    <p className="text-sm whitespace-pre-wrap">{streamingContent}</p>
                    <motion.span
                      animate={{ opacity: [0, 1, 0] }}
                      transition={{ duration: 0.8, repeat: Infinity }}
                      className="inline-block w-2 h-4 bg-slate-400 ml-1"
                    />
                  </div>
                </motion.div>
              )}

              {/* Typing indicator */}
              {isStreaming && !streamingContent && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex gap-3 justify-start"
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center
                                ${agentType === 'custom' ? 'bg-amber-500/20' : 'bg-indigo-500/20'}`}>
                    {agentType === 'custom' ? (
                      <Sparkles className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Bot className="w-4 h-4 text-indigo-400" />
                    )}
                  </div>
                  <div className="bg-slate-800 rounded-2xl px-4 py-3 border border-slate-700/50">
                    <div className="flex gap-1">
                      {[0, 1, 2].map((i) => (
                        <motion.div
                          key={i}
                          className="w-2 h-2 bg-slate-500 rounded-full"
                          animate={{ y: [0, -5, 0] }}
                          transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}
                        />
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Completion Banner */}
        {isComplete && intakeSummary && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-6 mb-4 p-4 bg-emerald-900/30 border border-emerald-500/30 rounded-xl"
          >
            <div className="flex items-center gap-3 mb-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span className="text-emerald-400 font-medium">Information Collected!</span>
            </div>
            <p className="text-slate-300 text-sm mb-3">
              We have all the details we need. Ready to proceed with your {agentType === 'custom' ? 'custom agent' : 'receptionist'} setup?
            </p>
            <motion.button
              onClick={handleProceed}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={`w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold
                        ${agentType === 'custom' 
                          ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white' 
                          : 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white'}`}
            >
              Continue to Setup
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </motion.div>
        )}

        {/* Input */}
        <div className="px-6 py-4 border-t border-slate-700/50 bg-slate-800/50">
          <div className="flex items-center gap-3">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Type your message..."
              disabled={isLoading || isStreaming}
              className="flex-1 bg-slate-700/50 border border-slate-600/50 rounded-xl px-4 py-3 
                       text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500/50
                       disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <motion.button
              onClick={sendMessage}
              disabled={!inputValue.trim() || isLoading || isStreaming}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={`p-3 rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed
                        ${agentType === 'custom' 
                          ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white' 
                          : 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white'}`}
            >
              {isStreaming ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
