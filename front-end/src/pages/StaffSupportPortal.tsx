import { useState, useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { io, Socket } from 'socket.io-client';
import { ChatBubbleLeftRightIcon, ClockIcon, CheckCircleIcon, XCircleIcon, ChevronLeftIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline';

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
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<string>('');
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
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations`,
          {
            headers: {
              'Authorization': `Bearer ${token}`
            }
          }
        );

        if (response.ok) {
          const data = await response.json();
          setOrganizations(data.organizations || []);
          // Auto-select first org if available
          if (data.organizations && data.organizations.length > 0) {
            setSelectedOrg(data.organizations[0].id);
          }
        }
      } catch (error) {
        console.error('[StaffPortal] Error fetching organizations:', error);
      }
    };

    if (user) {
      fetchOrganizations();
    }
  }, [user]);

  // Initialize Socket.io
  useEffect(() => {
    if (!user || !selectedOrg) return;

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

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/support/tickets?${params}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': selectedOrg
          }
        }
      );

      if (response.ok) {
        const data = await response.json();
        setTickets(data.tickets || []);
      }
    } catch (error) {
      console.error('[StaffPortal] Error fetching tickets:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedOrg) {
      fetchTickets();
    }
  }, [statusFilter, selectedOrg]);

  // Fetch ticket messages
  const fetchMessages = async (ticketId: string) => {
    if (!selectedOrg) return;
    
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/support/tickets/${ticketId}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': selectedOrg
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
      case 'urgent': return 'bg-red-100 text-red-800';
      case 'high': return 'bg-orange-100 text-orange-800';
      case 'medium': return 'bg-yellow-100 text-yellow-800';
      case 'low': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-blue-100 text-blue-800';
      case 'assigned': return 'bg-purple-100 text-purple-800';
      case 'ai_handled': return 'bg-indigo-100 text-indigo-800';
      case 'resolved': return 'bg-green-100 text-green-800';
      case 'closed': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ChatBubbleLeftRightIcon className="w-8 h-8 text-purple-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Staff Support Portal</h1>
              <p className="text-sm text-gray-500">Manage customer support tickets</p>
            </div>
          </div>
          <div className="flex gap-2">
            <select
              value={selectedOrg}
              onChange={(e) => setSelectedOrg(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
            >
              <option value="">Select Organization</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>{org.name}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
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
        <div className="w-1/3 bg-white border-r border-gray-200 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
            </div>
          ) : tickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <ChatBubbleLeftRightIcon className="w-16 h-16 mb-4" />
              <p>No tickets found</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200">
              {tickets.map((ticket) => (
                <button
                  key={ticket.id}
                  onClick={() => fetchMessages(ticket.id)}
                  className={`w-full text-left p-4 hover:bg-gray-50 transition-colors ${
                    selectedTicket?.id === ticket.id ? 'bg-purple-50' : ''
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{ticket.user_name}</p>
                      <p className="text-sm text-gray-500">{ticket.user_email}</p>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${getPriorityColor(ticket.priority)}`}>
                      {ticket.priority}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mb-2">{ticket.subject}</p>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs px-2 py-1 rounded-full ${getStatusColor(ticket.status)}`}>
                      {ticket.status}
                    </span>
                    <span className="text-xs text-gray-400">
                      {new Date(ticket.created_at).toLocaleString()}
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
              <div className="bg-white border-b border-gray-200 p-4">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-lg font-semibold text-gray-900">{selectedTicket.subject}</h2>
                  <div className="flex gap-2">
                    <button
                      onClick={() => updateTicketStatus('resolved')}
                      className="px-3 py-1 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700"
                    >
                      <CheckCircleIcon className="w-4 h-4 inline mr-1" />
                      Resolve
                    </button>
                    <button
                      onClick={() => updateTicketStatus('closed')}
                      className="px-3 py-1 text-sm bg-gray-600 text-white rounded-lg hover:bg-gray-700"
                    >
                      <XCircleIcon className="w-4 h-4 inline mr-1" />
                      Close
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-sm text-gray-500">
                  <span>{selectedTicket.user_name} ({selectedTicket.user_email})</span>
                  <span>•</span>
                  <span>{selectedTicket.category}</span>
                  <span>•</span>
                  <span className={getPriorityColor(selectedTicket.priority)}>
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
                      className={`max-w-[70%] rounded-lg p-3 ${
                        message.sender_type === 'staff'
                          ? 'bg-purple-600 text-white'
                          : message.sender_type === 'ai'
                          ? 'bg-indigo-100 text-indigo-900'
                          : 'bg-gray-100 text-gray-900'
                      }`}
                    >
                      <p className="text-sm font-medium mb-1">
                        {message.sender_name}
                        {message.sender_type === 'ai' && ' (AI Assistant)'}
                      </p>
                      <p className="text-sm">{message.message_text}</p>
                      <p className={`text-xs mt-1 ${
                        message.sender_type === 'staff' ? 'text-purple-200' : 'text-gray-500'
                      }`}>
                        {new Date(message.created_at).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Message Input */}
              <div className="bg-white border-t border-gray-200 p-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                    placeholder="Type your response..."
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                  />
                  <button
                    onClick={sendMessage}
                    disabled={!newMessage.trim()}
                    className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Send
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-gray-400">
              <div className="text-center">
                <ChatBubbleLeftRightIcon className="w-16 h-16 mx-auto mb-4" />
                <p>Select a ticket to view conversation</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
