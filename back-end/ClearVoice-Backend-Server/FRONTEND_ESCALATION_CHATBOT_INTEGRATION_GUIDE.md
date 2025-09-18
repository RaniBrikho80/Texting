# Escalation Chatbot Integration Guide
## Recreating Your Proven Chatbot Experience in the Receptionist Dashboard

## Overview

This guide provides step-by-step instructions for recreating the high-quality chatbot experience from your main website project into the receptionist creation dashboard. We'll port all the proven patterns that make your existing chatbot visually amazing and seamless.

## 🎯 Goal: Port Your Proven Chatbot Patterns

Recreate the same exceptional chatbot experience from your main website into the receptionist dashboard, specifically for the escalation phrase setup wizard.

## 🏗️ Component Architecture: Based on Your Proven Implementation

### 1. Core Components to Recreate

Based on your existing implementation, you'll need to create these components in your receptionist dashboard project:

#### **TypewriterText Component**
```tsx
// src/components/ui/TypewriterText.tsx
import React, { useState, useEffect } from 'react';

interface TypewriterTextProps {
  text: string;
  speed?: number;
  onComplete?: () => void;
}

export const TypewriterText: React.FC<TypewriterTextProps> = ({ 
  text, 
  speed = 30, 
  onComplete 
}) => {
  const [displayText, setDisplayText] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (currentIndex < text.length) {
      const timeout = setTimeout(() => {
        setDisplayText(prev => prev + text[currentIndex]);
        setCurrentIndex(prev => prev + 1);
      }, speed);
      return () => clearTimeout(timeout);
    } else if (onComplete) {
      onComplete();
    }
  }, [currentIndex, text, speed, onComplete]);

  return (
    <span>
      {displayText}
      {currentIndex < text.length && (
        <span className="animate-pulse">|</span>
      )}
    </span>
  );
};
```

#### **Chat Store (Zustand)**
```tsx
// src/store/escalation-chat.store.ts
import { create } from 'zustand';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

interface StreamingState {
  isStreaming: boolean;
  content: string;
  messageId: string | null;
}

interface ConnectionStatus {
  isConnected: boolean;
  error?: string;
}

interface EscalationChatStore {
  messages: Message[];
  streamingState: StreamingState;
  connectionStatus: ConnectionStatus;
  isInitialized: boolean;
  escalationSummary: any | null;
  isFinalized: boolean;
  
  // Actions
  addMessage: (message: Omit<Message, 'id' | 'timestamp'>) => void;
  updateStreamingState: (state: Partial<StreamingState>) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setInitialized: (initialized: boolean) => void;
  finalizeEscalation: (summary: any) => void;
  resetChat: () => void;
}

export const useEscalationChatStore = create<EscalationChatStore>((set, get) => ({
  messages: [],
  streamingState: {
    isStreaming: false,
    content: '',
    messageId: null
  },
  connectionStatus: {
    isConnected: false
  },
  isInitialized: false,
  escalationSummary: null,
  isFinalized: false,

  addMessage: (message) => {
    const newMessage: Message = {
      ...message,
      id: `msg_${Date.now()}_${Math.random()}`,
      timestamp: new Date()
    };
    set(state => ({
      messages: [...state.messages, newMessage]
    }));
  },

  updateStreamingState: (newState) => {
    set(state => ({
      streamingState: { ...state.streamingState, ...newState }
    }));
  },

  setConnectionStatus: (status) => {
    set({ connectionStatus: status });
  },

  setInitialized: (initialized) => {
    set({ isInitialized: initialized });
  },

  finalizeEscalation: (summary) => {
    set({ 
      escalationSummary: summary,
      isFinalized: true,
      streamingState: { isStreaming: false, content: '', messageId: null }
    });
  },

  resetChat: () => {
    set({
      messages: [],
      streamingState: { isStreaming: false, content: '', messageId: null },
      isInitialized: false,
      escalationSummary: null,
      isFinalized: false
    });
  }
}));
```

