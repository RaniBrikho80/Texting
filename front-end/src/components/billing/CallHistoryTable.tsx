import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Phone, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  DollarSign,
  Filter,
  Search,
  Eye,
  Calendar,
  Target,
  Shield
} from 'lucide-react';
import { CallHistoryResponse } from '../../services/billingApi';

interface CallHistoryTableProps {
  callHistory: CallHistoryResponse['data'] | null;
  loading?: boolean;
  onLoadMore?: () => void;
  onViewDetails?: (callId: string) => void;
}

export function CallHistoryTable({
  callHistory,
  loading = false,
  onLoadMore,
  onViewDetails
}: CallHistoryTableProps) {
  const [filter, setFilter] = useState<'all' | 'legitimate' | 'spam'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const getCallStatusIcon = (isLegitimate: boolean, confidence: number) => {
    if (isLegitimate) {
      return confidence >= 0.8 ? CheckCircle2 : Target;
    }
    return XCircle;
  };

  const getCallStatusColor = (isLegitimate: boolean, confidence: number) => {
    if (isLegitimate) {
      return confidence >= 0.8 ? 'text-emerald-400' : 'text-amber-400';
    }
    return 'text-red-400';
  };

  const getBillingStatusColor = (status: string) => {
    switch (status) {
      case 'counted': return 'text-blue-400 bg-blue-500/10 border-blue-400/50';
      case 'overage': return 'text-red-400 bg-red-500/10 border-red-400/50';
      case 'free': return 'text-emerald-400 bg-emerald-500/10 border-emerald-400/50';
      default: return 'text-slate-400 billing-card admin-border';
    }
  };

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      const number = cleaned.substring(1);
      return `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
    }
    return phone;
  };

  if (loading) {
    return (
      <div className="billing-surface backdrop-blur-xl rounded-3xl border admin-border p-6
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        <div className="animate-pulse space-y-4">
          <div className="h-8 billing-skeleton rounded w-48" />
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-16 billing-card rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!callHistory?.events?.length) {
    return (
      <div className="billing-surface backdrop-blur-xl rounded-3xl border admin-border p-8
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)] text-center">
        <div className="w-16 h-16 billing-muted rounded-2xl flex items-center justify-center mx-auto mb-4">
          <Phone className="w-8 h-8 text-slate-400" />
        </div>
        <h4 className="text-slate-900 dark:text-white font-medium mb-2">No Call History</h4>
        <p className="text-slate-400">Recent call activity will appear here</p>
      </div>
    );
  }

  const filteredCalls = callHistory.events.filter(call => {
    const matchesFilter = filter === 'all' || 
      (filter === 'legitimate' && call.is_legitimate) ||
      (filter === 'spam' && !call.is_legitimate);
    
    const matchesSearch = !searchQuery || 
      call.caller.toLowerCase().includes(searchQuery.toLowerCase()) ||
      call.called.toLowerCase().includes(searchQuery.toLowerCase()) ||
      call.category.toLowerCase().includes(searchQuery.toLowerCase());
    
    return matchesFilter && matchesSearch;
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="billing-surface backdrop-blur-xl rounded-3xl border admin-border overflow-hidden
               shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
    >
      {/* Header */}
      <div className="p-6 border-b admin-border billing-card">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-indigo-500/20 to-purple-500/20 
                         rounded-xl flex items-center justify-center border border-indigo-400/30">
              <Phone className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">Call History</h3>
              <p className="text-slate-400 text-sm">Recent call validation results</p>
            </div>
          </div>
          
          <div className="text-slate-400 text-sm">
            {filteredCalls.length} of {callHistory.events.length} calls
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search calls..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 billing-muted border admin-border rounded-lg
                       text-slate-900 dark:text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none
                       transition-all duration-300"
            />
          </div>
          
          <div className="flex gap-2">
            {[
              { key: 'all', label: 'All Calls' },
              { key: 'legitimate', label: 'Legitimate' },
              { key: 'spam', label: 'Spam' }
            ].map((option) => (
              <button
                key={option.key}
                onClick={() => setFilter(option.key as any)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200
                         ${filter === option.key 
                           ? 'bg-purple-500/20 text-purple-300 border border-purple-400/50' 
                           : 'billing-muted text-slate-400 hover:text-white border admin-border'
                         }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="billing-card border-b admin-border">
            <tr>
              <th className="px-6 py-4 text-left text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                Call Details
              </th>
              <th className="px-6 py-4 text-left text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                Validation
              </th>
              <th className="px-6 py-4 text-left text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                Billing
              </th>
              <th className="px-6 py-4 text-left text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                Duration
              </th>
              <th className="px-6 py-4 text-right text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-600/30">
            <AnimatePresence>
              {filteredCalls.map((call, index) => {
                const StatusIcon = getCallStatusIcon(call.is_legitimate, call.confidence);
                const statusColor = getCallStatusColor(call.is_legitimate, call.confidence);
                
                return (
                  <motion.tr
                    key={call.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ delay: index * 0.05, duration: 0.3 }}
                    className="hover:billing-card transition-all duration-200"
                  >
                    <td className="px-6 py-4">
                      <div className="space-y-1">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {formatPhoneNumber(call.caller)} → {formatPhoneNumber(call.called)}
                        </div>
                        <div className="text-slate-400 text-sm">
                          {new Date(call.timestamp).toLocaleString()}
                        </div>
                        <div className="text-slate-500 text-xs">
                          {call.category}
                        </div>
                      </div>
                    </td>
                    
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 mb-1">
                        <StatusIcon className={`w-4 h-4 ${statusColor}`} />
                        <span className={`font-medium ${statusColor}`}>
                          {call.is_legitimate ? 'Legitimate' : 'Spam'}
                        </span>
                      </div>
                      <div className="text-slate-400 text-sm">
                        {(call.confidence * 100).toFixed(1)}% confidence
                      </div>
                      {call.flags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {call.flags.slice(0, 2).map((flag) => (
                            <span
                              key={flag}
                              className="px-2 py-1 billing-skeleton text-slate-400 text-xs rounded-full"
                            >
                              {flag}
                            </span>
                          ))}
                          {call.flags.length > 2 && (
                            <span className="text-slate-500 text-xs">
                              +{call.flags.length - 2}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    
                    <td className="px-6 py-4">
                      <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getBillingStatusColor(call.billing_status)}`}>
                        {call.billing_status.charAt(0).toUpperCase() + call.billing_status.slice(1)}
                      </div>
                      {call.overage_cost > 0 && (
                        <div className="text-red-400 text-sm mt-1">
                          +${call.overage_cost.toFixed(2)}
                        </div>
                      )}
                    </td>
                    
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-400" />
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {formatDuration(call.duration)}
                        </span>
                      </div>
                    </td>
                    
                    <td className="px-6 py-4 text-right">
                      {onViewDetails && (
                        <motion.button
                          onClick={() => onViewDetails(call.id)}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          className="p-2 text-blue-400 hover:text-blue-300 rounded-lg hover:bg-blue-500/20
                                   transition-all duration-200"
                        >
                          <Eye className="w-4 h-4" />
                        </motion.button>
                      )}
                    </td>
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </tbody>
        </table>
      </div>

      {/* Load More */}
      {callHistory.pagination.has_more && onLoadMore && (
        <div className="p-6 border-t admin-border text-center">
          <motion.button
            onClick={onLoadMore}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="px-6 py-3 billing-muted text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white
                     border admin-border hover:admin-border 
                     rounded-xl transition-all duration-200 font-medium"
          >
            Load More Calls ({callHistory.pagination.total_count - callHistory.events.length} remaining)
          </motion.button>
        </div>
      )}

      {/* Empty State */}
      {filteredCalls.length === 0 && !loading && (
        <div className="p-12 text-center">
          <div className="w-16 h-16 billing-muted rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Phone className="w-8 h-8 text-slate-400" />
          </div>
          <h4 className="text-slate-900 dark:text-white font-medium mb-2">No calls found</h4>
          <p className="text-slate-400 text-sm">
            {searchQuery || filter !== 'all' 
              ? 'Try adjusting your search or filters' 
              : 'Recent call activity will appear here'
            }
          </p>
        </div>
      )}
    </motion.div>
  );
}