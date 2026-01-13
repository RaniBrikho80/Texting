import { useState, useEffect, useCallback, useRef } from 'react';
import { 
  BarChart3, TrendingUp, MessageSquare, Send, CheckCircle, XCircle, Users, RefreshCw, 
  Sparkles, Calendar, ChevronDown, Target, Activity, ArrowUpRight, MessageCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { textingApi } from '../../services/texting/textingApi';
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from 'date-fns';
import { useOrganization } from '../../lib/context';

interface AnalyticsSummary {
  totalCampaigns: number;
  scheduledCampaigns: number;
  dripCampaigns: number;
  aiJourneys: number;
  activeCampaigns: number;
  totalMessagesSent: number;
  totalMessagesReceived: number;
  deliveryRate: number | string;
  responseRate: number | string;
  failureRate: number | string;
  scheduledLeadsTotal: number;
  scheduledSentTotal: number;
  scheduledFailedTotal: number;
  aiJourneyEnrollments: number;
  aiJourneyConversions: number;
  aiConversionRate: number | string;
}

interface CampaignMetric {
  id: string;
  name: string;
  type: string;
  status: string;
  totalLeads: number;
  sent: number;
  failed: number;
  pending: number;
  deliveryRate: number | string;
  sendRate: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

interface DailyTrend {
  date: string;
  sent: number;
  received: number;
  delivered: number;
  failed: number;
}

interface ResponseBreakdown {
  interested: number;
  notInterested: number;
  stop: number;
  question: number;
  other: number;
  noResponse: number;
}

interface AIJourneyMetric {
  id: string;
  name: string;
  status: string;
  brandVoice: string;
  totalEnrollments: number;
  activeEnrollments: number;
  messagesSent: number;
  responses: number;
  conversions: number;
  conversionRate: string | number;
  responseRate: string | number;
  createdAt: string;
}

interface AIJourneyMetrics {
  totalJourneys: number;
  activeJourneys: number;
  totalEnrollments: number;
  activeEnrollments: number;
  totalMessagesSent: number;
  totalResponses: number;
  totalConversions: number;
  overallConversionRate: string | number;
  overallResponseRate: string | number;
  enrollmentsByStatus: {
    active: number;
    completed: number;
    converted: number;
    stopped: number;
  };
  journeys: AIJourneyMetric[];
}

interface Analytics {
  summary: AnalyticsSummary;
  campaigns: CampaignMetric[];
  dailyTrends: DailyTrend[];
  responseBreakdown: ResponseBreakdown;
  topPerformingCampaigns: { id: string; name: string; sent: number; totalLeads: number; completionRate: string; status: string; }[];
  aiJourneyMetrics?: AIJourneyMetrics;
}

const DATE_PRESETS = [
  { label: 'Last 7 Days', getValue: () => ({ start: format(subDays(new Date(), 7), 'yyyy-MM-dd'), end: format(new Date(), 'yyyy-MM-dd') }) },
  { label: 'Last 30 Days', getValue: () => ({ start: format(subDays(new Date(), 30), 'yyyy-MM-dd'), end: format(new Date(), 'yyyy-MM-dd') }) },
  { label: 'This Week', getValue: () => ({ start: format(startOfWeek(new Date()), 'yyyy-MM-dd'), end: format(endOfWeek(new Date()), 'yyyy-MM-dd') }) },
  { label: 'This Month', getValue: () => ({ start: format(startOfMonth(new Date()), 'yyyy-MM-dd'), end: format(endOfMonth(new Date()), 'yyyy-MM-dd') }) },
  { label: 'Last 90 Days', getValue: () => ({ start: format(subDays(new Date(), 90), 'yyyy-MM-dd'), end: format(new Date(), 'yyyy-MM-dd') }) },
];

function AnimatedCounter({ value, duration = 1500 }: { value: number; duration?: number }) {
  const [displayValue, setDisplayValue] = useState(0);
  const countRef = useRef<number | null>(null);
  
  useEffect(() => {
    const startTime = Date.now();
    const startValue = displayValue;
    const endValue = value;
    
    const animate = () => {
      const now = Date.now();
      const progress = Math.min((now - startTime) / duration, 1);
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.floor(startValue + (endValue - startValue) * easeProgress));
      
      if (progress < 1) {
        countRef.current = requestAnimationFrame(animate);
      }
    };
    
    countRef.current = requestAnimationFrame(animate);
    
    return () => {
      if (countRef.current) cancelAnimationFrame(countRef.current);
    };
  }, [value, duration]);
  
  return <span>{displayValue.toLocaleString()}</span>;
}

function MiniSparkline({ data, color = 'blue' }: { data: number[]; color?: string }) {
  if (!data.length) return null;
  const max = Math.max(...data, 1);
  const points = data.map((v, i) => `${(i / (data.length - 1)) * 100},${100 - (v / max) * 100}`).join(' ');
  
  const colorMap: Record<string, string> = {
    blue: '#3B82F6',
    green: '#10B981',
    purple: '#8B5CF6',
    orange: '#F97316',
    cyan: '#06B6D4'
  };
  
  return (
    <svg viewBox="0 0 100 100" className="w-20 h-8" preserveAspectRatio="none">
      <polyline
        points={points}
        fill="none"
        stroke={colorMap[color] || colorMap.blue}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SMSAnalyticsDashboard() {
  const { organization, providerLoading: orgLoading } = useOrganization();
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>({
    start: format(subDays(new Date(), 30), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd')
  });
  const [showDatePresets, setShowDatePresets] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'campaigns' | 'journeys'>('overview');

  const fetchAnalytics = useCallback(async () => {
    if (!organization?.id) return;
    
    try {
      setLoading(true);
      setError(null);
      const data = await textingApi.analytics.get({
        start_date: dateRange.start,
        end_date: dateRange.end
      });
      setAnalytics(data.analytics);
    } catch (err: any) {
      const errorMessage = err.response?.data?.error || err.message || 'Failed to load analytics';
      console.error('[SMSAnalytics] Error fetching analytics:', errorMessage);
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [organization?.id, dateRange]);

  useEffect(() => {
    if (organization?.id && !orgLoading) {
      fetchAnalytics();
    }
  }, [fetchAnalytics, organization?.id, orgLoading]);

  const handleDatePreset = (preset: typeof DATE_PRESETS[0]) => {
    setDateRange(preset.getValue());
    setShowDatePresets(false);
  };

  if (orgLoading || !organization?.id) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-blue-500/20 rounded-full" />
          <div className="absolute top-0 left-0 w-16 h-16 border-4 border-blue-500 rounded-full border-t-transparent animate-spin" />
        </div>
        <span className="ml-4 text-slate-400">Loading organization...</span>
      </div>
    );
  }

  if (loading && !analytics) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-blue-500/20 rounded-full" />
          <div className="absolute top-0 left-0 w-16 h-16 border-4 border-blue-500 rounded-full border-t-transparent animate-spin" />
        </div>
        <span className="ml-4 text-slate-400">Loading analytics...</span>
      </div>
    );
  }

  if (error && !analytics) {
    return (
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-red-500/10 to-orange-500/10 border border-red-500/30 rounded-xl p-6"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-red-500/20 rounded-full flex items-center justify-center">
            <XCircle className="w-5 h-5 text-red-400" />
          </div>
          <div>
            <h3 className="text-white font-semibold">Unable to Load Analytics</h3>
            <p className="text-slate-400 text-sm">There was an issue fetching your data</p>
          </div>
        </div>
        <p className="text-red-400 text-sm mb-4 font-mono bg-slate-900/50 rounded-lg p-3">{error}</p>
        <button
          onClick={fetchAnalytics}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          Retry
        </button>
      </motion.div>
    );
  }

  const summary = analytics?.summary;
  const trends = analytics?.dailyTrends || [];
  const responseBreakdown = analytics?.responseBreakdown;
  const campaigns = analytics?.campaigns || [];
  const aiJourneyMetrics = analytics?.aiJourneyMetrics;

  const trendSentData = trends.map(t => t.sent);
  const trendReceivedData = trends.map(t => t.received);
  const maxTrendValue = Math.max(...trends.map(t => Math.max(t.sent, t.received)), 1);

  const totalResponses = responseBreakdown 
    ? Object.values(responseBreakdown).reduce((a, b) => a + b, 0) 
    : 0;

  return (
    <div className="space-y-6">
      <motion.div 
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-purple-600/10 backdrop-blur-xl rounded-2xl border border-blue-500/20 p-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/25">
              <BarChart3 className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Campaign Analytics</h1>
              <p className="text-slate-400 text-sm">Real-time insights into your SMS performance</p>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <button
                onClick={() => setShowDatePresets(!showDatePresets)}
                className="flex items-center gap-2 px-4 py-2.5 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-600/50 rounded-xl text-sm text-white transition-all"
              >
                <Calendar className="w-4 h-4 text-blue-400" />
                <span>{DATE_PRESETS.find(p => {
                  const v = p.getValue();
                  return v.start === dateRange.start && v.end === dateRange.end;
                })?.label || 'Custom Range'}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${showDatePresets ? 'rotate-180' : ''}`} />
              </button>
              
              <AnimatePresence>
                {showDatePresets && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute top-full mt-2 right-0 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl z-50 min-w-[180px] py-2"
                  >
                    {DATE_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        onClick={() => handleDatePreset(preset)}
                        className="w-full px-4 py-2.5 text-left text-sm text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            
            <div className="flex items-center gap-2 bg-slate-800/60 rounded-xl p-1 border border-slate-700/50">
              <input
                type="date"
                value={dateRange.start}
                onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                className="bg-transparent border-none px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-0"
              />
              <span className="text-slate-500">→</span>
              <input
                type="date"
                value={dateRange.end}
                onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                className="bg-transparent border-none px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-0"
              />
            </div>
            
            <button
              onClick={fetchAnalytics}
              disabled={loading}
              className="p-2.5 bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-5 h-5 text-white ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
        
        <div className="flex gap-2 mt-6">
          {(['overview', 'campaigns', 'journeys'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/25'
                  : 'bg-slate-800/50 text-slate-400 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              {tab === 'overview' && 'Overview'}
              {tab === 'campaigns' && 'Campaigns'}
              {tab === 'journeys' && 'AI Journeys'}
            </button>
          ))}
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {activeTab === 'overview' && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="relative overflow-hidden bg-gradient-to-br from-blue-500/10 to-blue-600/5 backdrop-blur-xl border border-blue-500/20 rounded-2xl p-5"
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 rounded-full blur-2xl" />
                <div className="relative">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 bg-blue-500/20 rounded-xl flex items-center justify-center">
                      <Send className="w-5 h-5 text-blue-400" />
                    </div>
                    <MiniSparkline data={trendSentData.slice(-7)} color="blue" />
                  </div>
                  <p className="text-3xl font-bold text-white">
                    <AnimatedCounter value={summary?.totalMessagesSent || 0} />
                  </p>
                  <p className="text-sm text-slate-400 mt-1">Messages Sent</p>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="relative overflow-hidden bg-gradient-to-br from-purple-500/10 to-purple-600/5 backdrop-blur-xl border border-purple-500/20 rounded-2xl p-5"
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/10 rounded-full blur-2xl" />
                <div className="relative">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 bg-purple-500/20 rounded-xl flex items-center justify-center">
                      <MessageSquare className="w-5 h-5 text-purple-400" />
                    </div>
                    <MiniSparkline data={trendReceivedData.slice(-7)} color="purple" />
                  </div>
                  <p className="text-3xl font-bold text-white">
                    <AnimatedCounter value={summary?.totalMessagesReceived || 0} />
                  </p>
                  <p className="text-sm text-slate-400 mt-1">Responses Received</p>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="relative overflow-hidden bg-gradient-to-br from-green-500/10 to-green-600/5 backdrop-blur-xl border border-green-500/20 rounded-2xl p-5"
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-green-500/10 rounded-full blur-2xl" />
                <div className="relative">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 bg-green-500/20 rounded-xl flex items-center justify-center">
                      <CheckCircle className="w-5 h-5 text-green-400" />
                    </div>
                    <div className="flex items-center gap-1 text-green-400">
                      <ArrowUpRight className="w-4 h-4" />
                      <span className="text-sm font-medium">+2.3%</span>
                    </div>
                  </div>
                  <p className="text-3xl font-bold text-white">{summary?.deliveryRate || 0}%</p>
                  <p className="text-sm text-slate-400 mt-1">Delivery Rate</p>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="relative overflow-hidden bg-gradient-to-br from-cyan-500/10 to-cyan-600/5 backdrop-blur-xl border border-cyan-500/20 rounded-2xl p-5"
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/10 rounded-full blur-2xl" />
                <div className="relative">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-10 h-10 bg-cyan-500/20 rounded-xl flex items-center justify-center">
                      <TrendingUp className="w-5 h-5 text-cyan-400" />
                    </div>
                    <div className="flex items-center gap-1 text-cyan-400">
                      <ArrowUpRight className="w-4 h-4" />
                      <span className="text-sm font-medium">+5.1%</span>
                    </div>
                  </div>
                  <p className="text-3xl font-bold text-white">{summary?.responseRate || 0}%</p>
                  <p className="text-sm text-slate-400 mt-1">Response Rate</p>
                </div>
              </motion.div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="relative overflow-hidden bg-gradient-to-br from-orange-500/10 to-amber-500/5 backdrop-blur-xl border border-orange-500/20 rounded-2xl p-5"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-amber-500 rounded-xl flex items-center justify-center shadow-lg shadow-orange-500/25">
                    <Sparkles className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{summary?.aiJourneys || 0}</p>
                    <p className="text-sm text-slate-400">AI Journeys</p>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-700/50">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Enrollments</span>
                    <span className="text-white font-medium">{summary?.aiJourneyEnrollments?.toLocaleString() || 0}</span>
                  </div>
                  <div className="flex justify-between text-sm mt-2">
                    <span className="text-slate-400">Conversions</span>
                    <span className="text-green-400 font-medium">{summary?.aiJourneyConversions?.toLocaleString() || 0}</span>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35 }}
                className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-5"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-indigo-500/20 rounded-xl flex items-center justify-center">
                    <Activity className="w-6 h-6 text-indigo-400" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{summary?.activeCampaigns || 0}</p>
                    <p className="text-sm text-slate-400">Active Campaigns</p>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-700/50">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Scheduled</span>
                    <span className="text-white font-medium">{summary?.scheduledCampaigns || 0}</span>
                  </div>
                  <div className="flex justify-between text-sm mt-2">
                    <span className="text-slate-400">Total</span>
                    <span className="text-white font-medium">{summary?.totalCampaigns || 0}</span>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-5"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-red-500/20 rounded-xl flex items-center justify-center">
                    <XCircle className="w-6 h-6 text-red-400" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{summary?.failureRate || 0}%</p>
                    <p className="text-sm text-slate-400">Failure Rate</p>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-700/50">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Failed Messages</span>
                    <span className="text-red-400 font-medium">{summary?.scheduledFailedTotal?.toLocaleString() || 0}</span>
                  </div>
                  <div className="flex justify-between text-sm mt-2">
                    <span className="text-slate-400">Leads Processed</span>
                    <span className="text-white font-medium">{summary?.scheduledLeadsTotal?.toLocaleString() || 0}</span>
                  </div>
                </div>
              </motion.div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45 }}
                className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6"
              >
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-blue-400" />
                  Message Volume Trends
                </h3>
                <div className="h-48 flex items-end gap-1">
                  {trends.slice(-30).map((day, i) => (
                    <div key={day.date} className="flex-1 flex flex-col gap-0.5 group relative">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${(day.sent / maxTrendValue) * 100}%` }}
                        transition={{ delay: i * 0.02, duration: 0.5 }}
                        className="bg-gradient-to-t from-blue-600 to-blue-400 rounded-t transition-all hover:from-blue-500 hover:to-blue-300"
                        style={{ minHeight: day.sent > 0 ? '4px' : '0' }}
                      />
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${(day.received / maxTrendValue) * 100}%` }}
                        transition={{ delay: i * 0.02 + 0.1, duration: 0.5 }}
                        className="bg-gradient-to-t from-green-600 to-green-400 rounded-b transition-all hover:from-green-500 hover:to-green-300"
                        style={{ minHeight: day.received > 0 ? '4px' : '0' }}
                      />
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-slate-900 rounded text-xs text-white opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 pointer-events-none">
                        {format(new Date(day.date), 'MMM d')}: {day.sent} sent, {day.received} received
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-center gap-6 mt-4">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-gradient-to-t from-blue-600 to-blue-400 rounded" />
                    <span className="text-sm text-slate-400">Sent</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-gradient-to-t from-green-600 to-green-400 rounded" />
                    <span className="text-sm text-slate-400">Received</span>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6"
              >
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-purple-400" />
                  Response Classification
                </h3>
                <div className="space-y-3">
                  {responseBreakdown && Object.entries({
                    'Interested': { value: responseBreakdown.interested, color: 'from-green-500 to-emerald-500' },
                    'Not Interested': { value: responseBreakdown.notInterested, color: 'from-red-500 to-rose-500' },
                    'Stop/Opt-out': { value: responseBreakdown.stop, color: 'from-orange-500 to-amber-500' },
                    'Question': { value: responseBreakdown.question, color: 'from-blue-500 to-cyan-500' },
                    'Other': { value: responseBreakdown.other, color: 'from-purple-500 to-violet-500' },
                    'No Response': { value: responseBreakdown.noResponse, color: 'from-slate-500 to-slate-600' }
                  }).map(([label, { value, color }], index) => {
                    const percentage = totalResponses > 0 ? ((value / totalResponses) * 100).toFixed(1) : '0';
                    return (
                      <motion.div 
                        key={label} 
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.5 + index * 0.05 }}
                        className="flex items-center gap-3"
                      >
                        <span className="text-sm text-slate-400 w-28 truncate">{label}</span>
                        <div className="flex-1 bg-slate-700/50 rounded-full h-2.5 overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${percentage}%` }}
                            transition={{ delay: 0.6 + index * 0.05, duration: 0.5 }}
                            className={`h-full bg-gradient-to-r ${color} rounded-full`}
                          />
                        </div>
                        <span className="text-sm text-slate-300 w-20 text-right font-medium">
                          {value} <span className="text-slate-500">({percentage}%)</span>
                        </span>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}

        {activeTab === 'campaigns' && (
          <motion.div
            key="campaigns"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <div className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl overflow-hidden">
              <div className="p-6 border-b border-slate-700/50">
                <h3 className="text-lg font-semibold text-white">Campaign Performance</h3>
                <p className="text-sm text-slate-400 mt-1">Track delivery and engagement metrics across all campaigns</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-slate-400 text-sm bg-slate-900/30">
                      <th className="px-6 py-4 font-medium">Campaign</th>
                      <th className="px-6 py-4 font-medium">Type</th>
                      <th className="px-6 py-4 font-medium">Status</th>
                      <th className="px-6 py-4 font-medium text-right">Progress</th>
                      <th className="px-6 py-4 font-medium text-right">Sent</th>
                      <th className="px-6 py-4 font-medium text-right">Failed</th>
                      <th className="px-6 py-4 font-medium text-right">Delivery</th>
                      <th className="px-6 py-4 font-medium text-right">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center">
                          <div className="flex flex-col items-center gap-3">
                            <div className="w-16 h-16 bg-slate-700/50 rounded-full flex items-center justify-center">
                              <BarChart3 className="w-8 h-8 text-slate-500" />
                            </div>
                            <p className="text-slate-500">No campaigns found for this period</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      campaigns.map((campaign, index) => {
                        const progress = campaign.totalLeads > 0 
                          ? ((campaign.sent + campaign.failed) / campaign.totalLeads) * 100 
                          : 0;
                        return (
                          <motion.tr 
                            key={campaign.id} 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                            className="border-b border-slate-700/30 hover:bg-slate-700/20 transition-colors"
                          >
                            <td className="px-6 py-4">
                              <p className="text-white font-medium">{campaign.name}</p>
                            </td>
                            <td className="px-6 py-4">
                              <span className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                                campaign.type === 'journey' 
                                  ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30'
                                  : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                              }`}>
                                {campaign.type === 'journey' ? 'AI Journey' : 'Scheduled'}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <span className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                                campaign.status === 'running' || campaign.status === 'active' 
                                  ? 'bg-green-500/20 text-green-400 border border-green-500/30' 
                                  : campaign.status === 'completed' 
                                    ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                                    : campaign.status === 'paused' 
                                      ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
                                      : 'bg-slate-500/20 text-slate-400 border border-slate-500/30'
                              }`}>
                                {campaign.status}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-24 bg-slate-700/50 rounded-full h-2 overflow-hidden">
                                  <div 
                                    className="h-full bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full transition-all"
                                    style={{ width: `${Math.min(progress, 100)}%` }}
                                  />
                                </div>
                                <span className="text-sm text-slate-400 w-12">{progress.toFixed(0)}%</span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-right text-green-400 font-medium">
                              {campaign.sent.toLocaleString()}
                            </td>
                            <td className="px-6 py-4 text-right text-red-400 font-medium">
                              {campaign.failed.toLocaleString()}
                            </td>
                            <td className="px-6 py-4 text-right text-slate-300 font-medium">
                              {campaign.deliveryRate}%
                            </td>
                            <td className="px-6 py-4 text-right text-slate-400 text-sm">
                              {format(new Date(campaign.createdAt), 'MMM d, yyyy')}
                            </td>
                          </motion.tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'journeys' && (
          <motion.div
            key="journeys"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1 }}
                className="bg-gradient-to-br from-orange-500/10 to-amber-500/5 backdrop-blur-xl border border-orange-500/20 rounded-2xl p-5"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-orange-500/20 rounded-xl flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-orange-400" />
                  </div>
                  <span className="text-sm text-slate-400">Total Journeys</span>
                </div>
                <p className="text-3xl font-bold text-white">{aiJourneyMetrics?.totalJourneys || 0}</p>
                <p className="text-sm text-orange-400 mt-1">{aiJourneyMetrics?.activeJourneys || 0} active</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.15 }}
                className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-5"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-blue-500/20 rounded-xl flex items-center justify-center">
                    <Users className="w-5 h-5 text-blue-400" />
                  </div>
                  <span className="text-sm text-slate-400">Total Enrollments</span>
                </div>
                <p className="text-3xl font-bold text-white">
                  <AnimatedCounter value={aiJourneyMetrics?.totalEnrollments || 0} />
                </p>
                <p className="text-sm text-blue-400 mt-1">{aiJourneyMetrics?.activeEnrollments || 0} active</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 }}
                className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-5"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-green-500/20 rounded-xl flex items-center justify-center">
                    <Target className="w-5 h-5 text-green-400" />
                  </div>
                  <span className="text-sm text-slate-400">Conversions</span>
                </div>
                <p className="text-3xl font-bold text-white">
                  <AnimatedCounter value={aiJourneyMetrics?.totalConversions || 0} />
                </p>
                <p className="text-sm text-green-400 mt-1">{aiJourneyMetrics?.overallConversionRate || 0}% rate</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.25 }}
                className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-5"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-purple-500/20 rounded-xl flex items-center justify-center">
                    <MessageCircle className="w-5 h-5 text-purple-400" />
                  </div>
                  <span className="text-sm text-slate-400">Response Rate</span>
                </div>
                <p className="text-3xl font-bold text-white">{aiJourneyMetrics?.overallResponseRate || 0}%</p>
                <p className="text-sm text-purple-400 mt-1">{aiJourneyMetrics?.totalResponses?.toLocaleString() || 0} responses</p>
              </motion.div>
            </div>

            {aiJourneyMetrics?.enrollmentsByStatus && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6"
              >
                <h3 className="text-lg font-semibold text-white mb-4">Enrollment Funnel</h3>
                <div className="grid grid-cols-4 gap-4">
                  {[
                    { label: 'Active', value: aiJourneyMetrics.enrollmentsByStatus.active, color: 'blue' },
                    { label: 'Completed', value: aiJourneyMetrics.enrollmentsByStatus.completed, color: 'green' },
                    { label: 'Converted', value: aiJourneyMetrics.enrollmentsByStatus.converted, color: 'purple' },
                    { label: 'Stopped', value: aiJourneyMetrics.enrollmentsByStatus.stopped, color: 'red' }
                  ].map((item, index) => (
                    <div key={item.label} className="text-center">
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.4 + index * 0.1, type: 'spring' }}
                        className={`w-20 h-20 mx-auto rounded-full border-4 flex items-center justify-center mb-3 ${
                          item.color === 'blue' ? 'border-blue-500 bg-blue-500/10' :
                          item.color === 'green' ? 'border-green-500 bg-green-500/10' :
                          item.color === 'purple' ? 'border-purple-500 bg-purple-500/10' :
                          'border-red-500 bg-red-500/10'
                        }`}
                      >
                        <span className="text-2xl font-bold text-white">{item.value}</span>
                      </motion.div>
                      <p className="text-sm text-slate-400">{item.label}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            <div className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl overflow-hidden">
              <div className="p-6 border-b border-slate-700/50">
                <h3 className="text-lg font-semibold text-white">Journey Performance</h3>
                <p className="text-sm text-slate-400 mt-1">Individual journey metrics and conversion tracking</p>
              </div>
              {aiJourneyMetrics?.journeys && aiJourneyMetrics.journeys.length > 0 ? (
                <div className="divide-y divide-slate-700/30">
                  {aiJourneyMetrics.journeys.map((journey, index) => (
                    <motion.div
                      key={journey.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="p-6 hover:bg-slate-700/20 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-amber-500 rounded-xl flex items-center justify-center">
                            <Sparkles className="w-6 h-6 text-white" />
                          </div>
                          <div>
                            <h4 className="text-white font-semibold">{journey.name}</h4>
                            <div className="flex items-center gap-3 mt-1">
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                journey.status === 'active' 
                                  ? 'bg-green-500/20 text-green-400' 
                                  : 'bg-slate-500/20 text-slate-400'
                              }`}>
                                {journey.status}
                              </span>
                              <span className="text-xs text-slate-500">{journey.brandVoice}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-8">
                          <div className="text-center">
                            <p className="text-lg font-semibold text-white">{journey.totalEnrollments}</p>
                            <p className="text-xs text-slate-500">Enrollments</p>
                          </div>
                          <div className="text-center">
                            <p className="text-lg font-semibold text-green-400">{journey.conversions}</p>
                            <p className="text-xs text-slate-500">Conversions</p>
                          </div>
                          <div className="text-center">
                            <p className="text-lg font-semibold text-purple-400">{journey.conversionRate}%</p>
                            <p className="text-xs text-slate-500">Conv. Rate</p>
                          </div>
                          <div className="text-center">
                            <p className="text-lg font-semibold text-cyan-400">{journey.responseRate}%</p>
                            <p className="text-xs text-slate-500">Response Rate</p>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="p-12 text-center">
                  <div className="w-16 h-16 bg-orange-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Sparkles className="w-8 h-8 text-orange-400/50" />
                  </div>
                  <p className="text-slate-500">No AI Journeys found</p>
                  <p className="text-sm text-slate-600 mt-1">Create your first AI-powered messaging journey to see metrics here</p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
