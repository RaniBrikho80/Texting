import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { io, Socket } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import { ThemeToggle } from '../components/ThemeToggle';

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

interface InternalNote {
  id: string;
  ticket_id: string;
  staff_id: string;
  staff_email: string;
  note_text: string;
  created_at: string;
}

interface CannedResponse {
  id: string;
  title: string;
  body: string;
  category: string;
}

interface StaffMember {
  id: string;
  email: string;
  name?: string;
}

interface Organization {
  id: string;
  name: string;
}

interface TicketStats {
  total: number;
  open: number;
  assigned: number;
  ai_handled: number;
  resolved: number;
  closed: number;
}

export default function StaffSupportPortal() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<string>('all');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [notes, setNotes] = useState<InternalNote[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [newNote, setNewNote] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<TicketStats>({ total: 0, open: 0, assigned: 0, ai_handled: 0, resolved: 0, closed: 0 });
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [cannedResponses, setCannedResponses] = useState<CannedResponse[]>([]);
  const [showCannedResponses, setShowCannedResponses] = useState(false);
  const [selectedTickets, setSelectedTickets] = useState<Set<string>>(new Set());
  const [showBulkActions, setShowBulkActions] = useState(false);
  const [activeTab, setActiveTab] = useState<'conversation' | 'notes'>('conversation');

  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000';

  const getHeaders = useCallback(() => {
    const token = localStorage.getItem('jwt_token');
    const headers: Record<string, string> = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
    if (selectedOrg !== 'all') {
      headers['X-Organization-ID'] = selectedOrg;
    }
    return headers;
  }, [selectedOrg]);

  useEffect(() => {
    const fetchOrganizations = async () => {
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(`${API_BASE_URL}/api/v1/organizations/me`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (response.ok) {
          const data = await response.json();
          const orgs = Array.isArray(data) ? data : [];
          setOrganizations(orgs);
          setLoading(false);
        }
      } catch (error) {
        console.error('[StaffPortal] Error fetching organizations:', error);
        setLoading(false);
      }
    };
    if (user) fetchOrganizations();
  }, [user, API_BASE_URL]);

  useEffect(() => {
    const fetchStaffAndCanned = async () => {
      try {
        const [staffRes, cannedRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/v1/support/staff`, { headers: getHeaders() }),
          fetch(`${API_BASE_URL}/api/v1/support/canned-responses`, { headers: getHeaders() })
        ]);
        if (staffRes.ok) {
          const { staff } = await staffRes.json();
          setStaffMembers(staff || []);
        }
        if (cannedRes.ok) {
          const { responses } = await cannedRes.json();
          setCannedResponses(responses || []);
        }
      } catch (error) {
        console.error('[StaffPortal] Error fetching staff/canned:', error);
      }
    };
    if (user) fetchStaffAndCanned();
  }, [user, API_BASE_URL, getHeaders]);

  useEffect(() => {
    if (!user || !selectedOrg || selectedOrg === 'all') return;
    const token = localStorage.getItem('jwt_token');
    const newSocket = io(`${API_BASE_URL}/support`, {
      path: '/api/v1/socket.io/',
      auth: { token },
      query: { organizationId: selectedOrg }
    });
    newSocket.on('connect', () => console.log('[StaffPortal] Socket connected'));
    newSocket.on('support:new_ticket', () => { fetchTickets(); fetchStats(); });
    newSocket.on('support:new_message', (message) => {
      if (selectedTicket && message.ticket_id === selectedTicket.id) {
        setMessages(prev => [...prev, message]);
      }
      fetchTickets();
    });
    newSocket.on('support:ticket_updated', (ticket) => {
      setTickets(prev => prev.map(t => t.id === ticket.id ? ticket : t));
      if (selectedTicket?.id === ticket.id) setSelectedTicket(ticket);
      fetchStats();
    });
    setSocket(newSocket);
    return () => { newSocket.close(); };
  }, [user, selectedOrg, API_BASE_URL]);

  const fetchStats = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/support/tickets/stats`, { headers: getHeaders() });
      if (response.ok) {
        const { stats: newStats } = await response.json();
        setStats(newStats);
      }
    } catch (error) {
      console.error('[StaffPortal] Error fetching stats:', error);
    }
  }, [API_BASE_URL, getHeaders]);

  const fetchTickets = useCallback(async () => {
    if (!selectedOrg) return;
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      const response = await fetch(`${API_BASE_URL}/api/v1/support/tickets?${params}`, { headers: getHeaders() });
      if (response.ok) {
        const data = await response.json();
        setTickets(data.tickets || []);
      }
    } catch (error) {
      console.error('[StaffPortal] Error fetching tickets:', error);
    }
  }, [selectedOrg, statusFilter, API_BASE_URL, getHeaders]);

  useEffect(() => {
    if (selectedOrg) {
      fetchTickets();
      fetchStats();
    }
  }, [statusFilter, selectedOrg, fetchTickets, fetchStats]);

  const fetchMessages = async (ticketId: string, organizationId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${API_BASE_URL}/api/v1/support/tickets/${ticketId}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'X-Organization-ID': organizationId }
      });
      if (response.ok) {
        const data = await response.json();
        setMessages(data.messages || []);
        setSelectedTicket(data.ticket);
        fetchNotes(ticketId);
        if (socket) socket.emit('join_ticket', ticketId);
      }
    } catch (error) {
      console.error('[StaffPortal] Error fetching messages:', error);
    }
  };

  const fetchNotes = async (ticketId: string) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/support/tickets/${ticketId}/notes`, { headers: getHeaders() });
      if (response.ok) {
        const { notes: ticketNotes } = await response.json();
        setNotes(ticketNotes || []);
      }
    } catch (error) {
      console.error('[StaffPortal] Error fetching notes:', error);
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedTicket) return;
    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(`${API_BASE_URL}/api/v1/support/tickets/${selectedTicket.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, 'X-Organization-ID': selectedTicket.organization_id },
        body: JSON.stringify({ message: newMessage })
      });
      setNewMessage('');
    } catch (error) {
      console.error('[StaffPortal] Error sending message:', error);
    }
  };

  const addNote = async () => {
    if (!newNote.trim() || !selectedTicket) return;
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/support/tickets/${selectedTicket.id}/notes`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ note_text: newNote })
      });
      if (response.ok) {
        const { note } = await response.json();
        setNotes(prev => [note, ...prev]);
        setNewNote('');
      }
    } catch (error) {
      console.error('[StaffPortal] Error adding note:', error);
    }
  };

  const updateTicketStatus = async (status: string) => {
    if (!selectedTicket) return;
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${API_BASE_URL}/api/v1/support/tickets/${selectedTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, 'X-Organization-ID': selectedTicket.organization_id },
        body: JSON.stringify({ status })
      });
      if (response.ok) {
        const data = await response.json();
        setSelectedTicket(data.ticket);
        fetchTickets();
        fetchStats();
      }
    } catch (error) {
      console.error('[StaffPortal] Error updating status:', error);
    }
  };

  const assignTicket = async (ticketId: string, staffId: string | null) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/support/tickets/${ticketId}/assign`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ assigned_to: staffId })
      });
      if (response.ok) {
        fetchTickets();
        fetchStats();
      }
    } catch (error) {
      console.error('[StaffPortal] Error assigning ticket:', error);
    }
  };

  const bulkUpdateTickets = async (updates: Record<string, unknown>) => {
    if (selectedTickets.size === 0) return;
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/support/tickets/bulk-update`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ticketIds: Array.from(selectedTickets), updates })
      });
      if (response.ok) {
        setSelectedTickets(new Set());
        setShowBulkActions(false);
        fetchTickets();
        fetchStats();
      }
    } catch (error) {
      console.error('[StaffPortal] Error bulk updating:', error);
    }
  };

  const useCannedResponse = (response: CannedResponse) => {
    setNewMessage(response.body);
    setShowCannedResponses(false);
  };

  const toggleTicketSelection = (ticketId: string) => {
    setSelectedTickets(prev => {
      const newSet = new Set(prev);
      if (newSet.has(ticketId)) newSet.delete(ticketId);
      else newSet.add(ticketId);
      return newSet;
    });
  };

  const filteredTickets = tickets.filter(ticket => {
    if (priorityFilter !== 'all' && ticket.priority !== priorityFilter) return false;
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return ticket.subject.toLowerCase().includes(query) ||
        ticket.user_name.toLowerCase().includes(query) ||
        ticket.user_email.toLowerCase().includes(query);
    }
    return true;
  });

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
    return org ? org.name : 'Unknown';
  };

  return (
    <div className="h-screen flex flex-col admin-surface">
      <div className="surface-glass backdrop-blur-sm border-b admin-border px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/select-org')} className="p-2 hover:surface-muted rounded-lg transition-all group" title="Back">
              <svg className="w-5 h-5 text-theme-tertiary group-hover:text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            </button>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
              <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">Staff Support Portal</h1>
              <p className="text-sm text-theme-secondary">Manage customer support tickets</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <select value={selectedOrg} onChange={(e) => setSelectedOrg(e.target.value)} className="px-4 py-2 admin-card border admin-border rounded-lg text-sm text-theme-primary focus:ring-2 focus:ring-purple-500/50 outline-none">
              <option value="all">All Organizations</option>
              {organizations.map((org) => (<option key={org.id} value={org.id}>{org.name}</option>))}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-4 py-2 admin-card border admin-border rounded-lg text-sm text-theme-primary focus:ring-2 focus:ring-purple-500/50 outline-none">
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

      <div className="grid grid-cols-6 gap-3 px-6 py-4 surface-muted border-b admin-border">
        <motion.div whileHover={{ scale: 1.02 }} className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 border border-blue-500/20 rounded-xl p-4 cursor-pointer" onClick={() => setStatusFilter('all')}>
          <div className="flex items-center justify-between">
            <span className="text-blue-400 text-sm font-medium">Total</span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
            </div>
          </div>
          <p className="text-3xl font-bold text-theme-primary mt-2">{stats.total}</p>
        </motion.div>
        <motion.div whileHover={{ scale: 1.02 }} className="bg-gradient-to-br from-cyan-500/10 to-cyan-600/5 border border-cyan-500/20 rounded-xl p-4 cursor-pointer" onClick={() => setStatusFilter('open')}>
          <div className="flex items-center justify-between">
            <span className="text-cyan-400 text-sm font-medium">Open</span>
            <div className="w-8 h-8 rounded-lg bg-cyan-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </div>
          </div>
          <p className="text-3xl font-bold text-theme-primary mt-2">{stats.open}</p>
        </motion.div>
        <motion.div whileHover={{ scale: 1.02 }} className="bg-gradient-to-br from-purple-500/10 to-purple-600/5 border border-purple-500/20 rounded-xl p-4 cursor-pointer" onClick={() => setStatusFilter('assigned')}>
          <div className="flex items-center justify-between">
            <span className="text-purple-400 text-sm font-medium">Assigned</span>
            <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
            </div>
          </div>
          <p className="text-3xl font-bold text-theme-primary mt-2">{stats.assigned}</p>
        </motion.div>
        <motion.div whileHover={{ scale: 1.02 }} className="bg-gradient-to-br from-indigo-500/10 to-indigo-600/5 border border-indigo-500/20 rounded-xl p-4 cursor-pointer" onClick={() => setStatusFilter('ai_handled')}>
          <div className="flex items-center justify-between">
            <span className="text-indigo-400 text-sm font-medium">AI Handled</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
            </div>
          </div>
          <p className="text-3xl font-bold text-theme-primary mt-2">{stats.ai_handled}</p>
        </motion.div>
        <motion.div whileHover={{ scale: 1.02 }} className="bg-gradient-to-br from-green-500/10 to-green-600/5 border border-green-500/20 rounded-xl p-4 cursor-pointer" onClick={() => setStatusFilter('resolved')}>
          <div className="flex items-center justify-between">
            <span className="text-green-400 text-sm font-medium">Resolved</span>
            <div className="w-8 h-8 rounded-lg bg-green-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
            </div>
          </div>
          <p className="text-3xl font-bold text-theme-primary mt-2">{stats.resolved}</p>
        </motion.div>
        <motion.div whileHover={{ scale: 1.02 }} className="bg-gradient-to-br from-gray-500/10 to-gray-600/5 border border-gray-500/20 rounded-xl p-4 cursor-pointer" onClick={() => setStatusFilter('closed')}>
          <div className="flex items-center justify-between">
            <span className="text-theme-secondary text-sm font-medium">Closed</span>
            <div className="w-8 h-8 rounded-lg surface-muted flex items-center justify-center">
              <svg className="w-4 h-4 text-theme-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>
            </div>
          </div>
          <p className="text-3xl font-bold text-theme-primary mt-2">{stats.closed}</p>
        </motion.div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-[400px] surface-muted border-r admin-border flex flex-col">
          <div className="p-4 border-b admin-border space-y-3">
            <div className="relative">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-theme-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search tickets..." className="w-full pl-10 pr-4 py-2.5 admin-card border admin-border rounded-lg text-sm text-theme-primary placeholder:text-theme-tertiary focus:ring-2 focus:ring-purple-500/50 outline-none" />
            </div>
            <div className="flex gap-2">
              <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="flex-1 px-3 py-2 admin-card border admin-border rounded-lg text-sm text-theme-primary focus:ring-2 focus:ring-purple-500/50 outline-none">
                <option value="all">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              {selectedTickets.size > 0 && (
                <button onClick={() => setShowBulkActions(!showBulkActions)} className="px-3 py-2 bg-purple-500/10 border border-purple-500/20 rounded-lg text-sm text-purple-400 hover:bg-purple-500/20 transition-all">
                  {selectedTickets.size} selected
                </button>
              )}
            </div>
            <AnimatePresence>
              {showBulkActions && selectedTickets.size > 0 && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex gap-2 flex-wrap">
                  <button onClick={() => bulkUpdateTickets({ status: 'resolved' })} className="px-3 py-1.5 bg-green-500/10 border border-green-500/20 rounded-lg text-xs text-green-400 hover:bg-green-500/20">Mark Resolved</button>
                  <button onClick={() => bulkUpdateTickets({ status: 'closed' })} className="px-3 py-1.5 bg-gray-500/10 border border-gray-500/20 rounded-lg text-xs text-gray-400 hover:bg-gray-500/20">Close All</button>
                  <button onClick={() => { setSelectedTickets(new Set()); setShowBulkActions(false); }} className="px-3 py-1.5 bg-red-500/10 border border-red-500/20 rounded-lg text-xs text-red-400 hover:bg-red-500/20">Clear</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center h-full">
                <div className="w-12 h-12 rounded-full border-4 admin-border border-t-purple-500 animate-spin"></div>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-theme-tertiary p-6">
                <svg className="w-16 h-16 mb-4 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                <p className="text-lg">No tickets found</p>
                <p className="text-sm text-theme-tertiary mt-1 text-center">Tickets will appear here when customers reach out</p>
              </div>
            ) : (
              <div className="divide-y admin-border">
                {filteredTickets.map((ticket) => (
                  <div key={ticket.id} className={`relative flex items-start gap-3 p-4 hover:surface-muted transition-all duration-200 cursor-pointer ${selectedTicket?.id === ticket.id ? 'bg-purple-500/10 border-l-4 border-purple-500' : 'border-l-4 border-transparent'}`}>
                    <input type="checkbox" checked={selectedTickets.has(ticket.id)} onChange={() => toggleTicketSelection(ticket.id)} onClick={(e) => e.stopPropagation()} className="mt-1 w-4 h-4 rounded admin-border surface-card text-purple-500 focus:ring-purple-500/50" />
                    <div className="flex-1 min-w-0" onClick={() => fetchMessages(ticket.id, ticket.organization_id)}>
                      <div className="flex items-start justify-between mb-1">
                        <div className="min-w-0">
                          <p className="font-semibold text-theme-primary truncate">{ticket.user_name}</p>
                          <p className="text-xs text-theme-tertiary truncate">{ticket.user_email}</p>
                        </div>
                        <span className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${getPriorityColor(ticket.priority)}`}>{ticket.priority}</span>
                      </div>
                      {selectedOrg === 'all' && (
                        <p className="text-xs text-purple-400 mb-1 flex items-center gap-1 truncate">
                          <svg className="w-3 h-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                          {getOrganizationName(ticket.organization_id)}
                        </p>
                      )}
                      <p className="text-sm text-theme-secondary mb-2 line-clamp-1">{ticket.subject}</p>
                      <div className="flex items-center justify-between">
                        <span className={`text-xs px-2 py-0.5 rounded-full border ${getStatusColor(ticket.status)}`}>{ticket.status.replace('_', ' ')}</span>
                        <span className="text-xs text-theme-tertiary">{new Date(ticket.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 flex flex-col">
          {selectedTicket ? (
            <>
              <div className="surface-muted border-b admin-border p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1 min-w-0 mr-4">
                    <h2 className="text-lg font-semibold text-theme-primary truncate">{selectedTicket.subject}</h2>
                    <div className="flex items-center gap-2 mt-1 text-sm text-theme-secondary">
                      <span>{selectedTicket.user_name}</span>
                      <span className="text-theme-tertiary">•</span>
                      <span className="text-theme-tertiary">{selectedTicket.user_email}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <select value={selectedTicket.assigned_to || ''} onChange={(e) => assignTicket(selectedTicket.id, e.target.value || null)} className="px-3 py-1.5 admin-card border admin-border rounded-lg text-sm text-theme-primary focus:ring-2 focus:ring-purple-500/50 outline-none">
                      <option value="">Unassigned</option>
                      {staffMembers.map((staff) => (<option key={staff.id} value={staff.id}>{staff.name || staff.email}</option>))}
                    </select>
                    <button onClick={() => updateTicketStatus('resolved')} className="px-3 py-1.5 text-sm bg-green-500/10 text-green-400 border border-green-500/20 rounded-lg hover:bg-green-500/20 transition-all flex items-center gap-1">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                      Resolve
                    </button>
                    <button onClick={() => updateTicketStatus('closed')} className="px-3 py-1.5 text-sm bg-gray-500/10 text-gray-400 border border-gray-500/20 rounded-lg hover:bg-gray-500/20 transition-all flex items-center gap-1">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                      Close
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setActiveTab('conversation')} className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'conversation' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' : 'text-theme-secondary hover:text-theme-primary hover:surface-muted'}`}>
                    Conversation
                  </button>
                  <button onClick={() => setActiveTab('notes')} className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${activeTab === 'notes' ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30' : 'text-theme-secondary hover:text-theme-primary hover:surface-muted'}`}>
                    Internal Notes
                    {notes.length > 0 && <span className="px-1.5 py-0.5 text-xs bg-yellow-500/20 rounded-full">{notes.length}</span>}
                  </button>
                </div>
              </div>

              {activeTab === 'conversation' ? (
                <>
                  <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {messages.map((message) => (
                      <div key={message.id} className={`flex ${message.sender_type === 'staff' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[70%] rounded-2xl p-4 ${message.sender_type === 'staff' ? 'bg-gradient-to-br from-purple-500 to-pink-500 text-white' : message.sender_type === 'ai' ? 'bg-indigo-500/10 text-indigo-300 border border-indigo-500/20' : 'admin-card text-theme-primary border admin-border'}`}>
                          <p className="text-sm font-medium mb-1 opacity-90">{message.sender_name}{message.sender_type === 'ai' && ' (AI)'}</p>
                          <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.message_text}</p>
                          <p className={`text-xs mt-2 ${message.sender_type === 'staff' ? 'text-white/70' : 'text-theme-tertiary'}`}>{new Date(message.created_at).toLocaleTimeString()}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="surface-muted border-t admin-border p-4">
                    <div className="relative">
                      <AnimatePresence>
                        {showCannedResponses && (
                          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="absolute bottom-full left-0 right-0 mb-2 surface-card border admin-border rounded-xl shadow-xl max-h-60 overflow-y-auto">
                            <div className="p-2">
                              <p className="text-xs text-theme-tertiary px-2 py-1">Quick Responses</p>
                              {cannedResponses.length === 0 ? (
                                <p className="text-sm text-theme-secondary px-2 py-3">No canned responses available</p>
                              ) : (
                                cannedResponses.map((response) => (
                                  <button key={response.id} onClick={() => useCannedResponse(response)} className="w-full text-left px-3 py-2 rounded-lg hover:surface-muted transition-all">
                                    <p className="text-sm font-medium text-theme-primary">{response.title}</p>
                                    <p className="text-xs text-theme-tertiary truncate">{response.body}</p>
                                  </button>
                                ))
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                      <div className="flex gap-3">
                        <button onClick={() => setShowCannedResponses(!showCannedResponses)} className="px-3 py-3 admin-card border admin-border rounded-xl text-theme-tertiary hover:text-purple-400 hover:border-purple-500/30 transition-all" title="Quick Responses">
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                        </button>
                        <input type="text" value={newMessage} onChange={(e) => setNewMessage(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && sendMessage()} placeholder="Type your response..." className="flex-1 px-4 py-3 admin-card border admin-border rounded-xl text-theme-primary placeholder:text-theme-tertiary focus:ring-2 focus:ring-purple-500/50 outline-none" />
                        <button onClick={sendMessage} disabled={!newMessage.trim()} className="px-6 py-3 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-xl hover:from-purple-600 hover:to-pink-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium">Send</button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {notes.length === 0 ? (
                      <div className="text-center py-12 text-theme-tertiary">
                        <svg className="w-12 h-12 mx-auto mb-3 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                        <p>No internal notes yet</p>
                        <p className="text-sm text-theme-tertiary mt-1">Notes are only visible to staff</p>
                      </div>
                    ) : (
                      notes.map((note) => (
                        <div key={note.id} className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-4">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-yellow-400">{note.staff_email}</span>
                            <span className="text-xs text-theme-tertiary">{new Date(note.created_at).toLocaleString()}</span>
                          </div>
                          <p className="text-sm text-theme-secondary whitespace-pre-wrap">{note.note_text}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="surface-muted border-t admin-border p-4">
                    <div className="flex gap-3">
                      <input type="text" value={newNote} onChange={(e) => setNewNote(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && addNote()} placeholder="Add internal note (only visible to staff)..." className="flex-1 px-4 py-3 bg-yellow-500/5 border border-yellow-500/20 rounded-xl text-theme-primary placeholder:text-theme-tertiary focus:ring-2 focus:ring-yellow-500/50 outline-none" />
                      <button onClick={addNote} disabled={!newNote.trim()} className="px-6 py-3 bg-gradient-to-r from-yellow-500 to-orange-500 text-white rounded-xl hover:from-yellow-600 hover:to-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium">Add Note</button>
                    </div>
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="w-20 h-20 rounded-full surface-muted flex items-center justify-center mx-auto mb-4">
                  <svg className="w-10 h-10 text-theme-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </div>
                <p className="text-lg text-theme-secondary">Select a ticket to view conversation</p>
                <p className="text-sm text-theme-tertiary mt-1">Choose a ticket from the left panel</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
