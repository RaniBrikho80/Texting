import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Activity, 
  Zap, 
  Phone, 
  MessageSquare, 
  CheckCircle, 
  XCircle, 
  Clock,
  Pause,
  Play,
  Settings,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  Send,
  RefreshCw,
  BarChart3,
  Gauge,
  X,
  Sliders,
  Calendar,
  Globe
} from 'lucide-react';
import { textingApi } from '../../services/texting/textingApi';
import { useNotifications } from '../NotificationSystem';

const TIMEZONES = [
  { value: 'America/New_York', label: 'Eastern Time (ET)' },
  { value: 'America/Chicago', label: 'Central Time (CT)' },
  { value: 'America/Denver', label: 'Mountain Time (MT)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  { value: 'America/Phoenix', label: 'Arizona (No DST)' },
  { value: 'UTC', label: 'UTC' }
];

const DAYS_OF_WEEK = [
  { value: 'monday', label: 'Mon' },
  { value: 'tuesday', label: 'Tue' },
  { value: 'wednesday', label: 'Wed' },
  { value: 'thursday', label: 'Thu' },
  { value: 'friday', label: 'Fri' },
  { value: 'saturday', label: 'Sat' },
  { value: 'sunday', label: 'Sun' }
];

interface DashboardData {
  campaigns: { total: number; active: number; paused: number };
  queue: { pending: number; queued: number; sending: number; delivered: number; failed: number };
  dids: { total: number; available: number; atCapacity: number };
  performance: { totalSent: number; totalDelivered: number; deliveryRate: number };
  heatmap: any[];
  configs: any[];
}

const EMPTY_DASHBOARD: DashboardData = {
  campaigns: { total: 0, active: 0, paused: 0 },
  queue: { pending: 0, queued: 0, sending: 0, delivered: 0, failed: 0 },
  dids: { total: 0, available: 0, atCapacity: 0 },
  performance: { totalSent: 0, totalDelivered: 0, deliveryRate: 0 },
  heatmap: [],
  configs: []
};

function StatusLight({ status }: { status: 'healthy' | 'warning' | 'critical' | 'paused' }) {
  const colors = {
    healthy: 'bg-emerald-500',
    warning: 'bg-amber-500',
    critical: 'bg-red-500',
    paused: 'bg-slate-500'
  };
  
  return (
    <div className="relative">
      <div className={`w-3 h-3 rounded-full ${colors[status]}`} />
      {status === 'healthy' && (
        <div className={`absolute inset-0 w-3 h-3 rounded-full ${colors[status]} animate-ping opacity-75`} />
      )}
    </div>
  );
}

function ProgressRing({ progress, size = 80, strokeWidth = 8, color = '#f97316' }: { 
  progress: number; 
  size?: number; 
  strokeWidth?: number;
  color?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (progress / 100) * circumference;
  
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(255,255,255,0.1)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1, ease: "easeOut" }}
          style={{ strokeDasharray: circumference }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-lg font-bold text-white">{Math.round(progress)}%</span>
      </div>
    </div>
  );
}

function FuelGauge({ used, total, label }: { used: number; total: number; label: string }) {
  const percentage = total > 0 ? (used / total) * 100 : 0;
  const getColor = () => {
    if (percentage >= 90) return 'from-red-500 to-red-600';
    if (percentage >= 70) return 'from-amber-500 to-orange-500';
    return 'from-emerald-500 to-teal-500';
  };
  
  return (
    <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-slate-400">{label}</span>
        <Gauge className="w-4 h-4 text-orange-500" />
      </div>
      <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
        <motion.div 
          className={`h-full bg-gradient-to-r ${getColor()} rounded-full`}
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          transition={{ duration: 1, ease: "easeOut" }}
        />
      </div>
      <div className="flex justify-between mt-2 text-xs">
        <span className="text-slate-500">{used} used</span>
        <span className="text-slate-500">{total} total</span>
      </div>
    </div>
  );
}

