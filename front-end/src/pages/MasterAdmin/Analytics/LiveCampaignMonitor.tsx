import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  Phone,
  Users,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  Zap,
  BarChart3,
  Signal,
  Beaker,
  Play,
  Square,
  Loader2,
  Target,
  PhoneForwarded,
  PhoneCall,
  DollarSign
} from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { io, Socket } from 'socket.io-client';

interface CallData {
  call_sid: string;
  phone_number: string;
  lead_name: string;
  campaign_id: string | null;
  status: string;
  started_at: string;
  duration_seconds: number;
}

interface OrganizationStats {
  organization_id: string;
  organization_name: string | null;
  balance_cents: number;
  active_calls: number;
  queue_depth: number;
  concurrency_used: number;
  concurrency_limit: number;
  call_states: {
    ringing: number;
    in_progress: number;
    connecting: number;
    transferred: number;
  };
  calls: CallData[];
  intent_identified: number;
  transfers_completed: number;
  connected_calls: number;
}

interface GlobalStats {
  total_active_calls: number;
  total_organizations_with_calls: number;
  total_queue_depth: number;
  system_health: 'healthy' | 'warning' | 'critical';
  timestamp: string;
}

interface LiveStats {
  global_stats: GlobalStats;
  organizations: OrganizationStats[];
}

