import { motion } from 'framer-motion';
import { Crown, Calendar, Settings, Spade as Upgrade, Shield, Users, Activity, BarChart3, Phone } from 'lucide-react';

interface PlanInfoProps {
  planDetails: {
    plan_name: string;
    plan_tier: string;
    monthly_price: number;
    calls_included: number | 'unlimited';
    overage_rate: number;
    features: string[];
    status: string;
    next_billing_date: string | null;
    is_unlimited: boolean;
    description: string;
    billing_period?: {
      start: string;
      end: string;
    };
  };
  usageMetrics: {
    current_usage: number;
    usage_efficiency: number;
    spam_filter_rate: number;
  };
  onUpgrade?: () => void;
  onManage?: () => void;
  loading?: boolean;
}

const getTierColor = (tier: string) => {
  switch (tier) {
    case 'starter': return 'from-gray-500 to-gray-600';
    case 'basic': return 'from-emerald-500 to-emerald-600';
    case 'professional': return 'from-blue-500 to-blue-600';
    case 'enterprise': return 'from-purple-500 to-purple-600';
    default: return 'from-slate-500 to-slate-600';
  }
};

const getTierIcon = (tier: string) => {
  switch (tier) {
    case 'starter': return Users;
    case 'basic': return Activity;
    case 'professional': return BarChart3;
    case 'enterprise': return Crown;
    default: return Shield;
  }
};

const isTrialStatus = (status: string): boolean => {
  return status?.toLowerCase() === 'trial' || status?.toLowerCase() === 'trialing';
};

const calculateDaysRemaining = (endDate: string | null | undefined): number => {
  if (!endDate) return 0;
  const end = new Date(endDate);
  if (isNaN(end.getTime())) return 0;
  const now = new Date();
  const diffMs = end.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
};

