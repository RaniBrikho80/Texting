import React, { useState, useRef, useEffect } from 'react';
import { Send, Smile, Paperclip, BookTemplate as Template, Loader2, AlertCircle, MessageSquare } from 'lucide-react';
import { usePortalData } from '../../hooks/usePortalData';
import { motion, AnimatePresence } from 'framer-motion';

interface SMSThreadProps {
  leadId: string;
}

export function SMSThread({ leadId }: SMSThreadProps) {
  const { smsData, smsTemplates, getSmsMessages, sendSMS, markMessagesAsRead } = usePortalData();
  const [message, setMessage] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const thread = smsData[leadId];

  // Fetch messages when component mounts or leadId changes
  useEffect(() => {
    if (leadId) {
      getSmsMessages(leadId).catch(console.error);
    }
  }, [leadId, getSmsMessages]);

  useEffect(() => {
    if (thread && !thread.loading) {
      markMessagesAsRead(leadId);
    }
  }, [leadId, thread?.loading, markMessagesAsRead]);

  useEffect(() => {
    if (thread?.messages) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [thread?.messages]);

  const handleSend = async () => {
    if (!message.trim() || sending) return;
    
    setSending(true);
    const messageText = message;
    setMessage('');
    
    try {
      await sendSMS(leadId, messageText);
    } catch (error) {
      console.error('Failed to send SMS:', error);
    } finally {
      setSending(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const insertTemplate = (template: string) => {
    setMessage(template);
    setShowTemplates(false);
    textareaRef.current?.focus();
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  if (!thread || thread.loading) {
    return (
      <div className="flex flex-col h-96 border border-theme rounded-xl overflow-hidden surface-card backdrop-blur-xl">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <Loader2 className="w-8 h-8 text-purple-400 animate-spin mx-auto mb-4" />
            <p className="text-theme-secondary">Loading messages...</p>
          </div>
        </div>
      </div>
    );
  }

  if (thread.error) {
    return (
      <div className="flex flex-col h-96 border border-theme rounded-xl overflow-hidden surface-card backdrop-blur-xl">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <AlertCircle className="w-8 h-8 text-red-400 mx-auto mb-4" />
            <p className="text-red-600 dark:text-red-300">{thread.error}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-96 border border-theme rounded-xl overflow-hidden surface-card backdrop-blur-xl">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {thread.messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex ${msg.direction === 'inbound' ? 'justify-start' : 'justify-end'}`}
          >
            <div
              className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                msg.direction === 'inbound'
                  ? 'bg-gray-100 dark:bg-slate-700/50 text-theme-primary border border-theme'
                  : 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white'
              }`}
            >
              <p className="text-sm">{msg.message_body}</p>
              <div className={`flex items-center gap-2 mt-1 text-xs ${
                msg.direction === 'inbound' ? 'text-theme-tertiary' : 'text-purple-200'
              }`}>
                <span>{formatTime(msg.timestamp)}</span>
                {msg.direction === 'outbound' && (
                  <span className="flex items-center gap-1">
                    {msg.status === 'pending' && <Loader2 className="w-3 h-3 animate-spin" />}
                    {msg.status === 'failed' && <AlertCircle className="w-3 h-3 text-red-400" />}
                    {msg.status === 'sent' && '✓'}
                    {msg.status === 'delivered' && '✓✓'}
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Message Composer */}
      <div className="border-t border-theme p-4 bg-gray-50 dark:bg-slate-800/30">
        {/* Templates dropdown */}
        <AnimatePresence>
          {showTemplates && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-3 p-3 bg-gray-100 dark:bg-slate-700/50 rounded-lg border border-theme"
            >
              <h4 className="font-medium text-theme-primary mb-2">Quick Templates</h4>
              <div className="space-y-1">
                {smsTemplates.map((template) => (
                  <button
                    key={template.id}
                    onClick={() => insertTemplate(template.template_body)}
                    className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-200 dark:hover:bg-slate-600/50 rounded transition-colors"
                  >
                    <div className="font-medium text-theme-primary">{template.name}</div>
                    <div className="text-theme-secondary truncate">{template.template_body}</div>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-end gap-2">
          <div className="flex-1">
            <textarea
              ref={textareaRef}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Type a message..."
              rows={1}
              className="w-full px-3 py-2 border border-theme rounded-lg 
                       focus:ring-2 focus:ring-purple-400/20 focus:border-purple-400 
                       resize-none bg-white dark:bg-slate-700/50 text-theme-primary placeholder-slate-400 backdrop-blur-sm"
              style={{ maxHeight: '100px' }}
            />
          </div>
          
          <div className="flex items-center gap-1">
            <motion.button
              onClick={() => setShowTemplates(!showTemplates)}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50 transition-all duration-200"
              title="Templates"
            >
              <Template className="w-4 h-4" />
            </motion.button>
            
            <motion.button
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50 transition-all duration-200"
              title="Emoji"
            >
              <Smile className="w-4 h-4" />
            </motion.button>
            
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50 transition-all duration-200"
              title="Attach file"
            >
              <Paperclip className="w-4 h-4" />
            </motion.button>
            
            <motion.button
              onClick={handleSend}
              disabled={!message.trim() || sending}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="p-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg 
                       hover:from-purple-700 hover:to-indigo-700 transition-colors disabled:opacity-50 
                       disabled:cursor-not-allowed shadow-lg hover:shadow-xl"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
}