const LiveCampaignMonitor: React.FC = () => {
  const [stats, setStats] = useState<LiveStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [expandedOrgs, setExpandedOrgs] = useState<Set<string>>(new Set());
  const socketRef = useRef<Socket | null>(null);
  const fetchIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Load test state
  const [showLoadTestPanel, setShowLoadTestPanel] = useState(false);
  const [loadTestRunning, setLoadTestRunning] = useState(false);
  const [loadTestConfig, setLoadTestConfig] = useState({
    numCampaigns: 5,
    callsPerSecond: 2,
    durationMinutes: 5,
    successRate: 80
  });
  const [loadTestStatus, setLoadTestStatus] = useState<any>(null);
  const [loadTestLoading, setLoadTestLoading] = useState(false);

  // Fetch initial stats
  const fetchStats = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setError('Authentication required');
        setLoading(false);
        return;
      }

      const response = await fetch('/api/v1/master-admin/live-campaign-stats', {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch stats: ${response.statusText}`);
      }

      const data = await response.json();
      if (data.success) {
        setStats({
          global_stats: data.global_stats,
          organizations: data.organizations
        });
        setError(null);
      } else {
        setError(data.error || 'Failed to fetch stats');
      }
    } catch (err) {
      console.error('Error fetching stats:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch stats');
    } finally {
      setLoading(false);
    }
  };

  // Initialize Socket.io connection
  useEffect(() => {
    const initializeSocket = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        console.error('[LiveCampaignMonitor] No session token available');
        return;
      }

      // Connect to Socket.io (uses same origin, Vite proxy will forward to backend)
      console.log('[LiveCampaignMonitor] Initializing Socket.io connection');
      
      const socket = io({
        path: '/api/v1/socket.io/',
        auth: {
          token: session.access_token
        },
        transports: ['websocket', 'polling']
      });

      socketRef.current = socket;

      socket.on('connect', () => {
        console.log('[LiveCampaignMonitor] Socket.io connected');
        setSocketConnected(true);
        
        // Join the master admin monitor room
        socket.emit('join-master-admin-monitor');
      });

      socket.on('disconnect', () => {
        console.log('[LiveCampaignMonitor] Socket.io disconnected');
        setSocketConnected(false);
      });

      socket.on('master-admin:monitor-joined', (data) => {
        console.log('[LiveCampaignMonitor] Successfully joined monitor room', data);
      });

      socket.on('master-admin:monitor-error', (data) => {
        console.error('[LiveCampaignMonitor] Monitor room error:', data);
        setError(data.error || 'Failed to join monitor room');
      });

      // Listen for real-time call events
      socket.on('campaign:call:started', (event) => {
        console.log('[LiveCampaignMonitor] Call started:', event);
        fetchStats(); // Refresh stats when call starts
      });

      socket.on('campaign:call:updated', (event) => {
        console.log('[LiveCampaignMonitor] Call updated:', event);
        // Update specific call in state without full refresh
        updateCallInState(event);
      });

      socket.on('campaign:call:ended', (event) => {
        console.log('[LiveCampaignMonitor] Call ended:', event);
        fetchStats(); // Refresh stats when call ends
      });

      socket.on('campaign:stats:refresh', (data) => {
        console.log('[LiveCampaignMonitor] Stats refresh received:', data);
        if (data.global_stats && data.organizations) {
          setStats({
            global_stats: data.global_stats,
            organizations: data.organizations
          });
        }
      });

      return () => {
        socket.emit('leave-master-admin-monitor');
        socket.disconnect();
      };
    };

    initializeSocket();

    return () => {
      if (socketRef.current) {
        socketRef.current.emit('leave-master-admin-monitor');
        socketRef.current.disconnect();
      }
    };
  }, []);

  // Fetch stats every 10 seconds as fallback (Socket.io should handle real-time)
  useEffect(() => {
    fetchStats();
    
    fetchIntervalRef.current = setInterval(() => {
      fetchStats();
    }, 10000);

    return () => {
      if (fetchIntervalRef.current) {
        clearInterval(fetchIntervalRef.current);
      }
    };
  }, []);

  const updateCallInState = (event: any) => {
    setStats(prevStats => {
      if (!prevStats) return prevStats;
      
      const updatedOrgs = prevStats.organizations.map(org => {
        if (org.organization_id === event.organization_id) {
          const updatedCalls = org.calls.map(call => {
            if (call.call_sid === event.call_sid) {
              return {
                ...call,
                status: event.call_data.status,
                duration_seconds: event.call_data.duration || call.duration_seconds
              };
            }
            return call;
          });
          
          return { ...org, calls: updatedCalls };
        }
        return org;
      });
      
      return {
        ...prevStats,
        organizations: updatedOrgs
      };
    });
  };

  const toggleOrgExpand = (orgId: string) => {
    setExpandedOrgs(prev => {
      const newSet = new Set(prev);
      if (newSet.has(orgId)) {
        newSet.delete(orgId);
      } else {
        newSet.add(orgId);
      }
      return newSet;
    });
  };

  const getHealthColor = (health: string) => {
    switch (health) {
      case 'healthy': return 'green';
      case 'warning': return 'yellow';
      case 'critical': return 'red';
      default: return 'gray';
    }
  };

  const getHealthIcon = (health: string) => {
    switch (health) {
      case 'healthy': return CheckCircle;
      case 'warning': return AlertCircle;
      case 'critical': return AlertCircle;
      default: return Activity;
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Load test control functions
  const startLoadTest = async () => {
    try {
      setLoadTestLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        alert('Authentication required');
        return;
      }

      const response = await fetch('/api/v1/master-admin/load-test/start', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(loadTestConfig)
      });

      const data = await response.json();
      
      if (data.success) {
        setLoadTestRunning(true);
        setLoadTestStatus(data);
        console.log('[LoadTest] Started successfully:', data.testId);
      } else {
        alert(`Failed to start load test: ${data.error}`);
      }
    } catch (error) {
      console.error('[LoadTest] Error starting test:', error);
      alert('Failed to start load test');
    } finally {
      setLoadTestLoading(false);
    }
  };

  const stopLoadTest = async () => {
    try {
      setLoadTestLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        alert('Authentication required');
        return;
      }

      const response = await fetch('/api/v1/master-admin/load-test/stop-all', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();
      
      if (data.success) {
        setLoadTestRunning(false);
        setLoadTestStatus(null);
        console.log('[LoadTest] Stopped successfully');
      } else {
        alert(`Failed to stop load test: ${data.error}`);
      }
    } catch (error) {
      console.error('[LoadTest] Error stopping test:', error);
      alert('Failed to stop load test');
    } finally {
      setLoadTestLoading(false);
    }
  };

  const checkLoadTestStatus = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;

      const response = await fetch('/api/v1/master-admin/load-test/status', {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();
      
      if (data.success) {
        setLoadTestRunning(data.isRunning);
        setLoadTestStatus(data);
      }
    } catch (error) {
      console.error('[LoadTest] Error checking status:', error);
    }
  };

  // Check load test status on mount and periodically
  useEffect(() => {
    checkLoadTestStatus();
    const interval = setInterval(checkLoadTestStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500" />
          <p className="text-slate-400">Loading campaign monitor...</p>
        </div>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-white mb-2">Error Loading Monitor</h3>
          <p className="text-slate-400 mb-4">{error}</p>
          <button
            onClick={fetchStats}
            className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const globalStats = stats?.global_stats;
  const organizations = stats?.organizations || [];
  const HealthIcon = globalStats ? getHealthIcon(globalStats.system_health) : Activity;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Live Campaign Monitor</h1>
          <p className="text-slate-400">Real-time monitoring of all active outbound campaigns</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowLoadTestPanel(!showLoadTestPanel)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl border transition-colors ${
              showLoadTestPanel 
                ? 'bg-purple-500/20 border-purple-500/40 text-purple-300' 
                : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Beaker className="w-5 h-5" />
            <span className="text-sm font-medium">Load Testing</span>
          </button>
          <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border ${socketConnected ? 'bg-green-500/10 border-green-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
            <Signal className={`w-5 h-5 ${socketConnected ? 'text-green-400' : 'text-red-400'}`} />
            <span className={`text-sm font-medium ${socketConnected ? 'text-green-400' : 'text-red-400'}`}>
              {socketConnected ? 'Live' : 'Disconnected'}
            </span>
          </div>
        </div>
      </div>

      {/* Load Test Control Panel */}
      <AnimatePresence>
        {showLoadTestPanel && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                  <Beaker className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Campaign Load Testing</h2>
                  <p className="text-sm text-slate-400">Simulate high-volume campaign traffic to test system performance</p>
                </div>
              </div>

              {/* Configuration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Campaigns
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={loadTestConfig.numCampaigns}
                    onChange={(e) => setLoadTestConfig({ ...loadTestConfig, numCampaigns: parseInt(e.target.value) })}
                    disabled={loadTestRunning}
                    className="w-full h-8"
                  />
                  <div className="text-center mt-1 text-xl font-bold text-white">
                    {loadTestConfig.numCampaigns}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Calls/Sec (each)
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={loadTestConfig.callsPerSecond}
                    onChange={(e) => setLoadTestConfig({ ...loadTestConfig, callsPerSecond: parseInt(e.target.value) })}
                    disabled={loadTestRunning}
                    className="w-full h-8"
                  />
                  <div className="text-center mt-1 text-xl font-bold text-white">
                    {loadTestConfig.callsPerSecond}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Duration (min)
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="30"
                    value={loadTestConfig.durationMinutes}
                    onChange={(e) => setLoadTestConfig({ ...loadTestConfig, durationMinutes: parseInt(e.target.value) })}
                    disabled={loadTestRunning}
                    className="w-full h-8"
                  />
                  <div className="text-center mt-1 text-xl font-bold text-white">
                    {loadTestConfig.durationMinutes}m
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Success Rate (%)
                  </label>
                  <input
                    type="range"
                    min="50"
                    max="100"
                    value={loadTestConfig.successRate}
                    onChange={(e) => setLoadTestConfig({ ...loadTestConfig, successRate: parseInt(e.target.value) })}
                    disabled={loadTestRunning}
                    className="w-full h-8"
                  />
                  <div className="text-center mt-1 text-xl font-bold text-white">
                    {loadTestConfig.successRate}%
                  </div>
                </div>
              </div>

              {/* Status & Controls */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full sm:w-auto">
                  {loadTestRunning ? (
                    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-green-500/20 border border-green-500/30">
                      <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                      <span className="text-sm font-medium text-green-400">Test Running</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-700/50 border border-slate-600">
                      <div className="w-2 h-2 rounded-full bg-slate-400" />
                      <span className="text-sm font-medium text-slate-400">Idle</span>
                    </div>
                  )}

                  {loadTestStatus?.metrics && (
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-sm text-slate-400 whitespace-nowrap">
                        <span className="text-white font-mono">{loadTestStatus.metrics.totalCallsSimulated || 0}</span> calls simulated
                      </div>
                      <div className="text-sm text-slate-400 whitespace-nowrap">
                        <span className="text-white font-mono">{loadTestStatus.metrics.totalCallsActive || 0}</span> active
                      </div>
                      <div className="text-sm text-slate-400 whitespace-nowrap">
                        <span className="text-white font-mono">{loadTestStatus.metrics.callsPerSecond?.toFixed(2) || '0.00'}</span> calls/sec
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  {loadTestRunning ? (
                    <button
                      onClick={stopLoadTest}
                      disabled={loadTestLoading}
                      className="flex items-center justify-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-700 disabled:bg-red-600/50 text-white rounded-xl transition-colors font-medium w-full sm:w-auto min-h-[44px]"
                    >
                      {loadTestLoading ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                      <span>Stop Test</span>
                    </button>
                  ) : (
                    <button
                      onClick={startLoadTest}
                      disabled={loadTestLoading}
                      className="flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:from-purple-600/50 disabled:to-pink-600/50 text-white rounded-xl transition-colors font-medium w-full sm:w-auto min-h-[44px]"
                    >
                      {loadTestLoading ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Play className="w-5 h-5" />
                      )}
                      <span>Start Test</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Test Info */}
              <div className="mt-4 p-4 bg-blue-500/10 border border-blue-500/30 rounded-xl">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-blue-300">
                    <strong>Note:</strong> Load testing simulates calls internally without making real Twilio/Ultravox API calls. 
                    All simulated calls will appear in this dashboard in real-time via Socket.io events.
                    Total throughput: <strong>{loadTestConfig.numCampaigns * loadTestConfig.callsPerSecond} calls/second</strong>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Stats Banner */}
      {globalStats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-gradient-to-br from-purple-500/10 to-purple-600/10 border border-purple-500/30 rounded-xl p-6"
          >
            <div className="flex items-center justify-between mb-2">
              <Phone className="w-8 h-8 text-purple-400" />
              <TrendingUp className="w-5 h-5 text-purple-400" />
            </div>
            <h3 className="text-3xl font-bold text-white mb-1">
              {globalStats.total_active_calls}
            </h3>
            <p className="text-sm text-slate-400">Active Calls</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-gradient-to-br from-blue-500/10 to-blue-600/10 border border-blue-500/30 rounded-xl p-6"
          >
            <div className="flex items-center justify-between mb-2">
              <Users className="w-8 h-8 text-blue-400" />
              <BarChart3 className="w-5 h-5 text-blue-400" />
            </div>
            <h3 className="text-3xl font-bold text-white mb-1">
              {globalStats.total_organizations_with_calls}
            </h3>
            <p className="text-sm text-slate-400">Active Organizations</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-gradient-to-br from-yellow-500/10 to-yellow-600/10 border border-yellow-500/30 rounded-xl p-6"
          >
            <div className="flex items-center justify-between mb-2">
              <Clock className="w-8 h-8 text-yellow-400" />
              <Zap className="w-5 h-5 text-yellow-400" />
            </div>
            <h3 className="text-3xl font-bold text-white mb-1">
              {globalStats.total_queue_depth}
            </h3>
            <p className="text-sm text-slate-400">Queued Calls</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className={`bg-gradient-to-br from-${getHealthColor(globalStats.system_health)}-500/10 to-${getHealthColor(globalStats.system_health)}-600/10 border border-${getHealthColor(globalStats.system_health)}-500/30 rounded-xl p-6`}
          >
            <div className="flex items-center justify-between mb-2">
              <HealthIcon className={`w-8 h-8 text-${getHealthColor(globalStats.system_health)}-400`} />
              <Activity className={`w-5 h-5 text-${getHealthColor(globalStats.system_health)}-400`} />
            </div>
            <h3 className="text-2xl font-bold text-white mb-1 capitalize">
              {globalStats.system_health}
            </h3>
            <p className="text-sm text-slate-400">System Health</p>
          </motion.div>
        </div>
      )}

      {/* Organizations List */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-white">Organizations with Active Calls</h2>
        
        {organizations.length === 0 ? (
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-12 text-center">
            <Phone className="w-16 h-16 text-slate-600 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-slate-400 mb-2">No Active Calls</h3>
            <p className="text-slate-500">All campaigns are currently idle</p>
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {organizations.map((org, index) => (
              <motion.div
                key={org.organization_id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ delay: index * 0.05 }}
                className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden"
              >
                {/* Organization Header */}
                <div
                  onClick={() => toggleOrgExpand(org.organization_id)}
                  className="p-6 cursor-pointer hover:bg-slate-800/70 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4 flex-1">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                        <span className="text-white text-lg font-bold">
                          {org.organization_name?.charAt(0).toUpperCase() || 'O'}
                        </span>
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-3">
                          <h3 className="text-lg font-bold text-white">
                            {org.organization_name || `Organization ${org.organization_id.slice(0, 8)}`}
                          </h3>
                          <div className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium ${
                            (org.balance_cents || 0) < 0 
                              ? 'bg-red-500/20 border border-red-500/30 text-red-400' 
                              : 'bg-emerald-500/20 border border-emerald-500/30 text-emerald-400'
                          }`}>
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>{((org.balance_cents || 0) / 100).toFixed(2)}</span>
                          </div>
                        </div>
                        <p className="text-sm text-slate-400">
                          {org.active_calls} active call{org.active_calls !== 1 ? 's' : ''} • 
                          {org.concurrency_used}/{org.concurrency_limit} concurrency • 
                          {org.queue_depth} queued
                        </p>
                      </div>
                    </div>

                    {/* Today's Metrics Pills */}
                    <div className="flex items-center gap-2 mr-4">
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30">
                        <PhoneCall className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-400 text-sm font-medium">
                          {org.connected_calls} Connected
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/30">
                        <Target className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-amber-400 text-sm font-medium">
                          {org.intent_identified} Intent
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-500/30">
                        <PhoneForwarded className="w-3.5 h-3.5 text-purple-400" />
                        <span className="text-purple-400 text-sm font-medium">
                          {org.transfers_completed} Transfers
                        </span>
                      </div>
                    </div>

                    {/* Call State Pills */}
                    <div className="flex items-center gap-2 mr-4">
                      {org.call_states.ringing > 0 && (
                        <div className="px-3 py-1 rounded-full bg-blue-500/20 border border-blue-500/30">
                          <span className="text-blue-400 text-sm font-medium">
                            {org.call_states.ringing} Ringing
                          </span>
                        </div>
                      )}
                      {org.call_states.in_progress > 0 && (
                        <div className="px-3 py-1 rounded-full bg-green-500/20 border border-green-500/30">
                          <span className="text-green-400 text-sm font-medium">
                            {org.call_states.in_progress} In Progress
                          </span>
                        </div>
                      )}
                    </div>

                    {expandedOrgs.has(org.organization_id) ? (
                      <ChevronUp className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                </div>

                {/* Expanded Call List */}
                <AnimatePresence>
                  {expandedOrgs.has(org.organization_id) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-slate-700"
                    >
                      <div className="p-6 space-y-3">
                        {org.calls.map((call) => (
                          <div
                            key={call.call_sid}
                            className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700"
                          >
                            <div className="flex items-center gap-4">
                              <Phone className="w-5 h-5 text-purple-400" />
                              <div>
                                <p className="text-white font-medium">{call.lead_name}</p>
                                <p className="text-sm text-slate-400">{call.phone_number}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-4">
                              <div className={`px-3 py-1 rounded-full ${
                                call.status === 'in-progress' 
                                  ? 'bg-green-500/20 border border-green-500/30 text-green-400'
                                  : 'bg-blue-500/20 border border-blue-500/30 text-blue-400'
                              }`}>
                                <span className="text-sm font-medium capitalize">
                                  {call.status.replace('-', ' ')}
                                </span>
                              </div>
                              <div className="text-right min-w-[60px]">
                                <p className="text-white font-mono">{formatDuration(call.duration_seconds)}</p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};

export default LiveCampaignMonitor;
