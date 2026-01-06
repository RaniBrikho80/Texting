import { useState, useEffect } from 'react';
import { BarChart3, TrendingUp, MessageSquare, Send, CheckCircle, XCircle, Users, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';
import { textingApi } from '../../services/texting/textingApi';
import { format, subDays } from 'date-fns';
import { useOrganization } from '../../lib/context';

interface AnalyticsSummary {
  totalCampaigns: number;
  scheduledCampaigns: number;
  dripCampaigns: number;
  activeCampaigns: number;
  totalMessagesSent: number;
  totalMessagesReceived: number;
  deliveryRate: number | string;
  responseRate: number | string;
  failureRate: number | string;
  scheduledLeadsTotal: number;
  scheduledSentTotal: number;
  scheduledFailedTotal: number;
}

interface CampaignMetric {
  id: string;
  name: string;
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

interface Analytics {
  summary: AnalyticsSummary;
  campaigns: CampaignMetric[];
  dailyTrends: DailyTrend[];
  responseBreakdown: ResponseBreakdown;
  topPerformingCampaigns: { id: string; name: string; sent: number; totalLeads: number; completionRate: string; status: string; }[];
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

  console.log('[SMSAnalytics] Render:', { 
    orgId: organization?.id, 
    orgLoading, 
    loading, 
    hasAnalytics: !!analytics,
    error 
  });

  const fetchAnalytics = async () => {
    if (!organization?.id) {
      console.log('[SMSAnalytics] Waiting for organization to load...');
      return;
    }
    
    try {
      setLoading(true);
      setError(null);
      console.log('[SMSAnalytics] Fetching analytics for org:', organization.id);
      const data = await textingApi.analytics.get({
        start_date: dateRange.start,
        end_date: dateRange.end
      });
      console.log('[SMSAnalytics] Analytics data received:', data);
      setAnalytics(data.analytics);
    } catch (err: any) {
      const errorMessage = err.response?.data?.error || err.message || 'Failed to load analytics';
      console.error('[SMSAnalytics] Error fetching analytics:', errorMessage);
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (organization?.id && !orgLoading) {
      fetchAnalytics();
    }
  }, [dateRange, organization?.id, orgLoading]);

  const StatCard = ({ title, value, icon: Icon, color, subValue }: { 
    title: string; 
    value: string | number; 
    icon: any; 
    color: string;
    subValue?: string;
  }) => (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-5 ${color}`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-slate-400 text-sm font-medium">{title}</p>
          <p className="text-2xl font-bold text-white mt-1">{value}</p>
          {subValue && <p className="text-xs text-slate-500 mt-1">{subValue}</p>}
        </div>
        <div className={`p-2 rounded-lg bg-gradient-to-br ${color.includes('blue') ? 'from-blue-500/20 to-blue-600/20' : color.includes('green') ? 'from-green-500/20 to-green-600/20' : color.includes('red') ? 'from-red-500/20 to-red-600/20' : 'from-purple-500/20 to-purple-600/20'}`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
      </div>
    </motion.div>
  );

  if (orgLoading || !organization?.id) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-400" />
        <span className="ml-3 text-slate-400">Loading organization...</span>
      </div>
    );
  }

  if (loading && !analytics) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-400" />
        <span className="ml-3 text-slate-400">Loading analytics...</span>
      </div>
    );
  }

  if (error && !analytics) {
    return (
      <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-400">
        {error}
      </div>
    );
  }

  const summary = analytics?.summary;
  const trends = analytics?.dailyTrends || [];
  const responseBreakdown = analytics?.responseBreakdown;
  const campaigns = analytics?.campaigns || [];

  const maxTrendValue = Math.max(...trends.map(t => Math.max(t.sent, t.received)), 1);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-white">Campaign Analytics</h2>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateRange.start}
              onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
              className="bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={dateRange.end}
              onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
              className="bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            onClick={fetchAnalytics}
            disabled={loading}
            className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
          >
            <RefreshCw className={`w-5 h-5 text-white ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Messages Sent"
          value={summary?.totalMessagesSent?.toLocaleString() || '0'}
          icon={Send}
          color="text-blue-400"
        />
        <StatCard
          title="Messages Received"
          value={summary?.totalMessagesReceived?.toLocaleString() || '0'}
          icon={MessageSquare}
          color="text-purple-400"
        />
        <StatCard
          title="Delivery Rate"
          value={`${summary?.deliveryRate || 0}%`}
          icon={CheckCircle}
          color="text-green-400"
        />
        <StatCard
          title="Response Rate"
          value={`${summary?.responseRate || 0}%`}
          icon={TrendingUp}
          color="text-cyan-400"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <StatCard
          title="Active Campaigns"
          value={summary?.activeCampaigns || 0}
          icon={BarChart3}
          color="text-orange-400"
          subValue={`${summary?.totalCampaigns || 0} total`}
        />
        <StatCard
          title="Scheduled Leads"
          value={summary?.scheduledLeadsTotal?.toLocaleString() || '0'}
          icon={Users}
          color="text-indigo-400"
          subValue={`${summary?.scheduledSentTotal || 0} sent`}
        />
        <StatCard
          title="Failure Rate"
          value={`${summary?.failureRate || 0}%`}
          icon={XCircle}
          color="text-red-400"
          subValue={`${summary?.scheduledFailedTotal || 0} failed`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-5"
        >
          <h3 className="text-lg font-semibold text-white mb-4">Message Trends (Last 30 Days)</h3>
          <div className="h-48 flex items-end gap-1">
            {trends.slice(-30).map((day) => (
              <div key={day.date} className="flex-1 flex flex-col gap-1">
                <div
                  className="bg-blue-500/80 rounded-t transition-all"
                  style={{ height: `${(day.sent / maxTrendValue) * 100}%`, minHeight: day.sent > 0 ? '4px' : '0' }}
                  title={`Sent: ${day.sent}`}
                />
                <div
                  className="bg-green-500/80 rounded-b transition-all"
                  style={{ height: `${(day.received / maxTrendValue) * 100}%`, minHeight: day.received > 0 ? '4px' : '0' }}
                  title={`Received: ${day.received}`}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-center gap-6 mt-4">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-blue-500 rounded" />
              <span className="text-sm text-slate-400">Sent</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-green-500 rounded" />
              <span className="text-sm text-slate-400">Received</span>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-5"
        >
          <h3 className="text-lg font-semibold text-white mb-4">Response Classification</h3>
          <div className="space-y-3">
            {responseBreakdown && Object.entries({
              'Interested': { value: responseBreakdown.interested, color: 'bg-green-500' },
              'Not Interested': { value: responseBreakdown.notInterested, color: 'bg-red-500' },
              'Stop/Opt-out': { value: responseBreakdown.stop, color: 'bg-orange-500' },
              'Question': { value: responseBreakdown.question, color: 'bg-blue-500' },
              'Other': { value: responseBreakdown.other, color: 'bg-purple-500' },
              'No Response': { value: responseBreakdown.noResponse, color: 'bg-slate-500' }
            }).map(([label, { value, color }]) => {
              const total = Object.values(responseBreakdown).reduce((a, b) => a + b, 0) || 1;
              const percentage = ((value / total) * 100).toFixed(1);
              return (
                <div key={label} className="flex items-center gap-3">
                  <span className="text-sm text-slate-400 w-28">{label}</span>
                  <div className="flex-1 bg-slate-700 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-full ${color} transition-all duration-500`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <span className="text-sm text-slate-300 w-16 text-right">{value} ({percentage}%)</span>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-5"
      >
        <h3 className="text-lg font-semibold text-white mb-4">Recent Campaigns</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-slate-400 text-sm border-b border-slate-700">
                <th className="pb-3 font-medium">Campaign</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium text-right">Total</th>
                <th className="pb-3 font-medium text-right">Sent</th>
                <th className="pb-3 font-medium text-right">Failed</th>
                <th className="pb-3 font-medium text-right">Delivery</th>
                <th className="pb-3 font-medium text-right">Created</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No campaigns found
                  </td>
                </tr>
              ) : (
                campaigns.map((campaign) => (
                  <tr key={campaign.id} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                    <td className="py-3 text-white font-medium">{campaign.name}</td>
                    <td className="py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        campaign.status === 'running' ? 'bg-green-500/20 text-green-400' :
                        campaign.status === 'completed' ? 'bg-blue-500/20 text-blue-400' :
                        campaign.status === 'paused' ? 'bg-yellow-500/20 text-yellow-400' :
                        'bg-slate-500/20 text-slate-400'
                      }`}>
                        {campaign.status}
                      </span>
                    </td>
                    <td className="py-3 text-right text-slate-300">{campaign.totalLeads.toLocaleString()}</td>
                    <td className="py-3 text-right text-green-400">{campaign.sent.toLocaleString()}</td>
                    <td className="py-3 text-right text-red-400">{campaign.failed.toLocaleString()}</td>
                    <td className="py-3 text-right text-slate-300">{campaign.deliveryRate}%</td>
                    <td className="py-3 text-right text-slate-400 text-sm">
                      {format(new Date(campaign.createdAt), 'MMM d, yyyy')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}
