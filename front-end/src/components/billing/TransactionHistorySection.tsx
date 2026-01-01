import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import axios from '../../lib/axiosConfig';
import { 
  ArrowUpRight, ArrowDownLeft, Loader2, ChevronLeft, ChevronRight,
  Download, CreditCard, Phone, Bot, RefreshCw
} from 'lucide-react';
import { useOrganization } from '../../lib/context';
import { format } from 'date-fns';

interface Transaction {
  id: string;
  amount: number;
  transaction_type: 'credit' | 'debit';
  reference_type: string;
  description: string;
  created_at: string;
  balance_after?: number;
  metadata?: any;
}

interface TransactionHistorySectionProps {
  organizationId?: string;
}

const TransactionHistorySection: React.FC<TransactionHistorySectionProps> = ({ organizationId }) => {
  const { organization } = useOrganization();
  const orgId = organizationId || organization?.id;
  
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [filter, setFilter] = useState<'all' | 'credit' | 'debit'>('all');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  
  const pageSize = 20;

  const fetchTransactions = async (page: number = 0, append: boolean = false) => {
    if (!orgId) return;
    
    try {
      setLoading(true);
      setError(null);
      
      const params: any = {
        limit: pageSize,
        offset: page * pageSize
      };
      
      if (filter !== 'all') {
        params.transaction_type = filter;
      }
      
      if (dateRange !== 'all') {
        const now = new Date();
        const days = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
        const startDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
        params.start_date = startDate.toISOString();
        params.end_date = now.toISOString();
      }
      
      const response = await axios.get(`/api/v1/billing/organizations/${orgId}/transactions`, {
        params,
        headers: { 'X-Organization-ID': orgId }
      });
      
      if (response.data.success) {
        const newTransactions = response.data.transactions || [];
        setTransactions(append ? [...transactions, ...newTransactions] : newTransactions);
        setHasMore(newTransactions.length === pageSize);
        setCurrentPage(page);
      }
    } catch (err: any) {
      console.error('[TransactionHistory] Error fetching transactions:', err);
      setError(err.message || 'Failed to load transaction history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions(0, false);
  }, [orgId, filter, dateRange]);

  const getTransactionIcon = (type: string, refType: string) => {
    if (type === 'credit') {
      return <ArrowDownLeft className="w-4 h-4 text-green-500" />;
    }
    
    if (refType?.includes('did') || refType?.includes('phone')) {
      return <Phone className="w-4 h-4 text-orange-500" />;
    }
    if (refType?.includes('call') || refType?.includes('ai')) {
      return <Bot className="w-4 h-4 text-purple-500" />;
    }
    return <ArrowUpRight className="w-4 h-4 text-red-500" />;
  };

  const getTransactionLabel = (refType: string) => {
    const labels: Record<string, string> = {
      'did_purchase': 'Phone Number Purchase',
      'did_renewal': 'Phone Number Renewal',
      'phone_number_billing': 'Phone Number Fee',
      'ai_call_usage': 'AI Call Usage',
      'call_usage': 'Call Usage',
      'fee': 'Service Fee',
      'top_up': 'Account Top-up',
      'stripe_payment': 'Card Payment',
      'auto_recharge': 'Auto-Recharge',
      'manual_credit': 'Manual Credit',
      'refund': 'Refund'
    };
    return labels[refType] || refType?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Transaction';
  };

  const formatAmount = (amount: number, type: string) => {
    const absAmount = Math.abs(amount);
    const prefix = type === 'credit' ? '+' : '-';
    const color = type === 'credit' ? 'text-green-500' : 'text-red-500';
    return <span className={`font-semibold ${color}`}>{prefix}${absAmount.toFixed(2)}</span>;
  };

  const handleExport = () => {
    const csvContent = [
      ['Date', 'Type', 'Description', 'Amount', 'Balance After'].join(','),
      ...transactions.map(t => [
        format(new Date(t.created_at), 'yyyy-MM-dd HH:mm'),
        t.transaction_type,
        `"${t.description || getTransactionLabel(t.reference_type)}"`,
        t.amount.toFixed(2),
        t.balance_after?.toFixed(2) || ''
      ].join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transaction-history-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="billing-card border admin-border backdrop-blur-xl rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white">Transaction History</h3>
          <p className="text-sm text-slate-500 mt-1">Complete ledger of all account credits and debits</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as any)}
            className="px-3 py-2 text-sm rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All time</option>
          </select>
          
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as any)}
            className="px-3 py-2 text-sm rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
          >
            <option value="all">All transactions</option>
            <option value="credit">Credits only</option>
            <option value="debit">Debits only</option>
          </select>
          
          <button
            onClick={() => fetchTransactions(0, false)}
            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 text-slate-600 dark:text-slate-400 ${loading ? 'animate-spin' : ''}`} />
          </button>
          
          <button
            onClick={handleExport}
            disabled={transactions.length === 0}
            className="flex items-center gap-2 px-3 py-2 text-sm rounded-lg bg-blue-500 hover:bg-blue-600 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {loading && transactions.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        </div>
      ) : error ? (
        <div className="text-center py-12">
          <p className="text-red-500">{error}</p>
          <button 
            onClick={() => fetchTransactions(0, false)}
            className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
          >
            Try Again
          </button>
        </div>
      ) : transactions.length === 0 ? (
        <div className="text-center py-12">
          <CreditCard className="w-12 h-12 text-slate-400 mx-auto mb-4" />
          <p className="text-slate-500">No transactions found for the selected period</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  <th className="text-left py-3 px-4 text-sm font-medium text-slate-500">Date</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-slate-500">Type</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-slate-500">Description</th>
                  <th className="text-right py-3 px-4 text-sm font-medium text-slate-500">Amount</th>
                  <th className="text-right py-3 px-4 text-sm font-medium text-slate-500">Balance</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((transaction, index) => (
                  <motion.tr
                    key={transaction.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.02 }}
                    className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="text-sm text-slate-900 dark:text-white">
                        {format(new Date(transaction.created_at), 'MMM d, yyyy')}
                      </div>
                      <div className="text-xs text-slate-500">
                        {format(new Date(transaction.created_at), 'h:mm a')}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        {getTransactionIcon(transaction.transaction_type, transaction.reference_type)}
                        <span className="text-sm text-slate-700 dark:text-slate-300">
                          {getTransactionLabel(transaction.reference_type)}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-sm text-slate-600 dark:text-slate-400">
                        {transaction.description || '-'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {formatAmount(transaction.amount, transaction.transaction_type)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="text-sm text-slate-600 dark:text-slate-400">
                        {transaction.balance_after !== undefined 
                          ? `$${transaction.balance_after.toFixed(2)}`
                          : '-'}
                      </span>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
          
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
            <button
              onClick={() => fetchTransactions(currentPage - 1, false)}
              disabled={currentPage === 0 || loading}
              className="flex items-center gap-1 px-3 py-2 text-sm rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            
            <span className="text-sm text-slate-500">
              Page {currentPage + 1}
            </span>
            
            <button
              onClick={() => fetchTransactions(currentPage + 1, false)}
              disabled={!hasMore || loading}
              className="flex items-center gap-1 px-3 py-2 text-sm rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default TransactionHistorySection;
