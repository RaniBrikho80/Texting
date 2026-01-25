import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, ArrowLeft, Building2, TrendingUp, Users, DollarSign, Clock, Zap, 
  Shield, Activity, BarChart3, Phone, Mail, Calendar, Globe, 
  CheckCircle2, AlertCircle, Star, Target, Cpu, Database, Cloud,
  ChevronRight, ChevronDown, RefreshCw, Download, Settings
} from 'lucide-react';
import { OrganizationMetrics } from '../../types';

interface OrganizationDetailViewProps {
  organization: OrganizationMetrics;
  onClose: () => void;
  onBack: () => void;
}

interface MetricCard {
  icon: React.ComponentType<any>;
  label: string;
  value: string;
  change?: string;
  color: string;
  trend?: 'up' | 'down' | 'stable';
}

interface ActivityItem {
  id: string;
  type: 'login' | 'feature_usage' | 'support_ticket' | 'payment' | 'upgrade';
  title: string;
  description: string;
  timestamp: string;
  severity?: 'info' | 'success' | 'warning' | 'error';
}

export function OrganizationDetailView({ organization, onClose, onBack }: OrganizationDetailViewProps) {
  const [activeSection, setActiveSection] = useState<'overview' | 'metrics' | 'activity' | 'technical'>('overview');
  const [expandedMetric, setExpandedMetric] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Mock recent activity data
  const [recentActivity] = useState<ActivityItem[]>([
    {
      id: '1',
      type: 'feature_usage',
      title: 'Campaign Created',
      description: 'New outbound campaign "Q1 Lead Generation" launched',
      timestamp: '2 hours ago',
      severity: 'success'
    },
    {
      id: '2',
      type: 'login',
      title: 'User Login',
      description: 'john.doe@organization.com logged in',
      timestamp: '4 hours ago',
      severity: 'info'
    },
    {
      id: '3',
      type: 'support_ticket',
      title: 'Support Request',
      description: 'Ticket #1234: Integration assistance requested',
      timestamp: '1 day ago',
      severity: 'warning'
    },
    {
      id: '4',
      type: 'payment',
      title: 'Payment Processed',
      description: 'Monthly subscription payment of $2,500 processed',
      timestamp: '3 days ago',
      severity: 'success'
    }
  ]);

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatPercentage = (value: number): string => {
    return `${value.toFixed(1)}%`;
  };

  const getMetricCards = (): MetricCard[] => [
    {
      icon: DollarSign,
      label: 'Monthly Recurring Revenue',
      value: formatCurrency(organization.monthly_recurring_revenue),
      change: `+${formatPercentage(organization.revenue_growth_rate)}`,
      color: 'from-emerald-500 to-teal-600',
      trend: 'up'
    },
    {
      icon: Users,
      label: 'Active Users',
      value: organization.active_users.toString(),
      change: `+${formatPercentage(organization.user_growth_rate)}`,
      color: 'from-blue-500 to-indigo-600',
      trend: 'up'
    },
    {
      icon: Phone,
      label: 'Calls This Month',
      value: organization.total_calls_this_month.toLocaleString(),
      change: `+${formatPercentage(organization.call_volume_growth)}`,
      color: 'from-purple-500 to-violet-600',
      trend: 'up'
    },
    {
      icon: TrendingUp,
      label: 'Success Rate',
      value: formatPercentage(organization.success_rate),
      change: '+2.3%',
      color: 'from-amber-500 to-orange-600',
      trend: 'up'
    },
    {
      icon: Clock,
      label: 'Avg Session Duration',
      value: `${Math.round(organization.avg_session_duration / 60)}m`,
      change: '+5.2%',
      color: 'from-pink-500 to-rose-600',
      trend: 'up'
    },
    {
      icon: Target,
      label: 'Feature Adoption',
      value: formatPercentage(organization.feature_adoption_rate),
      change: '+8.1%',
      color: 'from-cyan-500 to-blue-600',
      trend: 'up'
    }
  ];

  const getTechnicalMetrics = (): MetricCard[] => [
    {
      icon: Cloud,
      label: 'System Uptime',
      value: formatPercentage(organization.system_uptime),
      color: 'from-green-500 to-emerald-600',
      trend: 'stable'
    },
    {
      icon: Zap,
      label: 'API Response Time',
      value: `${organization.api_response_time}ms`,
      color: 'from-yellow-500 to-amber-600',
      trend: 'stable'
    },
    {
      icon: AlertCircle,
      label: 'Error Rate',
      value: formatPercentage(organization.error_rate),
      color: organization.error_rate < 1 ? 'from-green-500 to-emerald-600' : 'from-red-500 to-rose-600',
      trend: organization.error_rate < 1 ? 'stable' : 'down'
    }
  ];

  const getActivityIcon = (type: ActivityItem['type']) => {
    switch (type) {
      case 'login': return Users;
      case 'feature_usage': return Zap;
      case 'support_ticket': return Shield;
      case 'payment': return DollarSign;
      case 'upgrade': return TrendingUp;
      default: return Activity;
    }
  };

  const getActivityColor = (severity: ActivityItem['severity']) => {
    switch (severity) {
      case 'success': return 'text-emerald-600 bg-emerald-50';
      case 'warning': return 'text-amber-600 bg-amber-50';
      case 'error': return 'text-red-600 bg-red-50';
      default: return 'text-blue-600 bg-blue-50';
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1500));
    setIsRefreshing(false);
  };

  const containerVariants = {
    hidden: { 
      opacity: 0,
      scale: 0.8,
      rotateY: -15
    },
    visible: { 
      opacity: 1,
      scale: 1,
      rotateY: 0,
      transition: {
        duration: 0.8,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1
      }
    },
    exit: {
      opacity: 0,
      scale: 0.9,
      rotateY: 15,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 20, scale: 0.95 },
    visible: { 
      opacity: 1, 
      y: 0, 
      scale: 1,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const sections = [
    { id: 'overview', label: 'Overview', icon: Building2 },
    { id: 'metrics', label: 'Performance', icon: BarChart3 },
    { id: 'activity', label: 'Activity', icon: Activity },
    { id: 'technical', label: 'Technical', icon: Cpu }
  ];

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 bg-slate-900/95 backdrop-blur-xl z-50 overflow-hidden"
    >
      {/* Animated Background */}
      <div className="absolute inset-0">
        <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-purple-900/20 to-slate-900" />
        {/* Floating particles */}
        {Array.from({ length: 50 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 bg-cyan-400/30 rounded-full"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`
            }}
            animate={{
              y: [0, -20, 0],
              opacity: [0.3, 0.8, 0.3],
              scale: [1, 1.5, 1]
            }}
            transition={{
              duration: 3 + Math.random() * 2,
              repeat: Infinity,
              delay: Math.random() * 5,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>

      {/* Header */}
      <motion.div 
        variants={cardVariants}
        className="relative z-10 p-8 border-b border-theme surface-card backdrop-blur-sm"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <motion.button
              onClick={onBack}
              className="p-3 rounded-xl bg-gray-100 dark:bg-slate-700/50 border border-theme text-theme-secondary
                       hover:text-theme-primary hover:bg-gray-200 dark:hover:bg-slate-600/50 transition-all duration-300"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <ArrowLeft className="w-6 h-6" />
            </motion.button>
            
            <div className="flex items-center gap-4">
              <motion.div
                className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-bold
                         shadow-2xl border-2 border-white/20"
                style={{
                  background: `
                    radial-gradient(circle at 30% 30%, ${organization.color || '#8B5CF6'}ff 0%, 
                    ${organization.color || '#8B5CF6'}cc 50%, ${organization.color || '#8B5CF6'}99 100%)
                  `
                }}
                animate={{
                  rotateY: [0, 360]
                }}
                transition={{
                  duration: 20,
                  repeat: Infinity,
                  ease: "linear"
                }}
              >
                <motion.div
                  animate={{ rotateY: [360, 0] }}
                  transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
                >
                  <Building2 className="w-8 h-8" />
                </motion.div>
              </motion.div>
              
              <div>
                <h1 className="text-3xl font-bold text-theme-primary mb-2">{organization.name}</h1>
                <div className="flex items-center gap-4">
                  <span className="text-theme-secondary capitalize">
                    {organization.organization_type.replace('_', ' ')}
                  </span>
                  <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium
                    ${organization.status === 'active' ? 'bg-emerald-500/20 text-emerald-400' :
                      organization.status === 'suspended' ? 'bg-red-500/20 text-red-400' :
                      'bg-amber-500/20 text-amber-400'}`}>
                    <div className={`w-2 h-2 rounded-full ${
                      organization.status === 'active' ? 'bg-emerald-400' :
                      organization.status === 'suspended' ? 'bg-red-400' : 'bg-amber-400'
                    }`} />
                    {organization.status}
                  </span>
                </div>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <motion.button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="p-3 rounded-xl bg-gray-100 dark:bg-slate-700/50 border border-theme text-theme-secondary
                       hover:text-theme-primary hover:bg-gray-200 dark:hover:bg-slate-600/50 transition-all duration-300
                       disabled:opacity-50"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <RefreshCw className={`w-6 h-6 ${isRefreshing ? 'animate-spin' : ''}`} />
            </motion.button>
            
            <motion.button
              onClick={onClose}
              className="p-3 rounded-xl bg-gray-100 dark:bg-slate-700/50 border border-theme text-theme-secondary
                       hover:text-theme-primary hover:bg-gray-200 dark:hover:bg-slate-600/50 transition-all duration-300"
              whileHover={{ scale: 1.05, rotate: 90 }}
              whileTap={{ scale: 0.95 }}
            >
              <X className="w-6 h-6" />
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* Navigation Tabs */}
      <motion.div 
        variants={cardVariants}
        className="relative z-10 px-8 pt-6"
      >
        <nav className="flex gap-2">
          {sections.map((section) => {
            const Icon = section.icon;
            const isActive = activeSection === section.id;
            
            return (
              <motion.button
                key={section.id}
                onClick={() => setActiveSection(section.id as any)}
                className={`flex items-center gap-3 px-6 py-3 rounded-xl font-medium transition-all duration-300
                  ${isActive 
                    ? 'bg-gradient-to-r from-cyan-500/20 to-purple-500/20 text-theme-primary border border-cyan-400/50' 
                    : 'text-theme-secondary hover:text-theme-primary hover:bg-gray-100 dark:hover:bg-slate-700/50 border border-transparent'
                  }`}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <Icon className="w-5 h-5" />
                {section.label}
              </motion.button>
            );
          })}
        </nav>
      </motion.div>

      {/* Content Area */}
      <div className="relative z-10 flex-1 overflow-y-auto p-8">
        <AnimatePresence mode="wait">
          {activeSection === 'overview' && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              {/* Key Metrics Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {getMetricCards().map((metric, index) => {
                  const Icon = metric.icon;
                  return (
                    <motion.div
                      key={metric.label}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 }}
                      className="surface-card backdrop-blur-sm border border-theme rounded-2xl p-6
                               hover:border-gray-300 dark:hover:border-slate-600/50 transition-all duration-300 group cursor-pointer"
                      whileHover={{ scale: 1.02, y: -5 }}
                      onClick={() => setExpandedMetric(expandedMetric === metric.label ? null : metric.label)}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <div className={`w-12 h-12 rounded-xl bg-gradient-to-r ${metric.color} 
                                      flex items-center justify-center shadow-lg`}>
                          <Icon className="w-6 h-6 text-white" />
                        </div>
                        {metric.change && (
                          <div className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium
                            ${metric.trend === 'up' ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/20' :
                              metric.trend === 'down' ? 'text-red-600 dark:text-red-400 bg-red-500/20' :
                              'text-gray-600 dark:text-slate-400 bg-slate-500/20'}`}>
                            <TrendingUp className={`w-3 h-3 ${metric.trend === 'down' ? 'rotate-180' : ''}`} />
                            {metric.change}
                          </div>
                        )}
                      </div>
                      
                      <div>
                        <div className="text-2xl font-bold text-theme-primary mb-1 group-hover:text-cyan-500 dark:group-hover:text-cyan-400 transition-colors">
                          {metric.value}
                        </div>
                        <div className="text-theme-secondary text-sm">{metric.label}</div>
                      </div>

                      {/* Expanded Details */}
                      <AnimatePresence>
                        {expandedMetric === metric.label && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="mt-4 pt-4 border-t border-theme"
                          >
                            <div className="space-y-2 text-sm">
                              <div className="flex justify-between text-theme-secondary">
                                <span>Last Month:</span>
                                <span>${(organization.monthly_recurring_revenue * 0.95).toLocaleString()}</span>
                              </div>
                              <div className="flex justify-between text-theme-secondary">
                                <span>Growth Rate:</span>
                                <span className="text-emerald-600 dark:text-emerald-400">+{metric.change}</span>
                              </div>
                              <div className="flex justify-between text-theme-secondary">
                                <span>Trend:</span>
                                <span className="capitalize">{metric.trend}</span>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                })}
              </div>

              {/* Organization Health Score */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="surface-card backdrop-blur-sm border border-theme rounded-2xl p-8"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 
                                  flex items-center justify-center shadow-lg">
                      <Shield className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-theme-primary">Organization Health Score</h3>
                      <p className="text-theme-secondary">Comprehensive wellness indicator</p>
                    </div>
                  </div>
                  
                  <div className="text-right">
                    <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">94</div>
                    <div className="text-theme-secondary text-sm">Excellent</div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-4">
                  {[
                    { label: 'Financial', score: 96, color: 'emerald' },
                    { label: 'Technical', score: 91, color: 'blue' },
                    { label: 'Engagement', score: 89, color: 'purple' },
                    { label: 'Support', score: 98, color: 'cyan' }
                  ].map((item) => (
                    <div key={item.label} className="text-center">
                      <div className="relative w-16 h-16 mx-auto mb-2">
                        <svg className="w-16 h-16 transform -rotate-90">
                          <circle
                            cx="32"
                            cy="32"
                            r="28"
                            stroke="currentColor"
                            strokeWidth="4"
                            fill="none"
                            className="text-gray-300 dark:text-slate-700"
                          />
                          <motion.circle
                            cx="32"
                            cy="32"
                            r="28"
                            stroke="currentColor"
                            strokeWidth="4"
                            fill="none"
                            className={`text-${item.color}-400`}
                            strokeDasharray={`${2 * Math.PI * 28}`}
                            initial={{ strokeDashoffset: 2 * Math.PI * 28 }}
                            animate={{ strokeDashoffset: 2 * Math.PI * 28 * (1 - item.score / 100) }}
                            transition={{ duration: 1.5, ease: "easeOut" }}
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-theme-primary font-bold text-sm">{item.score}</span>
                        </div>
                      </div>
                      <div className="text-theme-secondary text-sm">{item.label}</div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}

          {activeSection === 'metrics' && (
            <motion.div
              key="metrics"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {getMetricCards().concat(getTechnicalMetrics()).map((metric, index) => {
                const Icon = metric.icon;
                return (
                  <motion.div
                    key={metric.label}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="surface-card backdrop-blur-sm border border-theme rounded-2xl p-6
                             hover:border-gray-300 dark:hover:border-slate-600/50 transition-all duration-300"
                    whileHover={{ scale: 1.02, y: -5 }}
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className={`w-12 h-12 rounded-xl bg-gradient-to-r ${metric.color} 
                                    flex items-center justify-center shadow-lg`}>
                        <Icon className="w-6 h-6 text-white" />
                      </div>
                      {metric.change && (
                        <div className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium
                          ${metric.trend === 'up' ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/20' :
                            metric.trend === 'down' ? 'text-red-600 dark:text-red-400 bg-red-500/20' :
                            'text-gray-600 dark:text-slate-400 bg-slate-500/20'}`}>
                          <TrendingUp className={`w-3 h-3 ${metric.trend === 'down' ? 'rotate-180' : ''}`} />
                          {metric.change}
                        </div>
                      )}
                    </div>
                    
                    <div>
                      <div className="text-2xl font-bold text-theme-primary mb-1">{metric.value}</div>
                      <div className="text-theme-secondary text-sm">{metric.label}</div>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}

          {activeSection === 'activity' && (
            <motion.div
              key="activity"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="surface-card backdrop-blur-sm border border-theme rounded-2xl p-6">
                <h3 className="text-xl font-bold text-theme-primary mb-6 flex items-center gap-3">
                  <Activity className="w-6 h-6 text-cyan-500 dark:text-cyan-400" />
                  Recent Activity
                </h3>
                
                <div className="space-y-4">
                  {recentActivity.map((activity, index) => {
                    const Icon = getActivityIcon(activity.type);
                    return (
                      <motion.div
                        key={activity.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.1 }}
                        className="flex items-start gap-4 p-4 rounded-xl bg-gray-100 dark:bg-slate-700/30 border border-theme
                                 hover:bg-gray-200 dark:hover:bg-slate-700/50 transition-all duration-300"
                      >
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${getActivityColor(activity.severity)}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium text-theme-primary">{activity.title}</h4>
                            <span className="text-theme-tertiary text-sm">{activity.timestamp}</span>
                          </div>
                          <p className="text-theme-secondary text-sm mt-1">{activity.description}</p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {activeSection === 'technical' && (
            <motion.div
              key="technical"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              {/* Technical Performance */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {getTechnicalMetrics().map((metric, index) => {
                  const Icon = metric.icon;
                  return (
                    <motion.div
                      key={metric.label}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 }}
                      className="surface-card backdrop-blur-sm border border-theme rounded-2xl p-6
                               hover:border-gray-300 dark:hover:border-slate-600/50 transition-all duration-300"
                      whileHover={{ scale: 1.02, y: -5 }}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <div className={`w-12 h-12 rounded-xl bg-gradient-to-r ${metric.color} 
                                      flex items-center justify-center shadow-lg`}>
                          <Icon className="w-6 h-6 text-white" />
                        </div>
                      </div>
                      
                      <div>
                        <div className="text-2xl font-bold text-theme-primary mb-1">{metric.value}</div>
                        <div className="text-theme-secondary text-sm">{metric.label}</div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* System Status */}
              <div className="surface-card backdrop-blur-sm border border-theme rounded-2xl p-6">
                <h3 className="text-xl font-bold text-theme-primary mb-6 flex items-center gap-3">
                  <Database className="w-6 h-6 text-cyan-500 dark:text-cyan-400" />
                  System Health
                </h3>
                
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { component: 'API Gateway', status: 'healthy', response_time: '45ms' },
                    { component: 'Database', status: 'healthy', response_time: '12ms' },
                    { component: 'Voice Service', status: 'healthy', response_time: '89ms' },
                    { component: 'AI Engine', status: 'healthy', response_time: '156ms' }
                  ].map((item, index) => (
                    <motion.div
                      key={item.component}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: index * 0.1 }}
                      className="text-center p-4 bg-gray-100 dark:bg-slate-700/30 rounded-xl border border-theme"
                    >
                      <div className="w-8 h-8 bg-emerald-500 rounded-full mx-auto mb-2 flex items-center justify-center">
                        <CheckCircle2 className="w-4 h-4 text-white" />
                      </div>
                      <div className="text-theme-primary font-medium text-sm">{item.component}</div>
                      <div className="text-theme-tertiary text-xs mt-1">{item.response_time}</div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}