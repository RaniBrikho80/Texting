import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  PhoneForwarded, Search, Filter, X, AlertCircle, 
  CheckCircle, Clock, Play, Pause, Volume2,
  ChevronDown, ChevronUp, RefreshCw, Download,
  ArrowUpDown, Building2, Calendar, Headphones,
  Bot, User, ArrowRight, BarChart3
} from 'lucide-react';
import { fetchWithAuth } from '../../../lib/fetchWithAuth';
import { format, parseISO } from 'date-fns';

interface TransferMetric {
  id: string;
  call_sid: string;
  from_number: string;
  to_number: string;
  transfer_number: string;
  transfer_type: string;
  transfer_timestamp: string;
  transfer_status: string;
  transfer_notes: string;
  disposition: string;
  organization_id: string;
  organization_name: string;
  campaign_id: string;
  campaign_name: string;
  transfer_recording_url: string | null;
  transfer_recording_duration: number | null;
  ai_recording_url: string | null;
  ai_recording_duration: number | null;
  ai_summary: string | null;
  has_dual_recordings: boolean;
}

interface Organization {
  id: string;
  name: string;
}

interface Summary {
  totalTransfers: number;
  transfersWithRecording: number;
  completedTransfers: number;
  recordingCaptureRate: number;
}

const CallTransferMetrics: React.FC = () => {
  const [metrics, setMetrics] = useState<TransferMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  
  const [selectedOrg, setSelectedOrg] = useState<string>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [hasRecording, setHasRecording] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(20);
  const [totalCount, setTotalCount] = useState(0);
  
  const [sortBy, setSortBy] = useState('transfer_timestamp');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  
  const [selectedTransfer, setSelectedTransfer] = useState<TransferMetric | null>(null);
  const [playingAudio, setPlayingAudio] = useState<'ai' | 'rep' | null>(null);
  
  const aiAudioRef = useRef<HTMLAudioElement | null>(null);
  const repAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    loadOrganizations();
  }, []);

  useEffect(() => {
    loadData();
  }, [selectedOrg, startDate, endDate, hasRecording, currentPage, sortBy, sortOrder]);

  const loadOrganizations = async () => {
    try {
      const response = await fetchWithAuth('/api/v1/admin/call-transfer-metrics/organizations');
      if (response.ok) {
        const data = await response.json();
        setOrganizations(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load organizations:', err);
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const params = new URLSearchParams();
      if (selectedOrg) params.append('organization_id', selectedOrg);
      if (startDate) params.append('start_date', startDate);
      if (endDate) params.append('end_date', endDate);
      if (hasRecording) params.append('has_recording', hasRecording);
      params.append('page', currentPage.toString());
      params.append('page_size', pageSize.toString());
      params.append('sort_by', sortBy);
      params.append('sort_order', sortOrder);
      
      const summaryParams = new URLSearchParams();
      if (selectedOrg) summaryParams.append('organization_id', selectedOrg);
      if (startDate) summaryParams.append('start_date', startDate);
      if (endDate) summaryParams.append('end_date', endDate);
      
      const [metricsResponse, summaryResponse] = await Promise.all([
        fetchWithAuth(`/api/v1/admin/call-transfer-metrics?${params.toString()}`),
        fetchWithAuth(`/api/v1/admin/call-transfer-metrics/summary?${summaryParams.toString()}`)
      ]);
      
      if (!metricsResponse.ok) {
        throw new Error('Failed to load transfer metrics');
      }
      
      const metricsData = await metricsResponse.json();
      setMetrics(metricsData.data || []);
      setTotalCount(metricsData.pagination?.totalCount || 0);
      
      if (summaryResponse.ok) {
        const summaryData = await summaryResponse.json();
        setSummary(summaryData.data);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (seconds: number | null): string => {
    if (!seconds) return '--:--';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatPhoneNumber = (phone: string | null): string => {
    if (!phone) return 'N/A';
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    }
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `(${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
    }
    return phone;
  };

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  const playAudio = (type: 'ai' | 'rep') => {
    const ref = type === 'ai' ? aiAudioRef : repAudioRef;
    const otherRef = type === 'ai' ? repAudioRef : aiAudioRef;
    
    if (otherRef.current) {
      otherRef.current.pause();
    }
    
    if (ref.current) {
      if (playingAudio === type) {
        ref.current.pause();
        setPlayingAudio(null);
      } else {
        ref.current.play();
        setPlayingAudio(type);
      }
    }
  };

  const handleAudioEnded = () => {
    setPlayingAudio(null);
  };

  const totalPages = Math.ceil(totalCount / pageSize);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-3 mb-2">
            <div className="p-3 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl">
              <PhoneForwarded className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white">Call Transfer Metrics</h1>
              <p className="text-slate-400">Monitor and analyze campaign call transfers with dual recordings</p>
            </div>
          </div>
        </motion.div>

        {summary && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6"
          >
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-500/20 rounded-lg">
                  <BarChart3 className="w-5 h-5 text-blue-400" />
                </div>
                <div>
                  <p className="text-sm text-slate-400">Total Transfers</p>
                  <p className="text-2xl font-bold text-white">{summary.totalTransfers.toLocaleString()}</p>
                </div>
              </div>
            </div>
            
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-500/20 rounded-lg">
                  <CheckCircle className="w-5 h-5 text-green-400" />
                </div>
                <div>
                  <p className="text-sm text-slate-400">Completed</p>
                  <p className="text-2xl font-bold text-white">{summary.completedTransfers.toLocaleString()}</p>
                </div>
              </div>
            </div>
            
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-500/20 rounded-lg">
                  <Headphones className="w-5 h-5 text-purple-400" />
                </div>
                <div>
                  <p className="text-sm text-slate-400">With Recording</p>
                  <p className="text-2xl font-bold text-white">{summary.transfersWithRecording.toLocaleString()}</p>
                </div>
              </div>
            </div>
            
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-5">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 rounded-lg">
                  <BarChart3 className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <p className="text-sm text-slate-400">Capture Rate</p>
                  <p className="text-2xl font-bold text-white">{summary.recordingCaptureRate}%</p>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-4 mb-6"
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px]">
              <select
                value={selectedOrg}
                onChange={(e) => { setSelectedOrg(e.target.value); setCurrentPage(1); }}
                className="w-full bg-slate-700/50 border border-slate-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="">All Organizations</option>
                {organizations.map(org => (
                  <option key={org.id} value={org.id}>{org.name}</option>
                ))}
              </select>
            </div>
            
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => { setStartDate(e.target.value); setCurrentPage(1); }}
                className="bg-slate-700/50 border border-slate-600 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setCurrentPage(1); }}
                className="bg-slate-700/50 border border-slate-600 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            
            <select
              value={hasRecording}
              onChange={(e) => { setHasRecording(e.target.value); setCurrentPage(1); }}
              className="bg-slate-700/50 border border-slate-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="">All Transfers</option>
              <option value="true">With Recording</option>
              <option value="false">Without Recording</option>
            </select>
            
            <button
              onClick={() => loadData()}
              className="flex items-center gap-2 px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </motion.div>

        {error && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-400" />
            <span className="text-red-400">{error}</span>
          </div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl overflow-hidden"
        >
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : metrics.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <PhoneForwarded className="w-16 h-16 mb-4 opacity-50" />
              <p className="text-lg">No transfer metrics found</p>
              <p className="text-sm">Try adjusting your filters</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-700/30 border-b border-slate-700">
                      <th 
                        className="px-4 py-3 text-left text-sm font-medium text-slate-300 cursor-pointer hover:text-white"
                        onClick={() => handleSort('transfer_timestamp')}
                      >
                        <div className="flex items-center gap-2">
                          Date/Time
                          <ArrowUpDown className="w-4 h-4" />
                        </div>
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">Organization</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">Campaign</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">Lead Phone</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">Transferred To</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">Status</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">Recordings</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-slate-300">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.map((metric, index) => (
                      <motion.tr
                        key={metric.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.03 }}
                        className="border-b border-slate-700/50 hover:bg-slate-700/20 transition-colors"
                      >
                        <td className="px-4 py-3 text-sm text-slate-300">
                          {metric.transfer_timestamp 
                            ? format(parseISO(metric.transfer_timestamp), 'MMM d, yyyy h:mm a')
                            : 'N/A'}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-300">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-slate-400" />
                            {metric.organization_name}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-300 max-w-[150px] truncate">
                          {metric.campaign_name}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-300">
                          {formatPhoneNumber(metric.to_number)}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-300">
                          {formatPhoneNumber(metric.transfer_number)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                            metric.transfer_status === 'completed' 
                              ? 'bg-green-500/20 text-green-400'
                              : metric.transfer_status === 'failed'
                              ? 'bg-red-500/20 text-red-400'
                              : 'bg-amber-500/20 text-amber-400'
                          }`}>
                            {metric.transfer_status === 'completed' && <CheckCircle className="w-3 h-3" />}
                            {metric.transfer_status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {metric.ai_recording_url && (
                              <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-500/20 text-blue-400 rounded-full text-xs">
                                <Bot className="w-3 h-3" />
                                AI
                              </span>
                            )}
                            {metric.transfer_recording_url && (
                              <span className="inline-flex items-center gap-1 px-2 py-1 bg-purple-500/20 text-purple-400 rounded-full text-xs">
                                <User className="w-3 h-3" />
                                Rep
                              </span>
                            )}
                            {!metric.ai_recording_url && !metric.transfer_recording_url && (
                              <span className="text-slate-500 text-xs">None</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => setSelectedTransfer(metric)}
                            className="px-3 py-1.5 bg-purple-600/20 hover:bg-purple-600/40 text-purple-400 rounded-lg text-sm transition-colors"
                          >
                            View Details
                          </button>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-700">
                <p className="text-sm text-slate-400">
                  Showing {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, totalCount)} of {totalCount}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm transition-colors"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-slate-400">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                    className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm transition-colors"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </motion.div>
      </div>

      <AnimatePresence>
        {selectedTransfer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedTransfer(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-slate-800 border border-slate-700 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6 border-b border-slate-700 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-white">Transfer Details</h2>
                  <p className="text-sm text-slate-400">{selectedTransfer.campaign_name}</p>
                </div>
                <button
                  onClick={() => setSelectedTransfer(null)}
                  className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>

              <div className="p-6 space-y-6">
                <div className="bg-slate-700/30 rounded-xl p-4">
                  <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-purple-400" />
                    Call Timeline
                  </h3>
                  <div className="flex items-center gap-4">
                    <div className="flex-1 bg-blue-500/20 rounded-lg p-4 text-center border border-blue-500/30">
                      <Bot className="w-8 h-8 text-blue-400 mx-auto mb-2" />
                      <p className="text-sm text-slate-300">AI Conversation</p>
                      <p className="text-lg font-bold text-white">{formatDuration(selectedTransfer.ai_recording_duration)}</p>
                    </div>
                    <ArrowRight className="w-6 h-6 text-slate-500" />
                    <div className="flex-1 bg-purple-500/20 rounded-lg p-4 text-center border border-purple-500/30">
                      <User className="w-8 h-8 text-purple-400 mx-auto mb-2" />
                      <p className="text-sm text-slate-300">Rep Conversation</p>
                      <p className="text-lg font-bold text-white">{formatDuration(selectedTransfer.transfer_recording_duration)}</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-700/30 rounded-xl p-4">
                    <p className="text-sm text-slate-400 mb-1">Lead Phone</p>
                    <p className="text-white font-medium">{formatPhoneNumber(selectedTransfer.to_number)}</p>
                  </div>
                  <div className="bg-slate-700/30 rounded-xl p-4">
                    <p className="text-sm text-slate-400 mb-1">Transferred To</p>
                    <p className="text-white font-medium">{formatPhoneNumber(selectedTransfer.transfer_number)}</p>
                  </div>
                  <div className="bg-slate-700/30 rounded-xl p-4">
                    <p className="text-sm text-slate-400 mb-1">Transfer Type</p>
                    <p className="text-white font-medium capitalize">{selectedTransfer.transfer_type || 'Phone'}</p>
                  </div>
                  <div className="bg-slate-700/30 rounded-xl p-4">
                    <p className="text-sm text-slate-400 mb-1">Status</p>
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                      selectedTransfer.transfer_status === 'completed' 
                        ? 'bg-green-500/20 text-green-400'
                        : 'bg-amber-500/20 text-amber-400'
                    }`}>
                      {selectedTransfer.transfer_status}
                    </span>
                  </div>
                </div>

                {selectedTransfer.ai_summary && (
                  <div className="bg-slate-700/30 rounded-xl p-4">
                    <h3 className="text-sm font-medium text-slate-400 mb-2">AI Summary</h3>
                    <p className="text-white">{selectedTransfer.ai_summary}</p>
                  </div>
                )}

                {(selectedTransfer.ai_recording_url || selectedTransfer.transfer_recording_url) && (
                  <div className="space-y-4">
                    <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                      <Headphones className="w-5 h-5 text-purple-400" />
                      Recordings
                    </h3>
                    
                    {selectedTransfer.ai_recording_url && (
                      <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <Bot className="w-5 h-5 text-blue-400" />
                            <span className="text-white font-medium">AI Conversation</span>
                            <span className="text-sm text-slate-400">({formatDuration(selectedTransfer.ai_recording_duration)})</span>
                          </div>
                          <a
                            href={selectedTransfer.ai_recording_url}
                            download
                            className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm transition-colors"
                          >
                            <Download className="w-4 h-4" />
                            Download
                          </a>
                        </div>
                        <audio
                          ref={aiAudioRef}
                          src={selectedTransfer.ai_recording_url}
                          controls
                          className="w-full"
                          onEnded={handleAudioEnded}
                        />
                      </div>
                    )}
                    
                    {selectedTransfer.transfer_recording_url && (
                      <div className="bg-purple-500/10 border border-purple-500/30 rounded-xl p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <User className="w-5 h-5 text-purple-400" />
                            <span className="text-white font-medium">Rep Conversation</span>
                            <span className="text-sm text-slate-400">({formatDuration(selectedTransfer.transfer_recording_duration)})</span>
                          </div>
                          <a
                            href={selectedTransfer.transfer_recording_url}
                            download
                            className="flex items-center gap-1 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm transition-colors"
                          >
                            <Download className="w-4 h-4" />
                            Download
                          </a>
                        </div>
                        <audio
                          ref={repAudioRef}
                          src={selectedTransfer.transfer_recording_url}
                          controls
                          className="w-full"
                          onEnded={handleAudioEnded}
                        />
                      </div>
                    )}
                  </div>
                )}

                {selectedTransfer.transfer_notes && (
                  <div className="bg-slate-700/30 rounded-xl p-4">
                    <h3 className="text-sm font-medium text-slate-400 mb-2">Transfer Notes</h3>
                    <p className="text-white">{selectedTransfer.transfer_notes}</p>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CallTransferMetrics;
