import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, X, Send, Minimize2, User, XCircle, Phone, Headphones } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';
import { useTheme } from '../contexts/ThemeContext';
import ReopenTicketModal from './ReopenTicketModal';
import PhoneSupportModal from './PhoneSupportModal';

// Pulsing orange AI avatar component (matches AI Consultant style)
const PulsingAIAvatar: React.FC<{ isActive?: boolean; size?: 'sm' | 'md' }> = ({ isActive = false, size = 'sm' }) => {
  const dimensions = size === 'md' ? 'w-10 h-10' : 'w-8 h-8';
  const innerSize = size === 'md' ? 'w-4 h-4' : 'w-3 h-3';
  
  return (
    <div className="relative flex items-center justify-center flex-shrink-0">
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

// Thinking animation (shows when AI is generating response)
const ThinkingAnimation: React.FC = () => (
  <motion.div 
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -10 }}
    className="flex items-start gap-2 mb-2"
  >
    <PulsingAIAvatar isActive={true} />
    <div>
      <div className="text-xs text-gray-500 mb-1">AI Assistant</div>
      <div className="bg-white rounded-lg px-4 py-3 shadow-sm">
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
    </div>
  </motion.div>
);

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
  closed_by_type?: 'user' | 'staff';
  allow_reopen?: boolean;
  reopen_prompt_shown?: boolean;
}

