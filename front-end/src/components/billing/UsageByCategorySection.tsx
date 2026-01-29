import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Phone, PhoneOutgoing, PhoneIncoming, MessageSquare, Zap, Loader2, 
  PieChart, TrendingDown, DollarSign, Calendar, RefreshCw, ChevronDown, Check
} from 'lucide-react';
import { fetchCategoryBreakdown, CategoryBreakdownResponse } from '../../services/billingApi';

interface UsageByCategorySectionProps {
  organizationId: string;
}

type DatePreset = 'last7days' | 'last30days' | 'thisMonth' | 'lastMonth' | 'last90days' | 'custom';

interface DateRange {
  startDate: string;
  endDate: string;
  preset: DatePreset;
  label: string;
}

const getDatePresets = (): Record<DatePreset, DateRange> => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  
  const last7Days = new Date(today);
  last7Days.setDate(last7Days.getDate() - 7);
  
  const last30Days = new Date(today);
  last30Days.setDate(last30Days.getDate() - 30);
  
  const last90Days = new Date(today);
  last90Days.setDate(last90Days.getDate() - 90);
  
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

  return {
    last7days: {
      startDate: last7Days.toISOString(),
      endDate: today.toISOString(),
      preset: 'last7days',
      label: 'Last 7 Days'
    },
    last30days: {
      startDate: last30Days.toISOString(),
      endDate: today.toISOString(),
      preset: 'last30days',
      label: 'Last 30 Days'
    },
    thisMonth: {
      startDate: thisMonthStart.toISOString(),
      endDate: today.toISOString(),
      preset: 'thisMonth',
      label: 'This Month'
    },
    lastMonth: {
      startDate: lastMonthStart.toISOString(),
      endDate: lastMonthEnd.toISOString(),
      preset: 'lastMonth',
      label: 'Last Month'
    },
    last90days: {
      startDate: last90Days.toISOString(),
      endDate: today.toISOString(),
      preset: 'last90days',
      label: 'Last 90 Days'
    },
    custom: {
      startDate: last30Days.toISOString(),
      endDate: today.toISOString(),
      preset: 'custom',
      label: 'Custom Range'
    }
  };
};

const getCategoryIcon = (categoryKey: string) => {
  switch (categoryKey) {
    case 'outbound_calling':
      return <PhoneOutgoing className="w-5 h-5" />;
    case 'inbound_calling':
      return <PhoneIncoming className="w-5 h-5" />;
    case 'cps_capacity':
      return <Zap className="w-5 h-5" />;
    case 'sms':
      return <MessageSquare className="w-5 h-5" />;
    case 'did_rental':
      return <Phone className="w-5 h-5" />;
    default:
      return <DollarSign className="w-5 h-5" />;
  }
};

const getCategoryColor = (categoryKey: string) => {
  switch (categoryKey) {
    case 'outbound_calling':
      return { bg: 'from-blue-500/20 to-cyan-500/20', border: 'border-blue-400/30', text: 'text-blue-400', barBg: 'from-blue-500 to-cyan-500' };
    case 'inbound_calling':
      return { bg: 'from-purple-500/20 to-pink-500/20', border: 'border-purple-400/30', text: 'text-purple-400', barBg: 'from-purple-500 to-pink-500' };
    case 'cps_capacity':
      return { bg: 'from-amber-500/20 to-orange-500/20', border: 'border-amber-400/30', text: 'text-amber-400', barBg: 'from-amber-500 to-orange-500' };
    case 'sms':
      return { bg: 'from-emerald-500/20 to-teal-500/20', border: 'border-emerald-400/30', text: 'text-emerald-400', barBg: 'from-emerald-500 to-teal-500' };
    case 'did_rental':
      return { bg: 'from-rose-500/20 to-red-500/20', border: 'border-rose-400/30', text: 'text-rose-400', barBg: 'from-rose-500 to-red-500' };
    default:
      return { bg: 'from-slate-500/20 to-gray-500/20', border: 'border-slate-400/30', text: 'text-slate-400', barBg: 'from-slate-500 to-gray-500' };
  }
};

