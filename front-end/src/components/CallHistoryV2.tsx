import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, Filter, RefreshCcw, Calendar, Clock, 
  Phone, PhoneCall, PhoneIncoming, PhoneOff,
  CheckCircle, XCircle, AlertCircle, 
  ChevronDown, ChevronUp, Download, MoreHorizontal,
  Play, Pause, FileText, ExternalLink, X
} from 'lucide-react';
import { useCallHistory } from '../hooks/useCallHistory';
import { formatDuration, formatPhoneNumber } from '../utils/format';
import { getEnhancedCallerDisplay } from '../utils/areaCodeLookup';
import { TableSkeleton } from './ui/Skeleton';
import { Button, ButtonGroup } from './ui/Button';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';
import { CallRecord } from '../services/callHistoryApi';
import { cn } from '../lib/utils';

// Status configurations
const statusConfig = {
  'completed': { icon: CheckCircle, color: 'text-emerald-500', label: 'Completed' },
  'transferred': { icon: ExternalLink, color: 'text-blue-500', label: 'Transferred' },
  'failed': { icon: XCircle, color: 'text-red-500', label: 'Failed' },
  'busy': { icon: PhoneOff, color: 'text-amber-500', label: 'Busy' },
  'no-answer': { icon: AlertCircle, color: 'text-slate-500', label: 'No Answer' },
  'in-progress': { icon: Phone, color: 'text-blue-500 animate-pulse', label: 'In Progress' }
};

// Call type configurations
const callTypeConfig = {
  'inbound': { icon: PhoneIncoming, label: 'Inbound', color: 'text-green-500' },
  'outbound': { icon: PhoneCall, label: 'Outbound', color: 'text-blue-500' },
  'transfer': { icon: ExternalLink, label: 'Transfer', color: 'text-purple-500' }
};

interface CallHistoryV2Props {
  embedded?: boolean;
  maxHeight?: string;
}

