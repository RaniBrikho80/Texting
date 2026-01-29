import React, { useState, useEffect, useCallback } from 'react';
import { Phone, Activity, Clock, FileText, Bot, Users2, AlertCircle, Loader2, Calendar, Filter, Building2, RefreshCcw, BarChart3, TrendingUp, Zap, DollarSign, CheckCircle2, Target } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useOrganization } from '../lib/context';
import { motion } from 'framer-motion';
import { withTimeout } from '../lib/auth';
import { organizationalAnalyticsAPI, mapOverviewToMetricCards, mapCallCompletionChart, mapDailyActivityChart } from '../services/organizationalAnalyticsApi';
import { ReportsSkeleton } from './ReportsSkeleton';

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
  const [dateRange, setDateRange] = useState('30days');
  const [refreshing, setRefreshing] = useState(false);
  const [lastFetchTime, setLastFetchTime] = useState<Date | null>(null);
  const [showContent, setShowContent] = useState(false);

  const fetchAnalyticsData = useCallback(async (showLoader = true) => {
    if (!organization?.id) {
      console.log('[ReportingDashboard] No organization ID available');
      return;
    }

    try {
      setShowContent(false); // Reset for fresh animation on every load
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
      
      // Trigger content fade-in after data is set
      setTimeout(() => setShowContent(true), 50);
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
      
      // Trigger content fade-in even for fallback data
      setTimeout(() => setShowContent(true), 50);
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
    return <ReportsSkeleton />;
  }

  // Animation variants for progressive loading
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate={showContent ? "visible" : "hidden"}
      className="space-y-4 sm:space-y-6 lg:space-y-8">
      {/* Header */}
      <motion.div 
        variants={itemVariants}
        className="admin-card rounded-xl border admin-border p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 sm:mb-6 lg:mb-8 gap-3 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4 lg:gap-6">
            <div className="flex-shrink-0">
              <div className="w-12 h-12 admin-muted rounded-lg flex items-center justify-center">
                <BarChart3 className="w-6 h-6 text-slate-900 dark:text-white" />
              </div>
            </div>
            <div className="min-w-0">
              <h3 className="text-3xl font-bold text-slate-900 dark:text-white">System Analytics</h3>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 lg:gap-4 w-full sm:w-auto">
            {lastFetchTime && (
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 admin-muted border admin-border 
                            rounded-lg text-slate-700 dark:text-slate-300 text-sm">
                <div className="w-2 h-2 bg-emerald-400 rounded-full" />
                <span>Live Data</span>
              </div>
            )}
            <div className="relative flex-1 sm:flex-initial">
              <Filter className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-600 dark:text-slate-400" />
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="w-full sm:w-auto pl-10 pr-4 py-2 border admin-border rounded-lg 
                         focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500
                         admin-muted text-sm text-slate-900 dark:text-white
                         hover:border-slate-400 dark:hover:border-slate-500 transition-colors duration-200"
              >
                <option value="7days">7 Days</option>
                <option value="30days">30 Days</option>
                <option value="3months">3 Months</option>
                <option value="ytd">YTD</option>
              </select>
            </div>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 px-4 py-2 text-slate-700 dark:text-slate-300 admin-muted 
                       hover:bg-slate-200 dark:hover:bg-slate-600 hover:text-slate-900 dark:hover:text-white border admin-border 
                       rounded-lg transition-colors duration-200 text-sm"
            >
              <RefreshCcw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* KPI Stats Cards - Updated with Analytics Data */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
          {analyticsData && Object.entries(analyticsData.metricCards)
            .filter(([key]) => key !== 'aiAgents') // Exclude AI Agents card
            .map(([key, metric], index) => {
            const IconComponent = getIconComponent(metric.icon);
            
            return (
              <motion.div 
                key={key}
                variants={itemVariants}
                transition={{ delay: index * 0.05 }}
                className="p-4 admin-card rounded-xl border admin-border">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 admin-muted rounded-lg flex items-center justify-center flex-shrink-0">
                    <IconComponent className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">{metric.label}</p>
                    <p className="text-xl font-semibold text-slate-900 dark:text-white">
                      {metric.value}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 lg:gap-6">
        {/* Call Completion Rate Donut Chart */}
        <motion.div 
          variants={itemVariants}
          className="admin-card rounded-xl border admin-border p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 admin-muted rounded-lg flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-slate-700 dark:text-slate-300" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Call Completion Rate</h3>
          </div>
          <div className="h-48 sm:h-64 lg:h-80">
            {analyticsData?.chartData?.chartData?.some((item: any) => item.value > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analyticsData.chartData.chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    fill="#8884d8"
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {analyticsData.chartData.chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value, name) => [value, name]}
                    contentStyle={{ backgroundColor: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '8px' }}
                    labelStyle={{ color: 'var(--text-primary)' }}
                  />
                  <Legend 
                    verticalAlign="bottom" 
                    height={36}
                    wrapperStyle={{ color: 'var(--text-secondary)' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-600 dark:text-slate-400">
                No call completion data available
              </div>
            )}
          </div>
        </motion.div>

        {/* Daily Activity Line Chart */}
        <motion.div 
          variants={itemVariants}
          className="admin-card rounded-xl border admin-border p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 admin-muted rounded-lg flex items-center justify-center">
              <Activity className="w-5 h-5 text-slate-700 dark:text-slate-300" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Daily Activity</h3>
          </div>
          <div className="h-48 sm:h-64 lg:h-80">
            {analyticsData?.dailyActivity?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analyticsData.dailyActivity}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" stroke="currentColor" />
                  <XAxis 
                    dataKey="displayDate" 
                    className="text-slate-600 dark:text-slate-400"
                    stroke="currentColor"
                    fontSize={12}
                  />
                  <YAxis className="text-slate-600 dark:text-slate-400" stroke="currentColor" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '8px' }}
                    labelStyle={{ color: 'var(--text-primary)' }}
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
              <div className="h-full flex items-center justify-center text-slate-600 dark:text-slate-400">
                No daily activity data available
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* System Health Status Card - Centered */}
      <div className="flex justify-center">
        <motion.div 
          variants={itemVariants}
          className="admin-card rounded-xl border admin-border p-6 w-full max-w-md">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 admin-muted rounded-lg flex items-center justify-center">
              <Building2 className="w-6 h-6 text-slate-700 dark:text-slate-300" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">System Health</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">System health</p>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-semibold mb-2 text-slate-900 dark:text-white">
              Operational
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <div className="w-3 h-3 rounded-full bg-emerald-500"></div>
              <span>All systems operational</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="flex items-center gap-3 p-4 bg-red-100 dark:bg-red-900/20 border border-red-300 dark:border-red-800/50
                        text-red-700 dark:text-red-300 rounded-xl">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
          <button
            onClick={handleRefresh}
            className="ml-auto px-4 py-2 bg-red-200 dark:bg-red-900/30 hover:bg-red-300 dark:hover:bg-red-900/40 text-red-800 dark:text-red-200 
                     rounded-lg transition-colors text-sm"
          >
            Retry
          </button>
        </div>
      )}

      {/* Last Update Indicator */}
      {lastFetchTime && !loading && (
        <div className="text-center">
          <span className="text-sm text-slate-500 dark:text-slate-500">
            Analytics last updated: {lastFetchTime.toLocaleTimeString()}
          </span>
        </div>
      )}
    </motion.div>
  );
}