const formatBillingDate = (dateStr: string | null | undefined): string => {
  if (!dateStr) return 'N/A';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return 'N/A';
  const year = date.getFullYear();
  if (year < 2020 || year > 2100) return 'N/A';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export function PlanInfoDisplay({
  planDetails,
  usageMetrics,
  onUpgrade,
  onManage,
  loading = false
}: PlanInfoProps) {
  const TierIcon = getTierIcon(planDetails.plan_tier);
  const tierGradient = getTierColor(planDetails.plan_tier);
  const isTrial = isTrialStatus(planDetails.status);
  
  const billingEndDate = planDetails.billing_period?.end || planDetails.next_billing_date;
  const daysRemaining = calculateDaysRemaining(billingEndDate);
  const formattedBillingDate = formatBillingDate(billingEndDate);

  if (loading) {
    return (
      <div className="billing-surface backdrop-blur-xl rounded-2xl border admin-border p-6
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)] h-full min-h-[400px]">
        <div className="animate-pulse space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 billing-skeleton rounded-xl" />
            <div className="space-y-2 flex-1">
              <div className="h-5 billing-skeleton rounded w-32" />
              <div className="h-4 billing-skeleton rounded w-24" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="h-10 billing-skeleton rounded w-full" />
            <div className="h-4 billing-skeleton rounded w-3/4" />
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
      className="billing-surface backdrop-blur-xl rounded-2xl border admin-border p-6
               shadow-[0_8px_24px_rgba(0,0,0,0.3)]
               hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)] transition-all duration-300
               h-full flex flex-col"
    >
      {/* Header - Plan Name and Tier */}
      <div className="flex items-center gap-4 mb-6">
        <motion.div 
          className={`w-14 h-14 rounded-xl bg-gradient-to-br ${tierGradient} 
                    flex items-center justify-center shadow-lg border border-white/20 shrink-0`}
          whileHover={{ scale: 1.05 }}
          transition={{ type: "spring", stiffness: 300 }}
        >
          <TierIcon className="w-7 h-7 text-white" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-400 capitalize">{planDetails.plan_tier}</span>
            <span className="text-slate-500">•</span>
            <span className={`text-sm font-medium ${isTrial ? 'text-emerald-400' : 'text-slate-400'} capitalize`}>
              {planDetails.status}
            </span>
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span className="truncate">{planDetails.plan_name}</span>
            {planDetails.plan_tier === 'enterprise' && (
              <Crown className="w-5 h-5 text-amber-400 shrink-0" />
            )}
          </h3>
        </div>
      </div>

      {/* Price Display - Trial shows crossed out price + $0 */}
      <div className="mb-6">
        {isTrial ? (
          <div className="text-center">
            <div className="text-slate-500 line-through text-lg">
              ${planDetails.monthly_price > 0 ? planDetails.monthly_price.toFixed(2) : '99.00'}
            </div>
            <div className="text-3xl font-bold text-emerald-400">$0.00</div>
            <div className="text-slate-400 text-sm mt-1">per month (first 30 days free)</div>
          </div>
        ) : (
          <div className="text-center">
            <div className="text-3xl font-bold text-slate-900 dark:text-white">
              ${planDetails.monthly_price.toFixed(2)}
            </div>
            <div className="text-slate-400 text-sm mt-1">per month</div>
          </div>
        )}
      </div>

      {/* Description */}
      {planDetails.description && (
        <p className="text-slate-400 text-sm text-center mb-6">{planDetails.description}</p>
      )}

      {/* Plan Details Grid */}
      <div className="grid grid-cols-2 gap-4 mb-6 flex-1">
        {/* Monthly Allowance */}
        <div className="billing-card rounded-xl p-4 border admin-border">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center">
              <Phone className="w-4 h-4 text-emerald-400" />
            </div>
            <span className="text-xs font-medium text-slate-400">Monthly Allowance</span>
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white">
            {planDetails.calls_included === 'unlimited' ? 'Unlimited' : planDetails.calls_included.toLocaleString()}
          </div>
          <div className="text-slate-400 text-xs mt-1">
            {planDetails.calls_included === 'unlimited' ? 'calls' : 'calls included'}
          </div>
          {!planDetails.is_unlimited && planDetails.overage_rate > 0 && (
            <div className="mt-2 text-xs text-slate-500">
              Overage: ${planDetails.overage_rate}/call
            </div>
          )}
        </div>

        {/* Next Billing / Trial End */}
        <div className="billing-card rounded-xl p-4 border admin-border">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 bg-blue-500/20 rounded-lg flex items-center justify-center">
              <Calendar className="w-4 h-4 text-blue-400" />
            </div>
            <span className="text-xs font-medium text-slate-400">
              {isTrial ? 'Trial Ends' : 'Next Billing'}
            </span>
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white">
            {formattedBillingDate}
          </div>
          <div className="text-slate-400 text-xs mt-1">
            {daysRemaining > 0 ? `${daysRemaining} days remaining` : 'Ending soon'}
          </div>
        </div>
      </div>

      {/* Usage Efficiency Metrics */}
      <div className="grid grid-cols-3 gap-3 mb-6 py-4 border-t border-b admin-border">
        <div className="text-center">
          <div className="text-lg font-bold text-slate-900 dark:text-white">
            {usageMetrics.current_usage.toFixed(1)}%
          </div>
          <div className="text-slate-400 text-xs">Current Usage</div>
        </div>
        <div className="text-center">
          <div className="text-lg font-bold text-emerald-400">
            {usageMetrics.usage_efficiency.toFixed(1)}%
          </div>
          <div className="text-slate-400 text-xs">Efficiency</div>
        </div>
        <div className="text-center">
          <div className="text-lg font-bold text-purple-400">
            {usageMetrics.spam_filter_rate.toFixed(1)}%
          </div>
          <div className="text-slate-400 text-xs">Spam Filtered</div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3 mt-auto">
        {onUpgrade && planDetails.plan_tier !== 'enterprise' && (
          <motion.button
            onClick={onUpgrade}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 
                     bg-gradient-to-r from-purple-600 to-indigo-600 
                     text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 
                     transition-all duration-200 shadow-lg font-semibold text-sm"
          >
            <Upgrade className="w-4 h-4" />
            Upgrade
          </motion.button>
        )}
        
        {onManage && (
          <motion.button
            onClick={onManage}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 
                     billing-muted text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white
                     border admin-border rounded-lg transition-all duration-200 
                     font-semibold text-sm"
          >
            <Settings className="w-4 h-4" />
            Manage
          </motion.button>
        )}
      </div>
    </motion.div>
  );
}