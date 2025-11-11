import { useState, useEffect } from 'react';
import { MessageSquare, Send, Phone, User, AlertCircle } from 'lucide-react';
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

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (selectedConversation) {
      loadMessages(selectedConversation.id);
    }
  }, [selectedConversation]);

  const loadConversations = async () => {
    try {
      setLoading(true);
      const data = await textingApi.conversations.list();
      setConversations(data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load conversations');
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
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const getStatusColor = (status: string) => {
    const colors = {
      active: 'bg-green-500/20 text-green-300',
      interested: 'bg-blue-500/20 text-blue-300',
      not_interested: 'bg-slate-700/40 text-slate-300',
      stopped: 'bg-red-500/20 text-red-300',
      dnc: 'bg-red-500/20 text-red-300',
    };
    return colors[status as keyof typeof colors] || 'bg-slate-700/40 text-slate-300';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="bg-slate-900/60 backdrop-blur-xl rounded-lg border border-slate-700/40 h-[calc(100vh-12rem)] flex">
      <div className="w-1/3 border-r border-slate-700/40 flex flex-col">
        <div className="p-4 border-b border-slate-700/40">
          <h2 className="text-lg font-semibold text-white">Conversations</h2>
          <p className="text-sm text-slate-400">{conversations.length} total</p>
        </div>

        <div className="flex-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              <MessageSquare className="w-12 h-12 mx-auto mb-3 text-slate-500" />
              <p>No conversations yet</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/40">
              {conversations.map((conversation) => (
                <button
                  key={conversation.id}
                  onClick={() => setSelectedConversation(conversation)}
                  className={`w-full p-4 text-left hover:bg-slate-800/40 transition-colors ${
                    selectedConversation?.id === conversation.id ? 'bg-blue-500/10' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-slate-400" />
                      <span className="font-medium text-white">{conversation.external_phone}</span>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${getStatusColor(conversation.status)}`}>
                      {conversation.status}
                    </span>
                  </div>
                  
                  {conversation.classification && (
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span>Classification: {conversation.classification}</span>
                      {conversation.classification_confidence && (
                        <span>({Math.round(conversation.classification_confidence * 100)}%)</span>
                      )}
                    </div>
                  )}
                  
                  {conversation.last_message_at && (
                    <p className="text-xs text-slate-500 mt-1">
                      Last message: {format(new Date(conversation.last_message_at), 'MMM d, h:mm a')}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col">
        {selectedConversation ? (
          <>
            <div className="p-4 border-b border-slate-700/40 bg-slate-800/40">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-500/20 rounded-full flex items-center justify-center">
                    <User className="w-5 h-5 text-blue-300" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">{selectedConversation.external_phone}</h3>
                    <p className="text-sm text-slate-400">
                      {selectedConversation.classification || 'No classification yet'}
                    </p>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-sm ${getStatusColor(selectedConversation.status)}`}>
                  {selectedConversation.status}
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-800/20">
              {messages.length === 0 ? (
                <div className="text-center text-slate-400 py-8">
                  <MessageSquare className="w-12 h-12 mx-auto mb-3 text-slate-500" />
                  <p>No messages yet</p>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[70%] rounded-lg px-4 py-2 ${
                        message.direction === 'outbound'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-900/80 border border-slate-700/40 text-white'
                      }`}
                    >
                      <p className="text-sm">{message.body}</p>
                      <div className="flex items-center gap-2 mt-1">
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
                            {message.delivery_status}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-700/40 bg-slate-900/60">
              {error && (
                <div className="mb-3 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  {error}
                </div>
              )}
              
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder="Type a message..."
                  disabled={selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped'}
                  className="flex-1 px-4 py-2 bg-slate-800/60 border border-slate-700/40 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-slate-900/40 disabled:cursor-not-allowed text-white placeholder-slate-500"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={sending || !newMessage.trim() || selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped'}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  {sending ? 'Sending...' : 'Send'}
                </button>
              </div>
              
              {(selectedConversation.status === 'dnc' || selectedConversation.status === 'stopped') && (
                <p className="text-sm text-red-300 mt-2">
                  Cannot send messages to this contact (status: {selectedConversation.status})
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-400">
            <div className="text-center">
              <MessageSquare className="w-16 h-16 mx-auto mb-3 text-slate-500" />
              <p className="text-lg">Select a conversation to view messages</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
