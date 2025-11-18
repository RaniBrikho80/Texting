import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { User, Calendar, Edit2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { crmClientsApi } from '../../lib/portalApi';

interface AuditEntry {
  id: string;
  client_id: string;
  user_id: string;
  user_email: string;
  action_type: 'create' | 'update' | 'delete';
  field_changes: Record<string, { old: any; new: any }>;
  created_at: string;
}

interface AuditHistoryTimelineProps {
  clientId: string;
}

export function AuditHistoryTimeline({ clientId }: AuditHistoryTimelineProps) {
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedEntries, setExpandedEntries] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchAuditLog();
  }, [clientId]);

  const fetchAuditLog = async () => {
    setLoading(true);
    setError(null);
    try {
      const log = await crmClientsApi.getAuditLog(clientId);
      setAuditLog(log);
    } catch (err) {
      console.error('Error fetching audit log:', err);
      setError('Failed to load audit history');
    } finally {
      setLoading(false);
    }
  };

  const toggleExpanded = (entryId: string) => {
    setExpandedEntries(prev => {
      const newSet = new Set(prev);
      if (newSet.has(entryId)) {
        newSet.delete(entryId);
      } else {
        newSet.add(entryId);
      }
      return newSet;
    });
  };

  const formatFieldName = (field: string): string => {
    return field
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const formatValue = (value: any): string => {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'string') return value;
    return JSON.stringify(value);
  };

  const formatTimestamp = (timestamp: string): string => {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getActionColor = (action: string) => {
    switch (action) {
      case 'create':
        return 'text-emerald-400';
      case 'update':
        return 'text-blue-400';
      case 'delete':
        return 'text-red-400';
      default:
        return 'text-slate-400';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-500/10 backdrop-blur-xl rounded-lg border border-red-400/30 p-6">
        <p className="text-red-300 text-center">{error}</p>
      </div>
    );
  }

  if (auditLog.length === 0) {
    return (
      <div className="bg-slate-800/50 backdrop-blur-xl rounded-lg border border-slate-700/40 p-12">
        <div className="text-center">
          <Edit2 className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <p className="text-slate-400 text-lg">No audit history available</p>
          <p className="text-slate-500 text-sm mt-2">
            Changes to this client will appear here
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        {/* Timeline Line */}
        <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-gradient-to-b from-blue-500/50 to-purple-500/50" />

        {/* Audit Entries */}
        <div className="space-y-6">
          {auditLog.map((entry, index) => {
            const isExpanded = expandedEntries.has(entry.id);
            const fieldChanges = entry.field_changes && typeof entry.field_changes === 'object' && !Array.isArray(entry.field_changes) 
              ? entry.field_changes 
              : {};
            const fieldCount = Object.keys(fieldChanges).length;

            return (
              <motion.div
                key={entry.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="relative pl-16"
              >
                {/* Timeline Dot */}
                <div className={`absolute left-4 top-2 w-4 h-4 rounded-full border-2 
                              border-slate-900 bg-gradient-to-br from-blue-500 to-purple-600
                              shadow-lg shadow-blue-500/50`} />

                {/* Entry Card */}
                <div className="bg-slate-800/50 backdrop-blur-xl rounded-lg border 
                              border-slate-700/40 overflow-hidden hover:border-slate-600/60
                              transition-all duration-200">
                  {/* Header */}
                  <button
                    onClick={() => toggleExpanded(entry.id)}
                    className="w-full p-4 text-left hover:bg-slate-700/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <User className="w-4 h-4 text-blue-400" />
                          <span className="text-white font-medium">{entry.user_email}</span>
                          <span className={`px-2 py-0.5 rounded text-xs font-medium uppercase ${getActionColor(entry.action_type)}`}>
                            {entry.action_type}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-slate-400">
                          <Calendar className="w-3.5 h-3.5" />
                          {formatTimestamp(entry.created_at)}
                        </div>
                        <div className="mt-2 text-sm text-slate-300">
                          {fieldCount} field{fieldCount !== 1 ? 's' : ''} changed
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-slate-700/40"
                    >
                      <div className="p-4 space-y-3">
                        {Object.entries(fieldChanges).map(([field, change]) => (
                          <div key={field} className="bg-slate-900/50 rounded-lg p-3">
                            <div className="text-sm font-medium text-slate-300 mb-2">
                              {formatFieldName(field)}
                            </div>
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              <div>
                                <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">
                                  Before
                                </div>
                                <div className="text-red-300 font-mono bg-red-500/10 px-2 py-1 rounded">
                                  {formatValue(change.old)}
                                </div>
                              </div>
                              <div>
                                <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">
                                  After
                                </div>
                                <div className="text-emerald-300 font-mono bg-emerald-500/10 px-2 py-1 rounded">
                                  {formatValue(change.new)}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
