import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Phone, Search, Filter, RefreshCcw, Download, Calendar, Clock, 
  User, Activity, MoreVertical, Play, Eye, FileText, ExternalLink,
  ChevronDown, AlertCircle, PhoneCall, PhoneOff, 
  CheckCircle2, XCircle, Target, ArrowUpDown,
  TrendingUp, TrendingDown, Sparkles, Database, X
} from 'lucide-react';
import { useCallHistory } from '../hooks/useCallHistory';
import { formatDuration, formatPhoneNumber } from '../utils/format';
import { getEnhancedCallerDisplay } from '../utils/areaCodeLookup';
import CallHistorySkeleton from './CallHistorySkeleton';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';
import { CallRecord } from '../services/callHistoryApi';
import { Portal } from './Portal';
import { AudioPlayer } from './AudioPlayer';

const callTypeIcons = {
  'inbound': PhoneCall,
  'outbound': Phone,
  'transfer': ExternalLink,
  'default': Phone
};

const statusColors = {
  'completed': 'text-emerald-400 bg-emerald-500/20 border-emerald-400/50',
  'failed': 'text-red-400 bg-red-500/20 border-red-400/50',
  'busy': 'text-amber-400 bg-amber-500/20 border-amber-400/50',
  'no-answer': 'text-slate-400 bg-slate-500/20 border-slate-400/50',
  'in-progress': 'text-blue-400 bg-blue-500/20 border-blue-400/50',
  'default': 'text-slate-400 bg-slate-500/20 border-slate-400/50'
};

const dispositionColors = {
  'answered': 'text-emerald-400 bg-emerald-500/10',
  'voicemail': 'text-amber-400 bg-amber-500/10',
  'busy': 'text-red-400 bg-red-500/10',
  'failed': 'text-red-400 bg-red-500/10',
  'default': 'text-slate-400 bg-slate-500/10'
};

