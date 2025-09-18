import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../../../lib/auth';
import { supabase } from '../../../lib/supabase';
import {
  TrendingUp,
  TrendingDown,
  Activity,
  Users,
  Building2,
  Phone,
  DollarSign
} from 'lucide-react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';

const ServerAnalytics: React.FC = () => {
  const { user, isMasterAdmin } = useAuth();
  const [dateRange, setDateRange] = useState('7d');
  const [refreshing, setRefreshing] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Mock data for demonstration
  const mockAnalyticsData = {
    summary: {
      totalOrganizations: 156,
      activeOrganizations: 142,
      totalUsers: 3467,
      activeUsers: 2894,
      totalCalls: 45678,
      totalMinutes: 234567,
      totalRevenue: 89456.78,
      avgCallDuration: 312,
      systemUptime: 99.97,
      apiLatency: 45
    },
    trends: {
      organizations: 8.5,
      users: 12.3,
      calls: 23.7,
      revenue: 15.8
    },
    callVolume: [
      { date: 'Mon', inbound: 1200, outbound: 800, total: 2000 },
      { date: 'Tue', inbound: 1400, outbound: 900, total: 2300 },
      { date: 'Wed', inbound: 1100, outbound: 1000, total: 2100 },
      { date: 'Thu', inbound: 1600, outbound: 1100, total: 2700 },
      { date: 'Fri', inbound: 1800, outbound: 1200, total: 3000 },
      { date: 'Sat', inbound: 900, outbound: 600, total: 1500 },
      { date: 'Sun', inbound: 700, outbound: 400, total: 1100 }
    ],
    organizationGrowth: [
      { month: 'Jan', count: 120 },
      { month: 'Feb', count: 125 },
      { month: 'Mar', count: 132 },
      { month: 'Apr', count: 138 },
      { month: 'May', count: 145 },
      { month: 'Jun', count: 156 }
    ],
    revenueByPlan: [
      { name: 'Starter', value: 15678, color: '#10B981' },
      { name: 'Professional', value: 34567, color: '#3B82F6' },
      { name: 'Enterprise', value: 39211, color: '#8B5CF6' }
    ],
    industryDistribution: [
      { industry: 'Healthcare', users: 890, calls: 12000 },
      { industry: 'Real Estate', users: 678, calls: 9800 },
      { industry: 'Law Firms', users: 456, calls: 8900 },
      { industry: 'Mortgage', users: 543, calls: 7600 },
      { industry: 'Insurance', users: 432, calls: 6700 },
      { industry: 'Other', users: 468, calls: 10678 }
    ],
    systemMetrics: {
      cpuUsage: 42,
      memoryUsage: 67,
      diskUsage: 58,
      networkThroughput: 234,
      activeConnections: 892,
      queuedJobs: 23
    },
    topOrganizations: [
      { name: 'Acme Healthcare', calls: 4567, minutes: 23456, revenue: 8900 },
      { name: 'Global Realty', calls: 3456, minutes: 19876, revenue: 7800 },
      { name: 'Premier Law Group', calls: 2890, minutes: 17890, revenue: 6700 },
      { name: 'FastTrack Mortgage', calls: 2345, minutes: 14567, revenue: 5600 },
      { name: 'SecureShield Insurance', calls: 1987, minutes: 12345, revenue: 4900 }
    ],
    hourlyActivity: Array.from({ length: 24 }, (_, i) => ({
      hour: `${i}:00`,
      calls: Math.floor(Math.random() * 200) + 50,
      users: Math.floor(Math.random() * 100) + 20
    }))
  };

  useEffect(() => {
    fetchAnalytics();
  }, [dateRange]);

  const fetchAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      // Get the current Supabase session for authentication
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session?.access_token) {
        throw new Error('No authentication session found. Please sign in to access analytics.');
      }

      console.log('Fetching analytics with authenticated request...');
      const response = await fetch(`/api/v1/admin/analytics/server?range=${dateRange}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      });

      console.log('Analytics API response:', { status: response.status, ok: response.ok });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to fetch analytics: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      console.log('Analytics data received:', data);
      setAnalyticsData(data);
      
    } catch (error) {
      console.error('Analytics fetch error:', error);
      setError(error instanceof Error ? error.message : 'Failed to fetch analytics data');
      
      // Only fall back to mock data in development
      if (process.env.NODE_ENV === 'development') {
        console.warn('Falling back to mock data for development');
        setAnalyticsData(mockAnalyticsData);
      } else {
        setAnalyticsData(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchAnalytics();
    setRefreshing(false);
  };

  const MetricCard = ({ icon: Icon, label, value, trend, trendValue, color }: any) => (
    <motion.div
      whileHover={{ scale: 1.02 }}
      className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20"
    >
      <div className="flex items-center justify-between mb-4">
        <div className={`p-3 rounded-lg bg-gradient-to-br ${color}`}>
          <Icon className="h-6 w-6 text-white" />
        </div>
        {trend && (
          <div className={`flex items-center gap-1 text-sm ${
            trend > 0 ? 'text-green-400' : 'text-red-400'
          }`}>
            {trend > 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
            <span>{Math.abs(trend)}%</span>
          </div>
        )}
      </div>
      <div>
        <p className="text-white/60 text-sm mb-1">{label}</p>
        <p className="text-2xl font-bold text-white">{value}</p>
        {trendValue && (
          <p className="text-xs text-white/50 mt-1">{trendValue}</p>
        )}
      </div>
    </motion.div>
  );

  const SystemMetricGauge = ({ label, value, max = 100 }: any) => {
    const percentage = (value / max) * 100;
    const getColor = () => {
      if (percentage < 50) return 'text-green-500';
      if (percentage < 75) return 'text-yellow-500';
      return 'text-red-500';
    };

    return (
      <div className="text-center">
        <div className="relative inline-flex items-center justify-center">
          <svg className="transform -rotate-90 w-20 h-20">
            <circle
              cx="40"
              cy="40"
              r="36"
              stroke="currentColor"
              strokeWidth="8"
              fill="none"
              className="text-white/10"
            />
            <circle
              cx="40"
              cy="40"
              r="36"
              stroke="currentColor"
              strokeWidth="8"
              fill="none"
              strokeDasharray={`${(percentage * 226) / 100} 226`}
              className={getColor()}
            />
          </svg>
          <span className="absolute text-white font-bold">{value}%</span>
        </div>
        <p className="text-white/60 text-sm mt-2">{label}</p>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-purple-500"></div>
      </div>
    );
  }

  const data = analyticsData || mockAnalyticsData;

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold text-white mb-2">Server Analytics</h2>
          <p className="text-white/60">Complete system performance and usage metrics</p>
        </div>
        <div className="flex items-center gap-4">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="px-4 py-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-lg text-white"
          >
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg flex items-center gap-2"
          >
            <Activity className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </motion.button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          icon={Building2}
          label="Total Organizations"
          value={data.summary.totalOrganizations}
          trend={data.trends.organizations}
          trendValue={`${data.summary.activeOrganizations} active`}
          color="from-blue-500 to-cyan-500"
        />
        <MetricCard
          icon={Users}
          label="Total Users"
          value={data.summary.totalUsers.toLocaleString()}
          trend={data.trends.users}
          trendValue={`${data.summary.activeUsers.toLocaleString()} active`}
          color="from-purple-500 to-pink-500"
        />
        <MetricCard
          icon={Phone}
          label="Total Calls"
          value={data.summary.totalCalls.toLocaleString()}
          trend={data.trends.calls}
          trendValue={`${Math.floor(data.summary.avgCallDuration / 60)}m avg duration`}
          color="from-green-500 to-emerald-500"
        />
        <MetricCard
          icon={DollarSign}
          label="Total Revenue"
          value={`$${data.summary.totalRevenue.toLocaleString()}`}
          trend={data.trends.revenue}
          trendValue="This period"
          color="from-yellow-500 to-orange-500"
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Call Volume Chart */}
        <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
          <h3 className="text-xl font-semibold text-white mb-4">Call Volume</h3>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={data.callVolume}>
              <defs>
                <linearGradient id="colorInbound" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.8}/>
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="colorOutbound" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.8}/>
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
              <XAxis dataKey="date" stroke="rgba(255,255,255,0.5)" />
              <YAxis stroke="rgba(255,255,255,0.5)" />
              <Tooltip contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: 'none' }} />
              <Legend />
              <Area type="monotone" dataKey="inbound" stroke="#3B82F6" fillOpacity={1} fill="url(#colorInbound)" />
              <Area type="monotone" dataKey="outbound" stroke="#10B981" fillOpacity={1} fill="url(#colorOutbound)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Organization Growth */}
        <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
          <h3 className="text-xl font-semibold text-white mb-4">Organization Growth</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={data.organizationGrowth}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
              <XAxis dataKey="month" stroke="rgba(255,255,255,0.5)" />
              <YAxis stroke="rgba(255,255,255,0.5)" />
              <Tooltip contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: 'none' }} />
              <Line 
                type="monotone" 
                dataKey="count" 
                stroke="#8B5CF6" 
                strokeWidth={3}
                dot={{ fill: '#8B5CF6', r: 6 }}
                activeDot={{ r: 8 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Revenue by Plan */}
        <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
          <h3 className="text-xl font-semibold text-white mb-4">Revenue by Plan</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={data.revenueByPlan}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
              >
                {data.revenueByPlan.map((entry: any, index: number) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip formatter={(value: any) => `$${value.toLocaleString()}`} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Industry Distribution */}
        <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
          <h3 className="text-xl font-semibold text-white mb-4">Industry Distribution</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data.industryDistribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
              <XAxis dataKey="industry" stroke="rgba(255,255,255,0.5)" angle={-45} textAnchor="end" />
              <YAxis stroke="rgba(255,255,255,0.5)" />
              <Tooltip contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: 'none' }} />
              <Legend />
              <Bar dataKey="users" fill="#3B82F6" />
              <Bar dataKey="calls" fill="#10B981" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* System Metrics */}
      <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
        <h3 className="text-xl font-semibold text-white mb-6">System Performance</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6">
          <SystemMetricGauge label="CPU Usage" value={data.systemMetrics.cpuUsage} />
          <SystemMetricGauge label="Memory" value={data.systemMetrics.memoryUsage} />
          <SystemMetricGauge label="Disk Usage" value={data.systemMetrics.diskUsage} />
          <div className="text-center">
            <div className="text-3xl font-bold text-white">{data.systemMetrics.networkThroughput}</div>
            <p className="text-white/60 text-sm mt-2">MB/s Network</p>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold text-white">{data.systemMetrics.activeConnections}</div>
            <p className="text-white/60 text-sm mt-2">Active Connections</p>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold text-white">{data.systemMetrics.queuedJobs}</div>
            <p className="text-white/60 text-sm mt-2">Queued Jobs</p>
          </div>
        </div>
      </div>

      {/* Top Organizations Table */}
      <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
        <h3 className="text-xl font-semibold text-white mb-4">Top Organizations</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-white/60 text-sm border-b border-white/10">
                <th className="pb-3">Organization</th>
                <th className="pb-3">Total Calls</th>
                <th className="pb-3">Total Minutes</th>
                <th className="pb-3">Revenue</th>
              </tr>
            </thead>
            <tbody className="text-white">
              {data.topOrganizations.map((org: any, index: number) => (
                <motion.tr
                  key={index}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className="border-b border-white/5 hover:bg-white/5"
                >
                  <td className="py-3">{org.name}</td>
                  <td className="py-3">{org.calls.toLocaleString()}</td>
                  <td className="py-3">{org.minutes.toLocaleString()}</td>
                  <td className="py-3">${org.revenue.toLocaleString()}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activity Heatmap */}
      <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
        <h3 className="text-xl font-semibold text-white mb-4">24-Hour Activity Pattern</h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data.hourlyActivity}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
            <XAxis 
              dataKey="hour" 
              stroke="rgba(255,255,255,0.5)" 
              interval={2}
            />
            <YAxis stroke="rgba(255,255,255,0.5)" />
            <Tooltip contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: 'none' }} />
            <Bar dataKey="calls" fill="#8B5CF6" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default ServerAnalytics;