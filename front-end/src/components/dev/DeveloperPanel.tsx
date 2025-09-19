import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Wrench, Search, ToggleLeft, RefreshCw, History, Save, 
  AlertCircle, CheckCircle2, XCircle, Clock, User,
  ChevronDown, ChevronRight, Trash2, RotateCcw, Filter, Wifi
} from 'lucide-react';
import { useOrganization } from '../../lib/context';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';

interface Feature {
  feature_key: string;
  feature_name: string;
  description?: string;
  current_state: boolean;
  is_overridden: boolean;
  base_state: boolean;
}

interface FeatureOverride {
  feature_key: string;
  enabled: boolean;
  overridden_by: string;
  overridden_at: string;
  expires_at?: string;
  features?: {
    feature_key: string;
    feature_name: string;
  };
  users?: {
    email: string;
    full_name?: string;
  };
}

interface AuditLog {
  id: string;
  feature_key: string;
  previous_state: boolean | null;
  new_state: boolean | null;
  changed_by: string;
  changed_at: string;
  reason: string;
  features?: {
    feature_name: string;
  };
  users?: {
    email: string;
    full_name?: string;
  };
}

export default function DeveloperPanel() {
  const { organization, features: currentFeatures, setFeatures } = useOrganization();
  const { user } = useAuth();
  const [availableFeatures, setAvailableFeatures] = useState<Feature[]>([]);
  const [overrides, setOverrides] = useState<FeatureOverride[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'features' | 'overrides' | 'audit'>('features');
  const [filterOverridden, setFilterOverridden] = useState(false);
  const [showSuccess, setShowSuccess] = useState<string | null>(null);
  const [showError, setShowError] = useState<string | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set(['all']));
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const token = localStorage.getItem('jwt_token');
  const subscriptionsRef = useRef<any[]>([]);

  // Fetch available features and their states
  const fetchFeatures = async () => {
    if (!organization?.id) return;
    
    try {
      const response = await fetch(
        `/api/v1/dev/features/${organization.id}/available`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization.id
          }
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch features');
      }

      const data = await response.json();
      setAvailableFeatures(data.features || []);
    } catch (error) {
      console.error('[DeveloperPanel] Error fetching features:', error);
      setShowError('Failed to load features');
    }
  };

  // Fetch current overrides
  const fetchOverrides = async () => {
    if (!organization?.id) return;
    
    try {
      const response = await fetch(
        `/api/v1/dev/features/${organization.id}/overrides`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization.id
          }
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch overrides');
      }

      const data = await response.json();
      setOverrides(data.overrides || []);
    } catch (error) {
      console.error('[DeveloperPanel] Error fetching overrides:', error);
      setShowError('Failed to load feature overrides');
    }
  };

  // Fetch audit logs
  const fetchAuditLogs = async () => {
    if (!organization?.id) return;
    
    try {
      const response = await fetch(
        `/api/v1/dev/features/${organization.id}/audit?limit=50`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization.id
          }
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch audit logs');
      }

      const data = await response.json();
      setAuditLogs(data.audit_logs || []);
    } catch (error) {
      console.error('[DeveloperPanel] Error fetching audit logs:', error);
      setShowError('Failed to load audit history');
    }
  };

  // Toggle feature state
  const toggleFeature = async (featureKey: string, newState: boolean) => {
    if (!organization?.id) return;
    
    setSaving(featureKey);
    setShowError(null);
    
    try {
      const response = await fetch(
        `/api/v1/dev/features/${organization.id}/${featureKey}`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization.id
          },
          body: JSON.stringify({
            enabled: newState,
            reason: `Toggled by ${user?.email} for development testing`
          })
        }
      );

      if (!response.ok) {
        throw new Error('Failed to toggle feature');
      }

      const result = await response.json();
      
      // Update local state
      setAvailableFeatures(prev => prev.map(f => 
        f.feature_key === featureKey 
          ? { ...f, current_state: newState, is_overridden: true }
          : f
      ));

      // Trigger features refresh in organization context
      // This will cause the navigation to update in real-time
      const updatedFeatures = availableFeatures
        .filter(f => {
          if (f.feature_key === featureKey) {
            return newState;
          }
          return f.current_state;
        })
        .map(f => f.feature_key);
      
      setFeatures(updatedFeatures);

      setShowSuccess(result.message);
      setTimeout(() => setShowSuccess(null), 3000);

      // Refresh overrides and audit logs
      await Promise.all([fetchOverrides(), fetchAuditLogs()]);
      
    } catch (error) {
      console.error('[DeveloperPanel] Error toggling feature:', error);
      setShowError('Failed to toggle feature');
    } finally {
      setSaving(null);
    }
  };

  // Remove override (revert to default)
  const removeOverride = async (featureKey: string) => {
    if (!organization?.id) return;
    
    setSaving(featureKey);
    setShowError(null);
    
    try {
      const response = await fetch(
        `/api/v1/dev/features/${organization.id}/${featureKey}`,
        {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization.id
          }
        }
      );

      if (!response.ok) {
        throw new Error('Failed to remove override');
      }

      const result = await response.json();
      
      // Update local state
      setAvailableFeatures(prev => prev.map(f => {
        if (f.feature_key === featureKey) {
          return { ...f, current_state: f.base_state, is_overridden: false };
        }
        return f;
      }));

      setShowSuccess(result.message);
      setTimeout(() => setShowSuccess(null), 3000);

      // Refresh data
      await Promise.all([fetchFeatures(), fetchOverrides(), fetchAuditLogs()]);
      
    } catch (error) {
      console.error('[DeveloperPanel] Error removing override:', error);
      setShowError('Failed to remove override');
    } finally {
      setSaving(null);
    }
  };

  // Clear all overrides
  const clearAllOverrides = async () => {
    if (!organization?.id) return;
    if (!confirm('Are you sure you want to clear ALL feature overrides? This will revert all features to their default states.')) {
      return;
    }
    
    setLoading(true);
    setShowError(null);
    
    try {
      const response = await fetch(
        `/api/v1/dev/features/${organization.id}/overrides/all`,
        {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization.id
          }
        }
      );

      if (!response.ok) {
        throw new Error('Failed to clear overrides');
      }

      const result = await response.json();
      setShowSuccess(result.message);
      setTimeout(() => setShowSuccess(null), 5000);

      // Refresh everything
      await Promise.all([fetchFeatures(), fetchOverrides(), fetchAuditLogs()]);
      
    } catch (error) {
      console.error('[DeveloperPanel] Error clearing overrides:', error);
      setShowError('Failed to clear overrides');
    } finally {
      setLoading(false);
    }
  };

  // Setup real-time subscriptions
  const setupRealtimeSubscriptions = async () => {
    if (!organization?.id) return;

    // Clean up existing subscriptions
    subscriptionsRef.current.forEach(sub => {
      supabase.removeChannel(sub);
    });
    subscriptionsRef.current = [];

    console.log('[DeveloperPanel] Setting up real-time subscriptions for org:', organization.id);

    // Subscribe to organization_feature_overrides changes
    const overridesChannel = supabase
      .channel(`overrides:${organization.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'organization_feature_overrides',
          filter: `organization_id=eq.${organization.id}`
        },
        async (payload) => {
          console.log('[DeveloperPanel] Override change detected:', payload);
          
          // Show notification
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            setShowSuccess('Feature override updated');
            setTimeout(() => setShowSuccess(null), 3000);
          } else if (payload.eventType === 'DELETE') {
            setShowSuccess('Feature override removed');
            setTimeout(() => setShowSuccess(null), 3000);
          }

          // Refresh data
          await Promise.all([fetchFeatures(), fetchOverrides()]);
        }
      )
      .subscribe((status) => {
        console.log('[DeveloperPanel] Overrides subscription status:', status);
        if (status === 'SUBSCRIBED') {
          setRealtimeConnected(true);
        }
      });

    // Subscribe to audit log changes
    const auditChannel = supabase
      .channel(`audit:${organization.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'feature_override_audit',
          filter: `organization_id=eq.${organization.id}`
        },
        async (payload) => {
          console.log('[DeveloperPanel] New audit log entry:', payload);
          
          // Refresh audit logs
          await fetchAuditLogs();
        }
      )
      .subscribe((status) => {
        console.log('[DeveloperPanel] Audit subscription status:', status);
      });

    subscriptionsRef.current = [overridesChannel, auditChannel];
  };

  // Load initial data and setup subscriptions
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchFeatures(), fetchOverrides(), fetchAuditLogs()]);
      setLoading(false);
      
      // Setup real-time after initial load
      await setupRealtimeSubscriptions();
    };

    if (organization?.id) {
      loadData();
    }

    // Cleanup on unmount
    return () => {
      subscriptionsRef.current.forEach(sub => {
        supabase.removeChannel(sub);
      });
    };
  }, [organization?.id]);

  // Group features by category
  const categorizeFeatures = (features: Feature[]) => {
    const categories: Record<string, Feature[]> = {};
    
    features.forEach(feature => {
      // Extract category from feature_key (e.g., "overview_mortgage" -> "overview")
      const category = feature.feature_key.split('_')[0] || 'other';
      if (!categories[category]) {
        categories[category] = [];
      }
      categories[category].push(feature);
    });

    return categories;
  };

  // Filter features based on search and filters
  const filteredFeatures = availableFeatures.filter(feature => {
    const matchesSearch = searchTerm === '' || 
      feature.feature_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      feature.feature_key.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (feature.description && feature.description.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesFilter = !filterOverridden || feature.is_overridden;
    
    return matchesSearch && matchesFilter;
  });

  const categorizedFeatures = categorizeFeatures(filteredFeatures);

  // Format date for display
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const toggleCategory = (category: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(category)) {
      newExpanded.delete(category);
    } else {
      newExpanded.add(category);
    }
    setExpandedCategories(newExpanded);
  };

  if (!organization?.is_development_org) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <AlertCircle className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Access Restricted</h2>
          <p className="text-gray-400">Developer tools are only available for development organizations.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <div className="bg-slate-800 shadow-sm border-b border-slate-700">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-purple-900/20 rounded-lg">
                <Wrench className="w-6 h-6 text-purple-400" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white">Developer Tools</h1>
                <p className="text-sm text-gray-400">Feature flag management for {organization?.name}</p>
              </div>
            </div>
            
            {/* Action Buttons */}
            <div className="flex items-center space-x-3">
              {/* Real-time Connection Status */}
              <div className={`px-3 py-1.5 rounded-lg flex items-center space-x-2 ${
                realtimeConnected 
                  ? 'bg-green-900/20 text-green-400' 
                  : 'bg-slate-700 text-gray-400'
              }`}>
                <Wifi className="w-4 h-4" />
                <span className="text-sm font-medium">
                  {realtimeConnected ? 'Live Updates' : 'Connecting...'}
                </span>
              </div>
              
              <button
                onClick={() => Promise.all([fetchFeatures(), fetchOverrides(), fetchAuditLogs()])}
                className="px-4 py-2 bg-slate-700 border border-slate-600 text-white rounded-lg hover:bg-slate-600 flex items-center space-x-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Refresh</span>
              </button>
              
              {overrides.length > 0 && (
                <button
                  onClick={clearAllOverrides}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 flex items-center space-x-2"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Clear All Overrides</span>
                </button>
              )}
            </div>
          </div>

          {/* Tabs */}
          <div className="flex space-x-6 mt-6 border-b">
            <button
              onClick={() => setActiveTab('features')}
              className={`pb-3 px-1 border-b-2 transition-colors ${
                activeTab === 'features'
                  ? 'border-purple-600 text-purple-600'
                  : 'border-transparent text-gray-400 hover:text-gray-200'
              }`}
            >
              <div className="flex items-center space-x-2">
                <ToggleLeft className="w-4 h-4" />
                <span>All Features</span>
                <span className="px-2 py-0.5 bg-slate-700 text-white rounded-full text-xs">
                  {availableFeatures.length}
                </span>
              </div>
            </button>
            
            <button
              onClick={() => setActiveTab('overrides')}
              className={`pb-3 px-1 border-b-2 transition-colors ${
                activeTab === 'overrides'
                  ? 'border-purple-600 text-purple-600'
                  : 'border-transparent text-gray-400 hover:text-gray-200'
              }`}
            >
              <div className="flex items-center space-x-2">
                <Save className="w-4 h-4" />
                <span>Active Overrides</span>
                {overrides.length > 0 && (
                  <span className="px-2 py-0.5 bg-purple-100 text-purple-600 rounded-full text-xs">
                    {overrides.length}
                  </span>
                )}
              </div>
            </button>
            
            <button
              onClick={() => setActiveTab('audit')}
              className={`pb-3 px-1 border-b-2 transition-colors ${
                activeTab === 'audit'
                  ? 'border-purple-600 text-purple-600'
                  : 'border-transparent text-gray-400 hover:text-gray-200'
              }`}
            >
              <div className="flex items-center space-x-2">
                <History className="w-4 h-4" />
                <span>Audit Log</span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Alerts */}
      <AnimatePresence>
        {showSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-4 right-4 z-50"
          >
            <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded-lg flex items-center space-x-2">
              <CheckCircle2 className="w-5 h-5" />
              <span>{showSuccess}</span>
            </div>
          </motion.div>
        )}
        
        {showError && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-4 right-4 z-50"
          >
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg flex items-center space-x-2">
              <XCircle className="w-5 h-5" />
              <span>{showError}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600"></div>
          </div>
        ) : (
          <>
            {/* Features Tab */}
            {activeTab === 'features' && (
              <div className="space-y-6">
                {/* Search and Filters */}
                <div className="bg-slate-800 rounded-lg shadow-sm p-4 border border-slate-700">
                  <div className="flex items-center space-x-4">
                    <div className="flex-1 relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search features by name, key, or description..."
                        className="w-full pl-10 pr-4 py-2 bg-slate-700 border border-slate-600 text-white rounded-lg focus:ring-2 focus:ring-purple-600 focus:border-transparent"
                      />
                    </div>
                    
                    <button
                      onClick={() => setFilterOverridden(!filterOverridden)}
                      className={`px-4 py-2 rounded-lg flex items-center space-x-2 ${
                        filterOverridden
                          ? 'bg-purple-900/20 text-purple-400 border border-purple-700'
                          : 'bg-slate-700 text-gray-300 border border-slate-600'
                      }`}
                    >
                      <Filter className="w-4 h-4" />
                      <span>Overridden Only</span>
                    </button>
                  </div>
                </div>

                {/* Feature Categories */}
                {Object.keys(categorizedFeatures).length === 0 ? (
                  <div className="bg-slate-800 rounded-lg shadow-sm p-8 text-center border border-slate-700">
                    <p className="text-gray-400">No features found matching your criteria.</p>
                  </div>
                ) : (
                  Object.entries(categorizedFeatures).map(([category, categoryFeatures]) => (
                    <div key={category} className="bg-slate-800 rounded-lg shadow-sm border border-slate-700">
                      <button
                        onClick={() => toggleCategory(category)}
                        className="w-full px-6 py-4 flex items-center justify-between hover:bg-slate-700"
                      >
                        <div className="flex items-center space-x-3">
                          <div className={`transform transition-transform ${
                            expandedCategories.has(category) ? 'rotate-90' : ''
                          }`}>
                            <ChevronRight className="w-5 h-5 text-gray-400" />
                          </div>
                          <h3 className="text-lg font-semibold capitalize text-white">{category}</h3>
                          <span className="px-2 py-1 bg-slate-700 rounded-full text-sm text-gray-300">
                            {categoryFeatures.length}
                          </span>
                        </div>
                      </button>
                      
                      {expandedCategories.has(category) && (
                        <div className="px-6 pb-4 space-y-3">
                          {categoryFeatures.map((feature) => (
                            <div
                              key={feature.feature_key}
                              className={`p-4 rounded-lg border ${
                                feature.is_overridden
                                  ? 'border-purple-700 bg-purple-900/20'
                                  : 'border-slate-600 bg-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex-1">
                                  <div className="flex items-center space-x-2">
                                    <h4 className="font-medium text-white">{feature.feature_name}</h4>
                                    {feature.is_overridden && (
                                      <span className="px-2 py-0.5 bg-purple-900/30 text-purple-400 rounded-full text-xs">
                                        Overridden
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-sm text-gray-400 mt-1">{feature.feature_key}</p>
                                  {feature.description && (
                                    <p className="text-sm text-gray-400 mt-2">{feature.description}</p>
                                  )}
                                </div>
                                
                                <div className="flex items-center space-x-3">
                                  {feature.is_overridden && (
                                    <button
                                      onClick={() => removeOverride(feature.feature_key)}
                                      disabled={saving === feature.feature_key}
                                      className="p-2 text-gray-400 hover:bg-slate-700 rounded-lg"
                                      title="Remove override"
                                    >
                                      <RotateCcw className="w-4 h-4" />
                                    </button>
                                  )}
                                  
                                  <button
                                    onClick={() => toggleFeature(feature.feature_key, !feature.current_state)}
                                    disabled={saving === feature.feature_key}
                                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                      feature.current_state ? 'bg-purple-600' : 'bg-gray-300'
                                    } ${saving === feature.feature_key ? 'opacity-50' : ''}`}
                                  >
                                    <span
                                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                        feature.current_state ? 'translate-x-6' : 'translate-x-1'
                                      }`}
                                    />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Overrides Tab */}
            {activeTab === 'overrides' && (
              <div className="space-y-4">
                {overrides.length === 0 ? (
                  <div className="bg-slate-800 rounded-lg shadow-sm p-8 text-center border border-slate-700">
                    <p className="text-gray-400">No feature overrides are currently active.</p>
                  </div>
                ) : (
                  overrides.map((override) => (
                    <div key={override.feature_key} className="bg-slate-800 rounded-lg shadow-sm p-4 border border-slate-700">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="font-medium text-white">
                            {override.features?.feature_name || override.feature_key}
                          </h4>
                          <p className="text-sm text-gray-400">{override.feature_key}</p>
                          <div className="flex items-center space-x-4 mt-2 text-sm text-gray-400">
                            <div className="flex items-center space-x-1">
                              <User className="w-4 h-4" />
                              <span>{override.users?.email || 'Unknown'}</span>
                            </div>
                            <div className="flex items-center space-x-1">
                              <Clock className="w-4 h-4" />
                              <span>{formatDate(override.overridden_at)}</span>
                            </div>
                          </div>
                          {override.expires_at && (
                            <p className="text-sm text-amber-600 mt-2">
                              Expires: {formatDate(override.expires_at)}
                            </p>
                          )}
                        </div>
                        
                        <div className="flex items-center space-x-3">
                          <span className={`px-3 py-1 rounded-full text-sm ${
                            override.enabled
                              ? 'bg-green-100 text-green-700'
                              : 'bg-red-100 text-red-700'
                          }`}>
                            {override.enabled ? 'Enabled' : 'Disabled'}
                          </span>
                          
                          <button
                            onClick={() => removeOverride(override.feature_key)}
                            className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                            title="Remove override"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Audit Tab */}
            {activeTab === 'audit' && (
              <div className="bg-slate-800 rounded-lg shadow-sm border border-slate-700">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="border-b">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Feature
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Change
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          User
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Date
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Reason
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {auditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                            No audit logs available.
                          </td>
                        </tr>
                      ) : (
                        auditLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div>
                                <p className="text-sm font-medium text-gray-900">
                                  {log.features?.feature_name || log.feature_key}
                                </p>
                                <p className="text-xs text-gray-500">{log.feature_key}</p>
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="flex items-center space-x-2 text-sm">
                                <span className={`px-2 py-0.5 rounded ${
                                  log.previous_state === null
                                    ? 'bg-slate-700 text-gray-400'
                                    : log.previous_state
                                    ? 'bg-green-100 text-green-700'
                                    : 'bg-red-100 text-red-700'
                                }`}>
                                  {log.previous_state === null ? 'Default' : log.previous_state ? 'On' : 'Off'}
                                </span>
                                <span className="text-gray-400">→</span>
                                <span className={`px-2 py-0.5 rounded ${
                                  log.new_state === null
                                    ? 'bg-slate-700 text-gray-400'
                                    : log.new_state
                                    ? 'bg-green-100 text-green-700'
                                    : 'bg-red-100 text-red-700'
                                }`}>
                                  {log.new_state === null ? 'Default' : log.new_state ? 'On' : 'Off'}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-400">
                              {log.users?.email || 'Unknown'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-400">
                              {formatDate(log.changed_at)}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-400">
                              {log.reason}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}