import React, { useState, useEffect } from 'react';
import { X, Settings, Loader2, DollarSign, Zap } from 'lucide-react';
import { AutoRechargeSettings } from '../types';

interface AutoRechargeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  organizationId: string;
  currentSettings: AutoRechargeSettings | null;
}

export function AutoRechargeModal({ isOpen, onClose, onSuccess, organizationId, currentSettings }: AutoRechargeModalProps) {
  const [enabled, setEnabled] = useState(false);
  const [threshold, setThreshold] = useState('20');
  const [amount, setAmount] = useState('50');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (currentSettings) {
      // Handle both direct config and nested response structure
      const config = currentSettings.config || currentSettings;
      
      setEnabled(config?.enabled || false);
      setThreshold((config?.threshold || 20).toString());
      setAmount((config?.amount || 50).toString());
    }
  }, [currentSettings]);

  if (!isOpen) return null;

  const handleSave = async () => {
    const numThreshold = parseFloat(threshold);
    const numAmount = parseFloat(amount);

    if (enabled && (!numThreshold || numThreshold <= 0)) {
      setError('Please enter a valid threshold amount');
      return;
    }

    if (enabled && (!numAmount || numAmount <= 0)) {
      setError('Please enter a valid recharge amount');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setSuccess(null);
      const token = localStorage.getItem('jwt_token');

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/billing/auto-recharge/${organizationId}`, {
        method: currentSettings ? 'PUT' : 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          enabled,
          threshold: enabled ? numThreshold : 0,
          amount: enabled ? numAmount : 0
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update auto-recharge settings');
      }

      setSuccess('Auto-recharge settings updated successfully');
      
      // Wait a moment to show success message before closing
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1500);
    } catch (error) {
      console.error('Error updating auto-recharge:', error);
      setError(error instanceof Error ? error.message : 'Failed to update auto-recharge settings');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50">
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
                  <Zap className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">Auto-Recharge Settings</h2>
                  <p className="text-sm text-gray-500">Automatically add funds when balance is low</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* Enable/Disable Toggle */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-medium text-gray-900">Enable Auto-Recharge</h3>
                <p className="text-sm text-gray-500">Automatically add funds when balance drops below threshold</p>
              </div>
              <button
                onClick={() => setEnabled(!enabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  enabled ? 'bg-blue-600' : 'bg-gray-200'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {enabled && (
              <>
                {/* Threshold Amount */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Threshold Amount
                  </label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="number"
                      value={threshold}
                      onChange={(e) => setThreshold(e.target.value)}
                      placeholder="20.00"
                      min="1"
                      step="0.01"
                      className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Auto-recharge will trigger when balance falls below this amount
                  </p>
                </div>

                {/* Recharge Amount */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Recharge Amount
                  </label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="50.00"
                      min="1"
                      step="0.01"
                      className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Amount to add to your account when auto-recharge triggers
                  </p>
                </div>

                {/* Preview */}
                <div className="bg-blue-50 p-4 rounded-lg">
                  <h4 className="font-medium text-blue-900 mb-2">Auto-Recharge Preview</h4>
                  <p className="text-sm text-blue-700">
                    When your balance drops below <strong>${threshold}</strong>, we'll automatically add <strong>${amount}</strong> to your account.
                  </p>
                </div>
              </>
            )}

            {error && (
              <div className="p-4 bg-red-50 text-red-700 rounded-lg text-sm">
                {error}
              </div>
            )}
            
            {success && (
              <div className="p-4 bg-green-50 text-green-700 rounded-lg text-sm flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                <p>{success}</p>
              </div>
            )}
          </div>

          <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={loading}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Settings className="w-4 h-4" />
                  Save Settings
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}