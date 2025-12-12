import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import axios from '../../lib/axiosConfig';
import { 
  Phone, PhoneOutgoing, MessageSquare, Bot, Loader2, 
  PieChart, TrendingDown, DollarSign, Calendar
} from 'lucide-react';

interface CategoryData {
  category: string;
  totalCostCents: number;
  totalCostDollars: number;
  count: number;
  totalDurationSeconds: number;
  billableDurationSeconds: number;
}

interface UsageByCategoryData {
  categories: CategoryData[];
  grandTotalCents: number;
  grandTotalDollars: number;
  period: {
    startDate: string;
    endDate: string;
  };
}

interface UsageByCategorySectionProps {
  organizationId: string;
}

const getCategoryIcon = (category: string) => {
  switch (category) {
    case 'Outbound Calling':
      return <PhoneOutgoing className="w-5 h-5" />;
    case 'Phone Numbers (DIDs)':
      return <Phone className="w-5 h-5" />;
    case 'Receptionist':
      return <Bot className="w-5 h-5" />;
    case 'SMS':
      return <MessageSquare className="w-5 h-5" />;
    default:
      return <DollarSign className="w-5 h-5" />;
  }
};

const getCategoryColor = (category: string) => {
  switch (category) {
    case 'Outbound Calling':
      return { bg: 'from-blue-500/20 to-cyan-500/20', border: 'border-blue-400/30', text: 'text-blue-400' };
    case 'Phone Numbers (DIDs)':
      return { bg: 'from-emerald-500/20 to-teal-500/20', border: 'border-emerald-400/30', text: 'text-emerald-400' };
    case 'Receptionist':
      return { bg: 'from-purple-500/20 to-pink-500/20', border: 'border-purple-400/30', text: 'text-purple-400' };
    case 'SMS':
      return { bg: 'from-orange-500/20 to-yellow-500/20', border: 'border-orange-400/30', text: 'text-orange-400' };
    default:
      return { bg: 'from-slate-500/20 to-gray-500/20', border: 'border-slate-400/30', text: 'text-slate-400' };
  }
};

const formatDuration = (seconds: number) => {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${hours}h ${remainingMinutes}m`;
};

export function UsageByCategorySection({ organizationId }: UsageByCategorySectionProps) {
  const [data, setData] = useState<UsageByCategoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchUsageByCategory = async () => {
      if (!organizationId) return;
      
      try {
        setLoading(true);
        const response = await axios.get(`/api/v1/billing/organizations/${organizationId}/usage-by-category`, {
          headers: { 'X-Organization-ID': organizationId }
        });
        
        if (response.data.success) {
          setData(response.data.data);
        } else {
          setError('Failed to load usage data');
        }
      } catch (err: any) {
        console.error('Error fetching usage by category:', err);
        setError(err.message || 'Failed to load usage data');
      } finally {
        setLoading(false);
      }
    };

    fetchUsageByCategory();
  }, [organizationId]);

  if (loading) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="admin-card dark:backdrop-blur-xl border admin-border rounded-2xl p-8 shadow-sm dark:shadow-2xl"
      >
        <div className="flex items-center gap-4 mb-6">
          <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-purple-600 
                        rounded-xl flex items-center justify-center shadow-lg">
            <PieChart className="w-7 h-7 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Usage by Category</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">This month's charges breakdown</p>
          </div>
        </div>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
        </div>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="admin-card dark:backdrop-blur-xl border admin-border rounded-2xl p-8 shadow-sm dark:shadow-2xl"
      >
        <div className="text-center py-8">
          <TrendingDown className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <p className="text-slate-400">{error}</p>
        </div>
      </motion.div>
    );
  }

  const hasData = data && data.categories.length > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="admin-card dark:backdrop-blur-xl border admin-border rounded-2xl p-8 shadow-sm dark:shadow-2xl"
    >
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-purple-600 
                        rounded-xl flex items-center justify-center shadow-lg">
            <PieChart className="w-7 h-7 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Usage by Category</h2>
            <div className="flex items-center gap-2 mt-1">
              <Calendar className="w-4 h-4 text-slate-500" />
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {data?.period.startDate ? new Date(data.period.startDate).toLocaleDateString() : ''} - {data?.period.endDate ? new Date(data.period.endDate).toLocaleDateString() : ''}
              </p>
            </div>
          </div>
        </div>
        {hasData && (
          <div className="text-right">
            <p className="text-sm text-slate-600 dark:text-slate-400">Total Charges</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">${data.grandTotalDollars.toFixed(2)}</p>
          </div>
        )}
      </div>

      {!hasData ? (
        <div className="text-center py-12">
          <PieChart className="w-16 h-16 text-slate-500 mx-auto mb-4 opacity-50" />
          <p className="text-slate-400">No usage data for this period</p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.categories.map((category, index) => {
            const colors = getCategoryColor(category.category);
            const percentage = data.grandTotalCents > 0 
              ? Math.round((category.totalCostCents / data.grandTotalCents) * 100) 
              : 0;
            
            return (
              <motion.div
                key={category.category}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1 }}
                className={`relative p-5 rounded-xl bg-gradient-to-r ${colors.bg} border ${colors.border} 
                          overflow-hidden hover:scale-[1.01] transition-transform`}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent to-white/5 dark:to-black/10" />
                
                <div className="relative z-10">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg bg-black/10 dark:bg-white/10 flex items-center justify-center ${colors.text}`}>
                        {getCategoryIcon(category.category)}
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-white">{category.category}</h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          {category.count} {category.count === 1 ? 'transaction' : 'transactions'}
                          {category.billableDurationSeconds > 0 && (
                            <span className="ml-2">• {formatDuration(category.billableDurationSeconds)}</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-slate-900 dark:text-white">${category.totalCostDollars.toFixed(2)}</p>
                      <p className={`text-sm font-medium ${colors.text}`}>{percentage}%</p>
                    </div>
                  </div>
                  
                  <div className="w-full h-2 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${percentage}%` }}
                      transition={{ delay: 0.3 + index * 0.1, duration: 0.5 }}
                      className={`h-full rounded-full bg-gradient-to-r ${colors.bg.replace('/20', '')}`}
                    />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

export default UsageByCategorySection;
