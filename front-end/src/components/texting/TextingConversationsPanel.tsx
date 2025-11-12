import { useState, useEffect } from 'react';
import { MessageSquare, Send, Phone, User, AlertCircle, Filter, Search, ChevronDown } from 'lucide-react';
import { textingApi } from '../../services/texting/textingApi';
import type { TextingConversation, TextingMessage } from '../../types/texting/conversations';
import { format } from 'date-fns';

export function TextingConversationsPanel() {
  const [conversations, setConversations] = useState<TextingConversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<TextingConversation | null>(null);
  const [messages, setMessages] = useState<TextingMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [campaignFilter, setCampaignFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);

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
      const data = await textingApi.conversations.messages.list(conversationId);
      setMessages(data.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load messages');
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
      alert(err.response?.data?.error || 'Failed to send message');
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
    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase();
      const phonematch = conv.external_phone?.toLowerCase().includes(searchLower);
      const nameMatch = conv.lead?.full_name?.toLowerCase().includes(searchLower);
      const campaignMatch = conv.campaign?.name?.toLowerCase().includes(searchLower);
      return phonematch || nameMatch || campaignMatch;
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="bg-slate-900/60 backdrop-blur-xl rounded-lg border border-slate-700/40 h-[calc(100vh-12rem)] flex flex-col lg:flex-row overflow-hidden">
      <div className="w-full lg:w-1/3 border-b lg:border-b-0 lg:border-r border-slate-700/40 flex flex-col">
        <div className="p-4 border-b border-slate-700/40 bg-slate-800/40">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-white">Conversations</h2>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="p-2 hover:bg-slate-700/40 rounded-lg transition-colors text-slate-300"
            >
              <Filter className="w-4 h-4" />
            </button>
          </div>

          {showFilters && (
            <div className="space-y-3 mb-3 p-3 bg-slate-900/40 rounded-lg border border-slate-700/40">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Campaign</label>
                <div className="relative">
                  <select
                    value={campaignFilter}
                    onChange={(e) => setCampaignFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-800/60 border border-slate-700/40 rounded-lg text-white text-sm appearance-none cursor-pointer focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="all">All Conversations</option>
                    {uniqueCampaigns.map((campaign) => (
                      <option key={campaign.id} value={campaign.id}>
                        Voice: {campaign.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                </div>
              </div>
            </div>
          )}

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or phone..."
              className="w-full pl-10 pr-4 py-2 bg-slate-800/60 border border-slate-700/40 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-white placeholder-slate-500 text-sm"
            />
          </div>
          
          <p className="text-sm text-slate-400 mt-2">
            {filteredConversations.length} conversation{filteredConversations.length !== 1 ? 's' : ''}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              <MessageSquare className="w-12 h-12 mx-auto mb-3 text-slate-500" />
              <p className="font-medium mb-1">No conversations found</p>
              <p className="text-sm text-slate-500">
                {searchQuery || campaignFilter !== 'all' 
                  ? 'Try adjusting your filters' 
                  : 'Conversations will appear here when you start messaging'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/40">
              {filteredConversations.map((conversation) => (
                <button
                  key={conversation.id}
                  onClick={() => setSelectedConversation(conversation)}
                  className={`w-full p-4 text-left hover:bg-slate-800/40 transition-colors ${
                    selectedConversation?.id === conversation.id ? 'bg-blue-500/10 border-l-2 border-blue-400' : ''
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <div className="w-10 h-10 bg-gradient-to-br from-blue-500/20 to-purple-500/20 rounded-full flex items-center justify-center flex-shrink-0 border border-blue-500/30">
                        <User className="w-5 h-5 text-blue-300" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-white truncate">
                          {conversation.lead?.full_name || 'Unknown Lead'}
                        </p>
                        <div className="flex items-center gap-1 text-xs text-slate-400">
                          <Phone className="w-3 h-3" />
                          <span>{conversation.external_phone}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0 ml-2">
                      {getClassificationBadge(conversation.classification)}
                    </div>
                  </div>
                  
                  {conversation.campaign && (
                    <div className="text-xs text-slate-400 mb-1 flex items-center gap-1">
                      <MessageSquare className="w-3 h-3" />
                      <span className="truncate">{conversation.campaign.name}</span>
                    </div>
                  )}
                  
                  {conversation.last_message_at && (
                    <p className="text-xs text-slate-500">
                      {format(new Date(conversation.last_message_at), 'MMM d, h:mm a')}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col bg-slate-800/20">
        {selectedConversation ? (
          <>
            <div className="p-4 border-b border-slate-700/40 bg-slate-900/60 backdrop-blur-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-gradient-to-br from-blue-500/30 to-purple-500/30 rounded-full flex items-center justify-center border border-blue-500/40">
                    <User className="w-6 h-6 text-blue-300" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white text-lg">
                      {selectedConversation.lead?.full_name || 'Unknown Lead'}
                    </h3>
                    <div className="flex items-center gap-2">
                      <p className="text-sm text-slate-400 flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {selectedConversation.external_phone}
                      </p>
                      {selectedConversation.campaign && (
                        <>
                          <span className="text-slate-600">•</span>
                          <p className="text-sm text-slate-400">
                            {selectedConversation.campaign.name}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getClassificationBadge(selectedConversation.classification)}
                  <span className={`px-3 py-1 rounded-full text-sm border ${getStatusColor(selectedConversation.status)}`}>
                    {selectedConversation.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{
              backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.05) 1px, transparent 0)',
              backgroundSize: '40px 40px'
            }}>
              {messages.length === 0 ? (
                <div className="text-center text-slate-400 py-12">
                  <MessageSquare className="w-16 h-16 mx-auto mb-3 text-slate-500" />
                  <p className="text-lg font-medium">No messages yet</p>
                  <p className="text-sm text-slate-500 mt-1">Start the conversation below</p>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.direction === 'outbound' ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2 duration-200`}
                  >
                    <div
                      className={`max-w-[75%] lg:max-w-[60%] rounded-2xl px-4 py-2.5 shadow-sm ${
                        message.direction === 'outbound'
                          ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white'
                          : 'bg-slate-900/80 border border-slate-700/40 text-white'
                      }`}
                    >
                      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.body}</p>
                      <div className="flex items-center gap-2 mt-1.5">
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
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-700/40 bg-slate-900/60 backdrop-blur-sm">
              {error && (
                <div className="mb-3 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                  placeholder={
                    selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped'
                      ? 'Cannot message this contact'
                      : 'Type a message...'
                  }
                  disabled={selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped'}
                  className="flex-1 px-4 py-3 bg-slate-800/60 border border-slate-700/40 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-slate-900/40 disabled:cursor-not-allowed text-white placeholder-slate-500 transition-all"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={sending || !newMessage.trim() || selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped'}
                  className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-lg shadow-blue-900/30"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
                </button>
              </div>
              
              {(selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped') && (
                <p className="text-sm text-red-300 mt-2 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  Cannot send messages to this contact (status: {selectedConversation.status})
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-400">
            <div className="text-center">
              <div className="w-24 h-24 bg-gradient-to-br from-blue-500/10 to-purple-500/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-blue-500/20">
                <MessageSquare className="w-12 h-12 text-blue-400/50" />
              </div>
              <p className="text-lg font-medium text-slate-300">Select a conversation</p>
              <p className="text-sm text-slate-500 mt-1">Choose a contact to view messages and start chatting</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
