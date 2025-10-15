import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { io, Socket } from 'socket.io-client';

interface SupportTicket {
  id: string;
  organization_id: string;
  user_id: string;
  user_email: string;
  user_name: string;
  subject: string;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'assigned' | 'ai_handled' | 'resolved' | 'closed';
  assigned_to?: string;
  first_response_at?: string;
  resolved_at?: string;
  created_at: string;
  messages?: { count: number }[];
}

interface SupportMessage {
  id: string;
  ticket_id: string;
  sender_type: 'user' | 'staff' | 'ai';
  sender_id: string;
  sender_name: string;
  sender_email: string;
  message_text: string;
  created_at: string;
  read_by_user: boolean;
  read_by_staff: boolean;
}

interface Organization {
  id: string;
  name: string;
}

export default function StaffSupportPortal() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<string>('all');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  // Fetch organizations
  useEffect(() => {
    const fetchOrganizations = async () => {
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/me`,
          {
            headers: {
              'Authorization': `Bearer ${token}`
            }
          }
        );

        if (response.ok) {
          const data = await response.json();
          console.log('[StaffPortal] Organizations fetched:', data);
          // API returns array directly, not wrapped in { organizations: ... }
          const orgs = Array.isArray(data) ? data : [];
          setOrganizations(orgs);
          // Default to "All Organizations" - no auto-select
          setLoading(false);
        }
      } catch (error) {
        console.error('[StaffPortal] Error fetching organizations:', error);
        setLoading(false);
      }
    };

    if (user) {
      fetchOrganizations();
    }
  }, [user]);

  // Initialize Socket.io
  useEffect(() => {
    if (!user || !selectedOrg || selectedOrg === 'all') return;

    const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000';
    const token = localStorage.getItem('jwt_token');
    
    const newSocket = io(`${API_BASE_URL}/support`, {
      path: '/api/v1/socket.io/',
      auth: { token },
      query: { organizationId: selectedOrg }
    });

    newSocket.on('connect', () => {
      console.log('[StaffPortal] Socket connected');
    });

    newSocket.on('support:new_ticket', (data) => {
      console.log('[StaffPortal] New ticket:', data);
      fetchTickets();
    });

    newSocket.on('support:new_message', (message) => {
      console.log('[StaffPortal] New message:', message);
      if (selectedTicket && message.ticket_id === selectedTicket.id) {
        setMessages(prev => [...prev, message]);
      }
      fetchTickets();
    });

    newSocket.on('support:ticket_updated', (ticket) => {
      console.log('[StaffPortal] Ticket updated:', ticket);
      setTickets(prev => prev.map(t => t.id === ticket.id ? ticket : t));
      if (selectedTicket?.id === ticket.id) {
        setSelectedTicket(ticket);
      }
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, [user, selectedOrg]);

  // Fetch tickets
  const fetchTickets = async () => {
    if (!selectedOrg) return;
    
    try {
      const token = localStorage.getItem('jwt_token');
      const params = new URLSearchParams();
      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }

      // When "all" is selected, fetch tickets across all organizations
      const headers: Record<string, string> = {
        'Authorization': `Bearer ${token}`
      };
      
      // Only add org header if a specific org is selected
      if (selectedOrg !== 'all') {
        headers['X-Organization-ID'] = selectedOrg;
      }

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/support/tickets?${params}`,
        { headers }
      );

      if (response.ok) {
        const data = await response.json();
        setTickets(data.tickets || []);
      }
    } catch (error) {
      console.error('[StaffPortal] Error fetching tickets:', error);
    }
  };

  useEffect(() => {
    if (selectedOrg) {
      fetchTickets();
    }
  }, [statusFilter, selectedOrg]);

  // Fetch ticket messages
  const fetchMessages = async (ticketId: string, organizationId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/support/tickets/${ticketId}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organizationId
          }
        }
      );

      if (response.ok) {
        const data = await response.json();
        setMessages(data.messages || []);
        setSelectedTicket(data.ticket);
        
        if (socket) {
          socket.emit('join_ticket', ticketId);
        }
      }
    } catch (error) {
      console.error('[StaffPortal] Error fetching messages:', error);
    }
  };

  // Send message
  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedTicket) return;

    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/support/tickets/${selectedTicket.id}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': selectedTicket.organization_id
          },
          body: JSON.stringify({ message: newMessage })
        }
      );

      setNewMessage('');
    } catch (error) {
      console.error('[StaffPortal] Error sending message:', error);
    }
  };

  // Update ticket status
  const updateTicketStatus = async (status: string) => {
    if (!selectedTicket) return;

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/support/tickets/${selectedTicket.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': selectedTicket.organization_id
          },
          body: JSON.stringify({ status })
        }
      );

      if (response.ok) {
        const data = await response.json();
        setSelectedTicket(data.ticket);
        fetchTickets();
      }
    } catch (error) {
      console.error('[StaffPortal] Error updating status:', error);
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'bg-red-500/10 text-red-400 border-red-500/20';
      case 'high': return 'bg-orange-500/10 text-orange-400 border-orange-500/20';
      case 'medium': return 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20';
      case 'low': return 'bg-green-500/10 text-green-400 border-green-500/20';
      default: return 'bg-gray-500/10 text-gray-400 border-gray-500/20';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
      case 'assigned': return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'ai_handled': return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
      case 'resolved': return 'bg-green-500/10 text-green-400 border-green-500/20';
      case 'closed': return 'bg-gray-500/10 text-gray-400 border-gray-500/20';
      default: return 'bg-gray-500/10 text-gray-400 border-gray-500/20';
    }
  };

  const getOrganizationName = (organizationId: string) => {
    const org = organizations.find(o => o.id === organizationId);
    return org ? org.name : 'Unknown Organization';
  };

  return (
    <div className="h-screen flex flex-col bg-gradient-to-br from-gray-950 via-gray-900 to-gray-950">
      {/* Header */}
      <div className="bg-gray-900/50 backdrop-blur-sm border-b border-gray-800/50 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/select-org')}
              className="p-2 hover:bg-gray-800/50 rounded-lg transition-all group"
              title="Back to Organization Selection"
            >
              <svg className="w-5 h-5 text-gray-400 group-hover:text-purple-400 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            </button>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
              <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
                Staff Support Portal
              </h1>
              <p className="text-sm text-gray-400">Manage customer support tickets</p>
            </div>
          </div>
          <div className="flex gap-3">
            <select
              value={selectedOrg}
              onChange={(e) => setSelectedOrg(e.target.value)}
              className="px-4 py-2 bg-gray-800/50 border border-gray-700/50 rounded-lg text-sm text-gray-200 focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 outline-none transition-all"
            >
              <option value="all">All Organizations</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>{org.name}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 bg-gray-800/50 border border-gray-700/50 rounded-lg text-sm text-gray-200 focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 outline-none transition-all"
            >
              <option value="all">All Tickets</option>
              <option value="open">Open</option>
              <option value="assigned">Assigned</option>
              <option value="ai_handled">AI Handled</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Ticket List */}
        <div className="w-1/3 bg-gray-900/30 border-r border-gray-800/50 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="relative">
                <div className="w-12 h-12 rounded-full border-4 border-gray-700 border-t-purple-500 animate-spin"></div>
              </div>
            </div>
          ) : tickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-500">
              <svg className="w-20 h-20 mb-4 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              <p className="text-lg">No tickets found</p>
              <p className="text-sm text-gray-600 mt-1">Tickets will appear here when customers reach out</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-800/30">
              {tickets.map((ticket) => (
                <button
                  key={ticket.id}
                  onClick={() => fetchMessages(ticket.id, ticket.organization_id)}
                  className={`w-full text-left p-4 hover:bg-gray-800/30 transition-all duration-200 ${
                    selectedTicket?.id === ticket.id ? 'bg-purple-500/10 border-l-4 border-purple-500' : 'border-l-4 border-transparent'
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <p className="font-semibold text-gray-200">{ticket.user_name}</p>
                      <p className="text-sm text-gray-500">{ticket.user_email}</p>
                      {selectedOrg === 'all' && (
                        <p className="text-xs text-purple-400 mt-1 flex items-center gap-1">
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                          </svg>
                          {getOrganizationName(ticket.organization_id)}
                        </p>
                      )}
                    </div>
                    <span className={`text-xs px-2.5 py-1 rounded-full border ${getPriorityColor(ticket.priority)}`}>
                      {ticket.priority}
                    </span>
                  </div>
                  <p className="text-sm text-gray-300 mb-3 line-clamp-2">{ticket.subject}</p>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs px-2.5 py-1 rounded-full border ${getStatusColor(ticket.status)}`}>
                      {ticket.status.replace('_', ' ')}
                    </span>
                    <span className="text-xs text-gray-600">
                      {new Date(ticket.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Ticket Detail */}
        <div className="flex-1 flex flex-col">
          {selectedTicket ? (
            <>
              {/* Ticket Header */}
              <div className="bg-gray-900/30 border-b border-gray-800/50 p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-lg font-semibold text-gray-100">{selectedTicket.subject}</h2>
                  <div className="flex gap-2">
                    <button
                      onClick={() => updateTicketStatus('resolved')}
                      className="px-4 py-2 text-sm bg-green-500/10 text-green-400 border border-green-500/20 rounded-lg hover:bg-green-500/20 transition-all duration-200 flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Resolve
                    </button>
                    <button
                      onClick={() => updateTicketStatus('closed')}
                      className="px-4 py-2 text-sm bg-gray-500/10 text-gray-400 border border-gray-500/20 rounded-lg hover:bg-gray-500/20 transition-all duration-200 flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      Close
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-sm text-gray-400">
                  <span className="text-gray-300">{selectedTicket.user_name}</span>
                  <span className="text-gray-600">•</span>
                  <span>{selectedTicket.user_email}</span>
                  <span className="text-gray-600">•</span>
                  <span className={`px-2 py-0.5 rounded-full border text-xs ${getPriorityColor(selectedTicket.priority)}`}>
                    {selectedTicket.priority}
                  </span>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.sender_type === 'staff' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[70%] rounded-2xl p-4 ${
                        message.sender_type === 'staff'
                          ? 'bg-gradient-to-br from-purple-500 to-pink-500 text-white'
                          : message.sender_type === 'ai'
                          ? 'bg-indigo-500/10 text-indigo-300 border border-indigo-500/20'
                          : 'bg-gray-800/50 text-gray-200 border border-gray-700/50'
                      }`}
                    >
                      <p className="text-sm font-medium mb-1 opacity-90">
                        {message.sender_name}
                        {message.sender_type === 'ai' && ' (AI Assistant)'}
                      </p>
                      <p className="text-sm leading-relaxed">{message.message_text}</p>
                      <p className={`text-xs mt-2 ${
                        message.sender_type === 'staff' ? 'text-white/70' : 'text-gray-500'
                      }`}>
                        {new Date(message.created_at).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Message Input */}
              <div className="bg-gray-900/30 border-t border-gray-800/50 p-4">
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                    placeholder="Type your response..."
                    className="flex-1 px-4 py-3 bg-gray-800/50 border border-gray-700/50 rounded-xl text-gray-200 placeholder-gray-500 focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 outline-none transition-all"
                  />
                  <button
                    onClick={sendMessage}
                    disabled={!newMessage.trim()}
                    className="px-6 py-3 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-xl hover:from-purple-600 hover:to-pink-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium"
                  >
                    Send
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="w-20 h-20 rounded-full bg-gray-800/30 flex items-center justify-center mx-auto mb-4">
                  <svg className="w-10 h-10 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </div>
                <p className="text-lg text-gray-400">Select a ticket to view conversation</p>
                <p className="text-sm text-gray-600 mt-1">Choose a ticket from the left panel</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
