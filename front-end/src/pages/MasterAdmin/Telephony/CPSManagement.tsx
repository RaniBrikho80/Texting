import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Zap, Building2, Search, Edit, Save, X, CheckCircle, 
  AlertTriangle, DollarSign, History, RefreshCw, ExternalLink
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
    cps_billing_enabled: true,
    change_reason: ''
  });
  const [saving, setSaving] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [selectedOrgName, setSelectedOrgName] = useState('');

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
      cps_billing_enabled: org.cps_billing_enabled !== false,
      change_reason: ''
    });
  };

  const cancelEditing = () => {
    setEditingOrg(null);
    setEditForm({
      twilio_cps_limit: 1,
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
          <a
            href="https://console.twilio.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg flex items-center gap-2 transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            Open Twilio Console
          </a>
          <button
            onClick={fetchOrganizations}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg flex items-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-amber-200 text-sm">
            <strong>Important:</strong> After updating CPS limits here, you must also update the limit in the 
            Twilio Console for each sub-account. Go to <strong>Voice → Settings → General</strong> in the Twilio 
            Console for each organization's sub-account.
          </p>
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
                        step="1"
                        value={editForm.twilio_cps_limit}
                        onChange={(e) => setEditForm(prev => ({ 
                          ...prev, 
                          twilio_cps_limit: Math.max(1, Math.min(100, parseInt(e.target.value) || 1))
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
                            onClick={() => startEditing(org)}
                            className="p-2 bg-orange-600/30 hover:bg-orange-600/50 text-orange-400 rounded transition-colors"
                            title="Edit CPS Limit"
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

        {filteredOrgs.length === 0 && (
          <div className="text-center py-8 text-slate-400">
            {searchTerm ? 'No organizations match your search' : 'No organizations found'}
          </div>
        )}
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
    </div>
  );
};

export default CPSManagement;
