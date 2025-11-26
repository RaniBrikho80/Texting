import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Phone, 
  Search, 
  RefreshCw, 
  ArrowRight, 
  Trash2,
  Building2,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  CheckSquare,
  Square,
  RotateCcw,
  CheckCircle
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

  // Bulk selection state
  const [selectedDIDs, setSelectedDIDs] = useState<Set<string>>(new Set());

  // Single DID modal states
  const [moveDIDModal, setMoveDIDModal] = useState<{
    isOpen: boolean;
    did: DID | null;
  }>({ isOpen: false, did: null });
  const [moveTargetOrg, setMoveTargetOrg] = useState<string>('');
  const [moveLoading, setMoveLoading] = useState(false);

  const [releaseDIDModal, setReleaseDIDModal] = useState<{
    isOpen: boolean;
    did: DID | null;
  }>({ isOpen: false, did: null });
  const [releaseLoading, setReleaseLoading] = useState(false);

  // Bulk operation modal states
  const [bulkMoveModal, setBulkMoveModal] = useState(false);
  const [bulkMoveTargetOrg, setBulkMoveTargetOrg] = useState<string>('');
  const [bulkMoveLoading, setBulkMoveLoading] = useState(false);

  const [bulkReleaseModal, setBulkReleaseModal] = useState(false);
  const [bulkReleaseLoading, setBulkReleaseLoading] = useState(false);

  // Reset limits modal states
  const [resetLimitsModal, setResetLimitsModal] = useState(false);
  const [resetLimitsLoading, setResetLimitsLoading] = useState(false);
  const [resetLimitsResult, setResetLimitsResult] = useState<{
    success: boolean;
    message: string;
    details?: {
      organizationName: string;
      recordsCleared: number;
      callsReset: number;
      didsAvailable: number;
      date?: string;
    };
  } | null>(null);

  // DID usage stats
  const [usageStats, setUsageStats] = useState<{
    organization: { id: string; name: string; dailyLimit: number; limitEnabled: boolean } | null;
    summary: { totalDIDs: number; availableDIDs: number; exhaustedDIDs: number; totalCallsToday: number; date: string } | null;
  }>({ organization: null, summary: null });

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
        setSelectedDIDs(new Set()); // Clear selection when new data loads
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

  const handleSelectAll = () => {
    if (selectedDIDs.size === dids.length) {
      setSelectedDIDs(new Set());
    } else {
      setSelectedDIDs(new Set(dids.map(did => did.sid)));
    }
  };

  const handleToggleSelect = (sid: string) => {
    const newSelected = new Set(selectedDIDs);
    if (newSelected.has(sid)) {
      newSelected.delete(sid);
    } else {
      newSelected.add(sid);
    }
    setSelectedDIDs(newSelected);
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

  const handleBulkMove = async () => {
    if (selectedDIDs.size === 0 || !bulkMoveTargetOrg) return;

    try {
      setBulkMoveLoading(true);
      const response = await fetch('/api/v1/admin/dids/bulk-move', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          phoneNumberSids: Array.from(selectedDIDs),
          toOrgId: bulkMoveTargetOrg
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to bulk move DIDs');
      }

      alert(`Bulk move completed:\n✓ ${data.successful} successful\n✗ ${data.failed} failed`);
      setBulkMoveModal(false);
      setBulkMoveTargetOrg('');
      setSelectedDIDs(new Set());
      fetchDIDs();
    } catch (error: any) {
      console.error('Error bulk moving DIDs:', error);
      alert(`Failed to bulk move DIDs: ${error.message}`);
    } finally {
      setBulkMoveLoading(false);
    }
  };

  const handleBulkRelease = async () => {
    if (selectedDIDs.size === 0) return;

    try {
      setBulkReleaseLoading(true);
      const response = await fetch('/api/v1/admin/dids/bulk-release', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          phoneNumberSids: Array.from(selectedDIDs)
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to bulk release DIDs');
      }

      alert(`Bulk release completed:\n✓ ${data.successful} successful\n✗ ${data.failed} failed`);
      setBulkReleaseModal(false);
      setSelectedDIDs(new Set());
      fetchDIDs();
    } catch (error: any) {
      console.error('Error bulk releasing DIDs:', error);
      alert(`Failed to bulk release DIDs: ${error.message}`);
    } finally {
      setBulkReleaseLoading(false);
    }
  };

  const fetchDIDUsageStats = async (orgId: string) => {
    if (!orgId || orgId === 'master') {
      setUsageStats({ organization: null, summary: null });
      return;
    }

    try {
      const response = await fetch(`/api/v1/admin/dids/usage/${orgId}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        console.error('Failed to fetch DID usage stats');
        return;
      }

      const data = await response.json();
      setUsageStats({
        organization: data.organization,
        summary: data.summary
      });
    } catch (error) {
      console.error('Error fetching DID usage stats:', error);
    }
  };

  const handleResetLimits = async () => {
    if (!selectedOrg || selectedOrg === 'master') return;

    try {
      setResetLimitsLoading(true);
      setResetLimitsResult(null);

      const response = await fetch('/api/v1/admin/dids/reset-limits', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          organizationId: selectedOrg
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to reset DID limits');
      }

      setResetLimitsResult({
        success: true,
        message: data.message,
        details: data.details
      });

      // Refresh usage stats after reset
      await fetchDIDUsageStats(selectedOrg);
    } catch (error: any) {
      console.error('Error resetting DID limits:', error);
      setResetLimitsResult({
        success: false,
        message: error.message || 'Failed to reset DID limits'
      });
    } finally {
      setResetLimitsLoading(false);
    }
  };

  // Fetch usage stats when organization changes
  useEffect(() => {
    if (selectedOrg && selectedOrg !== 'master') {
      fetchDIDUsageStats(selectedOrg);
    } else {
      setUsageStats({ organization: null, summary: null });
    }
  }, [selectedOrg]);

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

          {/* DID Usage Stats - Only shown when an organization is selected */}
          {selectedOrg && selectedOrg !== 'master' && usageStats.summary && (
            <div className="mt-6 bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/30 rounded-xl p-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-500/20 rounded-lg">
                    <Phone className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white">DID Usage Limits</h3>
                    <p className="text-sm text-slate-400">{usageStats.organization?.name} - {usageStats.summary.date}</p>
                  </div>
                </div>
                <button
                  onClick={() => setResetLimitsModal(true)}
                  disabled={resetLimitsLoading}
                  className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                >
                  <RotateCcw className={`w-4 h-4 ${resetLimitsLoading ? 'animate-spin' : ''}`} />
                  Reset Limits
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-slate-800/50 rounded-lg p-3">
                  <div className="text-slate-400 text-xs mb-1">Total DIDs</div>
                  <div className="text-xl font-bold text-white">{usageStats.summary.totalDIDs}</div>
                </div>
                <div className="bg-slate-800/50 rounded-lg p-3">
                  <div className="text-slate-400 text-xs mb-1">Available</div>
                  <div className="text-xl font-bold text-emerald-400">{usageStats.summary.availableDIDs}</div>
                </div>
                <div className="bg-slate-800/50 rounded-lg p-3">
                  <div className="text-slate-400 text-xs mb-1">Exhausted</div>
                  <div className="text-xl font-bold text-red-400">{usageStats.summary.exhaustedDIDs}</div>
                </div>
                <div className="bg-slate-800/50 rounded-lg p-3">
                  <div className="text-slate-400 text-xs mb-1">Calls Today</div>
                  <div className="text-xl font-bold text-blue-400">{usageStats.summary.totalCallsToday}</div>
                </div>
              </div>
              {usageStats.summary.exhaustedDIDs > 0 && (
                <div className="mt-3 flex items-center gap-2 text-amber-400 text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{usageStats.summary.exhaustedDIDs} DID(s) have reached their daily limit of {usageStats.organization?.dailyLimit} calls</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Filters & Bulk Actions */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 backdrop-blur mb-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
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
                {organizations.map(org => (
                  <option key={org.id} value={org.id}>{org.name}</option>
                ))}
              </select>
            </div>

            {/* Refresh Button */}
            <button
              onClick={fetchDIDs}
              disabled={loading}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {/* Bulk Actions Bar */}
          {selectedDIDs.size > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-700">
              <div className="flex items-center justify-between">
                <div className="text-white font-medium">
                  {selectedDIDs.size} {selectedDIDs.size === 1 ? 'DID' : 'DIDs'} selected
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setBulkMoveModal(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors"
                  >
                    <ArrowRight className="w-4 h-4" />
                    Bulk Move
                  </button>
                  <button
                    onClick={() => setBulkReleaseModal(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Bulk Release
                  </button>
                  <button
                    onClick={() => setSelectedDIDs(new Set())}
                    className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors"
                  >
                    Clear Selection
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* DIDs Table */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl backdrop-blur overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-800/80 border-b border-slate-700">
                <tr>
                  <th className="px-4 py-3 text-left">
                    <button
                      onClick={handleSelectAll}
                      className="text-slate-400 hover:text-white transition-colors"
                    >
                      {selectedDIDs.size === dids.length && dids.length > 0 ? (
                        <CheckSquare className="w-5 h-5" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Phone Number
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Friendly Name
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Organization
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Capabilities
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/50">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                      <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
                      Loading DIDs...
                    </td>
                  </tr>
                ) : dids.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      <Phone className="w-12 h-12 mx-auto mb-3 text-slate-600" />
                      <p className="text-slate-400 text-lg">No DIDs found</p>
                      <p className="text-slate-500 text-sm mt-1">Try adjusting your search filters</p>
                    </td>
                  </tr>
                ) : (
                  dids.map((did) => (
                    <tr key={did.sid} className="hover:bg-slate-700/30 transition-colors">
                      <td className="px-4 py-3">
                        <button
                          onClick={() => handleToggleSelect(did.sid)}
                          className="text-slate-400 hover:text-white transition-colors"
                        >
                          {selectedDIDs.has(did.sid) ? (
                            <CheckSquare className="w-5 h-5 text-blue-500" />
                          ) : (
                            <Square className="w-5 h-5" />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-white font-mono">{did.phoneNumber}</td>
                      <td className="px-4 py-3 text-slate-300">{did.friendlyName || '-'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          did.organizationId === null
                            ? 'bg-blue-500/20 text-blue-400'
                            : 'bg-purple-500/20 text-purple-400'
                        }`}>
                          {did.organizationName}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          {did.capabilities.voice && (
                            <span className="px-2 py-0.5 bg-green-500/20 text-green-400 text-xs rounded">
                              Voice
                            </span>
                          )}
                          {did.capabilities.sms && (
                            <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 text-xs rounded">
                              SMS
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex gap-2 justify-end">
                          <button
                            onClick={() => {
                              setMoveDIDModal({ isOpen: true, did });
                              setMoveTargetOrg('');
                            }}
                            className="p-2 text-blue-400 hover:bg-blue-500/20 rounded-lg transition-colors"
                            title="Move DID"
                          >
                            <ArrowRight className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setReleaseDIDModal({ isOpen: true, did })}
                            className="p-2 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors"
                            title="Release DID"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="border-t border-slate-700 px-4 py-3 flex items-center justify-between">
              <div className="text-sm text-slate-400">
                Page {page} of {totalPages}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="p-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page === totalPages}
                  className="p-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Single Move DID Modal */}
      <AnimatePresence>
        {moveDIDModal.isOpen && moveDIDModal.did && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => !moveLoading && setMoveDIDModal({ isOpen: false, did: null })}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800 rounded-xl p-6 max-w-md w-full border border-slate-700 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold text-white">Move Phone Number</h3>
                <button
                  onClick={() => !moveLoading && setMoveDIDModal({ isOpen: false, did: null })}
                  className="text-slate-400 hover:text-white transition-colors"
                  disabled={moveLoading}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">
                    Phone Number
                  </label>
                  <div className="text-white font-mono">{moveDIDModal.did.phoneNumber}</div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">
                    Current Organization
                  </label>
                  <div className="text-white">{moveDIDModal.did.organizationName}</div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">
                    Move to Organization
                  </label>
                  <select
                    value={moveTargetOrg}
                    onChange={(e) => setMoveTargetOrg(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
                    disabled={moveLoading}
                  >
                    <option value="">Select organization...</option>
                    {organizations
                      .filter(org => org.id !== (moveDIDModal.did?.organizationId || 'master'))
                      .map(org => (
                        <option key={org.id} value={org.id}>{org.name}</option>
                      ))}
                  </select>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={handleMoveDID}
                    disabled={!moveTargetOrg || moveLoading}
                    className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {moveLoading ? 'Moving...' : 'Move DID'}
                  </button>
                  <button
                    onClick={() => setMoveDIDModal({ isOpen: false, did: null })}
                    disabled={moveLoading}
                    className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Single Release DID Modal */}
      <AnimatePresence>
        {releaseDIDModal.isOpen && releaseDIDModal.did && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => !releaseLoading && setReleaseDIDModal({ isOpen: false, did: null })}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800 rounded-xl p-6 max-w-md w-full border border-slate-700 shadow-2xl"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-red-500/20 rounded-lg">
                  <AlertTriangle className="w-6 h-6 text-red-500" />
                </div>
                <h3 className="text-xl font-bold text-white">Release Phone Number</h3>
              </div>

              <div className="space-y-4">
                <p className="text-slate-300">
                  Are you sure you want to release this phone number? This action cannot be undone.
                </p>

                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                  <div className="text-sm font-medium text-red-400 mb-1">Phone Number</div>
                  <div className="text-white font-mono">{releaseDIDModal.did.phoneNumber}</div>
                  <div className="text-sm text-slate-400 mt-1">
                    Organization: {releaseDIDModal.did.organizationName}
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={handleReleaseDID}
                    disabled={releaseLoading}
                    className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {releaseLoading ? 'Releasing...' : 'Release DID'}
                  </button>
                  <button
                    onClick={() => setReleaseDIDModal({ isOpen: false, did: null })}
                    disabled={releaseLoading}
                    className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk Move Modal */}
      <AnimatePresence>
        {bulkMoveModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => !bulkMoveLoading && setBulkMoveModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800 rounded-xl p-6 max-w-md w-full border border-slate-700 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold text-white">Bulk Move DIDs</h3>
                <button
                  onClick={() => !bulkMoveLoading && setBulkMoveModal(false)}
                  className="text-slate-400 hover:text-white transition-colors"
                  disabled={bulkMoveLoading}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">
                    Selected DIDs
                  </label>
                  <div className="text-white font-bold text-2xl">{selectedDIDs.size}</div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">
                    Move to Organization
                  </label>
                  <select
                    value={bulkMoveTargetOrg}
                    onChange={(e) => setBulkMoveTargetOrg(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
                    disabled={bulkMoveLoading}
                  >
                    <option value="">Select organization...</option>
                    {organizations.map(org => (
                      <option key={org.id} value={org.id}>{org.name}</option>
                    ))}
                  </select>
                </div>

                <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3">
                  <p className="text-sm text-blue-300">
                    This will move {selectedDIDs.size} phone numbers to the selected organization.
                  </p>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={handleBulkMove}
                    disabled={!bulkMoveTargetOrg || bulkMoveLoading}
                    className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {bulkMoveLoading ? 'Moving...' : 'Move DIDs'}
                  </button>
                  <button
                    onClick={() => setBulkMoveModal(false)}
                    disabled={bulkMoveLoading}
                    className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk Release Modal */}
      <AnimatePresence>
        {bulkReleaseModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => !bulkReleaseLoading && setBulkReleaseModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800 rounded-xl p-6 max-w-md w-full border border-slate-700 shadow-2xl"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-red-500/20 rounded-lg">
                  <AlertTriangle className="w-6 h-6 text-red-500" />
                </div>
                <h3 className="text-xl font-bold text-white">Bulk Release DIDs</h3>
              </div>

              <div className="space-y-4">
                <p className="text-slate-300">
                  Are you sure you want to release {selectedDIDs.size} phone numbers? This action cannot be undone.
                </p>

                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                  <div className="text-sm font-medium text-red-400 mb-1">Selected DIDs</div>
                  <div className="text-white font-bold text-2xl">{selectedDIDs.size}</div>
                  <div className="text-sm text-red-300 mt-2">
                    ⚠️ These phone numbers will be permanently released from your Twilio accounts.
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={handleBulkRelease}
                    disabled={bulkReleaseLoading}
                    className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {bulkReleaseLoading ? 'Releasing...' : 'Release DIDs'}
                  </button>
                  <button
                    onClick={() => setBulkReleaseModal(false)}
                    disabled={bulkReleaseLoading}
                    className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reset DID Limits Modal */}
      <AnimatePresence>
        {resetLimitsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => !resetLimitsLoading && !resetLimitsResult && setResetLimitsModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800 rounded-xl p-6 max-w-md w-full border border-slate-700 shadow-2xl"
            >
              {resetLimitsResult ? (
                <>
                  <div className="flex items-center gap-3 mb-4">
                    <div className={`p-2 rounded-lg ${resetLimitsResult.success ? 'bg-emerald-500/20' : 'bg-red-500/20'}`}>
                      {resetLimitsResult.success ? (
                        <CheckCircle className="w-6 h-6 text-emerald-500" />
                      ) : (
                        <AlertTriangle className="w-6 h-6 text-red-500" />
                      )}
                    </div>
                    <h3 className="text-xl font-bold text-white">
                      {resetLimitsResult.success ? 'Limits Reset Successfully' : 'Reset Failed'}
                    </h3>
                  </div>

                  <div className="space-y-4">
                    <p className="text-slate-300">{resetLimitsResult.message}</p>

                    {resetLimitsResult.success && resetLimitsResult.details && (
                      <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4 space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-400">Organization:</span>
                          <span className="text-white font-medium">{resetLimitsResult.details.organizationName}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-400">Date:</span>
                          <span className="text-white font-medium">{resetLimitsResult.details.date || 'Today'}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-400">Records Cleared:</span>
                          <span className="text-white font-medium">{resetLimitsResult.details.recordsCleared}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-400">Calls Reset:</span>
                          <span className="text-white font-medium">{resetLimitsResult.details.callsReset}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-400">DIDs Available:</span>
                          <span className="text-emerald-400 font-medium">{resetLimitsResult.details.didsAvailable}</span>
                        </div>
                      </div>
                    )}

                    <button
                      onClick={() => {
                        setResetLimitsModal(false);
                        setResetLimitsResult(null);
                      }}
                      className="w-full px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors"
                    >
                      Close
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-amber-500/20 rounded-lg">
                      <RotateCcw className="w-6 h-6 text-amber-500" />
                    </div>
                    <h3 className="text-xl font-bold text-white">Reset DID Usage Limits</h3>
                  </div>

                  <div className="space-y-4">
                    <p className="text-slate-300">
                      This will reset all daily call limits for DIDs in <span className="font-semibold text-white">{usageStats.organization?.name || 'this organization'}</span>.
                    </p>

                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-4 space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Total DIDs:</span>
                        <span className="text-white font-medium">{usageStats.summary?.totalDIDs || 0}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Exhausted DIDs:</span>
                        <span className="text-red-400 font-medium">{usageStats.summary?.exhaustedDIDs || 0}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Calls Made Today:</span>
                        <span className="text-white font-medium">{usageStats.summary?.totalCallsToday || 0}</span>
                      </div>
                    </div>

                    <p className="text-sm text-slate-400">
                      After reset, all DIDs will be available for calling again with 0 calls counted.
                    </p>

                    <div className="flex gap-3 pt-4">
                      <button
                        onClick={handleResetLimits}
                        disabled={resetLimitsLoading}
                        className="flex-1 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                      >
                        {resetLimitsLoading ? (
                          <>
                            <RotateCcw className="w-4 h-4 animate-spin" />
                            Resetting...
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-4 h-4" />
                            Reset Limits
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => setResetLimitsModal(false)}
                        disabled={resetLimitsLoading}
                        className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
