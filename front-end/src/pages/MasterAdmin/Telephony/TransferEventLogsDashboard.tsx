import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  PhoneForwarded, Search, Filter, X, AlertCircle, 
  CheckCircle, Clock, XCircle,
  ChevronDown, ChevronUp, RefreshCw,
  ArrowUpDown, Eye
} from 'lucide-react';
import { fetchWithAuth } from '../../../lib/fetchWithAuth';

interface TransferEvent {
  id: string;
  created_at: string;
  organization_id: string;
  organization_name?: string;
  call_sid: string | null;
  ultravox_call_id: string | null;
  ai_agent_id: string | null;
  receptionist_config_id: string | null;
  transfer_reason: string | null;
  transfer_target: string | null;
  transfer_notes: string | null;
  phone_book_query: string | null;
  phone_book_match: any;
  transfer_mode: string | null;
  transfer_number: string | null;
  status: 'initiated' | 'executed' | 'failed' | 'completed';
  timings: any;
  error: any;
  request_ip: string | null;
  user_agent: string | null;
  metadata: any;
}

interface TransferStats {
  total: number;
  statusBreakdown: Record<string, number>;
  avgTimings: {
    phoneBookLookup: number;
    receptionistLookup: number;
    transferExecution: number;
    total: number;
  };
  byOrganization: Array<{ organization_id: string; organization_name: string; count: number }>;
  matchTypeBreakdown: Record<string, number>;
}

