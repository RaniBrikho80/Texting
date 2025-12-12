import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import axios from '../../lib/axiosConfig';
import { 
  CreditCard, Loader2, Receipt, RefreshCw, Plus, 
  CheckCircle, Calendar, ChevronDown, ChevronUp
} from 'lucide-react';

interface CardCharge {
  id: string;
  amount: number;
  amountFormatted: string;
  chargeType: string;
  description: string;
  stripePaymentIntentId: string | null;
  date: string;
  status: string;
}

interface CardChargesData {
  charges: CardCharge[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

interface CardChargeHistorySectionProps {
  organizationId: string;
}

const getChargeTypeIcon = (chargeType: string) => {
  switch (chargeType) {
    case 'Auto-Recharge':
      return <RefreshCw className="w-4 h-4" />;
    case 'Manual Top-Up':
      return <Plus className="w-4 h-4" />;
    case 'Initial Balance':
      return <CheckCircle className="w-4 h-4" />;
    default:
      return <CreditCard className="w-4 h-4" />;
  }
};

const getChargeTypeColor = (chargeType: string) => {
  switch (chargeType) {
    case 'Auto-Recharge':
      return { bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-400/30' };
    case 'Manual Top-Up':
      return { bg: 'bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-400/30' };
    case 'Initial Balance':
      return { bg: 'bg-purple-500/20', text: 'text-purple-400', border: 'border-purple-400/30' };
    case 'Promotional Credit':
      return { bg: 'bg-orange-500/20', text: 'text-orange-400', border: 'border-orange-400/30' };
    default:
      return { bg: 'bg-slate-500/20', text: 'text-slate-400', border: 'border-slate-400/30' };
  }
};

export function CardChargeHistorySection({ organizationId }: CardChargeHistorySectionProps) {
  const [data, setData] = useState<CardChargesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const fetchCardCharges = async () => {
      if (!organizationId) return;
      
      try {
        setLoading(true);
        const response = await axios.get(`/api/v1/billing/organizations/${organizationId}/card-charges`, {
          params: { limit: 50 },
          headers: { 'X-Organization-ID': organizationId }
        });
        
        if (response.data.success) {
          setData(response.data.data);
        } else {
          setError('Failed to load charge history');
        }
      } catch (err: any) {
        console.error('Error fetching card charges:', err);
        setError(err.message || 'Failed to load charge history');
      } finally {
        setLoading(false);
      }
    };

    fetchCardCharges();
  }, [organizationId]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="admin-card dark:backdrop-blur-xl border admin-border rounded-2xl p-8 shadow-sm dark:shadow-2xl"
      >
        <div className="flex items-center gap-4 mb-6">
          <div className="w-14 h-14 bg-gradient-to-br from-teal-500 to-cyan-600 
                        rounded-xl flex items-center justify-center shadow-lg">
            <Receipt className="w-7 h-7 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Card Charge History</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">Your payment history and top-ups</p>
          </div>
        </div>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-teal-400 animate-spin" />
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
          <CreditCard className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <p className="text-slate-400">{error}</p>
        </div>
      </motion.div>
    );
  }

  const hasCharges = data && data.charges.length > 0;
  const displayedCharges = expanded ? data?.charges : data?.charges.slice(0, 5);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="admin-card dark:backdrop-blur-xl border admin-border rounded-2xl p-8 shadow-sm dark:shadow-2xl"
    >
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-gradient-to-br from-teal-500 to-cyan-600 
                        rounded-xl flex items-center justify-center shadow-lg">
            <Receipt className="w-7 h-7 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Card Charge History</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {data?.pagination.total || 0} total transactions
            </p>
          </div>
        </div>
      </div>

      {!hasCharges ? (
        <div className="text-center py-12">
          <Receipt className="w-16 h-16 text-slate-500 mx-auto mb-4 opacity-50" />
          <p className="text-slate-400">No charge history yet</p>
          <p className="text-sm text-slate-500 mt-2">Top-ups and auto-recharges will appear here</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {displayedCharges?.map((charge, index) => {
              const colors = getChargeTypeColor(charge.chargeType);
              
              return (
                <motion.div
                  key={charge.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className="flex items-center justify-between p-4 rounded-xl bg-slate-100/50 dark:bg-slate-800/50 
                           border border-slate-200 dark:border-slate-700/50 hover:bg-slate-100 dark:hover:bg-slate-800/80 
                           transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className={`w-10 h-10 rounded-lg ${colors.bg} border ${colors.border} 
                                  flex items-center justify-center ${colors.text}`}>
                      {getChargeTypeIcon(charge.chargeType)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-slate-900 dark:text-white">{charge.chargeType}</p>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${colors.bg} ${colors.text}`}>
                          Completed
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <p className="text-sm text-slate-500 dark:text-slate-400">{formatDate(charge.date)}</p>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-emerald-500">+{charge.amountFormatted}</p>
                    {charge.description && charge.description !== charge.chargeType && (
                      <p className="text-xs text-slate-500 truncate max-w-[150px]" title={charge.description}>
                        {charge.description}
                      </p>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {data && data.charges.length > 5 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="w-full mt-4 py-3 flex items-center justify-center gap-2 
                       text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white 
                       bg-slate-100 dark:bg-slate-800/50 rounded-xl border border-slate-200 
                       dark:border-slate-700/50 hover:bg-slate-200 dark:hover:bg-slate-700/50 transition-colors"
            >
              {expanded ? (
                <>
                  <ChevronUp className="w-4 h-4" />
                  Show Less
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" />
                  Show All ({data.charges.length} transactions)
                </>
              )}
            </button>
          )}
        </>
      )}
    </motion.div>
  );
}

export default CardChargeHistorySection;
