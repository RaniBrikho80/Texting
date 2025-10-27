import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Phone, 
  Search, 
  Filter, 
  RefreshCw, 
  ArrowRight, 
  Trash2,
  Building2,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  Check
} from 'lucide-react';

interface DID {
  phoneNumber: string;
  friendlyName: string;
  sid: string;
  accountSid: string;
  organizationId: string | null;
  organizationName: string;
  capabilities: {
    voice: boolean;
    sms: boolean;
    mms: boolean;
  };
  dateCreated: string;
  dateUpdated: string;
}

interface Organization {
  id: string;
  name: string;
}

export default function DIDManager() {
  const [dids, setDids] = useState<DID[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOrg, setSelectedOrg] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({
    totalDIDs: 0,
    masterAccountDIDs: 0,
    subAccountDIDs: 0,
    organizationCount: 0
  });

  // Move DID modal state
  const [moveDIDModal, setMoveDIDModal] = useState<{
    isOpen: boolean;
    did: DID | null;
  }>({ isOpen: false, did: null });
  const [moveTargetOrg, setMoveTargetOrg] = useState<string>('');
  const [moveLoading, setMoveLoading] = useState(false);

  // Release DID modal state
  const [releaseDIDModal, setReleaseDIDModal] = useState<{
    isOpen: boolean;
    did: DID | null;
  }>({ isOpen: false, did: null });
  const [releaseLoading, setReleaseLoading] = useState(false);

  useEffect(() => {
    fetchDIDs();
    fetchOrganizations();
  }, [page, searchTerm, selectedOrg]);

  const fetchDIDs = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '50'
      });

      if (searchTerm) params.append('search', searchTerm);
      if (selectedOrg) params.append('organizationId', selectedOrg);

      const response = await fetch(`/api/v1/admin/dids?${params}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data.dids && data.pagination && data.summary) {
        setDids(data.dids);
        setTotalPages(data.pagination.totalPages);
        setSummary(data.summary);
      } else {
        console.error('Invalid response structure:', data);
        setDids([]);
        setTotalPages(1);
      }
    } catch (error) {
      console.error('Error fetching DIDs:', error);
      setDids([]);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  };

  const fetchOrganizations = async () => {
    try {
      const response = await fetch('/api/v1/admin/master-organizations?limit=1000', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'Content-Type': 'application/json'
        }
      });
      const data = await response.json();
      const orgs = data.organizations || [];
      setOrganizations([
        { id: 'master', name: 'Master Account' },
        ...orgs.map((org: any) => ({ id: org.id, name: org.name }))
      ]);
    } catch (error) {
      console.error('Error fetching organizations:', error);
    }
  };

  const handleMoveDID = async () => {
    if (!moveDIDModal.did || !moveTargetOrg) return;

    try {
      setMoveLoading(true);
      const response = await fetch('/api/v1/admin/dids/move', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          phoneNumberSid: moveDIDModal.did.sid,
          fromOrgId: moveDIDModal.did.organizationId || 'master',
          toOrgId: moveTargetOrg
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to move DID');
      }

      setMoveDIDModal({ isOpen: false, did: null });
      setMoveTargetOrg('');
      fetchDIDs();
    } catch (error: any) {
      console.error('Error moving DID:', error);
      alert(`Failed to move DID: ${error.message}`);
    } finally {
      setMoveLoading(false);
    }
  };

  const handleReleaseDID = async () => {
    if (!releaseDIDModal.did) return;

    try {
      setReleaseLoading(true);
      const response = await fetch('/api/v1/admin/dids/release', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          phoneNumberSid: releaseDIDModal.did.sid,
          organizationId: releaseDIDModal.did.organizationId || 'master'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to release DID');
      }

      setReleaseDIDModal({ isOpen: false, did: null });
      fetchDIDs();
    } catch (error: any) {
      console.error('Error releasing DID:', error);
      alert(`Failed to release DID: ${error.message}`);
    } finally {
      setReleaseLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg">
              <Phone className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-bold text-white">DID Management</h1>
              <p className="text-slate-400 mt-1">Manage phone numbers across all Twilio accounts</p>
            </div>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
            <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 backdrop-blur">
              <div className="text-slate-400 text-sm font-medium mb-1">Total DIDs</div>
              <div className="text-2xl font-bold text-white">{summary.totalDIDs}</div>
            </div>
            <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 backdrop-blur">
              <div className="text-slate-400 text-sm font-medium mb-1">Master Account</div>
              <div className="text-2xl font-bold text-blue-400">{summary.masterAccountDIDs}</div>
            </div>
            <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 backdrop-blur">
              <div className="text-slate-400 text-sm font-medium mb-1">Sub-Accounts</div>
              <div className="text-2xl font-bold text-purple-400">{summary.subAccountDIDs}</div>
            </div>
            <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 backdrop-blur">
              <div className="text-slate-400 text-sm font-medium mb-1">Organizations</div>
              <div className="text-2xl font-bold text-emerald-400">{summary.organizationCount}</div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 backdrop-blur mb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Search phone numbers..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-700/50 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            {/* Organization Filter */}
            <div className="relative">
              <Building2 className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
              <select
                value={selectedOrg}
                onChange={(e) => {
                  setSelectedOrg(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-700/50 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500 transition-colors appearance-none cursor-pointer"
              >
                <option value="">All Organizations</option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Refresh Button */}
            <button
              onClick={fetchDIDs}
              disabled={loading}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 text-white rounded-lg transition-colors"
            >
              <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl backdrop-blur overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-700/30 border-b border-slate-700/50">
                <tr>
                  <th className="px-6 py-4 text-left text-sm font-bold text-slate-200 uppercase tracking-wider">
                    Phone Number
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-slate-200 uppercase tracking-wider">
                    Friendly Name
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-slate-200 uppercase tracking-wider">
                    Organization
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-slate-200 uppercase tracking-wider">
                    Capabilities
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-bold text-slate-200 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/30">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                      <div className="flex justify-center">
                        <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
                      </div>
                    </td>
                  </tr>
                ) : dids.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                      <Phone className="w-12 h-12 mx-auto mb-3 text-slate-600" />
                      <p>No DIDs found</p>
                    </td>
                  </tr>
                ) : (
                  dids.map((did) => (
                    <motion.tr
                      key={did.sid}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="hover:bg-slate-700/20 transition-colors"
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-white font-medium">
                        {did.phoneNumber}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-slate-300">
                        {did.friendlyName || '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${
                          did.organizationId === null
                            ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                            : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                        }`}>
                          {did.organizationName}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <div className="flex gap-2">
                          {did.capabilities.voice && (
                            <span className="px-2 py-1 bg-emerald-500/20 text-emerald-300 rounded text-xs">Voice</span>
                          )}
                          {did.capabilities.sms && (
                            <span className="px-2 py-1 bg-blue-500/20 text-blue-300 rounded text-xs">SMS</span>
                          )}
                          {did.capabilities.mms && (
                            <span className="px-2 py-1 bg-purple-500/20 text-purple-300 rounded text-xs">MMS</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setMoveDIDModal({ isOpen: true, did })}
                            className="p-2 text-blue-400 hover:text-blue-300 hover:bg-blue-500/20 rounded-lg transition-all"
                            title="Move DID"
                          >
                            <ArrowRight className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => setReleaseDIDModal({ isOpen: true, did })}
                            className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded-lg transition-all"
                            title="Release DID"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-6 py-4 border-t border-slate-700/50 bg-slate-800/20">
              <div className="flex items-center justify-between">
                <div className="text-sm text-slate-400">
                  Page {page} of {totalPages}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Move DID Modal */}
      <AnimatePresence>
        {moveDIDModal.isOpen && moveDIDModal.did && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setMoveDIDModal({ isOpen: false, did: null })}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800 border border-slate-700 rounded-2xl p-6 max-w-md w-full shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-white">Move DID</h3>
                <button
                  onClick={() => setMoveDIDModal({ isOpen: false, did: null })}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mb-6">
                <div className="bg-slate-700/30 border border-slate-600/30 rounded-lg p-4 mb-4">
                  <div className="text-sm text-slate-400 mb-1">Phone Number</div>
                  <div className="text-lg font-semibold text-white">{moveDIDModal.did.phoneNumber}</div>
                  <div className="text-sm text-slate-400 mt-2">Current: {moveDIDModal.did.organizationName}</div>
                </div>

                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Move to Organization
                </label>
                <select
                  value={moveTargetOrg}
                  onChange={(e) => setMoveTargetOrg(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-700/50 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500 transition-colors"
                >
                  <option value="">Select organization...</option>
                  {organizations
                    .filter(org => org.id !== (moveDIDModal.did?.organizationId || 'master'))
                    .map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setMoveDIDModal({ isOpen: false, did: null })}
                  className="flex-1 px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleMoveDID}
                  disabled={!moveTargetOrg || moveLoading}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 text-white rounded-lg transition-colors"
                >
                  {moveLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Moving...
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      Move DID
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Release DID Modal */}
      <AnimatePresence>
        {releaseDIDModal.isOpen && releaseDIDModal.did && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setReleaseDIDModal({ isOpen: false, did: null })}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800 border border-slate-700 rounded-2xl p-6 max-w-md w-full shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-red-500/20 rounded-lg">
                    <AlertTriangle className="w-6 h-6 text-red-400" />
                  </div>
                  <h3 className="text-xl font-bold text-white">Release DID</h3>
                </div>
                <button
                  onClick={() => setReleaseDIDModal({ isOpen: false, did: null })}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mb-6">
                <p className="text-slate-300 mb-4">
                  Are you sure you want to release this phone number? This action cannot be undone.
                </p>
                <div className="bg-slate-700/30 border border-slate-600/30 rounded-lg p-4">
                  <div className="text-sm text-slate-400 mb-1">Phone Number</div>
                  <div className="text-lg font-semibold text-white">{releaseDIDModal.did.phoneNumber}</div>
                  <div className="text-sm text-slate-400 mt-2">Organization: {releaseDIDModal.did.organizationName}</div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setReleaseDIDModal({ isOpen: false, did: null })}
                  className="flex-1 px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleReleaseDID}
                  disabled={releaseLoading}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-slate-700 text-white rounded-lg transition-colors"
                >
                  {releaseLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Releasing...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Release DID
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
}
