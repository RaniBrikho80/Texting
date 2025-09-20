import React, { useState, useEffect, useCallback } from 'react';
import { Phone, Activity, Clock, FileText, Bot, Users2, AlertCircle, Loader2, Calendar, Filter, Building2, RefreshCcw, BarChart3, TrendingUp, Zap, DollarSign, CheckCircle2, Target } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useOrganization } from '../lib/context';
import { motion } from 'framer-motion';
import { withTimeout } from '../lib/auth';
import { organizationalAnalyticsAPI, mapOverviewToMetricCards, mapCallCompletionChart, mapDailyActivityChart } from '../services/organizationalAnalyticsApi';

const COLORS = ['#10B981', '#EF4444'];

interface MetricCardsData {
  totalCalls: { value: number; label: string; color: string; icon: string; };
  activeCampaigns: { value: number; label: string; color: string; icon: string; };
  avgDuration: { value: string; label: string; color: string; icon: string; };
  aiAgents: { value: string; label: string; color: string; icon: string; };
}

interface ChartData {
  successful: number;
  failed: number;
  percentage: number;
  chartData: Array<{ name: string; value: number; color: string; }>;
}

interface DailyActivityData {
  date: string;
  total_calls: number;
  successful_calls: number;
  displayDate: string;
}

interface AnalyticsData {
  metricCards: MetricCardsData;
  chartData: ChartData;
  dailyActivity: DailyActivityData[];
  lastUpdated: Date;
}

