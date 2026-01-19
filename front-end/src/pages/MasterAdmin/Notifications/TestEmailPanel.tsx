import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Mail, Send, CheckCircle, XCircle, Loader2, AlertTriangle,
  Building2, Search, X, Square, CheckSquare, Bell, Users, UserCheck, RefreshCw
} from 'lucide-react';

interface NotificationType {
  id: string;
  name: string;
  description: string;
}

interface Organization {
  id: string;
  name: string;
}

interface OrgRole {
  id: string;
  name: string;
}

interface OrgUser {
  id: string;
  email: string;
  fullName: string;
  roleId: string;
  roleName: string;
}

interface SendResult {
  notificationType: string;
  typeName: string;
  recipientEmail: string;
  success: boolean;
  error?: string;
  simulated?: boolean;
}

type RecipientMode = 'all' | 'roles' | 'custom';
type TargetMode = 'direct' | 'organization';

const TestEmailPanel: React.FC = () => {
  const [notificationTypes, setNotificationTypes] = useState<NotificationType[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [orgRoles, setOrgRoles] = useState<OrgRole[]>([]);
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [recipientMode, setRecipientMode] = useState<RecipientMode>('all');
  const [customEmail, setCustomEmail] = useState('');
  const [directEmail, setDirectEmail] = useState('');
  const [targetMode, setTargetMode] = useState<TargetMode>('direct');
  const [typeSearchTerm, setTypeSearchTerm] = useState('');
  const [orgSearchTerm, setOrgSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingTypes, setLoadingTypes] = useState(false);
  const [loadingOrgs, setLoadingOrgs] = useState(false);
  const [loadingOrgDetails, setLoadingOrgDetails] = useState(false);
  const [results, setResults] = useState<SendResult[]>([]);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [backfillLoading, setBackfillLoading] = useState(false);
  const [backfillResult, setBackfillResult] = useState<{ success: boolean; message: string; orgsUpdated?: number } | null>(null);

  useEffect(() => {
    fetchNotificationTypes();
    fetchOrganizations();
  }, []);

  useEffect(() => {
    if (selectedOrgId) {
      fetchOrgRecipients(selectedOrgId);
    } else {
      setOrgRoles([]);
      setOrgUsers([]);
      setSelectedRoles([]);
    }
  }, [selectedOrgId]);

  const getToken = () => localStorage.getItem('jwt_token') || localStorage.getItem('token');

  const fetchNotificationTypes = async () => {
    setLoadingTypes(true);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/test-email/types`, {
        headers: {
          'Authorization': `Bearer ${getToken()}`,
          'Content-Type': 'application/json'
        }
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setNotificationTypes(data.notificationTypes);
        }
      } else {
        console.error('Failed to fetch notification types:', response.status);
      }
    } catch (error) {
      console.error('Failed to fetch notification types:', error);
    } finally {
      setLoadingTypes(false);
    }
  };

  const fetchOrganizations = async () => {
    setLoadingOrgs(true);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/test-email/organizations`, {
        headers: {
          'Authorization': `Bearer ${getToken()}`,
          'Content-Type': 'application/json'
        }
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setOrganizations(data.organizations || []);
        }
      }
    } catch (error) {
      console.error('Failed to fetch organizations:', error);
    } finally {
      setLoadingOrgs(false);
    }
  };

  const fetchOrgRecipients = async (orgId: string) => {
    setLoadingOrgDetails(true);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/test-email/org/${orgId}/recipients`, {
        headers: {
          'Authorization': `Bearer ${getToken()}`,
          'Content-Type': 'application/json'
        }
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setOrgRoles(data.roles || []);
          setOrgUsers(data.users || []);
        }
      }
    } catch (error) {
      console.error('Failed to fetch org recipients:', error);
    } finally {
      setLoadingOrgDetails(false);
    }
  };

  const toggleType = (typeId: string) => {
    setSelectedTypes(prev =>
      prev.includes(typeId) ? prev.filter(id => id !== typeId) : [...prev, typeId]
    );
  };

  const toggleRole = (roleId: string) => {
    setSelectedRoles(prev =>
      prev.includes(roleId) ? prev.filter(id => id !== roleId) : [...prev, roleId]
    );
  };

  const selectAllTypes = () => setSelectedTypes(filteredTypes.map(t => t.id));
  const deselectAllTypes = () => setSelectedTypes([]);
  const selectAllRoles = () => setSelectedRoles(orgRoles.map(r => r.id));
  const deselectAllRoles = () => setSelectedRoles([]);

  const getRecipientCount = () => {
    if (targetMode === 'direct') return directEmail ? 1 : 0;
    if (recipientMode === 'custom') return customEmail ? 1 : 0;
    if (recipientMode === 'all') return orgUsers.length;
    if (recipientMode === 'roles') {
      return orgUsers.filter(u => selectedRoles.includes(u.roleId)).length;
    }
    return 0;
  };

  const sendTestEmails = async () => {
    if (selectedTypes.length === 0) {
      setMessage({ type: 'error', text: 'Please select at least one notification type' });
      return;
    }

    if (targetMode === 'direct') {
      if (!directEmail) {
        setMessage({ type: 'error', text: 'Please enter an email address' });
        return;
      }
      await sendDirectEmail();
    } else {
      if (!selectedOrgId) {
        setMessage({ type: 'error', text: 'Please select an organization' });
        return;
      }

      if (recipientMode === 'roles' && selectedRoles.length === 0) {
        setMessage({ type: 'error', text: 'Please select at least one role' });
        return;
      }

      if (recipientMode === 'custom' && !customEmail) {
        setMessage({ type: 'error', text: 'Please enter a recipient email' });
        return;
      }
      await sendOrgEmail();
    }
  };

  const sendDirectEmail = async () => {
    setLoading(true);
    setMessage(null);
    setResults([]);

    try {
      const sendResults: SendResult[] = [];
      
      for (const typeId of selectedTypes) {
        const validType = notificationTypes.find(t => t.id === typeId);
        if (!validType) continue;

        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/test-email/send`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${getToken()}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            recipientEmail: directEmail,
            notificationType: typeId
          })
        });

        const data = await response.json();

        sendResults.push({
          notificationType: typeId,
          typeName: validType.name,
          recipientEmail: directEmail,
          success: response.ok && data.success,
          error: data.error,
          simulated: data.simulated
        });
      }

      setResults(sendResults);
      const successCount = sendResults.filter(r => r.success).length;
      setMessage({
        type: successCount > 0 ? 'success' : 'error',
        text: `Sent ${successCount} of ${sendResults.length} test emails to ${directEmail}`
      });
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to send test emails' });
    } finally {
      setLoading(false);
    }
  };

  const sendOrgEmail = async () => {
    setLoading(true);
    setMessage(null);
    setResults([]);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/test-email/send-to-org`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${getToken()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          organizationId: selectedOrgId,
          notificationTypes: selectedTypes,
          recipientMode,
          roleIds: recipientMode === 'roles' ? selectedRoles : undefined,
          customEmail: recipientMode === 'custom' ? customEmail : undefined
        })
      });

      const data = await response.json();

      if (response.ok) {
        setResults(data.results || []);
        setMessage({
          type: data.success ? 'success' : 'error',
          text: data.message || `Sent ${data.summary?.successful || 0} of ${data.summary?.total || 0} test emails`
        });
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to send test emails' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to send test emails' });
    } finally {
      setLoading(false);
    }
  };

  const runBackfillDefaultRecipients = async () => {
    setBackfillLoading(true);
    setBackfillResult(null);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/backfill-default-recipients`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${getToken()}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();

      if (response.ok && data.success) {
        const orgsUpdated = data.results?.filter((r: { updated: boolean }) => r.updated)?.length || 0;
        setBackfillResult({
          success: true,
          message: `Backfill completed successfully. ${orgsUpdated} organization(s) updated.`,
          orgsUpdated
        });
      } else {
        setBackfillResult({
          success: false,
          message: data.error || data.details || 'Failed to run backfill'
        });
      }
    } catch (error) {
      setBackfillResult({
        success: false,
        message: 'Failed to connect to the server'
      });
    } finally {
      setBackfillLoading(false);
    }
  };

  const filteredTypes = notificationTypes.filter(type =>
    type.name.toLowerCase().includes(typeSearchTerm.toLowerCase()) ||
    type.description.toLowerCase().includes(typeSearchTerm.toLowerCase())
  );

  const filteredOrgs = organizations.filter(org =>
    org.name.toLowerCase().includes(orgSearchTerm.toLowerCase())
  );

  const selectedOrg = organizations.find(o => o.id === selectedOrgId);
  const totalEmails = selectedTypes.length * getRecipientCount();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center">
            <Mail className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-white">Test Email Notifications</h1>
            <p className="text-slate-400 mt-1">Send test emails to organization recipients</p>
          </div>
        </div>

        {message && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mb-6 p-4 rounded-xl flex items-center gap-3 ${
              message.type === 'success'
                ? 'bg-emerald-500/10 border border-emerald-500/50'
                : 'bg-red-500/10 border border-red-500/50'
            }`}
          >
            {message.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            ) : (
              <XCircle className="w-5 h-5 text-red-400" />
            )}
            <span className={message.type === 'success' ? 'text-emerald-300' : 'text-red-300'}>
              {message.text}
            </span>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/50 rounded-xl p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <Bell className="w-5 h-5 text-blue-400" />
                Notification Types
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={selectAllTypes}
                  className="px-3 py-1.5 text-sm bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 rounded-lg transition-colors"
                >
                  Select All
                </button>
                <button
                  onClick={deselectAllTypes}
                  className="px-3 py-1.5 text-sm bg-slate-600/50 hover:bg-slate-600/70 text-slate-300 rounded-lg transition-colors"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={typeSearchTerm}
                onChange={(e) => setTypeSearchTerm(e.target.value)}
                placeholder="Search notification types..."
                className="w-full pl-10 pr-10 py-2.5 bg-slate-700/50 border border-slate-600/50 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
              {typeSearchTerm && (
                <button
                  onClick={() => setTypeSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-2">
              {loadingTypes ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 text-blue-400 animate-spin" />
                </div>
              ) : filteredTypes.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-4">No notification types found</p>
              ) : (
                filteredTypes.map((type) => {
                  const isSelected = selectedTypes.includes(type.id);
                  return (
                    <div
                      key={type.id}
                      onClick={() => toggleType(type.id)}
                      className={`p-3 rounded-lg border cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-blue-500/20 border-blue-500/50'
                          : 'bg-slate-700/30 border-slate-600/30 hover:bg-slate-700/50 hover:border-slate-500/50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 mt-0.5">
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5 text-blue-400" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-500" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className={`font-medium text-sm ${isSelected ? 'text-blue-300' : 'text-white'}`}>
                            {type.name}
                          </h4>
                          <p className="text-xs text-slate-400 mt-0.5">{type.description}</p>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-slate-600/50">
              <p className="text-sm text-slate-400">
                <span className="text-blue-400 font-medium">{selectedTypes.length}</span> of {notificationTypes.length} selected
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/50 rounded-xl p-6"
          >
            <h3 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
              <Users className="w-5 h-5 text-purple-400" />
              Target Recipients
            </h3>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <button
                onClick={() => setTargetMode('direct')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  targetMode === 'direct'
                    ? 'bg-purple-500/20 border-purple-500/50'
                    : 'bg-slate-700/30 border-slate-600/30 hover:bg-slate-700/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Mail className={`w-4 h-4 ${targetMode === 'direct' ? 'text-purple-400' : 'text-slate-400'}`} />
                  <span className={`font-medium text-sm ${targetMode === 'direct' ? 'text-purple-300' : 'text-white'}`}>
                    Direct Email
                  </span>
                </div>
                <p className="text-xs text-slate-400">Send to a specific email</p>
              </button>

              <button
                onClick={() => setTargetMode('organization')}
                className={`p-3 rounded-lg border text-left transition-all ${
                  targetMode === 'organization'
                    ? 'bg-purple-500/20 border-purple-500/50'
                    : 'bg-slate-700/30 border-slate-600/30 hover:bg-slate-700/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Building2 className={`w-4 h-4 ${targetMode === 'organization' ? 'text-purple-400' : 'text-slate-400'}`} />
                  <span className={`font-medium text-sm ${targetMode === 'organization' ? 'text-purple-300' : 'text-white'}`}>
                    Organization
                  </span>
                </div>
                <p className="text-xs text-slate-400">Send to org users or roles</p>
              </button>
            </div>

            {targetMode === 'direct' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-slate-300 mb-2">Email Address</label>
                  <input
                    type="email"
                    value={directEmail}
                    onChange={(e) => setDirectEmail(e.target.value)}
                    placeholder="Enter recipient email..."
                    className="w-full px-4 py-2.5 bg-slate-700/50 border border-slate-600/50 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                  />
                </div>
                {directEmail && (
                  <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-3">
                    <p className="text-sm text-purple-300">
                      Will send to: <strong>{directEmail}</strong>
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="relative mb-4">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={orgSearchTerm}
                    onChange={(e) => setOrgSearchTerm(e.target.value)}
                    placeholder="Search organizations..."
                    className="w-full pl-10 pr-10 py-2.5 bg-slate-700/50 border border-slate-600/50 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                  />
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-2 mb-4">
                  {loadingOrgs ? (
                    <div className="flex items-center justify-center py-4">
                      <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
                    </div>
                  ) : filteredOrgs.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-4">No organizations found</p>
                  ) : (
                    filteredOrgs.slice(0, 20).map((org) => {
                      const isSelected = selectedOrgId === org.id;
                      return (
                        <div
                          key={org.id}
                          onClick={() => setSelectedOrgId(isSelected ? '' : org.id)}
                          className={`p-3 rounded-lg border cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-purple-500/20 border-purple-500/50'
                              : 'bg-slate-700/30 border-slate-600/30 hover:bg-slate-700/50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            {isSelected ? (
                              <CheckSquare className="w-5 h-5 text-purple-400" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-500" />
                            )}
                            <span className={`text-sm ${isSelected ? 'text-purple-300' : 'text-white'}`}>
                              {org.name}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                  {filteredOrgs.length > 20 && (
                    <p className="text-xs text-slate-500 text-center pt-2">
                      Showing 20 of {filteredOrgs.length} - use search to find more
                    </p>
                  )}
                </div>

                {selectedOrg && (
                  <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-3">
                    <p className="text-sm text-purple-300">
                      Selected: <strong>{selectedOrg.name}</strong>
                    </p>
                    {loadingOrgDetails ? (
                      <p className="text-xs text-purple-200/60 mt-1">Loading recipients...</p>
                    ) : (
                      <p className="text-xs text-purple-200/60 mt-1">
                        {orgUsers.length} users, {orgRoles.length} roles
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </motion.div>
        </div>

        {targetMode === 'organization' && selectedOrgId && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/50 rounded-xl p-6 mb-6"
          >
            <h3 className="text-lg font-semibold text-white flex items-center gap-2 mb-4">
              <Users className="w-5 h-5 text-green-400" />
              Recipients
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <button
                onClick={() => setRecipientMode('all')}
                className={`p-4 rounded-lg border text-left transition-all ${
                  recipientMode === 'all'
                    ? 'bg-green-500/20 border-green-500/50'
                    : 'bg-slate-700/30 border-slate-600/30 hover:bg-slate-700/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <Users className={`w-5 h-5 ${recipientMode === 'all' ? 'text-green-400' : 'text-slate-400'}`} />
                  <span className={`font-medium ${recipientMode === 'all' ? 'text-green-300' : 'text-white'}`}>
                    All Users
                  </span>
                </div>
                <p className="text-xs text-slate-400">Send to all {orgUsers.length} users in the organization</p>
              </button>

              <button
                onClick={() => setRecipientMode('roles')}
                className={`p-4 rounded-lg border text-left transition-all ${
                  recipientMode === 'roles'
                    ? 'bg-green-500/20 border-green-500/50'
                    : 'bg-slate-700/30 border-slate-600/30 hover:bg-slate-700/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <UserCheck className={`w-5 h-5 ${recipientMode === 'roles' ? 'text-green-400' : 'text-slate-400'}`} />
                  <span className={`font-medium ${recipientMode === 'roles' ? 'text-green-300' : 'text-white'}`}>
                    By Role
                  </span>
                </div>
                <p className="text-xs text-slate-400">Send to users with specific roles</p>
              </button>

              <button
                onClick={() => setRecipientMode('custom')}
                className={`p-4 rounded-lg border text-left transition-all ${
                  recipientMode === 'custom'
                    ? 'bg-green-500/20 border-green-500/50'
                    : 'bg-slate-700/30 border-slate-600/30 hover:bg-slate-700/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <Mail className={`w-5 h-5 ${recipientMode === 'custom' ? 'text-green-400' : 'text-slate-400'}`} />
                  <span className={`font-medium ${recipientMode === 'custom' ? 'text-green-300' : 'text-white'}`}>
                    Custom Email
                  </span>
                </div>
                <p className="text-xs text-slate-400">Send to a specific email address</p>
              </button>
            </div>

            {recipientMode === 'roles' && (
              <div className="mt-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm text-slate-300">Select roles:</p>
                  <div className="flex gap-2">
                    <button
                      onClick={selectAllRoles}
                      className="px-2 py-1 text-xs bg-green-500/20 text-green-300 rounded"
                    >
                      All
                    </button>
                    <button
                      onClick={deselectAllRoles}
                      className="px-2 py-1 text-xs bg-slate-600/50 text-slate-300 rounded"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {orgRoles.map(role => {
                    const isSelected = selectedRoles.includes(role.id);
                    const userCount = orgUsers.filter(u => u.roleId === role.id).length;
                    return (
                      <button
                        key={role.id}
                        onClick={() => toggleRole(role.id)}
                        className={`px-3 py-2 rounded-lg border text-sm transition-all ${
                          isSelected
                            ? 'bg-green-500/20 border-green-500/50 text-green-300'
                            : 'bg-slate-700/30 border-slate-600/30 text-slate-300 hover:bg-slate-700/50'
                        }`}
                      >
                        {role.name} ({userCount})
                      </button>
                    );
                  })}
                  {orgRoles.length === 0 && (
                    <p className="text-sm text-slate-400">No roles found for this organization</p>
                  )}
                </div>
              </div>
            )}

            {recipientMode === 'custom' && (
              <div className="mt-4">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Recipient Email
                </label>
                <input
                  type="email"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  placeholder="Enter email address..."
                  className="w-full max-w-md px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-green-500/50"
                />
              </div>
            )}
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/50 rounded-xl p-6 mb-6"
        >
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <p className="text-sm text-slate-400">
                Ready to send <span className="text-white font-medium">{totalEmails}</span> test email{totalEmails !== 1 ? 's' : ''}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {selectedTypes.length} notification type{selectedTypes.length !== 1 ? 's' : ''} × {getRecipientCount()} recipient{getRecipientCount() !== 1 ? 's' : ''}
              </p>
            </div>
            
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={sendTestEmails}
              disabled={loading || selectedTypes.length === 0 || getRecipientCount() === 0}
              className="py-3 px-8 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 rounded-xl text-white font-medium flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed transition-all min-w-[200px]"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  Send Test Emails
                </>
              )}
            </motion.button>
          </div>
        </motion.div>

        {results.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/50 rounded-xl p-6 mb-6"
          >
            <h3 className="text-lg font-semibold text-white mb-4">Results</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {results.map((result, index) => (
                <div
                  key={index}
                  className={`p-3 rounded-lg flex items-center justify-between ${
                    result.success
                      ? 'bg-emerald-500/10 border border-emerald-500/30'
                      : 'bg-red-500/10 border border-red-500/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {result.success ? (
                      <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                    )}
                    <div className="min-w-0">
                      <span className={`text-sm block truncate ${result.success ? 'text-emerald-300' : 'text-red-300'}`}>
                        {result.typeName}
                      </span>
                      <span className="text-xs text-slate-400">{result.recipientEmail}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {result.simulated && (
                      <span className="text-xs text-amber-400 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Simulated
                      </span>
                    )}
                    {result.error && (
                      <span className="text-xs text-red-400">{result.error}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="font-medium text-amber-300">Testing Notes</h4>
              <p className="text-sm text-amber-200/70 mt-1">
                Test emails are prefixed with [TEST] to distinguish them from real notifications.
                If emails show as "Simulated", the SendGrid API key may not be configured correctly.
                Emails will use real organization data to preview how notifications will appear.
              </p>
            </div>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="mt-6 bg-slate-800/60 backdrop-blur-xl border border-slate-700/50 rounded-xl p-6"
        >
          <div className="flex items-center gap-4 mb-4">
            <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-amber-600 rounded-lg flex items-center justify-center">
              <RefreshCw className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">Backfill Default Recipients</h3>
              <p className="text-sm text-slate-400">Add Organization Admins as default recipients for all organizations</p>
            </div>
          </div>

          <p className="text-sm text-slate-300 mb-4">
            This will scan all active organizations and add the Organization Admin role as a default recipient for any notification settings that don't have recipients configured.
          </p>

          {backfillResult && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mb-4 p-4 rounded-lg flex items-center gap-3 ${
                backfillResult.success
                  ? 'bg-emerald-500/10 border border-emerald-500/50'
                  : 'bg-red-500/10 border border-red-500/50'
              }`}
            >
              {backfillResult.success ? (
                <CheckCircle className="w-5 h-5 text-emerald-400" />
              ) : (
                <XCircle className="w-5 h-5 text-red-400" />
              )}
              <span className={backfillResult.success ? 'text-emerald-300' : 'text-red-300'}>
                {backfillResult.message}
              </span>
            </motion.div>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={runBackfillDefaultRecipients}
            disabled={backfillLoading}
            className="py-3 px-6 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 rounded-xl text-white font-medium flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {backfillLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Running Backfill...
              </>
            ) : (
              <>
                <RefreshCw className="w-5 h-5" />
                Run Backfill
              </>
            )}
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
};

export default TestEmailPanel;
