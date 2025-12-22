import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { 
  Building2, Users, Phone, TrendingUp, Activity, DollarSign, 
  CheckCircle, AlertCircle, Clock, Globe
} from 'lucide-react';

interface SystemMetrics {
  totalOrganizations: number;
  activeOrganizations: number;
  totalUsers: number;
  activeUsers: number;
  totalCalls: number;
  callsToday: number;
  totalRevenue: number;
  monthlyRecurringRevenue: number;
  monthlyTopUpRevenue: number;
  monthlyRevenue: number;
  serverStatus: 'healthy' | 'warning' | 'critical';
  databaseStatus: 'healthy' | 'warning' | 'critical';
  apiResponseTime: number;
  errorRate: number;
  recentActivity?: Array<{
    type: string;
    message: string;
    timestamp: string;
    color: string;
  }>;
  trends?: {
    organizations: number;
    users: number;
    calls: number;
    revenue: number;
  };
}

const SystemOverview: React.FC = () => {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSystemMetrics();
    const interval = setInterval(fetchSystemMetrics, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const fetchSystemMetrics = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/system-metrics`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('[SystemOverview] Metrics fetched:', data);
        setMetrics(data);
      } else {
        console.error('[SystemOverview] Failed to fetch metrics:', response.status);
      }
    } catch (error) {
      console.error('[SystemOverview] Failed to fetch system metrics:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatTimeAgo = (timestamp: string) => {
    const now = new Date();
    const then = new Date(timestamp);
    const diffMs = now.getTime() - then.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins === 1 ? '' : 's'} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
    return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
  };

  const MetricCard = ({ 
    title, 
    value, 
    subValue, 
    icon: Icon, 
    trend, 
    color = 'purple' 
  }: any) => (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50 p-6"
    >
      <div className="absolute top-0 right-0 w-32 h-32 opacity-10">
        <div className={`absolute inset-0 bg-gradient-to-br from-${color}-500 to-${color}-600 blur-3xl`} />
      </div>
      
      <div className="relative z-10">
        <div className="flex items-center justify-between mb-4">
          <div className={`p-3 rounded-xl bg-gradient-to-br from-${color}-500/20 to-${color}-600/20`}>
            <Icon className={`w-6 h-6 text-${color}-400`} />
          </div>
          {trend && (
            <div className={`flex items-center gap-1 text-sm ${trend > 0 ? 'text-green-400' : 'text-red-400'}`}>
              <TrendingUp className="w-4 h-4" />
              <span>{Math.abs(trend)}%</span>
            </div>
          )}
        </div>
        
        <div className="space-y-1">
          <p className="text-slate-400 text-sm">{title}</p>
          <p className="text-3xl font-bold text-white">{value}</p>
          {subValue && (
            <p className="text-sm text-slate-500">{subValue}</p>
          )}
        </div>
      </div>
    </motion.div>
  );

  const StatusIndicator = ({ status, label }: { status: string; label: string }) => {
    const getStatusColor = () => {
      switch (status) {
        case 'healthy': return 'text-green-400';
        case 'warning': return 'text-yellow-400';
        case 'critical': return 'text-red-400';
        default: return 'text-gray-400';
      }
    };

    const getStatusIcon = () => {
      switch (status) {
        case 'healthy': return <CheckCircle className="w-5 h-5" />;
        case 'warning': return <AlertCircle className="w-5 h-5" />;
        case 'critical': return <AlertCircle className="w-5 h-5" />;
        default: return <Clock className="w-5 h-5" />;
      }
    };

    return (
      <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-800/50 border border-slate-700/50">
        <div className={`${getStatusColor()}`}>
          {getStatusIcon()}
        </div>
        <div className="flex-1">
          <p className="text-sm text-slate-400">{label}</p>
          <p className={`text-sm font-semibold capitalize ${getStatusColor()}`}>
            {status}
          </p>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900/10 to-slate-900 p-6">
      {/* Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8"
      >
        <h1 className="text-4xl font-bold text-white mb-2">
          Master Admin Dashboard
        </h1>
        <p className="text-slate-400">
          System-wide overview and control center
        </p>
      </motion.div>

      {/* Main Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <MetricCard
          title="Total Organizations"
          value={metrics?.totalOrganizations || 0}
          subValue={`${metrics?.activeOrganizations || 0} active`}
          icon={Building2}
          trend={metrics?.trends?.organizations}
          color="purple"
        />
        <MetricCard
          title="Total Users"
          value={metrics?.totalUsers || 0}
          subValue={`${metrics?.activeUsers || 0} active today`}
          icon={Users}
          trend={metrics?.trends?.users}
          color="blue"
        />
        <MetricCard
          title="Total Calls"
          value={(metrics?.totalCalls || 0).toLocaleString()}
          subValue={`${(metrics?.callsToday || 0).toLocaleString()} today`}
          icon={Phone}
          trend={metrics?.trends?.calls}
          color="green"
        />
        <MetricCard
          title="Monthly Revenue"
          value={`$${(metrics?.monthlyRevenue || 0).toLocaleString()}`}
          subValue={`$${(metrics?.monthlyTopUpRevenue || 0).toLocaleString()} top-ups + $${(metrics?.monthlyRecurringRevenue || 0).toLocaleString()} subscriptions`}
          icon={DollarSign}
          trend={metrics?.trends?.revenue}
          color="yellow"
        />
      </div>

      {/* System Health */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8"
      >
        <div className="lg:col-span-2 rounded-2xl bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50 p-6">
          <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
            <Activity className="w-5 h-5 text-purple-400" />
            System Health
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <StatusIndicator 
              status={metrics?.serverStatus || 'healthy'} 
              label="Server Status" 
            />
            <StatusIndicator 
              status={metrics?.databaseStatus || 'healthy'} 
              label="Database Status" 
            />
            <div className="col-span-2 grid grid-cols-2 gap-4 pt-4 border-t border-slate-700/50">
              <div className="space-y-1">
                <p className="text-sm text-slate-400">API Response Time</p>
                <p className="text-2xl font-semibold text-white">
                  {metrics?.apiResponseTime || 0}ms
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-slate-400">Error Rate</p>
                <p className="text-2xl font-semibold text-white">
                  {metrics?.errorRate || 0}%
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-purple-800/20 to-purple-900/20 backdrop-blur-xl border border-purple-700/50 p-6">
          <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
            <Globe className="w-5 h-5 text-purple-400" />
            Quick Actions
          </h2>
          <div className="space-y-3">
            <button className="w-full px-4 py-3 text-left rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-600/50 text-white transition-all duration-200">
              Create Organization
            </button>
            <button className="w-full px-4 py-3 text-left rounded-xl bg-slate-700/20 hover:bg-slate-700/30 border border-slate-600/50 text-white transition-all duration-200">
              View All Organizations
            </button>
            <button className="w-full px-4 py-3 text-left rounded-xl bg-slate-700/20 hover:bg-slate-700/30 border border-slate-600/50 text-white transition-all duration-200">
              System Settings
            </button>
          </div>
        </div>
      </motion.div>

      {/* Activity Feed */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="rounded-2xl bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50 p-6"
      >
        <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
          <Clock className="w-5 h-5 text-purple-400" />
          Recent Activity
        </h2>
        <div className="space-y-3">
          {metrics?.recentActivity && metrics.recentActivity.length > 0 ? (
            metrics.recentActivity.map((activity, index) => (
              <div key={index} className="flex items-center gap-4 p-3 rounded-lg bg-slate-800/30">
                <div className={`w-2 h-2 rounded-full ${
                  activity.color === 'green' ? 'bg-green-400' :
                  activity.color === 'blue' ? 'bg-blue-400' :
                  activity.color === 'purple' ? 'bg-purple-400' :
                  'bg-slate-400'
                }`} />
                <p className="text-sm text-slate-300">
                  {activity.message}
                </p>
                <span className="text-xs text-slate-500 ml-auto">
                  {formatTimeAgo(activity.timestamp)}
                </span>
              </div>
            ))
          ) : (
            <div className="flex items-center gap-4 p-3 rounded-lg bg-slate-800/30">
              <div className="w-2 h-2 rounded-full bg-slate-400" />
              <p className="text-sm text-slate-400">
                No recent activity
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default SystemOverview;