const SupportChatWidget: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [currentTicket, setCurrentTicket] = useState<Ticket | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [closedTicket, setClosedTicket] = useState<Ticket | null>(null);
  const [isReceptionistModalOpen, setIsReceptionistModalOpen] = useState(false);
  const [showPhoneSupportModal, setShowPhoneSupportModal] = useState(false);
  const [showSupportOptions, setShowSupportOptions] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const { user } = useAuth();
  const { currentOrganizationId: organizationId } = useOrganization();
  const { theme } = useTheme();

  // Use relative URLs for API calls - they go through Vite proxy in dev
  // In production, these are served from the same origin

  // Listen for receptionist modal open/close events
  useEffect(() => {
    const handleReceptionistModalOpen = (e: CustomEvent) => {
      setIsReceptionistModalOpen(e.detail.isOpen);
    };

    window.addEventListener('receptionist-modal-open', handleReceptionistModalOpen as EventListener);
    return () => {
      window.removeEventListener('receptionist-modal-open', handleReceptionistModalOpen as EventListener);
    };
  }, []);

  // Scroll to bottom of messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Check for existing active ticket on mount
  useEffect(() => {
    if (!user || !organizationId) return;

    const checkExistingTicket = async () => {
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(`/api/v1/support/tickets/active`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organizationId
          }
        });

        const data = await response.json();
        
        if (data.ticket) {
          // Check if ticket is closed and hasn't shown reopen prompt
          if (data.ticket.status === 'closed' && !data.ticket.reopen_prompt_shown) {
            setClosedTicket(data.ticket);
          } else if (data.ticket.status !== 'closed') {
            // Load active ticket
            setCurrentTicket(data.ticket);
            loadTicketMessages(data.ticket.id);
          }
        }
      } catch (error) {
        console.error('[SupportChat] Error checking existing ticket:', {
          message: error instanceof Error ? error.message : 'Unknown error',
          error
        });
      }
    };

    checkExistingTicket();
  }, [user, organizationId]);

  // Load message history for a ticket
  const loadTicketMessages = async (ticketId: string) => {
    if (!organizationId) return;
    
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`/api/v1/support/tickets/${ticketId}/messages`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId
        }
      });

      const data = await response.json();
      if (data.messages) {
        setMessages(data.messages);
      }
    } catch (error) {
      console.error('[SupportChat] Error loading messages:', error);
    }
  };

  // Track current ticket ID for socket room joining
  const currentTicketIdRef = useRef<string | null>(null);
  
  // Update the ref when currentTicket changes
  useEffect(() => {
    currentTicketIdRef.current = currentTicket?.id || null;
  }, [currentTicket?.id]);

  // Initialize Socket.io connection - stable connection that doesn't recreate on ticket change
  useEffect(() => {
    if (!user || !organizationId) return;

    const token = localStorage.getItem('jwt_token');
    // Use current origin for socket connection - Vite proxy handles the routing
    const socket = io('/support', {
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
      // Join current ticket room if we have one
      if (currentTicketIdRef.current) {
        console.log('[SupportChat] Joining ticket room on connect:', currentTicketIdRef.current);
        socket.emit('join_ticket', currentTicketIdRef.current);
      }
    });

    socket.on('support:new_message', (message: Message) => {
      console.log('[SupportChat] Received support:new_message:', message?.id, message?.sender_type);
      // Hide thinking animation when AI responds
      if (message.sender_type === 'ai') {
        console.log('[SupportChat] AI message received, hiding thinking animation');
        setIsAiThinking(false);
      }
      setMessages(prev => [...prev, message]);
      // Use functional update to avoid stale closure on isOpen
      setUnreadCount(prev => prev + 1);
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

    socket.on('support:ticket_closed', (data: { ticketId: string; closedBy: string; allowReopen: boolean }) => {
      if (data.ticketId === currentTicket?.id) {
        const updatedTicket = { 
          ...currentTicket, 
          status: 'closed', 
          closed_by_type: data.closedBy as 'user' | 'staff', 
          allow_reopen: data.allowReopen,
          reopen_prompt_shown: false
        };
        
        setCurrentTicket(updatedTicket);
        
        // Add system message
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          sender_type: 'ai',
          sender_name: 'System',
          message_text: `This conversation has been ${data.closedBy === 'staff' ? 'closed by support staff' : 'ended'}. ${data.allowReopen ? 'You can reopen it or start a new conversation.' : 'Please start a new conversation if you need further assistance.'}`,
          created_at: new Date().toISOString()
        }]);
        
        // If staff closed it, prepare to show reopen modal on next open
        if (data.closedBy === 'staff') {
          setClosedTicket(updatedTicket);
        }
      }
    });

    socket.on('support:ticket_reopened', (data: { ticketId: string }) => {
      if (data.ticketId === currentTicket?.id) {
        setCurrentTicket(prev => prev ? { ...prev, status: 'open' } : null);
        
        // Add system message
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          sender_type: 'ai',
          sender_name: 'System',
          message_text: 'This conversation has been reopened. Feel free to continue.',
          created_at: new Date().toISOString()
        }]);
      }
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
    };
  }, [user, organizationId]); // Stable connection - only recreate when auth changes
  
  // Join ticket room when ticket changes (separate from socket lifecycle)
  useEffect(() => {
    if (currentTicket?.id && socketRef.current?.connected) {
      console.log('[SupportChat] Joining ticket room:', currentTicket.id);
      socketRef.current.emit('join_ticket', currentTicket.id);
    }
  }, [currentTicket?.id]);

  // Create new ticket
  const createTicket = async () => {
    if (!user || !organizationId) return;

    setIsLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`/api/v1/support/tickets`, {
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

    // Prevent sending messages to closed tickets
    if (currentTicket.status === 'closed') {
      alert('This conversation is closed. Please reopen it or start a new conversation.');
      return;
    }

    const tempMessage: Message = {
      id: Date.now().toString(),
      sender_type: 'user',
      sender_name: user.email || 'You',
      message_text: inputMessage,
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, tempMessage]);
    const messageToSend = inputMessage;
    setInputMessage('');
    
    // Show thinking animation immediately
    setIsAiThinking(true);
    
    // Fallback: hide thinking after 30s if no response (prevents stuck animation)
    const thinkingTimeout = setTimeout(() => {
      setIsAiThinking(false);
    }, 30000);

    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(`/api/v1/support/tickets/${currentTicket.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          message: messageToSend
        })
      });
      // AI response will come through socket and hide thinking animation
    } catch (error) {
      console.error('[SupportChat] Error sending message:', error);
      clearTimeout(thinkingTimeout);
      setIsAiThinking(false);
    }
  };

  // Close ticket (user ending conversation)
  const endConversation = async () => {
    if (!currentTicket || !organizationId) return;

    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(`/api/v1/support/tickets/${currentTicket.id}/close`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          reason: 'User ended conversation'
        })
      });

      // Update UI
      setCurrentTicket(null);
      setMessages([]);
      setIsOpen(false);
    } catch (error) {
      console.error('[SupportChat] Error ending conversation:', error);
    }
  };

  // Reopen ticket
  const handleReopenTicket = async () => {
    if (!closedTicket || !organizationId) return;

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`/api/v1/support/tickets/${closedTicket.id}/reopen`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId
        }
      });

      const data = await response.json();
      if (data.ticket) {
        setCurrentTicket(data.ticket);
        await loadTicketMessages(data.ticket.id);
        socketRef.current?.emit('join_ticket', data.ticket.id);
      }

      setShowReopenModal(false);
      setClosedTicket(null);
    } catch (error) {
      console.error('[SupportChat] Error reopening ticket:', error);
      alert('Unable to reopen ticket. Please start a new conversation.');
      handleStartNewTicket();
    }
  };

  // Start new ticket (after closed ticket)
  const handleStartNewTicket = async () => {
    if (closedTicket && organizationId) {
      try {
        const token = localStorage.getItem('jwt_token');
        await fetch(`/api/v1/support/tickets/${closedTicket.id}/mark-prompt-shown`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organizationId
          }
        });
      } catch (error) {
        console.error('[SupportChat] Error marking prompt shown:', error);
      }
    }

    setShowReopenModal(false);
    setClosedTicket(null);
    setCurrentTicket(null);
    setMessages([]);
  };

  const handleOpen = () => {
    setIsOpen(true);
    setIsMinimized(false);
    setUnreadCount(0);
    
    // Check if we need to show reopen modal after opening
    if (closedTicket && !closedTicket.reopen_prompt_shown) {
      setShowReopenModal(true);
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
  
  // Don't render if receptionist modal is open
  if (isReceptionistModalOpen) return null;

  return (
    <>
      {/* Reopen Ticket Modal */}
      <ReopenTicketModal
        isOpen={showReopenModal}
        onReopen={handleReopenTicket}
        onNewTicket={handleStartNewTicket}
        onClose={() => setShowReopenModal(false)}
        allowReopen={closedTicket?.allow_reopen ?? true}
      />

      {/* Phone Support Modal */}
      <PhoneSupportModal
        isOpen={showPhoneSupportModal}
        onClose={() => setShowPhoneSupportModal(false)}
      />

      {/* Support Options Popup */}
      <AnimatePresence>
        {showSupportOptions && !isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="fixed bottom-24 right-6 z-50 bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 p-2 min-w-[200px]"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400 px-3 py-2 font-medium">
              How would you like help?
            </div>
            <button
              onClick={() => {
                setShowSupportOptions(false);
                handleOpen();
              }}
              className="w-full flex items-center gap-3 px-3 py-3 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors text-left"
            >
              <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-full flex items-center justify-center">
                <MessageCircle className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="font-medium text-slate-800 dark:text-white">Live Chat</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Chat with support</div>
              </div>
            </button>
            <button
              onClick={() => {
                setShowSupportOptions(false);
                setShowPhoneSupportModal(true);
              }}
              className="w-full flex items-center gap-3 px-3 py-3 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors text-left"
            >
              <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-amber-500 rounded-full flex items-center justify-center">
                <Phone className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="font-medium text-slate-800 dark:text-white">Call Me</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">AI calls you in seconds</div>
              </div>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chat Widget Button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowSupportOptions(!showSupportOptions)}
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-full shadow-lg hover:shadow-xl transition-all duration-300 flex items-center gap-2 text-white font-medium
                     ${theme === 'dark' 
                       ? 'bg-gradient-to-br from-purple-600 to-indigo-600 hover:shadow-purple-500/50' 
                       : 'bg-gradient-to-br from-purple-500 to-pink-600 hover:shadow-purple-400/50'}`}
          >
            <Headphones className="w-5 h-5" />
            <span className="text-sm">Support</span>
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
                    {currentTicket?.status === 'closed' 
                      ? 'Conversation Closed' 
                      : currentTicket?.ai_handled 
                        ? 'AI Assistant' 
                        : 'We\'re here to help'}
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
                        {message.sender_type === 'ai' ? (
                          <PulsingAIAvatar isActive={false} size="sm" />
                        ) : (
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                            message.sender_type === 'staff'
                              ? 'bg-blue-100 text-blue-600'
                              : 'bg-gray-300 text-gray-600'
                          }`}>
                            <User className="w-4 h-4" />
                          </div>
                        )}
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
                            <p className="text-sm whitespace-pre-wrap">{message.message_text}</p>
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
                  
                  {/* AI Thinking Animation */}
                  <AnimatePresence>
                    {isAiThinking && <ThinkingAnimation />}
                  </AnimatePresence>
                  
                  <div ref={messagesEndRef} />
                </div>

                {/* Action Bar (End Conversation button) */}
                {currentTicket && currentTicket.status !== 'closed' && (
                  <div className="px-4 py-2 bg-gray-100 border-t border-gray-200">
                    <button
                      onClick={endConversation}
                      className="text-xs text-red-600 hover:text-red-700 font-medium flex items-center gap-1"
                    >
                      <XCircle className="w-3 h-3" />
                      End Conversation
                    </button>
                  </div>
                )}

                {/* Input */}
                <div className="p-4 border-t border-gray-200">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      onKeyPress={handleKeyPress}
                      placeholder={
                        currentTicket?.status === 'closed'
                          ? 'Conversation closed...'
                          : currentTicket 
                            ? 'Type your message...' 
                            : 'Describe your issue...'
                      }
                      disabled={isLoading || currentTicket?.status === 'closed'}
                      className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 
                               focus:ring-purple-500 focus:border-transparent outline-none
                               text-gray-900 placeholder-gray-400 disabled:bg-gray-100 disabled:cursor-not-allowed"
                    />
                    <button
                      onClick={currentTicket ? sendMessage : createTicket}
                      disabled={!inputMessage.trim() || isLoading || currentTicket?.status === 'closed'}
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
