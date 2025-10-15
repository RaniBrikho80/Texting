import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, X, Send, Minimize2, User, Bot } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';

interface Message {
  id: string;
  sender_type: 'user' | 'staff' | 'ai';
  sender_name: string;
  message_text: string;
  created_at: string;
}

interface Ticket {
  id: string;
  status: string;
  subject: string;
  ai_handled: boolean;
}

const SupportChatWidget: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [currentTicket, setCurrentTicket] = useState<Ticket | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const { user } = useAuth();
  const { currentOrganizationId: organizationId } = useOrganization();

  // Scroll to bottom of messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Initialize Socket.io connection
  useEffect(() => {
    if (!user || !organizationId) return;

    const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000';
    const token = localStorage.getItem('jwt_token');
    const socket = io(`${API_BASE_URL}/support`, {
      path: '/api/v1/socket.io/',
      auth: {
        token
      },
      query: {
        organizationId
      }
    });

    socket.on('connect', () => {
      console.log('[SupportChat] Socket connected');
    });

    socket.on('support:new_message', (message: Message) => {
      setMessages(prev => [...prev, message]);
      if (!isOpen) {
        setUnreadCount(prev => prev + 1);
      }
    });

    socket.on('support:ai_joined', () => {
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        sender_type: 'ai',
        sender_name: 'AI Assistant',
        message_text: 'AI Assistant has joined the conversation and will help you shortly.',
        created_at: new Date().toISOString()
      }]);
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
    };
  }, [user, organizationId, isOpen]);

  // Create new ticket
  const createTicket = async () => {
    if (!user || !organizationId) return;

    setIsLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/support/tickets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          subject: 'Support Request',
          category: 'general',
          priority: 'medium',
          message: inputMessage
        })
      });

      const data = await response.json();
      setCurrentTicket(data.ticket);
      
      // Join ticket room
      socketRef.current?.emit('join_ticket', data.ticket.id);

      // Add initial message to UI
      if (inputMessage) {
        setMessages([{
          id: Date.now().toString(),
          sender_type: 'user',
          sender_name: user.email || 'You',
          message_text: inputMessage,
          created_at: new Date().toISOString()
        }]);
        setInputMessage('');
      }
    } catch (error) {
      console.error('[SupportChat] Error creating ticket:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Send message
  const sendMessage = async () => {
    if (!inputMessage.trim() || !currentTicket || !user || !organizationId) return;

    const tempMessage: Message = {
      id: Date.now().toString(),
      sender_type: 'user',
      sender_name: user.email || 'You',
      message_text: inputMessage,
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, tempMessage]);
    setInputMessage('');

    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/support/tickets/${currentTicket.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          message: inputMessage
        })
      });
    } catch (error) {
      console.error('[SupportChat] Error sending message:', error);
    }
  };

  const handleOpen = () => {
    setIsOpen(true);
    setIsMinimized(false);
    setUnreadCount(0);
    
    if (!currentTicket && inputMessage) {
      createTicket();
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    setIsMinimized(false);
  };

  const handleMinimize = () => {
    setIsMinimized(true);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (currentTicket) {
        sendMessage();
      } else {
        createTicket();
      }
    }
  };

  if (!user) return null;

  return (
    <>
      {/* Chat Widget Button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={handleOpen}
            className="fixed bottom-6 right-6 z-50 w-14 h-14 bg-gradient-to-br from-purple-600 to-indigo-600 
                     rounded-full shadow-lg hover:shadow-xl transition-shadow duration-300
                     flex items-center justify-center text-white"
          >
            <MessageCircle className="w-6 h-6" />
            {unreadCount > 0 && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold 
                         rounded-full w-5 h-5 flex items-center justify-center"
              >
                {unreadCount}
              </motion.div>
            )}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ 
              opacity: 1, 
              y: 0, 
              scale: 1,
              height: isMinimized ? '60px' : '500px'
            }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-50 w-96 bg-white rounded-lg shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <MessageCircle className="w-5 h-5" />
                <div>
                  <h3 className="font-semibold">Support Chat</h3>
                  <p className="text-xs opacity-90">
                    {currentTicket?.ai_handled ? 'AI Assistant' : 'We\'re here to help'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleMinimize}
                  className="hover:bg-white/20 rounded p-1 transition-colors"
                >
                  <Minimize2 className="w-4 h-4" />
                </button>
                <button
                  onClick={handleClose}
                  className="hover:bg-white/20 rounded p-1 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Chat Content */}
            {!isMinimized && (
              <>
                {/* Messages */}
                <div className="h-80 overflow-y-auto p-4 space-y-4 bg-gray-50">
                  {messages.length === 0 && !currentTicket && (
                    <div className="text-center text-gray-500 mt-20">
                      <MessageCircle className="w-12 h-12 mx-auto mb-3 opacity-50" />
                      <p className="text-sm">Start a conversation with our support team</p>
                    </div>
                  )}

                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.sender_type === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`flex items-start gap-2 max-w-[80%] ${
                        message.sender_type === 'user' ? 'flex-row-reverse' : 'flex-row'
                      }`}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          message.sender_type === 'ai' 
                            ? 'bg-purple-100 text-purple-600' 
                            : message.sender_type === 'staff'
                            ? 'bg-blue-100 text-blue-600'
                            : 'bg-gray-300 text-gray-600'
                        }`}>
                          {message.sender_type === 'ai' ? (
                            <Bot className="w-4 h-4" />
                          ) : (
                            <User className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <div className={`text-xs text-gray-500 mb-1 ${
                            message.sender_type === 'user' ? 'text-right' : 'text-left'
                          }`}>
                            {message.sender_name}
                          </div>
                          <div className={`rounded-lg p-3 ${
                            message.sender_type === 'user'
                              ? 'bg-purple-600 text-white'
                              : 'bg-white text-gray-800'
                          }`}>
                            <p className="text-sm">{message.message_text}</p>
                          </div>
                          <div className={`text-xs text-gray-400 mt-1 ${
                            message.sender_type === 'user' ? 'text-right' : 'text-left'
                          }`}>
                            {new Date(message.created_at).toLocaleTimeString([], { 
                              hour: '2-digit', 
                              minute: '2-digit' 
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input */}
                <div className="p-4 border-t border-gray-200">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      onKeyPress={handleKeyPress}
                      placeholder={currentTicket ? 'Type your message...' : 'Describe your issue...'}
                      disabled={isLoading}
                      className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 
                               focus:ring-purple-500 focus:border-transparent outline-none
                               text-gray-900 placeholder-gray-400"
                    />
                    <button
                      onClick={currentTicket ? sendMessage : createTicket}
                      disabled={!inputMessage.trim() || isLoading}
                      className="bg-purple-600 text-white p-2 rounded-lg hover:bg-purple-700 
                               disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default SupportChatWidget;
