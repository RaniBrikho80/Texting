import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Cloud, CheckCircle, AlertCircle, Loader2, Settings, ExternalLink, Trash2 } from 'lucide-react';
import { useOrganization } from '../../lib/context';
import { salesforceApi } from '../../lib/portalApi';

interface SalesforceStatus {
  connected: boolean;
  connectionStatus?: 'active' | 'error';
  instanceUrl?: string;
  tokenExpiry?: string;
  lastError?: string;
  error?: string;
}

export function SalesforceIntegration() {
  console.log('[Salesforce] Component mounted/rendered');
  const { organization } = useOrganization();
  const [status, setStatus] = useState<SalesforceStatus>({ connected: false });
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  
  // Helper to check if Salesforce is truly connected (has valid OAuth tokens)
  const isActuallyConnected = (statusData: SalesforceStatus) => {
    return statusData.connected && statusData.connectionStatus === 'active';
  };
  
  // Connection form state
  const [config, setConfig] = useState({
    clientId: '',
    clientSecret: '',
    instanceUrl: 'https://login.salesforce.com'
  });

  useEffect(() => {
    if (organization?.id) {
      loadStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organization?.id]);

  const loadStatus = async () => {
    if (!organization?.id) {
      console.log('[Salesforce] No organization ID, skipping status load');
      return;
    }
    
    console.log('[Salesforce] Loading status for org:', organization.id);
    try {
      setLoading(true);
      const result = await salesforceApi.getStatus(organization.id);
      console.log('[Salesforce] Status loaded:', result);
      setStatus(result);
    } catch (error) {
      console.error('[Salesforce] Failed to load status:', error);
      setStatus({ connected: false, error: 'Failed to load status' });
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    if (!organization?.id) {
      console.log('[Salesforce] No organization ID, cannot connect');
      return;
    }
    
    console.log('[Salesforce] Starting connection with config:', {
      instanceUrl: config.instanceUrl,
      hasClientId: !!config.clientId,
      hasClientSecret: !!config.clientSecret
    });
    
    try {
      setConnecting(true);
      const result = await salesforceApi.connect(organization.id, config);
      console.log('[Salesforce] Connect API response:', result);
      
      if (result.success && result.authorizationUrl) {
        console.log('[Salesforce] Opening OAuth window:', result.authorizationUrl);
        // Open OAuth flow in new window
        window.open(result.authorizationUrl, '_blank', 'width=600,height=700');
        
        // Poll for connection completion
        const pollInterval = setInterval(async () => {
          console.log('[Salesforce] Polling for connection status...');
          const newStatus = await salesforceApi.getStatus(organization.id);
          if (isActuallyConnected(newStatus)) {
            console.log('[Salesforce] Connection successful!');
            clearInterval(pollInterval);
            setStatus(newStatus);
            setShowConfig(false);
            setConnecting(false);
          }
        }, 2000);

        // Stop polling after 5 minutes
        setTimeout(() => {
          console.log('[Salesforce] Stopping poll after timeout');
          clearInterval(pollInterval);
          setConnecting(false);
        }, 300000);
      } else {
        console.error('[Salesforce] Connect failed:', result);
        setConnecting(false);
      }
    } catch (error) {
      console.error('[Salesforce] Connect error:', error);
      setConnecting(false);
    }
  };

  const handleShowConfig = () => {
    console.log('[Salesforce] handleShowConfig called!');
    console.log('[Salesforce] Current state before toggle:', { showConfig, connected: status.connected });
    setShowConfig(true);
    console.log('[Salesforce] State updated to showConfig=true');
  };

  const handleDisconnect = async () => {
    if (!organization?.id) return;
    
    if (!confirm('Are you sure you want to disconnect Salesforce? This will remove all stored credentials and configurations.')) {
      return;
    }

    try {
      await salesforceApi.disconnect(organization.id);
      setStatus({ connected: false });
      setConfig({ clientId: '', clientSecret: '', instanceUrl: 'https://login.salesforce.com' });
    } catch (error) {
      console.error('Failed to disconnect Salesforce:', error);
    }
  };

  if (loading) {
    return (
      <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700/50">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="bg-slate-800/50 rounded-xl p-6 border border-slate-700/50 hover:border-purple-500/30 transition-all"
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${isActuallyConnected(status) ? 'bg-green-500/20' : 'bg-blue-500/20'}`}>
            <Cloud className={`w-6 h-6 ${isActuallyConnected(status) ? 'text-green-400' : 'text-blue-400'}`} />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">Salesforce</h3>
            <p className="text-slate-400 text-sm">CRM and lead management integration</p>
          </div>
        </div>
        
        {isActuallyConnected(status) ? (
          <CheckCircle className="w-5 h-5 text-green-400" />
        ) : (
          <AlertCircle className="w-5 h-5 text-slate-500" />
        )}
      </div>

      {/* Status */}
      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-400">Status:</span>
          <span className={isActuallyConnected(status) ? 'text-green-400' : 'text-slate-500'}>
            {isActuallyConnected(status) ? 'Connected' : 'Not Connected'}
          </span>
        </div>
        
        {isActuallyConnected(status) && status.instanceUrl && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Instance:</span>
            <span className="text-white">{status.instanceUrl.replace('https://', '')}</span>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-2">
        {!isActuallyConnected(status) && !showConfig && (
          <button
            onClick={handleShowConfig}
            onMouseDown={(e) => {
              console.log('[Salesforce] onMouseDown event fired!', e);
            }}
            type="button"
            className="w-full px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-medium transition-colors cursor-pointer"
            style={{ pointerEvents: 'auto', zIndex: 10 }}
          >
            Connect Salesforce
          </button>
        )}

        {showConfig && !isActuallyConnected(status) && (
          <div className="space-y-3 pt-2 border-t border-slate-700/50">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">
                Instance URL
              </label>
              <select
                value={config.instanceUrl}
                onChange={(e) => setConfig({ ...config, instanceUrl: e.target.value })}
                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="https://login.salesforce.com">Production (login.salesforce.com)</option>
                <option value="https://test.salesforce.com">Sandbox (test.salesforce.com)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">
                Client ID (Consumer Key)
              </label>
              <input
                type="text"
                value={config.clientId}
                onChange={(e) => setConfig({ ...config, clientId: e.target.value })}
                placeholder="Enter your Salesforce Client ID"
                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">
                Client Secret (Consumer Secret)
              </label>
              <input
                type="password"
                value={config.clientSecret}
                onChange={(e) => setConfig({ ...config, clientSecret: e.target.value })}
                placeholder="Enter your Salesforce Client Secret"
                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleConnect}
                disabled={connecting || !config.clientId || !config.clientSecret}
                className="flex-1 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
              >
                {connecting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  <>
                    <ExternalLink className="w-4 h-4" />
                    Authorize
                  </>
                )}
              </button>
              <button
                onClick={() => setShowConfig(false)}
                disabled={connecting}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors"
              >
                Cancel
              </button>
            </div>

            <p className="text-xs text-slate-400">
              You'll be redirected to Salesforce to authorize ClearVoice to access your account
            </p>
          </div>
        )}

        {isActuallyConnected(status) && (
          <div className="flex gap-2">
            <button
              onClick={() => window.location.href = `/admin?tab=integrations&config=salesforce`}
              className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
            >
              <Settings className="w-4 h-4" />
              Configure Receptionists
            </button>
            <button
              onClick={handleDisconnect}
              className="px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg font-medium transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Help Text */}
      {!isActuallyConnected(status) && !showConfig && (
        <div className="mt-4 pt-4 border-t border-slate-700/50">
          <p className="text-xs text-slate-400">
            Connect your Salesforce account to automatically capture leads and intake information during AI receptionist calls.
          </p>
        </div>
      )}
    </motion.div>
  );
}
