import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Send, 
  Loader2, 
  AlertCircle,
  User,
  Clock,
  CheckCheck,
  Check
} from 'lucide-react';
import { fetchWithAuth } from '../lib/fetchWithAuth';
import { useNotifications } from './NotificationSystem';
import { io, Socket } from 'socket.io-client';

interface Message {
  id: string;
  campaign_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: 'prompt_engineer' | 'user' | 'master_admin' | 'customer';
  sender_interface: 'organization' | 'prompt_engineer';
  message: string;
  is_read: boolean;
  created_at: string;
}

interface MessagingPanelProps {
  campaignId: string;
  campaignName: string;
  currentUserId: string;
  currentUserRole: 'prompt_engineer' | 'user';
  entityType?: 'campaign' | 'receptionist'; // Add entity type detection
}

export function MessagingPanel({ 
  campaignId, 
  campaignName,
  currentUserId,
  currentUserRole,
  entityType = 'campaign'
}: MessagingPanelProps) {
  const isReceptionist = entityType === 'receptionist';
  const entityLabel = isReceptionist ? 'receptionist' : 'campaign';
  const { addNotification } = useNotifications();
  
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [recipientId, setRecipientId] = useState<string | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);

  // Initialize Socket.IO connection
  useEffect(() => {
    const socketUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';
    
    // Get auth token from localStorage (Supabase stores it with a dynamic key)
    const getAuthToken = () => {
      const keys = Object.keys(localStorage);
      const authKey = keys.find(key => key.includes('auth-token'));
      if (authKey) {
        try {
          const data = JSON.parse(localStorage.getItem(authKey) || '{}');
          return data.access_token || null;
        } catch {
          return null;
        }
      }
      return null;
    };

    const token = getAuthToken();
    
    const newSocket = io(socketUrl, {
      auth: {
        token: token ? `Bearer ${token}` : ''
      },
      transports: ['websocket', 'polling']
    });

    newSocket.on('connect', () => {
      console.log('[MessagingPanel] Socket connected');
      // Join campaign room
      newSocket.emit('campaign:join', campaignId);
    });

    newSocket.on('disconnect', () => {
      console.log('[MessagingPanel] Socket disconnected');
    });

    // Listen for new messages
    newSocket.on('campaign:message', (message: Message) => {
      if (message.campaign_id === campaignId) {
        setMessages(prev => {
          // Avoid duplicates
          if (prev.some(m => m.id === message.id)) {
            return prev;
          }
          return [...prev, message].sort((a, b) => 
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          );
        });

        // Mark as read if it's not from the current interface
        // Messages from the same interface (organization<->organization or prompt_engineer<->prompt_engineer) are "mine"
        const currentInterface = currentUserRole === 'prompt_engineer' ? 'prompt_engineer' : 'organization';
        const isFromCurrentInterface = message.sender_interface === currentInterface;
        
        if (!isFromCurrentInterface) {
          markMessageAsRead(message.id);
        }

        // Scroll to bottom
        setTimeout(() => scrollToBottom(), 100);
      }
    });

    // Listen for message read events
    newSocket.on('campaign:message:read', (data: { message_id: string }) => {
      setMessages(prev => 
        prev.map(m => m.id === data.message_id ? { ...m, is_read: true } : m)
      );
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [campaignId, currentUserId]);

  // Load messages (includes recipient info from backend)
  useEffect(() => {
    loadMessages();
  }, [campaignId]);

  // Scroll to bottom when messages change
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ 
      behavior: 'smooth',
      block: 'nearest'
    });
  };

  const loadMessages = async () => {
    try {
      setLoading(true);
      setError(null);

      // Use different endpoint based on entity type
      const endpoint = isReceptionist
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaignId}/messages`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaignId}/messages`;

      const response = await fetchWithAuth(endpoint);

      if (response.ok) {
        const data = await response.json();
        
        // Handle both success and failure cases from backend
        if (data.success || data.messages) {
          // Sort messages by created_at ascending
          const sortedMessages = (data.messages || []).sort((a: Message, b: Message) => 
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          );
          setMessages(sortedMessages);
          
          // Set recipient ID from backend response
          if (data.recipient_id) {
            setRecipientId(data.recipient_id);
          } else {
            // No recipient available (e.g., no prompt engineer assigned)
            setError(data.error || 'Unable to send messages at this time');
          }
          
          // Mark unread messages as read (only messages from other interface)
          const currentInterface = currentUserRole === 'prompt_engineer' ? 'prompt_engineer' : 'organization';
          const unreadMessages = (data.messages || []).filter((m: Message) => {
            if (m.is_read) return false;
            
            const isFromCurrentInterface = m.sender_interface === currentInterface;
            
            return !isFromCurrentInterface;
          });
          
          for (const msg of unreadMessages) {
            await markMessageAsRead(msg.id);
          }
          
          // Scroll to bottom after loading messages
          setTimeout(() => scrollToBottom(), 100);
        } else {
          throw new Error(data.error || 'Failed to load messages');
        }
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to load messages');
      }
    } catch (error) {
      console.error('Error loading messages:', error);
      setError(error instanceof Error ? error.message : 'Failed to load messages');
    } finally {
      setLoading(false);
    }
  };

  const markMessageAsRead = async (messageId: string) => {
    try {
      // Use different endpoint based on entity type
      const endpoint = isReceptionist
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaignId}/messages/${messageId}/read`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaignId}/messages/${messageId}/read`;
      
      await fetchWithAuth(endpoint, {
        method: 'PATCH'
      });
    } catch (error) {
      console.error('Error marking message as read:', error);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!newMessage.trim() || sending) return;

    if (!recipientId) {
      setError('Unable to send message: recipient not found');
      addNotification({
        type: 'error',
        title: 'Failed to Send',
        message: 'Unable to send message: recipient not found',
        duration: 5000
      });
      return;
    }

    try {
      setSending(true);
      setError(null);

      // Determine which interface is sending the message
      const senderInterface = currentUserRole === 'prompt_engineer' ? 'prompt_engineer' : 'organization';

      // Use different endpoint based on entity type
      const endpoint = isReceptionist
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaignId}/messages`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaignId}/messages`;

      const response = await fetchWithAuth(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            body: newMessage.trim(),
            recipient_id: recipientId,
            sender_interface: senderInterface
          })
        }
      );

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setNewMessage('');
          messageInputRef.current?.focus();
          
          // Message will be added via Socket.IO event
          addNotification({
            type: 'success',
            title: 'Message Sent',
            message: 'Your message has been sent',
            duration: 2000
          });
        } else {
          throw new Error(data.error || 'Failed to send message');
        }
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to send message');
      }
    } catch (error) {
      console.error('Error sending message:', error);
      setError(error instanceof Error ? error.message : 'Failed to send message');
      
      addNotification({
        type: 'error',
        title: 'Failed to Send',
        message: error instanceof Error ? error.message : 'Failed to send message',
        duration: 5000
      });
    } finally {
      setSending(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage(e as any);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getMessageStatus = (message: Message) => {
    // Only show status for messages from the current interface
    const currentInterface = currentUserRole === 'prompt_engineer' ? 'prompt_engineer' : 'organization';
    const isFromCurrentInterface = message.sender_interface === currentInterface;
    
    if (!isFromCurrentInterface) return null;
    
    return message.is_read ? (
      <CheckCheck className="w-4 h-4 text-blue-400" />
    ) : (
      <Check className="w-4 h-4 text-slate-400" />
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full py-12">
        <Loader2 className="w-8 h-8 animate-spin text-blue-400" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-slate-700">
        <h3 className="text-lg font-semibold text-white">{campaignName}</h3>
        <p className="text-sm text-slate-400">Campaign Discussion</p>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 p-4 bg-red-500/10 border border-red-500/20 rounded-xl"
          >
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <span className="text-red-400">{error}</span>
          </motion.div>
        )}

        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-16 h-16 bg-slate-700/30 rounded-full flex items-center justify-center mb-4">
              <Send className="w-8 h-8 text-slate-500" />
            </div>
            <p className="text-slate-400 text-lg">No messages yet</p>
            <p className="text-slate-500 text-sm mt-2">Start the conversation by sending a message below</p>
          </div>
        ) : (
          <AnimatePresence>
            {messages.map((message) => {
              // Determine if this message is from the current interface
              // Messages from the same interface (organization<->organization or prompt_engineer<->prompt_engineer) are "mine"
              const currentInterface = currentUserRole === 'prompt_engineer' ? 'prompt_engineer' : 'organization';
              const isCurrentUser = message.sender_interface === currentInterface;
              
              return (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className={`flex gap-3 ${isCurrentUser ? 'flex-row-reverse' : ''}`}
                >
                  {/* Avatar */}
                  <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
                    isCurrentUser ? 'bg-blue-500/20' : 'bg-slate-700'
                  }`}>
                    <User className={`w-5 h-5 ${isCurrentUser ? 'text-blue-400' : 'text-slate-400'}`} />
                  </div>

                  {/* Message Content */}
                  <div className={`flex-1 max-w-[70%] ${isCurrentUser ? 'items-end' : 'items-start'} flex flex-col`}>
                    <div className={`flex items-center gap-2 mb-1 ${isCurrentUser ? 'flex-row-reverse' : ''}`}>
                      <span className="text-sm font-medium text-slate-300">{message.sender_name}</span>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatTime(message.created_at)}
                      </span>
                    </div>
                    
                    <div className={`px-4 py-3 rounded-2xl ${
                      isCurrentUser 
                        ? 'bg-blue-600 text-white rounded-tr-sm' 
                        : 'bg-slate-700/50 text-slate-100 rounded-tl-sm'
                    }`}>
                      <p className="text-sm whitespace-pre-wrap break-words">{message.message}</p>
                    </div>

                    {/* Read Status */}
                    {isCurrentUser && (
                      <div className="mt-1 flex items-center gap-1">
                        {getMessageStatus(message)}
                        <span className="text-xs text-slate-500">
                          {message.is_read ? 'Read' : 'Sent'}
                        </span>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 border-t border-slate-700">
        <form onSubmit={handleSendMessage} className="flex gap-3">
          <textarea
            ref={messageInputRef}
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type your message... (Press Enter to send, Shift+Enter for new line)"
            rows={2}
            disabled={sending}
            className="flex-1 px-4 py-3 bg-slate-700/50 border border-slate-600 rounded-xl 
                     text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                     focus:ring-blue-500/50 focus:border-blue-500/50 resize-none
                     disabled:opacity-50 disabled:cursor-not-allowed"
          />
          
          <button
            type="submit"
            disabled={sending || !newMessage.trim() || !recipientId}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-600 
                     disabled:cursor-not-allowed text-white rounded-xl font-medium 
                     transition-all duration-200 flex items-center gap-2"
          >
            {sending ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Sending...</span>
              </>
            ) : (
              <>
                <Send className="w-5 h-5" />
                <span>Send</span>
              </>
            )}
          </button>
        </form>
        
        <p className="text-xs text-slate-500 mt-2">
          Messages are visible to all team members assigned to this campaign
        </p>
      </div>
    </div>
  );
}