export function CallHistory() {
  const { } = useAuth();
  const { organization } = useOrganization();
  const {
    callHistory,
    stats,
    loading,
    error,
    filters,
    updateFilters,
    searchCalls,
    refreshData
  } = useCallHistory();

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCall, setExpandedCall] = useState<CallRecord | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTimeoutId, setSearchTimeoutId] = useState<NodeJS.Timeout | null>(null);
  
  // Audio playback state
  const [playingAudio, setPlayingAudio] = useState<number | null>(null);
  const [audioProgress, setAudioProgress] = useState<number>(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const audioListenersSetup = React.useRef<boolean>(false);
  
  // Local filter state
  const [localFilters, setLocalFilters] = useState({
    status: '',
    dateRange: '30days',
    disposition: ''
  });

  // Handle search with proper debouncing to prevent excessive API calls
  useEffect(() => {
    // Clear existing timeout
    if (searchTimeoutId) {
      clearTimeout(searchTimeoutId);
    }
    
    // Set new timeout for search
    const timeoutId = setTimeout(() => {
      if (searchQuery.trim()) {
        searchCalls(searchQuery);
      } else {
        // Only update filters if search query was actually cleared
        refreshData();
      }
    }, 500); // 500ms debounce
    
    setSearchTimeoutId(timeoutId);
    
    // Cleanup timeout on unmount or dependency change
    return () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [searchQuery]); // Only depend on searchQuery to prevent infinite loops

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshData();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const handleSort = (field: 'created_at' | 'duration' | 'status' | 'answered_by' | 'to_number') => {
    const newOrder = filters.sortBy === field && filters.sortOrder === 'desc' ? 'asc' : 'desc';
    updateFilters({ sortBy: field, sortOrder: newOrder });
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return CheckCircle2;
      case 'failed': return XCircle;
      case 'busy': return PhoneOff;
      case 'no-answer': return PhoneOff;
      case 'in-progress': return Activity;
      default: return Phone;
    }
  };

  const getCallTypeIcon = (callType?: string) => {
    return callTypeIcons[callType as keyof typeof callTypeIcons] || callTypeIcons.default;
  };

  const formatDateTime = (dateString: string) => {
    // Handle null, undefined, or empty dateString
    if (!dateString) {
      return {
        date: 'N/A',
        time: 'N/A'
      };
    }

    const date = new Date(dateString);
    
    // Handle invalid dates
    if (isNaN(date.getTime())) {
      return {
        date: 'Invalid Date',
        time: 'Invalid Date'
      };
    }

    return {
      date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      time: date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    };
  };

  // Handle audio playback
  const handleAudioPlay = async (callId: number, ultravoxCallId: string | undefined) => {
    if (playingAudio === callId) {
      audioRef.current?.pause();
      setPlayingAudio(null);
      return;
    }
    
    try {
      // Fetch fresh recording URL from backend
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      if (!organization?.id) {
        throw new Error('No organization ID found');
      }

      // Use ultravox call ID if available, fallback to call ID
      const recordingId = ultravoxCallId || callId.toString();
      
      const response = await fetch(`https://clearaivoice.com/api/v1/telephony/recordings/${recordingId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch recording URL');
      }
      
      const result = await response.json();
      const recordingUrl = result.data?.recording_url || result.data?.url;
      
      if (!recordingUrl) {
        throw new Error('No recording URL returned');
      }

      // Initialize audio if needed
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }

      // Set up event listeners if not already set
      if (!audioListenersSetup.current) {
        audioRef.current.addEventListener('ended', () => {
          setPlayingAudio(null);
          setAudioProgress(0);
        });
        audioRef.current.addEventListener('timeupdate', () => {
          if (audioRef.current && audioRef.current.duration > 0 && !isNaN(audioRef.current.duration)) {
            setAudioProgress((audioRef.current.currentTime / audioRef.current.duration) * 100);
          }
        });
        audioListenersSetup.current = true;
      }

      // Pause previous audio if playing
      if (audioRef.current.src) {
        audioRef.current.pause();
      }

      // Update source and play
      audioRef.current.src = recordingUrl;
      audioRef.current.currentTime = 0;
      audioRef.current.play();
      setPlayingAudio(callId);
    } catch (error) {
      console.error('Error playing recording:', error);
      setAudioError('Failed to play recording. Please try again.');
      // Clear error after 5 seconds
      setTimeout(() => setAudioError(null), 5000);
    }
  };

  if (loading) {
    return <CallHistorySkeleton rowCount={8} />;
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center max-w-md"
        >
          <div className="w-20 h-20 bg-red-500/20 rounded-3xl flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="w-10 h-10 text-red-400" />
          </div>
          <h3 className="text-2xl font-bold text-white mb-4">Failed to Load Call History</h3>
          <p className="text-slate-400 text-lg mb-8">{error}</p>
          <motion.button
            onClick={handleRefresh}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="px-6 py-3 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-xl 
                     hover:from-red-600 hover:to-red-700 transition-all duration-200 
                     shadow-lg hover:shadow-xl font-medium"
          >
            Try Again
          </motion.button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Premium Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-4 sm:p-6 lg:p-8
                 shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                 hover:shadow-[0_16px_48px_rgba(59,130,246,0.3)]
                 transition-all duration-300 relative overflow-hidden"
      >
        {/* Background particles */}
        <div className="absolute inset-0 overflow-hidden">
          {Array.from({ length: 8 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-1 h-1 bg-blue-400/20 rounded-full"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`
              }}
              animate={{
                opacity: [0.2, 0.8, 0.2],
                scale: [1, 1.5, 1]
              }}
              transition={{
                duration: 3 + Math.random() * 2,
                repeat: Infinity,
                delay: Math.random() * 3,
                ease: "easeInOut"
              }}
            />
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 sm:mb-8 relative z-10">
          <div className="flex items-center gap-3 sm:gap-6">
            <motion.div 
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
              className="relative"
            >
              <div className="w-14 h-14 sm:w-16 sm:h-16 lg:w-20 lg:h-20 bg-gradient-to-br from-indigo-500 to-purple-600 
                           rounded-3xl flex items-center justify-center 
                           shadow-[0_12px_32px_rgba(79,70,229,0.25)]
                           hover:shadow-[0_16px_40px_rgba(79,70,229,0.35)]
                           transition-all duration-300">
                <Phone className="w-7 h-7 sm:w-8 sm:h-8 lg:w-10 lg:h-10 text-white" />
              </div>
              <motion.div
                animate={{
                  scale: [1, 1.2, 1],
                  rotate: [0, 10, -10, 0]
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  repeatDelay: 3
                }}
                className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-r from-cyan-400 to-blue-500 
                         rounded-full flex items-center justify-center shadow-lg"
              >
                <Sparkles className="w-4 h-4 text-white" />
              </motion.div>
            </motion.div>
            <div>
              <motion.h1 
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3, duration: 0.4 }}
                className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-1 sm:mb-2 leading-tight"
                style={{
                  background: `linear-gradient(135deg, 
                    #ffffff 0%, 
                    #e0e7ff 25%, 
                    #c7d2fe 50%, 
                    #a5b4fc 75%, 
                    #8b5cf6 100%
                  )`,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text'
                }}
              >
                Call History
              </motion.h1>
              <motion.p 
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4, duration: 0.4 }}
                className="text-sm sm:text-base lg:text-lg text-blue-100/80 font-light leading-relaxed"
              >
                {organization?.name || 'Organization'} • Complete call analytics and records
              </motion.p>
            </div>
          </div>
          
          <motion.button
            onClick={handleRefresh}
            disabled={isRefreshing}
            whileHover={{ scale: 1.05, y: -2 }}
            whileTap={{ scale: 0.95 }}
            className="flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 bg-slate-700/50 w-full sm:w-auto justify-center 
                     hover:bg-slate-600/50 text-slate-300 hover:text-white 
                     border border-slate-600/50 hover:border-slate-500/50 
                     rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                     disabled:opacity-50 font-medium"
          >
            <motion.div
              animate={{ rotate: isRefreshing ? 360 : 0 }}
              transition={{ duration: 1, repeat: isRefreshing ? Infinity : 0, ease: "linear" }}
            >
              <RefreshCcw className="w-5 h-5" />
            </motion.div>
            Refresh
          </motion.button>
        </div>

        {/* Enhanced Stats Grid */}
        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6 relative z-10">
            {[
              {
                icon: Phone,
                label: 'Total Calls',
                value: (stats.total_calls || 0).toLocaleString(),
                color: 'from-blue-500 to-indigo-600',
                change: '+12.5%'
              },
              {
                icon: Clock,
                label: 'Total Duration',
                value: stats.formatted_total_duration || '0:00',
                color: 'from-emerald-500 to-teal-600',
                change: '+8.3%'
              },
              {
                icon: Target,
                label: 'Success Rate',
                value: `${(stats.success_rate_percentage || 0).toFixed(1)}%`,
                color: 'from-purple-500 to-violet-600',
                change: '+2.1%'
              },
              {
                icon: Activity,
                label: 'Avg Duration',
                value: stats.formatted_average_duration || '0:00',
                color: 'from-amber-500 to-orange-600',
                change: '-0.5%'
              }
            ].map((stat, index) => {
              const Icon = stat.icon;
              const isPositive = stat.change.startsWith('+');
              const TrendIcon = isPositive ? TrendingUp : TrendingDown;
              
              return (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 + 0.3, duration: 0.5 }}
                  whileHover={{ scale: 1.02, y: -2 }}
                  className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-4 sm:p-5 lg:p-6 border border-slate-600/50
                           hover:border-slate-500/50 transition-all duration-300 group relative overflow-hidden"
                >
                  {/* Card shine effect */}
                  <motion.div
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent rounded-2xl opacity-0 group-hover:opacity-100"
                    animate={{
                      x: ['-100%', '100%']
                    }}
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      repeatDelay: 4,
                      ease: "easeInOut"
                    }}
                  />
                  
                  <div className="relative z-10">
                    <div className="flex items-center gap-4 mb-4">
                      <div className={`w-12 h-12 rounded-xl bg-gradient-to-r ${stat.color} 
                                    flex items-center justify-center shadow-lg
                                    group-hover:scale-110 transition-transform duration-300`}>
                        <Icon className="w-6 h-6 text-white" />
                      </div>
                      <div className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium
                                    ${isPositive ? 'text-emerald-400 bg-emerald-500/20' : 'text-red-400 bg-red-500/20'}`}>
                        <TrendIcon className="w-3 h-3" />
                        {stat.change}
                      </div>
                    </div>
                    <div className="text-lg sm:text-xl lg:text-2xl font-bold text-white mb-1 sm:mb-2">{stat.value}</div>
                    <div className="text-xs sm:text-sm text-slate-400 font-medium">{stat.label}</div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* Search and Filters */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                 hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition-all duration-300"
      >
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          {/* Search */}
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by caller, number, or disposition..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                       text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none
                       transition-all duration-300 shadow-sm hover:bg-slate-700/70"
            />
          </div>
          
          {/* Filter Controls */}
          <div className="flex items-center gap-3">
            <motion.button
              onClick={() => setShowFilters(!showFilters)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={`flex items-center gap-2 px-4 py-3 rounded-xl transition-all duration-200 font-medium
                       ${showFilters 
                         ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg' 
                         : 'bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 hover:text-white border border-slate-600/50'
                       }`}
            >
              <Filter className="w-4 h-4" />
              Filters
              <motion.div
                animate={{ rotate: showFilters ? 180 : 0 }}
                transition={{ duration: 0.2 }}
              >
                <ChevronDown className="w-4 h-4" />
              </motion.div>
            </motion.button>
            
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="flex items-center gap-2 px-4 py-3 bg-slate-700/50 hover:bg-slate-600/50 
                       text-slate-300 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                       rounded-xl transition-all duration-200 font-medium"
            >
              <Download className="w-4 h-4" />
              Export
            </motion.button>
          </div>
        </div>

        {/* Expandable Filters */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="pt-6 mt-6 border-t border-slate-600/50">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-300 mb-2">Status</label>
                    <select 
                      value={localFilters.status}
                      onChange={(e) => setLocalFilters({ ...localFilters, status: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg
                               text-white focus:border-purple-400 focus:outline-none transition-all duration-200"
                    >
                      <option value="">All Status</option>
                      <option value="completed">Completed</option>
                      <option value="failed">Failed</option>
                      <option value="busy">Busy</option>
                      <option value="no-answer">No Answer</option>
                      <option value="in-progress">In Progress</option>
                      <option value="transferred_to_voicemail">Voicemail</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-semibold text-slate-300 mb-2">Date Range</label>
                    <select 
                      value={localFilters.dateRange}
                      onChange={(e) => setLocalFilters({ ...localFilters, dateRange: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg
                               text-white focus:border-purple-400 focus:outline-none transition-all duration-200"
                    >
                      <option value="today">Today</option>
                      <option value="7days">Last 7 Days</option>
                      <option value="30days">Last 30 Days</option>
                      <option value="3months">Last 3 Months</option>
                      <option value="1year">Last Year</option>
                    </select>
                  </div>
                  
                </div>
                
                {/* Button Row */}
                <div className="flex flex-col sm:flex-row gap-3 mt-4">
                  <motion.button
                    onClick={() => {
                      setLocalFilters({
                        status: '',
                        dateRange: '30days',
                        disposition: ''
                      });
                      updateFilters({ 
                        status: undefined, 
                        dateRange: '30days'
                      });
                    }}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className="flex-1 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-300 hover:text-red-200
                               border border-red-400/50 hover:border-red-400/70 rounded-lg transition-all duration-200 font-medium"
                    >
                      Clear Filters
                    </motion.button>
                  
                  <motion.button
                    onClick={() => {
                      const filterParams: any = {
                        dateRange: localFilters.dateRange
                      };
                      
                      if (localFilters.status) {
                        filterParams.status = localFilters.status;
                      }
                      if (localFilters.disposition) {
                        filterParams.disposition = localFilters.disposition;
                      }
                      
                      updateFilters(filterParams);
                    }}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex-1 px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white 
                             rounded-lg font-medium shadow-lg hover:shadow-xl transition-all duration-200
                             hover:from-indigo-700 hover:to-purple-700"
                  >
                    Apply Filters
                  </motion.button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* No Calls State */}
      {callHistory?.calls?.length === 0 && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl
                   shadow-[0_8px_24px_rgba(0,0,0,0.3)] p-8"
        >
          <div className="text-center py-8">
            <div className="w-20 h-20 bg-slate-700/50 rounded-3xl flex items-center justify-center mx-auto mb-6">
              <Phone className="w-10 h-10 text-slate-400" />
            </div>
            <h3 className="text-2xl font-bold text-white mb-3">No Call History</h3>
            <p className="text-slate-400 text-lg">Recent call activity will appear here</p>
          </div>
        </motion.div>
      )}

      {/* Mobile Card View */}
      {callHistory?.calls?.length > 0 && (
        <div className="block sm:hidden space-y-3">
          <AnimatePresence>
            {callHistory?.calls?.map((call, index) => {
              const CallTypeIcon = getCallTypeIcon(undefined);
              const statusColor = statusColors[call.status as keyof typeof statusColors] || statusColors.default;
              const dateTime = formatDateTime(call.created_at);
              const callerInfo = getEnhancedCallerDisplay(
                call.answered_by || null,
                call.to_number,
                call.to_number,
                call.call_type
              );
              
              return (
                <motion.div
                  key={call.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ delay: index * 0.05, duration: 0.4 }}
                  className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-xl p-4 shadow-sm"
                  onClick={() => setExpandedCall(expandedCall?.id === call.id ? null : call)}
                >
                  {/* Header Row */}
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                                   flex items-center justify-center border border-blue-400/30">
                        <CallTypeIcon className="w-5 h-5 text-blue-400" />
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold text-white text-sm">
                          {callerInfo.displayName}
                        </div>
                        <div className="text-xs text-slate-400 font-mono">
                          {formatPhoneNumber(call.to_number)}
                        </div>
                        {callerInfo.subtitle && (
                          <div className="text-xs text-emerald-300 flex items-center gap-1 mt-1">
                            <div className="w-1 h-1 bg-emerald-400 rounded-full"></div>
                            {callerInfo.subtitle}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center gap-1 text-white font-mono text-sm">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {formatDuration(call.duration)}
                      </div>
                    </div>
                  </div>
                  
                  {/* Info Row */}
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full font-semibold border ${statusColor}`}>
                        {call.status}
                      </span>
                      {call.campaign_info && (
                        <span className="text-slate-400">
                          Campaign
                        </span>
                      )}
                    </div>
                    <div className="text-slate-400">
                      {dateTime.date} • {dateTime.time}
                    </div>
                  </div>
                  
                  {/* Expanded Details */}
                  {expandedCall?.id === call.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="mt-3 pt-3 border-t border-slate-700/50"
                    >
                      <div className="flex gap-2">
                        {call.data_availability?.has_recording && (
                          <button className="flex-1 px-3 py-2 bg-blue-500/20 text-blue-300 rounded-lg text-xs font-medium
                                           hover:bg-blue-500/30 transition-colors">
                            <Play className="w-3 h-3 inline mr-1" />
                            Recording
                          </button>
                        )}
                        {call.data_availability?.has_transcript && (
                          <button className="flex-1 px-3 py-2 bg-purple-500/20 text-purple-300 rounded-lg text-xs font-medium
                                           hover:bg-purple-500/30 transition-colors">
                            <FileText className="w-3 h-3 inline mr-1" />
                            Transcript
                          </button>
                        )}
                        <button className="px-3 py-2 bg-slate-700/50 text-slate-300 rounded-lg text-xs font-medium
                                         hover:bg-slate-600/50 transition-colors">
                          <Eye className="w-3 h-3" />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Desktop Table View */}
      {callHistory?.calls?.length > 0 && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="hidden sm:block bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl overflow-hidden
                   shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                   hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition-all duration-300"
        >
          <div className="overflow-x-auto">
            <table className="w-full">
              {/* Enhanced Table Header */}
              <thead className="bg-slate-700/30 border-b border-slate-600/50">
                <tr>
                  {[
                    { key: 'caller', label: 'Caller Information', icon: User, sortable: true },
                    { key: 'duration', label: 'Duration', icon: Clock, sortable: true },
                    { key: 'created_at', label: 'Date & Time', icon: Calendar, sortable: true },
                    { key: 'status', label: 'Status', icon: Activity, sortable: true },
                    { key: 'campaign', label: 'Campaign/Source', icon: Target, sortable: false },
                    { key: 'actions', label: 'Actions', icon: MoreVertical, sortable: false }
                  ].map((header) => {
                    const Icon = header.icon;
                    const isCurrentSort = filters.sortBy === header.key;
                    
                    return (
                      <th 
                        key={header.key}
                        className={`px-8 py-6 text-left text-sm font-bold text-slate-300 uppercase tracking-wider
                                 ${header.sortable ? 'cursor-pointer hover:bg-slate-700/30' : ''} transition-colors`}
                        onClick={() => header.sortable && handleSort(header.key)}
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="w-4 h-4" />
                          <span>{header.label}</span>
                          {header.sortable && (
                            <ArrowUpDown className={`w-4 h-4 transition-colors ${
                              isCurrentSort ? 'text-cyan-400' : 'text-slate-500'
                            }`} />
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              
              {/* Enhanced Table Body */}
              <tbody className="divide-y divide-slate-600/30">
                <AnimatePresence>
                  {callHistory?.calls?.map((call, index) => {
                    const CallTypeIcon = getCallTypeIcon(call.call_type);
                    const StatusIcon = getStatusIcon(call.status);
                    const statusColor = statusColors[call.status as keyof typeof statusColors] || statusColors.default;
                    const dispositionColor = dispositionColors[call.disposition as keyof typeof dispositionColors] || dispositionColors.default;
                    const dateTime = formatDateTime(call.created_at);
                    
                    return (
                      <motion.tr
                        key={call.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        transition={{ delay: index * 0.05, duration: 0.4 }}
                        whileHover={{ scale: 1.01, backgroundColor: 'rgba(71, 85, 105, 0.3)' }}
                        className="bg-slate-800/30 backdrop-blur-xl border-b border-slate-700/30 
                                 hover:bg-slate-700/30 transition-all duration-300 cursor-pointer
                                 group relative overflow-hidden"
                        onClick={() => {
                          console.log('Call row clicked:', call.id, call);
                          const newExpandedCall = expandedCall?.id === call.id ? null : call;
                          console.log('Setting expandedCall to:', newExpandedCall);
                          setExpandedCall(newExpandedCall);
                        }}
                        style={{
                          background: 'linear-gradient(90deg, rgba(59, 130, 246, 0.05) 0%, rgba(147, 51, 234, 0.05) 50%, transparent 100%)'
                        }}
                      >
                        
                        {/* Caller Information */}
                        <td className="px-8 py-6 relative z-10">
                          <div className="flex items-center gap-4">
                            <motion.div 
                              className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                                       flex items-center justify-center border border-blue-400/30
                                       group-hover:scale-110 transition-transform duration-300"
                              whileHover={{ rotate: 5 }}
                            >
                              <CallTypeIcon className="w-6 h-6 text-blue-400" />
                            </motion.div>
                            <div>
                              {(() => {
                                const callerInfo = getEnhancedCallerDisplay(
                                  call.lead_name,
                                  call.from_number,
                                  call.to_number,
                                  call.call_type
                                );
                                
                                return (
                                  <>
                                    <div className="font-semibold text-white">
                                      {callerInfo.displayName}
                                    </div>
                                    <div className="text-sm text-slate-400 font-mono">
                                      {formatPhoneNumber(call.from_number || call.to_number)}
                                    </div>
                                    {callerInfo.subtitle && (
                                      <div className="text-xs text-emerald-300 flex items-center gap-1">
                                        <div className="w-1 h-1 bg-emerald-400 rounded-full"></div>
                                        {callerInfo.subtitle}
                                      </div>
                                    )}
                                    {call.agent_name && (
                                      <div className="text-xs text-purple-300">
                                        Agent: {call.agent_name}
                                      </div>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        </td>
                        
                        {/* Duration */}
                        <td className="px-8 py-6 relative z-10">
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-slate-400" />
                            <span className="font-mono text-white font-semibold">
                              {formatDuration(call.duration)}
                            </span>
                          </div>
                        </td>
                        
                        {/* Date & Time */}
                        <td className="px-8 py-6 relative z-10">
                          <div className="space-y-1">
                            <div className="font-semibold text-white">{dateTime.date}</div>
                            <div className="text-sm text-slate-400">{dateTime.time}</div>
                          </div>
                        </td>
                        
                        {/* Status */}
                        <td className="px-8 py-6 relative z-10">
                          <motion.div
                            whileHover={{ scale: 1.05 }}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold border ${statusColor}`}
                          >
                            <StatusIcon className="w-4 h-4" />
                            <span className="capitalize">{call.status.replace('-', ' ')}</span>
                          </motion.div>
                          {call.disposition && (
                            <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium mt-2 ${dispositionColor}`}>
                              {call.disposition}
                            </div>
                          )}
                        </td>
                        
                        {/* Campaign/Source */}
                        <td className="px-8 py-6 relative z-10">
                          <div className="space-y-1">
                            {call.campaign_name && (
                              <div className="font-medium text-white">{call.campaign_name}</div>
                            )}
                            <div className="text-sm text-slate-400">
                              {call.call_type?.charAt(0).toUpperCase() + call.call_type?.slice(1) || 'Standard'}
                            </div>
                          </div>
                        </td>
                        
                        {/* Actions */}
                        <td className="px-8 py-6 relative z-10">
                          <div className="flex items-center gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                            {call.recording_url && (
                              <motion.button
                                whileHover={{ scale: 1.1 }}
                                whileTap={{ scale: 0.9 }}
                                className="p-2 text-blue-400 hover:text-blue-300 rounded-lg hover:bg-blue-500/20
                                         transition-all duration-200"
                                title="Play Recording"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAudioPlay(call.id, call.ultravox_call_id);
                                }}
                              >
                                {playingAudio === call.id ? (
                                  <motion.div
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                                  >
                                    <Activity className="w-4 h-4" />
                                  </motion.div>
                                ) : (
                                  <Play className="w-4 h-4" />
                                )}
                              </motion.button>
                            )}
                            {call.transcript_available && (
                              <motion.button
                                whileHover={{ scale: 1.1 }}
                                whileTap={{ scale: 0.9 }}
                                className="p-2 text-emerald-400 hover:text-emerald-300 rounded-lg hover:bg-emerald-500/20
                                         transition-all duration-200"
                                title="View Transcript"
                              >
                                <FileText className="w-4 h-4" />
                              </motion.button>
                            )}
                            <motion.button
                              whileHover={{ scale: 1.1 }}
                              whileTap={{ scale: 0.9 }}
                              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50
                                       transition-all duration-200"
                              title="View Details"
                            >
                              <Eye className="w-4 h-4" />
                            </motion.button>
                            <motion.button
                              whileHover={{ scale: 1.1 }}
                              whileTap={{ scale: 0.9 }}
                              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50
                                       transition-all duration-200"
                              title="More Options"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </motion.button>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>

          {/* Load More Button */}
          {callHistory?.pagination?.has_more && callHistory.calls.length > 0 && (
            <div className="p-6 border-t border-slate-700/50 text-center">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-6 py-3 bg-slate-700/50 text-slate-300 hover:text-white
                         border border-slate-600/50 hover:border-slate-500/50 
                         rounded-xl transition-all duration-200 font-medium"
              >
                Load More Calls ({((callHistory.pagination?.total ?? 0) - callHistory.calls.length)} remaining)
              </motion.button>
            </div>
          )}
        </motion.div>
      )}

      {/* Premium Call Details Modal */}
      <AnimatePresence>
        {expandedCall && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="fixed inset-0 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 z-[999999]"
            onClick={() => setExpandedCall(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ 
                duration: 0.4, 
                ease: [0.22, 1, 0.36, 1],
                type: "spring",
                bounce: 0.1
              }}
              className="bg-gradient-to-br from-slate-900/98 via-slate-800/95 to-slate-900/98 backdrop-blur-xl 
                       rounded-3xl border border-blue-500/20 shadow-2xl shadow-blue-500/10 
                       w-full max-w-6xl max-h-[95vh] overflow-hidden relative overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Premium gradient border effect */}
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 via-purple-500/5 to-cyan-500/5 rounded-3xl" />
              
              {/* Animated shine effect */}
              <motion.div
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.03] to-transparent rounded-3xl"
                animate={{
                  x: ['-100%', '100%']
                }}
                transition={{
                  duration: 3,
                  repeat: Infinity,
                  repeatType: "loop",
                  ease: "easeInOut"
                }}
              />
              {/* Premium Header */}
              <motion.div 
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="relative p-8 border-b border-slate-700/30"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <motion.div
                      initial={{ scale: 0, rotate: -90 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ delay: 0.2, duration: 0.5, type: "spring", bounce: 0.3 }}
                      className="w-12 h-12 bg-gradient-to-br from-blue-500/20 to-purple-500/20 rounded-2xl 
                               flex items-center justify-center border border-blue-500/30"
                    >
                      <Phone className="w-6 h-6 text-blue-400" />
                    </motion.div>
                    <div>
                      <motion.h3 
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.3, duration: 0.4 }}
                        className="text-3xl font-bold bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent"
                      >
                        Call Details
                      </motion.h3>
                      <motion.p
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.4, duration: 0.4 }}
                        className="text-slate-400 mt-1"
                      >
                        Comprehensive call analytics and recording
                      </motion.p>
                    </div>
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.1, rotate: 90 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setExpandedCall(null)}
                    className="p-3 text-slate-400 hover:text-white rounded-xl hover:bg-slate-700/30 
                             transition-all duration-200 border border-slate-700/50 hover:border-slate-600/50"
                  >
                    <X className="w-6 h-6" />
                  </motion.button>
                </div>
              </motion.div>
              
              <div className="p-8 space-y-8">
                {/* Loading state placeholder - would be shown while data is loading */}
                {false && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-6"
                  >
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="bg-slate-800/30 rounded-2xl p-6 border border-slate-700/30 relative overflow-hidden">
                        {/* Shimmer effect */}
                        <motion.div
                          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent"
                          animate={{
                            x: ['-100%', '100%']
                          }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: "easeInOut",
                            delay: i * 0.2
                          }}
                        />
                        <div className="space-y-4">
                          <motion.div 
                            animate={{ 
                              opacity: [0.4, 0.8, 0.4],
                              scale: [1, 1.02, 1] 
                            }}
                            transition={{
                              duration: 1.8,
                              repeat: Infinity,
                              ease: "easeInOut",
                              delay: i * 0.1
                            }}
                            className="h-6 bg-slate-700/50 rounded-lg w-48"
                          />
                          <div className="grid grid-cols-2 gap-4">
                            {[...Array(4)].map((_, j) => (
                              <motion.div 
                                key={j}
                                animate={{ 
                                  opacity: [0.3, 0.7, 0.3] 
                                }}
                                transition={{
                                  duration: 2,
                                  repeat: Infinity,
                                  ease: "easeInOut",
                                  delay: (i * 0.1) + (j * 0.05)
                                }}
                                className="h-4 bg-slate-700/30 rounded"
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </motion.div>
                )}

                {/* Call Overview - Enhanced */}
                <motion.div 
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-gradient-to-br from-slate-800/60 to-slate-900/60 backdrop-blur-xl rounded-3xl p-8 
                           border border-slate-700/50 hover:border-slate-600/50 transition-all duration-500
                           shadow-lg hover:shadow-xl group relative overflow-hidden"
                >
                  {/* Subtle background pattern */}
                  <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-500/5 rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="flex items-center gap-3 mb-6 relative z-10"
                  >
                    <motion.div
                      whileHover={{ rotate: 15, scale: 1.1 }}
                      className="w-10 h-10 bg-gradient-to-br from-blue-500/20 to-blue-600/20 rounded-xl 
                               flex items-center justify-center border border-blue-500/30"
                    >
                      <Phone className="w-5 h-5 text-blue-400" />
                    </motion.div>
                    <div>
                      <h4 className="text-xl font-bold text-white">Call Overview</h4>
                      <p className="text-slate-400 text-sm">Core call information and metrics</p>
                    </div>
                  </motion.div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 relative z-10">
                    <motion.div 
                      initial={{ opacity: 0, x: -30 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.4, duration: 0.5 }}
                      className="space-y-5"
                    >
                      <motion.div 
                        whileHover={{ scale: 1.02, x: 5 }}
                        className="flex justify-between items-center p-3 rounded-xl hover:bg-slate-700/20 transition-all duration-200"
                      >
                        <span className="text-slate-400 text-sm font-medium flex items-center gap-2">
                          <User className="w-4 h-4" />
                          Caller
                        </span>
                        <span className="text-white font-semibold">
                          {expandedCall.answered_by || formatPhoneNumber(expandedCall.to_number) || 'Unknown Caller'}
                        </span>
                      </motion.div>
                      <motion.div 
                        whileHover={{ scale: 1.02, x: 5 }}
                        className="flex justify-between items-center p-3 rounded-xl hover:bg-slate-700/20 transition-all duration-200"
                      >
                        <span className="text-slate-400 text-sm font-medium flex items-center gap-2">
                          <Phone className="w-4 h-4" />
                          Phone Number
                        </span>
                        <span className="text-white font-semibold font-mono bg-slate-700/30 px-3 py-1 rounded-lg">
                          {formatPhoneNumber(expandedCall.to_number)}
                        </span>
                      </motion.div>
                      <motion.div 
                        whileHover={{ scale: 1.02, x: 5 }}
                        className="flex justify-between items-center p-3 rounded-xl hover:bg-slate-700/20 transition-all duration-200"
                      >
                        <span className="text-slate-400 text-sm font-medium flex items-center gap-2">
                          <Clock className="w-4 h-4" />
                          Duration
                        </span>
                        <span className="text-white font-semibold">
                          {formatDuration(expandedCall.duration)}
                        </span>
                      </motion.div>
                      <motion.div 
                        whileHover={{ scale: 1.02, x: 5 }}
                        className="flex justify-between items-center p-3 rounded-xl hover:bg-slate-700/20 transition-all duration-200"
                      >
                        <span className="text-slate-400 text-sm font-medium flex items-center gap-2">
                          <FileText className="w-4 h-4" />
                          Call ID
                        </span>
                        <span className="text-slate-400 text-xs font-mono bg-slate-700/20 px-2 py-1 rounded">
                          #{expandedCall.id}
                        </span>
                      </motion.div>
                    </motion.div>
                    <motion.div 
                      initial={{ opacity: 0, x: 30 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.5, duration: 0.5 }}
                      className="space-y-5"
                    >
                      <motion.div 
                        whileHover={{ scale: 1.02, x: 5 }}
                        className="flex justify-between items-center p-3 rounded-xl hover:bg-slate-700/20 transition-all duration-200"
                      >
                        <span className="text-slate-400 text-sm font-medium flex items-center gap-2">
                          <Calendar className="w-4 h-4" />
                          Date & Time
                        </span>
                        <div className="text-right">
                          <div className="text-white font-semibold">
                            {formatDateTime(expandedCall.created_at).date}
                          </div>
                          <div className="text-slate-400 text-sm">
                            {formatDateTime(expandedCall.created_at).time}
                          </div>
                        </div>
                      </motion.div>
                      <motion.div 
                        whileHover={{ scale: 1.02, x: 5 }}
                        className="flex justify-between items-center p-3 rounded-xl hover:bg-slate-700/20 transition-all duration-200"
                      >
                        <span className="text-slate-400 text-sm font-medium flex items-center gap-2">
                          <Activity className="w-4 h-4" />
                          Status
                        </span>
                        <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border
                                       ${statusColors[expandedCall.status as keyof typeof statusColors] || statusColors.default}`}>
                          {React.createElement(getStatusIcon(expandedCall.status || 'completed'), { className: "w-3 h-3" })}
                          {expandedCall.status?.charAt(0).toUpperCase() + expandedCall.status?.slice(1)}
                        </span>
                      </motion.div>
                      <motion.div 
                        whileHover={{ scale: 1.02, x: 5 }}
                        className="flex justify-between items-center p-3 rounded-xl hover:bg-slate-700/20 transition-all duration-200"
                      >
                        <span className="text-slate-400 text-sm font-medium flex items-center gap-2">
                          <Users className="w-4 h-4" />
                          Call Type
                        </span>
                        <span className="text-white font-semibold">
                          AI Receptionist
                        </span>
                      </motion.div>
                      <motion.div 
                        whileHover={{ scale: 1.02, x: 5 }}
                        className="flex justify-between items-center p-3 rounded-xl hover:bg-slate-700/20 transition-all duration-200"
                      >
                        <span className="text-slate-400 text-sm font-medium flex items-center gap-2">
                          <Target className="w-4 h-4" />
                          Outcome
                        </span>
                        <span className="text-white font-semibold capitalize">
                          {expandedCall.call_outcome?.replace('_', ' ') || 'Completed'}
                        </span>
                      </motion.div>
                    </motion.div>
                  </div>
                </motion.div>

              {/* Transfer Information */}
              {expandedCall.transfer_info && expandedCall.transfer_info.status && expandedCall.transfer_info.status !== null && (
                <div className="bg-slate-800/50 rounded-2xl p-6 border border-slate-700/50">
                  <h4 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <ExternalLink className="w-5 h-5 text-green-400" />
                    Transfer Details
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400 text-sm">Transfer Status</span>
                        <span className="text-green-400 font-medium capitalize">
                          {expandedCall.transfer_info.status}
                        </span>
                      </div>
                      {expandedCall.transfer_info.transfer_number && (
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400 text-sm">Transfer Number</span>
                          <span className="text-white font-medium font-mono">
                            {expandedCall.transfer_info.transfer_number}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="space-y-4">
                      {expandedCall.transfer_info.transferred_at && (
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400 text-sm">Transferred At</span>
                          <span className="text-white font-medium">
                            {formatDateTime(expandedCall.transfer_info.transferred_at).time}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400 text-sm">Transfer Mode</span>
                        <span className="text-white font-medium capitalize">
                          {expandedCall.transfer_info.transfer_mode || 'Phone'}
                        </span>
                      </div>
                    </div>
                  </div>
                  {expandedCall.transfer_info.transfer_notes && (
                    <div className="mt-4">
                      <span className="text-slate-400 text-sm block mb-2">Transfer Notes</span>
                      <div className="text-white bg-slate-700/30 rounded-lg p-4 text-sm leading-relaxed">
                        {expandedCall.transfer_info.transfer_notes}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Data Availability */}
              <div className="bg-slate-800/50 rounded-2xl p-6 border border-slate-700/50">
                <h4 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                  <Database className="w-5 h-5 text-purple-400" />
                  Available Data
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="text-center">
                    <div className={`w-3 h-3 rounded-full mx-auto mb-2 ${expandedCall.data_availability?.has_recording ? 'bg-green-400' : 'bg-slate-600'}`}></div>
                    <span className="text-slate-400 text-xs">Recording</span>
                  </div>
                  <div className="text-center">
                    <div className={`w-3 h-3 rounded-full mx-auto mb-2 ${expandedCall.data_availability?.has_transcript ? 'bg-green-400' : 'bg-slate-600'}`}></div>
                    <span className="text-slate-400 text-xs">Transcript</span>
                  </div>
                  <div className="text-center">
                    <div className={`w-3 h-3 rounded-full mx-auto mb-2 ${expandedCall.data_availability?.has_transfer_data ? 'bg-green-400' : 'bg-slate-600'}`}></div>
                    <span className="text-slate-400 text-xs">Transfer Data</span>
                  </div>
                  <div className="text-center">
                    <div className={`w-3 h-3 rounded-full mx-auto mb-2 ${expandedCall.data_availability?.has_lead_data ? 'bg-green-400' : 'bg-slate-600'}`}></div>
                    <span className="text-slate-400 text-xs">Lead Data</span>
                  </div>
                </div>
              </div>

              {/* Audio Player */}
              {expandedCall.data_availability?.has_recording && (
                <div className="mb-6">
                  <AudioPlayer 
                    callId={expandedCall.id}
                    ultravoxCallId={expandedCall.ultravox_call_id}
                    organizationId={organization?.id || ''}
                    onError={(error) => {
                      setAudioError(error);
                      setTimeout(() => setAudioError(null), 5000);
                    }}
                  />
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-4 pt-4">
                {expandedCall.data_availability?.has_transcript && (
                  <button
                    className="flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600
                             text-white rounded-xl font-medium shadow-lg hover:shadow-xl transition-all duration-200
                             hover:from-emerald-700 hover:to-teal-700 flex-1 sm:flex-none"
                    onClick={() => {
                      console.log('View transcript for call:', expandedCall.id);
                      // TODO: Implement transcript viewing
                    }}
                  >
                    <FileText className="w-4 h-4" />
                    View Transcript
                  </button>
                )}
                <button
                  className="flex items-center justify-center gap-2 px-6 py-3 bg-slate-700/50 hover:bg-slate-600/50 
                           text-slate-300 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                           rounded-xl font-medium transition-all duration-200 flex-1 sm:flex-none"
                  onClick={() => setExpandedCall(null)}
                >
                  <X className="w-4 h-4" />
                  Close Details
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Professional Call Details Modal - Now using Portal */}
      {expandedCall && (
        <Portal>
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(0, 0, 0, 0.92)',
            zIndex: 9999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}>
            <div style={{
              backgroundColor: '#1e293b',
              borderRadius: '16px',
              padding: '32px',
              minWidth: '500px',
              maxWidth: '700px',
              border: '1px solid #374151',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
            }}>
              {/* Header */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '32px',
                borderBottom: '1px solid #374151',
                paddingBottom: '20px'
              }}>
                <h2 style={{ 
                  color: 'white', 
                  fontSize: '24px', 
                  fontWeight: 'bold',
                  margin: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <span style={{ 
                    backgroundColor: '#3b82f6',
                    borderRadius: '50%',
                    width: '32px',
                    height: '32px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '16px'
                  }}>📞</span>
                  Call Details
                </h2>
                <button
                  onClick={() => setExpandedCall(null)}
                  style={{
                    backgroundColor: 'transparent',
                    border: 'none',
                    color: '#9ca3af',
                    fontSize: '24px',
                    cursor: 'pointer',
                    padding: '8px',
                    borderRadius: '6px',
                    transition: 'all 0.2s'
                  }}
                  onMouseOver={(e) => {
                    e.target.style.backgroundColor = '#374151';
                    e.target.style.color = 'white';
                  }}
                  onMouseOut={(e) => {
                    e.target.style.backgroundColor = 'transparent';
                    e.target.style.color = '#9ca3af';
                  }}
                >
                  ✕
                </button>
              </div>
              
              {/* Call Information Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '24px',
                marginBottom: '32px'
              }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div>
                    <label style={{ 
                      color: '#9ca3af', 
                      fontSize: '14px',
                      display: 'block',
                      marginBottom: '4px'
                    }}>Phone Number</label>
                    <p style={{ 
                      color: 'white', 
                      fontSize: '16px',
                      fontFamily: 'monospace',
                      margin: 0,
                      fontWeight: '500'
                    }}>{expandedCall.to_number}</p>
                  </div>
                  
                  <div>
                    <label style={{ 
                      color: '#9ca3af', 
                      fontSize: '14px',
                      display: 'block',
                      marginBottom: '4px'
                    }}>Duration</label>
                    <p style={{ 
                      color: 'white', 
                      fontSize: '16px',
                      margin: 0,
                      fontWeight: '500'
                    }}>{expandedCall.formatted_duration}</p>
                  </div>

                  <div>
                    <label style={{ 
                      color: '#9ca3af', 
                      fontSize: '14px',
                      display: 'block',
                      marginBottom: '4px'
                    }}>Call Type</label>
                    <p style={{ 
                      color: 'white', 
                      fontSize: '16px',
                      margin: 0,
                      fontWeight: '500',
                      textTransform: 'capitalize'
                    }}>{expandedCall.call_type.replace('_', ' ')}</p>
                  </div>
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div>
                    <label style={{ 
                      color: '#9ca3af', 
                      fontSize: '14px',
                      display: 'block',
                      marginBottom: '4px'
                    }}>Status</label>
                    <span style={{
                      backgroundColor: expandedCall.status === 'completed' ? '#10b981' : '#ef4444',
                      color: 'white',
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontSize: '14px',
                      textTransform: 'capitalize',
                      fontWeight: '500'
                    }}>{expandedCall.status}</span>
                  </div>

                  <div>
                    <label style={{ 
                      color: '#9ca3af', 
                      fontSize: '14px',
                      display: 'block',
                      marginBottom: '4px'
                    }}>Call ID</label>
                    <p style={{ 
                      color: 'white', 
                      fontSize: '16px',
                      fontFamily: 'monospace',
                      margin: 0,
                      fontWeight: '500'
                    }}>{expandedCall.id}</p>
                  </div>

                  <div>
                    <label style={{ 
                      color: '#9ca3af', 
                      fontSize: '14px',
                      display: 'block',
                      marginBottom: '4px'
                    }}>Started At</label>
                    <p style={{ 
                      color: 'white', 
                      fontSize: '16px',
                      margin: 0,
                      fontWeight: '500'
                    }}>{new Date(expandedCall.created_at).toLocaleString()}</p>
                  </div>
                </div>
              </div>

              {/* Available Data Section */}
              {expandedCall.data_availability && (
                <div style={{
                  backgroundColor: '#0f172a',
                  borderRadius: '12px',
                  padding: '20px',
                  marginBottom: '32px',
                  border: '1px solid #334155'
                }}>
                  <h4 style={{
                    color: 'white',
                    fontSize: '16px',
                    fontWeight: '600',
                    marginBottom: '12px',
                    margin: 0
                  }}>Available Data</h4>
                  <div style={{ display: 'flex', gap: '24px', marginTop: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ 
                        fontSize: '16px',
                        color: expandedCall.data_availability.has_recording ? '#10b981' : '#6b7280'
                      }}>
                        {expandedCall.data_availability.has_recording ? '✓' : '✗'}
                      </span>
                      <span style={{ color: '#e2e8f0', fontSize: '14px' }}>Recording</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ 
                        fontSize: '16px',
                        color: expandedCall.data_availability.has_transcript ? '#10b981' : '#6b7280'
                      }}>
                        {expandedCall.data_availability.has_transcript ? '✓' : '✗'}
                      </span>
                      <span style={{ color: '#e2e8f0', fontSize: '14px' }}>Transcript</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ 
                display: 'flex', 
                gap: '12px',
                justifyContent: 'flex-end',
                flexWrap: 'wrap'
              }}>
                {expandedCall.data_availability?.has_recording && (
                  <div style={{ marginBottom: '24px' }}>
                    <AudioPlayer 
                      callId={expandedCall.id}
                      ultravoxCallId={expandedCall.ultravox_call_id}
                      organizationId={organization?.id || ''}
                      onError={(error) => console.error('Audio error:', error)}
                    />
                  </div>
                )}
                
                {expandedCall.data_availability?.has_transcript && (
                  <button style={{
                    backgroundColor: '#10b981',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '12px 20px',
                    color: 'white',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: '500',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    transition: 'all 0.2s'
                  }}
                  onMouseOver={(e) => e.target.style.backgroundColor = '#059669'}
                  onMouseOut={(e) => e.target.style.backgroundColor = '#10b981'}>
                    📄 View Transcript
                  </button>
                )}
                
                <button
                  onClick={() => setExpandedCall(null)}
                  style={{
                    backgroundColor: '#6b7280',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '12px 20px',
                    color: 'white',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: '500',
                    transition: 'all 0.2s'
                  }}
                  onMouseOver={(e) => e.target.style.backgroundColor = '#4b5563'}
                  onMouseOut={(e) => e.target.style.backgroundColor = '#6b7280'}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}