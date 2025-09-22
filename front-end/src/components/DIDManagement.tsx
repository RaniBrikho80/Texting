import React, { useState, useEffect } from 'react';
import { Phone, Search, Plus, Trash2, Eye, MoreVertical, Filter, Download } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { DID, BillingBalance, BillingTransaction, AvailableNumber, CoverageAnalysis, AutoRechargeSettings } from '../types';
import { formatPhoneNumber } from '../utils/format';
import { SearchNumbersModal } from './SearchNumbersModal';
import AddFundsModal from './AddFundsModal';
import { AutoRechargeModal } from './AutoRechargeModal';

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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': 
      case 'in-use':
        return 'status-pill-active';
      case 'inactive': 
        return 'status-pill-inactive';
      default: 
        return 'status-pill-inactive';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-400 text-sm">Loading phone numbers...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Section - Match Call History */}
      <div>
        {/* Title and Stats Row */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/20 to-purple-600/20 
                           flex items-center justify-center">
                <Phone className="w-5 h-5 text-purple-400" />
              </div>
              <span className="flowing-gradient">Phone Numbers</span>
            </h1>
            <p className="text-gray-400 text-sm mt-1 ml-14">
              {organization?.name} • DID Inventory & Management
            </p>
          </div>

          {/* Inline Stats - Match Call History */}
          <div className="flex items-center gap-3">
            <div className="did-stat-card">
              <div className="did-stat-label">TOTAL DIDs</div>
              <div className="did-stat-value did-stat-value-purple">{dids.length}</div>
            </div>
            <div className="did-stat-card">
              <div className="did-stat-label">MONTHLY</div>
              <div className="did-stat-value did-stat-value-green">
                ${dids.reduce((sum, did) => sum + (did.monthly_cost || 0), 0).toFixed(2)}
              </div>
            </div>
            <div className="did-stat-card">
              <div className="did-stat-label">BALANCE</div>
              <div className="did-stat-value did-stat-value-green">
                ${(balance?.current_balance || 0).toFixed(2)}
              </div>
            </div>
            <div className="did-stat-card">
              <div className="did-stat-label">COVERAGE</div>
              <div className="did-stat-value did-stat-value-purple">
                {(coverage?.coverage_percentage ?? 0).toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        {/* Search Bar and Actions - Match Call History */}
        <div className="flex items-center gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by number or area code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-gray-800/50 border border-gray-700/50 rounded-lg 
                       text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50 
                       transition-colors text-sm"
            />
          </div>

          <button 
            onClick={() => setShowFilters(!showFilters)}
            className={`px-4 py-2.5 rounded-lg flex items-center gap-2 text-sm font-medium transition-all
                      ${showFilters 
                        ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' 
                        : 'bg-gray-800/50 text-gray-400 border border-gray-700/50 hover:text-white hover:bg-gray-800/70'}`}
          >
            <Filter className="w-4 h-4" />
            Filters
            {(typeFilter !== 'all' || statusFilter !== 'all') && (
              <span className="ml-1 px-1.5 py-0.5 bg-purple-500/30 text-purple-300 rounded text-xs">
                {[typeFilter !== 'all' && typeFilter, statusFilter !== 'all' && statusFilter].filter(Boolean).length}
              </span>
            )}
          </button>

          <button 
            onClick={() => setShowSearchModal(true)}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Purchase Numbers
          </button>

          <button 
            className="btn-secondary flex items-center gap-2"
            onClick={() => {/* Export logic */}}
          >
            <Download className="w-4 h-4" />
            Export
          </button>
        </div>

        {/* Filters Panel */}
        {showFilters && (
          <div className="mt-4 p-4 bg-gray-800/30 border border-gray-700/50 rounded-lg">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-2">Type</label>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-800/50 border border-gray-700/50 rounded-lg 
                           text-white text-sm focus:outline-none focus:border-purple-500/50"
                >
                  <option value="all">All Types</option>
                  <option value="local">Local</option>
                  <option value="toll_free">Toll-Free</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-2">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-800/50 border border-gray-700/50 rounded-lg 
                           text-white text-sm focus:outline-none focus:border-purple-500/50"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="in-use">In Use</option>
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
                  className="w-full py-2 text-gray-400 hover:text-white transition-colors text-sm"
                >
                  Clear Filters
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tabs - Simple underline style */}
      <div className="border-b border-gray-800">
        <nav className="flex gap-6">
          <button
            onClick={() => setActiveTab('dids')}
            className={`pb-3 px-1 text-sm font-medium transition-colors relative ${
              activeTab === 'dids'
                ? 'text-white'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4" />
              PHONE NUMBERS
            </div>
            {activeTab === 'dids' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-500"></div>
            )}
          </button>
          <button
            onClick={() => setActiveTab('coverage')}
            className={`pb-3 px-1 text-sm font-medium transition-colors relative ${
              activeTab === 'coverage'
                ? 'text-white'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            COVERAGE ANALYSIS
            {activeTab === 'coverage' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-500"></div>
            )}
          </button>
        </nav>
      </div>

      {/* Table Content - Match Call History exactly */}
      {activeTab === 'dids' && (
        <div>
          {filteredDids.length === 0 ? (
            <div className="text-center py-16">
              <div className="w-16 h-16 bg-gray-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Phone className="w-8 h-8 text-gray-600" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">No phone numbers found</h3>
              <p className="text-gray-400 text-sm mb-6">Purchase your first phone number to get started</p>
              <button
                onClick={() => setShowSearchModal(true)}
                className="btn-primary inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Purchase Numbers
              </button>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="did-table-header">
                  <th className="px-4 py-3 text-left">
                    <div className="flex items-center gap-2 text-xs font-medium text-gray-400 uppercase">
                      <Phone className="w-3.5 h-3.5" />
                      PHONE NUMBER
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left">
                    <div className="text-xs font-medium text-gray-400 uppercase">
                      AREA CODE
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left">
                    <div className="text-xs font-medium text-gray-400 uppercase">
                      TYPE
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left">
                    <div className="text-xs font-medium text-gray-400 uppercase">
                      MONTHLY COST
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left">
                    <div className="text-xs font-medium text-gray-400 uppercase">
                      STATUS
                    </div>
                  </th>
                  <th className="px-4 py-3 text-left">
                    <div className="text-xs font-medium text-gray-400 uppercase">
                      ACTIONS
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredDids.map((did) => (
                  <tr key={did.id} className="did-table-row border-b border-gray-800/50">
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center">
                          <Phone className="w-4 h-4 text-purple-400" />
                        </div>
                        <span className="text-sm text-white font-medium">
                          {formatPhoneNumber(did.phone_number || '')}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm text-gray-400">
                        {did.area_code}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm text-gray-400 capitalize">
                        {(did.type || '').replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm font-semibold text-purple-400">
                        ${(did.monthly_cost || 0).toFixed(2)}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`status-pill ${getStatusColor(did.status)}`}>
                        {did.status === 'in-use' && '⚡ '}
                        {did.status}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-1">
                        <button
                          className="p-1.5 text-gray-400 hover:text-white transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleReleaseDID(did.id)}
                          className="p-1.5 text-gray-400 hover:text-red-400 transition-colors"
                          title="Release Number"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          className="p-1.5 text-gray-400 hover:text-white transition-colors"
                          title="More Options"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Coverage Analysis Tab */}
      {activeTab === 'coverage' && coverage && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <div className="did-stat-card">
              <div className="did-stat-label">Coverage Percentage</div>
              <div className="did-stat-value did-stat-value-purple">
                {coverage.coverage_percentage.toFixed(1)}%
              </div>
            </div>
            <div className="did-stat-card">
              <div className="did-stat-label">Total Area Codes</div>
              <div className="did-stat-value did-stat-value-green">
                {coverage.total_area_codes}
              </div>
            </div>
            <div className="did-stat-card">
              <div className="did-stat-label">Covered States</div>
              <div className="did-stat-value did-stat-value-purple">
                {coverage.covered_states}
              </div>
            </div>
          </div>
        </div>
      )}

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