#### **Socket Communication Layer**
```tsx
// src/lib/escalation-socket.ts
import { io, Socket } from 'socket.io-client';
import { useEscalationChatStore } from '../store/escalation-chat.store';

class EscalationChatClient {
  private socket: Socket | null = null;
  private sessionId: string | null = null;

  connect() {
    this.socket = io(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000', {
      transports: ['websocket']
    });

    this.setupEventListeners();
  }

  private setupEventListeners() {
    if (!this.socket) return;

    this.socket.on('connected', () => {
      useEscalationChatStore.getState().setConnectionStatus({ isConnected: true });
    });

    this.socket.on('message_added', (data) => {
      const { addMessage } = useEscalationChatStore.getState();
      addMessage({
        role: data.role,
        content: data.content
      });
    });

    this.socket.on('stream_chunk', (data) => {
      const { updateStreamingState } = useEscalationChatStore.getState();
      updateStreamingState({
        isStreaming: true,
        content: data.content,
        messageId: data.messageId
      });
    });

    this.socket.on('stream_complete', (data) => {
      const { updateStreamingState, addMessage } = useEscalationChatStore.getState();
      
      // Add final message
      addMessage({
        role: 'assistant',
        content: data.content
      });

      // Check for finalization
      if (data.tool_calls) {
        const finalizeCall = data.tool_calls.find(
          call => call.function.name === 'finalize_escalation_summary'
        );
        
        if (finalizeCall) {
          const result = JSON.parse(finalizeCall.result);
          if (result.success && result.session_completed) {
            setTimeout(() => {
              useEscalationChatStore.getState().finalizeEscalation(result.escalation_summary);
            }, 1500);
          }
        }
      }

      updateStreamingState({
        isStreaming: false,
        content: '',
        messageId: null
      });
    });

    this.socket.on('error', (error) => {
      useEscalationChatStore.getState().setConnectionStatus({
        isConnected: false,
        error: error.message
      });
    });
  }

  async initializeSession(userId: string, organizationId: string) {
    try {
      const response = await fetch('/api/v1/modular-chat/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatbot_type: 'escalation_phrase_generator',
          title: 'Receptionist Escalation Setup',
          user_id: userId,
          organization_id: organizationId
        })
      });

      const result = await response.json();
      this.sessionId = result.session.id;

      // Add welcome message
      useEscalationChatStore.getState().addMessage({
        role: 'assistant',
        content: "Hi there! I'm your AI escalation specialist. I'm here to help you create smart escalation rules for your receptionist.\n\nLet's start by understanding your business. What type of company are you setting up the receptionist for?"
      });

      useEscalationChatStore.getState().setInitialized(true);
      
      return result;
    } catch (error) {
      useEscalationChatStore.getState().setConnectionStatus({
        isConnected: false,
        error: 'Failed to initialize chat session'
      });
      throw error;
    }
  }

  async sendMessage(content: string) {
    if (!this.socket || !this.sessionId) return;

    // Add user message immediately
    useEscalationChatStore.getState().addMessage({
      role: 'user',
      content
    });

    // Send via REST API (which triggers socket responses)
    try {
      await fetch('/api/v1/modular-chat/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: this.sessionId,
          message: content,
          chatbot_type: 'escalation_phrase_generator'
        })
      });
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  }

  abortGeneration() {
    if (this.socket && this.sessionId) {
      this.socket.emit('abort_generation', { sessionId: this.sessionId });
      useEscalationChatStore.getState().updateStreamingState({
        isStreaming: false,
        content: '',
        messageId: null
      });
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.sessionId = null;
  }
}

export const escalationChatClient = new EscalationChatClient();
```

### 2. Modal Component (Matching Your Existing Pattern)