const getCategoryDetails = (categoryKey: string, category: any) => {
  switch (categoryKey) {
    case 'outbound_calling':
    case 'inbound_calling':
      return `${category.call_count || 0} calls • ${category.total_minutes || 0} min`;
    case 'cps_capacity':
      return `${category.cps_limit || 1} CPS • ${category.estimated_monthly_rate_display || '$0.00/mo'}`;
    case 'sms':
      return `${category.message_count || 0} messages`;
    case 'did_rental':
      return `${category.phone_count || 0} phone numbers`;
    default:
      return '';
  }
};

const formatDateForDisplay = (isoString: string) => {
  return new Date(isoString).toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric', 
    year: 'numeric' 
  });
};

const formatDateForInput = (isoString: string) => {
  return isoString.split('T')[0];
};

export function UsageByCategorySection({ organizationId }: UsageByCategorySectionProps) {
  const presets = getDatePresets();
  const [data, setData] = useState<CategoryBreakdownResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>(presets.last30days);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showCustomInputs, setShowCustomInputs] = useState(false);
  const [customStartDate, setCustomStartDate] = useState(formatDateForInput(presets.last30days.startDate));
  const [customEndDate, setCustomEndDate] = useState(formatDateForInput(presets.last30days.endDate));

  const fetchData = useCallback(async (range: DateRange) => {
    if (!organizationId) return;
    
    try {
      setLoading(true);
      setError(null);
      const response = await fetchCategoryBreakdown(range.startDate, range.endDate);
      setData(response);
    } catch (err: any) {
      console.error('Error fetching category breakdown:', err);
      setError(err.message || 'Failed to load usage data');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    fetchData(dateRange);
  }, [organizationId]);

  const handlePresetChange = (preset: DatePreset) => {
    if (preset === 'custom') {
      setShowCustomInputs(true);
      return;
    }
    
    const newRange = presets[preset];
    setDateRange(newRange);
    setShowDatePicker(false);
    setShowCustomInputs(false);
    fetchData(newRange);
  };

  const handleCustomDateApply = () => {
    const startDate = new Date(customStartDate);
    startDate.setHours(0, 0, 0, 0);
    
    const endDate = new Date(customEndDate);
    endDate.setHours(23, 59, 59, 999);
    
    const customRange: DateRange = {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      preset: 'custom',
      label: `${formatDateForDisplay(startDate.toISOString())} - ${formatDateForDisplay(endDate.toISOString())}`
    };
    
    setDateRange(customRange);
    setShowDatePicker(false);
    setShowCustomInputs(false);
    fetchData(customRange);
  };

  const handleRefresh = () => {
    fetchData(dateRange);
  };

  const categoryOrder = ['outbound_calling', 'inbound_calling', 'cps_capacity', 'sms', 'did_rental'] as const;
  const categories = data?.categories;
  const totalCents = data?.totals?.total_cents || 0;
  const hasData = categories && totalCents > 0;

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
            <div className="flex items-center gap-2 mt-1 relative">
              <button 
                onClick={() => setShowDatePicker(!showDatePicker)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700/50 
                         hover:bg-slate-200 dark:hover:bg-slate-600/50 transition-colors text-sm"
              >
                <Calendar className="w-4 h-4 text-slate-500" />
                <span className="text-slate-700 dark:text-slate-300">
                  {dateRange.preset === 'custom' 
                    ? dateRange.label 
                    : `${formatDateForDisplay(dateRange.startDate)} - ${formatDateForDisplay(dateRange.endDate)}`
                  }
                </span>
                <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${showDatePicker ? 'rotate-180' : ''}`} />
              </button>
              
              <AnimatePresence>
                {showDatePicker && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="absolute top-full left-0 mt-2 z-50 bg-white dark:bg-slate-800 
                             rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 
                             p-3 min-w-[280px]"
                  >
                    <div className="space-y-1">
                      {(['last7days', 'last30days', 'thisMonth', 'lastMonth', 'last90days'] as DatePreset[]).map((preset) => (
                        <button
                          key={preset}
                          onClick={() => handlePresetChange(preset)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg 
                                    hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors text-left
                                    ${dateRange.preset === preset ? 'bg-indigo-50 dark:bg-indigo-900/30' : ''}`}
                        >
                          <span className={`text-sm ${dateRange.preset === preset ? 'text-indigo-600 dark:text-indigo-400 font-medium' : 'text-slate-700 dark:text-slate-300'}`}>
                            {presets[preset].label}
                          </span>
                          {dateRange.preset === preset && (
                            <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          )}
                        </button>
                      ))}
                      
                      <div className="border-t border-slate-200 dark:border-slate-700 my-2" />
                      
                      <button
                        onClick={() => setShowCustomInputs(!showCustomInputs)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg 
                                  hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors text-left
                                  ${dateRange.preset === 'custom' ? 'bg-indigo-50 dark:bg-indigo-900/30' : ''}`}
                      >
                        <span className={`text-sm ${dateRange.preset === 'custom' ? 'text-indigo-600 dark:text-indigo-400 font-medium' : 'text-slate-700 dark:text-slate-300'}`}>
                          Custom Range
                        </span>
                        <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${showCustomInputs ? 'rotate-180' : ''}`} />
                      </button>
                      
                      <AnimatePresence>
                        {showCustomInputs && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="p-3 space-y-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg mt-2">
                              <div>
                                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Start Date</label>
                                <input
                                  type="date"
                                  value={customStartDate}
                                  onChange={(e) => setCustomStartDate(e.target.value)}
                                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 
                                           bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm
                                           focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">End Date</label>
                                <input
                                  type="date"
                                  value={customEndDate}
                                  onChange={(e) => setCustomEndDate(e.target.value)}
                                  max={formatDateForInput(new Date().toISOString())}
                                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 
                                           bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm
                                           focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                              </div>
                              <button
                                onClick={handleCustomDateApply}
                                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white 
                                         rounded-lg text-sm font-medium transition-colors"
                              >
                                Apply Date Range
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-700/50 hover:bg-slate-200 
                     dark:hover:bg-slate-600/50 transition-colors disabled:opacity-50"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {!loading && hasData && (
            <div className="text-right">
              <p className="text-sm text-slate-600 dark:text-slate-400">Total Charges</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{data?.totals?.total_display}</p>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
            <p className="text-sm text-slate-500">Loading usage data...</p>
          </div>
        </div>
      ) : error ? (
        <div className="text-center py-8">
          <TrendingDown className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <p className="text-slate-400 mb-4">{error}</p>
          <button
            onClick={handleRefresh}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg flex items-center gap-2 mx-auto transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
        </div>
      ) : !categories ? (
        <div className="text-center py-12">
          <PieChart className="w-16 h-16 text-slate-500 mx-auto mb-4 opacity-50" />
          <p className="text-slate-400">No usage data for this period</p>
        </div>
      ) : (
        <div className="space-y-4">
          {categoryOrder.map((categoryKey, index) => {
            const category = categories[categoryKey];
            if (!category) return null;
            
            const colors = getCategoryColor(categoryKey);
            const costCents = Math.round(category.total_dollars * 100);
            const percentage = totalCents > 0 
              ? Math.round((costCents / totalCents) * 100) 
              : 0;
            
            return (
              <motion.div
                key={categoryKey}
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
                        {getCategoryIcon(categoryKey)}
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-white">{category.label}</h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          {getCategoryDetails(categoryKey, category)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-slate-900 dark:text-white">{category.total_display}</p>
                      <p className={`text-sm font-medium ${colors.text}`}>{percentage}%</p>
                    </div>
                  </div>
                  
                  <div className="w-full h-2 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(percentage, 2)}%` }}
                      transition={{ delay: 0.3 + index * 0.1, duration: 0.5 }}
                      className={`h-full rounded-full bg-gradient-to-r ${colors.barBg}`}
                    />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {!loading && categories && (
        <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700/30">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <p className="mb-2">Category Descriptions:</p>
            <ul className="space-y-1 list-disc list-inside">
              <li><span className="text-blue-400">Outbound Calling</span>: AI-powered campaign calls</li>
              <li><span className="text-purple-400">Inbound Calling</span>: AI Receptionist and Custom Agent calls</li>
              <li><span className="text-amber-400">CPS Capacity</span>: Calls-per-second capacity fee</li>
              <li><span className="text-emerald-400">SMS</span>: Text messaging campaigns</li>
              <li><span className="text-rose-400">Phone Numbers</span>: Monthly DID rental fees</li>
            </ul>
          </div>
        </div>
      )}

      {showDatePicker && (
        <div 
          className="fixed inset-0 z-40" 
          onClick={() => {
            setShowDatePicker(false);
            setShowCustomInputs(false);
          }}
        />
      )}
    </motion.div>
  );
}

export default UsageByCategorySection;
