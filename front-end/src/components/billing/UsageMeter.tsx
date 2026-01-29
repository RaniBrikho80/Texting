import { motion, AnimatePresence } from 'framer-motion';
import { Phone, AlertTriangle, CheckCircle2, TrendingUp, AlertCircle, Activity } from 'lucide-react';

interface UsageMeterProps {
  callsUsed: number;
  callsIncluded: number | 'unlimited';
  usagePercentage: number;
  quotaStatus: 'normal' | 'warning' | 'exceeded' | 'unlimited';
  daysRemaining: number;
  billingPeriodEnd?: string | null;
  overageCalls?: number;
  estimatedOverageCost?: number;
  legitimacyRate?: number;
  loading?: boolean;
}

const calculateDaysRemaining = (endDate: string | null | undefined, fallbackDays: number): number => {
  if (endDate) {
    const end = new Date(endDate);
    if (!isNaN(end.getTime()) && end.getFullYear() >= 2020 && end.getFullYear() <= 2100) {
      const now = new Date();
      const diffMs = end.getTime() - now.getTime();
      const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      if (days >= 0 && days <= 365) {
        return days;
      }
    }
  }
  if (fallbackDays > 0 && fallbackDays <= 365) {
    return fallbackDays;
  }
  return 30;
};

export function UsageMeter({
  callsUsed,
  callsIncluded,
  usagePercentage,
  quotaStatus,
  daysRemaining,
  billingPeriodEnd,
  overageCalls = 0,
  estimatedOverageCost = 0,
  legitimacyRate = 0,
  loading = false
}: UsageMeterProps) {
  const actualDaysRemaining = calculateDaysRemaining(billingPeriodEnd, daysRemaining);
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'normal': return 'text-emerald-400 bg-emerald-500/10 border-emerald-400/50';
      case 'warning': return 'text-amber-400 bg-amber-500/10 border-amber-400/50';
      case 'exceeded': return 'text-red-400 bg-red-500/10 border-red-400/50';
      case 'unlimited': return 'text-blue-400 bg-blue-500/10 border-blue-400/50';
      default: return 'text-slate-400 billing-card admin-border';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'normal': return CheckCircle2;
      case 'warning': return AlertTriangle;
      case 'exceeded': return AlertCircle;
      case 'unlimited': return TrendingUp;
      default: return Activity;
    }
  };

  const getProgressColor = (status: string, percentage: number) => {
    if (status === 'unlimited') return 'from-blue-500 to-blue-600';
    if (status === 'exceeded') return 'from-red-500 to-red-600';
    if (percentage >= 90) return 'from-red-500 to-red-600';
    if (percentage >= 80) return 'from-amber-500 to-amber-600';
    return 'from-emerald-500 to-emerald-600';
  };

  const StatusIcon = getStatusIcon(quotaStatus);

  if (loading) {
    return (
      <div className="billing-surface backdrop-blur-xl rounded-3xl border admin-border p-8
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)] h-80">
        <div className="animate-pulse space-y-6">
          <div className="h-6 billing-skeleton rounded w-32" />
          <div className="w-32 h-32 billing-skeleton rounded-full mx-auto" />
          <div className="space-y-3">
            <div className="h-4 billing-skeleton rounded w-48 mx-auto" />
            <div className="h-4 billing-skeleton rounded w-32 mx-auto" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="billing-surface backdrop-blur-xl rounded-3xl border admin-border p-8
               shadow-[0_8px_24px_rgba(0,0,0,0.3)]
               hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition-all duration-300"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                       rounded-xl flex items-center justify-center border border-purple-400/30">
            <Phone className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">Call Usage</h3>
            <p className="text-slate-400 text-sm">Monthly allowance tracking</p>
          </div>
        </div>
        
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold border ${getStatusColor(quotaStatus)}`}>
          <StatusIcon className="w-4 h-4" />
          <span className="capitalize">{quotaStatus}</span>
        </div>
      </div>

      {/* Circular Progress */}
      <div className="relative w-40 h-40 mx-auto mb-8">
        <svg className="w-40 h-40 transform -rotate-90" viewBox="0 0 100 100">
          {/* Background circle */}
          <circle
            cx="50"
            cy="50"
            r="40"
            stroke="currentColor"
            strokeWidth="8"
            fill="none"
            className="text-slate-300 dark:text-slate-700/50"
          />
          {/* Progress circle */}
          <motion.circle
            cx="50"
            cy="50"
            r="40"
            stroke="url(#gradient)"
            strokeWidth="8"
            fill="none"
            strokeDasharray={`${2 * Math.PI * 40}`}
            initial={{ strokeDashoffset: 2 * Math.PI * 40 }}
            animate={{ 
              strokeDashoffset: callsIncluded === 'unlimited' 
                ? 0 
                : 2 * Math.PI * 40 * (1 - Math.min(usagePercentage, 100) / 100)
            }}
            transition={{ duration: 1.5, ease: "easeOut" }}
            strokeLinecap="round"
          />
          {/* Gradient definition */}
          <defs>
            <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" className={getProgressColor(quotaStatus, usagePercentage).split(' ')[0].replace('from-', '')} />
              <stop offset="100%" className={getProgressColor(quotaStatus, usagePercentage).split(' ')[1].replace('to-', '')} />
            </linearGradient>
          </defs>
        </svg>
        
        {/* Center content */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center">
            <motion.div 
              key={usagePercentage}
              initial={{ scale: 1.2, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="text-3xl font-bold text-slate-900 dark:text-white"
            >
              {callsIncluded === 'unlimited' ? '∞' : `${usagePercentage.toFixed(0)}%`}
            </motion.div>
            <div className="text-slate-400 text-sm font-medium">Used</div>
          </div>
        </div>
      </div>

      {/* Usage Details */}
      <div className="space-y-4">
        <div className="text-center">
          <div className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
            {callsUsed.toLocaleString()} {callsIncluded === 'unlimited' ? '' : `of ${callsIncluded.toLocaleString()}`}
          </div>
          <div className="text-slate-400 font-medium">
            Calls {callsIncluded === 'unlimited' ? 'this month' : 'used this month'}
          </div>
        </div>

        {callsIncluded !== 'unlimited' && (
          <div className="text-center">
            <div className="text-lg font-semibold text-slate-600 dark:text-slate-300">
              {typeof callsIncluded === 'number' ? (callsIncluded - callsUsed).toLocaleString() : 0} remaining
            </div>
            <div className="text-slate-400 text-sm">
              {actualDaysRemaining} days left in billing cycle
            </div>
          </div>
        )}

        {/* Overage Alert */}
        <AnimatePresence>
          {quotaStatus === 'exceeded' && overageCalls > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="bg-red-500/20 border border-red-400/50 rounded-xl p-4 mt-4"
            >
              <div className="flex items-center gap-3 mb-2">
                <AlertCircle className="w-5 h-5 text-red-400" />
                <span className="font-semibold text-red-300">Quota Exceeded</span>
              </div>
              <div className="text-red-200 text-sm">
                <div>{overageCalls} overage calls</div>
                {estimatedOverageCost > 0 && (
                  <div>Estimated cost: ${estimatedOverageCost.toFixed(2)}</div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Legitimacy Rate */}
        {legitimacyRate > 0 && (
          <div className="billing-card rounded-xl p-4 border admin-border">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300 text-sm font-medium">Call Legitimacy</span>
              <span className="text-emerald-400 font-bold">{legitimacyRate.toFixed(1)}%</span>
            </div>
            <div className="w-full billing-skeleton rounded-full h-2 mt-2">
              <motion.div 
                className="bg-gradient-to-r from-emerald-500 to-emerald-600 h-2 rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${legitimacyRate}%` }}
                transition={{ duration: 1, ease: "easeOut" }}
              />
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}