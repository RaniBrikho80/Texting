import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  AlertTriangle, 
  CheckCircle2, 
  AlertCircle, 
  TrendingUp, 
  Clock,
  Phone,
  Shield,
  Zap,
  RefreshCcw,
  Settings
} from 'lucide-react';
import { QuotaStatusResponse } from '../../services/billingApi';

interface QuotaMonitorProps {
  quotaStatus: QuotaStatusResponse['data'] | null;
  onRefresh: () => void;
  autoRefresh?: boolean;
  refreshInterval?: number;
}

export function QuotaMonitor({
  quotaStatus,
  onRefresh,
  autoRefresh = true,
  refreshInterval = 60000
}: QuotaMonitorProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  useEffect(() => {
    if (quotaStatus) {
      setLastUpdate(new Date());
    }
  }, [quotaStatus]);

  useEffect(() => {
    if (!autoRefresh || !quotaStatus) return;

    const interval = setInterval(async () => {
      setIsRefreshing(true);
      await onRefresh();
      setTimeout(() => setIsRefreshing(false), 500);
    }, refreshInterval);

    return () => clearInterval(interval);
  }, [autoRefresh, refreshInterval, onRefresh, quotaStatus]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await onRefresh();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'normal':
        return {
          icon: CheckCircle2,
          color: 'text-emerald-400 bg-emerald-500/10 border-emerald-400/50',
          bgColor: 'bg-emerald-500/10',
          message: 'Service operating normally',
          canAcceptCalls: true
        };
      case 'warning':
        return {
          icon: AlertTriangle,
          color: 'text-amber-400 bg-amber-500/10 border-amber-400/50',
          bgColor: 'bg-amber-500/10',
          message: 'Approaching call limit',
          canAcceptCalls: true
        };
      case 'exceeded':
        return {
          icon: AlertCircle,
          color: 'text-red-400 bg-red-500/10 border-red-400/50',
          bgColor: 'bg-red-500/10',
          message: 'Quota exceeded - overage charges apply',
          canAcceptCalls: true
        };
      case 'unlimited':
        return {
          icon: TrendingUp,
          color: 'text-blue-400 bg-blue-500/10 border-blue-400/50',
          bgColor: 'bg-blue-500/10',
          message: 'Unlimited plan active',
          canAcceptCalls: true
        };
      default:
        return {
          icon: Shield,
          color: 'text-slate-400 billing-card admin-border',
          bgColor: 'billing-card',
          message: 'Status unknown',
          canAcceptCalls: false
        };
    }
  };

  if (!quotaStatus) {
    return (
      <div className="billing-surface backdrop-blur-xl rounded-3xl border admin-border p-6
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)] h-64">
        <div className="animate-pulse space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 billing-skeleton rounded-xl" />
            <div className="space-y-2">
              <div className="h-5 billing-skeleton rounded w-32" />
              <div className="h-4 billing-skeleton rounded w-24" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="h-4 billing-skeleton rounded w-full" />
            <div className="h-4 billing-skeleton rounded w-3/4" />
          </div>
        </div>
      </div>
    );
  }

  const statusConfig = getStatusConfig(quotaStatus.quota_status);
  const StatusIcon = statusConfig.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="billing-surface backdrop-blur-xl rounded-3xl border admin-border p-6
               shadow-[0_8px_24px_rgba(0,0,0,0.3)]
               hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition-all duration-300"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${statusConfig.color}`}>
            <StatusIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Quota Status</h3>
            <p className="text-slate-400 text-sm">Real-time monitoring</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {/* Live indicator */}
          <div className="flex items-center gap-2">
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
              className="w-2 h-2 bg-emerald-400 rounded-full"
            />
            <span className="text-emerald-400 text-xs font-medium">Live</span>
          </div>
          
          <motion.button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            whileHover={{ scale: 1.05, rotate: isRefreshing ? 0 : 180 }}
            whileTap={{ scale: 0.95 }}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:billing-muted
                     transition-all duration-200 disabled:opacity-50"
          >
            <RefreshCcw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </motion.button>
        </div>
      </div>

      {/* Status Message */}
      <div className={`p-4 rounded-xl border mb-6 ${statusConfig.color}`}>
        <div className="flex items-center gap-3">
          <StatusIcon className="w-5 h-5" />
          <div>
            <div className="font-semibold">{statusConfig.message}</div>
            <div className="text-sm opacity-80">
              Service {quotaStatus.can_accept_calls ? 'accepting' : 'not accepting'} calls
            </div>
          </div>
        </div>
      </div>

      {/* Quota Details */}
      <div className="space-y-4">
        {quotaStatus.calls_remaining !== 'unlimited' && (
          <div className="flex items-center justify-between p-3 billing-card rounded-xl border admin-border">
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-blue-400" />
              <span className="text-slate-600 dark:text-slate-300 font-medium">Calls Remaining</span>
            </div>
            <span className="text-slate-900 dark:text-white font-bold">
              {quotaStatus.calls_remaining.toLocaleString()}
            </span>
          </div>
        )}

        {quotaStatus.usage_percentage > 0 && quotaStatus.calls_remaining !== 'unlimited' && (
          <div className="flex items-center justify-between p-3 billing-card rounded-xl border admin-border">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-purple-400" />
              <span className="text-slate-600 dark:text-slate-300 font-medium">Usage Percentage</span>
            </div>
            <span className="text-slate-900 dark:text-white font-bold">
              {quotaStatus.usage_percentage.toFixed(1)}%
            </span>
          </div>
        )}

        {quotaStatus.estimated_overage_cost > 0 && (
          <div className="flex items-center justify-between p-3 bg-red-500/10 rounded-xl border border-red-400/50">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <span className="text-red-300 font-medium">Estimated Overage</span>
            </div>
            <span className="text-red-300 font-bold">
              ${quotaStatus.estimated_overage_cost.toFixed(2)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between p-3 billing-card rounded-xl border admin-border">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            <span className="text-slate-600 dark:text-slate-300 font-medium">Next Reset</span>
          </div>
          <span className="text-slate-900 dark:text-white font-bold">
            {new Date(quotaStatus.next_reset_date).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric'
            })}
          </span>
        </div>

        {lastUpdate && (
          <div className="text-center pt-4 border-t admin-border">
            <div className="text-slate-500 text-xs">
              Last updated: {lastUpdate.toLocaleTimeString()}
            </div>
          </div>
        )}
      </div>

      {/* Warning Notifications */}
      <AnimatePresence>
        {quotaStatus.warning_threshold_reached && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-6 bg-amber-500/20 border border-amber-400/50 rounded-xl p-4"
          >
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
              <div>
                <div className="font-semibold text-amber-300">Warning Threshold Reached</div>
                <div className="text-amber-200 text-sm">
                  Consider upgrading your plan to avoid overage charges
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}