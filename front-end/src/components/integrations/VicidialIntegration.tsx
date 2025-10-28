import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Phone, CheckCircle, AlertCircle, Loader2, Settings, ExternalLink, Trash2 } from 'lucide-react';
import { useOrganization } from '../../lib/context';
import { vicidialApi } from '../../lib/portalApi';

interface VicidialStatus {
  connected: boolean;
  endpointUrl?: string;
  isActive?: boolean;
  lastWebhookSent?: string;
  lastWebhookStatus?: string;
  lastWebhookError?: string;
}

export function VicidialIntegration() {
  const { organization } = useOrganization();
  const [status, setStatus] = useState<VicidialStatus>({ connected: false });
  const [loading, setLoading] = useState(true);
  const [configuring, setConfiguring] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  
  // Configuration form state
  const [endpointUrl, setEndpointUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (organization?.id) {
      loadStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organization?.id]);

  const loadStatus = async () => {
    if (!organization?.id) return;
    
    try {
      setLoading(true);
      const result = await vicidialApi.getStatus(organization.id);
      setStatus(result);
      if (result.connected && result.endpointUrl) {
        setEndpointUrl(result.endpointUrl);
      }
    } catch (error) {
      console.error('Failed to load Vicidial status:', error);
      setStatus({ connected: false });
    } finally {
      setLoading(false);
    }
  };

  const handleConfigure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization?.id) return;
    
    setError('');
    
    // Validate URL
    try {
      new URL(endpointUrl);
    } catch {
      setError('Please enter a valid URL');
      return;
    }
    
    try {
      setConfiguring(true);
      const result = await vicidialApi.configure(organization.id, endpointUrl);
      
      if (result.success) {
        await loadStatus();
        setShowConfig(false);
        setError('');
      } else {
        setError('Failed to configure integration');
      }
    } catch (error) {
      console.error('Failed to configure Vicidial:', error);
      setError('Failed to configure integration');
    } finally {
      setConfiguring(false);
    }
  };

  const handleDisable = async () => {
    if (!organization?.id) return;
    
    if (!confirm('Are you sure you want to disable Vicidial integration? Webhook delivery will stop immediately.')) {
      return;
    }

    try {
      await vicidialApi.disable(organization.id);
      setStatus({ connected: false });
      setEndpointUrl('');
      setShowConfig(false);
    } catch (error) {
      console.error('Failed to disable Vicidial:', error);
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
          <div className={`p-2 rounded-lg ${status.connected ? 'bg-green-500/20' : 'bg-blue-500/20'}`}>
            <Phone className={`w-6 h-6 ${status.connected ? 'text-green-400' : 'text-blue-400'}`} />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">Vicidial</h3>
            <p className="text-slate-400 text-sm">Contact center integration for call transfers</p>
          </div>
        </div>
        
        {status.connected ? (
          <CheckCircle className="w-5 h-5 text-green-400" />
        ) : (
          <AlertCircle className="w-5 h-5 text-slate-500" />
        )}
      </div>

      {/* Status */}
      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-400">Status:</span>
          <span className={status.connected && status.isActive ? 'text-green-400' : 'text-slate-500'}>
            {status.connected && status.isActive ? 'Active' : 'Not Active'}
          </span>
        </div>
        
        {status.connected && status.endpointUrl && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Endpoint:</span>
            <span className="text-white truncate ml-2 max-w-[200px]" title={status.endpointUrl}>
              {status.endpointUrl.replace('https://', '').replace('http://', '')}
            </span>
          </div>
        )}
        
        {status.lastWebhookSent && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Last Webhook:</span>
            <span className={status.lastWebhookStatus === 'success' ? 'text-green-400' : 'text-red-400'}>
              {status.lastWebhookStatus === 'success' ? '✓ Success' : '✗ Failed'}
            </span>
          </div>
        )}
      </div>

      {/* Description */}
      {!status.connected && !showConfig && (
        <div className="mb-4 p-3 bg-slate-700/30 rounded-lg border border-slate-600/30">
          <p className="text-slate-300 text-sm leading-relaxed">
            When enabled, the system will automatically send phone number and AI summary to your Vicidial endpoint when calls are transferred.
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="space-y-2">
        {!status.connected && !showConfig && (
          <button
            onClick={() => setShowConfig(true)}
            className="w-full px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-medium transition-colors"
          >
            Configure Vicidial
          </button>
        )}

        {showConfig && (
          <form onSubmit={handleConfigure} className="space-y-3 pt-2 border-t border-slate-700/50">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">
                Webhook Endpoint URL
              </label>
              <input
                type="url"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://your-vicidial.com/webhook"
                className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                required
              />
              <p className="text-slate-400 text-xs mt-1">
                This endpoint will receive POST requests with phone_number and ai_summary
              </p>
            </div>

            {error && (
              <div className="p-2 bg-red-500/10 border border-red-500/30 rounded-lg">
                <p className="text-red-400 text-xs">{error}</p>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={configuring}
                className="flex-1 px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-600/50 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
              >
                {configuring ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Configuring...
                  </>
                ) : (
                  <>
                    <Settings className="w-4 h-4" />
                    {status.connected ? 'Update' : 'Enable'}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowConfig(false);
                  setError('');
                }}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {status.connected && !showConfig && (
          <div className="flex gap-2 pt-2 border-t border-slate-700/50">
            <button
              onClick={() => setShowConfig(true)}
              className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
            >
              <Settings className="w-4 h-4" />
              Update Endpoint
            </button>
            <button
              onClick={handleDisable}
              className="px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              Disable
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
