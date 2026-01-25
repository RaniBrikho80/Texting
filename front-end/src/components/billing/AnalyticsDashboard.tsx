import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  BarChart3, 
  TrendingUp, 
  Calendar, 
  Download, 
  Filter,
  Phone,
  Shield,
  Zap,
  Target,
  ChevronDown,
  RefreshCcw,
  Eye,
  AlertCircle,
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
import { UsageAnalyticsResponse } from '../../services/billingApi';

interface AnalyticsDashboardProps {
  analyticsData: UsageAnalyticsResponse['data'] | null;
  timeframe: 'week' | 'month' | 'quarter';
  onTimeframeChange: (timeframe: string) => void;
  onRefresh?: () => void;
  loading?: boolean;
}

const COLORS = ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#EF4444'];

export function AnalyticsDashboard({
  analyticsData,
  timeframe,
  onTimeframeChange,
  onRefresh,
  loading = false
}: AnalyticsDashboardProps) {
  const [activeChart, setActiveChart] = useState<'volume' | 'efficiency' | 'validation'>('volume');
  const [showExportMenu, setShowExportMenu] = useState(false);

  if (loading || !analyticsData) {
    return (
      <div className="billing-surface backdrop-blur-xl rounded-3xl border admin-border p-8
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)] h-96">
        <div className="animate-pulse space-y-6">
          <div className="flex items-center justify-between">
            <div className="h-8 billing-skeleton rounded w-48" />
            <div className="h-10 billing-skeleton rounded w-32" />
          </div>
          <div className="grid grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-3">
                <div className="h-8 billing-skeleton rounded w-16" />
                <div className="h-4 billing-skeleton rounded w-20" />
              </div>
            ))}
          </div>
          <div className="h-64 billing-skeleton rounded-xl" />
        </div>
      </div>
    );
  }

  const handleExport = (format: 'pdf' | 'csv') => {
    // Implementation for exporting analytics data
    const data = {
      summary: analyticsData.summary,
      timeframe,
      exportedAt: new Date().toISOString()
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `receptionist-analytics-${timeframe}-${new Date().toISOString().split('T')[0]}.${format}`;
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
    setShowExportMenu(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="billing-surface backdrop-blur-xl rounded-3xl border admin-border p-8
               shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-gradient-to-br from-cyan-500/20 to-blue-500/20 
                       rounded-xl flex items-center justify-center border border-cyan-400/30">
            <BarChart3 className="w-6 h-6 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Usage Analytics</h3>
            <p className="text-slate-400">Call performance and trends</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <select
            value={timeframe}
            onChange={(e) => onTimeframeChange(e.target.value)}
            className="px-4 py-2 billing-muted border admin-border rounded-xl
                     text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none
                     transition-all duration-300"
          >
            <option value="week">Last Week</option>
            <option value="month">Last Month</option>
            <option value="quarter">Last Quarter</option>
          </select>
          
          {onRefresh && (
            <motion.button
              onClick={onRefresh}
              whileHover={{ scale: 1.05, rotate: 180 }}
              whileTap={{ scale: 0.95 }}
              className="p-2 billing-muted border admin-border rounded-lg
                       text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:billing-skeleton
                       transition-all duration-300"
            >
              <RefreshCcw className="w-5 h-5" />
            </motion.button>
          )}
          
          {/* Export Menu */}
          <div className="relative">
            <motion.button
              onClick={() => setShowExportMenu(!showExportMenu)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="flex items-center gap-2 px-4 py-2 billing-muted border admin-border 
                       text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:billing-skeleton
                       rounded-xl transition-all duration-300"
            >
              <Download className="w-4 h-4" />
              Export
              <ChevronDown className="w-4 h-4" />
            </motion.button>
            
            <AnimatePresence>
              {showExportMenu && (
                <motion.div
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  className="absolute top-full right-0 mt-2 billing-surface backdrop-blur-xl 
                           border admin-border rounded-xl shadow-2xl py-2 min-w-32 z-10"
                >
                  <button
                    onClick={() => handleExport('pdf')}
                    className="w-full text-left px-4 py-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white 
                             hover:billing-muted transition-colors text-sm"
                  >
                    Export PDF
                  </button>
                  <button
                    onClick={() => handleExport('csv')}
                    className="w-full text-left px-4 py-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white 
                             hover:billing-muted transition-colors text-sm"
                  >
                    Export CSV
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          {
            icon: Phone,
            label: 'Total Calls',
            value: analyticsData.summary.total_calls_processed.toLocaleString(),
            color: 'from-blue-500 to-blue-600',
            change: analyticsData.trends.call_volume_growth > 0 ? `+${analyticsData.trends.call_volume_growth.toFixed(1)}%` : `${analyticsData.trends.call_volume_growth.toFixed(1)}%`
          },
          {
            icon: Shield,
            label: 'Legitimate Rate',
            value: `${((analyticsData.summary.total_legitimate_calls / analyticsData.summary.total_calls_processed) * 100).toFixed(1)}%`,
            color: 'from-emerald-500 to-emerald-600',
            change: `${analyticsData.summary.spam_filter_effectiveness.toFixed(1)}% filtered`
          },
          {
            icon: Target,
            label: 'AI Accuracy',
            value: `${analyticsData.summary.ai_validation_accuracy.toFixed(1)}%`,
            color: 'from-purple-500 to-purple-600',
            change: 'Validation rate'
          },
          {
            icon: DollarSign,
            label: 'Total Cost',
            value: `$${analyticsData.summary.total_cost.toFixed(2)}`,
            color: 'from-amber-500 to-amber-600',
            change: `$${analyticsData.efficiency_metrics.cost_per_legitimate_call.toFixed(2)}/call`
          }
        ].map((metric, index) => {
          const Icon = metric.icon;
          return (
            <motion.div
              key={metric.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1, duration: 0.4 }}
              whileHover={{ scale: 1.02, y: -2 }}
              className="billing-card rounded-xl p-4 border admin-border
                       hover:admin-border transition-all duration-300"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className={`w-10 h-10 rounded-lg bg-gradient-to-r ${metric.color} 
                              flex items-center justify-center shadow-lg`}>
                  <Icon className="w-5 h-5 text-white" />
                </div>
              </div>
              <div className="text-xl font-bold text-slate-900 dark:text-white mb-1">
                {metric.value}
              </div>
              <div className="text-slate-400 text-sm mb-1">{metric.label}</div>
              <div className="text-slate-500 text-xs">{metric.change}</div>
            </motion.div>
          );
        })}
      </div>

      {/* Chart Selection */}
      <div className="flex items-center gap-2 mb-6">
        {[
          { key: 'volume', label: 'Call Volume', icon: Phone },
          { key: 'efficiency', label: 'Efficiency', icon: Target },
          { key: 'validation', label: 'AI Validation', icon: Zap }
        ].map((chart) => {
          const Icon = chart.icon;
          const isActive = activeChart === chart.key;
          
          return (
            <motion.button
              key={chart.key}
              onClick={() => setActiveChart(chart.key as any)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-all duration-200
                       ${isActive 
                         ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50' 
                         : 'billing-card text-slate-400 hover:text-white border admin-border'
                       }`}
            >
              <Icon className="w-4 h-4" />
              {chart.label}
            </motion.button>
          );
        })}
      </div>

      {/* Chart Display */}
      <div className="h-80 billing-card rounded-xl p-6 border admin-border">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeChart}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
            className="h-full"
          >
            {activeChart === 'volume' && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analyticsData.trends.daily_call_volume}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis 
                    dataKey="date" 
                    stroke="#9CA3AF" 
                    fontSize={12}
                    tickFormatter={(date) => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  />
                  <YAxis stroke="#9CA3AF" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#1F2937', 
                      border: '1px solid #374151',
                      borderRadius: '8px',
                      color: '#E5E7EB'
                    }}
                    labelFormatter={(date) => new Date(date).toLocaleDateString()}
                  />
                  <Legend />
                  <Area 
                    type="monotone" 
                    dataKey="legitimate_calls" 
                    stackId="1"
                    stroke="#10B981" 
                    fill="#10B981" 
                    fillOpacity={0.6}
                    name="Legitimate Calls"
                  />
                  <Area 
                    type="monotone" 
                    dataKey="illegitimate_calls" 
                    stackId="1"
                    stroke="#EF4444" 
                    fill="#EF4444" 
                    fillOpacity={0.6}
                    name="Spam Calls"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}

            {activeChart === 'efficiency' && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analyticsData.historical_periods.slice(-12)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis 
                    dataKey="period" 
                    stroke="#9CA3AF" 
                    fontSize={12}
                  />
                  <YAxis stroke="#9CA3AF" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#1F2937', 
                      border: '1px solid #374151',
                      borderRadius: '8px',
                      color: '#E5E7EB'
                    }}
                  />
                  <Legend />
                  <Bar 
                    dataKey="efficiency" 
                    fill="#10B981" 
                    name="Efficiency (%)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}

            {activeChart === 'validation' && analyticsData.trends.peak_usage_hours && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analyticsData.trends.peak_usage_hours}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis 
                    dataKey="hour" 
                    stroke="#9CA3AF" 
                    fontSize={12}
                    tickFormatter={(hour) => `${hour}:00`}
                  />
                  <YAxis stroke="#9CA3AF" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#1F2937', 
                      border: '1px solid #374151',
                      borderRadius: '8px',
                      color: '#E5E7EB'
                    }}
                    labelFormatter={(hour) => `${hour}:00`}
                  />
                  <Bar 
                    dataKey="calls" 
                    fill="#8B5CF6" 
                    name="Calls"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Insights Section */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="billing-card rounded-xl p-4 border admin-border">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span className="font-semibold text-slate-900 dark:text-white text-sm">Growth Rate</span>
          </div>
          <div className="text-xl font-bold text-emerald-400 mb-1">
            {analyticsData.trends.call_volume_growth > 0 ? '+' : ''}
            {analyticsData.trends.call_volume_growth.toFixed(1)}%
          </div>
          <div className="text-slate-400 text-xs">vs previous period</div>
        </div>

        <div className="billing-card rounded-xl p-4 border admin-border">
          <div className="flex items-center gap-2 mb-2">
            <Shield className="w-4 h-4 text-purple-400" />
            <span className="font-semibold text-slate-900 dark:text-white text-sm">Spam Savings</span>
          </div>
          <div className="text-xl font-bold text-purple-400 mb-1">
            ${analyticsData.efficiency_metrics.spam_prevention_savings.toFixed(2)}
          </div>
          <div className="text-slate-400 text-xs">cost avoided</div>
        </div>

        <div className="billing-card rounded-xl p-4 border admin-border">
          <div className="flex items-center gap-2 mb-2">
            <DollarSign className="w-4 h-4 text-amber-400" />
            <span className="font-semibold text-slate-900 dark:text-white text-sm">Cost/Call</span>
          </div>
          <div className="text-xl font-bold text-amber-400 mb-1">
            ${analyticsData.efficiency_metrics.cost_per_legitimate_call.toFixed(2)}
          </div>
          <div className="text-slate-400 text-xs">per legitimate call</div>
        </div>
      </div>
    </motion.div>
  );
}