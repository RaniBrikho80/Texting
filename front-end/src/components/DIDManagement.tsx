import { useState, useEffect } from 'react';
import { Phone, Search, Plus, Trash2, DollarSign, TrendingUp, Loader2, RefreshCcw, MapPin, Filter } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { DID } from '../types';
import { formatPhoneNumber } from '../utils/format';
import { SearchNumbersModal } from './SearchNumbersModal';
import { motion, AnimatePresence } from 'framer-motion';
import PhoneNumbersSkeleton from './PhoneNumbersSkeleton';

export function DIDManagement() {
  const { organization } = useOrganization();
  const [dids, setDids] = useState<DID[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showContent, setShowContent] = useState(false);

  const refreshDIDComponentData = async () => {
    setIsRefreshing(true);
    await fetchDIDsData();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  useEffect(() => {
    if (organization?.id && dids.length === 0) {
      fetchDIDsData();
    }
  }, [organization?.id]);

  useEffect(() => {
    if (organization?.id) {
      const interval = setInterval(() => {
        fetchDIDsData(false);
      }, 60000);
      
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
      setShowContent(false); // Reset for fresh animation on every load
      if (showLoadingState) {
        setLoading(true);
      }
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
      
      // Trigger content fade-in after data is set
      setTimeout(() => setShowContent(true), 50);
    } catch (error) {
      console.error('Error fetching DID data:', error);
      // Trigger content fade-in even on error
      setTimeout(() => setShowContent(true), 50);
    } finally {
      if (showLoadingState) {
        setLoading(false);
      }
    }
  };


  const handleReleaseDID = async (didId: string) => {
    if (!organization?.id || !confirm('Are you sure you want to release this phone number?')) return;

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

      fetchDIDsData();
    } catch (error) {
      console.error('Error releasing DID:', error);
    }
  };

  const handlePurchaseNumber = async (phoneNumbers: string[], paymentToken?: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      console.log('Purchasing numbers:', phoneNumbers, 'paymentToken:', paymentToken ? 'present' : 'none');
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/dids/purchase-bulk`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organization?.id || ''
        },
        body: JSON.stringify({
          organization_id: organization?.id,
          phone_numbers: phoneNumbers,
          payment_token: paymentToken
        }),
      });

      const responseData = await response.json();
      console.log('Purchase response:', responseData);
      
      if (!response.ok) {
        throw new Error(responseData.error || 'Failed to purchase phone numbers');
      }

      // Return the results for the modal to display
      return responseData;
    } catch (error: any) {
      console.error('Error purchasing numbers:', error);
      throw error;
    }
  };

  const handlePurchaseComplete = () => {
    // Refresh data when purchase completes
    fetchDIDsData();
  };

  const handleModalClose = () => {
    setShowSearchModal(false);
  };

  const filteredDids = dids.filter(did => {
    const matchesSearch = (did.phone_number || '').includes(searchQuery) ||
                         (did.area_code || '').includes(searchQuery);
    const matchesType = typeFilter === 'all' || did.type === typeFilter;
    const matchesStatus = statusFilter === 'all' || did.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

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

  const showSkeletonRows = loading && dids.length === 0;
  const showUpdatingIndicator = loading && dids.length > 0;

  // Show skeleton on initial load
  if (loading && dids.length === 0) {
    return <PhoneNumbersSkeleton />;
  }

  // Animation variants for progressive loading
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate={showContent ? "visible" : "hidden"}
      className="space-y-8 relative"
    >
      {showUpdatingIndicator && (
        <div className="fixed top-4 right-4 z-50 admin-modal backdrop-blur-sm 
                      rounded-xl px-4 py-3 shadow-lg flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
          <span className="text-sm font-medium text-slate-900 dark:text-white">Updating...</span>
        </div>
      )}
      {/* Header - Matching Call History Style */}
      <motion.div
        variants={itemVariants}
        className="admin-card backdrop-blur-xl rounded-3xl p-6 sm:p-8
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
              <h1 className="text-3xl sm:text-5xl font-bold text-slate-900 dark:text-white">
                Phone Numbers
              </h1>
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
              className="flex items-center gap-2 px-6 py-3 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white
                       admin-muted hover:bg-gray-100 dark:hover:bg-slate-600/50 border admin-border 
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

        {/* Stats Grid - Clean Premium Style */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
          <motion.div 
            variants={itemVariants}
            className="admin-card border admin-border 
                     rounded-2xl p-8 hover:shadow-[0_8px_24px_rgba(0,0,0,0.3)] transition-all duration-300">
            <div className="flex items-center justify-between mb-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 
                           flex items-center justify-center shadow-lg shadow-blue-500/25">
                <Phone className="w-7 h-7 text-white" />
              </div>
              <TrendingUp className="w-5 h-5 text-blue-400" />
            </div>
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-2">
              Total Phone Numbers
            </p>
            <p className="text-3xl font-bold text-slate-900 dark:text-white">
              {dids.length}
            </p>
            <p className="text-xs text-slate-500 mt-2">
              Active DIDs in inventory
            </p>
          </motion.div>

          <motion.div 
            variants={itemVariants}
            className="admin-card border admin-border 
                     rounded-2xl p-8 hover:shadow-[0_8px_24px_rgba(0,0,0,0.3)] transition-all duration-300">
            <div className="flex items-center justify-between mb-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 
                           flex items-center justify-center shadow-lg shadow-emerald-500/25">
                <DollarSign className="w-7 h-7 text-white" />
              </div>
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            </div>
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-2">
              Monthly Cost
            </p>
            <p className="text-3xl font-bold text-slate-900 dark:text-white">
              ${dids.reduce((sum, did) => sum + (did.monthly_cost || 0), 0).toFixed(2)}
            </p>
            <p className="text-xs text-slate-500 mt-2">
              Recurring phone charges
            </p>
          </motion.div>
        </div>
      </motion.div>

      {/* Phone Numbers Content */}
      <motion.div 
        variants={itemVariants}
        className="admin-card backdrop-blur-xl rounded-3xl
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)] transition-all duration-300"
      >
        <div className="p-6 sm:p-8">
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
                      className="w-full pl-12 pr-4 py-3 bg-white dark:bg-slate-700/50 
                               border admin-border rounded-xl text-slate-800 dark:text-white
                               focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/50 
                               placeholder-slate-400 transition-all duration-200"
                    />
                  </div>
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`flex items-center gap-2 px-4 py-3 rounded-xl transition-all duration-200 font-medium ${showFilters ? 'bg-indigo-600 text-white' : 'admin-muted hover:bg-gray-100 dark:hover:bg-slate-600/50 border admin-border text-slate-800 dark:text-slate-300'}`}
                  >
                    <Filter className="w-4 h-4" />
                    Filters
                  </button>
                </div>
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
                    <div className="admin-muted border admin-border rounded-2xl p-6">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Number Type</label>
                          <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            className="w-full px-4 py-3 bg-white dark:bg-slate-800/50 border admin-border rounded-xl text-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/50"
                          >
                            <option value="all">All Types</option>
                            <option value="local">Local</option>
                            <option value="toll_free">Toll-Free</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Status</label>
                          <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="w-full px-4 py-3 bg-white dark:bg-slate-800/50 border admin-border rounded-xl text-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/50"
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
                            className="w-full px-4 py-3 text-slate-800 dark:text-slate-300 bg-white dark:bg-slate-800/50 hover:bg-gray-100 dark:hover:bg-slate-700/50 border admin-border rounded-xl transition-all duration-200 font-medium"
                          >
                            Clear Filters
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Phone Numbers Table with Improved Styling */}
              <div className="overflow-x-auto rounded-xl border admin-border">
                <table className="w-full">
                  <thead className="bg-gradient-to-r from-slate-700/50 to-slate-700/30 border-b border-slate-600/50">
                    <tr>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-400">
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4" />
                          Phone Number
                        </div>
                      </th>
                      <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4" />
                          Area Code
                        </div>
                      </th>
                      <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        Type
                      </th>
                      <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        <div className="flex items-center gap-2">
                          <DollarSign className="w-4 h-4" />
                          Monthly Cost
                        </div>
                      </th>
                      <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        Status
                      </th>
                      <th className="px-8 py-6 text-left text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-600/30">
                    {showSkeletonRows ? (
                      Array.from({ length: 5 }).map((_, index) => (
                        <tr key={`skeleton-${index}`} className="animate-pulse">
                          <td className="px-8 py-6">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-slate-700/50" />
                              <div className="h-4 w-32 bg-slate-700/50 rounded" />
                            </div>
                          </td>
                          <td className="px-8 py-6">
                            <div className="h-4 w-12 bg-slate-700/50 rounded" />
                          </td>
                          <td className="px-8 py-6">
                            <div className="h-6 w-20 bg-slate-700/50 rounded-full" />
                          </td>
                          <td className="px-8 py-6">
                            <div className="h-4 w-16 bg-slate-700/50 rounded" />
                          </td>
                          <td className="px-8 py-6">
                            <div className="h-6 w-16 bg-slate-700/50 rounded-full" />
                          </td>
                          <td className="px-8 py-6">
                            <div className="h-8 w-8 bg-slate-700/50 rounded" />
                          </td>
                        </tr>
                      ))
                    ) : filteredDids.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-16">
                          <div className="w-20 h-20 bg-slate-700/50 rounded-3xl flex items-center justify-center mx-auto mb-6">
                            <Phone className="w-10 h-10 text-slate-400" />
                          </div>
                          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-3">No phone numbers found</h3>
                          <p className="text-slate-600 dark:text-slate-400 mb-6">Purchase your first phone number to get started</p>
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
                        </td>
                      </tr>
                    ) : (
                      filteredDids.map((did, index) => {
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
                                <span className="text-sm font-semibold text-slate-900 dark:text-white font-mono">
                                  {formatPhoneNumber(did.phone_number || '')}
                                </span>
                              </div>
                            </td>
                            <td className="px-8 py-6 text-sm text-slate-700 dark:text-slate-300">
                              {did.area_code}
                            </td>
                            <td className="px-8 py-6">
                              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold 
                                             bg-blue-500/20 text-blue-300 border border-blue-400/50 capitalize">
                                {(did.type || '').replace('_', ' ')}
                              </span>
                            </td>
                            <td className="px-8 py-6 text-sm font-semibold text-slate-900 dark:text-white">
                              ${(did.monthly_cost || 0).toFixed(2)}
                            </td>
                            <td className="px-8 py-6">
                              <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${getStatusColor(did.status)}`}>
                                {did.status === 'in-use' ? '● In Use' : did.status}
                              </span>
                            </td>
                            <td className="px-8 py-6">
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleReleaseDID(did.id)}
                                  className="p-2 text-slate-400 hover:text-red-400 transition-colors"
                                  title="Delete phone number"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </motion.tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
          </div>
        </div>
      </motion.div>

      {/* Modals */}
      <SearchNumbersModal
        isOpen={showSearchModal}
        organizationId={organization?.id || ''}
        onClose={handleModalClose}
        onPurchase={handlePurchaseNumber}
        onPurchaseComplete={handlePurchaseComplete}
        billingModel={organization?.billing_model}
      />
    </motion.div>
  );
}