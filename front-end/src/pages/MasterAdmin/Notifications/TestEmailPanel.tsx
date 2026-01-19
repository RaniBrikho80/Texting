import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Mail, Send, CheckCircle, XCircle, Loader2, AlertTriangle,
  Building2, Search, X, Square, CheckSquare, Bell
} from 'lucide-react';

interface NotificationType {
  id: string;
  name: string;
  description: string;
}

interface Organization {
  id: string;
  organization_name: string;
}

interface SendResult {
  notificationType: string;
  name: string;
  success: boolean;
  error?: string;
  simulated?: boolean;
}

const TestEmailPanel: React.FC = () => {
  const [notificationTypes, setNotificationTypes] = useState<NotificationType[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedOrgs, setSelectedOrgs] = useState<string[]>([]);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [typeSearchTerm, setTypeSearchTerm] = useState('');
  const [orgSearchTerm, setOrgSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingOrgs, setLoadingOrgs] = useState(false);
  const [results, setResults] = useState<SendResult[]>([]);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [useDefaultData, setUseDefaultData] = useState(true);

  useEffect(() => {
    fetchNotificationTypes();
    fetchOrganizations();
  }, []);

  const fetchNotificationTypes = async () => {
    try {
      const response = await fetch('/api/v1/staff-notifications/test-email/types', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token') || localStorage.getItem('jwt_token')}`
        }
      });
      const data = await response.json();
      if (data.success) {
        setNotificationTypes(data.notificationTypes);
      }
    } catch (error) {
      console.error('Failed to fetch notification types:', error);
    }
  };

  const fetchOrganizations = async () => {
    setLoadingOrgs(true);
    try {
      const token = localStorage.getItem('jwt_token') || localStorage.getItem('token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      if (response.ok) {
        const data = await response.json();
        setOrganizations(data.organizations || []);
      }
    } catch (error) {
      console.error('Failed to fetch organizations:', error);
    } finally {
      setLoadingOrgs(false);
    }
  };

  const toggleType = (typeId: string) => {
    setSelectedTypes(prev =>
      prev.includes(typeId) ? prev.filter(id => id !== typeId) : [...prev, typeId]
    );
  };

  const toggleOrg = (orgId: string) => {
    setSelectedOrgs(prev =>
      prev.includes(orgId) ? prev.filter(id => id !== orgId) : [...prev, orgId]
    );
  };

  const selectAllTypes = () => {
    setSelectedTypes(filteredTypes.map(t => t.id));
  };

  const deselectAllTypes = () => {
    setSelectedTypes([]);
  };

  const selectAllOrgs = () => {
    setSelectedOrgs(filteredOrgs.map(o => o.id));
  };

  const deselectAllOrgs = () => {
    setSelectedOrgs([]);
  };

  const sendSelectedTestEmails = async () => {
    if (selectedTypes.length === 0) {
      setMessage({ type: 'error', text: 'Please select at least one notification type' });
      return;
    }

    if (!useDefaultData && selectedOrgs.length === 0) {
      setMessage({ type: 'error', text: 'Please select at least one organization or use default test data' });
      return;
    }

    setLoading(true);
    setMessage(null);
    setResults([]);

    const allResults: SendResult[] = [];
    const token = localStorage.getItem('token') || localStorage.getItem('jwt_token');
    const orgsToUse = useDefaultData ? [null] : selectedOrgs;

    for (const orgId of orgsToUse) {
      for (const typeId of selectedTypes) {
        try {
          const response = await fetch('/api/v1/staff-notifications/test-email/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
              notificationType: typeId,
              recipientEmail: recipientEmail || undefined,
              organizationId: orgId || undefined
            })
          });

          const data = await response.json();
          const typeName = notificationTypes.find(t => t.id === typeId)?.name || typeId;
          const orgName = orgId ? organizations.find(o => o.id === orgId)?.organization_name : 'Default';

          allResults.push({
            notificationType: typeId,
            name: `${typeName}${!useDefaultData ? ` (${orgName})` : ''}`,
            success: data.success,
            error: data.error,
            simulated: data.simulated
          });
        } catch (error) {
          const typeName = notificationTypes.find(t => t.id === typeId)?.name || typeId;
          allResults.push({
            notificationType: typeId,
            name: typeName,
            success: false,
            error: 'Failed to send'
          });
        }
      }
    }

    setResults(allResults);
    const successCount = allResults.filter(r => r.success).length;
    const hasSimulated = allResults.some(r => r.simulated);

    if (successCount === allResults.length) {
      setMessage({
        type: 'success',
        text: `Successfully sent ${successCount} test email${successCount !== 1 ? 's' : ''}${hasSimulated ? ' (simulated)' : ''}`
      });
    } else if (successCount > 0) {
      setMessage({
        type: 'error',
        text: `Sent ${successCount} of ${allResults.length} test emails`
      });
    } else {
      setMessage({
        type: 'error',
        text: 'Failed to send test emails'
      });
    }

    setLoading(false);
  };

  const filteredTypes = notificationTypes.filter(type =>
    type.name.toLowerCase().includes(typeSearchTerm.toLowerCase()) ||
    type.description.toLowerCase().includes(typeSearchTerm.toLowerCase())
  );

  const filteredOrgs = organizations.filter(org =>
    org.organization_name.toLowerCase().includes(orgSearchTerm.toLowerCase())
  );

  const totalEmailCount = selectedTypes.length * (useDefaultData ? 1 : Math.max(selectedOrgs.length, 1));

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center">
            <Mail className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-white">Test Email Notifications</h1>
            <p className="text-slate-400 mt-1">Select notification types and organizations to test email templates</p>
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
              {filteredTypes.map((type) => {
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
              })}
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
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <Building2 className="w-5 h-5 text-purple-400" />
                Test Organizations
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={selectAllOrgs}
                  disabled={useDefaultData}
                  className="px-3 py-1.5 text-sm bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Select All
                </button>
                <button
                  onClick={deselectAllOrgs}
                  disabled={useDefaultData}
                  className="px-3 py-1.5 text-sm bg-slate-600/50 hover:bg-slate-600/70 text-slate-300 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="mb-4">
              <label className="flex items-center gap-3 p-3 rounded-lg bg-slate-700/30 border border-slate-600/30 cursor-pointer hover:bg-slate-700/50 transition-colors">
                <input
                  type="checkbox"
                  checked={useDefaultData}
                  onChange={(e) => {
                    setUseDefaultData(e.target.checked);
                    if (e.target.checked) {
                      setSelectedOrgs([]);
                    }
                  }}
                  className="w-4 h-4 rounded border-slate-500 bg-slate-700 text-purple-500 focus:ring-purple-500/50"
                />
                <div>
                  <span className="text-sm font-medium text-white">Use default test data</span>
                  <p className="text-xs text-slate-400">Send test emails with sample placeholder data</p>
                </div>
              </label>
            </div>

            {!useDefaultData && (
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
                  {orgSearchTerm && (
                    <button
                      onClick={() => setOrgSearchTerm('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="space-y-2 max-h-52 overflow-y-auto pr-2">
                  {loadingOrgs ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
                    </div>
                  ) : filteredOrgs.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-4">No organizations found</p>
                  ) : (
                    filteredOrgs.map((org) => {
                      const isSelected = selectedOrgs.includes(org.id);
                      return (
                        <div
                          key={org.id}
                          onClick={() => toggleOrg(org.id)}
                          className={`p-3 rounded-lg border cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-purple-500/20 border-purple-500/50'
                              : 'bg-slate-700/30 border-slate-600/30 hover:bg-slate-700/50 hover:border-slate-500/50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            {isSelected ? (
                              <CheckSquare className="w-5 h-5 text-purple-400 flex-shrink-0" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-500 flex-shrink-0" />
                            )}
                            <span className={`text-sm ${isSelected ? 'text-purple-300' : 'text-white'}`}>
                              {org.organization_name}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}

            <div className="mt-4 pt-4 border-t border-slate-600/50">
              <p className="text-sm text-slate-400">
                {useDefaultData ? (
                  'Using default test data'
                ) : (
                  <>
                    <span className="text-purple-400 font-medium">{selectedOrgs.length}</span> of {organizations.length} selected
                  </>
                )}
              </p>
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/50 rounded-xl p-6 mb-6"
        >
          <h3 className="text-lg font-semibold text-white mb-4">Recipient Settings</h3>
          
          <div className="max-w-md">
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Recipient Email (optional)
            </label>
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="Leave empty to use your account email"
              className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/50 rounded-xl p-6 mb-6"
        >
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <p className="text-sm text-slate-400">
                Ready to send <span className="text-white font-medium">{totalEmailCount}</span> test email{totalEmailCount !== 1 ? 's' : ''}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {selectedTypes.length} notification type{selectedTypes.length !== 1 ? 's' : ''} × {useDefaultData ? '1 (default data)' : `${selectedOrgs.length} organization${selectedOrgs.length !== 1 ? 's' : ''}`}
              </p>
            </div>
            
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={sendSelectedTestEmails}
              disabled={loading || selectedTypes.length === 0 || (!useDefaultData && selectedOrgs.length === 0)}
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
                    <span className={`text-sm truncate ${result.success ? 'text-emerald-300' : 'text-red-300'}`}>
                      {result.name}
                    </span>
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
                When using organization data, emails will include real organization names and details.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TestEmailPanel;
