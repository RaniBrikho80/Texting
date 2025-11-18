import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Phone,
  Clock,
  Filter,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Eye,
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  PhoneForwarded,
} from 'lucide-react';
import { campaignTransfersApi, CampaignTransferRecord, CampaignTransfersFilters } from '../lib/campaignTransfersApi';
import { useOrganization } from '../lib/context';
import { CallDetailsDrawer } from './CallDetailsDrawer';

interface CampaignTransferHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaignId: string;
  campaignName: string;
}

type SortField = 'transfer_timestamp' | 'transfer_status' | 'transfer_duration';
type SortOrder = 'asc' | 'desc';

export function CampaignTransferHistoryModal({
  isOpen,
  onClose,
  campaignId,
  campaignName,
}: CampaignTransferHistoryModalProps) {
  const { organization } = useOrganization();
  const [transfers, setTransfers] = useState<CampaignTransferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalTransfers, setTotalTransfers] = useState(0);
  const pageSize = 20;

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [modeFilter, setModeFilter] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);

  // Sorting
  const [sortBy, setSortBy] = useState<SortField>('transfer_timestamp');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  // Call details drawer
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [showCallDetails, setShowCallDetails] = useState(false);

  useEffect(() => {
    if (isOpen && organization?.id && campaignId) {
      fetchTransfers();
    }
  }, [isOpen, organization?.id, campaignId, currentPage, sortBy, sortOrder, statusFilter, modeFilter]);

  const fetchTransfers = async () => {
    if (!organization?.id) return;

    try {
      setLoading(true);
      setError(null);

      const filters: CampaignTransfersFilters = {
        page: currentPage,
        pageSize,
        sortBy,
        sortOrder,
      };

      if (statusFilter) {
        filters.transferStatus = statusFilter as any;
      }

      if (modeFilter) {
        filters.transferMode = modeFilter as any;
      }

      const response = await campaignTransfersApi.getCampaignTransfers(
        organization.id,
        campaignId,
        filters
      );
      
      setTransfers(response.data.transfers);
      setTotalPages(response.data.pagination.totalPages);
      setTotalTransfers(response.data.pagination.total);
    } catch (err: any) {
      console.error('Error fetching transfers:', err);
      setError(err.response?.data?.error || 'Failed to load transfer history');
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  const handleViewTransfer = (transfer: CampaignTransferRecord) => {
    setSelectedCallId(transfer.call_id || null);
    setShowCallDetails(true);
  };

  const getSortIcon = (field: SortField) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="w-4 h-4 opacity-40" />;
    }
    return sortOrder === 'asc' ? 
      <ArrowUp className="w-4 h-4 text-blue-400" /> : 
      <ArrowDown className="w-4 h-4 text-blue-400" />;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'text-emerald-400';
      case 'failed':
        return 'text-red-400';
      case 'initiated':
        return 'text-amber-400';
      default:
        return 'text-slate-400';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-5 h-5" />;
      case 'failed':
        return <XCircle className="w-5 h-5" />;
      case 'initiated':
        return <PhoneForwarded className="w-5 h-5" />;
      default:
        return <Phone className="w-5 h-5" />;
    }
  };

  const formatDuration = (seconds: number | null): string => {
    if (!seconds) return 'N/A';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }).format(date);
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && createPortal(
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
            />

            {/* Modal */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="fixed inset-4 md:inset-8 bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl z-[110] overflow-hidden flex flex-col shadow-2xl"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-slate-700/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-purple-500/20 rounded-lg">
                    <PhoneForwarded className="w-6 h-6 text-purple-400" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-slate-100">Transfer History</h2>
                    <p className="text-sm text-slate-400 mt-1">{campaignName}</p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <X className="w-6 h-6 text-slate-400" />
                </button>
              </div>

              {/* Filters Bar */}
              <div className="p-4 border-b border-slate-700/50 bg-slate-800/30">
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                      showFilters ? 'bg-blue-500/20 text-blue-400' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <Filter className="w-4 h-4" />
                    Filters
                  </button>

                  {showFilters && (
                    <motion.div
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="flex items-center gap-3"
                    >
                      <select
                        value={statusFilter}
                        onChange={(e) => {
                          setStatusFilter(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-300 text-sm focus:outline-none focus:border-blue-500"
                      >
                        <option value="">All Statuses</option>
                        <option value="completed">Completed</option>
                        <option value="failed">Failed</option>
                        <option value="initiated">Initiated</option>
                      </select>

                      <select
                        value={modeFilter}
                        onChange={(e) => {
                          setModeFilter(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-300 text-sm focus:outline-none focus:border-blue-500"
                      >
                        <option value="">All Modes</option>
                        <option value="phone">Phone</option>
                        <option value="agent">Agent</option>
                      </select>

                      <button
                        onClick={() => {
                          setStatusFilter('');
                          setModeFilter('');
                          setCurrentPage(1);
                        }}
                        className="px-3 py-2 text-sm text-slate-400 hover:text-slate-300"
                      >
                        Clear
                      </button>
                    </motion.div>
                  )}

                  <div className="ml-auto text-sm text-slate-400">
                    {totalTransfers} total transfer{totalTransfers !== 1 ? 's' : ''}
                  </div>
                </div>
              </div>

              {/* Content */}
              <div className="flex-1 overflow-auto p-6">
                {loading ? (
                  <div className="flex items-center justify-center h-64">
                    <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
                  </div>
                ) : error ? (
                  <div className="flex items-center justify-center h-64">
                    <div className="text-center">
                      <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
                      <p className="text-red-400 font-medium">{error}</p>
                    </div>
                  </div>
                ) : transfers.length === 0 ? (
                  <div className="flex items-center justify-center h-64">
                    <div className="text-center">
                      <PhoneForwarded className="w-12 h-12 text-slate-600 mx-auto mb-4" />
                      <p className="text-slate-400">No transfers found for this campaign</p>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-slate-700/50">
                          <th className="text-left py-3 px-4">
                            <button
                              onClick={() => handleSort('transfer_timestamp')}
                              className="flex items-center gap-2 text-slate-400 hover:text-slate-300 text-sm font-medium"
                            >
                              Date/Time
                              {getSortIcon('transfer_timestamp')}
                            </button>
                          </th>
                          <th className="text-left py-3 px-4 text-slate-400 text-sm font-medium">
                            From
                          </th>
                          <th className="text-left py-3 px-4 text-slate-400 text-sm font-medium">
                            To
                          </th>
                          <th className="text-left py-3 px-4 text-slate-400 text-sm font-medium">
                            Mode
                          </th>
                          <th className="text-left py-3 px-4">
                            <button
                              onClick={() => handleSort('transfer_status')}
                              className="flex items-center gap-2 text-slate-400 hover:text-slate-300 text-sm font-medium"
                            >
                              Status
                              {getSortIcon('transfer_status')}
                            </button>
                          </th>
                          <th className="text-left py-3 px-4">
                            <button
                              onClick={() => handleSort('transfer_duration')}
                              className="flex items-center gap-2 text-slate-400 hover:text-slate-300 text-sm font-medium"
                            >
                              Duration
                              {getSortIcon('transfer_duration')}
                            </button>
                          </th>
                          <th className="text-left py-3 px-4 text-slate-400 text-sm font-medium">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {transfers.map((transfer) => (
                          <tr
                            key={transfer.id}
                            className="border-b border-slate-700/30 hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-4 px-4">
                              <div className="text-slate-300 text-sm">
                                {formatDate(transfer.transfer_timestamp)}
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <div className="text-slate-300 text-sm font-mono">
                                {transfer.from_phone || 'N/A'}
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <div className="text-slate-300 text-sm font-mono">
                                {transfer.to_phone || transfer.transfer_number || 'N/A'}
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
                                {transfer.transfer_mode}
                              </span>
                            </td>
                            <td className="py-4 px-4">
                              <div className={`flex items-center gap-2 ${getStatusColor(transfer.transfer_status)}`}>
                                {getStatusIcon(transfer.transfer_status)}
                                <span className="text-sm font-medium capitalize">
                                  {transfer.transfer_status}
                                </span>
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <div className="text-slate-300 text-sm">
                                {formatDuration(transfer.transfer_duration || transfer.call_duration)}
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <button
                                onClick={() => handleViewTransfer(transfer)}
                                className="flex items-center gap-2 px-3 py-1.5 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 rounded-lg text-sm transition-colors"
                              >
                                <Eye className="w-4 h-4" />
                                View Details
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Pagination */}
              {!loading && !error && transfers.length > 0 && (
                <div className="border-t border-slate-700/50 p-4 bg-slate-800/30">
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-slate-400">
                      Page {currentPage} of {totalPages}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronLeft className="w-5 h-5 text-slate-400" />
                      </button>
                      <button
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronRight className="w-5 h-5 text-slate-400" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </>,
          document.body
        )}
      </AnimatePresence>

      {/* Call Details Drawer */}
      {selectedCallId && (
        <CallDetailsDrawer
          isOpen={showCallDetails}
          onClose={() => {
            setShowCallDetails(false);
            setSelectedCallId(null);
          }}
          callId={selectedCallId}
        />
      )}
    </>
  );
}
