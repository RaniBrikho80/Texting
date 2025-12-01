import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Sparkles, 
  Send, 
  Loader2, 
  CheckCircle, 
  Edit3, 
  ArrowRight,
  MessageSquare,
  Brain
} from 'lucide-react';
import { useCampaignIntakeStore } from '../stores/campaign-intake.store';
import { campaignIntakeService } from '../services/campaign-intake.service';
import { IntakeData } from '../types/campaign-intake.types';
import TypewriterText from './TypewriterText';

interface CampaignIntakeChatbotProps {
  organizationId: string;
  onComplete: (intakeData: IntakeData) => void;
  onCancel: () => void;
  embedded?: boolean;
}

const ThinkingAnimation: React.FC = () => (
  <motion.div 
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -10 }}
    className="flex items-start gap-3 mb-4"
  >
    <div className="flex-shrink-0">
      <motion.div 
        className="w-8 h-8 bg-gradient-to-br from-blue-600 to-purple-600 rounded-lg flex items-center justify-center"
        animate={{ 
          boxShadow: [
            '0 0 0 0 rgba(79, 70, 229, 0.4)',
            '0 0 0 10px rgba(79, 70, 229, 0)',
          ]
        }}
        transition={{ duration: 1.5, repeat: Infinity }}
      >
        <Brain className="w-4 h-4 text-white" />
      </motion.div>
    </div>
    <div className="bg-slate-800/90 border border-slate-700/50 rounded-2xl px-4 py-3 shadow-lg">
      <div className="flex items-center gap-2">
        <motion.div
          className="flex gap-1"
          initial="hidden"
          animate="visible"
        >
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="w-2 h-2 bg-blue-400 rounded-full"
              animate={{ 
                scale: [1, 1.3, 1],
                opacity: [0.5, 1, 0.5]
              }}
              transition={{
                duration: 0.8,
                repeat: Infinity,
                delay: i * 0.2,
                ease: "easeInOut"
              }}
            />
          ))}
        </motion.div>
        <span className="text-sm text-slate-400 ml-1">Thinking...</span>
      </div>
    </div>
  </motion.div>
);

const AIAvatar: React.FC<{ isActive?: boolean }> = ({ isActive }) => (
  <motion.div 
    className="w-8 h-8 bg-gradient-to-br from-blue-600 to-purple-600 rounded-lg flex items-center justify-center relative"
    animate={isActive ? { 
      boxShadow: [
        '0 0 0 0 rgba(79, 70, 229, 0.4)',
        '0 0 0 8px rgba(79, 70, 229, 0)',
      ]
    } : {}}
    transition={{ duration: 1.5, repeat: isActive ? Infinity : 0 }}
  >
    <Sparkles className="w-4 h-4 text-white" />
    {isActive && (
      <motion.div
        className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-green-400 rounded-full border-2 border-slate-900"
        animate={{ scale: [1, 1.2, 1] }}
        transition={{ duration: 1, repeat: Infinity }}
      />
    )}
  </motion.div>
);

