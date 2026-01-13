import { useState, useEffect, useCallback } from 'react';
import { MessageSquare, Send, Phone, User, AlertCircle, Filter, Search, ChevronDown, X, CheckCircle, XCircle, Ban } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { textingApi } from '../../services/texting/textingApi';
import type { TextingConversation, TextingMessage } from '../../types/texting/conversations';
import { format } from 'date-fns';
import { useNotifications } from '../NotificationSystem';
import { ThreadListSkeleton, MessageDetailSkeleton } from '../ui/TextingSkeletons';
import { useTextingSocket, mapSocketMessageToLocal, mapSocketConversationToLocal, type SocketTextingMessage, type SocketTextingConversation } from '../../hooks/useTextingSocket';

export function TextingConversationsPanel() {
  const { addNotification } = useNotifications();
  const [conversations, setConversations] = useState<TextingConversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<TextingConversation | null>(null);
  const [messages, setMessages] = useState<TextingMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messagesLoading, setMessagesLoading] = useState(false);
  
  const [campaignFilter, setCampaignFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [classificationFilter, setClassificationFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const handleNewMessage = useCallback((conversationId: string, socketMessage: SocketTextingMessage) => {
    const mappedMessage = mapSocketMessageToLocal(socketMessage);
    
    if (selectedConversation?.id === conversationId) {
      setMessages(prev => {
        const exists = prev.some(m => m.id === mappedMessage.id);
        if (exists) return prev;
        const updated = [...prev, mappedMessage as unknown as TextingMessage];
        return updated.sort((a, b) => 
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });
    }
    
    setConversations(prev => prev.map(conv => 
      conv.id === conversationId 
        ? { ...conv, last_message_at: mappedMessage.created_at }
        : conv
    ));

    if (socketMessage.direction === 'inbound') {
      addNotification({
        type: 'info',
        title: 'New Message',
        message: `New SMS from ${socketMessage.fromPhone}`,
        duration: 5000
      });
    }
  }, [selectedConversation?.id, addNotification]);

  const handleConversationUpdated = useCallback((socketConv: SocketTextingConversation) => {
    const mappedConv = mapSocketConversationToLocal(socketConv);
    
    setConversations(prev => prev.map(conv => 
      conv.id === mappedConv.id 
        ? { 
            ...conv, 
            status: mappedConv.status as TextingConversation['status'],
            classification: mappedConv.classification as TextingConversation['classification'],
            last_message_at: mappedConv.last_message_at,
            updated_at: mappedConv.updated_at
          }
        : conv
    ));
  }, []);

  const handleNewConversation = useCallback((socketConv: SocketTextingConversation) => {
    const mappedConv = mapSocketConversationToLocal(socketConv);
    
    setConversations(prev => {
      const exists = prev.some(c => c.id === mappedConv.id);
      if (exists) return prev;
      return [mappedConv as unknown as TextingConversation, ...prev];
    });

    addNotification({
      type: 'info',
      title: 'New Conversation',
      message: `New conversation started with ${socketConv.contactPhone}`,
      duration: 5000
    });
  }, [addNotification]);

  const { isConnected } = useTextingSocket({
    onNewMessage: handleNewMessage,
    onConversationUpdated: handleConversationUpdated,
    onNewConversation: handleNewConversation
  });

  useEffect(() => {
    loadConversations();
  }, [campaignFilter]);

  useEffect(() => {
    if (selectedConversation) {
      loadMessages(selectedConversation.id);
    }
  }, [selectedConversation]);

  const loadConversations = async () => {
    try {
      setLoading(true);
      setError(null);
      const params: any = {};
      
      if (campaignFilter !== 'all') {
        params.campaign_id = campaignFilter;
      }
      
      console.log('[ConversationsPanel] Loading conversations with params:', params);
      const data = await textingApi.conversations.list(params);
      console.log('[ConversationsPanel] Loaded conversations:', data.length, 'items');
      setConversations(data);
    } catch (err: any) {
      const errorMessage = err.response?.data?.error || err.message || 'Failed to load conversations';
      console.error('[ConversationsPanel] Error loading conversations:', errorMessage, err);
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async (conversationId: string) => {
    try {
      setMessagesLoading(true);
      const data = await textingApi.conversations.messages.list(conversationId);
      setMessages(data.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Failed to load messages';
      setError(errorMsg);
      addNotification({
        type: 'error',
        title: 'Load Failed',
        message: errorMsg,
        duration: 5000
      });
    } finally {
      setMessagesLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !selectedConversation) return;

    try {
      setSending(true);
      await textingApi.conversations.messages.send({
        conversation_id: selectedConversation.id,
        body: newMessage.trim(),
      });
      setNewMessage('');
      await loadMessages(selectedConversation.id);
      const updatedConversations = await textingApi.conversations.list(
        campaignFilter !== 'all' ? { campaign_id: campaignFilter } : {}
      );
      setConversations(updatedConversations);
      
      const refreshedConversation = updatedConversations.find(c => c.id === selectedConversation.id);
      if (refreshedConversation) {
        setSelectedConversation(refreshedConversation);
      }
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Failed to send message';
      addNotification({
        type: 'error',
        title: 'Send Failed',
        message: errorMsg,
        duration: 5000
      });
    } finally {
      setSending(false);
    }
  };

  const getStatusColor = (status: string) => {
    const colors = {
      active: 'bg-green-500/20 text-green-300 border-green-500/30',
      interested: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
      not_interested: 'bg-slate-700/40 text-slate-300 border-slate-600/30',
      stopped: 'bg-red-500/20 text-red-300 border-red-500/30',
      dnc: 'bg-red-500/20 text-red-300 border-red-500/30',
    };
    return colors[status as keyof typeof colors] || 'bg-slate-700/40 text-slate-300 border-slate-600/30';
  };

  const getClassificationBadge = (classification?: string) => {
    if (!classification) return null;
    
    const badges = {
      INTERESTED: { color: 'bg-green-500/20 text-green-300 border-green-500/30', icon: '✓' },
      NOT_INTERESTED: { color: 'bg-slate-700/40 text-slate-300 border-slate-600/30', icon: '✗' },
      STOP: { color: 'bg-red-500/20 text-red-300 border-red-500/30', icon: '⊗' },
      UNKNOWN: { color: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30', icon: '?' },
    };
    
    const badge = badges[classification as keyof typeof badges];
    if (!badge) return null;
    
    return (
      <span className={`text-xs px-2 py-0.5 rounded-full border ${badge.color} inline-flex items-center gap-1`}>
        <span>{badge.icon}</span>
        <span>{classification}</span>
      </span>
    );
  };

  const filteredConversations = conversations.filter(conv => {
    // Search filter
    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase();
      const phoneMatch = conv.external_phone?.toLowerCase().includes(searchLower);
      const nameMatch = conv.lead?.full_name?.toLowerCase().includes(searchLower);
      const campaignMatch = conv.campaign?.name?.toLowerCase().includes(searchLower);
      if (!(phoneMatch || nameMatch || campaignMatch)) return false;
    }
    
    // Status filter
    if (statusFilter !== 'all' && conv.status !== statusFilter) {
      return false;
    }
    
    // Classification filter
    if (classificationFilter !== 'all' && conv.classification !== classificationFilter) {
      return false;
    }
    
    return true;
  });

  const uniqueCampaigns = Array.from(
    new Set(
      conversations
        .filter(c => c.campaign_id)
        .map(c => JSON.stringify({ id: c.campaign_id, name: c.campaign?.name || 'Unknown Campaign' }))
    )
  ).map(c => JSON.parse(c));

  const clearAllFilters = () => {
    setStatusFilter('all');
    setClassificationFilter('all');
    setCampaignFilter('all');
    setSearchQuery('');
  };

  const activeFilterCount = 
    (statusFilter !== 'all' ? 1 : 0) + 
    (classificationFilter !== 'all' ? 1 : 0) + 
    (campaignFilter !== 'all' ? 1 : 0);

  if (loading) {
    return (
      <div className="h-[calc(100vh-12rem)] grid grid-cols-1 xl:grid-cols-[280px_360px_1fr] lg:grid-cols-[280px_1fr] gap-4">
        {/* Filters Sidebar Skeleton */}
        <div className="hidden lg:flex flex-col gap-4">
          <div className="bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-700/40 p-4 h-64 animate-pulse">
            <div className="h-6 bg-slate-700/40 rounded w-24 mb-4" />
            <div className="space-y-3">
              <div className="h-10 bg-slate-700/40 rounded" />
              <div className="h-10 bg-slate-700/40 rounded" />
              <div className="h-10 bg-slate-700/40 rounded" />
            </div>
          </div>
        </div>
        {/* Thread List Skeleton */}
        <ThreadListSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Premium Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-slate-900/80 via-blue-900/20 to-slate-900/80 backdrop-blur-xl rounded-xl border border-blue-500/20 p-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500/30 to-indigo-500/30 rounded-xl flex items-center justify-center border border-blue-500/30">
              <MessageSquare className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">SMS Conversations</h2>
              <p className="text-xs text-slate-400">Manage and respond to lead messages</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {/* Real-time Connection Status */}
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full border ${
              isConnected 
                ? 'bg-emerald-500/10 border-emerald-500/30' 
                : 'bg-slate-700/30 border-slate-600/30'
            }`}>
              <span className={`w-2 h-2 rounded-full ${
                isConnected 
                  ? 'bg-emerald-400 animate-pulse shadow-lg shadow-emerald-500/50' 
                  : 'bg-slate-500'
              }`} />
              <span className={`text-xs font-medium ${isConnected ? 'text-emerald-300' : 'text-slate-400'}`}>
                {isConnected ? 'Live' : 'Offline'}
              </span>
            </div>
            {/* Conversation Count */}
            <div className="text-right">
              <p className="text-2xl font-bold text-white">{filteredConversations.length}</p>
              <p className="text-xs text-slate-400">{activeFilterCount > 0 ? 'Filtered' : 'Total'}</p>
            </div>
          </div>
        </div>
      </motion.div>

      <div className="h-[calc(100vh-16rem)] grid grid-cols-1 xl:grid-cols-[280px_360px_1fr] lg:grid-cols-[280px_1fr] gap-4">
      {/* Pane 1: Filters Sidebar */}
      <motion.div 
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        className="hidden lg:flex flex-col gap-4"
      >
        {/* Filter Header */}
        <div className="bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-700/40 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Filter className="w-5 h-5 text-blue-400" />
              Filters
            </h3>
            {activeFilterCount > 0 && (
              <button
                onClick={clearAllFilters}
                className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                Clear All
              </button>
            )}
          </div>

          {/* Status Filter */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-300 mb-2">Status</label>
            <div className="space-y-1.5">
              {[
                { value: 'all', label: 'All Statuses', icon: null },
                { value: 'active', label: 'Active', icon: CheckCircle, color: 'text-green-400' },
                { value: 'interested', label: 'Interested', icon: CheckCircle, color: 'text-blue-400' },
                { value: 'not_interested', label: 'Not Interested', icon: XCircle, color: 'text-slate-400' },
                { value: 'stopped', label: 'Stopped', icon: Ban, color: 'text-red-400' },
                { value: 'dnc', label: 'Do Not Contact', icon: Ban, color: 'text-red-400' },
              ].map(({ value, label, icon: Icon, color }) => (
                <button
                  key={value}
                  onClick={() => setStatusFilter(value)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-all ${
                    statusFilter === value
                      ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                      : 'bg-slate-800/40 text-slate-300 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {Icon && <Icon className={`w-4 h-4 ${color}`} />}
                    <span>{label}</span>
                    {statusFilter === value && value !== 'all' && (
                      <span className="ml-auto text-xs bg-blue-500/20 px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Classification Filter */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-300 mb-2">Classification</label>
            <div className="space-y-1.5">
              {[
                { value: 'all', label: 'All Classifications' },
                { value: 'INTERESTED', label: 'Interested', color: 'bg-green-500/20 text-green-300' },
                { value: 'NOT_INTERESTED', label: 'Not Interested', color: 'bg-slate-700/40 text-slate-300' },
                { value: 'STOP', label: 'Stop', color: 'bg-red-500/20 text-red-300' },
                { value: 'UNKNOWN', label: 'Unknown', color: 'bg-yellow-500/20 text-yellow-300' },
              ].map(({ value, label, color }) => (
                <button
                  key={value}
                  onClick={() => setClassificationFilter(value)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-all ${
                    classificationFilter === value
                      ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                      : 'bg-slate-800/40 text-slate-300 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {value !== 'all' && (
                      <span className={`px-2 py-0.5 rounded text-xs ${color}`}>
                        {label}
                      </span>
                    )}
                    {value === 'all' && <span>{label}</span>}
                    {classificationFilter === value && value !== 'all' && (
                      <span className="ml-auto text-xs bg-blue-500/20 px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Campaign Filter */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Campaign</label>
            <div className="relative">
              <select
                value={campaignFilter}
                onChange={(e) => setCampaignFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-800/60 border border-slate-700/40 rounded-lg text-white text-sm appearance-none cursor-pointer focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="all">All Campaigns</option>
                {uniqueCampaigns.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="bg-gradient-to-br from-blue-500/10 to-indigo-500/10 backdrop-blur-xl rounded-xl border border-blue-500/20 p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Active</span>
              <span className="text-sm font-semibold text-green-400">
                {conversations.filter(c => c.status === 'active').length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Interested</span>
              <span className="text-sm font-semibold text-blue-400">
                {conversations.filter(c => c.status === 'interested').length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Stopped</span>
              <span className="text-sm font-semibold text-red-400">
                {conversations.filter(c => c.status === 'stopped' || c.status === 'dnc').length}
              </span>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Pane 2: Thread List (hidden on <xl when conversation is selected) */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className={`bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-700/40 flex flex-col overflow-hidden ${
          selectedConversation ? 'hidden xl:flex' : 'flex'
        }`}
      >
        {/* Thread List Header */}
        <div className="p-4 border-b border-slate-700/40 bg-slate-800/40">
          <h2 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
            {isConnected && (
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" title="Live updates enabled" />
            )}
            <MessageSquare className="w-5 h-5 text-blue-400" />
            Conversations
          </h2>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or phone..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-800/60 border border-slate-700/40 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-white placeholder-slate-500 text-sm"
            />
          </div>
        </div>

        {/* Thread List Content */}
        <div className="flex-1 overflow-y-auto">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              <MessageSquare className="w-16 h-16 mx-auto mb-4 text-slate-500" />
              <p className="font-medium text-lg mb-2">No conversations found</p>
              <p className="text-sm text-slate-500 mb-4">
                {searchQuery || activeFilterCount > 0
                  ? 'Try adjusting your filters' 
                  : 'Conversations will appear here when you start messaging'}
              </p>
              {activeFilterCount > 0 && (
                <button
                  onClick={clearAllFilters}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                >
                  Clear All Filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-800/40">
              {filteredConversations.map((conversation) => (
                <motion.button
                  key={conversation.id}
                  onClick={() => setSelectedConversation(conversation)}
                  whileHover={{ x: 4 }}
                  whileTap={{ scale: 0.99 }}
                  className={`w-full p-4 text-left transition-all duration-200 ${
                    selectedConversation?.id === conversation.id 
                      ? 'bg-gradient-to-r from-blue-500/15 to-transparent border-l-4 border-blue-400 shadow-lg shadow-blue-500/5' 
                      : 'hover:bg-slate-800/60 border-l-4 border-transparent hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 border transition-all ${
                      selectedConversation?.id === conversation.id
                        ? 'bg-gradient-to-br from-blue-500/30 to-indigo-500/30 border-blue-400/50'
                        : 'bg-gradient-to-br from-blue-500/20 to-purple-500/20 border-blue-500/30'
                    }`}>
                      <User className="w-6 h-6 text-blue-300" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between mb-1">
                        <p className="font-semibold text-white truncate">
                          {conversation.lead?.full_name || 'Unknown Lead'}
                        </p>
                        {conversation.last_message_at && (
                          <p className="text-xs text-slate-500 flex-shrink-0 ml-2">
                            {format(new Date(conversation.last_message_at), 'MMM d')}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-1.5">
                        <Phone className="w-3 h-3" />
                        <span>{conversation.external_phone}</span>
                      </div>
                      {conversation.campaign && (
                        <div className="text-xs text-slate-500 mb-2 flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" />
                          <span className="truncate">{conversation.campaign.name}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        {getClassificationBadge(conversation.classification)}
                        <span className={`px-2 py-0.5 rounded-full text-xs border ${getStatusColor(conversation.status)}`}>
                          {conversation.status}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </div>
      </motion.div>

      {/* Pane 3: Conversation Details (shows when conversation selected) */}
      {selectedConversation && (
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          transition={{ delay: 0.1 }}
          className="flex flex-col bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-700/40 overflow-hidden"
        >
            {/* Conversation Header */}
            <div className="p-5 border-b border-slate-700/40 bg-gradient-to-r from-slate-900/80 to-slate-800/60 backdrop-blur-sm">
              <div className="flex items-center justify-between">
                {/* Back Button (mobile/tablet) */}
                <button
                  onClick={() => setSelectedConversation(null)}
                  className="xl:hidden p-2 hover:bg-slate-700/40 rounded-lg transition-colors text-slate-300 mr-2"
                  aria-label="Back to conversations"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-gradient-to-br from-blue-500/30 to-purple-500/30 rounded-full flex items-center justify-center border-2 border-blue-500/40 shadow-lg">
                    <User className="w-7 h-7 text-blue-300" />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-xl mb-1">
                      {selectedConversation.lead?.full_name || 'Unknown Lead'}
                    </h3>
                    <div className="flex items-center gap-3 text-sm text-slate-400">
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" />
                        {selectedConversation.external_phone}
                      </span>
                      {selectedConversation.campaign && (
                        <>
                          <span className="text-slate-600">•</span>
                          <span className="flex items-center gap-1">
                            <MessageSquare className="w-3.5 h-3.5" />
                            {selectedConversation.campaign.name}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getClassificationBadge(selectedConversation.classification)}
                  <span className={`px-3 py-1.5 rounded-lg text-sm font-medium border ${getStatusColor(selectedConversation.status)}`}>
                    {selectedConversation.status}
                  </span>
                </div>
              </div>
            </div>

            {/* Warning Banner for DNC/Stopped */}
            {(selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped') && (
              <div className="px-5 py-3 bg-red-500/10 border-b border-red-500/30">
                <p className="text-sm text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  <span className="font-medium">
                    Cannot send messages to this contact (status: {selectedConversation.status})
                  </span>
                </p>
              </div>
            )}

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4" style={{
              backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.05) 1px, transparent 0)',
              backgroundSize: '40px 40px'
            }}>
              {messagesLoading ? (
                <MessageDetailSkeleton />
              ) : messages.length === 0 ? (
                <div className="text-center text-slate-400 py-16">
                  <div className="w-20 h-20 bg-gradient-to-br from-blue-500/10 to-purple-500/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-blue-500/20">
                    <MessageSquare className="w-10 h-10 text-blue-400/50" />
                  </div>
                  <p className="text-lg font-semibold text-slate-300 mb-2">No messages yet</p>
                  <p className="text-sm text-slate-500">Start the conversation using the message box below</p>
                </div>
              ) : (
                <AnimatePresence>
                  {messages.map((message) => (
                    <motion.div
                      key={message.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex ${message.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[70%] rounded-2xl px-4 py-3 shadow-lg ${
                          message.direction === 'outbound'
                            ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white'
                            : 'bg-slate-800/80 border border-slate-700/50 text-white backdrop-blur-sm'
                        }`}
                      >
                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.body}</p>
                        <div className="flex items-center gap-2 mt-2">
                          <p className={`text-xs ${
                            message.direction === 'outbound' ? 'text-blue-100' : 'text-slate-400'
                          }`}>
                            {format(new Date(message.created_at), 'h:mm a')}
                          </p>
                          {message.direction === 'outbound' && (
                            <span className={`text-xs ${
                              message.delivery_status === 'delivered' ? 'text-blue-100' :
                              message.delivery_status === 'failed' ? 'text-red-300' :
                              'text-blue-200'
                            }`}>
                              • {message.delivery_status}
                            </span>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>

            {/* Message Input */}
            <div className="p-5 border-t border-slate-700/40 bg-gradient-to-r from-slate-900/80 to-slate-800/60 backdrop-blur-sm">
              {error && (
                <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              
              <div className="flex gap-3">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                  placeholder={
                    selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped'
                      ? 'Cannot message this contact'
                      : 'Type your message...'
                  }
                  disabled={selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped'}
                  className="flex-1 px-4 py-3 bg-slate-800/60 border border-slate-700/40 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-slate-900/40 disabled:cursor-not-allowed text-white placeholder-slate-500 transition-all text-sm"
                  aria-label="Message input"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={sending || !newMessage.trim() || selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped'}
                  className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-lg shadow-blue-900/30 font-medium"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                  <span>{sending ? 'Sending...' : 'Send'}</span>
                </button>
              </div>
            </div>
        </motion.div>
      )}

      {/* Empty State for xl screens when no conversation selected */}
      {!selectedConversation && (
        <div className="hidden xl:flex flex-col items-center justify-center bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-700/40 p-8">
          <div className="text-center max-w-md">
            <div className="w-32 h-32 bg-gradient-to-br from-blue-500/10 to-purple-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-blue-500/20">
              <MessageSquare className="w-16 h-16 text-blue-400/50" />
            </div>
            <h3 className="text-2xl font-bold text-slate-300 mb-2">Select a conversation</h3>
            <p className="text-sm text-slate-500">Choose a contact from the list to view messages and start chatting</p>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
