import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Send, 
  Loader2, 
  CheckCircle, 
  Edit3, 
  ArrowRight
} from 'lucide-react';
import { useCampaignIntakeStore } from '../stores/campaign-intake.store';
import { campaignIntakeService } from '../services/campaign-intake.service';
import { IntakeData } from '../types/campaign-intake.types';

interface CampaignIntakeChatbotProps {
  organizationId: string;
  onComplete: (intakeData: IntakeData) => void;
  onCancel: () => void;
  embedded?: boolean;
}

const AmbientBackground: React.FC = () => {
  const particles = useMemo(() => 
    Array.from({ length: 30 }, (_, i) => ({
      id: i,
      size: 2 + Math.random() * 3,
      x: Math.random() * 100,
      y: Math.random() * 100,
      duration: 3 + Math.random() * 3,
      delay: Math.random() * 2,
      opacity: 0.15 + Math.random() * 0.2
    })), []
  );

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <motion.div
        className="absolute w-[600px] h-[600px] rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(249, 115, 22, 0.08) 0%, transparent 70%)',
          top: '-20%',
          right: '-10%',
          filter: 'blur(60px)'
        }}
        animate={{
          scale: [1, 1.1, 1],
          opacity: [0.4, 0.6, 0.4]
        }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute w-[500px] h-[500px] rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(239, 68, 68, 0.06) 0%, transparent 70%)',
          bottom: '-15%',
          left: '-5%',
          filter: 'blur(50px)'
        }}
        animate={{
          scale: [1, 1.15, 1],
          opacity: [0.3, 0.5, 0.3]
        }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
      />
      
      {particles.map((particle) => (
        <motion.div
          key={particle.id}
          className="absolute rounded-full bg-orange-400"
          style={{
            width: particle.size,
            height: particle.size,
            left: `${particle.x}%`,
            top: `${particle.y}%`,
            opacity: particle.opacity
          }}
          animate={{
            opacity: [particle.opacity * 0.5, particle.opacity, particle.opacity * 0.5],
            scale: [0.8, 1, 0.8]
          }}
          transition={{
            duration: particle.duration,
            repeat: Infinity,
            delay: particle.delay,
            ease: 'easeInOut'
          }}
        />
      ))}
    </div>
  );
};

