import React, { useState, useEffect } from 'react';
import { Phone, Search, Plus, Trash2, DollarSign, TrendingUp, AlertCircle, Loader2, RefreshCcw, CreditCard, Settings, MapPin, BarChart3, Building2, Zap, Eye, MoreVertical, ArrowUpDown, Filter, Download, CheckCircle2, XCircle, Calendar } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { DID, BillingBalance, BillingTransaction, AvailableNumber, CoverageAnalysis, AutoRechargeSettings } from '../types';
import { formatPhoneNumber } from '../utils/format';
import { SearchNumbersModal } from './SearchNumbersModal';
import AddFundsModal from './AddFundsModal';
import { AutoRechargeModal } from './AutoRechargeModal';
import { motion } from 'framer-motion';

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

  // Set up auto-refresh interval only once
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
        setCoverage({
          ...coverageData,
          missing_area_codes: coverageData.missing_area_codes || [],
          suggested_purchases: coverageData.suggested_purchases || []
        });
      }
    } catch (error) {
      console.error('Error fetching coverage data:', error);
      setError('Failed to load coverage data');
    } finally {
      if (showLoadingState) {
        setLoading(false);
      }
    }
  };

  const handleReleaseDID = async (didId: string) => {
    if (!confirm('Are you sure you want to release this phone number? This action cannot be undone.')) {
      return;
    }

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`https://clearaivoice.com/api/v1/dids/release-enhanced/${didId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'X-Organization-ID': organization.id
        }
      });

      if (!response.ok) {
        throw new Error('Failed to release phone number');
      }

      // Refresh DIDs list
      fetchDIDsData();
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
    if (balance > 50) return 'text-emerald-600';
    if (balance > 20) return 'text-amber-600';
    return 'text-red-600';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'inactive': return 'bg-gray-100 text-gray-800 border-gray-200';
      default: return 'bg-blue-100 text-blue-800 border-blue-200';
    }
  };

  const getTypeIcon = (type: string) => {
    return type === 'toll_free' ? Phone : MapPin;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-16 h-16 bg-gradient-to-br from-indigo-100 to-indigo-200 
                       rounded-2xl flex items-center justify-center mx-auto mb-4
                       shadow-[0_8px_24px_rgba(79,70,229,0.15)]">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
          </div>
          <p className="text-gray-600 font-medium">Loading phone numbers...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Enhanced Header */}
      <div className="bg-gradient-to-br from-slate-800/50 via-indigo-900/20 to-purple-900/30 
                    rounded-3xl border-2 border-slate-700/50 p-8 
                    shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                    hover:shadow-[0_16px_48px_rgba(79,70,229,0.3)]
                    transition-all duration-300">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-6">
            <div className="relative">
              <div className="w-20 h-20 bg-gradient-to-br from-indigo-500 to-purple-600 
                           rounded-3xl flex items-center justify-center 
                           shadow-[0_12px_32px_rgba(79,70,229,0.25)]
                           hover:shadow-[0_16px_40px_rgba(79,70,229,0.35)]
                           transition-all duration-300">
                <Phone className="w-10 h-10 text-white" />
              </div>
              <div className="absolute -top-2 -right-2 w-8 h-8 bg-indigo-500 rounded-full 
                           flex items-center justify-center animate-pulse">
                <Building2 className="w-4 h-4 text-white" />
              </div>
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white mb-2">Phone Numbers</h1>
              <p className="text-lg text-slate-300 font-medium">
                {organization?.name || 'Organization'} • DID Inventory & Management
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <motion.button
              onClick={() => setShowSearchModal(true)}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 
                       text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 
                       transition-all duration-200 shadow-lg hover:shadow-xl
                       transform hover:-translate-y-0.5 font-semibold"
            >
              <Plus className="w-5 h-5" />
              Purchase Numbers
            </motion.button>
            <motion.button
              onClick={refreshDIDComponentData}
              disabled={loading}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center gap-2 px-6 py-3 text-slate-300 bg-slate-700/50
                       hover:bg-slate-600/50 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                       rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                       transform hover:-translate-y-0.5 font-semibold backdrop-blur-sm"
            >
              <RefreshCcw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </motion.button>
          </div>
        </div>

        {/* Enhanced Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 
                           rounded-xl flex items-center justify-center shadow-sm">
                <Phone className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-400 mb-1">Total DIDs</p>
                <p className="text-2xl font-bold text-white">{dids.length}</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 
                           rounded-xl flex items-center justify-center shadow-sm">
                <DollarSign className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-400 mb-1">Monthly Cost</p>
                <p className="text-2xl font-bold text-white">
                  ${dids.reduce((sum, did) => sum + (did.monthly_cost || 0), 0).toFixed(2)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-600 
                           rounded-xl flex items-center justify-center shadow-sm">
                <CreditCard className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-400 mb-1">Current Balance</p>
                <p className={`text-2xl font-bold ${balance ? getBalanceColor(balance.current_balance ?? 0) : 'text-gray-900'}`}>
                  ${(balance?.current_balance ?? 0).toFixed(2)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-amber-500 to-orange-600 
                           rounded-xl flex items-center justify-center shadow-sm">
                <BarChart3 className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-400 mb-1">Coverage</p>
                <p className="text-2xl font-bold text-white">
                  {(coverage?.coverage_percentage ?? 0).toFixed(1)}%
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Enhanced Tabs */}
      <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 overflow-hidden
                    shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        <div className="border-b border-slate-600/50 bg-slate-700/30">
          <nav className="flex px-8">
            <button
              onClick={() => setActiveTab('dids')}
              className={`py-4 px-6 border-b-2 font-semibold text-base transition-all duration-200 ${
                activeTab === 'dids'
                  ? 'border-cyan-400 text-cyan-400 bg-cyan-500/10'
                  : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-700/30'
              }`}
            >
              <div className="flex items-center gap-2">
                <Phone className="w-5 h-5" />
                Phone Numbers
              </div>
            </button>
            <button
              onClick={() => setActiveTab('coverage')}
              className={`py-4 px-6 border-b-2 font-semibold text-base transition-all duration-200 ${
                activeTab === 'coverage'
                  ? 'border-cyan-400 text-cyan-400 bg-cyan-500/10'
                  : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-700/30'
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
              {/* Enhanced Filters */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all duration-200 
                              ${showFilters 
                                ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white' 
                                : 'bg-white/80 hover:bg-white border-2 border-gray-200 hover:border-gray-300 text-gray-700'
                              }`}
                  >
                    <Filter className="w-4 h-4" />
                    Filters
                  </button>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search numbers..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10 pr-4 py-2 border-2 border-gray-200/60 rounded-xl 
                               focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500
                               bg-white/80 backdrop-blur-sm font-medium
                               shadow-sm hover:border-gray-300/60 transition-all duration-200"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-600">
                    Showing {filteredDids.length} of {dids.length} numbers
                  </span>
                  <button className="flex items-center gap-2 px-4 py-2 text-gray-700 bg-white/80 
                                   hover:bg-white border-2 border-gray-200/60 hover:border-gray-300/60 
                                   rounded-xl transition-all duration-200 shadow-sm hover:shadow-md
                                   backdrop-blur-sm font-medium">
                    <Download className="w-4 h-4" />
                    Export
                  </button>
                </div>
              </div>

              {/* Enhanced Filters Panel */}
              {showFilters && (
                <div className="bg-gradient-to-br from-white via-gray-50/30 to-indigo-50/20 
                              rounded-2xl border-2 border-gray-100/60 p-6
                              shadow-[0_8px_24px_rgba(0,0,0,0.06)]">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">Number Type</label>
                      <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="w-full px-4 py-3 border-2 border-gray-200/60 rounded-xl 
                                 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500
                                 bg-white/80 backdrop-blur-sm font-medium
                                 shadow-sm hover:border-gray-300/60 transition-all duration-200"
                      >
                        <option value="all">All Types</option>
                        <option value="local">Local</option>
                        <option value="toll_free">Toll-Free</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">Status</label>
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="w-full px-4 py-3 border-2 border-gray-200/60 rounded-xl 
                                 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500
                                 bg-white/80 backdrop-blur-sm font-medium
                                 shadow-sm hover:border-gray-300/60 transition-all duration-200"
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
                        className="w-full px-4 py-3 text-gray-700 bg-white/80 
                                 hover:bg-white border-2 border-gray-200/60 hover:border-gray-300/60 
                                 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md
                                 backdrop-blur-sm font-medium"
                      >
                        Clear Filters
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Enhanced Phone Numbers Table */}
              {filteredDids.length === 0 ? (
                <div className="text-center py-16">
                  <div className="w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-200 
                               rounded-2xl flex items-center justify-center mx-auto mb-6
                               shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
                    <Phone className="w-10 h-10 text-slate-400" />
                  </div>
                  <h3 className="text-xl font-bold text-white mb-3">No phone numbers found</h3>
                  <p className="text-slate-400 mb-6">Purchase your first phone number to get started</p>
                  <motion.button
                    onClick={() => setShowSearchModal(true)}
                    whileHover={{ scale: 1.02, y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 
                             text-white rounded-xl hover:from-emerald-700 hover:to-teal-700 
                             transition-all duration-200 shadow-lg hover:shadow-xl
                             transform hover:-translate-y-0.5 font-semibold"
                  >
                    <Plus className="w-5 h-5" />
                    Purchase Numbers
                  </motion.button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-slate-700/30 border-b border-slate-600/50">
                        <th 
                          className="px-8 py-6 text-left text-sm font-bold text-slate-300 uppercase tracking-wider cursor-pointer hover:bg-slate-700/30 transition-colors"
                          onClick={() => handleSort('phone_number')}
                        >
                          <div className="flex items-center gap-2">
                            <Phone className="w-4 h-4" />
                            <span>Phone Number</span>
                            <ArrowUpDown className={`w-4 h-4 ${
                              sortField === 'phone_number' ? 'text-cyan-400' : 'text-slate-500'
                            }`} />
                          </div>
                        </th>
                        <th className="px-8 py-6 text-left text-sm font-bold text-slate-300 uppercase tracking-wider">
                          <div className="flex items-center gap-2">
                            <MapPin className="w-4 h-4" />
                            <span>Area Code</span>
                          </div>
                        </th>
                        <th className="px-8 py-6 text-left text-sm font-bold text-slate-300 uppercase tracking-wider">
                          Type
                        </th>
                        <th 
                          className="px-8 py-6 text-left text-sm font-bold text-slate-300 uppercase tracking-wider cursor-pointer hover:bg-slate-700/30 transition-colors"
                          onClick={() => handleSort('monthly_cost')}
                        >
                          <div className="flex items-center gap-2">
                            <DollarSign className="w-4 h-4" />
                            <span>Monthly Cost</span>
                            <ArrowUpDown className={`w-4 h-4 ${
                              sortField === 'monthly_cost' ? 'text-cyan-400' : 'text-slate-500'
                            }`} />
                          </div>
                        </th>
                        <th className="px-8 py-6 text-left text-sm font-bold text-slate-300 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-8 py-6 text-left text-sm font-bold text-slate-300 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-600/30">
                      {filteredDids.map((did) => {
                        const TypeIcon = getTypeIcon(did.type);
                        return (
                          <tr key={did.id} className="hover:bg-slate-700/30 
                                                     transition-all duration-200">
                            <td className="px-8 py-6">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-100 to-indigo-200 
                                             flex items-center justify-center shadow-sm">
                                  <TypeIcon className="w-5 h-5 text-indigo-600" />
                                </div>
                                <span className="text-sm font-semibold font-mono text-white">
                                  {formatPhoneNumber(did.phone_number || '')}
                                </span>
                              </div>
                            </td>
                            <td className="px-8 py-6 text-sm font-semibold text-white">
                              {did.area_code}
                            </td>
                            <td className="px-8 py-6">
                              <span className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-semibold 
                                             bg-blue-100 text-blue-800 border border-blue-200 capitalize">
                                {(did.type || '').replace('_', ' ')}
                              </span>
                            </td>
                            <td className="px-8 py-6 text-sm font-semibold text-white">
                              ${(did.monthly_cost || 0).toFixed(2)}
                            </td>
                            <td className="px-8 py-6">
                              <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-sm font-semibold border ${getStatusColor(did.status)}`}>
                                {did.status}
                              </span>
                            </td>
                            <td className="px-8 py-6">
                              <div className="flex items-center gap-2">
                                <button
                                  className="p-2 text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/20 
                                           rounded-lg transition-all duration-200"
                                  title="View Details"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleReleaseDID(did.id)}
                                  className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/20 
                                           rounded-lg transition-all duration-200"
                                  title="Release Number"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                                <button
                                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 
                                           rounded-lg transition-all duration-200"
                                  title="More Options"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'coverage' && coverage && (
            <div className="space-y-6">
              {/* Enhanced Coverage Overview */}
              <div className="bg-slate-700/50 backdrop-blur-xl rounded-2xl border border-slate-600/50 p-8
                            shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
                <h3 className="text-xl font-bold text-white mb-6">Coverage Overview</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  <div className="text-center">
                    <div className="text-4xl font-bold text-cyan-400 mb-2">
                      {coverage.covered_area_codes}
                    </div>
                    <div className="text-sm font-medium text-slate-400">Covered Area Codes</div>
                  </div>
                  <div className="text-center">
                    <div className="text-4xl font-bold text-white mb-2">{coverage.total_area_codes}</div>
                    <div className="text-sm font-medium text-slate-400">Total Area Codes</div>
                  </div>
                  <div className="text-center">
                    <div className="text-4xl font-bold text-emerald-400 mb-2">
                      {(coverage.coverage_percentage ?? 0).toFixed(1)}%
                    </div>
                    <div className="text-sm font-medium text-slate-400">Coverage Percentage</div>
                  </div>
                </div>
              </div>

              {/* Enhanced Missing Area Codes */}
              {coverage.missing_area_codes.length > 0 && (
                <div className="bg-gradient-to-br from-white via-red-50/30 to-red-50/50 
                              rounded-2xl border-2 border-red-100/60 p-8
                              shadow-[0_8px_24px_rgba(239,68,68,0.1)]">
                  <h3 className="text-xl font-bold text-gray-900 mb-6">Missing Area Codes</h3>
                  <div className="grid grid-cols-6 md:grid-cols-12 gap-3">
                    {coverage.missing_area_codes.map((areaCode) => (
                      <div
                        key={areaCode}
                        className="bg-red-50 text-red-700 px-4 py-3 rounded-xl text-center text-sm font-bold
                                 border border-red-200 hover:bg-red-100 transition-colors"
                      >
                        {areaCode}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Enhanced Suggested Purchases */}
              {coverage.suggested_purchases.length > 0 && (
                <div className="bg-gradient-to-br from-white via-emerald-50/30 to-emerald-50/50 
                              rounded-2xl border-2 border-emerald-100/60 p-8
                              shadow-[0_8px_24px_rgba(16,185,129,0.1)]">
                  <h3 className="text-xl font-bold text-gray-900 mb-6">Suggested Purchases</h3>
                  <div className="space-y-4">
                    {coverage.suggested_purchases.slice(0, 5).map((number) => (
                      <div
                        key={number.phone_number}
                        className="flex items-center justify-between p-6 border-2 border-emerald-100/60 rounded-2xl
                                 bg-white/60 backdrop-blur-sm hover:shadow-lg transition-all duration-300"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 
                                       rounded-xl flex items-center justify-center shadow-sm">
                            <Phone className="w-6 h-6 text-white" />
                          </div>
                          <div>
                            <div className="font-mono text-lg font-bold text-gray-900">
                              {formatPhoneNumber(number.phone_number || '')}
                            </div>
                            <div className="text-sm font-medium text-gray-600">
                              Area Code: {number.area_code} • {(number.type || '').replace('_', ' ')}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-6">
                          <div className="text-right">
                            <div className="text-lg font-bold text-gray-900">${(number.monthly_cost ?? 0).toFixed(2)}/mo</div>
                            <div className="text-sm font-medium text-gray-600">Setup: ${(number.setup_cost ?? 0).toFixed(2)}</div>
                          </div>
                          <button
                            onClick={() => handlePurchaseNumber(number.phone_number)}
                            className="px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 
                                     text-white rounded-xl hover:from-emerald-700 hover:to-teal-700 
                                     transition-all duration-200 shadow-lg hover:shadow-xl
                                     transform hover:-translate-y-0.5 font-semibold"
                          >
                            Purchase
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 p-6 bg-red-500/20 backdrop-blur-xl border border-red-400/50
                      text-red-300 rounded-2xl shadow-lg">
          <AlertCircle className="w-6 h-6 flex-shrink-0" />
          <p className="text-base font-medium">{error}</p>
          <button
            onClick={() => setError(null)}
            className="ml-auto p-1 hover:bg-red-500/30 rounded-lg transition-colors"
          >
            ×
          </button>
        </div>
      )}

      {/* Modals */}
      <SearchNumbersModal
        isOpen={showSearchModal}
        onClose={() => setShowSearchModal(false)}
        onPurchase={handlePurchaseNumber}
        organizationId={organization?.id || ''}
      />

      <AddFundsModal
        isOpen={showAddFundsModal}
        onClose={() => setShowAddFundsModal(false)}
        onSuccess={refreshDIDComponentData}
        organizationId={organization?.id || ''}
      />

      <AutoRechargeModal
        isOpen={showAutoRechargeModal}
        onClose={() => setShowAutoRechargeModal(false)}
        onSuccess={refreshDIDComponentData}
        organizationId={organization?.id || ''}
        currentSettings={autoRecharge}
      />
    </div>
  );
}