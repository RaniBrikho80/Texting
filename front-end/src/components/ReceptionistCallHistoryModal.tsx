import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Phone,
  Clock,
  Filter,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Eye,
  Loader2,
  AlertCircle,
  Calendar,
  FileText,
  CheckCircle2,
  XCircle,
  History,
} from 'lucide-react';
import { callHistoryApi, CallHistoryRecord, CallHistoryFilters } from '../lib/callHistoryApi';
import { useOrganization } from '../lib/context';
import { CallDetailsDrawer } from './CallDetailsDrawer';

interface ReceptionistCallHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  receptionistId: string;
  receptionistName: string;
  transcriptSummaryEnabled?: boolean;
}

type SortField = 'created_at' | 'duration' | 'status' | 'answered_by';
type SortOrder = 'asc' | 'desc';

export function ReceptionistCallHistoryModal({
  isOpen,
  onClose,
  receptionistId,
  receptionistName,
  transcriptSummaryEnabled = true,
}: ReceptionistCallHistoryModalProps) {
  const { organization } = useOrganization();
  const [calls, setCalls] = useState<CallHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCalls, setTotalCalls] = useState(0);
  const pageSize = 20;

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [dateRange, setDateRange] = useState<{ start: string; end: string } | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  // Sorting
  const [sortBy, setSortBy] = useState<SortField>('created_at');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  // Call details drawer
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [showCallDetails, setShowCallDetails] = useState(false);

  useEffect(() => {
    if (isOpen && organization?.id && receptionistId) {
      fetchCallHistory();
    }
  }, [isOpen, organization?.id, receptionistId, currentPage, sortBy, sortOrder, statusFilter]);

  const fetchCallHistory = async () => {
    if (!organization?.id) return;

    try {
      setLoading(true);
      setError(null);

      const filters: CallHistoryFilters = {
        page: currentPage,
        pageSize,
        agentId: receptionistId,
        sortBy,
        sortOrder,
      };

      if (statusFilter) {
        filters.status = statusFilter;
      }

      if (searchQuery.trim()) {
        filters.searchQuery = searchQuery.trim();
      }

      if (dateRange) {
        filters.startDate = dateRange.start;
        filters.endDate = dateRange.end;
      }

      const response = await callHistoryApi.getCallHistory(organization.id, filters);
      
      setCalls(response.data.calls);
      setTotalPages(response.data.pagination.totalPages);
      setTotalCalls(response.data.pagination.total);
    } catch (err: any) {
      console.error('Error fetching call history:', err);
      setError(err.response?.data?.error || 'Failed to load call history');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setCurrentPage(1);
    fetchCallHistory();
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
    setCurrentPage(1);
  };

  const handleViewCall = (callId: string) => {
    setSelectedCallId(callId);
    setShowCallDetails(true);
  };

  const getSortIcon = (field: SortField) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="w-4 h-4 text-slate-500" />;
    }
    return sortOrder === 'asc' ? (
      <ArrowUp className="w-4 h-4 text-indigo-400" />
    ) : (
      <ArrowDown className="w-4 h-4 text-indigo-400" />
    );
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { bg: string; text: string; icon: any }> = {
      completed: { bg: 'bg-emerald-500/20', text: 'text-emerald-400', icon: CheckCircle2 },
      failed: { bg: 'bg-red-500/20', text: 'text-red-400', icon: XCircle },
      busy: { bg: 'bg-amber-500/20', text: 'text-amber-400', icon: Phone },
      'no-answer': { bg: 'bg-slate-500/20', text: 'text-slate-400', icon: Phone },
    };

    const config = statusConfig[status] || statusConfig['no-answer'];
    const Icon = config.icon;

    return (
      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium ${config.bg} ${config.text}`}>
        <Icon className="w-3.5 h-3.5" />
        <span className="capitalize">{status.replace('-', ' ')}</span>
      </span>
    );
  };

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm pointer-events-auto z-[100] lg:ml-80"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed left-4 right-4 top-8 bottom-8 bg-slate-900 rounded-2xl border border-slate-700 z-[110] overflow-hidden flex flex-col pointer-events-auto lg:ml-80"
          >
            {/* Header */}
            <div className="bg-slate-800/50 border-b border-slate-700 p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-2xl font-bold text-white flex items-center gap-3 mb-1">
                    <History className="w-7 h-7 text-cyan-400" />
                    Call History
                  </h2>
                  <p className="text-slate-400">
                    {receptionistName} • {totalCalls.toLocaleString()} total calls
                  </p>
                </div>
                <button
                  onClick={onClose}
                  className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <X className="w-6 h-6 text-slate-400" />
                </button>
              </div>

              {/* Search and Filters */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search by phone number..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex gap-2">
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">All Status</option>
                    <option value="completed">Completed</option>
                    <option value="failed">Failed</option>
                    <option value="busy">Busy</option>
                    <option value="no-answer">No Answer</option>
                  </select>
                  <button
                    onClick={handleSearch}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
                  >
                    <Search className="w-4 h-4" />
                    Search
                  </button>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto p-6">
              {loading ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <Loader2 className="w-12 h-12 text-indigo-400 animate-spin mx-auto mb-4" />
                    <p className="text-slate-400">Loading call history...</p>
                  </div>
                </div>
              ) : error ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
                    <p className="text-red-400 font-medium mb-2">Error Loading Calls</p>
                    <p className="text-slate-400 text-sm">{error}</p>
                  </div>
                </div>
              ) : calls.length === 0 ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <Phone className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                    <p className="text-slate-400 text-lg">No calls found</p>
                    <p className="text-slate-500 text-sm mt-2">
                      This receptionist hasn't handled any calls yet
                    </p>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-800/30 rounded-xl border border-slate-700 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-slate-800/50 border-b border-slate-700">
                        <tr>
                          <th
                            onClick={() => handleSort('created_at')}
                            className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider cursor-pointer hover:bg-slate-700/50 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4" />
                              Date & Time
                              {getSortIcon('created_at')}
                            </div>
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            <div className="flex items-center gap-2">
                              <Phone className="w-4 h-4" />
                              Phone Number
                            </div>
                          </th>
                          <th
                            onClick={() => handleSort('duration')}
                            className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider cursor-pointer hover:bg-slate-700/50 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <Clock className="w-4 h-4" />
                              Duration
                              {getSortIcon('duration')}
                            </div>
                          </th>
                          <th
                            onClick={() => handleSort('status')}
                            className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider cursor-pointer hover:bg-slate-700/50 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              Status
                              {getSortIcon('status')}
                            </div>
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            <div className="flex items-center gap-2">
                              <FileText className="w-4 h-4" />
                              Summary
                            </div>
                          </th>
                          <th className="px-6 py-4 text-center text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700">
                        {calls.map((call, index) => (
                          <motion.tr
                            key={call.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.02 }}
                            className="hover:bg-slate-800/50 transition-colors"
                          >
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-300">
                              {callHistoryApi.formatDateTime(call.created_at)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-white font-mono">
                              {callHistoryApi.formatPhoneNumber(call.to_number)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-300">
                              {callHistoryApi.formatDuration(call.duration)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {getStatusBadge(call.status)}
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-300">
                              <div className="flex items-center gap-2">
                                {call.summary ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                ) : (
                                  <XCircle className="w-4 h-4 text-slate-600" />
                                )}
                                <span className={call.summary ? 'text-slate-300' : 'text-slate-500'}>
                                  {call.summary ? 'Available' : 'Not available'}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-center">
                              <button
                                onClick={() => handleViewCall(call.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors"
                              >
                                <Eye className="w-4 h-4" />
                                View
                              </button>
                            </td>
                          </motion.tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Pagination */}
            {!loading && !error && totalPages > 1 && (
              <div className="border-t border-slate-700 p-4 bg-slate-800/30">
                <div className="flex items-center justify-between">
                  <div className="text-sm text-slate-400">
                    Page {currentPage} of {totalPages} ({totalCalls.toLocaleString()} total calls)
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="p-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg border border-slate-700 transition-colors"
                    >
                      <ChevronLeft className="w-5 h-5 text-slate-300" />
                    </button>
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="p-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg border border-slate-700 transition-colors"
                    >
                      <ChevronRight className="w-5 h-5 text-slate-300" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </motion.div>

          {/* Call Details Drawer */}
          {selectedCallId && (
            <CallDetailsDrawer
              isOpen={showCallDetails}
              onClose={() => {
                setShowCallDetails(false);
                setSelectedCallId(null);
              }}
              callId={selectedCallId}
              transcriptEnabled={transcriptSummaryEnabled}
            />
          )}
        </>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
}
