import React, { useState, useEffect } from 'react';
import { Phone, Search, Plus, Trash2, DollarSign, TrendingUp, AlertCircle, Loader2, RefreshCcw, CreditCard, Settings, MapPin, BarChart3, Building2, Zap, Eye, MoreVertical, ArrowUpDown, Filter, Download, CheckCircle2, XCircle, Calendar, Sparkles } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { DID, BillingBalance, BillingTransaction, AvailableNumber, CoverageAnalysis, AutoRechargeSettings } from '../types';
import { formatPhoneNumber } from '../utils/format';
import { SearchNumbersModal } from './SearchNumbersModal';
import AddFundsModal from './AddFundsModal';
import { AutoRechargeModal } from './AutoRechargeModal';
import { motion, AnimatePresence } from 'framer-motion';

export function DIDManagement() {
  const { organization } = useOrganization();
  const [activeTab, setActiveTab] = useState<'dids' | 'coverage'>('dids');
  const [dids, setDids] = useState<DID[]>([]);
  const [balance, setBalance] = useState<BillingBalance | null>(null);
  const [transactions, setTransactions] = useState<BillingTransaction[]>([]);
  const [coverage, setCoverage] = useState<CoverageAnalysis | null>(null);
  const [autoRecharge, setAutoRecharge] = useState<AutoRechargeSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showAddFundsModal, setShowAddFundsModal] = useState(false);
  const [showAutoRechargeModal, setShowAutoRechargeModal] = useState(false);
  const [sortField, setSortField] = useState<keyof DID>('created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [showFilters, setShowFilters] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [refreshInterval, setRefreshInterval] = useState<NodeJS.Timeout | null>(null);

  const refreshDIDComponentData = () => {
    if (activeTab === 'dids') {
      fetchDIDsData();
    } else if (activeTab === 'coverage') {
      fetchCoverageData();
    }
  };

  useEffect(() => {
    if (organization?.id && activeTab === 'dids' && dids.length === 0) {
      fetchDIDsData();
    }
  }, [organization?.id, activeTab]);

  useEffect(() => {
    if (organization?.id && activeTab === 'coverage' && !coverage) {
      fetchCoverageData();
    }
  }, [organization?.id, activeTab]);

  useEffect(() => {
    if (organization?.id) {
      const interval = setInterval(() => {
        if (activeTab === 'dids') {
          fetchDIDsData(false);
        } else if (activeTab === 'coverage') {
          fetchCoverageData(false);
        }
      }, 60000);
      
      setRefreshInterval(interval);
      
      return () => {
        if (interval) {
          clearInterval(interval);
        }
      };
    }
  }, [organization?.id]);

  const fetchDIDsData = async (showLoadingState = true) => {
    if (!organization?.id) return;

    try {
      if (showLoadingState) {
        setLoading(true);
      }
      setError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('No authentication token found');
      }

      const headers = {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
        'X-Organization-ID': organization.id
      };

      const didsResponse = await fetch(`https://clearaivoice.com/api/v1/dids/list/${organization.id}`, { headers });
      if (didsResponse.ok) {
        const didsData = await didsResponse.json();
        setDids(didsData.dids || []);
      }
    } catch (error) {
      console.error('Error fetching DID data:', error);
      setError('Failed to load phone numbers');
    } finally {
      if (showLoadingState) {
        setLoading(false);
      }
    }
  };

  const fetchCoverageData = async (showLoadingState = true) => {
    if (!organization?.id) return;

    try {
      if (showLoadingState) {
        setLoading(true);
      }
      setError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('No authentication token found');
      }

      const headers = {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
        'X-Organization-ID': organization.id
      };

      const coverageResponse = await fetch(`https://clearaivoice.com/api/v1/dids/coverage/${organization.id}`, { headers });
      if (coverageResponse.ok) {
        const coverageData = await coverageResponse.json();
        setCoverage(coverageData);
      }
    } catch (error) {
      console.error('Error fetching coverage data:', error);
      setError('Failed to load coverage analysis');
    } finally {
      if (showLoadingState) {
        setLoading(false);
      }
    }
  };

  const fetchData = async () => {
    if (!organization?.id) return;
    setLoading(true);
    
    if (activeTab === 'dids') {
      await fetchDIDsData();
    } else {
      await fetchCoverageData();
    }
  };

  const handleReleaseDID = async (didId: string) => {
    if (!confirm('Are you sure you want to release this phone number?')) return;

    try {
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(`https://clearaivoice.com/api/v1/dids/release/${didId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id
        },
      });

      if (!response.ok) {
        throw new Error('Failed to release phone number');
      }

      fetchData();
    } catch (error) {
      console.error('Error releasing DID:', error);
      setError('Failed to release phone number');
    }
  };

  const handlePurchaseNumber = async (phoneNumber: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      console.log('Purchasing number:', phoneNumber);
      
      const response = await fetch('https://clearaivoice.com/api/v1/dids/purchase-enhanced', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organization.id
        },
        body: JSON.stringify({
          organization_id: organization?.id,
          phone_number: phoneNumber
        }),
      });

      const responseData = await response.json();
      console.log('Purchase response:', responseData);
      
      if (!response.ok || !responseData.success) {
        throw new Error(responseData.error || 'Failed to purchase phone number');
      }

      setShowSearchModal(false);
      fetchData();
    } catch (error) {
      console.error('Error purchasing number:', error);
      setError('Failed to purchase phone number');
    }
  };

  const handleSort = (field: keyof DID) => {
    setSortDirection(current => 
      sortField === field ? (current === 'asc' ? 'desc' : 'asc') : 'desc'
    );
    setSortField(field);
  };

  const filteredDids = dids.filter(did => {
    const matchesSearch = (did.phone_number || '').includes(searchQuery) ||
                         (did.area_code || '').includes(searchQuery);
    const matchesType = typeFilter === 'all' || did.type === typeFilter;
    const matchesStatus = statusFilter === 'all' || did.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  const getBalanceColor = (balance: number) => {
    if (balance > 50) return 'text-emerald-400';
    if (balance > 20) return 'text-amber-400';
    return 'text-red-400';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': 
      case 'in-use':
        return 'status-pill-active';
      case 'inactive': 
        return 'bg-slate-700/50 text-slate-300 border-slate-600/50';
      default: 
        return 'bg-blue-900/30 text-blue-300 border-blue-500/30';
    }
  };

  const getTypeIcon = (type: string) => {
    return type === 'toll_free' ? Phone : MapPin;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <motion.div
            className="w-16 h-16 bg-gradient-to-br from-purple-600 to-pink-600 
                     rounded-2xl flex items-center justify-center mx-auto mb-4
                     shadow-[0_0_24px_rgba(124,77,255,0.4)]"
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          >
            <Phone className="w-8 h-8 text-white" />
          </motion.div>
          <p className="text-slate-300 font-medium" style={{ fontFamily: 'Inter, sans-serif' }}>
            Loading phone numbers...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 lg:space-y-8">
      {/* Enhanced Header with Premium Glassmorphism */}
      <div className="did-glass-card rounded-3xl p-8 relative overflow-hidden">
        {/* Animated gradient background */}
        <div className="absolute inset-0 bg-gradient-to-br from-purple-600/10 via-pink-600/10 to-blue-600/10 animate-pulse" />
        
        <div className="relative z-10">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-8 gap-4">
            <div className="flex items-center gap-6">
              <motion.div className="relative flex-shrink-0">
                <motion.div
                  className="w-20 h-20 bg-gradient-to-br from-purple-600 to-pink-600 
                           rounded-3xl flex items-center justify-center 
                           shadow-[0_0_40px_rgba(124,77,255,0.4)]"
                  animate={{
                    boxShadow: [
                      '0 0 40px rgba(124,77,255,0.4)',
                      '0 0 60px rgba(154,107,255,0.6)',
                      '0 0 40px rgba(124,77,255,0.4)'
                    ]
                  }}
                  transition={{ duration: 3, repeat: Infinity }}
                >
                  <Phone className="w-10 h-10 text-white" />
                </motion.div>
                <motion.div
                  className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-full 
                           flex items-center justify-center border-2 border-slate-800"
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ duration: 2, repeat: Infinity }}
                >
                  <Sparkles className="w-4 h-4 text-white" />
                </motion.div>
              </motion.div>
              <div>
                <h1 className="text-3xl font-extrabold gradient-text-premium tracking-wide" 
                    style={{ fontFamily: 'Satoshi, Poppins, sans-serif', letterSpacing: '0.02em' }}>
                  Phone Numbers
                </h1>
                <p className="text-sm font-medium text-slate-400 mt-1" style={{ fontFamily: 'Inter, sans-serif', opacity: 0.6 }}>
                  {organization?.name || 'Organization'} • DID Inventory & Management
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              <motion.button
                onClick={() => setShowSearchModal(true)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="neon-button px-6 py-3 text-white rounded-xl font-semibold flex items-center gap-2"
                style={{ fontFamily: 'Inter, sans-serif' }}
              >
                <Plus className="w-5 h-5" />
                Purchase Numbers
              </motion.button>
              <motion.button
                onClick={refreshDIDComponentData}
                disabled={loading}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-6 py-3 text-slate-300 bg-slate-700/30 backdrop-blur-xl
                         hover:bg-slate-600/40 hover:text-white border border-slate-600/30 
                         rounded-xl transition-all duration-200 font-semibold"
                style={{ fontFamily: 'Inter, sans-serif' }}
              >
                <RefreshCcw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
              </motion.button>
            </div>
          </div>

          {/* Premium Metric Cards with Glassmorphism */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Total DIDs Card */}
            <motion.div 
              className="did-glass-card rounded-2xl p-6"
              style={{ '--glow-color': '124, 77, 255' } as React.CSSProperties}
              whileHover={{ y: -4 }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 
                             flex items-center justify-center shadow-[0_0_20px_rgba(124,77,255,0.4)]">
                  <Phone className="w-6 h-6 text-white" />
                </div>
                <TrendingUp className="w-5 h-5 text-purple-400" />
              </div>
              <p className="text-xs font-semibold uppercase text-slate-400 mb-1" 
                 style={{ fontFamily: 'Inter, sans-serif', letterSpacing: '0.1em' }}>
                Total DIDs
              </p>
              <p className="text-2xl font-bold text-white" style={{ fontFamily: 'Satoshi, sans-serif' }}>
                {dids.length}
              </p>
            </motion.div>

            {/* Monthly Cost Card */}
            <motion.div 
              className="did-glass-card rounded-2xl p-6"
              style={{ '--glow-color': '16, 185, 129' } as React.CSSProperties}
              whileHover={{ y: -4 }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 
                             flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.4)]">
                  <DollarSign className="w-6 h-6 text-white" />
                </div>
                <TrendingUp className="w-5 h-5 text-emerald-400" />
              </div>
              <p className="text-xs font-semibold uppercase text-slate-400 mb-1" 
                 style={{ fontFamily: 'Inter, sans-serif', letterSpacing: '0.1em' }}>
                Monthly
              </p>
              <p className="text-2xl font-bold gradient-text-premium" style={{ fontFamily: 'Satoshi, sans-serif' }}>
                ${dids.reduce((sum, did) => sum + (did.monthly_cost || 0), 0).toFixed(2)}
              </p>
            </motion.div>

            {/* Balance Card */}
            <motion.div 
              className="did-glass-card rounded-2xl p-6"
              style={{ '--glow-color': '251, 146, 60' } as React.CSSProperties}
              whileHover={{ y: -4 }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 
                             flex items-center justify-center shadow-[0_0_20px_rgba(251,146,60,0.4)]">
                  <CreditCard className="w-6 h-6 text-white" />
                </div>
                <Settings className="w-5 h-5 text-amber-400" />
              </div>
              <p className="text-xs font-semibold uppercase text-slate-400 mb-1" 
                 style={{ fontFamily: 'Inter, sans-serif', letterSpacing: '0.1em' }}>
                Balance
              </p>
              <p className={`text-2xl font-bold ${getBalanceColor(balance?.current_balance || 0)}`} 
                 style={{ fontFamily: 'Satoshi, sans-serif' }}>
                ${(balance?.current_balance || 0).toFixed(2)}
              </p>
            </motion.div>

            {/* Coverage Card */}
            <motion.div 
              className="did-glass-card rounded-2xl p-6"
              style={{ '--glow-color': '59, 130, 246' } as React.CSSProperties}
              whileHover={{ y: -4 }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 
                             flex items-center justify-center shadow-[0_0_20px_rgba(59,130,246,0.4)]">
                  <BarChart3 className="w-6 h-6 text-white" />
                </div>
                <Zap className="w-5 h-5 text-blue-400" />
              </div>
              <p className="text-xs font-semibold uppercase text-slate-400 mb-1" 
                 style={{ fontFamily: 'Inter, sans-serif', letterSpacing: '0.1em' }}>
                Coverage
              </p>
              <p className="text-2xl font-bold text-white" style={{ fontFamily: 'Satoshi, sans-serif' }}>
                {(coverage?.coverage_percentage ?? 0).toFixed(1)}%
              </p>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Enhanced Tabs with Premium Styling */}
      <div className="did-glass-card rounded-2xl overflow-hidden">
        <div className="border-b border-slate-700/30 bg-slate-800/30">
          <nav className="flex px-8">
            {['dids', 'coverage'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab as 'dids' | 'coverage')}
                className={`py-4 px-6 border-b-2 font-semibold text-sm uppercase tracking-wider transition-all duration-200 ${
                  activeTab === tab
                    ? 'border-cyan-400 text-cyan-400 bg-gradient-to-t from-cyan-500/10 to-transparent'
                    : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-700/30'
                }`}
                style={{ fontFamily: 'Inter, sans-serif' }}
              >
                <div className="flex items-center gap-2">
                  {tab === 'dids' ? <Phone className="w-5 h-5" /> : <BarChart3 className="w-5 h-5" />}
                  {tab === 'dids' ? 'Phone Numbers' : 'Coverage Analysis'}
                </div>
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="p-8">
          {activeTab === 'dids' && (
            <div className="space-y-6">
              {/* Search and Filters */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 flex-1">
                  <div className="relative max-w-md w-full">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search numbers..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-12 pr-4 py-3 bg-slate-800/50 border border-slate-600/30 rounded-xl 
                               focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500/50 
                               text-white placeholder-slate-400 transition-all duration-200"
                      style={{ fontFamily: 'Inter, sans-serif' }}
                    />
                  </div>
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`flex items-center gap-2 px-4 py-3 rounded-xl transition-all duration-200 font-medium
                              ${showFilters 
                                ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white' 
                                : 'bg-slate-800/50 hover:bg-slate-700/50 border border-slate-600/30 text-slate-300'
                              }`}
                  >
                    <Filter className="w-4 h-4" />
                    Filters
                  </button>
                </div>
                <button className="flex items-center gap-2 px-4 py-3 text-slate-300 bg-slate-800/50 
                                 hover:bg-slate-700/50 border border-slate-600/30 
                                 rounded-xl transition-all duration-200 font-medium">
                  <Download className="w-4 h-4" />
                  Export
                </button>
              </div>

              {/* Premium Phone Numbers Table */}
              {filteredDids.length === 0 ? (
                <div className="text-center py-16">
                  <motion.div
                    className="w-20 h-20 bg-gradient-to-br from-slate-700 to-slate-800 
                                 rounded-3xl flex items-center justify-center mx-auto mb-6
                                 shadow-[0_0_30px_rgba(124,77,255,0.2)]"
                    animate={{ rotate: [0, 10, -10, 0] }}
                    transition={{ duration: 4, repeat: Infinity }}
                  >
                    <Phone className="w-10 h-10 text-slate-400" />
                  </motion.div>
                  <h3 className="text-xl font-bold text-white mb-3">No phone numbers found</h3>
                  <p className="text-slate-400 mb-6">Purchase your first phone number to get started</p>
                  <motion.button
                    onClick={() => setShowSearchModal(true)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="neon-button px-6 py-3 text-white rounded-xl font-semibold inline-flex items-center gap-2"
                  >
                    <Plus className="w-5 h-5" />
                    Purchase Numbers
                  </motion.button>
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-700/30">
                  <table className="w-full" style={{ fontFamily: 'Inter, sans-serif' }}>
                    <thead>
                      <tr className="bg-slate-800/50 border-b border-slate-700/30">
                        <th className="px-6 py-4 text-left">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-300" 
                               style={{ letterSpacing: '0.1em' }}>
                            <Phone className="w-4 h-4" />
                            Phone Number
                          </div>
                        </th>
                        <th className="px-6 py-4 text-left">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-300" 
                               style={{ letterSpacing: '0.1em' }}>
                            <MapPin className="w-4 h-4" />
                            Area Code
                          </div>
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase text-slate-300" 
                            style={{ letterSpacing: '0.1em' }}>
                          Type
                        </th>
                        <th className="px-6 py-4 text-left">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-300" 
                               style={{ letterSpacing: '0.1em' }}>
                            <DollarSign className="w-4 h-4" />
                            Monthly Cost
                          </div>
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase text-slate-300" 
                            style={{ letterSpacing: '0.1em' }}>
                          Status
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase text-slate-300" 
                            style={{ letterSpacing: '0.1em' }}>
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDids.map((did, index) => {
                        const TypeIcon = getTypeIcon(did.type);
                        return (
                          <motion.tr
                            key={did.id}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: index * 0.05 }}
                            className="did-table-row border-b border-slate-800/30 hover:bg-gradient-to-r hover:from-purple-900/10 hover:to-transparent"
                          >
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <motion.div 
                                  className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-500/20 
                                           flex items-center justify-center border border-purple-500/30"
                                  whileHover={{ scale: 1.1 }}
                                >
                                  <TypeIcon className="w-5 h-5 text-purple-400" />
                                </motion.div>
                                <span className="text-base font-semibold text-white">
                                  {formatPhoneNumber(did.phone_number || '')}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <span className="text-sm font-medium text-slate-300">
                                {did.area_code}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold 
                                             bg-gradient-to-r from-blue-500/20 to-blue-600/20 text-blue-300 
                                             border border-blue-500/30 capitalize">
                                {(did.type || '').replace('_', ' ')}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="text-2xl font-bold gradient-text-premium">
                                ${(did.monthly_cost || 0).toFixed(2)}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <motion.span 
                                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(did.status)}`}
                                animate={did.status === 'active' || did.status === 'in-use' ? {
                                  boxShadow: [
                                    '0 0 8px rgba(62, 230, 212, 0.4)',
                                    '0 0 16px rgba(62, 230, 212, 0.6)',
                                    '0 0 8px rgba(62, 230, 212, 0.4)'
                                  ]
                                } : {}}
                                transition={{ duration: 2, repeat: Infinity }}
                              >
                                {did.status === 'in-use' && <Sparkles className="w-3 h-3 mr-1" />}
                                {did.status}
                              </motion.span>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                <motion.button
                                  whileHover={{ scale: 1.1 }}
                                  whileTap={{ scale: 0.95 }}
                                  className="p-2 text-slate-400 hover:text-cyan-400 transition-colors"
                                >
                                  <Eye className="w-4 h-4" />
                                </motion.button>
                                <motion.button
                                  onClick={() => handleReleaseDID(did.id)}
                                  whileHover={{ scale: 1.1 }}
                                  whileTap={{ scale: 0.95 }}
                                  className="p-2 text-slate-400 hover:text-red-400 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </motion.button>
                                <motion.button
                                  whileHover={{ scale: 1.1 }}
                                  whileTap={{ scale: 0.95 }}
                                  className="p-2 text-slate-400 hover:text-purple-400 transition-colors"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </motion.button>
                              </div>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {showSearchModal && (
        <SearchNumbersModal
          organizationId={organization?.id || ''}
          onClose={() => setShowSearchModal(false)}
          onPurchase={handlePurchaseNumber}
        />
      )}
      {showAddFundsModal && <AddFundsModal onClose={() => setShowAddFundsModal(false)} />}
      {showAutoRechargeModal && (
        <AutoRechargeModal
          currentSettings={autoRecharge}
          onSave={async (settings) => {
            setAutoRecharge(settings);
            setShowAutoRechargeModal(false);
          }}
          onClose={() => setShowAutoRechargeModal(false)}
        />
      )}
    </div>
  );
}