const TransferEventLogsDashboard: React.FC = () => {
  const [events, setEvents] = useState<TransferEvent[]>([]);
  const [stats, setStats] = useState<TransferStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [organizationFilter, setOrganizationFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  
  // Organizations list
  const [organizations, setOrganizations] = useState<Array<{ id: string; name: string }>>([]);
  
  // Selected event for detailed view
  const [selectedEvent, setSelectedEvent] = useState<TransferEvent | null>(null);
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(20);
  
  // Sorting
  const [sortField, setSortField] = useState<'created_at' | 'status'>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    loadOrganizations();
  }, []);

  useEffect(() => {
    loadData();
  }, [currentPage, sortField, sortOrder, statusFilter, organizationFilter, dateFrom, dateTo, searchQuery]);

  const loadOrganizations = async () => {
    try {
      const response = await fetchWithAuth('/api/v1/organizations/me');
      if (response.ok) {
        const data = await response.json();
        setOrganizations(data || []);
      }
    } catch (err) {
      console.error('Failed to load organizations:', err);
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Build query params
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (organizationFilter !== 'all') params.append('organization_id', organizationFilter);
      if (dateFrom) params.append('date_from', dateFrom);
      if (dateTo) params.append('date_to', dateTo);
      if (searchQuery) params.append('search', searchQuery);
      params.append('page', currentPage.toString());
      params.append('limit', pageSize.toString());
      params.append('sort_by', sortField);
      params.append('sort_order', sortOrder);
      
      // Build stats params
      const statsParams = new URLSearchParams();
      if (organizationFilter !== 'all') statsParams.append('organization_id', organizationFilter);
      if (dateFrom) statsParams.append('start_date', dateFrom);
      if (dateTo) statsParams.append('end_date', dateTo);
      
      // Load events and stats in parallel
      const [eventsResponse, statsResponse] = await Promise.all([
        fetchWithAuth(`/api/v1/admin/transfer-event-logs?${params.toString()}`),
        fetchWithAuth(`/api/v1/admin/transfer-event-logs/stats?${statsParams.toString()}`)
      ]);
      
      if (!eventsResponse.ok || !statsResponse.ok) {
        throw new Error('Failed to load transfer event logs');
      }
      
      const eventsData = await eventsResponse.json();
      const statsData = await statsResponse.json();
      
      setEvents(eventsData.events || []);
      setStats(statsData.stats);
    } catch (err: any) {
      console.error('Error loading transfer event logs:', err);
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (field: 'created_at' | 'status') => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'initiated': return 'text-blue-400 bg-blue-500/10 border-blue-500/30';
      case 'executed': return 'text-green-400 bg-green-500/10 border-green-500/30';
      case 'completed': return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
      case 'failed': return 'text-red-400 bg-red-500/10 border-red-500/30';
      default: return 'text-slate-400 bg-slate-500/10 border-slate-500/30';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'initiated': return <Clock className="w-4 h-4" />;
      case 'executed': return <CheckCircle className="w-4 h-4" />;
      case 'completed': return <CheckCircle className="w-4 h-4" />;
      case 'failed': return <XCircle className="w-4 h-4" />;
      default: return <AlertCircle className="w-4 h-4" />;
    }
  };

  const formatDuration = (ms: number | undefined) => {
    if (!ms) return 'N/A';
    if (ms < 1000) return `${Math.round(ms)}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const formatPhoneNumber = (phone: string | null) => {
    if (!phone) return 'N/A';
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11) {
      return `+${cleaned[0]} (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
    }
    return phone;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Transfer Event Logs</h1>
          <p className="text-slate-400">Monitor and analyze call transfer operations</p>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-700 text-white rounded-xl transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatsCard
            title="Total Transfers"
            value={stats.total}
            icon={PhoneForwarded}
            color="purple"
          />
          <StatsCard
            title="Success Rate"
            value={`${stats.statusBreakdown?.executed ? Math.round((stats.statusBreakdown.executed / stats.total) * 100) : 0}%`}
            icon={CheckCircle}
            color="green"
          />
          <StatsCard
            title="Failed Transfers"
            value={stats.statusBreakdown?.failed || 0}
            icon={XCircle}
            color="red"
          />
          <StatsCard
            title="Avg Response Time"
            value={formatDuration(stats.avgTimings?.total || 0)}
            icon={Clock}
            color="blue"
          />
        </div>
      )}

      {/* Filters */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <Filter className="w-5 h-5 text-purple-400" />
            Filters
          </h3>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="text-slate-400 hover:text-white transition-colors"
          >
            {showFilters ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>
        </div>

        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              {/* Search */}
              <div>
                <label className="block text-sm text-slate-400 mb-2">Search</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Call ID, reason, target..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* Status Filter */}
              <div>
                <label className="block text-sm text-slate-400 mb-2">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="initiated">Initiated</option>
                  <option value="executed">Executed</option>
                  <option value="completed">Completed</option>
                  <option value="failed">Failed</option>
                </select>
              </div>

              {/* Organization Filter */}
              <div>
                <label className="block text-sm text-slate-400 mb-2">Organization</label>
                <select
                  value={organizationFilter}
                  onChange={(e) => setOrganizationFilter(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="all">All Organizations</option>
                  {organizations.map(org => (
                    <option key={org.id} value={org.id}>{org.name}</option>
                  ))}
                </select>
              </div>

              {/* Date From */}
              <div>
                <label className="block text-sm text-slate-400 mb-2">From Date</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              {/* Date To */}
              <div>
                <label className="block text-sm text-slate-400 mb-2">To Date</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-purple-500"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-red-400 font-medium">Error loading data</p>
            <p className="text-red-300 text-sm mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Events Table */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500" />
          </div>
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <PhoneForwarded className="w-12 h-12 text-slate-600 mb-4" />
            <p className="text-slate-400">No transfer events found</p>
            <p className="text-slate-500 text-sm mt-1">Try adjusting your filters</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-700 bg-slate-900/50">
                    <th className="px-4 py-3 text-left">
                      <button
                        onClick={() => handleSort('created_at')}
                        className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
                      >
                        Timestamp
                        <ArrowUpDown className="w-4 h-4" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-left">
                      <button
                        onClick={() => handleSort('status')}
                        className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
                      >
                        Status
                        <ArrowUpDown className="w-4 h-4" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-left text-slate-400">Call ID</th>
                    <th className="px-4 py-3 text-left text-slate-400">Target</th>
                    <th className="px-4 py-3 text-left text-slate-400">Transfer Number</th>
                    <th className="px-4 py-3 text-left text-slate-400">Duration</th>
                    <th className="px-4 py-3 text-left text-slate-400">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event, index) => (
                    <motion.tr
                      key={event.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors"
                    >
                      <td className="px-4 py-3 text-sm text-slate-300">
                        {new Date(event.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(event.status)}`}>
                          {getStatusIcon(event.status)}
                          {event.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-300 font-mono">
                        {event.call_sid ? event.call_sid.slice(0, 10) + '...' : 
                         event.ultravox_call_id ? event.ultravox_call_id.slice(0, 8) + '...' : 
                         'N/A'}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-300">
                        {event.transfer_target || event.phone_book_query || 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-300 font-mono">
                        {formatPhoneNumber(event.transfer_number)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-300">
                        {formatDuration(event.timings?.total)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setSelectedEvent(event)}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600/20 hover:bg-purple-600/30 text-purple-400 rounded-lg text-sm transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                          Details
                        </button>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-700">
              <p className="text-sm text-slate-400">
                Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, stats?.total || 0)} of {stats?.total || 0} events
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded-lg text-sm transition-colors"
                >
                  Previous
                </button>
                <button
                  onClick={() => setCurrentPage(currentPage + 1)}
                  disabled={!stats || currentPage * pageSize >= stats.total}
                  className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded-lg text-sm transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Event Details Modal */}
      <AnimatePresence>
        {selectedEvent && (
          <EventDetailsModal
            event={selectedEvent}
            onClose={() => setSelectedEvent(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

// Stats Card Component
const StatsCard: React.FC<{
  title: string;
  value: string | number;
  icon: any;
  color: 'purple' | 'green' | 'red' | 'blue';
}> = ({ title, value, icon: Icon, color }) => {
  const colorClasses = {
    purple: 'from-purple-500 to-purple-600',
    green: 'from-green-500 to-green-600',
    red: 'from-red-500 to-red-600',
    blue: 'from-blue-500 to-blue-600'
  };

  return (
    <motion.div
      whileHover={{ scale: 1.02 }}
      className="bg-slate-800 border border-slate-700 rounded-xl p-4"
    >
      <div className="flex items-center justify-between mb-2">
        <p className="text-slate-400 text-sm">{title}</p>
        <div className={`p-2 rounded-lg bg-gradient-to-br ${colorClasses[color]}`}>
          <Icon className="w-4 h-4 text-white" />
        </div>
      </div>
      <p className="text-2xl font-bold text-white">{value}</p>
    </motion.div>
  );
};

// Event Details Modal Component
const EventDetailsModal: React.FC<{
  event: TransferEvent;
  onClose: () => void;
}> = ({ event, onClose }) => {
  return (
    <>
      {/* Overlay */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed top-0 right-0 bottom-0 left-0 md:left-72 bg-black/60 backdrop-blur-sm z-40"
      />

      {/* Modal */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="fixed top-4 right-4 bottom-4 left-4 md:left-[calc(18rem+1rem)] bg-slate-800 border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-700">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <PhoneForwarded className="w-6 h-6 text-purple-400" />
            Transfer Event Details
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Status Section */}
          <div className="bg-slate-900/50 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Status</h3>
            <div className="flex items-center gap-3">
              <span className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border ${
                event.status === 'failed' ? 'text-red-400 bg-red-500/10 border-red-500/30' :
                event.status === 'executed' ? 'text-green-400 bg-green-500/10 border-green-500/30' :
                event.status === 'completed' ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' :
                'text-blue-400 bg-blue-500/10 border-blue-500/30'
              }`}>
                {event.status === 'failed' ? <XCircle className="w-4 h-4" /> :
                 event.status === 'executed' || event.status === 'completed' ? <CheckCircle className="w-4 h-4" /> :
                 <Clock className="w-4 h-4" />}
                {event.status}
              </span>
              <p className="text-slate-400 text-sm">
                {new Date(event.created_at).toLocaleString()}
              </p>
            </div>
          </div>

          {/* Call Information */}
          <div className="bg-slate-900/50 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Call Information</h3>
            <div className="grid grid-cols-2 gap-4">
              <DetailItem label="Call SID" value={event.call_sid || 'N/A'} />
              <DetailItem label="Ultravox Call ID" value={event.ultravox_call_id || 'N/A'} />
              <DetailItem label="AI Agent ID" value={event.ai_agent_id || 'N/A'} />
              <DetailItem label="Receptionist Config ID" value={event.receptionist_config_id || 'N/A'} />
            </div>
          </div>

          {/* Transfer Details */}
          <div className="bg-slate-900/50 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Transfer Details</h3>
            <div className="space-y-3">
              <DetailItem label="Transfer Reason" value={event.transfer_reason || 'N/A'} />
              <DetailItem label="Transfer Target" value={event.transfer_target || 'N/A'} />
              <DetailItem label="Transfer Notes" value={event.transfer_notes || 'N/A'} />
              <DetailItem label="Transfer Mode" value={event.transfer_mode || 'N/A'} />
              <DetailItem label="Transfer Number" value={event.transfer_number || 'N/A'} />
            </div>
          </div>

          {/* Phone Book Match */}
          {event.phone_book_match && (
            <div className="bg-slate-900/50 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-slate-400 mb-3">Phone Book Match</h3>
              <div className="space-y-3">
                {event.phone_book_match.phoneNumber && (
                  <DetailItem label="Matched Number" value={event.phone_book_match.phoneNumber} />
                )}
                {event.phone_book_match.entryName && (
                  <DetailItem label="Entry Name" value={event.phone_book_match.entryName} />
                )}
                {event.phone_book_match._matchMetadata && (
                  <>
                    <DetailItem 
                      label="Confidence Score" 
                      value={`${Math.round(event.phone_book_match._matchMetadata.confidenceScore * 100)}%`} 
                    />
                    <DetailItem 
                      label="Match Method" 
                      value={event.phone_book_match._matchMetadata.matchMethod} 
                    />
                    {event.phone_book_match._matchMetadata.candidateMatches && (
                      <div>
                        <p className="text-xs text-slate-500 mb-1">Candidate Matches:</p>
                        <pre className="text-xs text-slate-300 bg-slate-950 p-2 rounded overflow-x-auto">
                          {JSON.stringify(event.phone_book_match._matchMetadata.candidateMatches, null, 2)}
                        </pre>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Performance Timings */}
          {event.timings && (
            <div className="bg-slate-900/50 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-slate-400 mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Performance Timings
              </h3>
              <div className="grid grid-cols-2 gap-4">
                {event.timings.phoneBookLookup && (
                  <DetailItem 
                    label="Phone Book Lookup" 
                    value={`${Math.round(event.timings.phoneBookLookup)}ms`} 
                  />
                )}
                {event.timings.receptionistLookup && (
                  <DetailItem 
                    label="Receptionist Lookup" 
                    value={`${Math.round(event.timings.receptionistLookup)}ms`} 
                  />
                )}
                {event.timings.transferExecution && (
                  <DetailItem 
                    label="Transfer Execution" 
                    value={`${Math.round(event.timings.transferExecution)}ms`} 
                  />
                )}
                {event.timings.total && (
                  <DetailItem 
                    label="Total Duration" 
                    value={`${Math.round(event.timings.total)}ms`} 
                    className="font-semibold"
                  />
                )}
              </div>
            </div>
          )}

          {/* Error Information */}
          {event.error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-red-400 mb-3 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Error Details
              </h3>
              <div className="space-y-2">
                <DetailItem label="Error Message" value={event.error.message} className="text-red-300" />
                {event.error.code && (
                  <DetailItem label="Error Code" value={event.error.code} className="text-red-300" />
                )}
                {event.error.stack && (
                  <div>
                    <p className="text-xs text-red-400 mb-1">Stack Trace:</p>
                    <pre className="text-xs text-red-300 bg-red-950/50 p-2 rounded overflow-x-auto max-h-40">
                      {event.error.stack}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Request Information */}
          <div className="bg-slate-900/50 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Request Information</h3>
            <div className="grid grid-cols-2 gap-4">
              <DetailItem label="Request IP" value={event.request_ip || 'N/A'} />
              <DetailItem label="User Agent" value={event.user_agent || 'N/A'} />
            </div>
          </div>

          {/* Metadata */}
          {event.metadata && Object.keys(event.metadata).length > 0 && (
            <div className="bg-slate-900/50 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-slate-400 mb-3">Additional Metadata</h3>
              <pre className="text-xs text-slate-300 bg-slate-950 p-3 rounded overflow-x-auto">
                {JSON.stringify(event.metadata, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
};

// Detail Item Component
const DetailItem: React.FC<{
  label: string;
  value: string;
  className?: string;
}> = ({ label, value, className = '' }) => {
  return (
    <div>
      <p className="text-xs text-slate-500 mb-1">{label}</p>
      <p className={`text-sm text-slate-300 break-all ${className}`}>{value}</p>
    </div>
  );
};

export default TransferEventLogsDashboard;