function QueueColumn({ 
  title, 
  count, 
  icon: Icon, 
  color,
  isActive = false 
}: { 
  title: string; 
  count: number; 
  icon: any;
  color: string;
  isActive?: boolean;
}) {
  return (
    <motion.div 
      className={`flex-1 bg-slate-800/30 rounded-xl p-4 border ${isActive ? 'border-orange-500/50' : 'border-slate-700/50'} relative overflow-hidden`}
      whileHover={{ scale: 1.02 }}
      transition={{ type: "spring", stiffness: 400 }}
    >
      {isActive && (
        <div className="absolute inset-0 bg-gradient-to-b from-orange-500/10 to-transparent" />
      )}
      <div className="relative z-10">
        <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${color} flex items-center justify-center mb-3`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
        <motion.div 
          className="text-2xl font-bold text-white mb-1"
          key={count}
          initial={{ scale: 1.2, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
        >
          {count.toLocaleString()}
        </motion.div>
        <div className="text-xs text-slate-400 uppercase tracking-wider">{title}</div>
      </div>
    </motion.div>
  );
}

function CampaignCard({ config, onPause, onResume, onSettings }: { config: any; onPause: (id: string) => void; onResume: (id: string) => void; onSettings: (config: any) => void }) {
  const progress = config.total_messages > 0 
    ? ((config.messages_sent || 0) / config.total_messages) * 100 
    : 0;
  
  const getStatusColor = () => {
    if (config.is_paused) return 'border-slate-600';
    if (config.status === 'active') return 'border-emerald-500/50';
    if (config.status === 'completed') return 'border-blue-500/50';
    return 'border-slate-600';
  };
  
  const getStatusBadge = () => {
    if (config.is_paused) return { text: 'Paused', bg: 'bg-slate-600' };
    if (config.status === 'active') return { text: 'Active', bg: 'bg-emerald-600' };
    if (config.status === 'completed') return { text: 'Completed', bg: 'bg-blue-600' };
    return { text: config.status, bg: 'bg-slate-600' };
  };
  
  const statusBadge = getStatusBadge();
  
  return (
    <motion.div 
      className={`bg-slate-800/50 rounded-xl p-5 border-l-4 ${getStatusColor()} hover:bg-slate-800/70 transition-colors`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ x: 4 }}
    >
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <StatusLight status={config.is_paused ? 'paused' : config.status === 'active' ? 'healthy' : 'warning'} />
            <h3 className="font-semibold text-white truncate">{config.campaign_name}</h3>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className={`px-2 py-0.5 rounded-full ${statusBadge.bg} text-white`}>{statusBadge.text}</span>
            <span className="flex items-center gap-1">
              <MessageSquare className="w-3 h-3" />
              {config.campaign_type === 'ai_journey' ? 'AI Journey' : 'Drip Campaign'}
            </span>
          </div>
        </div>
        <ProgressRing progress={progress} size={56} strokeWidth={5} />
      </div>
      
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="text-center">
          <div className="text-lg font-bold text-white">{(config.messages_sent || 0).toLocaleString()}</div>
          <div className="text-xs text-slate-500">Sent</div>
        </div>
        <div className="text-center">
          <div className="text-lg font-bold text-emerald-400">{(config.messages_delivered || 0).toLocaleString()}</div>
          <div className="text-xs text-slate-500">Delivered</div>
        </div>
        <div className="text-center">
          <div className="text-lg font-bold text-amber-400">{(config.messages_pending || 0).toLocaleString()}</div>
          <div className="text-xs text-slate-500">Pending</div>
        </div>
      </div>
      
      <div className="flex items-center justify-between pt-3 border-t border-slate-700/50">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Clock className="w-3 h-3" />
          <span>{config.messages_per_hour || 0}/hr</span>
          <span className="text-slate-600">|</span>
          <span>{config.send_window_start?.slice(0, 5)} - {config.send_window_end?.slice(0, 5)}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onSettings(config)}
            className="p-2 rounded-lg bg-slate-700/50 text-slate-400 hover:bg-slate-700 hover:text-white transition-colors"
            title="Throttle Settings"
          >
            <Sliders className="w-4 h-4" />
          </button>
          <button
            onClick={() => config.is_paused ? onResume(config.id) : onPause(config.id)}
            className={`p-2 rounded-lg transition-colors ${
              config.is_paused 
                ? 'bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30' 
                : 'bg-amber-600/20 text-amber-400 hover:bg-amber-600/30'
            }`}
            title={config.is_paused ? 'Resume' : 'Pause'}
          >
            {config.is_paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function ActivityHeatmap({ data }: { data: any[] }) {
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  
  const getIntensity = (day: number, hour: number) => {
    const match = data.find(d => {
      const date = new Date(d.hour_bucket);
      return date.getDay() === day && date.getHours() === hour;
    });
    if (!match) return 0;
    const max = Math.max(...data.map(d => d.messages_sent || 0), 1);
    return ((match.messages_sent || 0) / max) * 100;
  };
  
  const getColor = (intensity: number) => {
    if (intensity === 0) return 'bg-slate-800';
    if (intensity < 25) return 'bg-orange-900/50';
    if (intensity < 50) return 'bg-orange-700/60';
    if (intensity < 75) return 'bg-orange-600/70';
    return 'bg-orange-500';
  };
  
  return (
    <div className="bg-slate-800/30 rounded-xl p-5 border border-slate-700/50">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-orange-500" />
          Activity Heatmap
        </h3>
        <span className="text-xs text-slate-400">Last 7 days</span>
      </div>
      
      <div className="overflow-x-auto">
        <div className="min-w-[600px]">
          <div className="flex mb-1">
            <div className="w-10" />
            {hours.filter((_, i) => i % 3 === 0).map(hour => (
              <div key={hour} className="flex-1 text-center text-xs text-slate-500">
                {hour}:00
              </div>
            ))}
          </div>
          
          {days.map((day, dayIndex) => (
            <div key={day} className="flex items-center gap-1 mb-1">
              <div className="w-10 text-xs text-slate-500">{day}</div>
              <div className="flex-1 flex gap-0.5">
                {hours.map(hour => {
                  const intensity = getIntensity(dayIndex, hour);
                  return (
                    <motion.div
                      key={hour}
                      className={`flex-1 h-4 rounded-sm ${getColor(intensity)} cursor-pointer`}
                      whileHover={{ scale: 1.3 }}
                      title={`${day} ${hour}:00 - ${intensity.toFixed(0)}% activity`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      
      <div className="flex items-center justify-end gap-2 mt-4">
        <span className="text-xs text-slate-500">Less</span>
        {[0, 25, 50, 75, 100].map(level => (
          <div key={level} className={`w-3 h-3 rounded-sm ${getColor(level)}`} />
        ))}
        <span className="text-xs text-slate-500">More</span>
      </div>
    </div>
  );
}

function SparklineChart({ data, color = '#f97316' }: { data: number[]; color?: string }) {
  if (data.length < 2) return null;
  
  const max = Math.max(...data, 1);
  const min = Math.min(...data);
  const range = max - min || 1;
  
  const points = data.map((value, i) => {
    const x = (i / (data.length - 1)) * 100;
    const y = 100 - ((value - min) / range) * 100;
    return `${x},${y}`;
  }).join(' ');
  
  return (
    <svg viewBox="0 0 100 40" className="w-full h-10">
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ThrottleControlPanel({ 
  config, 
  onClose, 
  onSave 
}: { 
  config: any; 
  onClose: () => void; 
  onSave: (updates: any) => void;
}) {
  const [settings, setSettings] = useState({
    messagesPerMinute: config.messages_per_minute || 10,
    messagesPerHour: config.messages_per_hour || 500,
    maxDailyMessages: config.max_daily_messages || 5000,
    timezone: config.timezone || 'America/New_York',
    sendWindowStart: config.send_window_start?.slice(0, 5) || '09:00',
    sendWindowEnd: config.send_window_end?.slice(0, 5) || '17:00',
    sendDays: config.send_days || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
  });
  const [saving, setSaving] = useState(false);

  const isValidWindow = () => {
    if (!settings.sendWindowStart || !settings.sendWindowEnd) return false;
    return settings.sendWindowStart < settings.sendWindowEnd;
  };

  const handleSave = async () => {
    if (!isValidWindow()) {
      return;
    }
    if (settings.sendDays.length === 0) {
      return;
    }
    setSaving(true);
    await onSave(settings);
    setSaving(false);
  };

  const toggleDay = (day: string) => {
    setSettings(prev => ({
      ...prev,
      sendDays: prev.sendDays.includes(day)
        ? prev.sendDays.filter((d: string) => d !== day)
        : [...prev.sendDays, day]
    }));
  };

  return (
    <motion.div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="bg-slate-900 rounded-2xl border border-slate-700 w-full max-w-lg overflow-hidden"
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center">
              <Sliders className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Throttle Settings</h3>
              <p className="text-xs text-slate-400">{config.campaign_name}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-lg transition-colors">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[60vh] overflow-y-auto">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-3 flex items-center gap-2">
              <Gauge className="w-4 h-4 text-orange-500" />
              Rate Limits
            </label>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-slate-400">Messages per Minute</span>
                  <span className="text-white font-medium">{settings.messagesPerMinute}</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="60"
                  value={settings.messagesPerMinute}
                  onChange={e => setSettings(s => ({ ...s, messagesPerMinute: parseInt(e.target.value) }))}
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
                />
                <div className="flex justify-between text-xs text-slate-500 mt-1">
                  <span>1</span>
                  <span>60</span>
                </div>
              </div>
              
              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-slate-400">Messages per Hour</span>
                  <span className="text-white font-medium">{settings.messagesPerHour.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="3600"
                  step="50"
                  value={settings.messagesPerHour}
                  onChange={e => setSettings(s => ({ ...s, messagesPerHour: parseInt(e.target.value) }))}
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
                />
                <div className="flex justify-between text-xs text-slate-500 mt-1">
                  <span>50</span>
                  <span>3,600</span>
                </div>
              </div>
              
              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-slate-400">Max Daily Messages</span>
                  <span className="text-white font-medium">{settings.maxDailyMessages.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min="100"
                  max="50000"
                  step="100"
                  value={settings.maxDailyMessages}
                  onChange={e => setSettings(s => ({ ...s, maxDailyMessages: parseInt(e.target.value) }))}
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
                />
                <div className="flex justify-between text-xs text-slate-500 mt-1">
                  <span>100</span>
                  <span>50,000</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-700/50">
            <label className="block text-sm font-medium text-slate-300 mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-orange-500" />
              Send Window
            </label>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="block text-xs text-slate-500 mb-1">Start Time</span>
                <input
                  type="time"
                  value={settings.sendWindowStart}
                  onChange={e => setSettings(s => ({ ...s, sendWindowStart: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-white focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <span className="block text-xs text-slate-500 mb-1">End Time</span>
                <input
                  type="time"
                  value={settings.sendWindowEnd}
                  onChange={e => setSettings(s => ({ ...s, sendWindowEnd: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-white focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-700/50">
            <label className="block text-sm font-medium text-slate-300 mb-3 flex items-center gap-2">
              <Globe className="w-4 h-4 text-orange-500" />
              Timezone
            </label>
            <select
              value={settings.timezone}
              onChange={e => setSettings(s => ({ ...s, timezone: e.target.value }))}
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-white focus:border-orange-500 focus:outline-none"
            >
              {TIMEZONES.map(tz => (
                <option key={tz.value} value={tz.value}>{tz.label}</option>
              ))}
            </select>
          </div>

          <div className="pt-4 border-t border-slate-700/50">
            <label className="block text-sm font-medium text-slate-300 mb-3 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-orange-500" />
              Active Days
            </label>
            <div className="flex flex-wrap gap-2">
              {DAYS_OF_WEEK.map(day => (
                <button
                  key={day.value}
                  onClick={() => toggleDay(day.value)}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    settings.sendDays.includes(day.value)
                      ? 'bg-orange-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {day.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-700">
          {(!isValidWindow() || settings.sendDays.length === 0) && (
            <div className="text-xs text-red-400 mb-3 text-right">
              {!isValidWindow() && 'End time must be after start time. '}
              {settings.sendDays.length === 0 && 'Select at least one active day.'}
            </div>
          )}
          <div className="flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-slate-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !isValidWindow() || settings.sendDays.length === 0}
              className="px-6 py-2 bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-lg font-medium hover:from-orange-600 hover:to-amber-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function CampaignDeliveryControlCenter() {
  const [dashboard, setDashboard] = useState<DashboardData>(EMPTY_DASHBOARD);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedConfig, setSelectedConfig] = useState<any>(null);
  const { addNotification } = useNotifications();

  const loadDashboard = useCallback(async () => {
    try {
      const data = await textingApi.dispatch.getDashboard();
      setDashboard(data);
      setError(null);
    } catch (err: any) {
      const message = err.response?.data?.error || 'Failed to load dispatch dashboard';
      setError(message);
      setDashboard(EMPTY_DASHBOARD);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const interval = setInterval(loadDashboard, 30000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadDashboard();
  };

  const handlePause = async (configId: string) => {
    try {
      await textingApi.dispatch.pauseConfig(configId);
      addNotification({
        type: 'success',
        title: 'Campaign Paused',
        message: 'Message delivery has been paused',
        duration: 3000
      });
      loadDashboard();
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Pause Failed',
        message: err.response?.data?.error || 'Failed to pause campaign',
        duration: 5000
      });
    }
  };

  const handleResume = async (configId: string) => {
    try {
      await textingApi.dispatch.resumeConfig(configId);
      addNotification({
        type: 'success',
        title: 'Campaign Resumed',
        message: 'Message delivery has been resumed',
        duration: 3000
      });
      loadDashboard();
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Resume Failed',
        message: err.response?.data?.error || 'Failed to resume campaign',
        duration: 5000
      });
    }
  };

  const handleSaveSettings = async (updates: any) => {
    if (!selectedConfig) return;
    try {
      const payload = {
        ...updates,
        sendWindowStart: updates.sendWindowStart.length === 5 ? `${updates.sendWindowStart}:00` : updates.sendWindowStart,
        sendWindowEnd: updates.sendWindowEnd.length === 5 ? `${updates.sendWindowEnd}:00` : updates.sendWindowEnd
      };
      await textingApi.dispatch.updateConfig(selectedConfig.id, payload);
      addNotification({
        type: 'success',
        title: 'Settings Updated',
        message: 'Throttle settings have been saved',
        duration: 3000
      });
      setSelectedConfig(null);
      loadDashboard();
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Update Failed',
        message: err.response?.data?.error || 'Failed to save settings',
        duration: 5000
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-400">Loading delivery control center...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center">
              <Zap className="w-5 h-5 text-white" />
            </div>
            Campaign Delivery Control Center
          </h2>
          <p className="text-slate-400 mt-1">Monitor and control message delivery across all campaigns</p>
        </div>
        
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <motion.div 
          className="bg-amber-900/20 border border-amber-600/30 rounded-xl p-4 flex items-center gap-3"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0" />
          <div>
            <p className="text-amber-200 font-medium">Connection Issue</p>
            <p className="text-sm text-amber-300/70">{error}</p>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div 
          className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-xl p-5 border border-slate-700/50"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-600/20 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-emerald-500" />
            </div>
            <span className="text-xs text-emerald-400 font-medium">Active</span>
          </div>
          <div className="text-3xl font-bold text-white mb-1">{dashboard.campaigns.active}</div>
          <div className="text-sm text-slate-400">Active Campaigns</div>
          <div className="mt-3 text-xs text-slate-500">
            {dashboard.campaigns.paused} paused | {dashboard.campaigns.total} total
          </div>
        </motion.div>

        <motion.div 
          className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-xl p-5 border border-slate-700/50"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600/20 flex items-center justify-center">
              <Send className="w-5 h-5 text-blue-500" />
            </div>
            <span className="text-xs text-blue-400 font-medium">Today</span>
          </div>
          <div className="text-3xl font-bold text-white mb-1">{dashboard.performance.totalSent.toLocaleString()}</div>
          <div className="text-sm text-slate-400">Messages Sent</div>
          <div className="h-10 mt-2">
            <SparklineChart data={[10, 25, 15, 30, 45, 35, 50, 40]} color="#3b82f6" />
          </div>
        </motion.div>

        <motion.div 
          className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-xl p-5 border border-slate-700/50"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-lg bg-orange-600/20 flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-orange-500" />
            </div>
            <span className={`text-xs font-medium ${dashboard.performance.deliveryRate >= 95 ? 'text-emerald-400' : 'text-amber-400'}`}>
              {dashboard.performance.deliveryRate >= 95 ? 'Excellent' : 'Good'}
            </span>
          </div>
          <div className="text-3xl font-bold text-white mb-1">{dashboard.performance.deliveryRate}%</div>
          <div className="text-sm text-slate-400">Delivery Rate</div>
          <div className="w-full h-2 bg-slate-700 rounded-full mt-3 overflow-hidden">
            <motion.div 
              className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${dashboard.performance.deliveryRate}%` }}
              transition={{ duration: 1 }}
            />
          </div>
        </motion.div>

        <motion.div 
          className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 rounded-xl p-5 border border-slate-700/50"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-lg bg-purple-600/20 flex items-center justify-center">
              <Phone className="w-5 h-5 text-purple-500" />
            </div>
            <span className="text-xs text-purple-400 font-medium">Capacity</span>
          </div>
          <div className="text-3xl font-bold text-white mb-1">{dashboard.dids.available}</div>
          <div className="text-sm text-slate-400">Available DIDs</div>
          <div className="mt-3 text-xs text-slate-500">
            {dashboard.dids.atCapacity} at capacity | {dashboard.dids.total} total
          </div>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <QueueColumn 
          title="Pending" 
          count={dashboard.queue.pending} 
          icon={Clock} 
          color="from-slate-600 to-slate-700"
        />
        <QueueColumn 
          title="Queued" 
          count={dashboard.queue.queued} 
          icon={Sparkles} 
          color="from-blue-600 to-blue-700"
        />
        <QueueColumn 
          title="Sending" 
          count={dashboard.queue.sending} 
          icon={Send} 
          color="from-orange-500 to-amber-600"
          isActive={dashboard.queue.sending > 0}
        />
        <QueueColumn 
          title="Delivered" 
          count={dashboard.queue.delivered} 
          icon={CheckCircle} 
          color="from-emerald-500 to-teal-600"
        />
        <QueueColumn 
          title="Failed" 
          count={dashboard.queue.failed} 
          icon={XCircle} 
          color="from-red-500 to-rose-600"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <ActivityHeatmap data={dashboard.heatmap} />
        </div>
        
        <div className="space-y-4">
          <FuelGauge 
            used={dashboard.dids.atCapacity} 
            total={dashboard.dids.total} 
            label="DID Capacity Used" 
          />
          
          {dashboard.dids.total === 0 && (
            <motion.div 
              className="bg-orange-900/20 border border-orange-600/30 rounded-xl p-4"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <div className="flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-orange-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-orange-200 font-medium text-sm">Need Phone Numbers?</p>
                  <p className="text-xs text-orange-300/70 mt-1">
                    Add SMS-capable phone numbers to start sending messages. Visit Settings to configure your DIDs.
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-orange-500" />
            Active Dispatch Configurations
          </h3>
        </div>
        
        {dashboard.configs.length === 0 ? (
          <motion.div 
            className="bg-slate-800/30 rounded-xl p-8 border border-dashed border-slate-700 text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <div className="w-16 h-16 rounded-full bg-slate-700/50 flex items-center justify-center mx-auto mb-4">
              <Settings className="w-8 h-8 text-slate-500" />
            </div>
            <h4 className="text-lg font-medium text-slate-300 mb-2">No Active Campaigns</h4>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Create a Drip Campaign or AI Journey to start scheduling message delivery. 
              Your campaigns will appear here for real-time monitoring and control.
            </p>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AnimatePresence>
              {dashboard.configs.map((config, index) => (
                <motion.div
                  key={config.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ delay: index * 0.1 }}
                >
                  <CampaignCard 
                    config={config} 
                    onPause={handlePause}
                    onResume={handleResume}
                    onSettings={setSelectedConfig}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedConfig && (
          <ThrottleControlPanel
            config={selectedConfig}
            onClose={() => setSelectedConfig(null)}
            onSave={handleSaveSettings}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