#### **EscalationChatModal**
```tsx
// src/components/modals/EscalationChatModal.tsx
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, X } from 'lucide-react';
import { TypewriterText } from '../ui/TypewriterText';
import { useEscalationChatStore } from '../../store/escalation-chat.store';
import { escalationChatClient } from '../../lib/escalation-socket';

interface EscalationChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEscalationComplete: (summary: any) => void;
  userId: string;
  organizationId: string;
}

// Pulsing AI Avatar (recreating your existing pattern)
const PulsingAIAvatar = () => (
  <motion.div 
    className="relative w-8 h-8 flex items-center justify-center"
    animate={{ scale: [1, 1.05, 1] }}
    transition={{ duration: 2, repeat: Infinity }}
  >
    <motion.div 
      className="absolute inset-0 bg-blue-500 rounded-full opacity-20"
      animate={{ scale: [1, 1.2, 1] }}
      transition={{ duration: 2, repeat: Infinity }}
    />
    <div className="relative w-8 h-8 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center text-white text-sm font-bold">
      AI
    </div>
  </motion.div>
);

// Connection Status Banner (matching your pattern)
const ConnectionStatus = () => {
  const { connectionStatus } = useEscalationChatStore();
  
  if (connectionStatus.isConnected) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 mb-4"
    >
      <p className="text-red-400 text-sm">
        {connectionStatus.error || 'Connection lost. Trying to reconnect...'}
      </p>
    </motion.div>
  );
};

// Streaming Indicator (recreating your 3-dot animation)
const StreamingIndicator = () => (
  <div className="flex space-x-1 p-4">
    <motion.div
      className="w-2 h-2 bg-blue-400 rounded-full"
      animate={{ y: [0, -8, 0] }}
      transition={{ duration: 0.6, repeat: Infinity, delay: 0 }}
    />
    <motion.div
      className="w-2 h-2 bg-blue-400 rounded-full"
      animate={{ y: [0, -8, 0] }}
      transition={{ duration: 0.6, repeat: Infinity, delay: 0.2 }}
    />
    <motion.div
      className="w-2 h-2 bg-blue-400 rounded-full"
      animate={{ y: [0, -8, 0] }}
      transition={{ duration: 0.6, repeat: Infinity, delay: 0.4 }}
    />
  </div>
);

// Message Bubble (matching your existing style)
const MessageBubble = ({ message, isLast }: { message: any; isLast: boolean }) => {
  const isUser = message.role === 'user';
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'} mb-4`}
    >
      {!isUser && <PulsingAIAvatar />}
      
      <div className={`max-w-[80%] ${isUser ? 'ml-auto' : 'mr-auto'}`}>
        <div className={`
          p-4 rounded-2xl backdrop-blur-sm
          ${isUser 
            ? 'bg-gradient-to-br from-orange-500 to-red-500 text-white' 
            : 'bg-gray-800/80 text-gray-100 border border-gray-700/50'
          }
        `}>
          {isUser ? (
            <p className="text-sm leading-relaxed">{message.content}</p>
          ) : (
            <div className="text-sm leading-relaxed">
              {isLast && message.content ? (
                <TypewriterText text={message.content} speed={30} />
              ) : (
                <p>{message.content}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};

// Initialization Animation (recreating your terminal-like sequence)
const InitializingAnimation = ({ onComplete }: { onComplete: () => void }) => {
  const [stage, setStage] = useState(0);
  
  useEffect(() => {
    const stages = [
      () => setTimeout(() => setStage(1), 500),
      () => setTimeout(() => setStage(2), 1000),
      () => setTimeout(() => setStage(3), 1500),
      () => setTimeout(() => {
        setStage(4);
        onComplete();
      }, 2000)
    ];
    
    stages[stage]?.();
  }, [stage, onComplete]);

  const messages = [
    "Initializing AI Escalation Specialist...",
    "Loading industry knowledge base...",
    "Preparing conversation framework...",
    "Ready to assist with escalation setup!"
  ];

  return (
    <div className="flex flex-col items-center justify-center h-64 space-y-4">
      <PulsingAIAvatar />
      
      <AnimatePresence mode="wait">
        {messages.slice(0, stage + 1).map((message, index) => (
          <motion.p
            key={index}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-gray-300 text-sm text-center"
          >
            {message}
          </motion.p>
        ))}
      </AnimatePresence>
    </div>
  );
};

// Main Modal Component
export const EscalationChatModal: React.FC<EscalationChatModalProps> = ({
  isOpen,
  onClose,
  onEscalationComplete,
  userId,
  organizationId
}) => {
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  const {
    messages,
    streamingState,
    connectionStatus,
    isInitialized,
    escalationSummary,
    isFinalized
  } = useEscalationChatStore();

  // Auto-scroll to bottom (matching your pattern)
  useEffect(() => {
    if (messagesEndRef.current) {
      requestAnimationFrame(() => {
        if (messagesEndRef.current) {
          messagesEndRef.current.scrollTop = messagesEndRef.current.scrollHeight;
        }
      });
    }
  }, [messages, streamingState.content]);

  // Initialize chat when modal opens
  useEffect(() => {
    if (isOpen && !isInitialized) {
      escalationChatClient.connect();
      escalationChatClient.initializeSession(userId, organizationId);
    }
    
    return () => {
      if (!isOpen) {
        escalationChatClient.disconnect();
        useEscalationChatStore.getState().resetChat();
      }
    };
  }, [isOpen, isInitialized, userId, organizationId]);

  // Handle finalization
  useEffect(() => {
    if (isFinalized && escalationSummary) {
      onEscalationComplete(escalationSummary);
    }
  }, [isFinalized, escalationSummary, onEscalationComplete]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim() && !streamingState.isStreaming) {
      escalationChatClient.sendMessage(inputValue.trim());
      setInputValue('');
    }
  };

  const handleAbort = () => {
    escalationChatClient.abortGeneration();
  };

  // Dynamic textarea sizing (matching your pattern)
  const textareaRows = Math.min(Math.max(inputValue.split('\n').length, 1), 4);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2 }}
          className="bg-gray-950 rounded-3xl shadow-2xl w-full max-w-2xl h-[80vh] flex flex-col overflow-hidden border border-gray-800"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-gray-900/80 p-6 border-b border-gray-800/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <PulsingAIAvatar />
                <div>
                  <h3 className="text-lg font-semibold text-white">AI Escalation Specialist</h3>
                  <p className="text-sm text-gray-400">
                    {connectionStatus.isConnected ? 'Online' : 'Connecting...'}
                  </p>
                </div>
              </div>
              
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-white transition-colors p-2 rounded-lg hover:bg-gray-800/50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 flex flex-col min-h-0">
            <ConnectionStatus />
            
            <div 
              ref={messagesEndRef}
              className="flex-1 overflow-y-auto p-6 space-y-4 scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-transparent"
            >
              {!isInitialized ? (
                <InitializingAnimation onComplete={() => {}} />
              ) : (
                <>
                  {messages.map((message, index) => (
                    <MessageBubble 
                      key={message.id} 
                      message={message} 
                      isLast={index === messages.length - 1}
                    />
                  ))}
                  
                  {/* Streaming message */}
                  {streamingState.isStreaming && streamingState.content && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex gap-3 mb-4"
                    >
                      <PulsingAIAvatar />
                      <div className="max-w-[80%]">
                        <div className="p-4 rounded-2xl bg-gray-800/80 text-gray-100 border border-gray-700/50 backdrop-blur-sm">
                          <div className="text-sm leading-relaxed">
                            <TypewriterText text={streamingState.content} speed={20} />
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                  
                  {/* Streaming indicator */}
                  {streamingState.isStreaming && !streamingState.content && (
                    <div className="flex gap-3 mb-4">
                      <PulsingAIAvatar />
                      <div className="bg-gray-800/80 border border-gray-700/50 rounded-2xl backdrop-blur-sm">
                        <StreamingIndicator />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Input Area */}
          {isInitialized && !isFinalized && (
            <div className="bg-gray-900/80 backdrop-blur-sm p-4 border-t border-gray-800/50">
              <form onSubmit={handleSubmit} className="flex gap-3">
                <div className="flex-1 relative">
                  <textarea
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="Describe your business and escalation needs..."
                    className="w-full bg-gray-800/50 border border-gray-700/50 rounded-xl px-4 py-3 text-white placeholder-gray-400 resize-none focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/30 backdrop-blur-sm"
                    rows={textareaRows}
                    disabled={streamingState.isStreaming}
                  />
                </div>
                
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type={streamingState.isStreaming ? "button" : "submit"}
                  onClick={streamingState.isStreaming ? handleAbort : undefined}
                  disabled={!inputValue.trim() && !streamingState.isStreaming}
                  className={`
                    w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors
                    ${streamingState.isStreaming
                      ? 'bg-red-500 hover:bg-red-600'
                      : inputValue.trim()
                        ? 'bg-gradient-to-br from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600'
                        : 'bg-gray-700 cursor-not-allowed'
                    }
                  `}
                >
                  {streamingState.isStreaming ? (
                    <X className="w-5 h-5 text-white flex-shrink-0" />
                  ) : (
                    <Send className="w-5 h-5 text-white flex-shrink-0" />
                  )}
                </motion.button>
              </form>
            </div>
          )}

          {/* Finalized Summary */}
          {isFinalized && escalationSummary && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex-1 p-6 bg-gradient-to-br from-green-900/20 to-emerald-900/20 border-t border-green-500/20"
            >
              <div className="text-center mb-6">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.3, type: "spring" }}
                  className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center text-2xl mx-auto mb-4"
                >
                  ✅
                </motion.div>
                <h3 className="text-xl font-bold text-white mb-2">
                  Escalation Guide Complete!
                </h3>
                <p className="text-gray-300">
                  Your AI receptionist now knows when to escalate calls
                </p>
              </div>
              
              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-400">
                    {escalationSummary.total_scenarios}
                  </div>
                  <div className="text-gray-400 text-sm">Scenarios</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-bold text-emerald-400">
                    {escalationSummary.business_context}
                  </div>
                  <div className="text-gray-400 text-sm">Business Type</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-purple-400">AI</div>
                  <div className="text-gray-400 text-sm">Ready</div>
                </div>
              </div>
              
              <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700/50">
                <h4 className="text-white font-semibold mb-2">Overview:</h4>
                <p className="text-gray-300 text-sm">{escalationSummary.overall_guidance}</p>
              </div>
            </motion.div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
```

### 3. Integration with Receptionist Wizard

#### **Usage in Receptionist Creation Wizard**
```tsx
// In your receptionist wizard component
import { EscalationChatModal } from './components/modals/EscalationChatModal';

const ReceptionistWizard = () => {
  const [escalationChatOpen, setEscalationChatOpen] = useState(false);
  const [escalationGuidance, setEscalationGuidance] = useState(null);
  const [currentStep, setCurrentStep] = useState('basic-info');

  const handleEscalationComplete = (summary) => {
    setEscalationGuidance(summary.receptionist_guidance);
    setEscalationChatOpen(false);
    
    // Optionally auto-advance to next step
    setTimeout(() => {
      setCurrentStep('review-and-create');
    }, 1000);
  };

  const createReceptionist = async (receptionistData) => {
    const config = {
      ...receptionistData,
      escalation_guidance: escalationGuidance,
      escalation_rules: escalationGuidance ? {
        business_context: escalationSummary.business_context,
        scenarios: escalationSummary.scenarios,
        overall_guidance: escalationSummary.overall_guidance
      } : null
    };

    // Submit to receptionist creation endpoint
    const response = await fetch('/api/v1/agents/ai-agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config)
    });

    return response.json();
  };

  return (
    <div className="wizard-container">
      {/* Escalation Setup Step */}
      {currentStep === 'escalation-setup' && (
        <div className="wizard-step">
          <h2 className="text-2xl font-bold mb-6">AI Behavior and Escalation</h2>
          
          {/* Replace your current escalation input with chat trigger */}
          <div className="bg-white rounded-xl p-6 border border-gray-200">
            <h3 className="text-lg font-semibold mb-4">Escalation Phrases</h3>
            
            {!escalationGuidance ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  🤖
                </div>
                <h4 className="text-lg font-semibold text-gray-800 mb-2">
                  Set up intelligent escalation with AI
                </h4>
                <p className="text-gray-600 mb-6">
                  Chat with our AI specialist to create smart escalation rules tailored to your business
                </p>
                <button
                  onClick={() => setEscalationChatOpen(true)}
                  className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white px-6 py-3 rounded-lg hover:from-blue-600 hover:to-indigo-700 transition-all duration-200 font-medium"
                >
                  Start AI Escalation Setup
                </button>
              </div>
            ) : (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center text-white text-sm font-bold">
                    ✓
                  </div>
                  <h4 className="font-semibold text-green-800">
                    Escalation Guide Configured
                  </h4>
                </div>
                <p className="text-green-700 text-sm">
                  Your receptionist will intelligently escalate calls based on the scenarios we discussed.
                </p>
                <button
                  onClick={() => setEscalationChatOpen(true)}
                  className="mt-3 text-green-600 hover:text-green-700 text-sm font-medium"
                >
                  Edit escalation rules
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Escalation Chat Modal */}
      <EscalationChatModal
        isOpen={escalationChatOpen}
        onClose={() => setEscalationChatOpen(false)}
        onEscalationComplete={handleEscalationComplete}
        userId={currentUser.id}
        organizationId={currentUser.organization_id}
      />
    </div>
  );
};
```

## 🎨 CSS Styles (Matching Your Existing Theme)

```css
/* Add to your Tailwind config or CSS file */
@layer utilities {
  /* Scrollbar styling to match your existing design */
  .scrollbar-thin::-webkit-scrollbar {
    width: 6px;
  }
  
  .scrollbar-thin::-webkit-scrollbar-track {
    background: transparent;
  }
  
  .scrollbar-thumb-gray-600::-webkit-scrollbar-thumb {
    background-color: rgb(75 85 99);
    border-radius: 3px;
  }
  
  .scrollbar-track-transparent::-webkit-scrollbar-track {
    background: transparent;
  }
}

/* Custom animations to match your existing patterns */
@keyframes typing-dot {
  0%, 80%, 100% { 
    transform: translateY(0);
    opacity: 0.4;
  }
  40% { 
    transform: translateY(-8px);
    opacity: 1;
  }
}

.typing-dot {
  animation: typing-dot 1.4s infinite ease-in-out;
}

.typing-dot:nth-child(1) { animation-delay: -0.32s; }
.typing-dot:nth-child(2) { animation-delay: -0.16s; }
.typing-dot:nth-child(3) { animation-delay: 0s; }
```

## 🚀 Backend Optimizations for Your Frontend

Based on your frontend requirements, here are backend optimizations to ensure the same high quality:

### 1. Fast First Token Latency
```javascript
// In your EscalationToolExecutor, optimize for TTFT
const response = await openai.chat.completions.create({
  model: "gpt-4-turbo",
  messages: [...],
  temperature: 0.3,
  max_tokens: 800,
  stream: true, // Enable streaming for faster first token
  response_format: { type: "json_object" }
});
```

### 2. Granular Streaming Support
```javascript
// Add streaming endpoint to modular-chat-routes.js
router.post('/stream', authenticateUser, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  
  // Stream response chunks
  const stream = await chatbotService.streamResponse(req.body);
  
  for await (const chunk of stream) {
    res.write(`data: ${JSON.stringify(chunk)}\n\n`);
  }
  
  res.write('data: {"done": true}\n\n');
  res.end();
});
```

### 3. Clear Message State Updates
```javascript
// Enhanced tool execution with state updates
async execute(toolCall, context = {}) {
  // Send first token immediately
  this.emitState('message_state_update', { 
    messageId: context.messageId,
    state: 'first_token' 
  });
  
  const result = await tool.handler(args, context);
  
  // Send completion state
  this.emitState('message_state_update', {
    messageId: context.messageId, 
    state: 'complete'
  });
  
  return result;
}
```

## 📱 Summary

This integration guide recreates your proven chatbot experience patterns in the receptionist dashboard:

1. **TypewriterText** for engaging AI responses
2. **Zustand store** for efficient state management  
3. **Socket.IO** for real-time communication
4. **Framer Motion** for smooth animations
5. **Dark theme** with frosted glass effects
6. **Auto-scroll** and responsive design
7. **Dynamic send/abort** button functionality
8. **Streaming indicators** and connection status
9. **Finalization flow** with summary display

The result will be an escalation chatbot that feels exactly like your existing high-quality implementation, maintaining the same visual excellence and seamless user experience your customers already love.