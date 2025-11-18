import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Send, Bell, AlertCircle, CheckCircle2, Info, Megaphone, 
  Users, Clock, ExternalLink, Building2, Search, X
} from 'lucide-react';

interface Organization {
  id: string;
  organization_name: string;
  created_at: string;
}

interface BroadcastResult {
  success: string[];
  failed: any[];
  total: number;
}

export function NotificationBroadcast() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrgs, setSelectedOrgs] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [broadcastAll, setBroadcastAll] = useState(false);
  
  // Form state
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<'info' | 'warning' | 'critical' | 'success'>('info');
  const [category, setCategory] = useState('product_update');
  const [actionUrl, setActionUrl] = useState('');
  const [actionLabel, setActionLabel] = useState('');
  const [autoExpireHours, setAutoExpireHours] = useState<number | ''>('');
  
  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<BroadcastResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Fetch organizations
  useEffect(() => {
    fetchOrganizations();
  }, []);

  const fetchOrganizations = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) throw new Error('Failed to fetch organizations');
      
      const data = await response.json();
      setOrganizations(data.organizations || []);
    } catch (err) {
      console.error('Error fetching organizations:', err);
      setError('Failed to load organizations');
    }
  };

  const handleBroadcast = async () => {
    if (!title || !message) {
      setError('Title and message are required');
      return;
    }

    if (!broadcastAll && selectedOrgs.length === 0) {
      setError('Please select at least one organization or check "Broadcast to All"');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      setResult(null);

      const token = localStorage.getItem('jwt_token');
      const endpoint = broadcastAll ? '/broadcast-all' : '/broadcast';

      const payload: any = {
        title,
        message,
        severity,
        category,
        actionUrl: actionUrl || undefined,
        actionLabel: actionLabel || undefined,
        autoExpireHours: autoExpireHours || undefined
      };

      if (!broadcastAll) {
        payload.organizationIds = selectedOrgs;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/notifications${endpoint}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) throw new Error('Failed to broadcast notifications');
      
      const data = await response.json();
      setResult(data.results);
      
      // Clear form on success
      setTitle('');
      setMessage('');
      setActionUrl('');
      setActionLabel('');
      setAutoExpireHours('');
      setSelectedOrgs([]);
      setBroadcastAll(false);
    } catch (err: any) {
      console.error('Error broadcasting notifications:', err);
      setError(err.message || 'Failed to broadcast notifications');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleOrg = (orgId: string) => {
    setSelectedOrgs(prev => 
      prev.includes(orgId) ? prev.filter(id => id !== orgId) : [...prev, orgId]
    );
  };

  const selectAll = () => {
    setSelectedOrgs(filteredOrgs.map(org => org.id));
  };

  const deselectAll = () => {
    setSelectedOrgs([]);
  };

  const filteredOrgs = organizations.filter(org => 
    org.organization_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getSeverityColor = (sev: string) => {
    switch(sev) {
      case 'critical': return 'border-red-500 bg-red-500/10';
      case 'warning': return 'border-amber-500 bg-amber-500/10';
      case 'success': return 'border-emerald-500 bg-emerald-500/10';
      default: return 'border-blue-500 bg-blue-500/10';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl flex items-center justify-center">
            <Megaphone className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-white">Notification Broadcast</h1>
            <p className="text-slate-400 mt-1">Send notifications to organizations</p>
          </div>
        </div>

        {/* Success/Error Messages */}
        {result && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 bg-emerald-500/10 border border-emerald-500/50 rounded-xl"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-semibold text-emerald-400 mb-2">Broadcast Successful!</h3>
                <p className="text-sm text-emerald-300 mb-2">
                  Successfully sent to {result.success.length} organizations
                </p>
                {result.failed.length > 0 && (
                  <p className="text-sm text-amber-300">
                    {result.failed.length} failed - check console for details
                  </p>
                )}
              </div>
              <button onClick={() => setResult(null)} className="text-emerald-400 hover:text-emerald-300">
                <X className="w-5 h-5" />
              </button>
            </div>
          </motion.div>
        )}

        {error && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 bg-red-500/10 border border-red-500/50 rounded-xl"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-red-300">{error}</p>
              </div>
              <button onClick={() => setError(null)} className="text-red-400 hover:text-red-300">
                <X className="w-5 h-5" />
              </button>
            </div>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Compose Form */}
          <div className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 rounded-2xl p-6">
            <h2 className="text-xl font-semibold text-white mb-6 flex items-center gap-2">
              <Bell className="w-5 h-5 text-blue-400" />
              Compose Notification
            </h2>

            <div className="space-y-4">
              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="New Feature Available!"
                  className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg 
                           text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                           focus:ring-blue-500/50 focus:border-blue-500/50"
                />
              </div>

              {/* Message */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Message *
                </label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="We've just launched an exciting new feature..."
                  rows={4}
                  className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg 
                           text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                           focus:ring-blue-500/50 focus:border-blue-500/50 resize-none"
                />
              </div>

              {/* Severity & Category */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Severity
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as any)}
                    className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg 
                             text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  >
                    <option value="info">Info</option>
                    <option value="success">Success</option>
                    <option value="warning">Warning</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg 
                             text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  >
                    <option value="product_update">Product Update</option>
                    <option value="feature_discovery">Feature Discovery</option>
                    <option value="improvement">Improvement</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="system">System</option>
                  </select>
                </div>
              </div>

              {/* Action Button */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Action URL
                  </label>
                  <input
                    type="text"
                    value={actionUrl}
                    onChange={(e) => setActionUrl(e.target.value)}
                    placeholder="/dashboard"
                    className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg 
                             text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                             focus:ring-blue-500/50"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Action Label
                  </label>
                  <input
                    type="text"
                    value={actionLabel}
                    onChange={(e) => setActionLabel(e.target.value)}
                    placeholder="Learn More"
                    className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg 
                             text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                             focus:ring-blue-500/50"
                  />
                </div>
              </div>

              {/* Auto Expire */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Auto Expire (hours)
                </label>
                <input
                  type="number"
                  value={autoExpireHours}
                  onChange={(e) => setAutoExpireHours(e.target.value ? parseInt(e.target.value) : '')}
                  placeholder="Leave empty for no expiration"
                  className="w-full px-4 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg 
                           text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                           focus:ring-blue-500/50"
                />
              </div>

              {/* Preview */}
              <div className={`p-4 rounded-lg border ${getSeverityColor(severity)}`}>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-blue-500/20">
                    <Info className="w-4 h-4 text-blue-400" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-semibold text-white text-sm">
                      {title || 'Notification Title'}
                    </h4>
                    <p className="text-sm text-slate-300 mt-1">
                      {message || 'Your notification message will appear here...'}
                    </p>
                    {actionLabel && (
                      <div className="mt-2">
                        <span className="inline-flex items-center gap-1 text-xs text-blue-400">
                          <ExternalLink className="w-3 h-3" />
                          {actionLabel}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Target Selection */}
          <div className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 rounded-2xl p-6">
            <h2 className="text-xl font-semibold text-white mb-6 flex items-center gap-2">
              <Users className="w-5 h-5 text-purple-400" />
              Select Recipients
            </h2>

            {/* Broadcast All Toggle */}
            <div className="mb-4 p-4 bg-purple-500/10 border border-purple-500/30 rounded-lg">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={broadcastAll}
                  onChange={(e) => setBroadcastAll(e.target.checked)}
                  className="w-5 h-5 rounded bg-slate-700 border-purple-500 text-purple-500 
                           focus:ring-2 focus:ring-purple-500/50"
                />
                <div className="flex-1">
                  <span className="font-medium text-purple-300">Broadcast to All Organizations</span>
                  <p className="text-xs text-purple-400 mt-1">
                    Send to all {organizations.length} organizations
                  </p>
                </div>
              </label>
            </div>

            {!broadcastAll && (
              <>
                {/* Search */}
                <div className="relative mb-4">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search organizations..."
                    className="w-full pl-10 pr-4 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg 
                             text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                             focus:ring-purple-500/50"
                  />
                </div>

                {/* Bulk Actions */}
                <div className="flex gap-2 mb-4">
                  <button
                    onClick={selectAll}
                    className="px-3 py-1.5 text-sm text-slate-300 hover:text-white bg-slate-700/50 
                             hover:bg-slate-600/50 rounded-lg transition-colors"
                  >
                    Select All
                  </button>
                  <button
                    onClick={deselectAll}
                    className="px-3 py-1.5 text-sm text-slate-300 hover:text-white bg-slate-700/50 
                             hover:bg-slate-600/50 rounded-lg transition-colors"
                  >
                    Deselect All
                  </button>
                  <div className="ml-auto text-sm text-slate-400">
                    {selectedOrgs.length} selected
                  </div>
                </div>

                {/* Organization List */}
                <div className="max-h-96 overflow-y-auto space-y-2">
                  {filteredOrgs.map((org) => (
                    <label
                      key={org.id}
                      className="flex items-center gap-3 p-3 rounded-lg bg-slate-700/30 
                               hover:bg-slate-700/50 cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={selectedOrgs.includes(org.id)}
                        onChange={() => toggleOrg(org.id)}
                        className="w-4 h-4 rounded bg-slate-700 border-slate-600 text-purple-500 
                                 focus:ring-2 focus:ring-purple-500/50"
                      />
                      <Building2 className="w-4 h-4 text-slate-400" />
                      <span className="flex-1 text-sm text-slate-200">{org.organization_name}</span>
                    </label>
                  ))}
                </div>
              </>
            )}

            {/* Send Button */}
            <motion.button
              onClick={handleBroadcast}
              disabled={isLoading}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full mt-6 px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 
                       text-white rounded-xl font-medium flex items-center justify-center gap-2
                       hover:from-purple-600 hover:to-indigo-700 disabled:opacity-50 
                       disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-xl"
            >
              {isLoading ? (
                <>
                  <Clock className="w-5 h-5 animate-spin" />
                  Broadcasting...
                </>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  Send Notification
                </>
              )}
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
}
