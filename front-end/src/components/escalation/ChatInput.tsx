import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Send, Loader2, X } from 'lucide-react';

interface ChatInputProps {
  onSendMessage: (message: string) => void;
  disabled?: boolean;
  placeholder?: string;
  isStreaming?: boolean;
  onAbortStream?: () => void;
}

export const ChatInput: React.FC<ChatInputProps> = ({ 
  onSendMessage, 
  disabled = false,
  placeholder = "Type your message...",
  isStreaming = false,
  onAbortStream
}) => {
  const [message, setMessage] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim() && !disabled && !isStreaming) {
      onSendMessage(message.trim());
      setMessage('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isStreaming) {
        onAbortStream?.();
      } else {
        handleSubmit(e);
      }
    }
  };

  const handleAbort = () => {
    onAbortStream?.();
  };

  useEffect(() => {
    if (!disabled && !isStreaming && inputRef.current) {
      inputRef.current.focus();
    }
  }, [disabled, isStreaming]);

  return (
    <motion.form 
      onSubmit={handleSubmit}
      className="flex gap-2 p-3 bg-slate-900/50 backdrop-blur-sm border-t border-slate-700/50 flex-shrink-0"
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.2 }}
    >
      <div className="flex-1 relative">
        <input
          ref={inputRef}
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder={isStreaming ? "AI is thinking..." : placeholder}
          disabled={disabled}
          className="
            w-full px-3 py-2 bg-slate-800/80 border border-slate-600/50 
            rounded-lg text-white placeholder-slate-400
            focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50
            disabled:opacity-50 disabled:cursor-not-allowed
            transition-all duration-200 text-sm
          "
        />
      </div>
      
      <motion.button
        type={isStreaming ? "button" : "submit"}
        onClick={isStreaming ? handleAbort : undefined}
        disabled={disabled || (!message.trim() && !isStreaming)}
        className={`
          px-3 py-2 rounded-lg font-medium
          transition-all duration-200 shadow-lg min-w-[3rem]
          ${isStreaming
            ? 'bg-gradient-to-br from-red-500 to-red-600 hover:from-red-400 hover:to-red-500'
            : 'bg-gradient-to-br from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600'
          }
          text-white
          disabled:opacity-50 disabled:cursor-not-allowed
        `}
        whileHover={!disabled ? { scale: 1.05 } : {}}
        whileTap={!disabled ? { scale: 0.95 } : {}}
      >
        {isStreaming ? (
          <X size={16} />
        ) : disabled ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Send size={16} />
        )}
      </motion.button>
    </motion.form>
  );
};