import React, { useState, useEffect } from 'react';
import { Settings, DollarSign, Check, X, AlertCircle } from 'lucide-react';
import axios from 'axios';

interface AutoBillingConfigProps {
  organizationId: string;
}

export function AutoBillingConfig({ organizationId }: AutoBillingConfigProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  
  const [autoBillingEnabled, setAutoBillingEnabled] = useState(true);
  const [thresholdDollars, setThresholdDollars] = useState(500);

  useEffect(() => {
    fetchConfig();
  }, [organizationId]);

  const fetchConfig = async () => {
    // Config will be loaded from billing data or default values
    // For now, using defaults
    setLoading(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await axios.put(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/billing/auto-billing-config`,
        {
          billingThresholdCents: -Math.abs(thresholdDollars * 100),
          autoBillingEnabled
        },
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organizationId
          }
        }
      );

      if (response.data.success) {
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      }
    } catch (err) {
      console.error('Failed to update auto-billing config:', err);
      setError('Failed to update configuration. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="billing-surface rounded-xl p-6 border admin-border">
        <div className="animate-pulse space-y-4">
          <div className="h-4 billing-muted rounded w-1/3"></div>
          <div className="h-20 billing-muted rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="billing-surface rounded-xl p-6 border admin-border shadow-lg">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-purple-500/20 rounded-lg">
          <Settings className="w-6 h-6 text-purple-400" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Auto-Billing Configuration</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400">Manage automatic campaign billing settings</p>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/20 border border-red-300 dark:border-red-500/50 rounded-lg flex items-center gap-2 text-red-700 dark:text-red-300">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 bg-green-100 dark:bg-green-900/20 border border-green-300 dark:border-green-500/50 rounded-lg flex items-center gap-2 text-green-700 dark:text-green-300">
          <Check className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">Auto-billing configuration updated successfully!</p>
        </div>
      )}

      <div className="space-y-6">
        {/* Enable/Disable Toggle */}
        <div className="flex items-center justify-between">
          <div>
            <label className="text-sm font-medium text-slate-900 dark:text-white">Enable Auto-Billing</label>
            <p className="text-xs text-slate-400 mt-1">
              Automatically charge your payment method when balance reaches threshold
            </p>
          </div>
          <button
            onClick={() => setAutoBillingEnabled(!autoBillingEnabled)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              autoBillingEnabled ? 'bg-purple-600' : 'bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                autoBillingEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Threshold Setting */}
        <div>
          <label className="text-sm font-medium text-slate-900 dark:text-white mb-2 block">
            Billing Threshold
          </label>
          <p className="text-xs text-slate-400 mb-3">
            Trigger automatic payment when your balance reaches this negative amount
          </p>
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="number"
                value={thresholdDollars}
                onChange={(e) => setThresholdDollars(Math.abs(parseFloat(e.target.value) || 0))}
                min="100"
                max="1000"
                step="50"
                className="w-full pl-10 pr-4 py-3 billing-muted border admin-border rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>
            <div className="text-slate-400">
              <select
                value={thresholdDollars}
                onChange={(e) => setThresholdDollars(parseFloat(e.target.value))}
                className="px-4 py-3 billing-muted border admin-border rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-purple-500 transition-colors"
              >
                <option value="100">$100</option>
                <option value="250">$250</option>
                <option value="500">$500</option>
                <option value="750">$750</option>
                <option value="1000">$1000</option>
              </select>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Range: $100 - $1,000 • Recommended: $500
          </p>
        </div>

        {/* How It Works */}
        <div className="billing-surface rounded-lg p-4 border admin-border">
          <h4 className="text-sm font-medium text-slate-900 dark:text-white mb-2">How Auto-Billing Works</h4>
          <ul className="space-y-2 text-xs text-slate-400">
            <li className="flex items-start gap-2">
              <span className="text-purple-400 mt-0.5">1.</span>
              <span>System monitors your balance every 5 minutes</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-purple-400 mt-0.5">2.</span>
              <span>When balance reaches -${thresholdDollars}, automatic charge is triggered</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-purple-400 mt-0.5">3.</span>
              <span>Charges: abs(balance) + $100 buffer to prevent immediate re-trigger</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-purple-400 mt-0.5">4.</span>
              <span>If payment fails, system retries at +1hr, +6hr, +24hr</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-purple-400 mt-0.5">5.</span>
              <span>Campaigns suspended after 3 failed payment attempts</span>
            </li>
          </ul>
        </div>

        {/* Save Button */}
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-600/50 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-colors"
        >
          {saving ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Check className="w-5 h-5" />
              Save Configuration
            </>
          )}
        </button>
      </div>
    </div>
  );
}
