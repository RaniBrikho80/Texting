import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Gauge, RefreshCw, AlertTriangle, CheckCircle } from 'lucide-react';
import { useOrganization } from '../lib/context';

interface CampaignDialRateControlProps {
  campaignId: string;
  currentDialRate: number;
  isActive: boolean;
  onUpdate?: (newRate: number) => void;
}

interface CpsBudget {
  cps_limit: number;
  used_cps: number;
  available_cps: number;
  active_campaigns: { id: string; name: string; dial_rate: number; status: string }[];
}

export default function CampaignDialRateControl({ 
  campaignId, 
  currentDialRate, 
  isActive,
  onUpdate 
}: CampaignDialRateControlProps) {
  const { organization } = useOrganization();
  const [dialRate, setDialRate] = useState(currentDialRate || 1);
  const [cpsBudget, setCpsBudget] = useState<CpsBudget | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    setDialRate(currentDialRate || 1);
  }, [currentDialRate]);

  useEffect(() => {
    fetchCpsBudget();
  }, [organization?.id]);

  const fetchCpsBudget = async () => {
    if (!organization?.id) return;
    
    setLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/cps-budget`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id
        }
      });

      if (response.ok) {
        const data = await response.json();
        setCpsBudget(data);
      }
    } catch (err) {
      console.error('Error fetching CPS budget:', err);
    } finally {
      setLoading(false);
    }
  };

  const maxAvailable = cpsBudget 
    ? cpsBudget.available_cps + (isActive ? currentDialRate : 0) 
    : 1;

  const handleDialRateChange = (newRate: number) => {
    const clampedRate = Math.max(0.1, Math.min(newRate, maxAvailable));
    setDialRate(clampedRate);
    setError(null);
  };

  const handleSave = async () => {
    if (!organization?.id) return;
    
    if (dialRate > maxAvailable) {
      setError(`Dial rate (${dialRate} CPS) exceeds available budget (${maxAvailable.toFixed(1)} CPS)`);
      return;
    }
    
    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaignId}/dial-rate`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ dial_rate: dialRate })
      });

      const data = await response.json();

      if (response.ok) {
        setSuccess(true);
        setCpsBudget(prev => prev ? { ...prev, ...data.cps_budget } : null);
        onUpdate?.(dialRate);
        setTimeout(() => setSuccess(false), 3000);
      } else {
        setError(data.message || 'Failed to update dial rate');
      }
    } catch (err) {
      setError('Failed to update dial rate');
    } finally {
      setSaving(false);
    }
  };

  const usedPercentage = cpsBudget 
    ? ((cpsBudget.used_cps - (isActive ? currentDialRate : 0) + dialRate) / cpsBudget.cps_limit) * 100 
    : 0;

  return (
    <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700 p-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Gauge className="w-5 h-5 text-orange-500" />
          <h4 className="font-semibold text-white">Dial Rate Control</h4>
        </div>
        <button
          onClick={fetchCpsBudget}
          disabled={loading}
          className="p-1.5 hover:bg-slate-700 rounded-lg transition-colors"
        >
          <RefreshCw className={`w-4 h-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {cpsBudget && (
        <div className="mb-4">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-slate-400">Organization CPS Budget</span>
            <span className="text-white font-medium">
              {cpsBudget.used_cps.toFixed(1)} / {cpsBudget.cps_limit} CPS
            </span>
          </div>
          <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
            <motion.div
              className={`h-full rounded-full ${
                usedPercentage > 90 ? 'bg-red-500' : 
                usedPercentage > 70 ? 'bg-amber-500' : 
                'bg-green-500'
              }`}
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(usedPercentage, 100)}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
          <div className="flex justify-between text-xs mt-1">
            <span className="text-slate-500">Used by other campaigns: {(cpsBudget.used_cps - (isActive ? currentDialRate : 0)).toFixed(1)}</span>
            <span className="text-green-400">Available: {maxAvailable.toFixed(1)} CPS</span>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label className="block text-sm text-slate-400 mb-2">
            Campaign Dial Rate (calls per second)
          </label>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min="0.1"
              max={Math.max(maxAvailable, 1)}
              step="0.1"
              value={dialRate}
              onChange={(e) => handleDialRateChange(parseFloat(e.target.value))}
              className="flex-1 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
            />
            <input
              type="number"
              min="0.1"
              max={Math.max(maxAvailable, 100)}
              step="0.1"
              value={dialRate}
              onChange={(e) => handleDialRateChange(parseFloat(e.target.value) || 0.1)}
              className="w-20 px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-center"
            />
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 p-2 rounded-lg">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 text-green-400 text-sm bg-green-500/10 p-2 rounded-lg">
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
            Dial rate updated successfully
          </div>
        )}

        <div className="flex justify-between items-center">
          <span className="text-xs text-slate-500">
            {dialRate < 1 ? `~${Math.round(60 / dialRate)} seconds per call` : `${dialRate} calls per second`}
          </span>
          <button
            onClick={handleSave}
            disabled={saving || dialRate === currentDialRate}
            className="px-4 py-2 bg-orange-500 hover:bg-orange-400 disabled:bg-slate-600 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
          >
            {saving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              'Update Rate'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
