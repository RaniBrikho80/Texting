import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from '../../lib/axiosConfig';
import { 
  Wallet, TrendingUp, Phone, Users, Zap, DollarSign, 
  CreditCard, RefreshCw, AlertCircle, ChevronRight,
  Clock, Activity, Loader2, Plus, Settings, Shield,
  BarChart3, PhoneCall, PhoneOutgoing, Bot, ChevronDown
} from 'lucide-react';
import { useOrganization } from '../../lib/context';
import StripePaymentModal from './StripePaymentModal';
import TopUpAmountModal from './TopUpAmountModal';
import AddPaymentMethodModal from './AddPaymentMethodModal';
import UsageByCategorySection from './UsageByCategorySection';
import CardChargeHistorySection from './CardChargeHistorySection';
import TransactionHistorySection from './TransactionHistorySection';

interface OrganizationBalance {
  balance: number;
  currency: string;
  auto_recharge_enabled: boolean;
  auto_recharge_amount: number;
  auto_recharge_threshold: number;
  low_balance_threshold: number;
  stripe_customer_id: string | null;
}

interface ServiceAnalytics {
  total_calls: number;
  total_minutes: number;
  total_cost: number;
  average_duration: number;
  success_rate: number;
  peak_hours: Array<{ hour: number; calls: number }>;
  daily_trend: Array<{ date: string; calls: number; cost: number }>;
}

interface UsageDetails {
  summary: {
    total_calls: number;
    total_seconds: number;
    total_billed_minutes: number;
    total_charges_dollars: number;
    average_call_duration_seconds: number;
  };
  by_service: {
    ai_receptionist: ServiceAnalytics;
    outbound_campaigns: ServiceAnalytics;
    custom_agents: ServiceAnalytics;
  };
  recent_activity: Array<{
    id: string;
    service: string;
    timestamp: string;
    duration: number;
    cost: number;
    status: string;
  }>;
}

type ServiceTab = 'overview' | 'ai_receptionist' | 'outbound_campaigns' | 'custom_agents';

interface EnterpriseBillingDashboardProps {
  billingData?: any;
}

