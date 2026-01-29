import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Target, TrendingUp, Clock, RefreshCw, AlertCircle } from 'lucide-react';
import { useBillingData } from '../../hooks/useBillingData';
import { UsageMeter } from './UsageMeter';
import { PlanInfoDisplay } from './PlanInfoDisplay';
import { AnalyticsDashboard } from './AnalyticsDashboard';
import { QuotaMonitor } from './QuotaMonitor';
import { CallHistoryTable } from './CallHistoryTable';

interface ReceptionistDashboardProps {
  organizationId: string;
}

function ErrorCard({ message, onRetry, isRetrying }: { message: string; onRetry: () => void; isRetrying: boolean }) {
  return (
    <div className="billing-surface backdrop-blur-xl rounded-2xl border border-red-500/30 p-6
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)] h-full min-h-[300px]
                    flex flex-col items-center justify-center text-center">
      <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
      <p className="text-slate-600 dark:text-slate-300 mb-4">{message}</p>
      <button
        onClick={onRetry}
        disabled={isRetrying}
        className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 
                   text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 
                   transition-all duration-200 disabled:opacity-50"
      >
        <RefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
        {isRetrying ? 'Retrying...' : 'Retry'}
      </button>
    </div>
  );
}

export function ReceptionistDashboard({ organizationId }: ReceptionistDashboardProps) {
  const [activeSection, setActiveSection] = useState<'overview' | 'analytics' | 'history'>('overview');
  const [isRetrying, setIsRetrying] = useState(false);

  const {
    usageData,
    quotaStatus,
    planInfo,
    callHistory,
    analytics,
    validationStats,
    loading,
    error,
    refreshAll
  } = useBillingData(organizationId);

  const handleRetry = async () => {
    setIsRetrying(true);
    await refreshAll();
    setIsRetrying(false);
  };

  const tabContentVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { 
      opacity: 1, 
      x: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1]
      }
    },
    exit: { 
      opacity: 0, 
      x: -20,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 lg:space-y-8">
      {/* Section Navigation within Receptionist */}
      <motion.div 
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="billing-surface backdrop-blur-xl border admin-border rounded-lg sm:rounded-xl lg:rounded-2xl p-1.5 sm:p-2"
      >
        <nav className="flex">
          {[
            { id: 'overview', label: 'Overview', icon: Target },
            { id: 'analytics', label: 'Analytics', icon: TrendingUp },
            { id: 'history', label: 'Call History', icon: Clock }
          ].map((section) => {
            const Icon = section.icon;
            const isActive = activeSection === section.id;
            
            return (
              <motion.button
                key={section.id}
                onClick={() => setActiveSection(section.id as any)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 lg:gap-3 px-2 sm:px-4 lg:px-6 py-2 sm:py-2.5 lg:py-3 rounded-md sm:rounded-lg lg:rounded-xl font-semibold text-xs sm:text-sm lg:text-base transition-all duration-300 ${
                  isActive
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg'
                    : 'text-slate-400 hover:text-white hover:billing-card'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-4.5 sm:h-4.5 lg:w-5 lg:h-5" />
                <span className="hidden sm:inline">{section.label}</span>
                <span className="sm:hidden">{section.label.substring(0, 4)}</span>
              </motion.button>
            );
          })}
        </nav>
      </motion.div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeSection}
          variants={tabContentVariants}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          {activeSection === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 lg:gap-8">
              {/* Usage Meter */}
              <div className="lg:col-span-1">
                {error.usage && !usageData ? (
                  <ErrorCard 
                    message={error.usage} 
                    onRetry={handleRetry} 
                    isRetrying={isRetrying} 
                  />
                ) : (
                  <UsageMeter
                    callsUsed={usageData?.quota.calls_used || 0}
                    callsIncluded={usageData?.quota.calls_included || 0}
                    usagePercentage={usageData?.quota.usage_percentage || 0}
                    quotaStatus={quotaStatus?.quota_status || 'normal'}
                    daysRemaining={usageData?.current_period.days_remaining || 0}
                    billingPeriodEnd={planInfo?.plan?.billing_period?.end || null}
                    overageCalls={usageData?.quota.overage_calls || 0}
                    estimatedOverageCost={quotaStatus?.estimated_overage_cost || 0}
                    legitimacyRate={usageData?.call_breakdown.legitimacy_rate || 0}
                    loading={loading.usage}
                  />
                )}
              </div>

              {/* Plan Info */}
              <div className="lg:col-span-1">
                {error.plan && !planInfo ? (
                  <ErrorCard 
                    message={error.plan} 
                    onRetry={handleRetry} 
                    isRetrying={isRetrying} 
                  />
                ) : planInfo?.plan ? (
                  <PlanInfoDisplay
                    planDetails={planInfo.plan}
                    usageMetrics={planInfo.usage_metrics || {
                      current_usage: 0,
                      usage_efficiency: 0,
                      spam_filter_rate: 0
                    }}
                    loading={loading.plan}
                  />
                ) : (
                  <PlanInfoDisplay
                    planDetails={{
                      plan_name: 'Loading...',
                      plan_tier: 'starter',
                      monthly_price: 0,
                      calls_included: 0,
                      overage_rate: 0,
                      features: [],
                      status: 'loading',
                      next_billing_date: null,
                      is_unlimited: false,
                      description: ''
                    }}
                    usageMetrics={{
                      current_usage: 0,
                      usage_efficiency: 0,
                      spam_filter_rate: 0
                    }}
                    loading={true}
                  />
                )}
              </div>

              {/* Quota Monitor */}
              <div className="lg:col-span-1">
                {error.quota && !quotaStatus ? (
                  <ErrorCard 
                    message={error.quota} 
                    onRetry={handleRetry} 
                    isRetrying={isRetrying} 
                  />
                ) : (
                  <QuotaMonitor
                    quotaStatus={quotaStatus}
                    onRefresh={refreshAll}
                    autoRefresh={true}
                    refreshInterval={60000}
                  />
                )}
              </div>
            </div>
          )}

          {activeSection === 'analytics' && (
            <div className="space-y-4 sm:space-y-6 lg:space-y-8">
              <AnalyticsDashboard
                analyticsData={analytics}
                timeframe="month"
                onTimeframeChange={() => {}}
                onRefresh={refreshAll}
                loading={loading.analytics}
              />
              
              {/* Validation Statistics */}
              {validationStats && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
                  {[
                    {
                      label: 'Total Analyzed',
                      value: validationStats.summary.total_calls_analyzed.toLocaleString(),
                      icon: Target,
                      color: 'from-blue-500 to-blue-600'
                    },
                    {
                      label: 'AI Accuracy',
                      value: `${validationStats.summary.ai_accuracy_rate.toFixed(1)}%`,
                      icon: Target,
                      color: 'from-purple-500 to-purple-600'
                    },
                    {
                      label: 'Avg Confidence',
                      value: `${(validationStats.summary.average_confidence * 100).toFixed(1)}%`,
                      icon: Target,
                      color: 'from-emerald-500 to-emerald-600'
                    },
                    {
                      label: 'Processing Time',
                      value: `${validationStats.summary.average_processing_time.toFixed(1)}ms`,
                      icon: Clock,
                      color: 'from-amber-500 to-amber-600'
                    }
                  ].map((stat, index) => {
                    const Icon = stat.icon;
                    return (
                      <motion.div
                        key={stat.label}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1, duration: 0.4 }}
                        className="billing-surface backdrop-blur-xl rounded-lg sm:rounded-xl lg:rounded-2xl p-3 sm:p-4 lg:p-6 border admin-border
                                 shadow-[0_6px_16px_rgba(0,0,0,0.2)] sm:shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 mb-2 sm:mb-4">
                          <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-md sm:rounded-lg bg-gradient-to-r ${stat.color} 
                                        flex items-center justify-center shadow-md sm:shadow-lg`}>
                            <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                          </div>
                        </div>
                        <div className="text-lg sm:text-xl lg:text-2xl font-bold text-slate-900 dark:text-white mb-0.5 sm:mb-1">
                          {stat.value}
                        </div>
                        <div className="text-xs sm:text-sm lg:text-base text-slate-400 font-medium">{stat.label}</div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeSection === 'history' && (
            <CallHistoryTable
              callHistory={callHistory}
              loading={loading.history}
              onViewDetails={(callId) => {
                console.log('View call details:', callId);
              }}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}