import React from 'react';
import { motion } from 'framer-motion';
import { Message } from '../../types/escalation-chat.types';
import TypewriterText from '../TypewriterText';
import { AIAvatar } from './AIAvatar';

interface MessageBubbleProps {
  message: Message;
  isLast: boolean;
  onTypingProgress?: () => void; // New prop for scroll trigger
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({ message, isLast, onTypingProgress }) => {
  const isUser = message.role === 'user';
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`flex gap-3 mb-4 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {/* Avatar */}
      {!isUser && (
        <div className="flex-shrink-0">
          <AIAvatar size="md" isActive={isLast && message.animated} />
        </div>
      )}
      
      {/* Message Content */}
      <div className={`max-w-[85%] ${isUser ? 'ml-auto' : 'mr-auto'}`}>
        <motion.div 
          className={`
            px-4 py-3 rounded-2xl shadow-lg backdrop-blur-sm
            ${isUser 
              ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white ml-auto' 
              : 'bg-slate-800/90 text-slate-100 border border-slate-700/50'
            }
          `}
          whileHover={{ scale: 1.02 }}
          transition={{ duration: 0.2 }}
        >
          {isUser ? (
            <p className="text-sm leading-relaxed">{message.content}</p>
          ) : (
            <div className="text-sm leading-relaxed">
              {message.animated && isLast ? (
                <TypewriterText 
                  text={message.content} 
                  delayPerChar={8}
                  onCharacterTyped={onTypingProgress}
                />
              ) : (
                <p className="whitespace-pre-wrap">{message.content}</p>
              )}
            </div>
          )}
        </motion.div>
        
        {/* Timestamp */}
        <p className={`text-xs text-slate-500 mt-1 ${isUser ? 'text-right' : 'text-left'}`}>
          {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </motion.div>
  );
};