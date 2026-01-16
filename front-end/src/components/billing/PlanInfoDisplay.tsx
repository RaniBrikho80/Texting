import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Crown, CheckCircle2, Calendar, DollarSign, TrendingUp, Settings, Spade as Upgrade, Star, Shield, Zap, Users, Activity, BarChart3, Phone } from 'lucide-react';

interface PlanInfoProps {
  planDetails: {
    plan_name: string;
    plan_tier: string;
    monthly_price: number;
    calls_included: number | 'unlimited';
    overage_rate: number;
    features: string[];
    status: string;
    next_billing_date: string;
    is_unlimited: boolean;
    description: string;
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

const getFeatureIcon = (feature: string) => {
  const featureLower = feature.toLowerCase();
  if (featureLower.includes('validation') || featureLower.includes('ai')) return Zap;
  if (featureLower.includes('analytics') || featureLower.includes('reporting')) return BarChart3;
  if (featureLower.includes('recording')) return Activity;
  if (featureLower.includes('transfer')) return TrendingUp;
  if (featureLower.includes('spam') || featureLower.includes('protection')) return Shield;
  return CheckCircle2;
};

export function PlanInfoDisplay({
  planDetails,
  usageMetrics,
  onUpgrade,
  onManage,
  loading = false
}: PlanInfoProps) {
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  
  const TierIcon = getTierIcon(planDetails.plan_tier);
  const tierGradient = getTierColor(planDetails.plan_tier);

  if (loading) {
    return (
      <div className="billing-surface backdrop-blur-xl rounded-3xl border admin-border p-8
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)] h-96">
        <div className="animate-pulse space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 billing-skeleton rounded-2xl" />
            <div className="space-y-2">
              <div className="h-6 billing-skeleton rounded w-48" />
              <div className="h-4 billing-skeleton rounded w-32" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="h-4 billing-skeleton rounded w-full" />
            <div className="h-4 billing-skeleton rounded w-3/4" />
            <div className="h-4 billing-skeleton rounded w-1/2" />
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
      <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <motion.div 
            className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${tierGradient} 
                      flex items-center justify-center shadow-lg border border-white/20`}
            whileHover={{ scale: 1.05, rotate: 5 }}
            transition={{ type: "spring", stiffness: 300 }}
          >
            <TierIcon className="w-8 h-8 text-white" />
          </motion.div>
          <div className="min-w-0">
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
              <span className="truncate">{planDetails.plan_name}</span>
              {planDetails.plan_tier === 'enterprise' && (
                <motion.div
                  animate={{ rotate: [0, 10, -10, 0] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="w-6 h-6 bg-gradient-to-r from-amber-400 to-orange-500 
                           rounded-full flex items-center justify-center"
                >
                  <Crown className="w-4 h-4 text-white" />
                </motion.div>
              )}
            </h3>
            <p className="text-slate-400 font-medium capitalize">{planDetails.plan_tier} • {planDetails.status}</p>
            <p className="text-slate-400 text-sm mt-1">{planDetails.description}</p>
          </div>
        </div>
        
        <div className="text-right shrink-0">
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white whitespace-nowrap">
            ${planDetails.monthly_price.toFixed(2)}
          </div>
          <div className="text-slate-400 text-sm">per month</div>
        </div>
      </div>

      {/* Plan Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        {/* Included Calls */}
        <div className="billing-card rounded-xl p-6 border admin-border">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-emerald-500/20 rounded-lg flex items-center justify-center">
              <Phone className="w-5 h-5 text-emerald-400" />
            </div>
            <h4 className="font-bold text-slate-900 dark:text-white">Monthly Allowance</h4>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
            {planDetails.calls_included === 'unlimited' ? 'Unlimited' : planDetails.calls_included.toLocaleString()}
          </div>
          <div className="text-slate-400 text-sm">
            {planDetails.calls_included === 'unlimited' ? 'No call limits' : 'calls included'}
          </div>
          {!planDetails.is_unlimited && (
            <div className="mt-3 text-xs text-slate-500">
              Overage: ${planDetails.overage_rate}/call
            </div>
          )}
        </div>

        {/* Next Billing */}
        <div className="billing-card rounded-xl p-6 border admin-border">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-blue-500/20 rounded-lg flex items-center justify-center">
              <Calendar className="w-5 h-5 text-blue-400" />
            </div>
            <h4 className="font-bold text-slate-900 dark:text-white">Next Billing</h4>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
            {new Date(planDetails.next_billing_date).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric'
            })}
          </div>
          <div className="text-slate-400 text-sm">
            {Math.ceil((new Date(planDetails.next_billing_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24))} days remaining
          </div>
        </div>
      </div>

      {/* Usage Efficiency Metrics */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="text-center">
          <div className="text-xl font-bold text-slate-900 dark:text-white mb-1">
            {usageMetrics.current_usage.toFixed(1)}%
          </div>
          <div className="text-slate-400 text-xs">Current Usage</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-bold text-emerald-400 mb-1">
            {usageMetrics.usage_efficiency.toFixed(1)}%
          </div>
          <div className="text-slate-400 text-xs">Efficiency</div>
        </div>
        <div className="text-center">
          <div className="text-xl font-bold text-purple-400 mb-1">
            {usageMetrics.spam_filter_rate.toFixed(1)}%
          </div>
          <div className="text-slate-400 text-xs">Spam Filtered</div>
        </div>
      </div>

      {/* Features List */}
      <div className="space-y-4 mb-8">
        <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Star className="w-5 h-5 text-amber-400" />
          Plan Features
        </h4>
        
        <div className="space-y-2">
          {(showAllFeatures ? planDetails.features : planDetails.features.slice(0, 4)).map((feature, index) => {
            const FeatureIcon = getFeatureIcon(feature);
            return (
              <motion.div
                key={feature}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1, duration: 0.3 }}
                className="flex items-center gap-3 p-3 billing-card rounded-lg border admin-border"
              >
                <FeatureIcon className="w-4 h-4 text-emerald-400" />
                <span className="text-slate-300 font-medium">{feature}</span>
              </motion.div>
            );
          })}
          
          {planDetails.features.length > 4 && (
            <motion.button
              onClick={() => setShowAllFeatures(!showAllFeatures)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full text-center py-2 text-blue-400 hover:text-blue-300 
                       text-sm font-medium transition-colors"
            >
              {showAllFeatures ? 'Show Less' : `Show ${planDetails.features.length - 4} More Features`}
            </motion.button>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3">
        {onUpgrade && planDetails.plan_tier !== 'enterprise' && (
          <motion.button
            onClick={onUpgrade}
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
            className="flex-1 flex items-center justify-center gap-2 px-6 py-3 
                     bg-gradient-to-r from-purple-600 to-indigo-600 
                     text-white rounded-xl hover:from-purple-700 hover:to-indigo-700 
                     transition-all duration-200 shadow-lg hover:shadow-xl
                     transform hover:-translate-y-0.5 font-semibold"
          >
            <Upgrade className="w-5 h-5" />
            Upgrade Plan
          </motion.button>
        )}
        
        {onManage && (
          <motion.button
            onClick={onManage}
            whileHover={{ scale: 1.02, y: -2 }}
            whileTap={{ scale: 0.98 }}
            className="flex-1 flex items-center justify-center gap-2 px-6 py-3 
                     billing-muted text-slate-300 hover:text-white
                     border admin-border hover:admin-border 
                     rounded-xl hover:billing-skeleton transition-all duration-200 
                     shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 font-semibold"
          >
            <Settings className="w-5 h-5" />
            Manage Plan
          </motion.button>
        )}
      </div>
    </motion.div>
  );
}