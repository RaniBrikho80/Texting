import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Tag,
  Plus,
  Search,
  Trash2,
  CheckCircle,
  XCircle,
  Gift,
  Calendar,
  Users,
  Loader2,
  AlertCircle,
  X,
  Copy
} from 'lucide-react';

interface PromotionalCode {
  id: string;
  code: string;
  type: 'trial' | 'discount' | 'credits';
  trial_days: number | null;
  discount_percent: number | null;
  discount_amount: number | null;
  credits_amount: number | null;
  max_redemptions: number | null;
  times_used: number;
  expires_at: string | null;
  is_active: boolean;
  description: string | null;
  created_at: string;
  created_by: string | null;
}

interface CreatePromoCodeForm {
  code: string;
  type: 'trial' | 'discount' | 'credits';
  trial_days: number;
  discount_percent: number;
  discount_amount: number;
  credits_amount: number;
  max_redemptions: number | null;
  expires_at: string;
  description: string;
}

const PromotionalCodesManager: React.FC = () => {
  const [promoCodes, setPromoCodes] = useState<PromotionalCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [formData, setFormData] = useState<CreatePromoCodeForm>({
    code: '',
    type: 'trial',
    trial_days: 30,
    discount_percent: 10,
    discount_amount: 0,
    credits_amount: 0,
    max_redemptions: null,
    expires_at: '',
    description: ''
  });

  const fetchPromoCodes = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/promotional-codes/admin/codes?includeInactive=true`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch promotional codes');
      }

      const result = await response.json();
      if (result.success) {
        const mappedCodes = result.codes.map((code: any) => ({
          id: code.id,
          code: code.code,
          type: code.promotionType || 'trial',
          trial_days: code.trialDays,
          discount_percent: code.discountPercent,
          discount_amount: null,
          credits_amount: code.creditAmountCents,
          max_redemptions: code.maxRedemptions,
          times_used: code.timesRedeemed || 0,
          expires_at: code.expiresAt,
          is_active: code.isActive,
          description: code.description,
          created_at: code.createdAt,
          created_by: code.createdBy
        }));
        setPromoCodes(mappedCodes);
      } else {
        throw new Error(result.error || 'Failed to fetch promotional codes');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPromoCodes();
  }, []);

  const handleCreateCode = async () => {
    if (!formData.code.trim()) {
      setCreateError('Promo code is required');
      return;
    }

    setCreating(true);
    setCreateError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      const payload: any = {
        code: formData.code.toUpperCase().trim(),
        name: formData.code.toUpperCase().trim(),
        description: formData.description || null,
        promotionType: formData.type,
        maxRedemptions: formData.max_redemptions || null,
        expiresAt: formData.expires_at || null
      };

      if (formData.type === 'trial') {
        payload.trialDays = formData.trial_days;
      } else if (formData.type === 'discount') {
        payload.discountPercent = formData.discount_percent;
      } else if (formData.type === 'credits') {
        payload.creditAmountCents = formData.credits_amount;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/promotional-codes/admin/codes`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Failed to create promotional code');
      }

      setShowCreateModal(false);
      setFormData({
        code: '',
        type: 'trial',
        trial_days: 30,
        discount_percent: 10,
        discount_amount: 0,
        credits_amount: 0,
        max_redemptions: null,
        expires_at: '',
        description: ''
      });
      fetchPromoCodes();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create promotional code');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (code: PromotionalCode) => {
    try {
      const token = localStorage.getItem('jwt_token');
      const endpoint = code.is_active ? 'deactivate' : 'activate';
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/promotional-codes/admin/codes/${code.id}/${endpoint}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to update promotional code');
      }

      fetchPromoCodes();
    } catch (err) {
      console.error('Error toggling promo code:', err);
    }
  };

  const handleDeleteCode = async (id: string) => {
    if (!confirm('Are you sure you want to deactivate this promotional code?')) {
      return;
    }

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/promotional-codes/admin/codes/${id}/deactivate`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to deactivate promotional code');
      }

      fetchPromoCodes();
    } catch (err) {
      console.error('Error deactivating promo code:', err);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const filteredCodes = promoCodes.filter(code => {
    const matchesSearch = code.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (code.description?.toLowerCase().includes(searchQuery.toLowerCase()));
    
    if (filterActive === 'active') return matchesSearch && code.is_active;
    if (filterActive === 'inactive') return matchesSearch && !code.is_active;
    return matchesSearch;
  });

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'trial': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'discount': return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'credits': return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
      default: return 'bg-slate-500/20 text-slate-400 border-slate-500/30';
    }
  };

  const getTypeLabel = (code: PromotionalCode) => {
    switch (code.type) {
      case 'trial': return `${code.trial_days}-day trial`;
      case 'discount': 
        if (code.discount_percent) return `${code.discount_percent}% off`;
        if (code.discount_amount) return `$${(code.discount_amount / 100).toFixed(2)} off`;
        return 'Discount';
      case 'credits': return `$${(code.credits_amount! / 100).toFixed(2)} credits`;
      default: return code.type;
    }
  };

  const isExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false;
    return new Date(expiresAt) < new Date();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-white flex items-center gap-3">
            <Tag className="w-8 h-8 text-amber-400" />
            Promotional Codes
          </h2>
          <p className="text-slate-400 mt-1">
            Create and manage promotional codes for free trials and discounts
          </p>
        </div>
        
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-medium transition-colors"
        >
          <Plus className="w-5 h-5" />
          Create Code
        </motion.button>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search codes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-slate-800/50 border border-slate-700 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
          />
        </div>
        
        <div className="flex gap-2">
          {(['all', 'active', 'inactive'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setFilterActive(status)}
              className={`px-4 py-2 rounded-xl font-medium transition-colors capitalize ${
                filterActive === status
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-800/50 text-slate-400 hover:bg-slate-700'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
          <p className="text-red-400 mb-4">{error}</p>
          <button
            onClick={fetchPromoCodes}
            className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl transition-colors"
          >
            Retry
          </button>
        </div>
      ) : filteredCodes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Tag className="w-16 h-16 text-slate-600 mb-4" />
          <h3 className="text-xl font-semibold text-slate-400 mb-2">No Promotional Codes</h3>
          <p className="text-slate-500 mb-6">
            {searchQuery || filterActive !== 'all'
              ? 'No codes match your search criteria'
              : 'Create your first promotional code to get started'}
          </p>
          {!searchQuery && filterActive === 'all' && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl transition-colors"
            >
              Create First Code
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4">
          {filteredCodes.map((code) => (
            <motion.div
              key={code.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`bg-slate-800/50 backdrop-blur-xl rounded-xl border p-5 ${
                code.is_active && !isExpired(code.expires_at)
                  ? 'border-slate-700'
                  : 'border-red-500/30'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      <code className="text-xl font-mono font-bold text-white bg-slate-700/50 px-3 py-1 rounded-lg">
                        {code.code}
                      </code>
                      <button
                        onClick={() => handleCopyCode(code.code)}
                        className="p-1.5 text-slate-400 hover:text-white transition-colors"
                        title="Copy code"
                      >
                        {copiedCode === code.code ? (
                          <CheckCircle className="w-4 h-4 text-green-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full border ${getTypeColor(code.type)}`}>
                      {getTypeLabel(code)}
                    </span>
                    
                    {!code.is_active && (
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-red-500/20 text-red-400 border border-red-500/30">
                        Inactive
                      </span>
                    )}
                    
                    {isExpired(code.expires_at) && (
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-red-500/20 text-red-400 border border-red-500/30">
                        Expired
                      </span>
                    )}
                  </div>
                  
                  {code.description && (
                    <p className="text-slate-400 text-sm mb-3">{code.description}</p>
                  )}
                  
                  <div className="flex flex-wrap gap-4 text-sm text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      <span>
                        {code.times_used} used
                        {code.max_redemptions && ` / ${code.max_redemptions} max`}
                      </span>
                    </div>
                    
                    {code.expires_at && (
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-4 h-4" />
                        <span>
                          Expires {new Date(code.expires_at).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                    
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4" />
                      <span>Created {new Date(code.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleToggleActive(code)}
                    className={`p-2 rounded-lg transition-colors ${
                      code.is_active
                        ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                        : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                    }`}
                    title={code.is_active ? 'Deactivate' : 'Activate'}
                  >
                    {code.is_active ? (
                      <CheckCircle className="w-5 h-5" />
                    ) : (
                      <XCircle className="w-5 h-5" />
                    )}
                  </button>
                  
                  <button
                    onClick={() => handleDeleteCode(code.id)}
                    className="p-2 rounded-lg bg-slate-700 text-slate-400 hover:bg-red-500/20 hover:text-red-400 transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowCreateModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <Gift className="w-6 h-6 text-amber-400" />
                  Create Promotional Code
                </h3>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-2 text-slate-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Promo Code *
                  </label>
                  <input
                    type="text"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    placeholder="e.g., WELCOME30"
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:border-amber-500 uppercase"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Code Type *
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['trial', 'discount', 'credits'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setFormData({ ...formData, type })}
                        className={`px-4 py-2 rounded-xl font-medium transition-colors capitalize ${
                          formData.type === type
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                {formData.type === 'trial' && (
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Trial Days *
                    </label>
                    <input
                      type="number"
                      value={formData.trial_days}
                      onChange={(e) => setFormData({ ...formData, trial_days: parseInt(e.target.value) || 0 })}
                      min="1"
                      max="365"
                      className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                {formData.type === 'discount' && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Discount Percent
                      </label>
                      <input
                        type="number"
                        value={formData.discount_percent}
                        onChange={(e) => setFormData({ ...formData, discount_percent: parseInt(e.target.value) || 0 })}
                        min="0"
                        max="100"
                        className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Fixed Amount ($)
                      </label>
                      <input
                        type="number"
                        value={formData.discount_amount / 100}
                        onChange={(e) => setFormData({ ...formData, discount_amount: Math.round(parseFloat(e.target.value) * 100) || 0 })}
                        min="0"
                        step="0.01"
                        className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                )}

                {formData.type === 'credits' && (
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Credits Amount ($) *
                    </label>
                    <input
                      type="number"
                      value={formData.credits_amount / 100}
                      onChange={(e) => setFormData({ ...formData, credits_amount: Math.round(parseFloat(e.target.value) * 100) || 0 })}
                      min="0"
                      step="0.01"
                      className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Max Redemptions (optional)
                  </label>
                  <input
                    type="number"
                    value={formData.max_redemptions || ''}
                    onChange={(e) => setFormData({ ...formData, max_redemptions: e.target.value ? parseInt(e.target.value) : null })}
                    min="1"
                    placeholder="Unlimited"
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Expiration Date (optional)
                  </label>
                  <input
                    type="date"
                    value={formData.expires_at}
                    onChange={(e) => setFormData({ ...formData, expires_at: e.target.value })}
                    min={new Date().toISOString().split('T')[0]}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Description (optional)
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="e.g., Welcome offer for new customers"
                    rows={2}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:border-amber-500 resize-none"
                  />
                </div>

                {createError && (
                  <div className="flex items-center gap-2 p-3 bg-red-500/20 border border-red-500/30 rounded-xl text-red-400 text-sm">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    {createError}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateCode}
                  disabled={creating || !formData.code.trim()}
                  className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:bg-slate-600 disabled:cursor-not-allowed text-white rounded-xl font-medium transition-colors"
                >
                  {creating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Create Code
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

export default PromotionalCodesManager;
