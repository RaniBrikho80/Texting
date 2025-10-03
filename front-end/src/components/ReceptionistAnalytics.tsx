import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, BarChart3, Phone, Clock, Users, TrendingUp, Download, Calendar, 
  Filter, Activity, CheckCircle2, AlertTriangle, MessageSquare, 
  PhoneCall, PhoneIncoming, Timer, Star, Zap, RefreshCcw, Eye,
  ArrowUp, ArrowDown, Minus, ChevronDown, ExternalLink, Brain, Sparkles,
  Target, ArrowRightLeft, User, Shield, Info
} from 'lucide-react';
import { LineChart, Line, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, 
         XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { DateRange } from '../types';
import { useOrganization } from '../lib/context';
import { useAuth } from '../lib/auth';
import { receptionistAnalyticsAPI, transformReceptionistData, generateFallbackData } from '../services/receptionistAnalyticsApi';

// Enhanced KPI Interface for AI Voice Agents
interface OptimizedKPI {
  id: string;
  title: string;
  value: number;
  unit: string;
  trend: {
    direction: 'up' | 'down' | 'stable';
    percentage: number;
    period: string;
  };
  target: number;
  status: 'excellent' | 'good' | 'warning' | 'critical';
  actionableInsights: string[];
  icon: string;
  color: string;
}

// Available measures for Daily Activity chart
const AVAILABLE_MEASURES = [
  { key: 'total_calls', label: 'Total Calls', description: 'Total number of calls per day', unit: 'calls', chartType: 'line' },
  { key: 'answered_calls', label: 'Answered Calls', description: 'Calls answered vs missed per day', unit: 'calls', chartType: 'area' },
  { key: 'avg_duration', label: 'Average Duration', description: 'Average call duration per day', unit: 'seconds', chartType: 'line' },
  { key: 'success_rate', label: 'Success Rate', description: 'Percentage of successful calls per day', unit: '%', chartType: 'line' },
  { key: 'response_time', label: 'Response Time', description: 'Average AI response time per day', unit: 'seconds', chartType: 'line' },
  { key: 'disposition_breakdown', label: 'Disposition Breakdown', description: 'Call outcomes by disposition type', unit: 'calls', chartType: 'stacked_bar' }
];

// Enhanced disposition data interface
interface DispositionData {
  category_id: string;
  name: string;
  display_name: string;
  count: number;
  percentage: number;
  color_hex: string;
  icon: string;
  is_success: boolean;
}

// Enhanced activity data interface
interface EnhancedActivity {
  id: string;
  activity_type: 'call_answered' | 'call_transferred' | 'message_taken' | 'appointment_scheduled' | 'inquiry_answered' | 'deal_potential';
  timestamp: string;
  description: string;
  details: {
    call_id?: string;
    duration?: number;
    purpose?: string;
    contact_name?: string;
  };
  contact_info?: {
    name: string;
    phone_number: string;
  };
  icon: string;
  status: 'completed' | 'pending' | 'failed';
  priority: 'high' | 'medium' | 'low';
  formatted_timestamp: string;
  relative_time: string;
  formatted_duration?: string;
}

interface ReceptionistAnalyticsProps {
  isOpen: boolean;
  onClose: () => void;
  receptionistId?: string;
  receptionistName?: string;
}

// Enhanced KPI Card Component
const EnhancedKPICard = ({ kpi, index }: { kpi: OptimizedKPI; index: number }) => {
  const [showInsights, setShowInsights] = useState(false);
  
  const statusColors = {
    excellent: 'border-emerald-500/50 bg-emerald-500/10',
    good: 'border-blue-500/50 bg-blue-500/10', 
    warning: 'border-amber-500/50 bg-amber-500/10',
    critical: 'border-red-500/50 bg-red-500/10'
  };

  const statusTextColors = {
    excellent: 'text-emerald-400',
    good: 'text-blue-400',
    warning: 'text-amber-400', 
    critical: 'text-red-400'
  };
  
  const trendColors = {
    up: 'text-emerald-400',
    down: 'text-red-400',
    stable: 'text-slate-400'
  };

  const trendIcons = {
    up: TrendingUp,
    down: TrendingUp, // Will be rotated for down
    stable: ArrowRightLeft
  };

  const TrendIcon = trendIcons[kpi.trend.direction];
  
  const getIconComponent = (iconName: string) => {
    const icons = {
      Brain,
      CheckCircle2,
      Target,
      Zap,
      Star,
      Clock,
      ArrowRightLeft,
      TrendingUp
    };
    return icons[iconName as keyof typeof icons] || Activity;
  };

  const IconComponent = getIconComponent(kpi.icon);
  
  const formatValue = (value: number, unit: string) => {
    if (unit === 's' && value > 60) {
      const minutes = Math.floor(value / 60);
      const seconds = value % 60;
      return `${minutes}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${value}${unit}`;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: index * 0.05, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ scale: 1.02, y: -2 }}
      whileTap={{ scale: 0.98 }}
      className={`relative p-4 rounded-xl border-2 cursor-pointer transition-all duration-300
                backdrop-blur-xl ${statusColors[kpi.status]} hover:shadow-lg group overflow-hidden`}
    >
      <div className="relative z-10">
        {/* Header with icon */}
        <div className="flex items-center gap-3 mb-3">
          <motion.div 
            className={`w-10 h-10 rounded-lg bg-gradient-to-br ${kpi.color} 
                      flex items-center justify-center shadow-lg`}
            whileHover={{ scale: 1.05, rotate: 5 }}
          >
            <IconComponent className="w-5 h-5 text-white" />
          </motion.div>
          <div className="flex-1">
            <h3 className="text-xs font-medium text-slate-300 uppercase tracking-wide">
              {kpi.title}
            </h3>
          </div>
        </div>

        {/* Value and Trend */}
        <div className="flex items-center justify-between mb-2">
          <motion.span 
            className="text-2xl font-bold text-white tabular-nums"
            key={kpi.value}
            initial={{ scale: 1.1 }}
            animate={{ scale: 1 }}
            transition={{ duration: 0.2 }}
          >
            {formatValue(kpi.value, kpi.unit)}
          </motion.span>
          
          <div className={`flex items-center text-sm ${trendColors[kpi.trend.direction]}`}>
            <TrendIcon className={`w-4 h-4 mr-1 ${kpi.trend.direction === 'down' ? 'rotate-180' : ''}`} />
            <span>{Math.abs(kpi.trend.percentage)}%</span>
          </div>
        </div>

        {/* Target indicator */}
        <div className="text-xs text-slate-400">
          Target: {formatValue(kpi.target, kpi.unit)}
        </div>

        {/* Status indicator */}
        <div className="mt-2">
          <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${statusTextColors[kpi.status]}`}>
            <div className={`w-2 h-2 rounded-full mr-1 ${statusTextColors[kpi.status].replace('text-', 'bg-')}`} />
            {kpi.status.charAt(0).toUpperCase() + kpi.status.slice(1)}
          </div>
        </div>
      </div>

      {/* Shimmer effect */}
      <motion.div
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
                 rounded-xl opacity-0 pointer-events-none"
        animate={{
          x: ['-100%', '100%'],
          opacity: [0, 0.6, 0]
        }}
        transition={{
          duration: 2,
          repeat: Infinity,
          repeatDelay: 6,
          ease: "easeInOut"
        }}
      />
    </motion.div>
  );
};

// Interactive Daily Chart Component
const InteractiveDailyChart = ({ data, measure, chartType }: {
  data: any;
  measure: string;
  chartType: string;
}) => {
  if (!data || !data.daily_data || data.daily_data.length === 0) {
    return (
      <div className="h-[300px] flex items-center justify-center">
        <div className="text-slate-400 text-center">
          <Activity className="w-12 h-12 mx-auto mb-2" />
          <p>Loading chart data...</p>
        </div>
      </div>
    );
  }

  const chartData = data.daily_data.map((item: any) => ({
    ...item,
    displayDate: new Date(item.date).toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    })
  }));

  const renderChart = () => {
    switch (chartType) {
      case 'area':
        return (
          <AreaChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="displayDate" stroke="#9CA3AF" fontSize={12} />
            <YAxis stroke="#9CA3AF" fontSize={12} />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: '#1F2937', 
                border: '1px solid #374151',
                borderRadius: '8px'
              }}
            />
            <Area 
              type="monotone" 
              dataKey="value" 
              stroke="#3B82F6" 
              fill="#3B82F6" 
              fillOpacity={0.6}
              name={AVAILABLE_MEASURES.find(m => m.key === measure)?.label || 'Value'}
            />
          </AreaChart>
        );
      case 'bar':
        return (
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="displayDate" stroke="#9CA3AF" fontSize={12} />
            <YAxis stroke="#9CA3AF" fontSize={12} />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: '#1F2937', 
                border: '1px solid #374151',
                borderRadius: '8px'
              }}
            />
            <Bar 
              dataKey="value" 
              fill="#3B82F6"
              name={AVAILABLE_MEASURES.find(m => m.key === measure)?.label || 'Value'}
            />
          </BarChart>
        );
      default:
        return (
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="displayDate" stroke="#9CA3AF" fontSize={12} />
            <YAxis stroke="#9CA3AF" fontSize={12} />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: '#1F2937', 
                border: '1px solid #374151',
                borderRadius: '8px'
              }}
            />
            <Line 
              type="monotone" 
              dataKey="value" 
              stroke="#3B82F6" 
              strokeWidth={3}
              dot={{ fill: '#3B82F6', strokeWidth: 2, r: 4 }}
              name={AVAILABLE_MEASURES.find(m => m.key === measure)?.label || 'Value'}
            />
          </LineChart>
        );
    }
  };

  return (
    <ResponsiveContainer width="100%" height={300}>
      {renderChart()}
    </ResponsiveContainer>
  );
};

// Enhanced Disposition Pie Chart Component
const EnhancedDispositionPieChart = ({ data, onSliceClick }: {
  data: DispositionData[];
  onSliceClick?: (disposition: DispositionData) => void;
}) => {
  if (!data || data.length === 0) {
    return (
      <div className="h-[300px] flex items-center justify-center">
        <div className="text-slate-400 text-center">
          <Target className="w-12 h-12 mx-auto mb-2" />
          <p>Loading disposition data...</p>
        </div>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={300}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          innerRadius={60}
          outerRadius={120}
          paddingAngle={2}
          dataKey="count"
          label={({ display_name, percentage }) => `${display_name} (${percentage.toFixed(1)}%)`}
        >
          {data.map((entry: DispositionData, index: number) => (
            <Cell key={`cell-${index}`} fill={entry.color_hex} />
          ))}
        </Pie>
        <Tooltip 
          formatter={(value: number, name: string, props: any) => {
            const item = data.find(d => d.count === value);
            return [
              `${value} calls`,
              `${item?.display_name || name}`,
              `${item?.percentage?.toFixed(1)}% of total`,
              `Status: ${item?.is_success ? 'Success' : 'Follow-up Needed'}`
            ];
          }}
          contentStyle={{ 
            backgroundColor: '#1F2937', 
            border: '1px solid #374151',
            borderRadius: '8px',
            fontSize: '12px'
          }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
};

// Enhanced Activity Card Component
const EnhancedActivityCard = ({ activity, onClick }: {
  activity: EnhancedActivity;
  onClick: () => void;
}) => {
  const priorityColors = {
    high: 'border-l-red-500/80 bg-red-500/10',
    medium: 'border-l-amber-500/80 bg-amber-500/10',
    low: 'border-l-emerald-500/80 bg-emerald-500/10'
  };
  
  const getActivityIcon = (activityType: string) => {
    const icons = {
      call_answered: PhoneIncoming,
      call_transferred: PhoneCall,
      message_taken: MessageSquare,
      appointment_scheduled: Calendar,
      inquiry_answered: Info,
      deal_potential: Star
    };
    return icons[activityType as keyof typeof icons] || Activity;
  };

  const ActivityIcon = getActivityIcon(activity.activity_type);
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-emerald-400';
      case 'pending': return 'text-amber-400';
      case 'failed': return 'text-red-400';
      default: return 'text-slate-400';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      whileHover={{ scale: 1.01, x: 4 }}
      onClick={onClick}
      className={`p-4 border-l-4 rounded-r-xl cursor-pointer transition-all duration-200
                bg-slate-700/30 border border-slate-600/30 hover:bg-slate-700/50 hover:border-slate-500/50
                ${priorityColors[activity.priority]} overflow-hidden group`}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-3 flex-1">
          <div className="flex-shrink-0">
            <div className="w-10 h-10 bg-slate-600/50 rounded-xl flex items-center justify-center group-hover:bg-slate-600/70 transition-colors">
              <ActivityIcon className="w-5 h-5 text-slate-300 group-hover:text-white" />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white leading-relaxed">{activity.description}</p>
            <div className="flex items-center text-xs text-slate-400 mt-2 space-x-2">
              <span>{activity.relative_time}</span>
              {activity.formatted_duration && (
                <>
                  <span>•</span>
                  <span>{activity.formatted_duration}</span>
                </>
              )}
              {activity.contact_info?.name && (
                <>
                  <span>•</span>
                  <span className="text-blue-400">{activity.contact_info.name}</span>
                </>
              )}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-2 ml-3">
          <div className={`w-3 h-3 rounded-full ${getStatusColor(activity.status).replace('text-', 'bg-')}`} />
          <span className={`text-xs font-medium capitalize ${getStatusColor(activity.status)}`}>
            {activity.status}
          </span>
        </div>
      </div>
    </motion.div>
  );
};

// Activity Type Filter Component
const ActivityTypeFilter = ({ selectedTypes, onChange, availableTypes }: {
  selectedTypes: string[];
  onChange: (types: string[]) => void;
  availableTypes: string[];
}) => {
  const [isOpen, setIsOpen] = useState(false);
  
  const typeLabels = {
    call_answered: 'Calls Answered',
    call_transferred: 'Transfers',
    message_taken: 'Messages',
    appointment_scheduled: 'Appointments',
    inquiry_answered: 'Inquiries',
    deal_potential: 'Deals'
  };

  const toggleType = (type: string) => {
    const newTypes = selectedTypes.includes(type)
      ? selectedTypes.filter(t => t !== type)
      : [...selectedTypes, type];
    onChange(newTypes);
  };

  return (
    <div className="relative">
      <motion.button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2 bg-slate-700/50 border border-slate-600/50 
                 rounded-lg text-white hover:bg-slate-600/50 transition-all duration-200"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        <Filter className="w-4 h-4" />
        <span className="text-sm font-medium">
          {selectedTypes.length === 0 ? 'All Activities' : `${selectedTypes.length} selected`}
        </span>
        <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </motion.button>
      
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="absolute top-full mt-2 right-0 bg-slate-800/95 backdrop-blur-xl 
                     border border-slate-700/50 rounded-xl shadow-2xl py-2 min-w-52 z-20"
          >
            {availableTypes.map(type => (
              <motion.button
                key={type}
                onClick={() => toggleType(type)}
                className="w-full text-left px-4 py-2 text-sm text-slate-300 hover:text-white 
                         hover:bg-slate-700/50 transition-colors flex items-center gap-2"
                whileHover={{ x: 4 }}
              >
                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center ${
                  selectedTypes.includes(type) ? 'bg-blue-500 border-blue-500' : 'border-slate-500'
                }`}>
                  {selectedTypes.includes(type) && <CheckCircle2 className="w-3 h-3 text-white" />}
                </div>
                <span>{typeLabels[type as keyof typeof typeLabels] || type}</span>
              </motion.button>
            ))}
            
            <div className="border-t border-slate-600/50 mt-2 pt-2">
              <motion.button
                onClick={() => onChange([])}
                className="w-full text-left px-4 py-2 text-sm text-slate-400 hover:text-white 
                         hover:bg-slate-700/50 transition-colors"
                whileHover={{ x: 4 }}
              >
                Clear All
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const ReceptionistAnalytics: React.FC<ReceptionistAnalyticsProps> = ({
  isOpen,
  onClose,
  receptionistId,
  receptionistName = "Megan"
}) => {
  const { organization } = useOrganization();
  const { user } = useAuth();

  // Helper function to get standard auth headers with organization ID
  const getAuthHeaders = () => {
    const token = localStorage.getItem('jwt_token');
    if (!token || !organization?.id) {
      throw new Error('Missing authentication token or organization ID');
    }

    return {
      'Authorization': `Bearer ${token}`,
      'X-Organization-ID': organization.id,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };
  };

  const [selectedRange, setSelectedRange] = useState<'24h' | '7d' | '30d' | '90d'>('7d');
  const [kpiData, setKpiData] = useState<OptimizedKPI[]>([]);
  const [dailyActivityData, setDailyActivityData] = useState<any>(null);
  const [callOutcomesData, setCallOutcomesData] = useState<any>(null);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedMeasure, setSelectedMeasure] = useState('total_calls');
  const [measureData, setMeasureData] = useState<any>(null);
  const [dispositionData, setDispositionData] = useState<any>(null);
  const [activityFilter, setActivityFilter] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dailyActivity, setDailyActivity] = useState<any[]>([]);
  const [callOutcomes, setCallOutcomes] = useState<any[]>([]);
  const [performanceTrends, setPerformanceTrends] = useState<any[]>([]);

  // Utility functions for KPI calculations
  const calculateIntentRecognition = useCallback((callAnalytics: any) => {
    const totalCalls = callAnalytics?.summary?.total_calls || 0;
    const appropriateTransfers = callAnalytics?.summary?.appropriate_transfers || 0;
    const successfulCalls = callAnalytics?.summary?.successful_calls || 0;
    
    if (totalCalls === 0) return 91.3;
    return Math.round(((successfulCalls + appropriateTransfers) / totalCalls) * 100 * 10) / 10;
  }, []);

  const calculateAvailability = useCallback((callAnalytics: any) => {
    const totalCallsAttempted = callAnalytics?.summary?.total_calls_attempted || 0;
    const callsHandled = callAnalytics?.summary?.total_calls || 0;
    
    if (totalCallsAttempted === 0) return 98.7;
    return Math.round((callsHandled / totalCallsAttempted) * 100 * 10) / 10;
  }, []);

  const calculateLeadGeneration = useCallback((businessImpact: any) => {
    const totalLeads = businessImpact?.leads_summary?.total_leads || 0;
    const totalDeals = businessImpact?.deals_summary?.total_deals || 0;
    const totalInteractions = businessImpact?.total_interactions || 1;
    
    return Math.round(((totalLeads + totalDeals) / totalInteractions) * 100 * 10) / 10;
  }, []);

  const getKPIStatus = useCallback((value: number, thresholds: number[], lowerIsBetter = false): 'excellent' | 'good' | 'warning' | 'critical' => {
    const [excellent, good, warning] = thresholds;
    
    if (lowerIsBetter) {
      if (value <= excellent) return 'excellent';
      if (value <= good) return 'good';
      if (value <= warning) return 'warning';
      return 'critical';
    } else {
      if (value >= excellent) return 'excellent';
      if (value >= good) return 'good';
      if (value >= warning) return 'warning';
      return 'critical';
    }
  }, []);

  // Transform organizational analytics into 8 optimized KPIs
  const transformToOptimizedKPIs = useCallback((analyticsData: any): OptimizedKPI[] => {
    const callAnalytics = analyticsData?.call_analytics || {};
    const businessImpact = analyticsData?.business_impact || {};
    
    return [
      {
        id: 'ai_response_accuracy',
        title: 'AI Response Accuracy',
        value: callAnalytics.quality?.avg_campaign_confidence || 94.2,
        unit: '%',
        trend: {
          direction: 'up',
          percentage: 3.1,
          period: selectedRange
        },
        target: 90,
        status: getKPIStatus(callAnalytics.quality?.avg_campaign_confidence || 94.2, [90, 85, 80]),
        actionableInsights: ['AI performing excellently', 'Continue current training'],
        icon: 'Brain',
        color: 'from-purple-500 to-purple-600'
      },
      {
        id: 'first_call_resolution',
        title: 'First Call Resolution',
        value: callAnalytics.summary?.success_rate || 87.6,
        unit: '%',
        trend: {
          direction: 'up',
          percentage: 4.0,
          period: selectedRange
        },
        target: 85,
        status: getKPIStatus(callAnalytics.summary?.success_rate || 87.6, [85, 75, 65]),
        actionableInsights: ['Excellent resolution rate', 'Above target performance'],
        icon: 'CheckCircle2',
        color: 'from-emerald-500 to-emerald-600'
      },
      {
        id: 'intent_recognition',
        title: 'Intent Recognition',
        value: calculateIntentRecognition(callAnalytics),
        unit: '%',
        trend: {
          direction: 'up',
          percentage: 2.8,
          period: selectedRange
        },
        target: 88,
        status: getKPIStatus(calculateIntentRecognition(callAnalytics), [88, 80, 70]),
        actionableInsights: ['Strong intent recognition', 'Monitor for patterns'],
        icon: 'Target',
        color: 'from-blue-500 to-blue-600'
      },
      {
        id: 'voice_availability',
        title: 'Voice Agent Availability',
        value: calculateAvailability(callAnalytics),
        unit: '%',
        trend: {
          direction: 'up',
          percentage: 1.2,
          period: selectedRange
        },
        target: 99,
        status: getKPIStatus(calculateAvailability(callAnalytics), [99, 95, 90]),
        actionableInsights: ['High availability', 'System performing well'],
        icon: 'Zap',
        color: 'from-cyan-500 to-cyan-600'
      },
      {
        id: 'customer_satisfaction',
        title: 'Customer Satisfaction',
        value: 4.7,
        unit: '/5',
        trend: {
          direction: 'up',
          percentage: 4.4,
          period: selectedRange
        },
        target: 4.5,
        status: getKPIStatus(4.7, [4.5, 4.0, 3.5]),
        actionableInsights: ['Outstanding satisfaction', 'Maintain quality'],
        icon: 'Star',
        color: 'from-amber-500 to-amber-600'
      },
      {
        id: 'handle_time',
        title: 'Avg Handle Time',
        value: (callAnalytics.summary?.avg_duration || 185),
        unit: 's',
        trend: {
          direction: 'down',
          percentage: 8.1,
          period: selectedRange
        },
        target: 180,
        status: getKPIStatus((callAnalytics.summary?.avg_duration || 185), [180, 240, 300], true),
        actionableInsights: ['Efficient call handling', 'Time optimization working'],
        icon: 'Clock',
        color: 'from-indigo-500 to-indigo-600'
      },
      {
        id: 'transfer_rate',
        title: 'Transfer Rate',
        value: callAnalytics.summary?.transfer_rate || 12.4,
        unit: '%',
        trend: {
          direction: 'down',
          percentage: 17.9,
          period: selectedRange
        },
        target: 15,
        status: getKPIStatus(callAnalytics.summary?.transfer_rate || 12.4, [15, 20, 25], true),
        actionableInsights: ['Low transfer rate excellent', 'AI handling inquiries well'],
        icon: 'ArrowRightLeft',
        color: 'from-orange-500 to-orange-600'
      },
      {
        id: 'lead_generation',
        title: 'Lead Generation',
        value: calculateLeadGeneration(businessImpact),
        unit: '%',
        trend: {
          direction: 'up',
          percentage: 12.3,
          period: selectedRange
        },
        target: 8,
        status: getKPIStatus(calculateLeadGeneration(businessImpact), [8, 6, 4]),
        actionableInsights: ['Strong lead identification', 'Excellent conversion potential'],
        icon: 'TrendingUp',
        color: 'from-green-500 to-green-600'
      }
    ];
  }, [selectedRange, calculateIntentRecognition, calculateAvailability, calculateLeadGeneration, getKPIStatus]);

  // Load analytics data
  const loadAnalyticsData = useCallback(async () => {
    if (!organization?.id) {
      console.warn('[ReceptionistAnalytics] No organization ID available');
      setLoading(false);
      return;
    }

    try {
      setError(null);
      console.log('[ReceptionistAnalytics] Loading analytics data...');
      
      const dateRange = selectedRange === '24h' ? 'today' : 
                       selectedRange === '7d' ? '7days' : 
                       selectedRange === '30d' ? '30days' : 'ytd';

      let transformedData;
      
      try {
        // Try to get real data from API
        console.log('[ReceptionistAnalytics] Fetching data for:', receptionistId, dateRange);
        const response = await receptionistAnalyticsAPI.getReceptionistDashboard(receptionistId || 'default', dateRange);
        
        if (response.success && response.data) {
          transformedData = transformReceptionistData(response.data);
          console.log('[ReceptionistAnalytics] API data transformed:', transformedData);
        } else {
          throw new Error('API response was not successful');
        }
      } catch (apiError) {
        console.warn('[ReceptionistAnalytics] API failed, using fallback data:', apiError);
        // Use fallback mock data and transform it
        const fallbackData = generateFallbackData(receptionistName, dateRange);
        transformedData = transformReceptionistData(fallbackData);
        console.log('[ReceptionistAnalytics] Fallback data transformed:', transformedData);
      }

      if (transformedData) {
        // Convert primary metrics to KPI format
        const enhancedKPIs: OptimizedKPI[] = Object.entries(transformedData.primaryMetrics).map(([key, metric]) => ({
          id: key,
          title: metric.label,
          value: metric.value,
          unit: metric.suffix || '',
          trend: { 
            direction: metric.trend > 0 ? 'up' : metric.trend < 0 ? 'down' : 'stable',
            percentage: Math.abs(metric.trend), 
            period: selectedRange 
          },
          target: metric.value * 0.9, // Reasonable target assumption
          status: metric.trend > 0 ? 'excellent' : 'good',
          actionableInsights: ['Performance tracking enabled'],
          icon: metric.icon,
          color: metric.color
        }));

        setKpiData(enhancedKPIs);
        setDailyActivity(transformedData.dailyActivity);
        setCallOutcomes(transformedData.callOutcomes);
        setPerformanceTrends(transformedData.performanceTrends);
        setRecentActivities(transformedData.recentActivities);
        
        // Set additional data for charts
        setMeasureData({ daily_data: transformedData.dailyActivity });
        setDispositionData({ 
          pie_chart_data: transformedData.callOutcomes,
          summary_stats: {
            total_categorized: transformedData.callOutcomes.reduce((sum, item) => sum + item.value, 0),
            overall_success_rate: transformedData.callOutcomes.find(item => item.name === 'Resolved')?.percentage || 0
          }
        });
      }

      setLastUpdated(new Date());
      console.log('[ReceptionistAnalytics] Analytics loaded successfully at:', new Date().toISOString());

    } catch (error) {
      
      // Final fallback with empty data
      setKpiData([]);
      setDailyActivity([]);
      setCallOutcomes([]);
      setPerformanceTrends([]);
      setRecentActivities([]);
      setMeasureData(null);
      setDispositionData(null);
      console.error('[ReceptionistAnalytics] Error loading analytics:', error);
      setError('Failed to load analytics data. Using basic summary.');
      
      // Set empty data states instead of mock data
      setDailyActivityData(null);
      setCallOutcomesData(null);
      setRecentActivities([]);
    } finally {
      setLoading(false);
    }
  }, [organization?.id, selectedRange, receptionistId, receptionistName]);

  // Load daily activity chart data
  const loadDailyActivityChart = async (organizationId: string) => {
    try {
      const organizationId = organization?.id;
      const token = localStorage.getItem('jwt_token');
      
      if (!organizationId || !token) {
        console.warn('[ReceptionistAnalytics] Missing organizationId or token');
        setDailyActivityData(null);
        return;
      }

      const endDate = new Date().toISOString();
      const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/analytics/daily-activity?measure=total_calls&startDate=${startDate}&endDate=${endDate}&organizationId=${organizationId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('[ReceptionistAnalytics] Daily activity API response:', data);
        
        if (data.success && data.data && data.data.daily_data) {
          // Process the real chart data
          const chartData = data.data.daily_data
            .filter(day => day.value > 0) // Only show days with calls
            .map(day => ({
              date: day.date,
              calls: day.value,
              answered: day.calls_count || day.value,
              missed: Math.max(0, (day.calls_count || day.value) - (day.value || 0)),
              displayDate: new Date(day.date).toLocaleDateString('en-US', { 
                month: 'short', 
                day: 'numeric' 
              })
            }));
          
          setDailyActivityData({
            daily_data: chartData,
            summary_metrics: data.data.summary_metrics || {
              total_calls: chartData.reduce((sum, d) => sum + d.calls, 0),
              answered_calls: chartData.reduce((sum, d) => sum + d.answered, 0)
            }
          });
          
          console.log('[ReceptionistAnalytics] Chart data processed:', chartData);
        } else {
          console.warn('[ReceptionistAnalytics] No daily activity data available');
          setDailyActivityData(null);
        }
      } else {
        console.warn('[ReceptionistAnalytics] Daily activity API not available, status:', response.status);
        setDailyActivityData(null);
      }
    } catch (error) {
      console.error('[ReceptionistAnalytics] Error loading daily activity chart:', error);
      setDailyActivityData(null);
    }
  };

  // Load call outcomes chart data
  const loadCallOutcomesChart = async (organizationId: string, transfersData: any) => {
    try {
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        console.warn('[ReceptionistAnalytics] No authentication token available');
        generateBasicOutcomesFromTransfers(transfersData);
        return;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${organizationId}/analytics/dispositions?range=${selectedRange}&organizationId=${organizationId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('[ReceptionistAnalytics] Disposition API response:', data);
        
        if (data.success && data.data && data.data.pie_chart_data) {
          setCallOutcomesData(data.data);
        } else {
          // Fallback to basic transfer outcomes
          generateBasicOutcomesFromTransfers(transfersData);
        }
      } else {
        console.warn('[ReceptionistAnalytics] Disposition API not available, generating from transfer data');
        generateBasicOutcomesFromTransfers(transfersData);
      }
    } catch (error) {
      console.error('[ReceptionistAnalytics] Error loading call outcomes:', error);
      generateBasicOutcomesFromTransfers(transfersData);
    }
  };

  // Generate basic outcomes from transfer data
  const generateBasicOutcomesFromTransfers = (transfersData: any) => {
    if (transfersData && transfersData.total > 0) {
      const outcomesData = {
        pie_chart_data: [
          {
            category_id: '1',
            name: 'successful_transfer',
            display_name: 'Successful Transfers',
            count: transfersData.successful,
            percentage: Math.round((transfersData.successful / transfersData.total) * 100),
            color_hex: '#10B981',
            icon: 'check-circle',
            is_success: true
          },
          {
            category_id: '2', 
            name: 'failed_transfer',
            display_name: 'Failed Transfers',
            count: transfersData.failed,
            percentage: Math.round((transfersData.failed / transfersData.total) * 100),
            color_hex: '#EF4444',
            icon: 'x-circle',
            is_success: false
          }
        ],
        summary_stats: {
          total_categorized: transfersData.total,
          categorization_rate: 100,
          overall_success_rate: Math.round((transfersData.successful / transfersData.total) * 100),
          most_common_category: 'successful_transfer'
        }
      };
      
      setCallOutcomesData(outcomesData);
      console.log('[ReceptionistAnalytics] Generated outcomes from transfer data:', outcomesData);
    } else {
      setCallOutcomesData(null);
    }
  };

  // Generate recent activities from reporting data
  const generateActivitiesFromReporting = (reportingData: any) => {
    const activities = [];
    const now = new Date();
    
    if (reportingData?.summary?.transfers?.total > 0) {
      activities.push({
        id: '1',
        activity_type: 'call_transferred',
        description: `Handled ${reportingData.summary.transfers.total} successful transfers today`,
        timestamp: new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString(),
        outcome: 'success',
        icon: 'arrow-right',
        status: 'completed',
        priority: 'medium',
        relative_time: '2 hours ago'
      });
    }
    
    if (reportingData?.summary?.talk_time?.total_today_sec > 0) {
      const minutes = Math.floor(reportingData.summary.talk_time.total_today_sec / 60);
      activities.push({
        id: '2',
        activity_type: 'call_answered',
        description: `Total talk time today: ${Math.floor(minutes / 60)}h ${minutes % 60}m`,
        timestamp: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
        outcome: 'success',
        icon: 'phone',
        status: 'completed',
        priority: 'low',
        relative_time: '4 hours ago'
      });
    }
    
    if (reportingData?.summary?.potential_deals?.total_created > 0) {
      activities.push({
        id: '3',
        activity_type: 'deal_potential',
        description: `Identified ${reportingData.summary.potential_deals.total_created} potential deals`,
        timestamp: new Date(now.getTime() - 6 * 60 * 60 * 1000).toISOString(),
        outcome: 'success',
        icon: 'trending-up',
        status: 'completed',
        priority: 'high',
        relative_time: '6 hours ago'
      });
    }
    
    return activities;
  };

  // Helper functions
  const formatDuration = (seconds: number): string => {
    if (!seconds) return '0:00';
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const getRelativeTime = (timestamp: string): string => {
    if (!timestamp) return 'Unknown';
    const now = Date.now();
    const time = new Date(timestamp).getTime();
    const diffMinutes = Math.floor((now - time) / (1000 * 60));
    
    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffMinutes < 1440) return `${Math.floor(diffMinutes / 60)}h ago`;
    return `${Math.floor(diffMinutes / 1440)}d ago`;
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadAnalyticsData();
    setTimeout(() => setRefreshing(false), 500);
  };

  const handleRangeChange = (range: '24h' | '7d' | '30d' | '90d') => {
    setSelectedRange(range);
  };

  const handleExport = async (type: 'pdf' | 'csv' | 'leads') => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/analytics/export/${type}?agentId=${receptionistId}`, {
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
        a.download = `analytics-${receptionistName}-${type}.${type === 'pdf' ? 'pdf' : 'csv'}`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (error) {
      console.error('Export failed:', error);
    }
  };

  // Load data when component mounts or dependencies change
  useEffect(() => {
    if (isOpen && organization?.id) {
      loadAnalyticsData();
    }
  }, [isOpen, organization?.id, selectedRange, loadAnalyticsData]);

  if (!isOpen) return null;

  const modalContent = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto overflow-y-auto p-4 flex items-start pt-16"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-slate-900/95 backdrop-blur-xl rounded-3xl border border-slate-700/50
                 w-full max-h-[calc(100vh-4rem)] overflow-hidden ml-0
                 shadow-[0_32px_80px_rgba(0,0,0,0.4)] flex flex-col my-8"
        style={{ maxWidth: '100%' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Enhanced Header */}
        <div className="p-8 border-b border-slate-700/50 bg-slate-800/30 backdrop-blur-sm relative overflow-hidden">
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
                  width: `${Math.random() * 80 + 40}px`,
                  height: `${Math.random() * 80 + 40}px`,
                  left: `${Math.random() * 100}%`,
                  top: `${Math.random() * 100}%`,
                  transform: 'translate(-50%, -50%)'
                }}
              />
            ))}
          </div>
          
          <div className="flex items-center justify-between relative z-10">
            <div className="flex items-center gap-4">
              <motion.div 
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                className="relative"
              >
                <div className="w-16 h-16 bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600 
                             rounded-3xl flex items-center justify-center
                             shadow-[0_16px_40px_rgba(79,70,229,0.3)]
                             border-2 border-white/20">
                  <BarChart3 className="w-8 h-8 text-white" />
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
                  className="absolute -top-2 -right-2 w-6 h-6 bg-gradient-to-r from-cyan-400 to-blue-500 
                           rounded-full flex items-center justify-center shadow-lg"
                >
                  <Sparkles className="w-3 h-3 text-white" />
                </motion.div>
              </motion.div>
              <div>
                <motion.h2 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2, duration: 0.4 }}
                  className="text-3xl font-bold mb-2 leading-tight"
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
                  Enhanced Analytics - {receptionistName}
                </motion.h2>
                <motion.p 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3, duration: 0.4 }}
                  className="text-lg text-blue-100/80 font-light leading-relaxed"
                >
                  AI-powered performance insights and metrics
                </motion.p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              {lastUpdated && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.4 }}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-500/20 border border-blue-400/50 
                           rounded-full text-blue-400 text-sm font-medium"
                >
                  <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse" />
                  Enhanced Analytics
                </motion.div>
              )}
              
              <select
                value={selectedRange}
                onChange={(e) => handleRangeChange(e.target.value as '24h' | '7d' | '30d' | '90d')}
                className="bg-slate-700/50 text-white px-4 py-2 rounded-xl border border-slate-600/50 
                         focus:border-blue-400 focus:outline-none font-medium"
              >
                <option value="24h">Last 24 Hours</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 90 Days</option>
              </select>
              
              <motion.button
                onClick={handleRefresh}
                disabled={refreshing}
                whileHover={{ scale: 1.05, rotate: refreshing ? 0 : 180 }}
                whileTap={{ scale: 0.95 }}
                className="p-3 text-slate-300 hover:text-white rounded-xl hover:bg-slate-700/50
                         transition-all duration-200 disabled:opacity-50"
              >
                <RefreshCcw className={`w-6 h-6 ${refreshing ? 'animate-spin' : ''}`} />
              </motion.button>
              
              <motion.button
                onClick={onClose}
                whileHover={{ scale: 1.05, rotate: 90 }}
                whileTap={{ scale: 0.95 }}
                className="p-3 text-slate-300 hover:text-white rounded-xl hover:bg-slate-700/50
                         transition-all duration-200"
              >
                <X className="w-7 h-7" />
              </motion.button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8 bg-slate-800/20">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full"
              />
            </div>
          ) : (
            <div className="space-y-8">
              {/* Enhanced 8 AI-Specific KPI Cards in 2 Rows */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
              >
                {/* Row 1: Core AI Performance */}
                <div>
                  <motion.h3 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="text-lg font-bold text-white mb-4 flex items-center gap-2"
                  >
                    <Brain className="w-5 h-5 text-purple-400" />
                    Core AI Performance
                  </motion.h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {kpiData.slice(0, 4).map((kpi, index) => (
                      <EnhancedKPICard
                        key={kpi.id}
                        kpi={kpi}
                        index={index}
                      />
                    ))}
                  </div>
                </div>
                
                {/* Row 2: Business Impact */}
                <div>
                  <motion.h3 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2 }}
                    className="text-lg font-bold text-white mb-4 flex items-center gap-2"
                  >
                    <Target className="w-5 h-5 text-cyan-400" />
                    Business Impact
                  </motion.h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {kpiData.slice(4, 8).map((kpi, index) => (
                      <EnhancedKPICard
                        key={kpi.id}
                        kpi={kpi}
                        index={index + 4}
                      />
                    ))}
                  </div>
                </div>
              </motion.div>

              {/* Charts Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Enhanced Daily Activity Chart with Measure Selector */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.6 }}
                  className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6"
                >
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg 
                                 flex items-center justify-center shadow-lg">
                      <Activity className="w-5 h-5 text-white" />
                    </div>
                    <h3 className="text-lg font-bold text-white">Daily Activity</h3>
                  </div>
                  
                  {dailyActivityData && dailyActivityData.daily_data ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <AreaChart data={dailyActivityData.daily_data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                        <XAxis dataKey="displayDate" stroke="#9CA3AF" fontSize={12} />
                        <YAxis stroke="#9CA3AF" fontSize={12} />
                        <Tooltip 
                          contentStyle={{ 
                            backgroundColor: '#1F2937', 
                            border: '1px solid #374151',
                            borderRadius: '8px'
                          }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="calls" 
                          stroke="#3B82F6" 
                          fill="#3B82F6" 
                          fillOpacity={0.6}
                          name="Daily Calls"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[300px] flex items-center justify-center">
                      <div className="text-slate-400 text-center">
                        <Activity className="w-12 h-12 mx-auto mb-2" />
                        <p>No daily activity data available</p>
                      </div>
                    </div>
                  )}
                </motion.div>
                
                {/* Enhanced Call Outcomes with Detailed Dispositions */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.7 }}
                  className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6"
                >
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-r from-purple-500 to-violet-600 rounded-lg 
                                   flex items-center justify-center shadow-lg">
                        <Target className="w-5 h-5 text-white" />
                      </div>
                      <h3 className="text-lg font-bold text-white">Call Outcomes</h3>
                    </div>
                    
                    {/* Summary Stats */}
                    <div className="text-right">
                      <div className="text-sm text-slate-400">
                        {callOutcomesData?.summary_stats?.total_categorized || 0} categorized
                      </div>
                      <div className="text-sm font-bold text-emerald-400">
                        {callOutcomesData?.summary_stats?.overall_success_rate || 0}% success
                      </div>
                    </div>
                  </div>
                  
                  {callOutcomesData && callOutcomesData.pie_chart_data ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={callOutcomesData.pie_chart_data}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={120}
                          paddingAngle={2}
                          dataKey="count"
                          label={({ display_name, percentage }) => `${display_name} (${percentage.toFixed(1)}%)`}
                        >
                          {callOutcomesData.pie_chart_data.map((entry: any, index: number) => (
                            <Cell key={`cell-${index}`} fill={entry.color_hex} />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(value: number, name: string) => [`${value} transfers`, name]}
                          contentStyle={{ 
                            backgroundColor: '#1F2937', 
                            border: '1px solid #374151',
                            borderRadius: '8px',
                            fontSize: '12px'
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[300px] flex items-center justify-center">
                      <div className="text-slate-400 text-center">
                        <Target className="w-12 h-12 mx-auto mb-2" />
                        <p>No call outcome data available</p>
                        {callOutcomesData && callOutcomesData.summary_stats && (
                          <p className="text-sm mt-2">
                            {callOutcomesData.summary_stats.total_categorized} transfers, {callOutcomesData.summary_stats.overall_success_rate}% success
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              </div>
              
              {/* Performance Summary (No Fake Trends) */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6"
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-8 h-8 bg-gradient-to-r from-emerald-500 to-teal-600 rounded-lg 
                               flex items-center justify-center shadow-lg">
                    <TrendingUp className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="text-lg font-bold text-white">Performance Summary</h3>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {(performanceTrends || []).map((metric, index) => (
                    <motion.div
                      key={index}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.9 + index * 0.1 }}
                      className="bg-slate-700/50 rounded-xl p-4 border border-slate-600/50"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-slate-300 text-sm font-medium">{metric.metric}</p>
                        {metric.trend === 'up' ? (
                          <ArrowUp className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <ArrowDown className="w-4 h-4 text-red-400" />
                        )}
                      </div>
                      <p className="text-xl font-bold text-white mb-1">{metric.current}</p>
                      <p className="text-sm text-slate-400">Current value</p>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
              
              {/* Enhanced Recent Activity Feed */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.0 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-gradient-to-r from-green-500 to-emerald-600 rounded-lg 
                                 flex items-center justify-center shadow-lg">
                      <Activity className="w-5 h-5 text-white" />
                    </div>
                    <h3 className="text-lg font-bold text-white">Recent Activity</h3>
                  </div>
                  
                  {/* Activity Type Filter */}
                  <ActivityTypeFilter
                    selectedTypes={activityFilter}
                    onChange={setActivityFilter}
                    availableTypes={['call_answered', 'call_transferred', 'message_taken', 'appointment_scheduled', 'inquiry_answered', 'deal_potential']}
                  />
                </div>
                
                <div className="space-y-3">
                  {recentActivities.length > 0 ? (
                    recentActivities.map((activity, index) => (
                      <EnhancedActivityCard
                        key={activity.id}
                        activity={activity}
                        onClick={() => {
                          console.log('Activity clicked:', activity);
                        }}
                      />
                    ))
                  ) : (
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-center py-12"
                    >
                      <div className="w-16 h-16 bg-slate-700/50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                        <Activity className="w-8 h-8 text-slate-400" />
                      </div>
                      <h4 className="text-white font-medium mb-2">No recent activity</h4>
                      <p className="text-slate-400 text-sm">Activity will appear here as calls are handled</p>
                    </motion.div>
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-slate-700/50 bg-slate-800/30 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4 text-slate-400 text-sm">
              {lastUpdated && (
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  <span>Updated: {lastUpdated.toLocaleTimeString()}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4" />
                <span>Organization: {organization?.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <span className="text-cyan-400 font-medium">AI-Powered Insights</span>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              {/* Export Options */}
              <motion.button
                onClick={() => handleExport('csv')}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-4 py-2 bg-slate-700/50 border border-slate-600/50 
                         text-slate-300 hover:text-white hover:bg-slate-600/50
                         rounded-xl transition-all duration-200 shadow-sm hover:shadow-md
                         backdrop-blur-sm font-medium"
              >
                <Download className="w-4 h-4" />
                Export CSV
              </motion.button>
              
              <motion.button
                onClick={onClose}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-8 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 
                         text-white rounded-xl hover:from-purple-700 hover:to-indigo-700 
                         transition-all duration-200 shadow-lg hover:shadow-xl
                         transform hover:-translate-y-0.5 font-semibold text-lg
                         border-2 border-white/20"
              >
                Close Analytics
              </motion.button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );

  const portalContainer = document.getElementById('dashboard-portal') || document.body;
  return createPortal(modalContent, portalContainer);
};

// Export the component as default
export default ReceptionistAnalytics;