const EnterpriseBillingDashboard: React.FC<EnterpriseBillingDashboardProps> = ({ billingData }) => {
  console.log('[EnterpriseBilling] Component mounted with enterprise billing - DEBUG FIX');
  const { organization } = useOrganization();
  console.log('[EnterpriseBilling] Organization ID:', organization?.id);
  const [activeTab, setActiveTab] = useState<ServiceTab>('overview');
  const [balance, setBalance] = useState<OrganizationBalance | null>(null);
  const [usage, setUsage] = useState<UsageDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [topUpAmount, setTopUpAmount] = useState<number>(100);
  const [showAmountModal, setShowAmountModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showAutoRechargeModal, setShowAutoRechargeModal] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [usageData, setUsageData] = useState<{
    totalCalls: number;
    totalMinutes: number;
    totalCost: number;
    avgCallDuration: number;
    successRate: number;
  } | null>(null);
  const [perMinuteRate, setPerMinuteRate] = useState<number>(22); // Default to 22 cents
  const [paymentMethod, setPaymentMethod] = useState<{
    id: string;
    brand: string;
    last4: string;
    expMonth: number;
    expYear: number;
  } | null>(null);
  const [loadingPaymentMethod, setLoadingPaymentMethod] = useState(false);
  const [showAddPaymentMethodModal, setShowAddPaymentMethodModal] = useState(false);
  const [usageLoading, setUsageLoading] = useState(true);

  const fetchPaymentMethodStatus = async () => {
    const orgId = billingData?.organization?.id || organization?.id;
    if (!orgId) return;

    try {
      setLoadingPaymentMethod(true);
      const response = await axios.get('/api/v1/payments/payment-method-status', {
        headers: {
          'X-Organization-ID': orgId
        }
      });

      if (response.data.hasPaymentMethod && response.data.defaultPaymentMethod) {
        setPaymentMethod(response.data.defaultPaymentMethod);
      } else {
        setPaymentMethod(null);
      }
    } catch (error) {
      console.error('[EnterpriseBilling] Error fetching payment method:', error);
      setPaymentMethod(null);
    } finally {
      setLoadingPaymentMethod(false);
    }
  };

  const fetchEnterpriseUsageData = async () => {
    try {
      setLoading(true);
      setUsageLoading(true);
      
      // Get the organization from billingData or use current organization
      const orgId = billingData?.organization?.id || organization?.id;
      if (!orgId) {
        throw new Error('No organization ID available');
      }

      // Fetch usage data from enterprise usage endpoint - MONTH TO DATE
      const currentDate = new Date();
      // Calculate first day of current month for month-to-date
      const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      startOfMonth.setHours(0, 0, 0, 0);
      
      console.log('[EnterpriseBilling] Fetching MONTH-TO-DATE usage data:', {
        startDate: startOfMonth.toISOString(),
        endDate: currentDate.toISOString(),
        orgId,
        monthName: startOfMonth.toLocaleString('default', { month: 'long' })
      });
      
      const response = await axios.get('/api/v1/billing/enterprise/usage', {
        params: {
          startDate: startOfMonth.toISOString(),
          endDate: currentDate.toISOString()
        },
        headers: {
          'X-Organization-ID': orgId
        }
      });

      // The enterprise endpoint returns data directly (not wrapped in success/data)
      if (response.data && response.data.summary) {
        const usageData = response.data;
        
        // Extract usage stats from the direct response
        const totalCalls = usageData.summary.total_calls || 0;
        const totalSeconds = usageData.summary.total_seconds || 0;
        const totalBilledMinutes = usageData.summary.total_billed_minutes || 0;
        const totalCost = usageData.summary.total_charges_dollars || 0;

        // Capture the per-minute rate from the response
        const rateInCents = usageData.summary.per_minute_rate_cents || 22;
        setPerMinuteRate(rateInCents);
        
        console.log('[EnterpriseBilling] Fetched usage data:', { 
          totalCalls, 
          totalBilledMinutes, 
          totalCost,
          totalSeconds,
          perMinuteRateCents: rateInCents
        });

        // Use the data returned from the enterprise billing endpoint
        setUsage(usageData);
        
        // Set the dashboard usage data
        setUsageData({
          totalCalls,
          totalMinutes: totalBilledMinutes, // Use the billed minutes from backend
          totalCost,
          avgCallDuration: totalCalls > 0 ? totalSeconds / totalCalls : 0,
          successRate: usageData.summary.success_rate || 95
        });
      }
      setLoading(false);
      setUsageLoading(false);
      
    } catch (error: any) {
      console.error('[EnterpriseBilling] Error fetching usage data:', error);
      console.error('[EnterpriseBilling] Error details:', {
        message: error.message,
        code: error.code,
        response: error.response,
        request: error.request?.responseURL,
        config: {
          url: error.config?.url,
          baseURL: error.config?.baseURL,
          method: error.config?.method,
          headers: error.config?.headers
        }
      });
      // Set default usage data if API fails
      setUsage({
        summary: {
          total_calls: 0,
          total_seconds: 0,
          total_billed_minutes: 0,
          total_charges_dollars: 0,
          average_call_duration_seconds: 0
        },
        by_service: {
          ai_receptionist: {
            total_calls: 0,
            total_minutes: 0,
            total_cost: 0,
            success_rate: 0,
            average_call_duration_seconds: 0
          },
          outbound_campaigns: {
            total_calls: 0,
            total_minutes: 0,
            total_cost: 0,
            success_rate: 0,
            average_call_duration_seconds: 0
          },
          custom_agents: {
            total_calls: 0,
            total_minutes: 0,
            total_cost: 0,
            success_rate: 0,
            average_call_duration_seconds: 0
          }
        },
        recent_activity: []
      });
      
      setUsageData({
        totalCalls: 0,
        totalMinutes: 0,
        totalCost: 0,
        avgCallDuration: 0,
        successRate: 95
      });
      
      setLoading(false);
      setUsageLoading(false);
    }
  };

  useEffect(() => {
    console.log('[EnterpriseBilling] useEffect triggered:', { 
      hasBillingData: !!billingData, 
      hasOrganizationId: !!organization?.id,
      billingDataEnterprise: billingData?.is_enterprise,
      organizationId: organization?.id
    });
    
    if (billingData) {
      console.log('[EnterpriseBilling] Processing billing data...');
      
      // Use the billing data passed as props for balance
      setBalance({
        balance: billingData.balance?.current || 0,
        currency: billingData.balance?.currency || 'USD',
        auto_recharge_enabled: false,
        auto_recharge_amount: 100,
        auto_recharge_threshold: 50,
        low_balance_threshold: 25,
        stripe_customer_id: billingData.organization?.stripe_customer_id || null
      });
      
      // For enterprise accounts, fetch actual usage data from calls
      console.log('[EnterpriseBilling] About to call fetchEnterpriseUsageData...');
      fetchEnterpriseUsageData();
      fetchPaymentMethodStatus();
      console.log('[EnterpriseBilling] Using billing data from props:', { 
        balance: billingData.balance?.current,
        currency: billingData.balance?.currency 
      });
    } else if (organization?.id) {
      console.log('[EnterpriseBilling] No billing data, calling fetchAllData...');
      fetchAllData();
      fetchPaymentMethodStatus();
    } else {
      console.log('[EnterpriseBilling] No billing data and no organization ID - forcing fetchEnterpriseUsageData');
      // Force fetch the usage data anyway since component is mounting and we have detected enterprise billing
      fetchEnterpriseUsageData();
      fetchPaymentMethodStatus();
    }
  }, [billingData, organization?.id]);

  const fetchAllData = async () => {
    try {
      setLoading(true);
      setUsageLoading(true);
      setError(null);

      // Fetch balance from organization_balances
      const balanceResponse = await axios.get(`/api/v1/billing/balance`, {
        headers: {
          'X-Organization-ID': organization?.id
        }
      });
      setBalance(balanceResponse.data);

      // Fetch usage details
      const usageResponse = await axios.get('/api/v1/billing/enterprise/usage', {
        headers: {
          'X-Organization-ID': organization?.id
        }
      });
      setUsage(usageResponse.data);

    } catch (err: any) {
      console.error('[EnterpriseBilling] Error fetching data:', err);
      setError(err.response?.data?.error || 'Failed to load billing data');
    } finally {
      setLoading(false);
      setUsageLoading(false);
    }
  };

  const handleTopUp = async () => {
    try {
      setProcessingPayment(true);
      const amount = parseFloat(topUpAmount);
      
      await axios.post('/api/v1/billing/top-up', {
        amount: amount,
        organization_id: organization?.id
      });

      await fetchAllData();
      setShowTopUpModal(false);
      setTopUpAmount('100');
    } catch (err: any) {
      console.error('Top-up failed:', err);
      alert('Failed to process top-up. Please try again.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleAutoRecharge = async (enable: boolean) => {
    try {
      setProcessingPayment(true);
      
      await axios.post('/api/v1/billing/auto-recharge', {
        enabled: enable,
        amount: 500,
        threshold: 50,
        organization_id: organization?.id
      });

      await fetchAllData();
      setShowAutoRechargeModal(false);
    } catch (err: any) {
      console.error('Auto-recharge update failed:', err);
      alert('Failed to update auto-recharge settings.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const getServiceIcon = (service: ServiceTab) => {
    switch (service) {
      case 'ai_receptionist':
        return <Phone className="w-5 h-5" />;
      case 'outbound_campaigns':
        return <PhoneOutgoing className="w-5 h-5" />;
      case 'custom_agents':
        return <Bot className="w-5 h-5" />;
      default:
        return <BarChart3 className="w-5 h-5" />;
    }
  };

  const getBalanceStatus = () => {
    if (!balance) return { color: 'text-slate-600 dark:text-slate-400', bg: 'admin-card admin-border', message: 'Loading...' };
    
    // Handle negative balance (overdue)
    if (balance.balance < 0) {
      return { 
        color: 'text-red-500', 
        bg: 'bg-red-500/20 border-red-500/50', 
        message: 'Balance overdue - Top up required' 
      };
    }
    
    if (balance.balance < balance.low_balance_threshold) {
      return { 
        color: 'text-red-400', 
        bg: 'bg-red-500/10 border-red-500/30', 
        message: 'Low balance - Top up recommended' 
      };
    } else if (balance.balance < 100) {
      return { 
        color: 'text-yellow-400', 
        bg: 'bg-yellow-500/10 border-yellow-500/30', 
        message: 'Balance getting low' 
      };
    }
    return { 
      color: 'text-emerald-400', 
      bg: 'bg-emerald-500/10 border-emerald-500/30', 
      message: 'Healthy balance' 
    };
  };

  const balanceStatus = getBalanceStatus();

  // Progressive loading: Show page structure immediately, skeleton states in data sections
  const showSkeletonData = loading && !balance && !usage;
  // Separate loading state for usage KPIs (Total Charges, Minutes Used)
  const showUsageSkeleton = usageLoading;

  return (
    <div className="space-y-6">
      {/* Account Balance Section */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="admin-card dark:backdrop-blur-xl border admin-border rounded-2xl p-8 shadow-sm dark:shadow-2xl"
      >
        <div className="flex items-start justify-between mb-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-gradient-to-br from-emerald-500 to-teal-600 
                          rounded-xl flex items-center justify-center shadow-lg">
              <Wallet className="w-7 h-7 text-white" />
            </div>
            <div>
              <h2 className="text-3xl font-bold text-slate-900 dark:text-white">Account Balance</h2>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowAmountModal(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600
                       hover:from-emerald-600 hover:to-teal-700 text-white rounded-lg font-medium 
                       transition-all shadow-lg hover:shadow-xl transform hover:scale-105"
            >
              <Plus className="w-4 h-4" />
              Top Up
            </button>
            <button
              disabled
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium cursor-not-allowed opacity-50
                        billing-muted text-slate-500 dark:text-slate-400 border admin-border`}
              title="Auto-Recharge feature is disabled"
            >
              <RefreshCw className="w-4 h-4" />
              {balance?.auto_recharge_enabled ? 'Auto-Recharge ON' : 'Enable Auto-Recharge'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className={`p-6 rounded-xl border ${balanceStatus.bg}`}>
            <div className="flex items-center justify-between mb-2">
              <DollarSign className={`w-6 h-6 ${balanceStatus.color}`} />
              <span className={`text-xs font-medium ${balanceStatus.color}`}>
                {balanceStatus.message}
              </span>
            </div>
            {showSkeletonData ? (
              <div className="animate-pulse">
                <div className="h-9 billing-skeleton rounded w-32 mb-2"></div>
                <div className="h-4 billing-skeleton rounded w-16"></div>
              </div>
            ) : (
              <>
                <p className={`text-3xl font-bold ${balanceStatus.color}`}>
                  {balance ? formatCurrency(balance.balance) : '$0.00'}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">Funds</p>
              </>
            )}
          </div>

          <div className="p-6 billing-card rounded-xl border admin-border">
            <div className="flex items-center justify-between mb-2">
              <Activity className="w-6 h-6 text-blue-400" />
              <span className="text-xs text-blue-400">This Month</span>
            </div>
            {showUsageSkeleton ? (
              <div className="animate-pulse">
                <div className="h-9 billing-skeleton rounded w-32 mb-2"></div>
                <div className="h-4 billing-skeleton rounded w-24"></div>
              </div>
            ) : (
              <>
                <p className="text-3xl font-bold text-slate-900 dark:text-white">
                  {usage ? formatCurrency(usage.summary.total_charges_dollars) : '$0.00'}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">Total Charges</p>
              </>
            )}
          </div>

          <div className="p-6 admin-card rounded-xl border admin-border">
            <div className="flex items-center justify-between mb-2">
              <Clock className="w-6 h-6 text-purple-400" />
              <span className="text-xs text-purple-400">Usage</span>
            </div>
            {showUsageSkeleton ? (
              <div className="animate-pulse">
                <div className="h-9 admin-muted rounded w-24 mb-2"></div>
                <div className="h-4 admin-muted rounded w-20"></div>
              </div>
            ) : (
              <>
                <p className="text-3xl font-bold text-slate-900 dark:text-white">
                  {usage ? usage.summary.total_billed_minutes.toLocaleString() : '0'}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">Minutes Used</p>
              </>
            )}
          </div>
        </div>
      </motion.div>

      {/* Payment Method Section */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="admin-card dark:backdrop-blur-xl border admin-border rounded-2xl p-8 shadow-sm dark:shadow-2xl"
      >
        {/* Only show header when not loading and payment method exists */}
        {!loadingPaymentMethod && paymentMethod && (
          <div className="flex items-start justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 
                            rounded-xl flex items-center justify-center shadow-lg">
                <CreditCard className="w-7 h-7 text-white" />
              </div>
              <div>
                <h2 className="text-3xl font-bold text-slate-900 dark:text-white">Payment Method</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">Your default payment method</p>
              </div>
            </div>
          </div>
        )}

        {loadingPaymentMethod ? (
          // Premium skeleton state - no flicker, instant structure
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 admin-card rounded-xl border admin-border">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 admin-muted rounded-lg animate-pulse"></div>
                <div className="flex-1 space-y-2">
                  <div className="h-5 admin-muted rounded w-24 animate-pulse"></div>
                  <div className="h-4 admin-muted rounded w-32 animate-pulse"></div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-4 border-t admin-border">
                <div className="space-y-2">
                  <div className="h-3 admin-muted rounded w-16 animate-pulse"></div>
                  <div className="h-4 admin-muted rounded w-20 animate-pulse"></div>
                </div>
                <div className="h-6 admin-muted rounded w-16 animate-pulse"></div>
              </div>
            </div>
            <div className="p-6 admin-card rounded-xl border admin-border">
              <div className="space-y-3">
                <div className="h-5 admin-muted rounded w-40 animate-pulse"></div>
                <div className="h-4 admin-muted rounded w-full animate-pulse"></div>
                <div className="h-4 admin-muted rounded w-3/4 animate-pulse"></div>
              </div>
            </div>
          </div>
        ) : paymentMethod ? (
          // Premium Payment Method Card
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <motion.div 
              whileHover={{ scale: 1.01, y: -2 }}
              transition={{ duration: 0.2 }}
              className="relative p-6 admin-card rounded-xl 
                       border admin-border shadow-lg hover:shadow-xl 
                       hover:border-emerald-400/30 transition-all duration-300 overflow-hidden"
            >
              {/* Glow effect on hover */}
              <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-teal-500/5 opacity-0 
                            hover:opacity-100 transition-opacity duration-300"></div>
              
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-4">
                  <div className="relative">
                    <div className="w-12 h-12 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 
                                  rounded-lg flex items-center justify-center border border-emerald-400/40 
                                  shadow-[0_0_20px_rgba(16,185,129,0.15)]">
                      <CreditCard className="w-6 h-6 text-emerald-400" />
                    </div>
                    {/* Pulse ring */}
                    <div className="absolute inset-0 rounded-lg bg-emerald-400/20 animate-ping 
                                  opacity-20"></div>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-slate-900 dark:text-white font-semibold capitalize tracking-wide">
                        {paymentMethod.brand}
                      </p>
                      <div className="px-2 py-0.5 bg-emerald-500/20 border border-emerald-400/30 
                                    rounded-full">
                        <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
                          Primary
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-400 font-mono mt-1">•••• •••• •••• {paymentMethod.last4}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-4 mt-4 border-t admin-border">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-500 uppercase tracking-wide mb-1">Expires</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white font-mono">
                      {String(paymentMethod.expMonth).padStart(2, '0')}/{paymentMethod.expYear}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 
                                rounded-lg border border-emerald-400/20">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.6)] 
                                  animate-pulse"></div>
                    <span className="text-xs font-semibold text-emerald-300">Active</span>
                  </div>
                </div>
              </div>
            </motion.div>

            <div className="p-6 bg-gradient-to-br from-blue-500/10 to-indigo-500/10 
                          rounded-xl border border-blue-400/30">
              <div className="flex items-center gap-2 mb-3">
                <Shield className="w-5 h-5 text-blue-400" />
                <h3 className="font-medium text-slate-900 dark:text-white">Requirements Status</h3>
              </div>
              <div className="space-y-3 mb-4">
                <div className="flex items-start gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-2"></div>
                  <div>
                    <p className="text-sm font-medium text-emerald-300">Payment method on file ✓</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {paymentMethod.brand} •••• {paymentMethod.last4}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className={`w-1.5 h-1.5 rounded-full mt-2 ${
                    (balance?.balance || 0) >= 20 ? 'bg-emerald-400' : 'bg-yellow-400'
                  }`}></div>
                  <div>
                    <p className={`text-sm font-medium ${
                      (balance?.balance || 0) >= 20 ? 'text-emerald-300' : 'text-yellow-300'
                    }`}>
                      {(balance?.balance || 0) >= 20 ? '$20 minimum balance met ✓' : '$20 minimum balance required'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Current Balance: {balance ? formatCurrency(balance.balance) : '$0.00'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                {(balance?.balance || 0) < 20 && (
                  <button
                    onClick={() => setShowAmountModal(true)}
                    className="flex-1 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 
                             hover:from-emerald-600 hover:to-teal-700 text-white rounded-lg text-sm 
                             font-medium transition-all shadow-lg hover:shadow-xl flex items-center 
                             justify-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Top Up Balance
                  </button>
                )}
                <button
                  onClick={() => setShowAddPaymentMethodModal(true)}
                  className="flex-1 py-2 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 
                           rounded-lg text-sm font-medium transition-colors"
                >
                  Update Card
                </button>
              </div>
            </div>
          </div>
        ) : (
          // Premium "Complete Setup" Experience - No harsh warnings
          <div className="relative overflow-hidden">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="relative p-8 bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-amber-600/10 
                       rounded-xl border-2 border-amber-400/30 shadow-2xl backdrop-blur-sm
                       hover:shadow-amber-500/20 transition-all duration-300"
            >
              {/* Ambient glow effect */}
              <div className="absolute inset-0 bg-gradient-to-br from-amber-400/5 to-orange-500/5 
                            opacity-50 blur-xl"></div>
              
              {/* Animated gradient border shimmer */}
              <div className="absolute inset-0 rounded-xl opacity-30">
                <div className="absolute inset-[-2px] bg-gradient-to-r from-amber-400 via-orange-400 
                              to-amber-500 rounded-xl blur-sm animate-pulse"></div>
              </div>
              
              <div className="relative z-10">
                <div className="flex items-start gap-5 mb-6">
                  {/* Premium icon with animation */}
                  <div className="relative">
                    <motion.div 
                      animate={{ 
                        rotate: [0, -5, 5, -5, 0],
                        scale: [1, 1.05, 1]
                      }}
                      transition={{ 
                        duration: 2, 
                        repeat: Infinity, 
                        repeatDelay: 3 
                      }}
                      className="w-14 h-14 bg-gradient-to-br from-amber-400/20 to-orange-500/20 
                               rounded-xl flex items-center justify-center border-2 border-amber-400/40
                               shadow-[0_0_30px_rgba(251,191,36,0.3)]"
                    >
                      <CreditCard className="w-7 h-7 text-amber-300" />
                    </motion.div>
                    {/* Orbital ring */}
                    <div className="absolute inset-[-3px] border-2 border-amber-400/20 rounded-xl 
                                  animate-spin" style={{ animationDuration: '8s' }}></div>
                  </div>
                  
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Complete Your Setup</h3>
                      <span className="px-2.5 py-1 bg-amber-500/20 border border-amber-400/40 
                                     rounded-full text-xs font-bold text-amber-300 uppercase tracking-wider
                                     shadow-[0_0_10px_rgba(251,191,36,0.2)]">
                        Required
                      </span>
                    </div>
                    
                    <p className="text-slate-700 dark:text-slate-200 mb-6 text-base leading-relaxed">
                      Add a payment method to unlock AI Receptionists and Outbound Campaigns. 
                      Your card won't be charged until you use the services.
                    </p>
                    
                    {/* Requirements checklist with better design */}
                    <div className="mb-7 space-y-3.5">
                      <div className="flex items-start gap-3 group">
                        <div className="relative mt-1">
                          <div className={`w-5 h-5 rounded-full flex items-center justify-center
                                        ${(balance?.balance || 0) >= 20 
                                          ? 'bg-emerald-400/20 border-2 border-emerald-400/60' 
                                          : 'bg-amber-400/10 border-2 border-amber-400/40'}`}>
                            {(balance?.balance || 0) >= 20 ? (
                              <div className="w-2 h-2 rounded-full bg-emerald-400 
                                            shadow-[0_0_6px_rgba(16,185,129,0.8)]"></div>
                            ) : (
                              <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></div>
                            )}
                          </div>
                        </div>
                        <div>
                          <p className={`text-sm font-semibold ${
                            (balance?.balance || 0) >= 20 ? 'text-emerald-300' : 'text-amber-200'
                          }`}>
                            {(balance?.balance || 0) >= 20 ? '✓ ' : ''}$20 minimum balance
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                            Current: {balance ? formatCurrency(balance.balance) : '$0.00'}
                            {(balance?.balance || 0) < 20 && ' • Top up after adding payment method'}
                          </p>
                        </div>
                      </div>
                      
                      <div className="flex items-start gap-3 group">
                        <div className="relative mt-1">
                          <div className="w-5 h-5 rounded-full flex items-center justify-center
                                       bg-amber-400/10 border-2 border-amber-400/40">
                            <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></div>
                          </div>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-amber-200">
                            Payment method on file
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                            Securely stored with Stripe • Cancel anytime
                          </p>
                        </div>
                      </div>
                    </div>
                    
                    {/* Premium CTA button */}
                    <motion.button
                      whileHover={{ scale: 1.02, y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setShowAddPaymentMethodModal(true)}
                      className="group relative w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r 
                               from-amber-500 via-orange-500 to-amber-600 
                               hover:from-amber-400 hover:via-orange-400 hover:to-amber-500
                               text-white rounded-xl font-semibold text-base
                               shadow-[0_8px_30px_rgba(251,191,36,0.35)] 
                               hover:shadow-[0_12px_40px_rgba(251,191,36,0.45)]
                               transition-all duration-300
                               flex items-center justify-center gap-3 overflow-hidden"
                    >
                      {/* Button shimmer effect */}
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent 
                                    translate-x-[-200%] group-hover:translate-x-[200%] transition-transform duration-1000"></div>
                      
                      <CreditCard className="w-5 h-5 relative z-10" />
                      <span className="relative z-10">Add Payment Method</span>
                      <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform 
                                             duration-200 relative z-10" />
                    </motion.button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </motion.div>

      {/* Usage by Category Section */}
      <UsageByCategorySection organizationId={billingData?.organization?.id || organization?.id || ''} />

      {/* Card Charge History Section */}
      <CardChargeHistorySection organizationId={billingData?.organization?.id || organization?.id || ''} />

      {/* Transaction History Section - Complete ledger view */}
      <TransactionHistorySection organizationId={billingData?.organization?.id || organization?.id || ''} />

      {/* Service Tabs Navigation */}
      <div className="admin-card backdrop-blur-xl border admin-border rounded-xl p-2">
        <div className="flex gap-2 overflow-x-auto">
          {(['overview', 'ai_receptionist', 'outbound_campaigns', 'custom_agents'] as ServiceTab[]).map((tab) => (
            <motion.button
              key={tab}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setActiveTab(tab)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all
                        whitespace-nowrap ${
                          activeTab === tab
                            ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:billing-muted'
                        }`}
            >
              {getServiceIcon(tab)}
              <span className="capitalize">
                {tab === 'ai_receptionist' ? 'AI Receptionists' : 
                 tab === 'outbound_campaigns' ? 'Outbound Agents' :
                 tab === 'custom_agents' ? 'Custom Agents' : 'Overview'}
              </span>
            </motion.button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.3 }}
        >
          {activeTab === 'overview' && (
            <OverviewTab usage={usage} balance={balance} perMinuteRate={perMinuteRate} />
          )}
          {activeTab === 'ai_receptionist' && (
            <ServiceDetailTab 
              serviceName="AI Receptionists" 
              serviceData={usage?.by_service?.ai_receptionist}
              icon={<Phone className="w-6 h-6" />}
              color="blue"
            />
          )}
          {activeTab === 'outbound_campaigns' && (
            <ServiceDetailTab 
              serviceName="Outbound Agents" 
              serviceData={usage?.by_service?.outbound_campaigns}
              icon={<PhoneOutgoing className="w-6 h-6" />}
              color="green"
            />
          )}
          {activeTab === 'custom_agents' && (
            <ServiceDetailTab 
              serviceName="Custom Agents" 
              serviceData={usage?.by_service?.custom_agents}
              icon={<Bot className="w-6 h-6" />}
              color="purple"
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Top Up Amount Selection Modal */}
      <TopUpAmountModal
        isOpen={showAmountModal}
        onClose={() => setShowAmountModal(false)}
        onProceed={(amount) => {
          setTopUpAmount(amount);
          setShowAmountModal(false);
          setShowPaymentModal(true);
        }}
      />

      {/* Stripe Payment Modal */}
      <StripePaymentModal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        amount={topUpAmount}
        onSuccess={() => {
          fetchAllData();
        }}
        organizationId={billingData?.organization?.id || organization?.id || ''}
      />

      {/* Add Payment Method Modal */}
      <AddPaymentMethodModal
        isOpen={showAddPaymentMethodModal}
        onClose={() => setShowAddPaymentMethodModal(false)}
        organizationId={billingData?.organization?.id || organization?.id || ''}
        onSuccess={() => {
          fetchPaymentMethodStatus();
          setShowAddPaymentMethodModal(false);
        }}
      />

      {/* Auto-Recharge Modal */}
      <AnimatePresence>
        {showAutoRechargeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowAutoRechargeModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="billing-card border admin-border rounded-2xl p-6 max-w-md w-full shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-600 
                              rounded-xl flex items-center justify-center">
                  <RefreshCw className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">Auto-Recharge</h3>
                  <p className="text-sm text-slate-400">Never run out of balance</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="p-4 billing-surface border admin-border rounded-lg">
                  <h4 className="font-medium text-slate-900 dark:text-white mb-2">How it works:</h4>
                  <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                    <li className="flex items-start gap-2">
                      <ChevronRight className="w-4 h-4 text-green-400 mt-0.5" />
                      <span>Automatically adds $500 when balance drops below $50</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ChevronRight className="w-4 h-4 text-green-400 mt-0.5" />
                      <span>Uses your saved payment method</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ChevronRight className="w-4 h-4 text-green-400 mt-0.5" />
                      <span>Can be disabled anytime</span>
                    </li>
                  </ul>
                </div>

                {balance?.auto_recharge_enabled && (
                  <div className="p-3 bg-green-500/10 border border-green-400/30 rounded-lg">
                    <p className="text-green-300 text-sm">
                      Auto-recharge is currently enabled
                    </p>
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    onClick={() => setShowAutoRechargeModal(false)}
                    className="flex-1 py-3 billing-muted hover:opacity-80 text-slate-600 dark:text-slate-300 
                             rounded-lg font-medium transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleAutoRecharge(!balance?.auto_recharge_enabled)}
                    disabled={processingPayment}
                    className={`flex-1 py-3 rounded-lg font-medium transition-all 
                             disabled:opacity-50 disabled:cursor-not-allowed
                             flex items-center justify-center gap-2 ${
                               balance?.auto_recharge_enabled
                                 ? 'bg-red-500/20 hover:bg-red-500/30 text-red-300'
                                 : 'bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700 text-white'
                             }`}
                  >
                    {processingPayment ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Shield className="w-4 h-4" />
                    )}
                    {balance?.auto_recharge_enabled ? 'Disable' : 'Enable'} Auto-Recharge
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Overview Tab Component
const OverviewTab: React.FC<{ usage: UsageDetails | null; balance: OrganizationBalance | null; perMinuteRate: number }> = ({ usage, balance, perMinuteRate }) => {
  // State for collapsible Recent Activity section
  const [isRecentActivityExpanded, setIsRecentActivityExpanded] = useState(false);
  
  // Check if there's any usage data
  const hasUsage = usage && usage.summary && usage.summary.total_calls > 0;
  
  if (!hasUsage) {
    return (
      <div className="space-y-6">
        <div className="admin-card backdrop-blur-xl border admin-border rounded-2xl p-12">
          <div className="text-center">
            <div className="w-20 h-20 bg-gradient-to-br from-indigo-500/20 to-purple-500/20 
                          rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
              <PhoneCall className="w-10 h-10 text-indigo-400" />
            </div>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">No Usage Yet</h3>
            <p className="text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Your enterprise billing is active and ready. All services are available with 
              per-minute billing at ${(perMinuteRate / 100).toFixed(2)}/minute. Usage will appear here as calls are made.
            </p>
            <div className="mt-6 grid grid-cols-3 gap-4 max-w-lg mx-auto">
              <div className="p-3 admin-muted rounded-lg">
                <Phone className="w-6 h-6 text-blue-400 mx-auto mb-2" />
                <p className="text-xs text-slate-600 dark:text-slate-400">AI Receptionist</p>
                <p className="text-sm font-medium text-slate-900 dark:text-white">Ready</p>
              </div>
              <div className="p-3 admin-muted rounded-lg">
                <PhoneOutgoing className="w-6 h-6 text-green-400 mx-auto mb-2" />
                <p className="text-xs text-slate-600 dark:text-slate-400">Outbound</p>
                <p className="text-sm font-medium text-slate-900 dark:text-white">Ready</p>
              </div>
              <div className="p-3 admin-muted rounded-lg">
                <Bot className="w-6 h-6 text-purple-400 mx-auto mb-2" />
                <p className="text-xs text-slate-600 dark:text-slate-400">Custom Agents</p>
                <p className="text-sm font-medium text-slate-900 dark:text-white">Ready</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <div className="space-y-6">
      {/* Overall Analytics */}
      <div className="admin-card backdrop-blur-xl border admin-border rounded-2xl p-6">
        <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-6">Overall Analytics</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-4 admin-muted rounded-xl border admin-border">
            <div className="flex items-center justify-between mb-2">
              <PhoneCall className="w-5 h-5 text-blue-400" />
              <span className="text-xs text-blue-400">Total</span>
            </div>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">
              {usage?.summary?.total_calls ? usage.summary.total_calls.toLocaleString() : '0'}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400">Total Calls</p>
          </div>

          <div className="p-4 admin-muted rounded-xl border admin-border">
            <div className="flex items-center justify-between mb-2">
              <Clock className="w-5 h-5 text-green-400" />
              <span className="text-xs text-green-400">Average</span>
            </div>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">
              {usage?.summary?.average_call_duration_seconds ? Math.round(usage.summary.average_call_duration_seconds / 60) : 0}m
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400">Avg Duration</p>
          </div>

          <div className="p-4 admin-muted rounded-xl border admin-border">
            <div className="flex items-center justify-between mb-2">
              <TrendingUp className="w-5 h-5 text-purple-400" />
              <span className="text-xs text-purple-400">Rate</span>
            </div>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">${(perMinuteRate / 100).toFixed(2)}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">Per Minute</p>
          </div>

          <div className="p-4 admin-muted rounded-xl border admin-border">
            <div className="flex items-center justify-between mb-2">
              <Zap className="w-5 h-5 text-yellow-400" />
              <span className="text-xs text-yellow-400">Status</span>
            </div>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">Active</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">All Services</p>
          </div>
        </div>
      </div>

      {/* Service Summary */}
      <div className="admin-card backdrop-blur-xl border admin-border rounded-2xl p-6">
        <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-6">Service Breakdown</h3>
        
        <div className="space-y-4">
          <ServiceSummaryRow 
            name="AI Receptionists"
            icon={<Phone className="w-5 h-5" />}
            data={usage?.by_service?.ai_receptionist}
            color="blue"
          />
          <ServiceSummaryRow 
            name="Outbound Agents"
            icon={<PhoneOutgoing className="w-5 h-5" />}
            data={usage?.by_service?.outbound_campaigns}
            color="green"
          />
          <ServiceSummaryRow 
            name="Custom Agents"
            icon={<Bot className="w-5 h-5" />}
            data={usage?.by_service?.custom_agents}
            color="purple"
          />
        </div>
      </div>

      {/* Recent Activity - Collapsible */}
      {usage?.recent_activity && usage.recent_activity.length > 0 && (
        <div className="admin-card backdrop-blur-xl border admin-border rounded-2xl overflow-hidden">
          <button
            onClick={() => setIsRecentActivityExpanded(!isRecentActivityExpanded)}
            className="w-full p-6 flex items-center justify-between hover:billing-muted transition-colors"
          >
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">Recent Activity</h3>
            <motion.div
              animate={{ rotate: isRecentActivityExpanded ? 180 : 0 }}
              transition={{ duration: 0.2 }}
            >
              <ChevronDown className="w-5 h-5 text-slate-600 dark:text-slate-400" />
            </motion.div>
          </button>
          
          <AnimatePresence>
            {isRecentActivityExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden"
              >
                <div className="px-6 pb-6">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="text-left text-xs font-medium text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                          <th className="pb-3">Service</th>
                          <th className="pb-3">Time</th>
                          <th className="pb-3">Duration</th>
                          <th className="pb-3">Status</th>
                          <th className="pb-3 text-right">Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y admin-border">
                        {usage.recent_activity.slice(0, 10).map((activity) => (
                          <tr key={activity.id} className="hover:billing-muted transition-colors">
                            <td className="py-3">
                              <span className="text-sm text-slate-900 dark:text-white capitalize">{activity.service}</span>
                            </td>
                            <td className="py-3 text-sm text-slate-700 dark:text-slate-300">
                              {new Date(activity.timestamp).toLocaleString()}
                            </td>
                            <td className="py-3 text-sm text-slate-700 dark:text-slate-300">
                              {Math.round(activity.duration / 60)}m
                            </td>
                            <td className="py-3">
                              <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                                activity.status === 'completed' 
                                  ? 'bg-green-500/20 text-green-300'
                                  : 'bg-yellow-500/20 text-yellow-300'
                              }`}>
                                {activity.status}
                              </span>
                            </td>
                            <td className="py-3 text-sm font-medium text-slate-900 dark:text-white text-right">
                              ${activity.cost.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

// Service Summary Row Component
const ServiceSummaryRow: React.FC<{
  name: string;
  icon: React.ReactNode;
  data: ServiceAnalytics | undefined;
  color: 'blue' | 'green' | 'purple';
}> = ({ name, icon, data, color }) => {
  const colorClasses = {
    blue: 'text-blue-400 bg-blue-500/10 border-blue-400/30',
    green: 'text-green-400 bg-green-500/10 border-green-400/30',
    purple: 'text-purple-400 bg-purple-500/10 border-purple-400/30'
  };

  return (
    <div className="flex items-center justify-between p-4 admin-muted rounded-xl 
                  border admin-border hover:opacity-90 transition-all">
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${colorClasses[color]}`}>
          {icon}
        </div>
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{name}</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {data?.total_calls || 0} calls • {data?.total_minutes || 0} minutes
          </p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-lg font-bold text-slate-900 dark:text-white">
          ${data?.total_cost?.toFixed(2) || '0.00'}
        </p>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {data?.success_rate ? `${data.success_rate}% success` : 'No data'}
        </p>
      </div>
    </div>
  );
};

// Service Detail Tab Component
const ServiceDetailTab: React.FC<{
  serviceName: string;
  serviceData: ServiceAnalytics | undefined;
  icon: React.ReactNode;
  color: 'blue' | 'green' | 'purple';
}> = ({ serviceName, serviceData, icon, color }) => {
  const colorClasses = {
    blue: 'from-blue-500 to-cyan-600',
    green: 'from-green-500 to-emerald-600',
    purple: 'from-purple-500 to-pink-600'
  };

  if (!serviceData) {
    return (
      <div className="admin-card backdrop-blur-xl border admin-border rounded-2xl p-12">
        <div className="text-center">
          <div className={`w-20 h-20 bg-gradient-to-br ${colorClasses[color]} 
                        rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg`}>
            {icon}
          </div>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">{serviceName}</h3>
          <p className="text-slate-600 dark:text-slate-400">No activity recorded yet</p>
          <p className="text-sm text-slate-500 dark:text-slate-500 mt-2">Service is active and ready to use</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Service Header */}
      <div className={`bg-gradient-to-r ${colorClasses[color]} p-6 rounded-2xl shadow-xl`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/20 backdrop-blur rounded-xl flex items-center justify-center">
              {icon}
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">{serviceName}</h3>
              <p className="text-slate-900 dark:text-white/80">Detailed analytics and performance metrics</p>
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <MetricCard 
          title="Total Calls"
          value={serviceData.total_calls.toLocaleString()}
          subtitle="All time"
          icon={<PhoneCall className="w-5 h-5" />}
          color={color}
        />
        <MetricCard 
          title="Total Minutes"
          value={serviceData.total_minutes.toLocaleString()}
          subtitle="Billed time"
          icon={<Clock className="w-5 h-5" />}
          color={color}
        />
        <MetricCard 
          title="Total Cost"
          value={`$${serviceData.total_cost.toFixed(2)}`}
          subtitle="All charges"
          icon={<DollarSign className="w-5 h-5" />}
          color={color}
        />
        <MetricCard 
          title="Success Rate"
          value={`${serviceData.success_rate}%`}
          subtitle="Completion rate"
          icon={<TrendingUp className="w-5 h-5" />}
          color={color}
        />
      </div>

      {/* Daily Trend Chart */}
      {serviceData.daily_trend && serviceData.daily_trend.length > 0 && (
        <div className="billing-card border admin-border backdrop-blur-xl rounded-2xl p-6">
          <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Daily Trend</h4>
          <div className="space-y-2">
            {serviceData.daily_trend.slice(-7).map((day) => (
              <div key={day.date} className="flex items-center justify-between p-3 
                                           billing-muted rounded-lg hover:opacity-90 transition-all">
                <span className="text-sm text-slate-600 dark:text-slate-300">
                  {new Date(day.date).toLocaleDateString()}
                </span>
                <div className="flex items-center gap-4">
                  <span className="text-sm text-slate-400">{day.calls} calls</span>
                  <span className="text-sm font-medium text-slate-900 dark:text-white">${day.cost.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Peak Hours */}
      {serviceData.peak_hours && serviceData.peak_hours.length > 0 && (
        <div className="billing-card border admin-border backdrop-blur-xl rounded-2xl p-6">
          <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Peak Activity Hours</h4>
          <div className="grid grid-cols-24 gap-1">
            {Array.from({ length: 24 }, (_, hour) => {
              const data = serviceData.peak_hours.find(h => h.hour === hour);
              const intensity = data ? Math.min(data.calls / 10, 1) : 0;
              
              return (
                <div
                  key={hour}
                  className="h-12 rounded billing-muted flex items-end justify-center p-1"
                  title={`${hour}:00 - ${data?.calls || 0} calls`}
                >
                  <div
                    className={`w-full rounded transition-all bg-gradient-to-t ${
                      color === 'blue' ? 'from-blue-500 to-cyan-500' :
                      color === 'green' ? 'from-green-500 to-emerald-500' :
                      'from-purple-500 to-pink-500'
                    }`}
                    style={{ height: `${intensity * 100}%`, opacity: intensity }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between mt-2">
            <span className="text-xs text-slate-500">12 AM</span>
            <span className="text-xs text-slate-500">6 AM</span>
            <span className="text-xs text-slate-500">12 PM</span>
            <span className="text-xs text-slate-500">6 PM</span>
            <span className="text-xs text-slate-500">11 PM</span>
          </div>
        </div>
      )}
    </div>
  );
};

// Metric Card Component
const MetricCard: React.FC<{
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  color: 'blue' | 'green' | 'purple';
}> = ({ title, value, subtitle, icon, color }) => {
  const colorClasses = {
    blue: 'text-blue-400',
    green: 'text-green-400',
    purple: 'text-purple-400'
  };

  return (
    <div className="billing-muted dark:backdrop-blur-xl border rounded-xl p-4">
      <div className="flex items-center justify-between mb-2">
        <span className={colorClasses[color]}>{icon}</span>
        <span className="text-xs text-slate-500">{subtitle}</span>
      </div>
      <p className="text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
      <p className="text-sm text-slate-400 mt-1">{title}</p>
    </div>
  );
};

export default EnterpriseBillingDashboard;