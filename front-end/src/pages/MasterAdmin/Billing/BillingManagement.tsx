import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CreditCard,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Calendar,
  Users,
  Package,
  Settings,
  Download,
  Upload,
  AlertCircle,
  CheckCircle,
  XCircle,
  Edit2,
  Trash2,
  Plus,
  Search,
  Filter,
  ArrowUp,
  ArrowDown,
  Activity,
  Shield,
  Zap,
  Star,
  Award,
  Target,
  Percent,
  Wallet
} from 'lucide-react';
import BillingActionsPanel from './BillingActionsPanel';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';

interface SubscriptionPlan {
  id: string;
  name: string;
  description: string;
  price: number;
  billingCycle: 'monthly' | 'yearly';
  features: string[];
  limits: {
    users: number;
    calls: number;
    aiAgents: number;
    storage: number;
  };
  isActive: boolean;
  subscriberCount: number;
  revenue: number;
  color: string;
  icon: string;
}

interface BillingMetrics {
  totalRevenue: number;
  monthlyRecurring: number;
  averageRevenue: number;
  churnRate: number;
  growthRate: number;
  lifetimeValue: number;
  paymentSuccess: number;
  pendingInvoices: number;
  overdueAmount: number;
}

interface Transaction {
  id: string;
  organizationId: string;
  organizationName: string;
  amount: number;
  status: 'success' | 'pending' | 'failed';
  type: 'subscription' | 'usage' | 'addon' | 'refund';
  date: string;
  description: string;
  paymentMethod: string;
}