const MessageBubble: React.FC<{
  role: 'user' | 'assistant';
  content: string;
  animated?: boolean;
  isLast?: boolean;
  onTypingProgress?: () => void;
}> = ({ role, content, animated, isLast, onTypingProgress }) => {
  const isUser = role === 'user';
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`flex gap-3 mb-4 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {!isUser && (
        <div className="flex-shrink-0">
          <AIAvatar isActive={isLast && animated} />
        </div>
      )}
      
      <div className={`max-w-[85%] ${isUser ? 'ml-auto' : 'mr-auto'}`}>
        <motion.div 
          className={`
            px-4 py-3 rounded-2xl shadow-lg backdrop-blur-sm
            ${isUser 
              ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white ml-auto' 
              : 'bg-slate-800/90 text-slate-100 border border-slate-700/50'
            }
          `}
          whileHover={{ scale: 1.01 }}
          transition={{ duration: 0.2 }}
        >
          <div className="text-sm leading-relaxed whitespace-pre-wrap">
            {animated && isLast ? (
              <TypewriterText 
                text={content} 
                delayPerChar={8}
                onCharacterTyped={onTypingProgress}
              />
            ) : (
              content
            )}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
};

const StreamingMessage: React.FC<{ content: string; onProgress?: () => void }> = ({ content, onProgress }) => {
  useEffect(() => {
    onProgress?.();
  }, [content, onProgress]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex gap-3 mb-4"
    >
      <div className="flex-shrink-0">
        <AIAvatar isActive={true} />
      </div>
      <div className="max-w-[85%]">
        <motion.div className="bg-slate-800/90 text-slate-100 border border-slate-700/50 px-4 py-3 rounded-2xl shadow-lg">
          <div className="text-sm leading-relaxed whitespace-pre-wrap">
            {content}
            <motion.span
              animate={{ opacity: [1, 0] }}
              transition={{ duration: 0.5, repeat: Infinity }}
              className="inline-block w-0.5 h-4 bg-blue-400 ml-0.5 align-middle"
            />
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
};

const CompletionSummary: React.FC<{
  intakeData: IntakeData;
  editedTitle: string;
  onTitleChange: (title: string) => void;
  onContinue: () => void;
}> = ({ intakeData, editedTitle, onTitleChange, onContinue }) => {
  const [isEditing, setIsEditing] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-gradient-to-br from-slate-800/90 to-slate-900/90 border border-green-500/30 rounded-2xl p-6 shadow-xl"
    >
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl flex items-center justify-center">
          <CheckCircle className="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Campaign Details Collected!</h3>
          <p className="text-sm text-slate-400">Review and continue to the next step</p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-400 mb-2">Campaign Title</label>
          <div className="flex items-center gap-2">
            {isEditing ? (
              <input
                type="text"
                value={editedTitle}
                onChange={(e) => onTitleChange(e.target.value)}
                onBlur={() => setIsEditing(false)}
                onKeyDown={(e) => e.key === 'Enter' && setIsEditing(false)}
                autoFocus
                className="flex-1 px-4 py-2 bg-slate-700/50 border border-slate-600 rounded-lg 
                         text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            ) : (
              <div 
                onClick={() => setIsEditing(true)}
                className="flex-1 px-4 py-2 bg-slate-700/30 border border-slate-600/50 rounded-lg 
                         text-white cursor-pointer hover:bg-slate-700/50 transition-colors flex items-center justify-between"
              >
                <span>{editedTitle}</span>
                <Edit3 className="w-4 h-4 text-slate-400" />
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-400 mb-2">Summary</label>
          <p className="text-sm text-slate-300 bg-slate-700/30 rounded-lg p-3">
            {intakeData.summary}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Purpose</label>
            <p className="text-sm text-slate-300">{intakeData.extractedInfo.campaignPurpose}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Target Audience</label>
            <p className="text-sm text-slate-300">{intakeData.extractedInfo.targetAudience}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Tone</label>
            <p className="text-sm text-slate-300">{intakeData.extractedInfo.tone}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Industry</label>
            <p className="text-sm text-slate-300">{intakeData.extractedInfo.industry}</p>
          </div>
        </div>

        <motion.button
          onClick={onContinue}
          className="w-full py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 
                   text-white font-medium rounded-xl transition-all duration-200 flex items-center justify-center gap-2
                   shadow-lg shadow-blue-500/20 hover:shadow-blue-500/40"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          Continue to Next Step
          <ArrowRight className="w-4 h-4" />
        </motion.button>
      </div>
    </motion.div>
  );
};

export const CampaignIntakeChatbot: React.FC<CampaignIntakeChatbotProps> = ({
  organizationId,
  onComplete,
  onCancel,
  embedded = false
}) => {
  const {
    messages,
    streamingState,
    currentSession,
    intakeData,
    isComplete,
    editedTitle,
    setEditedTitle,
    addMessage,
    resetStore
  } = useCampaignIntakeStore();

  const [inputMessage, setInputMessage] = useState('');
  const [isInitializing, setIsInitializing] = useState(true);
  const [showThinking, setShowThinking] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingState.content, showThinking]);

  useEffect(() => {
    let cancelled = false;
    
    const initialize = async () => {
      // Reset store first to prevent duplicate messages
      resetStore();
      setIsInitializing(true);
      
      const session = await campaignIntakeService.createSession(organizationId);
      
      // Check if effect was cancelled (component unmounted)
      if (cancelled) return;
      
      if (session) {
        setTimeout(() => {
          if (cancelled) return;
          // Only add message if store is empty (prevents duplicates from React Strict Mode)
          const currentMessages = useCampaignIntakeStore.getState().messages;
          if (currentMessages.length === 0) {
            addMessage({
              role: 'assistant',
              content: "Hi there! I'm your Campaign Setup Assistant. I'm here to help you create the perfect AI voice campaign.\n\nLet's start with the basics - what's the main goal of this campaign? Are you looking to generate leads, set appointments, follow up with customers, or something else?",
              animated: true
            });
          }
          setIsInitializing(false);
        }, 500);
      } else {
        // Only add message if store is empty
        const currentMessages = useCampaignIntakeStore.getState().messages;
        if (currentMessages.length === 0) {
          addMessage({
            role: 'assistant',
            content: "Hi! I'm your Campaign Setup Assistant. Tell me about the campaign you'd like to create.",
            animated: true
          });
        }
        setIsInitializing(false);
      }
    };

    initialize();

    return () => {
      cancelled = true;
      resetStore();
    };
  }, [organizationId]);

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || streamingState.isStreaming || !currentSession) return;

    const message = inputMessage.trim();
    setInputMessage('');
    setShowThinking(true);

    setTimeout(() => {
      setShowThinking(false);
      campaignIntakeService.sendMessage(currentSession.id, message, organizationId);
    }, 800 + Math.random() * 400);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleComplete = async () => {
    if (currentSession && intakeData) {
      const finalData = await campaignIntakeService.completeSession(currentSession.id, editedTitle);
      if (finalData) {
        onComplete(finalData);
      }
    }
  };

  const chatContent = (
    <>
      <div className={`flex items-center justify-between p-4 border-b border-slate-700/50 ${embedded ? 'bg-[#1A2332]' : 'bg-slate-800/30'} rounded-t-2xl flex-shrink-0`}>
        <div className="flex items-center gap-4">
          <motion.div 
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: 0.1, duration: 0.5, type: "spring" }}
            className="relative"
          >
            <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
              <MessageSquare className="w-5 h-5 text-white" />
            </div>
            <motion.div
              animate={{ scale: [1, 1.2, 1], rotate: [0, 10, -10, 0] }}
              transition={{ duration: 2, repeat: Infinity, repeatDelay: 3 }}
              className="absolute -top-1 -right-1 w-4 h-4 bg-gradient-to-r from-cyan-400 to-blue-500 
                       rounded-full flex items-center justify-center"
            >
              <Sparkles className="w-2 h-2 text-white" />
            </motion.div>
          </motion.div>
          <div>
            <h3 className="text-base font-bold text-white">Campaign Setup Assistant</h3>
            <p className="text-xs text-slate-400">Let's create your perfect AI voice campaign</p>
          </div>
        </div>
        
        {!embedded && (
          <motion.button
            onClick={onCancel}
            whileHover={{ scale: 1.05, rotate: 90 }}
            whileTap={{ scale: 0.95 }}
            className="p-2 hover:bg-slate-800/50 rounded-lg transition-all duration-200 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </motion.button>
        )}
      </div>

      <div 
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto p-4 space-y-1"
      >
        {isInitializing ? (
          <div className="flex items-center justify-center h-full">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
            >
              <Loader2 className="w-8 h-8 text-blue-500" />
            </motion.div>
          </div>
        ) : (
          <>
            <AnimatePresence>
              {messages.map((msg, index) => (
                <MessageBubble
                  key={msg.id}
                  role={msg.role}
                  content={msg.content}
                  animated={msg.animated}
                  isLast={index === messages.length - 1}
                  onTypingProgress={scrollToBottom}
                />
              ))}
            </AnimatePresence>

            <AnimatePresence>
              {showThinking && !streamingState.isStreaming && (
                <ThinkingAnimation />
              )}
            </AnimatePresence>

            {streamingState.isStreaming && streamingState.content && (
              <StreamingMessage 
                content={streamingState.content.replace(/```json[\s\S]*?```/g, '').trim()} 
                onProgress={scrollToBottom}
              />
            )}

            {isComplete && intakeData && (
              <CompletionSummary
                intakeData={intakeData}
                editedTitle={editedTitle}
                onTitleChange={setEditedTitle}
                onContinue={handleComplete}
              />
            )}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {!isComplete && (
        <div className={`p-4 border-t border-slate-700/50 ${embedded ? 'bg-[#1A2332]' : 'bg-slate-800/30'} flex-shrink-0`}>
          <div className="flex gap-2">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={streamingState.isStreaming || showThinking ? "AI is thinking..." : "Type your message..."}
              disabled={streamingState.isStreaming || showThinking || isInitializing}
              className="flex-1 px-4 py-3 bg-slate-800/80 border border-slate-600/50 rounded-xl
                       text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                       focus:ring-blue-500/50 focus:border-blue-500/50 disabled:opacity-50
                       transition-all duration-200"
            />
            <motion.button
              onClick={handleSendMessage}
              disabled={!inputMessage.trim() || streamingState.isStreaming || showThinking || isInitializing}
              className="px-4 py-3 bg-gradient-to-br from-blue-600 to-blue-700 hover:from-blue-500 
                       hover:to-blue-600 text-white rounded-xl transition-all duration-200
                       disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              {streamingState.isStreaming || showThinking ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
            </motion.button>
          </div>
        </div>
      )}
    </>
  );

  if (embedded) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-[#0D1520] border border-[#2A3F5F] rounded-2xl flex flex-col h-[500px] overflow-hidden"
      >
        {chatContent}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl 
                w-full max-w-3xl h-[80vh] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {chatContent}
      </motion.div>
    </motion.div>
  );
};

export default CampaignIntakeChatbot;
