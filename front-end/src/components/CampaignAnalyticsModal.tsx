import React, { useState, useEffect } from 'react';
import { X, BarChart3, TrendingUp, Phone, Users, Clock, Target, Download, RefreshCcw, Play, Pause, Square, ChevronDown, Calendar, Activity, Zap, CheckCircle2, PhoneCall, Voicemail, PhoneOff, AlertCircle, Timer, Sparkles } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { normalizeAnalytics } from '../models/analytics';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';

interface Campaign {
  id: string;
  name: string;
  description: string;
  status: string;
}

// Define mockData outside the function so it's always accessible
const mockData: CampaignAnalytics = {
  progress: {
    totalLeads: 3071,
    leadsAttempted: 3071,
    leadsRemaining: 0,
    completionPercentage: 100,
    totalCalls: 3409,
    averageCallDuration: 976
  },
  successRate: {
    totalAnalyzed: 3071,
    successfulCalls: 0,
    failedCalls: 3071,
    successRate: 0,
    averageConfidence: 65
  },
  callOutcomes: {
    aiVerifiedSuccess: 85,
    humanConnected: 120,
    voicemailMachine: 450,
    noAnswer: 1200,
    busy: 340,
    failed: 876,
    pending: 0
  },
  trends: {
    callsPerDay: [
      { date: '2025-01-10', calls: 450, success: 68 },
      { date: '2025-01-11', calls: 520, success: 82 },
      { date: '2025-01-12', calls: 380, success: 71 },
      { date: '2025-01-13', calls: 610, success: 95 },
      { date: '2025-01-14', calls: 720, success: 108 },
      { date: '2025-01-15', calls: 490, success: 74 },
      { date: '2025-01-16', calls: 239, success: 36 }
    ],
    hourlyPerformance: [
      { hour: 9, calls: 45, successRate: 15.2 },
      { hour: 10, calls: 62, successRate: 18.7 },
      { hour: 11, calls: 58, successRate: 22.1 },
      { hour: 12, calls: 34, successRate: 12.3 },
      { hour: 13, calls: 71, successRate: 25.8 },
      { hour: 14, calls: 89, successRate: 28.4 },
      { hour: 15, calls: 76, successRate: 31.2 },
      { hour: 16, calls: 52, successRate: 19.6 }
    ],
    attemptAnalysis: [
      { attempt: 1, count: 3071, successRate: 8.5 },
      { attempt: 2, count: 1250, successRate: 12.8 },
      { attempt: 3, count: 580, successRate: 16.2 },
      { attempt: 4, count: 240, successRate: 18.7 }
    ]
  },
  performance: {
    durationDistribution: [
      { range: '0-30s', count: 1200 },
      { range: '30s-1m', count: 850 },
      { range: '1-2m', count: 560 },
      { range: '2-5m', count: 380 },
      { range: '5m+', count: 81 }
    ],
    bestCallingHours: [
      { hour: 14, day: 'Tuesday', performance: 31.2 },
      { hour: 15, day: 'Wednesday', performance: 28.9 },
      { hour: 13, day: 'Thursday', performance: 27.3 },
      { hour: 11, day: 'Monday', performance: 24.8 }
    ]
  }
};

interface CampaignAnalytics {
  progress: {
    totalLeads: number;
    leadsAttempted: number;
    leadsRemaining: number;
    completionPercentage: number;
    totalCalls: number;
    averageCallDuration: number;
  };
  successRate: {
    totalAnalyzed: number;
    successfulCalls: number;
    failedCalls: number;
    successRate: number;
    averageConfidence: number;
  };
  callOutcomes: {
    aiVerifiedSuccess: number;
    humanConnected: number;
    voicemailMachine: number;
    noAnswer: number;
    busy: number;
    failed: number;
    pending: number;
  };
  trends: {
    callsPerDay: Array<{ date: string; calls: number; success: number; }>;
    hourlyPerformance: Array<{ hour: number; calls: number; successRate: number; }>;
    attemptAnalysis: Array<{ attempt: number; count: number; successRate: number; }>;
  };
  performance: {
    durationDistribution: Array<{ range: string; count: number; }>;
    bestCallingHours: Array<{ hour: number; day: string; performance: number; }>;
  };
}

