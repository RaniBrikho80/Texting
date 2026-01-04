import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CreditCard,
  DollarSign,
  Plus,
  Minus,
  FileText,
  Building2,
  Search,
  RefreshCw,
  CheckCircle,
  XCircle,
  AlertCircle,
  History
} from 'lucide-react';

const getAuthToken = () => localStorage.getItem('jwt_token');

interface Organization {
  id: string;
  name: string;
  balance: number;
}

interface BillingAction {
  id: string;
  organizationId: string;
  organizationName: string;
  type: string;
  amount: number;
  description: string;
  referenceType: string;
  processedBy: string | null;
  feeType: string | null;
  actionType: string;
  appliedAt: string;
  metadata: Record<string, any>;
}

type ActionType = 'credit' | 'charge' | 'fee';
type FeeType = 'setup' | 'service' | 'penalty' | 'compliance' | 'other';

const BillingActionsPanel: React.FC = () => {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [actionHistory, setActionHistory] = useState<BillingAction[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<string>('');
  const [selectedOrgBalance, setSelectedOrgBalance] = useState<number | null>(null);
  const [actionType, setActionType] = useState<ActionType>('credit');
  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [feeType, setFeeType] = useState<FeeType>('other');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState<string>('all');
  const [historyPage, setHistoryPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const API_BASE = import.meta.env.VITE_API_URL || '';

  useEffect(() => {
    fetchOrganizations();
    fetchActionHistory();
  }, []);

  useEffect(() => {
    if (selectedOrg) {
      fetchOrgBalance(selectedOrg);
    }
  }, [selectedOrg]);

  useEffect(() => {
    fetchActionHistory();
  }, [historyFilter, historyPage]);

  const fetchOrganizations = async () => {
    try {
      const token = getAuthToken();
      const response = await fetch(`${API_BASE}/api/v1/admin/billing/actions/organizations`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await response.json();
      if (data.success) {
        setOrganizations(data.organizations);
      }
    } catch (error) {
      console.error('Error fetching organizations:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchOrgBalance = async (orgId: string) => {
    try {
      const token = getAuthToken();
      const response = await fetch(`${API_BASE}/api/v1/admin/billing/actions/organizations/${orgId}/balance`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await response.json();
      if (data.success) {
        setSelectedOrgBalance(data.balance);
      }
    } catch (error) {
      console.error('Error fetching org balance:', error);
    }
  };

  const fetchActionHistory = async () => {
    try {
      const token = getAuthToken();
      const params = new URLSearchParams({
        page: historyPage.toString(),
        limit: '20'
      });
      if (historyFilter !== 'all') {
        params.append('actionType', historyFilter);
      }
      
      const response = await fetch(`${API_BASE}/api/v1/admin/billing/actions/history?${params}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await response.json();
      if (data.success) {
        setActionHistory(data.actions);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Error fetching action history:', error);
    }
  };

  const handleSubmit = async () => {
    if (!selectedOrg || !amount || parseFloat(amount) <= 0) {
      setMessage({ type: 'error', text: 'Please select an organization and enter a valid amount' });
      return;
    }

    setSubmitting(true);
    setMessage(null);

    try {
      const token = getAuthToken();
      const endpoint = actionType === 'credit' 
        ? '/api/v1/admin/billing/actions/credit'
        : actionType === 'charge'
        ? '/api/v1/admin/billing/actions/charge'
        : '/api/v1/admin/billing/actions/fee';

      const body: Record<string, any> = {
        organizationId: selectedOrg,
        amount: parseFloat(amount),
        description
      };

      if (actionType === 'fee') {
        body.feeType = feeType;
      }

      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (data.success) {
        setMessage({ 
          type: 'success', 
          text: `Successfully applied $${parseFloat(amount).toFixed(2)} ${actionType} to organization` 
        });
        setAmount('');
        setDescription('');
        setShowConfirmModal(false);
        fetchOrgBalance(selectedOrg);
        fetchActionHistory();
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to apply billing action' });
      }
    } catch (error) {
      console.error('Error applying billing action:', error);
      setMessage({ type: 'error', text: 'Failed to apply billing action' });
    } finally {
      setSubmitting(false);
    }
  };

  const getActionIcon = (type: string) => {
    switch (type) {
      case 'credit': return <Plus className="w-4 h-4 text-green-400" />;
      case 'debit': return <Minus className="w-4 h-4 text-red-400" />;
      default: return <FileText className="w-4 h-4 text-blue-400" />;
    }
  };

  const getActionColor = (referenceType: string) => {
    switch (referenceType) {
      case 'admin_credit': return 'text-green-400';
      case 'admin_charge': return 'text-red-400';
      case 'fee': return 'text-orange-400';
      default: return 'text-slate-400';
    }
  };

  const filteredOrgs = organizations.filter(org => 
    org.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedOrgName = organizations.find(o => o.id === selectedOrg)?.name || '';

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 text-purple-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50"
        >
          <h3 className="text-xl font-semibold text-white mb-6 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-purple-400" />
            Apply Billing Action
          </h3>

          {message && (
            <div className={`mb-4 p-3 rounded-lg flex items-center gap-2 ${
              message.type === 'success' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
            }`}>
              {message.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
              {message.text}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Organization</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search organizations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500 mb-2"
                />
              </div>
              <select
                value={selectedOrg}
                onChange={(e) => setSelectedOrg(e.target.value)}
                className="w-full p-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="">Select an organization...</option>
                {filteredOrgs.map(org => (
                  <option key={org.id} value={org.id}>
                    {org.name} (${org.balance?.toFixed(2) || '0.00'})
                  </option>
                ))}
              </select>
              {selectedOrgBalance !== null && (
                <p className="mt-2 text-sm text-slate-400">
                  Current Balance: <span className={`font-medium ${selectedOrgBalance >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    ${selectedOrgBalance.toFixed(2)}
                  </span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Action Type</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: 'credit', label: 'Credit', icon: Plus, color: 'green' },
                  { value: 'charge', label: 'Charge', icon: Minus, color: 'red' },
                  { value: 'fee', label: 'Misc Fee', icon: FileText, color: 'orange' }
                ].map(action => (
                  <button
                    key={action.value}
                    onClick={() => setActionType(action.value as ActionType)}
                    className={`p-3 rounded-lg border transition-all flex items-center justify-center gap-2 ${
                      actionType === action.value
                        ? `bg-${action.color}-500/20 border-${action.color}-500 text-${action.color}-400`
                        : 'bg-slate-700/30 border-slate-600 text-slate-400 hover:border-slate-500'
                    }`}
                  >
                    <action.icon className="w-4 h-4" />
                    {action.label}
                  </button>
                ))}
              </div>
            </div>

            {actionType === 'fee' && (
              <div>
                <label className="block text-sm font-medium text-slate-400 mb-2">Fee Type</label>
                <select
                  value={feeType}
                  onChange={(e) => setFeeType(e.target.value as FeeType)}
                  className="w-full p-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="setup">Setup Fee</option>
                  <option value="service">Service Fee</option>
                  <option value="penalty">Penalty</option>
                  <option value="compliance">Compliance Fee</option>
                  <option value="other">Other</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Amount ($)</label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-10 pr-4 py-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">Description / Reason</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  actionType === 'credit' 
                    ? 'e.g., Promotional credit, Service compensation...'
                    : actionType === 'charge'
                    ? 'e.g., Missed billing for Dec 2025, Account correction...'
                    : 'e.g., A2P registration fee, Compliance audit fee...'
                }
                rows={3}
                className="w-full p-3 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
              />
            </div>

            <button
              onClick={() => setShowConfirmModal(true)}
              disabled={!selectedOrg || !amount || parseFloat(amount) <= 0 || !description}
              className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-medium rounded-lg hover:from-purple-500 hover:to-pink-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {actionType === 'credit' ? <Plus className="w-5 h-5" /> : <Minus className="w-5 h-5" />}
              Apply {actionType === 'credit' ? 'Credit' : actionType === 'charge' ? 'Charge' : 'Fee'}
            </button>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50"
        >
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-semibold text-white flex items-center gap-2">
              <History className="w-5 h-5 text-purple-400" />
              Action History
            </h3>
            <div className="flex items-center gap-2">
              <select
                value={historyFilter}
                onChange={(e) => { setHistoryFilter(e.target.value); setHistoryPage(1); }}
                className="px-3 py-2 bg-slate-700/50 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="all">All Actions</option>
                <option value="credit">Credits</option>
                <option value="charge">Charges</option>
                <option value="fee">Fees</option>
              </select>
              <button 
                onClick={() => fetchActionHistory()}
                className="p-2 bg-slate-700/50 border border-slate-600 rounded-lg text-slate-400 hover:text-white transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-3 max-h-[500px] overflow-y-auto">
            {actionHistory.length === 0 ? (
              <div className="text-center py-8 text-slate-500">
                <History className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>No billing actions recorded yet</p>
              </div>
            ) : (
              actionHistory.map((action) => (
                <div 
                  key={action.id}
                  className="p-4 bg-slate-700/30 rounded-lg border border-slate-600/50 hover:border-slate-500/50 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-slate-600/50 rounded-lg">
                        {getActionIcon(action.type)}
                      </div>
                      <div>
                        <p className={`font-medium ${getActionColor(action.referenceType)}`}>
                          {action.type === 'credit' ? '+' : '-'}${action.amount.toFixed(2)}
                        </p>
                        <p className="text-sm text-slate-400">{action.description}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <Building2 className="w-3 h-3 text-slate-500" />
                          <span className="text-xs text-slate-500">{action.organizationName}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">
                        {new Date(action.appliedAt).toLocaleDateString()}
                      </p>
                      <p className="text-xs text-slate-600">
                        {new Date(action.appliedAt).toLocaleTimeString()}
                      </p>
                      {action.feeType && (
                        <span className="inline-block mt-1 px-2 py-0.5 bg-orange-500/20 text-orange-400 text-xs rounded">
                          {action.feeType}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-700">
              <button
                onClick={() => setHistoryPage(p => Math.max(1, p - 1))}
                disabled={historyPage === 1}
                className="px-3 py-1 bg-slate-700/50 text-slate-400 rounded-lg disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-sm text-slate-400">
                Page {historyPage} of {totalPages}
              </span>
              <button
                onClick={() => setHistoryPage(p => Math.min(totalPages, p + 1))}
                disabled={historyPage === totalPages}
                className="px-3 py-1 bg-slate-700/50 text-slate-400 rounded-lg disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </motion.div>
      </div>

      <AnimatePresence>
        {showConfirmModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowConfirmModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-slate-800 rounded-2xl p-6 max-w-md w-full border border-slate-700"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className={`p-3 rounded-xl ${
                  actionType === 'credit' ? 'bg-green-500/20' : 'bg-red-500/20'
                }`}>
                  <AlertCircle className={`w-6 h-6 ${
                    actionType === 'credit' ? 'text-green-400' : 'text-red-400'
                  }`} />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-white">Confirm Billing Action</h3>
                  <p className="text-sm text-slate-400">This action will be recorded permanently</p>
                </div>
              </div>

              <div className="bg-slate-700/30 rounded-xl p-4 mb-6 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Organization:</span>
                  <span className="text-white font-medium">{selectedOrgName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Action:</span>
                  <span className={`font-medium capitalize ${
                    actionType === 'credit' ? 'text-green-400' : 'text-red-400'
                  }`}>
                    {actionType}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Amount:</span>
                  <span className={`text-xl font-bold ${
                    actionType === 'credit' ? 'text-green-400' : 'text-red-400'
                  }`}>
                    {actionType === 'credit' ? '+' : '-'}${parseFloat(amount).toFixed(2)}
                  </span>
                </div>
                {actionType === 'fee' && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Fee Type:</span>
                    <span className="text-orange-400 capitalize">{feeType}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-600">
                  <span className="text-slate-400 text-sm">Reason:</span>
                  <p className="text-white mt-1">{description}</p>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowConfirmModal(false)}
                  className="flex-1 py-3 bg-slate-700 text-slate-300 font-medium rounded-xl hover:bg-slate-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className={`flex-1 py-3 font-medium rounded-xl transition-colors flex items-center justify-center gap-2 ${
                    actionType === 'credit'
                      ? 'bg-green-600 text-white hover:bg-green-500'
                      : 'bg-red-600 text-white hover:bg-red-500'
                  } disabled:opacity-50`}
                >
                  {submitting ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <CheckCircle className="w-5 h-5" />
                      Confirm
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default BillingActionsPanel;
