import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Ticket, Clock, CheckCircle, AlertCircle, MessageCircle, ChevronRight } from 'lucide-react';
import { useOrganization } from '../lib/context';

interface SupportTicket {
  id: string;
  subject: string;
  status: string;
  category: string;
  priority: string;
  created_at: string;
  closed_at: string | null;
  ai_handled: boolean;
  ai_summary: string | null;
}

interface TicketHistoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TicketHistoryPanel({ isOpen, onClose }: TicketHistoryPanelProps) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const { currentOrganizationId: organizationId } = useOrganization();

  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000';

  useEffect(() => {
    if (isOpen && organizationId) {
      fetchTicketHistory();
    }
  }, [isOpen, organizationId]);

  const fetchTicketHistory = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${API_BASE_URL}/api/v1/support/tickets/history`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId || ''
        }
      });

      const data = await response.json();
      if (data.tickets) {
        setTickets(data.tickets);
      }
    } catch (error) {
      console.error('[TicketHistory] Error fetching tickets:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
      case 'assigned':
        return <Clock className="w-4 h-4 text-yellow-500" />;
      case 'closed':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      default:
        return <AlertCircle className="w-4 h-4 text-slate-400" />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'open':
        return 'Open';
      case 'assigned':
        return 'In Progress';
      case 'closed':
        return 'Resolved';
      default:
        return status;
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'text-red-500 bg-red-500/10';
      case 'medium':
        return 'text-yellow-500 bg-yellow-500/10';
      case 'low':
        return 'text-green-500 bg-green-500/10';
      default:
        return 'text-slate-400 bg-slate-400/10';
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, x: 300 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 300 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 h-full w-full max-w-md bg-slate-900 border-l border-white/10 shadow-2xl z-50 flex flex-col"
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-purple-600/20 to-indigo-600/20">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
                  <Ticket className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">Support History</h2>
                  <p className="text-xs text-slate-400">Your past support conversations</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {loading ? (
                <div className="flex items-center justify-center h-40">
                  <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : tickets.length === 0 ? (
                <div className="text-center py-12">
                  <MessageCircle className="w-12 h-12 mx-auto mb-4 text-slate-600" />
                  <p className="text-slate-400">No support tickets yet</p>
                  <p className="text-sm text-slate-500 mt-1">
                    Start a conversation using the support chat
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {tickets.map((ticket) => (
                    <motion.div
                      key={ticket.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all cursor-pointer group"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            {getStatusIcon(ticket.status)}
                            <span className="text-xs text-slate-400">
                              {getStatusLabel(ticket.status)}
                            </span>
                            {ticket.ai_handled && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400">
                                AI
                              </span>
                            )}
                          </div>
                          <h3 className="text-white font-medium truncate">
                            {ticket.subject}
                          </h3>
                          {ticket.ai_summary && (
                            <p className="text-sm text-slate-400 mt-1 line-clamp-2">
                              {ticket.ai_summary}
                            </p>
                          )}
                          <div className="flex items-center gap-3 mt-2">
                            <span className="text-xs text-slate-500">
                              {formatDate(ticket.created_at)}
                            </span>
                            <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${getPriorityColor(ticket.priority)}`}>
                              {ticket.priority}
                            </span>
                            <span className="text-xs text-slate-500 capitalize">
                              {ticket.category}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-slate-600 group-hover:text-slate-400 transition-colors flex-shrink-0" />
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export default TicketHistoryPanel;