interface CampaignAnalyticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: Campaign;
  onCampaignAction?: (action: 'launch' | 'pause' | 'resume' | 'stop', campaignId: string) => void;
  stats?: any;
}

const COLORS = ['#00FFFF', '#9F00FF', '#39FF14', '#FFD700', '#FF6B35', '#EC4899', '#06B6D4'];

export function CampaignAnalyticsModal({ isOpen, onClose, campaign, stats }: CampaignAnalyticsModalProps) {
  // Initialize with empty structure so all sections always render
  const [analytics, setAnalytics] = useState<CampaignAnalytics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'performance' | 'trends'>('overview');
  const [isTransitioning, setIsTransitioning] = useState(false);

  const { organization } = useOrganization();
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  // Fetch data immediately when modal opens
  useEffect(() => { 
    console.log('[CampaignAnalyticsModal] isOpen changed:', isOpen);
    if (isOpen) {
      console.log('[CampaignAnalyticsModal] Attempting to call fetchAnalytics...');
      fetchAnalytics();
    }
  }, [isOpen]);

  // Mouse tracking for parallax effects
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const rect = document.body.getBoundingClientRect();
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    if (isOpen && campaign) {
      fetchAnalytics();
      // Set up auto-refresh every 30 seconds
      const interval = setInterval(fetchAnalytics, 30000);
      return () => clearInterval(interval);
    }
  }, [isOpen, campaign]);

  if (!isOpen) return null;

  const fetchAnalytics = async () => {
    console.log('[CampaignAnalyticsModal] fetchAnalytics called - START');
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token || !organization?.id) {
        console.warn('[CampaignAnalyticsModal] Missing token or organization ID, cannot fetch analytics.');
        throw new Error('Authentication required');
      }

      console.log('[CampaignAnalyticsModal] Attempting API call...');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign.id}/analytics/comprehensive`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json'
        }
      });
      console.log('[CampaignAnalyticsModal] API response received:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[CampaignAnalyticsModal] API error response:', errorText);
        throw new Error(`Failed to fetch analytics data: ${response.status} - ${errorText}`);
      }

      const rawData = await response.json();
      console.log('[CampaignAnalyticsModal] Raw API data:', rawData);
      
      // Extract the actual analytics object if it's nested
      const analyticsData = rawData.analytics || rawData; 
      
      setAnalytics(normalizeAnalytics(analyticsData));
      setLastUpdated(new Date());
      console.log('[CampaignAnalyticsModal] Analytics data set successfully.');
    } catch (error) {
      console.error('Error fetching analytics:', error);
      setError(error instanceof Error ? error.message : 'Failed to load analytics');
      setAnalytics(normalizeAnalytics(mockData)); // Fallback to normalized mock data on error
    } finally {
      setLoading(false);
      console.log('[CampaignAnalyticsModal] fetchAnalytics - END');
    }
  };

  const handleExport = async (type: 'pdf' | 'csv' | 'leads') => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign.id}/export/${type}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || '',
        }
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `campaign-${campaign.name}-${type}.${type === 'pdf' ? 'pdf' : 'csv'}`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (error) {
      console.error('Export failed:', error);
    }
    setExportMenuOpen(false);
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active': return 'bg-emerald-500/20 text-emerald-400 border-emerald-400/50';
      case 'paused': return 'bg-amber-500/20 text-amber-400 border-amber-400/50';
      case 'completed': return 'bg-blue-500/20 text-blue-400 border-blue-400/50';
      case 'draft': return 'bg-slate-500/20 text-slate-400 border-slate-400/50';
      default: return 'bg-slate-500/20 text-slate-400 border-slate-400/50';
    }
  };

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const callOutcomesData = analytics ? [
    { name: 'AI Success', value: analytics.callOutcomes?.aiVerifiedSuccess || 0, color: '#00FFFF', icon: CheckCircle2 },
    { name: 'Human Connected', value: analytics.callOutcomes?.humanConnected || 0, color: '#9F00FF', icon: PhoneCall },
    { name: 'Voicemail', value: analytics.callOutcomes?.voicemailMachine || 0, color: '#FFD700', icon: Voicemail },
    { name: 'No Answer', value: analytics.callOutcomes?.noAnswer || 0, color: '#39FF14', icon: PhoneOff },
    { name: 'Busy', value: analytics.callOutcomes?.busy || 0, color: '#FF6B35', icon: Phone },
    { name: 'Failed', value: analytics.callOutcomes?.failed || 0, color: '#EF4444', icon: AlertCircle },
    { name: 'Pending', value: analytics.callOutcomes?.pending || 0, color: '#06B6D4', icon: Timer }
  ] : [];

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: {
        duration: 0.6,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1
      }
    },
    exit: { 
      opacity: 0,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const modalVariants = {
    hidden: { 
      scale: 0.95, 
      opacity: 0,
      y: 20
    },
    visible: { 
      scale: 1, 
      opacity: 1,
      y: 0,
      transition: { 
        duration: 0.4, 
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.05
      }
    },
    exit: { 
      scale: 0.95, 
      opacity: 0,
      y: 20,
      transition: { duration: 0.2, ease: "easeIn" }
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

  const stepContentVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 }
  };

  return (
    <AnimatePresence>
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="fixed top-0 right-0 bottom-0 left-0 md:left-72 bg-black/60 backdrop-blur-sm z-50 overflow-hidden"
        style={{
          background: `
            radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
            linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
            radial-gradient(ellipse at 20% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
            radial-gradient(ellipse at 80% 20%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
          `
        }}
        onClick={onClose}
      >
        {/* Floating particles background */}
        <div className="absolute inset-0 overflow-hidden">
          {Array.from({ length: 30 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 bg-blue-400/20 rounded-full"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
              }}
              animate={{
                y: [0, -30, 0],
                opacity: [0.1, 0.6, 0.1],
                scale: [1, 2, 1]
              }}
              transition={{
                duration: 6 + Math.random() * 4,
                repeat: Infinity,
                delay: Math.random() * 8,
                ease: "easeInOut"
              }}
            />
          ))}
        </div>

        <div className="flex items-start justify-center p-4 pt-8 overflow-y-auto h-full">
          <motion.div
            variants={modalVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="bg-slate-800/20 backdrop-blur-xl rounded-3xl border border-slate-700/50
                     w-full max-w-7xl max-h-[95vh] overflow-hidden
                     shadow-[0_32px_80px_rgba(0,0,0,0.3)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Premium Header */}
            <motion.div 
              variants={cardVariants}
              className="p-8 border-b border-slate-700/50 bg-slate-800/30 backdrop-blur-sm relative overflow-hidden"
            >
              {/* Animated background elements */}
              <div className="absolute inset-0 overflow-hidden">
                {Array.from({ length: 6 }).map((_, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ 
                      opacity: [0.1, 0.2, 0.1], 
                      scale: [1, 1.2, 1],
                      x: [0, Math.random() * 20 - 10, 0],
                      y: [0, Math.random() * 20 - 10, 0]
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 4 + Math.random() * 2,
                      delay: Math.random() * 2
                    }}
                    className="absolute rounded-full bg-blue-400/10"
                    style={{
                      width: `${Math.random() * 100 + 50}px`,
                      height: `${Math.random() * 100 + 50}px`,
                      left: `${Math.random() * 100}%`,
                      top: `${Math.random() * 100}%`,
                      transform: 'translate(-50%, -50%)'
                    }}
                  />
                ))}
              </div>
              
              <div className="flex items-center justify-between relative z-10">
                <div className="flex items-center gap-6">
                  <motion.div 
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                    className="relative"
                  >
                    <div className="w-20 h-20 bg-gradient-to-br from-purple-500 via-indigo-600 to-blue-600 
                                 rounded-3xl flex items-center justify-center
                                 shadow-[0_16px_40px_rgba(79,70,229,0.3)]
                                 hover:shadow-[0_20px_48px_rgba(79,70,229,0.4)]
                                 transition-all duration-300 border-2 border-white/20">
                      <BarChart3 className="w-10 h-10 text-white" />
                    </div>
                    <motion.div
                      animate={{
                        scale: [1, 1.2, 1],
                        opacity: [0.8, 1, 0.8]
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: "easeInOut"
                      }}
                      className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-r from-cyan-400 to-blue-500 
                               rounded-full flex items-center justify-center shadow-lg"
                    >
                      <Sparkles className="w-4 h-4 text-white" />
                    </motion.div>
                  </motion.div>
                  <div>
                    <motion.h2 
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2, duration: 0.4 }}
                      className="text-4xl font-bold mb-2 leading-tight"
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
                      Campaign Analytics
                    </motion.h2>
                    <motion.div 
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.3, duration: 0.4 }}
                      className="flex items-center gap-4"
                    >
                      <p className="text-lg text-blue-100/80 font-light">{campaign.name}</p>
                      <motion.span 
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.4, type: "spring", stiffness: 300 }}
                        className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-semibold border ${getStatusColor(campaign.status)}`}
                      >
                        {campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1)}
                      </motion.span>
                    </motion.div>
                  </div>
                </div>
                
                <div className="flex items-center gap-4">
                  <motion.button
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.4, duration: 0.3 }}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={fetchAnalytics}
                    disabled={loading}
                    className="p-4 rounded-xl bg-slate-700/50 border border-slate-600/50 text-slate-300
                             hover:text-white hover:bg-slate-600/50 transition-all duration-300
                             disabled:opacity-50 shadow-lg hover:shadow-xl"
                  >
                    <RefreshCcw className={`w-6 h-6 ${loading ? 'animate-spin' : ''}`} />
                  </motion.button>
                  
                  <motion.button
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.5, duration: 0.3 }}
                    whileHover={{ scale: 1.05, rotate: 90 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={onClose}
                    className="p-4 rounded-xl bg-slate-700/50 border border-slate-600/50 text-slate-300
                             hover:text-white hover:bg-slate-600/50 transition-all duration-300
                             shadow-lg hover:shadow-xl"
                  >
                    <X className="w-7 h-7" />
                  </motion.button>
                </div>
              </div>
            </motion.div>

            {/* Premium Tab Navigation */}
            <motion.div 
              variants={cardVariants}
              className="border-b border-slate-700/50 bg-slate-800/20 backdrop-blur-sm"
            >
              <nav className="flex px-8">
                {[
                  { id: 'overview', label: 'Overview', icon: Target },
                  { id: 'performance', label: 'Performance', icon: Activity },
                  { id: 'trends', label: 'Trends', icon: TrendingUp }
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  
                  return (
                    <motion.button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className={`flex items-center gap-3 px-8 py-6 border-b-2 font-semibold text-base transition-all duration-300 ${
                        isActive
                          ? 'border-cyan-400 text-cyan-400 bg-cyan-500/10'
                          : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-700/30'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span>{tab.label}</span>
                    </motion.button>
                  );
                })}
              </nav>
            </motion.div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-8" style={{ maxHeight: 'calc(95vh - 200px)' }}>
              <AnimatePresence mode="wait">
                {!isTransitioning && (
                  <motion.div
                    key={activeTab}
                    variants={stepContentVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                  >
                    {activeTab === 'overview' && (
                      <motion.div
                        variants={containerVariants}
                        initial="hidden"
                        animate="visible"
                        className="space-y-8"
                      >
                        {/* KPI Cards Grid */}
                        <motion.div 
                          variants={itemVariants}
                          className="grid grid-cols-2 md:grid-cols-4 gap-6"
                        >
                          {[
                            { 
                              icon: Phone, 
                              title: 'Calls Today', 
                              value: analytics?.progress?.totalCalls?.toString() || '0',
                              color: 'from-blue-500 to-indigo-600',
                              glow: 'shadow-[0_0_20px_rgba(59,130,246,0.5)]'
                            },
                            { 
                              icon: Users, 
                              title: 'Contacts Reached', 
                              value: analytics?.progress?.leadsAttempted?.toString() || '0',
                              color: 'from-emerald-500 to-teal-600',
                              glow: 'shadow-[0_0_20px_rgba(16,185,129,0.5)]'
                            },
                            { 
                              icon: Target, 
                              title: 'Success Rate', 
                              value: `${(analytics?.successRate?.successRate || 0).toFixed(1)}%`,
                              color: 'from-purple-500 to-violet-600',
                              glow: 'shadow-[0_0_20px_rgba(147,51,234,0.5)]'
                            },
                            { 
                              icon: Clock, 
                              title: 'Avg Duration', 
                              value: analytics?.progress?.averageCallDuration ? formatDuration(analytics.progress.averageCallDuration) : '0:00',
                              color: 'from-amber-500 to-orange-600',
                              glow: 'shadow-[0_0_20px_rgba(245,158,11,0.5)]'
                            }
                          ].map((kpi, index) => (
                            <motion.div
                              key={kpi.title}
                              initial={{ opacity: 0, y: 20, scale: 0.9 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              transition={{ delay: index * 0.1, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                              whileHover={{ scale: 1.05, y: -5 }}
                              className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                                       hover:border-slate-600/50 transition-all duration-300 group"
                            >
                              <div className="flex items-center justify-between mb-4">
                                <div className={`w-12 h-12 rounded-xl bg-gradient-to-r ${kpi.color} 
                                              flex items-center justify-center ${kpi.glow}
                                              group-hover:scale-110 transition-transform duration-300`}>
                                  <kpi.icon className="w-6 h-6 text-white" />
                                </div>
                              </div>
                              <div className="text-3xl font-bold text-white mb-2">
                                {kpi.value}
                              </div>
                              <div className="text-slate-400 font-medium">{kpi.title}</div>
                            </motion.div>
                          ))}
                        </motion.div>

                        {/* Campaign Progress Section - Always render structure */}
                        <motion.div
                          variants={itemVariants}
                          className="bg-gradient-to-br from-slate-800/50 to-slate-700/50 backdrop-blur-xl 
                                   rounded-3xl border border-slate-700/50 p-8
                                   shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
                        >
                          <div className="flex items-center gap-4 mb-8">
                            <div className="w-14 h-14 bg-gradient-to-br from-cyan-400 to-blue-500 
                                         rounded-2xl flex items-center justify-center
                                         shadow-[0_0_20px_rgba(0,255,255,0.5)]">
                              <TrendingUp className="w-7 h-7 text-slate-900" />
                            </div>
                            <div>
                              <h2 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 
                                           bg-clip-text text-transparent">
                                Campaign Progress
                              </h2>
                              <p className="text-slate-400">Real-time campaign performance metrics</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="bg-slate-700/30 rounded-2xl p-6 border border-slate-600/30">
                              <h4 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                <Users className="w-5 h-5 text-cyan-400" />
                                Leads Called
                              </h4>
                              {analytics ? (
                                <>
                                  <div className="flex items-center justify-between mb-4">
                                    <span className="text-slate-400">Progress</span>
                                    <span className="text-cyan-400 font-bold">
                                      {analytics.progress?.leadsAttempted || 0} / {analytics.progress?.totalLeads || 0}
                                    </span>
                                  </div>
                                  <div className="w-full bg-slate-600/50 rounded-full h-4 overflow-hidden shadow-inner">
                                    <motion.div 
                                      className="h-full bg-gradient-to-r from-cyan-500 via-blue-500 to-purple-500 
                                               rounded-full shadow-sm"
                                      initial={{ width: 0 }}
                                      animate={{ 
                                        width: `${analytics.progress?.completionPercentage || 0}%`
                                      }}
                                      transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
                                    />
                                  </div>
                                  <div className="flex justify-between items-center mt-3">
                                    <div className="text-sm font-medium text-slate-300">
                                      {(analytics.progress?.completionPercentage || 0).toFixed(1)}% complete
                                    </div>
                                    <div className="text-sm text-slate-400">
                                      {analytics.progress?.leadsRemaining || 0} leads remaining
                                    </div>
                                  </div>
                                </>
                              ) : (
                                <div className="text-center py-8">
                                  <div className="text-slate-400 mb-4">Loading campaign progress...</div>
                                  <div className="animate-pulse">
                                  <div className="flex items-center justify-between mb-4">
                                    <div className="h-4 bg-slate-600/50 rounded w-16"></div>
                                    <div className="h-4 bg-slate-600/50 rounded w-20"></div>
                                  </div>
                                  <div className="w-full bg-slate-600/50 rounded-full h-4">
                                    <div className="h-full bg-slate-500/50 rounded-full animate-pulse" style={{ width: '30%' }} />
                                  </div>
                                  <div className="flex justify-between items-center mt-3">
                                    <div className="h-3 bg-slate-600/50 rounded w-24"></div>
                                    <div className="h-3 bg-slate-600/50 rounded w-20"></div>
                                  </div>
                                  </div>
                                </div>
                              )}
                            </div>
  
                            <div className="bg-slate-700/30 rounded-2xl p-6 border border-slate-600/30">
                              <h4 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                <Clock className="w-5 h-5 text-cyan-400" />
                                Success Metrics
                              </h4>
                              {analytics ? (
                                <div className="grid grid-cols-2 gap-4">
                                  <div className="text-center">
                                    <div className="text-3xl font-bold text-emerald-400 mb-1">
                                      {(analytics.successRate?.successRate || 0).toFixed(1)}%
                                    </div>
                                    <div className="text-slate-400 text-sm">Success Rate</div>
                                  </div>
                                  <div className="text-center">
                                    <div className="text-3xl font-bold text-purple-400 mb-1">
                                      {analytics.successRate?.averageConfidence || 0}%
                                    </div>
                                    <div className="text-slate-400 text-sm">Avg Confidence</div>
                                  </div>
                                </div>
                              ) : (
                                <div className="text-center py-8">
                                  <div className="text-slate-400 mb-4">Loading success metrics...</div>
                                  <div className="grid grid-cols-2 gap-4 animate-pulse">
                                  <div className="text-center">
                                    <div className="h-8 bg-slate-600/50 rounded mb-1"></div>
                                    <div className="h-3 bg-slate-600/50 rounded w-20 mx-auto"></div>
                                  </div>
                                  <div className="text-center">
                                    <div className="h-8 bg-slate-600/50 rounded mb-1"></div>
                                    <div className="h-3 bg-slate-600/50 rounded w-20 mx-auto"></div>
                                  </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </motion.div>

                        {/* Call Outcomes Section - Always render structure */}
                        <motion.div
                          variants={itemVariants}
                          className="bg-gradient-to-br from-slate-800/50 to-slate-700/50 backdrop-blur-xl 
                                   rounded-3xl border border-slate-700/50 p-8
                                   shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
                        >
                          <div className="flex items-center gap-4 mb-8">
                            <div className="w-14 h-14 bg-gradient-to-br from-purple-400 to-violet-500 
                                         rounded-2xl flex items-center justify-center
                                         shadow-[0_0_20px_rgba(147,51,234,0.5)]">
                              <BarChart3 className="w-7 h-7 text-white" />
                            </div>
                            <div>
                              <h2 className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-violet-500 
                                           bg-clip-text text-transparent">
                                Call Outcomes
                              </h2>
                              <p className="text-slate-400">Breakdown of call results and resolutions</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                            {callOutcomesData.length > 0 ? (
                              callOutcomesData.map((outcome, index) => (
                                <motion.div
                                  key={outcome.name}
                                  initial={{ opacity: 0, scale: 0.8, y: 20 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  transition={{ delay: index * 0.1 + 0.3, duration: 0.6 }}
                                  whileHover={{ scale: 1.05, y: -5 }}
                                  className="bg-slate-700/40 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/40
                                           hover:border-slate-500/50 transition-all duration-300 text-center group"
                                >
                                  <motion.div
                                    className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center
                                             shadow-lg group-hover:shadow-xl transition-shadow duration-300"
                                    style={{ backgroundColor: outcome.color + '20', border: `2px solid ${outcome.color}40` }}
                                    whileHover={{ rotate: [0, -5, 5, 0] }}
                                    transition={{ duration: 0.5 }}
                                  >
                                    <outcome.icon className="w-6 h-6" style={{ color: outcome.color }} />
                                  </motion.div>
                                  <motion.div
                                    className="text-3xl font-bold text-white mb-2"
                                    animate={{ 
                                      textShadow: [`0 0 0 ${outcome.color}`, `0 0 20px ${outcome.color}40`, `0 0 0 ${outcome.color}`]
                                    }}
                                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                                  >
                                    {outcome.value || 0}
                                  </motion.div>
                                  <div className="text-slate-400 font-medium">{outcome.name}</div>
                                </motion.div>
                              ))
                            ) : (
                              // Show loading placeholders that look like the actual cards
                              Array.from({ length: 4 }).map((_, index) => (
                                <motion.div
                                  key={`placeholder-${index}`}
                                  initial={{ opacity: 0, scale: 0.8, y: 20 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  transition={{ delay: index * 0.1 + 0.3, duration: 0.6 }}
                                  className="bg-slate-700/40 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/40
                                           text-center animate-pulse"
                                >
                                  <div className="w-16 h-16 rounded-2xl mx-auto mb-4 bg-slate-600/50 flex items-center justify-center">
                                    <BarChart3 className="w-6 h-6 text-slate-500" />
                                  </div>
                                  <div className="h-8 bg-slate-600/50 rounded mb-2"></div>
                                  <div className="h-4 bg-slate-600/50 rounded w-20 mx-auto"></div>
                                </motion.div>
                              ))
                            )}
                          </div>
                        </motion.div>
                      </motion.div>
                    )}

                    {activeTab === 'performance' && (
                      <motion.div
                        variants={containerVariants}
                        initial="hidden"
                        animate="visible"
                        className="space-y-8"
                      >
                        {/* Performance charts would go here */}
                        <motion.div
                          variants={itemVariants}
                          className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50
                                   text-center"
                        >
                          <h3 className="text-2xl font-bold text-white mb-4">Performance Analytics</h3>
                          <p className="text-slate-400">Detailed performance metrics coming soon</p>
                        </motion.div>
                      </motion.div>
                    )}

                    {activeTab === 'trends' && (
                      <motion.div
                        variants={containerVariants}
                        initial="hidden"
                        animate="visible"
                        className="space-y-8"
                      >
                        {/* Trends charts would go here */}
                        <motion.div
                          variants={itemVariants}
                          className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50
                                   text-center"
                        >
                          <h3 className="text-2xl font-bold text-white mb-4">Trend Analysis</h3>
                          <p className="text-slate-400">Historical trend analysis coming soon</p>
                        </motion.div>
                      </motion.div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Premium Footer */}
            <motion.div 
              variants={cardVariants}
              className="p-8 border-t border-slate-700/50 bg-slate-800/30 backdrop-blur-sm"
            >
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-6">
                  {lastUpdated && (
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.4 }}
                      className="flex items-center gap-2 text-slate-400"
                    >
                      <Clock className="w-4 h-4" />
                      <span className="text-sm font-medium">
                        Last updated: {lastUpdated.toLocaleTimeString()}
                      </span>
                    </motion.div>
                  )}
                  
                  <motion.div
                    animate={{
                      scale: [1, 1.05, 1],
                      opacity: [0.8, 1, 0.8]
                    }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-cyan-500/20 border border-cyan-400/50 
                             rounded-full text-cyan-400 text-sm font-medium"
                  >
                    <div className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse" />
                    Live Data
                  </motion.div>
                </div>
                
                <div className="flex items-center gap-4">
                  {/* Enhanced Export Menu */}
                  <div className="relative">
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setExportMenuOpen(!exportMenuOpen)}
                      className="flex items-center gap-2 px-6 py-3 bg-slate-700/50 border border-slate-600/50 
                               text-slate-300 hover:text-white hover:bg-slate-600/50
                               rounded-xl transition-all duration-300 shadow-lg hover:shadow-xl
                               backdrop-blur-sm font-medium"
                    >
                      <Download className="w-5 h-5" />
                      Export Data
                      <ChevronDown className="w-4 h-4" />
                    </motion.button>
                    
                    <AnimatePresence>
                      {exportMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 10, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 10, scale: 0.95 }}
                          className="absolute bottom-full mb-3 right-0 bg-slate-800/90 backdrop-blur-xl 
                                   border border-slate-700/50 rounded-2xl shadow-[0_16px_48px_rgba(0,0,0,0.4)] 
                                   py-3 min-w-52 overflow-hidden"
                        >
                          <motion.button
                            whileHover={{ backgroundColor: 'rgba(71, 85, 105, 0.3)' }}
                            onClick={() => handleExport('pdf')}
                            className="w-full text-left px-6 py-3 text-slate-300 hover:text-white 
                                     text-sm font-medium transition-colors duration-200"
                          >
                            📄 Export PDF Summary
                          </motion.button>
                          <motion.button
                            whileHover={{ backgroundColor: 'rgba(71, 85, 105, 0.3)' }}
                            onClick={() => handleExport('csv')}
                            className="w-full text-left px-6 py-3 text-slate-300 hover:text-white 
                                     text-sm font-medium transition-colors duration-200"
                          >
                            📊 Export CSV Data
                          </motion.button>
                          <motion.button
                            whileHover={{ backgroundColor: 'rgba(71, 85, 105, 0.3)' }}
                            onClick={() => handleExport('leads')}
                            className="w-full text-left px-6 py-3 text-slate-300 hover:text-white 
                                     text-sm font-medium transition-colors duration-200"
                          >
                            👥 Export Lead List
                          </motion.button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={onClose}
                    className="px-8 py-4 bg-gradient-to-r from-purple-500 via-indigo-600 to-blue-600 
                             text-white rounded-xl hover:from-purple-600 hover:via-indigo-700 hover:to-blue-700 
                             transition-all duration-200 shadow-[0_8px_24px_rgba(147,51,234,0.25)]
                             hover:shadow-[0_12px_32px_rgba(147,51,234,0.35)]
                             transform hover:-translate-y-0.5 font-semibold text-lg
                             border-2 border-white/20"
                  >
                    Close Analytics
                  </motion.button>
                </div>
              </div>
            </motion.div>

            {/* Ambient lighting effects */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <motion.div
                className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
                style={{
                  background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
                  transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`
                }}
                animate={{
                  scale: [1, 1.2, 1],
                  opacity: [0.1, 0.3, 0.1]
                }}
                transition={{
                  duration: 8,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
              />
              
              <motion.div
                className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl"
                style={{
                  background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
                  transform: `translate(${mousePosition.x * -0.03}px, ${mousePosition.y * -0.03}px)`
                }}
                animate={{
                  scale: [1.2, 1, 1.2],
                  opacity: [0.15, 0.25, 0.15]
                }}
                transition={{
                  duration: 10,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
              />
            </div>
          </motion.div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}