export function ReportingDashboard() {
  const { organization } = useOrganization();
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState('7days');
  const [refreshing, setRefreshing] = useState(false);
  const [lastFetchTime, setLastFetchTime] = useState<Date | null>(null);

  const fetchAnalyticsData = useCallback(async (showLoader = true) => {
    if (!organization?.id) {
      console.log('[ReportingDashboard] No organization ID available');
      return;
    }

    try {
      if (showLoader) {
        setLoading(true);
      }
      setError(null);
      
      console.log('[ReportingDashboard] Fetching analytics data for org:', organization.id);

      // Fetch comprehensive analytics data
      const dashboardResponse = await organizationalAnalyticsAPI.getOrganizationAnalyticsDashboard(dateRange);
      
      if (dashboardResponse.success && dashboardResponse.data) {
        // Transform data for UI components
        const transformedData: AnalyticsData = {
          metricCards: mapOverviewToMetricCards(dashboardResponse),
          chartData: mapCallCompletionChart(dashboardResponse),
          dailyActivity: mapDailyActivityChart(dashboardResponse),
          lastUpdated: new Date()
        };
        
        setAnalyticsData(transformedData);
        console.log('[ReportingDashboard] Analytics data loaded successfully');
      } else {
        throw new Error('Invalid analytics response format');
      }

      setLastFetchTime(new Date());
    } catch (error) {
      console.error('[ReportingDashboard] Error fetching analytics data:', error);
      
      // Fallback to demo data structure
      const fallbackData: AnalyticsData = {
        metricCards: {
          totalCalls: { value: 36, label: 'Total Calls', color: 'from-blue-500 to-blue-600', icon: 'Phone' },
          activeCampaigns: { value: 3, label: 'Active Campaigns', color: 'from-emerald-500 to-emerald-600', icon: 'Activity' },
          avgDuration: { value: '2:05', label: 'Avg. Duration', color: 'from-purple-500 to-purple-600', icon: 'Clock' },
          aiAgents: { value: '5/8', label: 'AI Agents', color: 'from-amber-500 to-amber-600', icon: 'Bot' }
        },
        chartData: {
          successful: 28,
          failed: 8,
          percentage: 77.8,
          chartData: [
            { name: 'Successful', value: 28, color: '#10B981' },
            { name: 'Failed', value: 8, color: '#EF4444' }
          ]
        },
        dailyActivity: [
          { date: '2024-01-01', total_calls: 5, successful_calls: 4, displayDate: 'Jan 1' },
          { date: '2024-01-02', total_calls: 8, successful_calls: 7, displayDate: 'Jan 2' },
          { date: '2024-01-03', total_calls: 6, successful_calls: 5, displayDate: 'Jan 3' },
          { date: '2024-01-04', total_calls: 12, successful_calls: 9, displayDate: 'Jan 4' },
          { date: '2024-01-05', total_calls: 5, successful_calls: 3, displayDate: 'Jan 5' }
        ],
        lastUpdated: new Date()
      };
      setAnalyticsData(fallbackData);
      setError('Failed to load live data. Using demo data. Please check your connection and refresh.');
    } finally {
      setLoading(false);
    }
  }, [organization?.id, dateRange]);


  // Initial data fetch
  useEffect(() => {
    if (organization?.id) {
      fetchAnalyticsData();
    }
  }, [organization?.id, dateRange, fetchAnalyticsData]);

  // Handle refresh button
  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchAnalyticsData(false);
    setTimeout(() => setRefreshing(false), 500);
  };

  // Get icon component from string name
  const getIconComponent = (iconName: string) => {
    const icons = {
      Phone,
      Activity, 
      Clock,
      Bot,
      Target,
      Users2,
      BarChart3
    };
    return icons[iconName] || Phone;
  };

  // Format duration from seconds to MM:SS
  const formatDuration = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  // Format currency
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  // Get status color for campaigns
  const getStatusColor = (status: string): string => {
    switch (status.toLowerCase()) {
      case 'active': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'paused': return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'completed': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'cancelled': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // Get health status color
  const getHealthStatusColor = (status: string): string => {
    switch (status) {
      case 'operational': return 'text-emerald-400';
      case 'warning': return 'text-amber-400';
      case 'error': return 'text-red-400';
      default: return 'text-slate-400';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-16 h-16 bg-gradient-to-br from-indigo-100 to-indigo-200 
                       rounded-2xl flex items-center justify-center mx-auto mb-4
                       shadow-[0_8px_24px_rgba(79,70,229,0.15)]">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
          </div>
          <p className="text-gray-600 font-medium">Loading analytics dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 lg:space-y-8">
      {/* Enhanced Header */}
      <div className="bg-gradient-to-br from-slate-800/50 via-blue-900/20 to-indigo-900/30 
                    rounded-lg sm:rounded-xl lg:rounded-2xl border border-slate-700/50 sm:border-2 p-4 sm:p-6 lg:p-8 
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)] sm:shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                    hover:shadow-[0_12px_32px_rgba(59,130,246,0.2)] sm:hover:shadow-[0_16px_48px_rgba(59,130,246,0.3)]
                    transition-all duration-300">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 sm:mb-6 lg:mb-8 gap-3 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4 lg:gap-6">
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 lg:w-16 lg:h-16 bg-gradient-to-br from-blue-500 to-indigo-600 
                           rounded-lg sm:rounded-xl lg:rounded-2xl flex items-center justify-center 
                           shadow-[0_6px_16px_rgba(59,130,246,0.2)] sm:shadow-[0_8px_24px_rgba(59,130,246,0.25)]">
                <BarChart3 className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-white" />
              </div>
              <div className="absolute -top-1 -right-1 w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 bg-blue-500 rounded-full 
                           flex items-center justify-center animate-pulse">
                <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-white rounded-full"></div>
              </div>
            </div>
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl lg:text-2xl font-bold text-white mb-0.5 sm:mb-1">System Analytics</h3>
              <p className="text-xs sm:text-sm lg:text-base text-slate-300 font-medium truncate">
                <span className="hidden sm:inline">{organization?.name || 'Organization'} • </span>
                <span className="sm:hidden">{organization?.name || 'Org'}</span>
                <span className="hidden lg:inline">Performance Metrics</span>
                <span className="lg:hidden">Metrics</span>
              </p>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 lg:gap-4 w-full sm:w-auto">
            {lastFetchTime && (
              <div className="hidden sm:flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 lg:px-4 py-1 sm:py-1.5 lg:py-2 bg-blue-500/20 border border-blue-400/50 
                            rounded-full text-blue-400 text-xs sm:text-sm font-medium">
                <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-blue-400 rounded-full animate-pulse" />
                <span className="hidden sm:inline">Live Data</span>
                <span className="sm:hidden">Live</span>
              </div>
            )}
            <div className="relative flex-1 sm:flex-initial">
              <Filter className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400" />
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="w-full sm:w-auto pl-8 sm:pl-10 pr-2 sm:pr-4 py-1.5 sm:py-2 border border-slate-600/50 rounded-lg sm:rounded-xl 
                         focus:ring-2 focus:ring-blue-400/20 focus:border-blue-400
                         bg-slate-700/50 backdrop-blur-sm font-medium text-xs sm:text-sm lg:text-base text-white
                         shadow-sm hover:border-slate-500/60 transition-all duration-200"
              >
                <option value="7days">7 Days</option>
                <option value="30days">30 Days</option>
                <option value="3months">3 Months</option>
                <option value="ytd">YTD</option>
              </select>
            </div>
            <motion.button
              onClick={handleRefresh}
              disabled={refreshing}
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.95 }}
              className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 lg:px-5 py-1.5 sm:py-2 text-slate-300 bg-slate-700/50 
                       hover:bg-slate-600/50 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                       rounded-lg sm:rounded-xl transition-all duration-200 shadow-sm hover:shadow-md
                       transform hover:-translate-y-0.5 backdrop-blur-sm text-xs sm:text-sm lg:text-base font-medium"
            >
              <RefreshCcw className={`w-4 h-4 sm:w-5 sm:h-5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </motion.button>
          </div>
        </div>

        {/* KPI Stats Cards - Updated with Analytics Data */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
          {analyticsData && Object.entries(analyticsData.metricCards).map(([key, metric]) => {
            const IconComponent = getIconComponent(metric.icon);
            
            return (
              <div key={key} className="p-3 sm:p-4 lg:p-6 bg-slate-800/50 backdrop-blur-xl rounded-lg sm:rounded-xl lg:rounded-2xl border border-slate-700/50 shadow-sm">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 lg:gap-4">
                  <div className={`w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-gradient-to-br ${metric.color.replace('from-', 'from-').replace('to-', 'to-').replace('-500', '-100').replace('-600', '-200')}
                               rounded-md sm:rounded-lg lg:rounded-xl flex items-center justify-center shadow-sm flex-shrink-0`}>
                    <IconComponent className={`w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 ${metric.color.includes('blue') ? 'text-blue-600' : 
                      metric.color.includes('emerald') ? 'text-emerald-600' :
                      metric.color.includes('purple') ? 'text-purple-600' : 'text-amber-600'}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-xs lg:text-sm font-medium text-slate-400 mb-0.5 sm:mb-1 truncate">{metric.label}</p>
                    <p className="text-lg sm:text-xl lg:text-3xl font-bold text-cyan-400">
                      {metric.value}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 lg:gap-6">
        {/* Call Completion Rate Donut Chart */}
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-lg sm:rounded-xl lg:rounded-2xl border border-slate-700/50 p-3 sm:p-4 lg:p-6 
                      shadow-[0_6px_16px_rgba(0,0,0,0.2)] sm:shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                      hover:shadow-[0_8px_20px_rgba(59,130,246,0.15)] sm:hover:shadow-[0_12px_32px_rgba(59,130,246,0.2)] transition-all duration-300">
          <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 mb-3 sm:mb-4 lg:mb-6">
            <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-gradient-to-br from-blue-100 to-blue-200 
                         rounded-md sm:rounded-lg lg:rounded-xl flex items-center justify-center shadow-sm">
              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 text-blue-600" />
            </div>
            <h3 className="text-sm sm:text-base lg:text-lg font-semibold text-white">Call Completion Rate</h3>
          </div>
          <div className="h-48 sm:h-64 lg:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analyticsData?.chartData?.chartData || []}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  fill="#8884d8"
                  paddingAngle={5}
                  dataKey="value"
                >
                  {(analyticsData?.chartData?.chartData || []).map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip 
                  formatter={(value, name) => [value, name]}
                  labelStyle={{ color: '#334155' }}
                />
                <Legend 
                  verticalAlign="bottom" 
                  height={36}
                  wrapperStyle={{ color: '#64748b' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Daily Activity Line Chart */}
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-lg sm:rounded-xl lg:rounded-2xl border border-slate-700/50 p-3 sm:p-4 lg:p-6
                      shadow-[0_6px_16px_rgba(0,0,0,0.2)] sm:shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                      hover:shadow-[0_8px_20px_rgba(59,130,246,0.15)] sm:hover:shadow-[0_12px_32px_rgba(59,130,246,0.2)] transition-all duration-300">
          <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 mb-3 sm:mb-4 lg:mb-6">
            <div className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 bg-gradient-to-br from-emerald-100 to-emerald-200 
                         rounded-md sm:rounded-lg lg:rounded-xl flex items-center justify-center shadow-sm">
              <Activity className="w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 text-emerald-600" />
            </div>
            <h3 className="text-sm sm:text-base lg:text-lg font-semibold text-white">Daily Activity</h3>
          </div>
          <div className="h-48 sm:h-64 lg:h-80">
            {analyticsData?.dailyActivity?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analyticsData.dailyActivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis 
                    dataKey="displayDate" 
                    stroke="#9CA3AF"
                    fontSize={12}
                  />
                  <YAxis stroke="#9CA3AF" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                    labelStyle={{ color: '#E5E7EB' }}
                    labelFormatter={(label) => label}
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="total_calls" 
                    stroke="#6366F1" 
                    strokeWidth={3}
                    dot={{ fill: '#6366F1', strokeWidth: 2, r: 4 }}
                    name="Total Calls"
                  />
                  <Line 
                    type="monotone" 
                    dataKey="successful_calls" 
                    stroke="#10B981" 
                    strokeWidth={3}
                    dot={{ fill: '#10B981', strokeWidth: 2, r: 4 }}
                    name="Successful Calls"
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400">
                No daily activity data available
              </div>
            )}
          </div>
        </div>
      </div>

      {/* System Health Status Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6
                      shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                      hover:shadow-[0_12px_32px_rgba(59,130,246,0.2)] transition-all duration-300">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-gradient-to-br from-purple-100 to-purple-200 
                         rounded-xl flex items-center justify-center shadow-sm">
              <Building2 className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">System Health</h3>
              <p className="text-sm text-slate-400">System health</p>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-bold mb-2 text-emerald-400">
              Operational
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <div className="w-3 h-3 rounded-full bg-emerald-500"></div>
              <span>All systems operational</span>
            </div>
          </div>
        </div>
        
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6
                      shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                      hover:shadow-[0_12px_32px_rgba(59,130,246,0.2)] transition-all duration-300">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-blue-200 
                         rounded-xl flex items-center justify-center shadow-sm">
              <Target className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">Completion Rate</h3>
              <p className="text-sm text-slate-400">Overall success metrics</p>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-bold text-white mb-2">
              {analyticsData?.chartData?.percentage?.toFixed(1) || '0.0'}%
            </div>
            <div className="w-full bg-slate-700/50 rounded-full h-3 overflow-hidden shadow-inner border border-slate-600/30 mb-2">
              <div 
                className="h-full bg-gradient-to-r from-emerald-500 to-emerald-600 rounded-full shadow-sm transition-all duration-500"
                style={{ width: `${analyticsData?.chartData?.percentage || 0}%` }}
              />
            </div>
            <div className="text-sm text-slate-400">
              {analyticsData?.chartData?.successful || 0} successful / {(analyticsData?.chartData?.successful || 0) + (analyticsData?.chartData?.failed || 0)} total
            </div>
          </div>
        </div>
        
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6
                      shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                      hover:shadow-[0_12px_32px_rgba(59,130,246,0.2)] transition-all duration-300">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-gradient-to-br from-amber-100 to-amber-200 
                         rounded-xl flex items-center justify-center shadow-sm">
              <BarChart3 className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">Data Quality</h3>
              <p className="text-sm text-slate-400">Analytics accuracy</p>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-bold text-white mb-2">
              Real-time
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse"></div>
              <span>Live organizational data</span>
            </div>
          </div>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 p-6 bg-red-500/20 border border-red-400/50
                   text-red-300 rounded-2xl backdrop-blur-sm shadow-lg"
        >
          <AlertCircle className="w-6 h-6 flex-shrink-0" />
          <p className="text-base font-medium">{error}</p>
          <motion.button
            onClick={handleRefresh}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="ml-auto px-4 py-2 bg-red-500/30 hover:bg-red-500/40 text-red-200 
                     rounded-lg transition-colors font-medium"
          >
            Retry
          </motion.button>
        </motion.div>
      )}

      {/* Last Update Indicator */}
      {lastFetchTime && !loading && (
        <div className="text-center">
          <span className="text-sm text-slate-500">
            Analytics last updated: {lastFetchTime.toLocaleTimeString()}
          </span>
        </div>
      )}
    </div>
  );
}