const PulsingAIAvatar: React.FC<{ isActive?: boolean; size?: 'sm' | 'md' }> = ({ isActive = false, size = 'sm' }) => {
  const dimensions = size === 'md' ? 'w-10 h-10' : 'w-8 h-8';
  const innerSize = size === 'md' ? 'w-4 h-4' : 'w-3 h-3';
  
  return (
    <div className="relative flex items-center justify-center">
      <motion.div
        className={`absolute ${dimensions} rounded-full`}
        style={{
          background: isActive 
            ? 'radial-gradient(circle, rgba(251, 146, 60, 0.4) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(251, 146, 60, 0.2) 0%, transparent 70%)'
        }}
        animate={isActive ? {
          scale: [1, 2.2, 1],
          opacity: [0.7, 0, 0.7]
        } : {
          scale: [1, 1.3, 1],
          opacity: [0.4, 0.2, 0.4]
        }}
        transition={{ 
          duration: isActive ? 1.2 : 3, 
          repeat: Infinity, 
          ease: isActive ? 'easeOut' : 'easeInOut' 
        }}
      />
      
      {isActive && (
        <motion.div
          className={`absolute ${dimensions} rounded-full`}
          style={{
            background: 'radial-gradient(circle, rgba(249, 115, 22, 0.25) 0%, transparent 60%)'
          }}
          animate={{
            scale: [1.2, 2.8, 1.2],
            opacity: [0.5, 0, 0.5]
          }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut', delay: 0.3 }}
        />
      )}
      
      <motion.div
        className={`${dimensions} rounded-full bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center shadow-lg relative z-10`}
        style={{
          boxShadow: isActive 
            ? '0 0 25px rgba(249, 115, 22, 0.5), 0 0 50px rgba(249, 115, 22, 0.25)'
            : '0 0 12px rgba(249, 115, 22, 0.2), 0 4px 12px rgba(0, 0, 0, 0.3)'
        }}
        animate={isActive ? {
          scale: [1, 1.15, 1],
        } : {
          scale: [1, 1.03, 1],
        }}
        transition={{ 
          duration: isActive ? 1 : 3, 
          repeat: Infinity, 
          ease: 'easeInOut' 
        }}
      >
        <motion.div
          className={`${innerSize} rounded-full bg-orange-200`}
          animate={isActive ? {
            scale: [1, 0.7, 1],
            opacity: [1, 0.6, 1]
          } : {
            scale: [1, 0.9, 1],
            opacity: [1, 0.85, 1]
          }}
          transition={{ 
            duration: isActive ? 1 : 3, 
            repeat: Infinity, 
            ease: 'easeInOut' 
          }}
        />
      </motion.div>
    </div>
  );
};

const ThinkingAnimation: React.FC = () => (
  <motion.div 
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -10 }}
    className="flex items-start gap-3 mb-4"
  >
    <div className="flex-shrink-0">
      <PulsingAIAvatar isActive={true} />
    </div>
    <div className="bg-gray-800/80 backdrop-blur-md border border-gray-700/50 rounded-2xl px-4 py-3 shadow-lg">
      <div className="flex items-center gap-1.5">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="w-2 h-2 rounded-full bg-orange-400"
            animate={{ 
              y: [0, -6, 0],
              opacity: [0.5, 1, 0.5]
            }}
            transition={{
              duration: 0.6,
              repeat: Infinity,
              delay: i * 0.15,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>
    </div>
  </motion.div>
);

const MessageBubble: React.FC<{
  role: 'user' | 'assistant';
  content: string;
  animated?: boolean;
  isLast?: boolean;
  onTypingProgress?: () => void;
}> = ({ role, content }) => {
  const isUser = role === 'user';
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`flex gap-3 mb-4 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {!isUser && (
        <div className="flex-shrink-0 mt-1">
          <PulsingAIAvatar isActive={false} />
        </div>
      )}
      
      <div className={`max-w-[80%] ${isUser ? 'ml-auto' : ''}`}>
        <motion.div 
          className={`
            px-4 py-3 rounded-2xl shadow-lg
            ${isUser 
              ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white' 
              : 'bg-gray-800/80 backdrop-blur-md text-slate-100 border border-gray-700/50'
            }
          `}
          whileHover={{ scale: 1.01 }}
          transition={{ duration: 0.2 }}
        >
          <div className="text-sm leading-relaxed whitespace-pre-wrap">
            {content}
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
      <div className="flex-shrink-0 mt-1">
        <PulsingAIAvatar isActive={true} />
      </div>
      <div className="max-w-[80%]">
        <motion.div className="bg-gray-800/80 backdrop-blur-md text-slate-100 border border-gray-700/50 px-4 py-3 rounded-2xl shadow-lg">
          <div className="text-sm leading-relaxed whitespace-pre-wrap">
            {content}
            <motion.span
              animate={{ opacity: [1, 0] }}
              transition={{ duration: 0.5, repeat: Infinity }}
              className="inline-block w-0.5 h-4 bg-orange-400 ml-0.5 align-middle"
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
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  };

  useEffect(() => {
    const timer = setTimeout(scrollToBottom, 50);
    return () => clearTimeout(timer);
  }, [messages, streamingState.content, showThinking]);

  const prevMessageCountRef = React.useRef(messages.length);
  const prevIsStreamingRef = React.useRef(false);
  
  useEffect(() => {
    if (messages.length > prevMessageCountRef.current && showThinking) {
      const lastMessage = messages[messages.length - 1];
      if (lastMessage.role === 'assistant') {
        setShowThinking(false);
      }
    }
    prevMessageCountRef.current = messages.length;
  }, [messages, showThinking]);
  
  useEffect(() => {
    if (prevIsStreamingRef.current && !streamingState.isStreaming && showThinking) {
      setShowThinking(false);
    }
    prevIsStreamingRef.current = streamingState.isStreaming;
  }, [streamingState.isStreaming, showThinking]);

  useEffect(() => {
    let cancelled = false;
    
    const initialize = async () => {
      resetStore();
      setIsInitializing(true);
      
      const session = await campaignIntakeService.createSession(organizationId);
      
      if (cancelled) return;
      
      if (session) {
        setTimeout(() => {
          if (cancelled) return;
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
    if (!inputMessage.trim() || streamingState.isStreaming || showThinking || !currentSession) return;

    const message = inputMessage.trim();
    setInputMessage('');
    
    addMessage({
      role: 'user',
      content: message,
      animated: false
    });
    
    setShowThinking(true);
    
    campaignIntakeService.sendMessage(currentSession.id, message, organizationId);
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
    <div className="relative flex flex-col h-full overflow-hidden">
      <AmbientBackground />
      
      <div 
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto px-4 py-4 relative z-10 min-h-0"
        style={{ scrollBehavior: 'smooth' }}
      >
        {isInitializing ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full mx-auto"
              />
              <motion.p
                className="mt-4 text-sm text-slate-400"
                animate={{ opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              >
                Starting conversation...
              </motion.p>
            </div>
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
              {showThinking && !streamingState.content && (
                <ThinkingAnimation />
              )}
            </AnimatePresence>

            {streamingState.content && (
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
            <div ref={messagesEndRef} className="h-2" />
          </>
        )}
      </div>

      {!isComplete && (
        <div className="sticky bottom-0 p-4 border-t border-slate-700/30 bg-slate-900/95 backdrop-blur-md flex-shrink-0 relative z-20">
          <div className="flex gap-3">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Type your message..."
              disabled={streamingState.isStreaming || showThinking || isInitializing}
              className="flex-1 px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl
                       text-white placeholder-slate-500 focus:outline-none focus:ring-2 
                       focus:ring-orange-500/30 focus:border-orange-500/30 disabled:opacity-50
                       transition-all duration-200"
            />
            <motion.button
              onClick={handleSendMessage}
              disabled={!inputMessage.trim() || streamingState.isStreaming || showThinking || isInitializing}
              className="px-4 py-3 bg-gradient-to-br from-orange-500 to-orange-600 hover:from-orange-400 
                       hover:to-orange-500 text-white rounded-xl transition-all duration-200
                       disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-orange-500/20"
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
    </div>
  );

  if (embedded) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex flex-col h-full min-h-0 overflow-hidden"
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
                w-full max-w-3xl h-[85vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {chatContent}
      </motion.div>
    </motion.div>
  );
};

export default CampaignIntakeChatbot;
