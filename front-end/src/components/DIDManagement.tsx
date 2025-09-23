import React, { useState, useEffect } from 'react';
import { Phone, Search, Plus, Trash2, DollarSign, TrendingUp, AlertCircle, Loader2, RefreshCcw, CreditCard, Settings, MapPin, BarChart3, Building2, Eye, MoreVertical, ArrowUpDown, Filter, Download, CheckCircle2, XCircle, Calendar } from 'lucide-react';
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
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshDIDComponentData = async () => {
    setIsRefreshing(true);
    if (activeTab === 'dids') {
      await fetchDIDsData();
    } else if (activeTab === 'coverage') {
      await fetchCoverageData();
    }
    setTimeout(() => setIsRefreshing(false), 500);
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

      const didsResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/dids/list/${organization.id}`, { headers });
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

      const coverageResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/dids/coverage/${organization.id}`, { headers });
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
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/dids/release/${didId}`, {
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
      
      const response = await fetch('${import.meta.env.VITE_API_BASE_URL}/api/v1/dids/purchase-enhanced', {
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
        return 'text-emerald-400 bg-emerald-500/20 border-emerald-400/50';
      case 'inactive': 
        return 'text-slate-400 bg-slate-500/20 border-slate-400/50';
      default: 
        return 'text-blue-400 bg-blue-500/20 border-blue-400/50';
    }
  };

  const getTypeIcon = (type: string) => {
    return type === 'toll_free' ? Phone : MapPin;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-16 h-16 bg-slate-700/50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Loader2 className="w-8 h-8 text-slate-400 animate-spin" />
          </div>
          <p className="text-slate-400 font-medium">Loading phone numbers...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header - Matching Call History Style */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-6 sm:p-8
                 shadow-[0_12px_40px_rgba(0,0,0,0.4)] transition-all duration-300"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-6">
            <div className="relative">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-indigo-500 to-purple-600 
                           rounded-3xl flex items-center justify-center 
                           shadow-[0_12px_32px_rgba(79,70,229,0.25)]">
                <Phone className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
              </div>
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold text-white mb-1">
                Phone Numbers
              </h1>
              <p className="text-sm text-slate-400">
                {organization?.name || 'Organization'} • DID Inventory & Management
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <motion.button
              onClick={() => setShowSearchModal(true)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 
                       text-white rounded-xl transition-all duration-200 font-semibold"
            >
              <Plus className="w-5 h-5" />
              Purchase Numbers
            </motion.button>
            <motion.button
              onClick={refreshDIDComponentData}
              disabled={isRefreshing}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="flex items-center gap-2 px-6 py-3 text-slate-300 hover:text-white
                       bg-slate-700/50 hover:bg-slate-600/50 border border-slate-600/50 
                       rounded-xl transition-all duration-200 font-semibold"
            >
              <motion.div
                animate={{ rotate: isRefreshing ? 360 : 0 }}
                transition={{ duration: 1, repeat: isRefreshing ? Infinity : 0, ease: "linear" }}
              >
                <RefreshCcw className="w-5 h-5" />
              </motion.div>
              Refresh
            </motion.button>
          </div>
        </div>

        {/* Stats Grid - Simple Clean Style */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-slate-700/30 border border-slate-600/50 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                           flex items-center justify-center border border-blue-400/30">
                <Phone className="w-6 h-6 text-blue-400" />
              </div>
              <TrendingUp className="w-5 h-5 text-blue-400" />
            </div>
            <p className="text-xs font-semibold uppercase text-slate-400 mb-1">
              Total DIDs
            </p>
            <p className="text-2xl font-bold text-white">
              {dids.length}
            </p>
          </div>

          <div className="bg-slate-700/30 border border-slate-600/50 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 
                           flex items-center justify-center border border-emerald-400/30">
                <DollarSign className="w-6 h-6 text-emerald-400" />
              </div>
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            </div>
            <p className="text-xs font-semibold uppercase text-slate-400 mb-1">
              Monthly Cost
            </p>
            <p className="text-2xl font-bold text-white">
              ${dids.reduce((sum, did) => sum + (did.monthly_cost || 0), 0).toFixed(2)}
            </p>
          </div>

          <div className="bg-slate-700/30 border border-slate-600/50 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 
                           flex items-center justify-center border border-amber-400/30">
                <CreditCard className="w-6 h-6 text-amber-400" />
              </div>
              <Settings className="w-5 h-5 text-amber-400" />
            </div>
            <p className="text-xs font-semibold uppercase text-slate-400 mb-1">
              Balance
            </p>
            <p className={`text-2xl font-bold ${getBalanceColor(balance?.current_balance || 0)}`}>
              ${(balance?.current_balance || 0).toFixed(2)}
            </p>
          </div>

          <div className="bg-slate-700/30 border border-slate-600/50 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/20 to-violet-500/20 
                           flex items-center justify-center border border-purple-400/30">
                <BarChart3 className="w-6 h-6 text-purple-400" />
              </div>
              <TrendingUp className="w-5 h-5 text-purple-400" />
            </div>
            <p className="text-xs font-semibold uppercase text-slate-400 mb-1">
              Coverage
            </p>
            <p className="text-2xl font-bold text-white">
              {(coverage?.coverage_percentage ?? 0).toFixed(1)}%
            </p>
          </div>
        </div>
      </motion.div>

      {/* Tabs and Content */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-slate-800/50 border border-slate-700/50 rounded-3xl overflow-hidden
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
      >
        {/* Tab Navigation */}
        <div className="border-b border-slate-600/50 bg-slate-700/30">
          <nav className="flex px-8">
            <button
              onClick={() => setActiveTab('dids')}
              className={`py-4 px-6 border-b-2 font-semibold text-sm uppercase tracking-wider transition-all duration-200 ${
                activeTab === 'dids'
                  ? 'border-cyan-400 text-cyan-400'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2">
                <Phone className="w-5 h-5" />
                Phone Numbers
              </div>
            </button>
            <button
              onClick={() => setActiveTab('coverage')}
              className={`py-4 px-6 border-b-2 font-semibold text-sm uppercase tracking-wider transition-all duration-200 ${
                activeTab === 'coverage'
                  ? 'border-cyan-400 text-cyan-400'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5" />
                Coverage Analysis
              </div>
            </button>
          </nav>
        </div>

        {/* Tab Content */}
        <div className="p-8">
          {activeTab === 'dids' && (
            <div className="space-y-6">
              {/* Search and Filters Bar */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 flex-1">
                  <div className="relative max-w-md w-full">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search by number or area code..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-12 pr-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl 
                               focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/50 
                               text-white placeholder-slate-400 transition-all duration-200"
                    />
                  </div>
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`flex items-center gap-2 px-4 py-3 rounded-xl transition-all duration-200 font-medium
                              ${showFilters 
                                ? 'bg-indigo-600 text-white' 
                                : 'bg-slate-700/50 hover:bg-slate-600/50 border border-slate-600/50 text-slate-300'
                              }`}
                  >
                    <Filter className="w-4 h-4" />
                    Filters
                  </button>
                </div>
                <button className="flex items-center gap-2 px-4 py-3 text-slate-300 bg-slate-700/50 
                                 hover:bg-slate-600/50 border border-slate-600/50 
                                 rounded-xl transition-all duration-200 font-medium">
                  <Download className="w-4 h-4" />
                  Export
                </button>
              </div>

              {/* Filters Panel */}
              <AnimatePresence>
                {showFilters && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="bg-slate-700/30 border border-slate-600/50 rounded-2xl p-6">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div>
                          <label className="block text-sm font-semibold text-slate-300 mb-2">Number Type</label>
                          <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl 
                                     focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/50
                                     text-white"
                          >
                            <option value="all">All Types</option>
                            <option value="local">Local</option>
                            <option value="toll_free">Toll-Free</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-slate-300 mb-2">Status</label>
                          <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl 
                                     focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/50
                                     text-white"
                          >
                            <option value="all">All Status</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                          </select>
                        </div>
                        <div className="flex items-end">
                          <button
                            onClick={() => {
                              setTypeFilter('all');
                              setStatusFilter('all');
                              setSearchQuery('');
                            }}
                            className="w-full px-4 py-3 text-slate-300 bg-slate-800/50 
                                     hover:bg-slate-700/50 border border-slate-600/50 
                                     rounded-xl transition-all duration-200 font-medium"
                          >
                            Clear Filters
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Phone Numbers Table */}
              {filteredDids.length === 0 ? (
                <div className="text-center py-16">
                  <div className="w-20 h-20 bg-slate-700/50 rounded-3xl flex items-center justify-center mx-auto mb-6">
                    <Phone className="w-10 h-10 text-slate-400" />
                  </div>
                  <h3 className="text-2xl font-bold text-white mb-3">No phone numbers found</h3>
                  <p className="text-slate-400 mb-6">Purchase your first phone number to get started</p>
                  <motion.button
                    onClick={() => setShowSearchModal(true)}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 
                             text-white rounded-xl transition-all duration-200 font-semibold"
                  >
                    <Plus className="w-5 h-5" />
                    Purchase Numbers
                  </motion.button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-slate-700/30 border-b border-slate-600/50">
                      <tr>
                        <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-300">
                          <div className="flex items-center gap-2">
                            <Phone className="w-4 h-4" />
                            Phone Number
                          </div>
                        </th>
                        <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-300">
                          <div className="flex items-center gap-2">
                            <MapPin className="w-4 h-4" />
                            Area Code
                          </div>
                        </th>
                        <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-300">
                          Type
                        </th>
                        <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-300">
                          <div className="flex items-center gap-2">
                            <DollarSign className="w-4 h-4" />
                            Monthly Cost
                          </div>
                        </th>
                        <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-300">
                          Status
                        </th>
                        <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-300">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-600/30">
                      {filteredDids.map((did, index) => {
                        const TypeIcon = getTypeIcon(did.type);
                        return (
                          <motion.tr
                            key={did.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                            className="hover:bg-slate-700/30 transition-colors duration-200"
                          >
                            <td className="px-8 py-6">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                                             flex items-center justify-center border border-blue-400/30">
                                  <TypeIcon className="w-5 h-5 text-blue-400" />
                                </div>
                                <span className="text-sm font-semibold text-white font-mono">
                                  {formatPhoneNumber(did.phone_number || '')}
                                </span>
                              </div>
                            </td>
                            <td className="px-8 py-6 text-sm text-slate-300">
                              {did.area_code}
                            </td>
                            <td className="px-8 py-6">
                              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold 
                                             bg-blue-500/20 text-blue-300 border border-blue-400/50 capitalize">
                                {(did.type || '').replace('_', ' ')}
                              </span>
                            </td>
                            <td className="px-8 py-6 text-sm font-semibold text-white">
                              ${(did.monthly_cost || 0).toFixed(2)}
                            </td>
                            <td className="px-8 py-6">
                              <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${getStatusColor(did.status)}`}>
                                {did.status === 'in-use' ? '● In Use' : did.status}
                              </span>
                            </td>
                            <td className="px-8 py-6">
                              <div className="flex items-center gap-2">
                                <button className="p-2 text-slate-400 hover:text-cyan-400 transition-colors">
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleReleaseDID(did.id)}
                                  className="p-2 text-slate-400 hover:text-red-400 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                                <button className="p-2 text-slate-400 hover:text-slate-300 transition-colors">
                                  <MoreVertical className="w-4 h-4" />
                                </button>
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
          
          {activeTab === 'coverage' && (
            <div className="text-center py-12">
              <BarChart3 className="w-16 h-16 text-slate-400 mx-auto mb-4" />
              <h3 className="text-2xl font-bold text-white mb-2">Coverage Analysis</h3>
              <p className="text-slate-400">Coverage data will be displayed here</p>
            </div>
          )}
        </div>
      </motion.div>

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