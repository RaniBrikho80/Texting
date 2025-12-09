import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Zap, Building2, Search, Edit, Save, X, CheckCircle, 
  AlertTriangle, DollarSign, History, RefreshCw, Download, Upload
} from 'lucide-react';

interface Organization {
  id: string;
  name: string;
  twilio_cps_limit: number;
  cps_verified_with_twilio: boolean;
  cps_billing_enabled: boolean;
  cps_last_updated_at: string | null;
  autodialer_dial_rate: number;
  autodialer_is_active: boolean;
  autodialer_max_concurrent_calls: number;
  cps_tier: {
    id: number;
    description: string;
    monthly_rate_cents: number;
  } | null;
}

interface PricingTier {
  id: number;
  min_cps: number;
  max_cps: number;
  monthly_rate_cents: number;
  description: string;
  is_active: boolean;
}

interface AuditLog {
  id: number;
  previous_cps: number;
  new_cps: number;
  change_reason: string;
  verified_with_twilio: boolean;
  created_at: string;
}

const CPSManagement: React.FC = () => {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [pricingTiers, setPricingTiers] = useState<PricingTier[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingOrg, setEditingOrg] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    twilio_cps_limit: 1,
    cps_verified_with_twilio: false,
    cps_billing_enabled: true,
    change_reason: ''
  });
  const [saving, setSaving] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [selectedOrgName, setSelectedOrgName] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncingOrg, setSyncingOrg] = useState<string | null>(null);
  const [pushingOrg, setPushingOrg] = useState<string | null>(null);
  const [showPushModal, setShowPushModal] = useState(false);
  const [pushForm, setPushForm] = useState({ orgId: '', orgName: '', cps_limit: 1, reason: '' });

  useEffect(() => {
    fetchOrganizations();
  }, []);

  const fetchOrganizations = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch('/api/v1/master-admin/cps/organizations', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (response.ok) {
        const data = await response.json();
        setOrganizations(data.organizations || []);
        setPricingTiers(data.pricing_tiers || []);
      }
    } catch (error) {
      console.error('Error fetching CPS data:', error);
    } finally {
      setLoading(false);
    }
  };

  const startEditing = (org: Organization) => {
    setEditingOrg(org.id);
    setEditForm({
      twilio_cps_limit: org.twilio_cps_limit || 1,
      cps_verified_with_twilio: org.cps_verified_with_twilio || false,
      cps_billing_enabled: org.cps_billing_enabled !== false,
      change_reason: ''
    });
  };

  const cancelEditing = () => {
    setEditingOrg(null);
    setEditForm({
      twilio_cps_limit: 1,
      cps_verified_with_twilio: false,
      cps_billing_enabled: true,
      change_reason: ''
    });
  };

  const saveChanges = async (orgId: string) => {
    setSaving(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`/api/v1/master-admin/cps/organizations/${orgId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(editForm)
      });
      
      if (response.ok) {
        await fetchOrganizations();
        cancelEditing();
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to update CPS settings');
      }
    } catch (error) {
      console.error('Error saving CPS settings:', error);
      alert('Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const viewAuditLog = async (org: Organization) => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`/api/v1/master-admin/cps/organizations/${org.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (response.ok) {
        const data = await response.json();
        setAuditLogs(data.audit_log || []);
        setSelectedOrgName(org.name);
        setShowAuditModal(true);
      }
    } catch (error) {
      console.error('Error fetching audit log:', error);
    }
  };

  const syncAllFromTwilio = async () => {
    setSyncing(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch('/api/v1/master-admin/cps/sync-all-from-twilio', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (response.ok) {
        const data = await response.json();
        alert(`Synced ${data.results.synced} of ${data.results.total} organizations from Twilio`);
        await fetchOrganizations();
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to sync from Twilio');
      }
    } catch (error) {
      console.error('Error syncing from Twilio:', error);
      alert('Failed to sync from Twilio');
    } finally {
      setSyncing(false);
    }
  };

  const syncOrgFromTwilio = async (orgId: string) => {
    setSyncingOrg(orgId);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`/api/v1/master-admin/cps/organizations/${orgId}/sync-from-twilio`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (response.ok) {
        await fetchOrganizations();
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to sync from Twilio');
      }
    } catch (error) {
      console.error('Error syncing org from Twilio:', error);
      alert('Failed to sync from Twilio');
    } finally {
      setSyncingOrg(null);
    }
  };

  const openPushModal = (org: Organization) => {
    setPushForm({
      orgId: org.id,
      orgName: org.name,
      cps_limit: org.twilio_cps_limit || 1,
      reason: ''
    });
    setShowPushModal(true);
  };

  const pushCpsToTwilio = async () => {
    setPushingOrg(pushForm.orgId);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`/api/v1/master-admin/cps/organizations/${pushForm.orgId}/push-cps-to-twilio`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          cps_limit: pushForm.cps_limit,
          reason: pushForm.reason
        })
      });
      
      if (response.ok) {
        alert('CPS limit pushed to Twilio successfully');
        setShowPushModal(false);
        await fetchOrganizations();
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to push to Twilio');
      }
    } catch (error) {
      console.error('Error pushing to Twilio:', error);
      alert('Failed to push to Twilio');
    } finally {
      setPushingOrg(null);
    }
  };

  const formatCurrency = (cents: number) => {
    return `$${(cents / 100).toFixed(2)}`;
  };

  const filteredOrgs = organizations.filter(org =>
    org.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 text-orange-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Zap className="w-7 h-7 text-orange-500" />
            CPS Management
          </h1>
          <p className="text-slate-400 mt-1">
            Configure calls-per-second limits for each organization's Twilio sub-account
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={syncAllFromTwilio}
            disabled={syncing}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:opacity-50 text-white rounded-lg flex items-center gap-2 transition-colors"
          >
            {syncing ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            {syncing ? 'Syncing...' : 'Sync All from Twilio'}
          </button>
          <button
            onClick={fetchOrganizations}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg flex items-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700 p-4">
        <div className="flex items-center gap-2">
          <Search className="w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search organizations..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 bg-transparent border-none text-white placeholder-slate-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {pricingTiers.filter(t => t.is_active).map(tier => (
          <div key={tier.id} className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">
                {tier.min_cps === tier.max_cps ? `${tier.min_cps} CPS` : `${tier.min_cps}-${tier.max_cps} CPS`}
              </span>
              <span className="text-orange-500 font-bold">
                {formatCurrency(tier.monthly_rate_cents)}/mo
              </span>
            </div>
            <p className="text-xs text-slate-400">{tier.description}</p>
          </div>
        ))}
      </div>

      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-700">
              <th className="text-left px-4 py-3 text-sm font-medium text-slate-400">Organization</th>
              <th className="text-center px-4 py-3 text-sm font-medium text-slate-400">CPS Limit</th>
              <th className="text-center px-4 py-3 text-sm font-medium text-slate-400">Verified</th>
              <th className="text-center px-4 py-3 text-sm font-medium text-slate-400">Billing</th>
              <th className="text-center px-4 py-3 text-sm font-medium text-slate-400">Monthly Rate</th>
              <th className="text-center px-4 py-3 text-sm font-medium text-slate-400">Autodialer</th>
              <th className="text-right px-4 py-3 text-sm font-medium text-slate-400">Actions</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {filteredOrgs.map(org => (
                <motion.tr
                  key={org.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Building2 className="w-5 h-5 text-slate-400" />
                      <span className="text-white font-medium">{org.name}</span>
                    </div>
                  </td>
                  <td className="text-center px-4 py-3">
                    {editingOrg === org.id ? (
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={editForm.twilio_cps_limit}
                        onChange={(e) => setEditForm(prev => ({ 
                          ...prev, 
                          twilio_cps_limit: parseInt(e.target.value) || 1 
                        }))}
                        className="w-20 px-2 py-1 bg-slate-700 border border-slate-600 rounded text-white text-center"
                      />
                    ) : (
                      <span className="text-orange-500 font-bold text-lg">
                        {org.twilio_cps_limit || 1}
                      </span>
                    )}
                  </td>
                  <td className="text-center px-4 py-3">
                    {editingOrg === org.id ? (
                      <label className="flex items-center justify-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editForm.cps_verified_with_twilio}
                          onChange={(e) => setEditForm(prev => ({ 
                            ...prev, 
                            cps_verified_with_twilio: e.target.checked 
                          }))}
                          className="w-4 h-4 rounded border-slate-600 bg-slate-700 text-orange-500 focus:ring-orange-500"
                        />
                      </label>
                    ) : org.cps_verified_with_twilio ? (
                      <CheckCircle className="w-5 h-5 text-green-500 mx-auto" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-yellow-500 mx-auto" />
                    )}
                  </td>
                  <td className="text-center px-4 py-3">
                    {editingOrg === org.id ? (
                      <label className="flex items-center justify-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editForm.cps_billing_enabled}
                          onChange={(e) => setEditForm(prev => ({ 
                            ...prev, 
                            cps_billing_enabled: e.target.checked 
                          }))}
                          className="w-4 h-4 rounded border-slate-600 bg-slate-700 text-orange-500 focus:ring-orange-500"
                        />
                      </label>
                    ) : org.cps_billing_enabled !== false ? (
                      <DollarSign className="w-5 h-5 text-green-500 mx-auto" />
                    ) : (
                      <span className="text-slate-500 text-xs">Disabled</span>
                    )}
                  </td>
                  <td className="text-center px-4 py-3">
                    {org.cps_tier ? (
                      <span className="text-white font-medium">
                        {formatCurrency(org.cps_tier.monthly_rate_cents)}
                      </span>
                    ) : (
                      <span className="text-slate-500">-</span>
                    )}
                  </td>
                  <td className="text-center px-4 py-3">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      org.autodialer_is_active 
                        ? 'bg-green-500/20 text-green-400' 
                        : 'bg-slate-600/50 text-slate-400'
                    }`}>
                      {org.autodialer_is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="text-right px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      {editingOrg === org.id ? (
                        <>
                          <input
                            type="text"
                            placeholder="Change reason..."
                            value={editForm.change_reason}
                            onChange={(e) => setEditForm(prev => ({ 
                              ...prev, 
                              change_reason: e.target.value 
                            }))}
                            className="w-32 px-2 py-1 bg-slate-700 border border-slate-600 rounded text-white text-sm"
                          />
                          <button
                            onClick={() => saveChanges(org.id)}
                            disabled={saving}
                            className="p-2 bg-green-500/20 hover:bg-green-500/30 text-green-400 rounded transition-colors"
                          >
                            <Save className="w-4 h-4" />
                          </button>
                          <button
                            onClick={cancelEditing}
                            className="p-2 bg-slate-600/50 hover:bg-slate-600 text-slate-300 rounded transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => syncOrgFromTwilio(org.id)}
                            disabled={syncingOrg === org.id}
                            className="p-2 bg-blue-600/30 hover:bg-blue-600/50 text-blue-400 rounded transition-colors disabled:opacity-50"
                            title="Sync from Twilio"
                          >
                            {syncingOrg === org.id ? (
                              <RefreshCw className="w-4 h-4 animate-spin" />
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            onClick={() => openPushModal(org)}
                            className="p-2 bg-orange-600/30 hover:bg-orange-600/50 text-orange-400 rounded transition-colors"
                            title="Push CPS to Twilio"
                          >
                            <Upload className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => startEditing(org)}
                            className="p-2 bg-slate-600/50 hover:bg-slate-600 text-slate-300 rounded transition-colors"
                            title="Edit CPS"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => viewAuditLog(org)}
                            className="p-2 bg-slate-600/50 hover:bg-slate-600 text-slate-300 rounded transition-colors"
                            title="View History"
                          >
                            <History className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {showAuditModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
            onClick={() => setShowAuditModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-slate-800 rounded-xl border border-slate-700 p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-orange-500" />
                  CPS History - {selectedOrgName}
                </h2>
                <button
                  onClick={() => setShowAuditModal(false)}
                  className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>

              {auditLogs.length === 0 ? (
                <p className="text-slate-400 text-center py-8">No CPS changes recorded</p>
              ) : (
                <div className="space-y-3">
                  {auditLogs.map(log => (
                    <div key={log.id} className="bg-slate-700/50 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400">{log.previous_cps || 'N/A'}</span>
                          <span className="text-slate-500">→</span>
                          <span className="text-orange-500 font-bold">{log.new_cps}</span>
                          <span className="text-slate-400">CPS</span>
                        </div>
                        <span className="text-xs text-slate-500">
                          {new Date(log.created_at).toLocaleDateString()} {new Date(log.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      {log.change_reason && (
                        <p className="text-sm text-slate-300">{log.change_reason}</p>
                      )}
                      {log.verified_with_twilio && (
                        <span className="inline-flex items-center gap-1 text-xs text-green-400 mt-2">
                          <CheckCircle className="w-3 h-3" />
                          Verified with Twilio
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPushModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
            onClick={() => setShowPushModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-slate-800 rounded-xl border border-slate-700 p-6 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Upload className="w-5 h-5 text-orange-500" />
                  Push CPS to Twilio
                </h2>
                <button
                  onClick={() => setShowPushModal(false)}
                  className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="text-slate-400 text-sm mb-1">Organization</p>
                  <p className="text-white font-medium">{pushForm.orgName}</p>
                </div>

                <div>
                  <label className="block text-slate-400 text-sm mb-2">CPS Limit (1-100)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={pushForm.cps_limit}
                    onChange={(e) => setPushForm(prev => ({ 
                      ...prev, 
                      cps_limit: parseInt(e.target.value) || 1 
                    }))}
                    className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 text-sm mb-2">Reason (optional)</label>
                  <input
                    type="text"
                    placeholder="Why are you changing this?"
                    value={pushForm.reason}
                    onChange={(e) => setPushForm(prev => ({ 
                      ...prev, 
                      reason: e.target.value 
                    }))}
                    className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white"
                  />
                </div>

                <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                  <p className="text-amber-400 text-sm flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    This will update the CPS limit directly on the Twilio sub-account. Make sure Twilio has approved this limit increase.
                  </p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => setShowPushModal(false)}
                    className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={pushCpsToTwilio}
                    disabled={pushingOrg === pushForm.orgId}
                    className="flex-1 px-4 py-2 bg-orange-500 hover:bg-orange-400 disabled:bg-orange-800 disabled:opacity-50 text-white rounded-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    {pushingOrg === pushForm.orgId ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        Pushing...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        Push to Twilio
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CPSManagement;