export function CallHistoryV2({ embedded = false, maxHeight = 'calc(100vh - 200px)' }: CallHistoryV2Props) {
  const { } = useAuth();
  const { organization } = useOrganization();
  const {
    callHistory,
    loading,
    error,
    filters,
    updateFilters,
    searchCalls,
    refreshData
  } = useCallHistory();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  
  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery) {
        searchCalls(searchQuery);
      } else {
        refreshData();
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refreshData();
    setTimeout(() => setIsRefreshing(false), 500);
  }, [refreshData]);

  const handleSort = useCallback((field: string) => {
    const newOrder = filters.sortBy === field && filters.sortOrder === 'desc' ? 'asc' : 'desc';
    updateFilters({ sortBy: field as any, sortOrder: newOrder });
  }, [filters, updateFilters]);

  const toggleRowSelection = useCallback((callId: number) => {
    setSelectedRows(prev => {
      const newSet = new Set(prev);
      if (newSet.has(callId)) {
        newSet.delete(callId);
      } else {
        newSet.add(callId);
      }
      return newSet;
    });
  }, []);

  const toggleAllRows = useCallback(() => {
    if (!callHistory || callHistory.length === 0) {
      setSelectedRows(new Set());
      return;
    }
    if (selectedRows.size === callHistory.length) {
      setSelectedRows(new Set());
    } else {
      setSelectedRows(new Set(callHistory.map(c => c.id)));
    }
  }, [selectedRows, callHistory]);

  const clearFilters = useCallback(() => {
    setSearchQuery('');
    updateFilters({
      status: undefined,
      startDate: undefined,
      endDate: undefined,
      sortBy: 'created_at',
      sortOrder: 'desc'
    });
  }, [updateFilters]);

  return (
    <div className={cn(
      "flex flex-col h-full bg-[var(--bg-1)]",
      !embedded && "container-lg mx-auto px-6 py-8"
    )}>
      {/* Page Header */}
      {!embedded && (
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-[var(--text-1)] mb-2">
            Call History
          </h1>
          <p className="text-[var(--text-2)]">
            View and analyze past calls with detailed insights
          </p>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-[var(--bg-2)] border-b border-[var(--border-subtle)] px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center justify-between gap-4">
          {/* Search */}
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-3)]" />
              <input
                type="text"
                placeholder="Search by phone, name, or disposition..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 pl-10 pr-4 bg-[var(--bg-3)] border border-[var(--border-default)] rounded-lg text-[var(--text-1)] placeholder-[var(--text-3)] focus:outline-none focus:border-[var(--brand-primary)] focus:ring-1 focus:ring-[var(--brand-primary)] transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-3)] hover:text-[var(--text-1)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Filter Controls */}
          <div className="flex items-center gap-2">
            {/* Date Range */}
            <Button
              variant="secondary"
              size="md"
              icon={<Calendar className="w-4 h-4" />}
              onClick={() => setShowFilterPanel(!showFilterPanel)}
            >
              Last 30 Days
            </Button>

            {/* More Filters */}
            <Button
              variant="secondary"
              size="md"
              icon={<Filter className="w-4 h-4" />}
              onClick={() => setShowFilterPanel(!showFilterPanel)}
            >
              Filters
              {(filters.status || filters.disposition) && (
                <span className="ml-1 px-1.5 py-0.5 bg-[var(--brand-primary)] text-white text-xs rounded-full">
                  {[filters.status, filters.disposition].filter(Boolean).length}
                </span>
              )}
            </Button>

            {/* Clear Filters */}
            {(searchQuery || filters.status || filters.disposition) && (
              <Button
                variant="tertiary"
                size="md"
                onClick={clearFilters}
              >
                Clear All
              </Button>
            )}

            <div className="w-px h-6 bg-[var(--border-default)]" />

            {/* Actions */}
            <ButtonGroup>
              <Button
                variant="secondary"
                size="md"
                icon={<RefreshCcw className={cn("w-4 h-4", isRefreshing && "animate-spin")} />}
                onClick={handleRefresh}
                disabled={isRefreshing}
                tooltip="Refresh"
              />
              <Button
                variant="secondary"
                size="md"
                icon={<Download className="w-4 h-4" />}
                tooltip="Export"
              />
            </ButtonGroup>
          </div>
        </div>

        {/* Bulk Actions Bar */}
        <AnimatePresence>
          {selectedRows.size > 0 && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="mt-3 flex items-center justify-between"
            >
              <span className="text-sm text-[var(--text-2)]">
                {selectedRows.size} {selectedRows.size === 1 ? 'call' : 'calls'} selected
              </span>
              <ButtonGroup>
                <Button variant="secondary" size="sm">Export Selected</Button>
                <Button variant="secondary" size="sm">Tag Selected</Button>
                <Button variant="tertiary" size="sm" onClick={() => setSelectedRows(new Set())}>
                  Clear Selection
                </Button>
              </ButtonGroup>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Table Container */}
      <div className="flex-1 overflow-auto bg-[var(--bg-2)] relative" style={{ maxHeight }}>
        {loading ? (
          <TableSkeleton rows={15} columns={7} />
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-64">
            <AlertCircle className="w-12 h-12 text-[var(--text-3)] mb-4" />
            <h3 className="text-lg font-medium text-[var(--text-1)] mb-2">Failed to Load Calls</h3>
            <p className="text-[var(--text-2)] mb-4">{error}</p>
            <Button variant="primary" onClick={handleRefresh}>
              Retry
            </Button>
          </div>
        ) : !callHistory || callHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64">
            <Phone className="w-12 h-12 text-[var(--text-3)] mb-4" />
            <h3 className="text-lg font-medium text-[var(--text-1)] mb-2">No Calls Found</h3>
            <p className="text-[var(--text-2)] mb-4">
              {searchQuery || filters.status || filters.disposition
                ? 'Try adjusting your filters to see more results'
                : 'Your call history will appear here'}
            </p>
            {(searchQuery || filters.status || filters.disposition) && (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            )}
          </div>
        ) : (
          <table className="w-full">
            {/* Sticky Header */}
            <thead className="sticky top-0 bg-[var(--bg-2)] border-b border-[var(--border-subtle)] z-20" style={{ position: 'sticky', top: 0 }}>
              <tr className="text-left">
                <th className="px-4 py-3 w-12">
                  <input
                    type="checkbox"
                    checked={callHistory && selectedRows.size === callHistory.length && callHistory.length > 0}
                    onChange={toggleAllRows}
                    className="w-4 h-4 rounded border-[var(--border-default)] bg-[var(--bg-3)] text-[var(--brand-primary)] focus:ring-[var(--brand-primary)]"
                  />
                </th>
                <th className="px-4 py-3">
                  <button
                    onClick={() => handleSort('to_number')}
                    className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors"
                  >
                    Caller
                    {filters.sortBy === 'to_number' && (
                      <ChevronUp className={cn("w-3 h-3", filters.sortOrder === 'desc' && "rotate-180")} />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    onClick={() => handleSort('created_at')}
                    className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors"
                  >
                    Date & Time
                    {filters.sortBy === 'created_at' && (
                      <ChevronUp className={cn("w-3 h-3", filters.sortOrder === 'desc' && "rotate-180")} />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button
                    onClick={() => handleSort('duration')}
                    className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors ml-auto"
                  >
                    Duration
                    {filters.sortBy === 'duration' && (
                      <ChevronUp className={cn("w-3 h-3", filters.sortOrder === 'desc' && "rotate-180")} />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-3)]">
                    Type
                  </div>
                </th>
                <th className="px-4 py-3">
                  <button
                    onClick={() => handleSort('status')}
                    className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors"
                  >
                    Status
                    {filters.sortBy === 'status' && (
                      <ChevronUp className={cn("w-3 h-3", filters.sortOrder === 'desc' && "rotate-180")} />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    onClick={() => handleSort('answered_by')}
                    className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors"
                  >
                    Agent
                    {filters.sortBy === 'answered_by' && (
                      <ChevronUp className={cn("w-3 h-3", filters.sortOrder === 'desc' && "rotate-180")} />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 w-20">
                  <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-3)]">
                    Actions
                  </div>
                </th>
              </tr>
            </thead>

            {/* Table Body with Zebra Stripes */}
            <tbody>
              {callHistory && Array.isArray(callHistory) ? callHistory.map((call, index) => {
                const callerInfo = getEnhancedCallerDisplay(call.to_number || 'Unknown');
                const status = statusConfig[call.status as keyof typeof statusConfig] || statusConfig['failed'];
                const callType = call.transfer_status ? callTypeConfig['transfer'] : 
                                (call.direction === 'inbound' ? callTypeConfig['inbound'] : callTypeConfig['outbound']);

                return (
                  <React.Fragment key={call.id}>
                    <tr 
                      className={cn(
                        "h-12 border-b border-[var(--border-subtle)] hover:bg-[var(--bg-3)] transition-colors cursor-pointer",
                        selectedRows.has(call.id) && "bg-[var(--table-selected-bg)]"
                      )}
                      style={{ backgroundColor: index % 2 === 1 ? 'var(--table-zebra-bg)' : 'transparent' }}
                      onClick={() => setExpandedRow(expandedRow === call.id ? null : call.id)}
                    >
                      <td className="px-4">
                        <input
                          type="checkbox"
                          checked={selectedRows.has(call.id)}
                          onChange={(e) => {
                            e.stopPropagation();
                            toggleRowSelection(call.id);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="w-4 h-4 rounded border-[var(--border-default)] bg-[var(--bg-3)] text-[var(--brand-primary)] focus:ring-[var(--brand-primary)]"
                        />
                      </td>
                      <td className="px-4">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-[var(--text-1)] truncate max-w-[200px]" title={formatPhoneNumber(call.to_number || 'Unknown')}>
                            {formatPhoneNumber(call.to_number || 'Unknown')}
                          </span>
                          <span className="text-xs text-[var(--text-3)] truncate max-w-[200px]" title={callerInfo.location}>
                            {callerInfo.location}
                          </span>
                        </div>
                      </td>
                      <td className="px-4">
                        <div className="flex flex-col">
                          <span className="text-sm text-[var(--text-1)]">
                            {new Date(call.created_at).toLocaleDateString()}
                          </span>
                          <span className="text-xs text-[var(--text-3)]">
                            {new Date(call.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 text-right">
                        <span className="text-sm font-mono text-[var(--text-1)] tabular-nums">
                          {formatDuration(call.duration)}
                        </span>
                      </td>
                      <td className="px-4">
                        <div className="flex items-center gap-2">
                          <callType.icon className={cn("w-4 h-4", callType.color)} />
                          <span className="text-sm text-[var(--text-2)]">
                            {callType.label}
                          </span>
                        </div>
                      </td>
                      <td className="px-4">
                        <div className="flex items-center gap-2">
                          <status.icon className={cn("w-4 h-4", status.color)} />
                          <span className="text-sm text-[var(--text-2)]">
                            {status.label}
                          </span>
                        </div>
                      </td>
                      <td className="px-4">
                        <span className="text-sm text-[var(--text-2)] truncate block max-w-[150px]" title={call.answered_by || '-'}>
                          {call.answered_by || '-'}
                        </span>
                      </td>
                      <td className="px-4">
                        <ButtonGroup>
                          {call.recording_url && (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={<Play className="w-3 h-3" />}
                              onClick={(e) => {
                                e.stopPropagation();
                                // Handle play
                              }}
                              tooltip="Play Recording"
                            />
                          )}
                          {call.transcript && (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={<FileText className="w-3 h-3" />}
                              onClick={(e) => {
                                e.stopPropagation();
                                // Handle transcript
                              }}
                              tooltip="View Transcript"
                            />
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<MoreHorizontal className="w-3 h-3" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              // Handle more actions
                            }}
                            tooltip="More Actions"
                          />
                        </ButtonGroup>
                      </td>
                    </tr>

                    {/* Expanded Row Details */}
                    <AnimatePresence>
                      {expandedRow === call.id && (
                        <tr>
                          <td colSpan={8}>
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="px-8 py-6 bg-[var(--bg-1)] border-b border-[var(--border-subtle)]"
                            >
                              <div className="grid grid-cols-3 gap-6">
                                <div>
                                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-3)] mb-2">
                                    Call Details
                                  </h4>
                                  <dl className="space-y-1">
                                    <div className="flex justify-between">
                                      <dt className="text-sm text-[var(--text-3)]">Call ID:</dt>
                                      <dd className="text-sm font-mono text-[var(--text-1)]">{call.call_sid}</dd>
                                    </div>
                                    <div className="flex justify-between">
                                      <dt className="text-sm text-[var(--text-3)]">Direction:</dt>
                                      <dd className="text-sm text-[var(--text-1)]">{call.direction || 'Outbound'}</dd>
                                    </div>
                                    {call.disposition && (
                                      <div className="flex justify-between">
                                        <dt className="text-sm text-[var(--text-3)]">Disposition:</dt>
                                        <dd className="text-sm text-[var(--text-1)]">{call.disposition}</dd>
                                      </div>
                                    )}
                                  </dl>
                                </div>

                                {call.transfer_info && (
                                  <div>
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-3)] mb-2">
                                      Transfer Information
                                    </h4>
                                    <dl className="space-y-1">
                                      <div className="flex justify-between">
                                        <dt className="text-sm text-[var(--text-3)]">Status:</dt>
                                        <dd className="text-sm text-[var(--text-1)]">{call.transfer_info.status}</dd>
                                      </div>
                                      {call.transfer_info.transferred_to && (
                                        <div className="flex justify-between">
                                          <dt className="text-sm text-[var(--text-3)]">To:</dt>
                                          <dd className="text-sm text-[var(--text-1)]">{call.transfer_info.transferred_to}</dd>
                                        </div>
                                      )}
                                    </dl>
                                  </div>
                                )}

                                {(call.recording_url || call.transcript) && (
                                  <div>
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-3)] mb-2">
                                      Resources
                                    </h4>
                                    <div className="space-y-2">
                                      {call.recording_url && (
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          icon={<Play className="w-3 h-3" />}
                                          fullWidth
                                        >
                                          Play Recording
                                        </Button>
                                      )}
                                      {call.transcript && (
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          icon={<FileText className="w-3 h-3" />}
                                          fullWidth
                                        >
                                          View Transcript
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          </td>
                        </tr>
                      )}
                    </AnimatePresence>
                  </React.Fragment>
                );
              }) : null}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}