const BillingManagement: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'plans' | 'transactions' | 'invoices' | 'actions'>('overview');
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [metrics, setMetrics] = useState<BillingMetrics | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Mock data
  const mockPlans: SubscriptionPlan[] = [
    {
      id: '1',
      name: 'Starter',
      description: 'Perfect for small businesses getting started',
      price: 299,
      billingCycle: 'monthly',
      features: [
        'Up to 5 users',
        '1,000 calls/month',
        '1 AI Agent',
        '10GB storage',
        'Basic analytics',
        'Email support'
      ],
      limits: { users: 5, calls: 1000, aiAgents: 1, storage: 10 },
      isActive: true,
      subscriberCount: 45,
      revenue: 13455,
      color: 'from-green-500 to-emerald-500',
      icon: 'Zap'
    },
    {
      id: '2',
      name: 'Professional',
      description: 'Advanced features for growing companies',
      price: 799,
      billingCycle: 'monthly',
      features: [
        'Up to 20 users',
        '10,000 calls/month',
        '5 AI Agents',
        '100GB storage',
        'Advanced analytics',
        'Priority support',
        'Custom integrations',
        'API access'
      ],
      limits: { users: 20, calls: 10000, aiAgents: 5, storage: 100 },
      isActive: true,
      subscriberCount: 67,
      revenue: 53533,
      color: 'from-blue-500 to-cyan-500',
      icon: 'Star'
    },
    {
      id: '3',
      name: 'Enterprise',
      description: 'Complete solution for large organizations',
      price: 2499,
      billingCycle: 'monthly',
      features: [
        'Unlimited users',
        'Unlimited calls',
        'Unlimited AI Agents',
        'Unlimited storage',
        'Custom analytics',
        'Dedicated support',
        'Custom integrations',
        'Full API access',
        'SLA guarantee',
        'Custom training'
      ],
      limits: { users: -1, calls: -1, aiAgents: -1, storage: -1 },
      isActive: true,
      subscriberCount: 23,
      revenue: 57477,
      color: 'from-purple-500 to-pink-500',
      icon: 'Award'
    }
  ];

  const mockMetrics: BillingMetrics = {
    totalRevenue: 124465,
    monthlyRecurring: 89456,
    averageRevenue: 678,
    churnRate: 2.3,
    growthRate: 15.7,
    lifetimeValue: 24567,
    paymentSuccess: 98.5,
    pendingInvoices: 12,
    overdueAmount: 4567
  };

  const mockTransactions: Transaction[] = [
    {
      id: '1',
      organizationId: 'org-1',
      organizationName: 'Acme Healthcare',
      amount: 799,
      status: 'success',
      type: 'subscription',
      date: '2024-01-15',
      description: 'Professional Plan - Monthly',
      paymentMethod: 'Visa ****4242'
    },
    {
      id: '2',
      organizationId: 'org-2',
      organizationName: 'Global Realty',
      amount: 2499,
      status: 'success',
      type: 'subscription',
      date: '2024-01-14',
      description: 'Enterprise Plan - Monthly',
      paymentMethod: 'Mastercard ****8888'
    },
    {
      id: '3',
      organizationId: 'org-3',
      organizationName: 'Premier Law',
      amount: 156,
      status: 'pending',
      type: 'usage',
      date: '2024-01-13',
      description: 'Additional calls overage',
      paymentMethod: 'Invoice'
    }
  ];

  const revenueData = [
    { month: 'Jan', revenue: 89456, target: 85000 },
    { month: 'Feb', revenue: 92345, target: 90000 },
    { month: 'Mar', revenue: 98765, target: 95000 },
    { month: 'Apr', revenue: 103456, target: 100000 },
    { month: 'May', revenue: 112345, target: 105000 },
    { month: 'Jun', revenue: 124465, target: 115000 }
  ];

  const churnData = [
    { month: 'Jan', rate: 3.2 },
    { month: 'Feb', rate: 2.8 },
    { month: 'Mar', rate: 2.5 },
    { month: 'Apr', rate: 2.6 },
    { month: 'May', rate: 2.4 },
    { month: 'Jun', rate: 2.3 }
  ];

  useEffect(() => {
    fetchBillingData();
  }, []);

  const fetchBillingData = async () => {
    setLoading(true);
    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000));
      setPlans(mockPlans);
      setMetrics(mockMetrics);
      setTransactions(mockTransactions);
    } catch (error) {
      console.error('Failed to fetch billing data:', error);
    } finally {
      setLoading(false);
    }
  };

  const MetricCard = ({ icon: Icon, label, value, trend, trendValue, color, prefix = '' }: any) => (
    <motion.div
      whileHover={{ scale: 1.02 }}
      className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20"
    >
      <div className="flex items-center justify-between mb-4">
        <div className={`p-3 rounded-lg bg-gradient-to-br ${color}`}>
          <Icon className="h-6 w-6 text-white" />
        </div>
        {trend !== undefined && (
          <div className={`flex items-center gap-1 text-sm ${
            trend > 0 ? 'text-green-400' : trend < 0 ? 'text-red-400' : 'text-gray-400'
          }`}>
            {trend > 0 ? <ArrowUp className="h-4 w-4" /> : trend < 0 ? <ArrowDown className="h-4 w-4" /> : null}
            <span>{Math.abs(trend)}%</span>
          </div>
        )}
      </div>
      <div>
        <p className="text-white/60 text-sm mb-1">{label}</p>
        <p className="text-2xl font-bold text-white">{prefix}{value}</p>
        {trendValue && (
          <p className="text-xs text-white/50 mt-1">{trendValue}</p>
        )}
      </div>
    </motion.div>
  );

  const PlanCard = ({ plan }: { plan: SubscriptionPlan }) => {
    const IconComponent = 
      plan.icon === 'Zap' ? Zap :
      plan.icon === 'Star' ? Star :
      Award;

    return (
      <motion.div
        whileHover={{ scale: 1.02 }}
        className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20"
      >
        <div className="flex justify-between items-start mb-4">
          <div className={`p-3 rounded-lg bg-gradient-to-br ${plan.color}`}>
            <IconComponent className="h-8 w-8 text-white" />
          </div>
          <div className="flex gap-2">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                setEditingPlan(plan);
                setShowPlanModal(true);
              }}
              className="p-2 bg-white/10 rounded-lg hover:bg-white/20"
            >
              <Edit2 className="h-4 w-4 text-white" />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="p-2 bg-white/10 rounded-lg hover:bg-red-500/20"
            >
              <Trash2 className="h-4 w-4 text-white" />
            </motion.button>
          </div>
        </div>

        <h3 className="text-xl font-bold text-white mb-2">{plan.name}</h3>
        <p className="text-white/60 text-sm mb-4">{plan.description}</p>

        <div className="mb-4">
          <span className="text-3xl font-bold text-white">${plan.price}</span>
          <span className="text-white/60">/{plan.billingCycle}</span>
        </div>

        <div className="space-y-2 mb-4">
          {plan.features.slice(0, 3).map((feature, index) => (
            <div key={index} className="flex items-center gap-2 text-white/80 text-sm">
              <CheckCircle className="h-4 w-4 text-green-400" />
              <span>{feature}</span>
            </div>
          ))}
          {plan.features.length > 3 && (
            <p className="text-white/60 text-sm">+{plan.features.length - 3} more features</p>
          )}
        </div>

        <div className="pt-4 border-t border-white/10">
          <div className="flex justify-between text-sm">
            <span className="text-white/60">Subscribers</span>
            <span className="text-white font-semibold">{plan.subscriberCount}</span>
          </div>
          <div className="flex justify-between text-sm mt-2">
            <span className="text-white/60">Monthly Revenue</span>
            <span className="text-white font-semibold">${plan.revenue.toLocaleString()}</span>
          </div>
        </div>
      </motion.div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-purple-500"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold text-white mb-2">Billing Management</h2>
          <p className="text-white/60">Manage subscription plans and monitor revenue</p>
        </div>
        <div className="flex gap-4">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="px-4 py-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-lg text-white flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            Export Report
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              setEditingPlan(null);
              setShowPlanModal(true);
            }}
            className="px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            New Plan
          </motion.button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-4 border-b border-white/20">
        {(['overview', 'plans', 'transactions', 'invoices', 'actions'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`pb-4 px-2 text-sm font-medium transition-colors relative flex items-center gap-1.5 ${
              activeTab === tab ? 'text-white' : 'text-white/60 hover:text-white/80'
            }`}
          >
            {tab === 'actions' && <Wallet className="w-4 h-4" />}
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
            {activeTab === tab && (
              <motion.div
                layoutId="activeTab"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-purple-600 to-pink-600"
              />
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'overview' && metrics && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-6"
          >
            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                icon={DollarSign}
                label="Total Revenue"
                value={metrics.totalRevenue.toLocaleString()}
                trend={metrics.growthRate}
                trendValue="vs last month"
                color="from-green-500 to-emerald-500"
                prefix="$"
              />
              <MetricCard
                icon={TrendingUp}
                label="MRR"
                value={metrics.monthlyRecurring.toLocaleString()}
                trend={12.5}
                trendValue="Monthly Recurring"
                color="from-blue-500 to-cyan-500"
                prefix="$"
              />
              <MetricCard
                icon={Users}
                label="Avg Revenue/User"
                value={metrics.averageRevenue.toLocaleString()}
                trend={8.3}
                trendValue="Per organization"
                color="from-purple-500 to-pink-500"
                prefix="$"
              />
              <MetricCard
                icon={Activity}
                label="Churn Rate"
                value={metrics.churnRate.toFixed(1)}
                trend={-0.5}
                trendValue="Monthly churn"
                color="from-red-500 to-orange-500"
                prefix=""
              />
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
                <h3 className="text-xl font-semibold text-white mb-4">Revenue Growth</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={revenueData}>
                    <defs>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="month" stroke="rgba(255,255,255,0.5)" />
                    <YAxis stroke="rgba(255,255,255,0.5)" />
                    <Tooltip contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: 'none' }} />
                    <Legend />
                    <Area type="monotone" dataKey="revenue" stroke="#8B5CF6" fillOpacity={1} fill="url(#colorRevenue)" />
                    <Line type="monotone" dataKey="target" stroke="#10B981" strokeDasharray="5 5" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
                <h3 className="text-xl font-semibold text-white mb-4">Churn Rate Trend</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={churnData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="month" stroke="rgba(255,255,255,0.5)" />
                    <YAxis stroke="rgba(255,255,255,0.5)" />
                    <Tooltip contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: 'none' }} />
                    <Line 
                      type="monotone" 
                      dataKey="rate" 
                      stroke="#EF4444" 
                      strokeWidth={3}
                      dot={{ fill: '#EF4444', r: 6 }}
                      activeDot={{ r: 8 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
              <h3 className="text-xl font-semibold text-white mb-4">Payment Statistics</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-white">{metrics.paymentSuccess}%</div>
                  <p className="text-white/60 text-sm mt-2">Payment Success Rate</p>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-white">{metrics.pendingInvoices}</div>
                  <p className="text-white/60 text-sm mt-2">Pending Invoices</p>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-white">${metrics.overdueAmount.toLocaleString()}</div>
                  <p className="text-white/60 text-sm mt-2">Overdue Amount</p>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'plans' && (
          <motion.div
            key="plans"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {plans.map((plan) => (
                <PlanCard key={plan.id} plan={plan} />
              ))}
            </div>
          </motion.div>
        )}

        {activeTab === 'transactions' && (
          <motion.div
            key="transactions"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-6"
          >
            {/* Filters */}
            <div className="flex gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-white/40" />
                <input
                  type="text"
                  placeholder="Search transactions..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-lg text-white placeholder-white/40"
                />
              </div>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-4 py-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-lg text-white"
              >
                <option value="all">All Status</option>
                <option value="success">Success</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
            </div>

            {/* Transactions Table */}
            <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-white/60 text-sm border-b border-white/10">
                      <th className="pb-3">Organization</th>
                      <th className="pb-3">Amount</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3">Type</th>
                      <th className="pb-3">Date</th>
                      <th className="pb-3">Payment Method</th>
                    </tr>
                  </thead>
                  <tbody className="text-white">
                    {transactions.map((transaction) => (
                      <motion.tr
                        key={transaction.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="border-b border-white/5 hover:bg-white/5"
                      >
                        <td className="py-3">{transaction.organizationName}</td>
                        <td className="py-3">${transaction.amount.toLocaleString()}</td>
                        <td className="py-3">
                          <span className={`px-2 py-1 rounded-full text-xs ${
                            transaction.status === 'success' ? 'bg-green-500/20 text-green-400' :
                            transaction.status === 'pending' ? 'bg-yellow-500/20 text-yellow-400' :
                            'bg-red-500/20 text-red-400'
                          }`}>
                            {transaction.status}
                          </span>
                        </td>
                        <td className="py-3">{transaction.type}</td>
                        <td className="py-3">{transaction.date}</td>
                        <td className="py-3">{transaction.paymentMethod}</td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'actions' && (
          <motion.div
            key="actions"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <BillingActionsPanel />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default BillingManagement;