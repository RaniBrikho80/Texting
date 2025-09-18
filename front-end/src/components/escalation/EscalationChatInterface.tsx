import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Brain, Sparkles, AlertCircle } from 'lucide-react';
import { AIAvatar } from './AIAvatar';
import { useEscalationChatStore } from '../../stores/escalation-chat.store';
import { escalationChatService } from '../../services/escalation-chat.service';
import { ChatInitializer } from './ChatInitializer';
import { MessageBubble } from './MessageBubble';
import { ChatInput } from './ChatInput';
import { LoadingDots } from './LoadingDots';
import { EscalationSummaryView } from './EscalationSummaryView';
import { EscalationSummary } from '../../types/escalation-chat.types';

interface EscalationChatInterfaceProps {
  userId: string;
  organizationId: string;
  onClose: () => void;
  onComplete: (summary: EscalationSummary) => void;
}

export const EscalationChatInterface: React.FC<EscalationChatInterfaceProps> = ({
  userId,
  organizationId,
  onClose,
  onComplete
}) => {
  const {
    messages,
    streamingState,
    connectionStatus,
    currentSession,
    escalationSummary,
    isInitialized,
    isFinalized,
    setIsInitialized,
    resetStore,
    addMessage
  } = useEscalationChatStore();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [isStarting, setIsStarting] = useState(false);

  // Auto-scroll chat messages area when new messages arrive or streaming
  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  }, [messages, streamingState.content]);

  // Initialize chat session
  const initializeChat = async () => {
    setIsStarting(true);
    try {
      await escalationChatService.createSession(userId, organizationId);
      setIsInitialized(true);
      
      // Add welcome message
      addMessage({
        role: 'assistant',
        content: "Hi there! I'm your AI escalation specialist. I'm here to help you create smart escalation rules for your receptionist.\n\nLet's start by understanding your business. What type of company are you setting up the receptionist for?",
        animated: true
      });
    } catch (error) {
      console.error('Failed to initialize chat:', error);
      // Fallback to demo mode if API fails
      setIsInitialized(true);
      addMessage({
        role: 'assistant',
        content: "Hi there! I'm your AI escalation specialist. I'm here to help you create smart escalation rules for your receptionist.\n\nLet's start by understanding your business. What type of company are you setting up the receptionist for?",
        animated: true
      });
    } finally {
      setIsStarting(false);
    }
  };

  // Handle message sending
  const handleSendMessage = async (message: string) => {
    try {
      if (currentSession) {
        await escalationChatService.sendMessage(currentSession.id, message, organizationId);
      } else {
        // Fallback to demo mode
        await escalationChatService.simulateAIResponse(message);
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      // Fallback to demo simulation
      await escalationChatService.simulateAIResponse(message);
    }
  };

  const handleAbortStream = () => {
    useEscalationChatStore.getState().updateStreamingState({
      isStreaming: false,
      content: '',
      messageId: null
    });
  };

  // Handle finalization
  useEffect(() => {
    if (isFinalized && escalationSummary) {
      setTimeout(() => {
        onComplete(escalationSummary);
      }, 2000);
    }
  }, [isFinalized, escalationSummary, onComplete]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      resetStore();
    };
  }, [resetStore]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl 
                w-full max-w-4xl h-[50vh] flex flex-col shadow-2xl relative z-[61]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-700/50 bg-slate-800/30 rounded-t-2xl flex-shrink-0">
          <div className="flex items-center gap-4">
            <motion.div 
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.1, duration: 0.5, type: "spring", stiffness: 200 }}
              className="relative"
            >
              <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-purple-600 rounded-lg flex items-center justify-center shadow-lg">
                <Brain className="w-5 h-5 text-white" />
              </div>
              <motion.div
                animate={{
                  scale: [1, 1.2, 1],
                  rotate: [0, 10, -10, 0]
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  repeatDelay: 3
                }}
                className="absolute -top-1 -right-1 w-4 h-4 bg-gradient-to-r from-cyan-400 to-blue-500 
                         rounded-full flex items-center justify-center"
              >
                <Sparkles className="w-2 h-2 text-white" />
              </motion.div>
            </motion.div>
            <div>
              <h3 className="text-base font-bold text-white">AI Escalation Specialist</h3>
              <p className="text-xs text-slate-400">Creating intelligent escalation rules</p>
            </div>
          </div>
          
          <motion.button
            onClick={onClose}
            whileHover={{ scale: 1.05, rotate: 90 }}
            whileTap={{ scale: 0.95 }}
            className="p-2 hover:bg-slate-800/50 rounded-lg transition-all duration-200 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </motion.button>
        </div>

        {/* Content */}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <AnimatePresence mode="wait">
            {!isInitialized ? (
              <ChatInitializer onComplete={initializeChat} />
            ) : isFinalized && escalationSummary ? (
              <EscalationSummaryView summary={escalationSummary} />
            ) : (
              <ChatView 
                messages={messages}
                streamingState={streamingState}
                connectionStatus={connectionStatus}
                onSendMessage={handleSendMessage}
                onAbortStream={handleAbortStream}
                messagesEndRef={messagesEndRef}
                messagesContainerRef={messagesContainerRef}
              />
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
};

// Chat View Component
const ChatView: React.FC<{
  messages: any[];
  streamingState: any;
  connectionStatus: any;
  onSendMessage: (message: string) => void;
  onAbortStream: () => void;
  messagesEndRef: React.RefObject<HTMLDivElement>;
  messagesContainerRef: React.RefObject<HTMLDivElement>;
}> = ({ messages, streamingState, connectionStatus, onSendMessage, onAbortStream, messagesEndRef, messagesContainerRef }) => {
  // Auto-scroll function for chat messages
  const scrollToBottom = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  };

  return (
    <>
      {/* Messages Area */}
      <div 
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto p-6 space-y-4 min-h-0 scroll-smooth"
      >
        {/* Connection Status */}
        {!connectionStatus.isConnected && connectionStatus.error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-red-500/20 border border-red-400/50 rounded-xl p-4 mb-4"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400" />
              <p className="text-red-300 text-sm">⚠️ {connectionStatus.error}</p>
            </div>
          </motion.div>
        )}

        {/* Messages */}
        {messages.map((message, index) => (
          <MessageBubble 
            key={message.id} 
            message={message} 
            isLast={index === messages.length - 1}
            onTypingProgress={scrollToBottom}
          />
        ))}

        {/* Streaming Indicator */}
        {streamingState.isStreaming && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex gap-3 mb-4"
          >
            <div className="flex-shrink-0">
              <AIAvatar size="md" isActive={true} />
            </div>
            <div className="bg-slate-800/80 border border-slate-700/50 rounded-2xl">
              <LoadingDots />
            </div>
          </motion.div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <ChatInput 
        onSendMessage={onSendMessage}
        disabled={!connectionStatus.isConnected && !connectionStatus.error} // Allow demo mode
        placeholder="Describe your business and escalation needs..."
        isStreaming={streamingState.isStreaming}
        onAbortStream={onAbortStream}
      />
    </>
  );
};