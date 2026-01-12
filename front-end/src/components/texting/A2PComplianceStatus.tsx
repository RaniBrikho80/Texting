import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { textingApi } from '../../services/texting/textingApi';

interface A2PStatus {
  isRegistered: boolean;
  overallStatus: string;
  brandStatus: string | null;
  campaignStatus: string | null;
  textingEnabled: boolean;
  throughputLimit: number | null;
  useCase: string | null;
  businessName: string | null;
}

interface A2PComplianceStatusProps {
  onStartRegistration?: () => void;
  compact?: boolean;
  showActions?: boolean;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bgColor: string }> = {
  not_started: { label: 'Not Registered', color: 'text-gray-400', bgColor: 'bg-gray-500/20' },
  draft: { label: 'Draft', color: 'text-gray-400', bgColor: 'bg-gray-500/20' },
  brand_submitted: { label: 'Brand Under Review', color: 'text-amber-400', bgColor: 'bg-amber-500/20' },
  brand_approved: { label: 'Brand Approved', color: 'text-blue-400', bgColor: 'bg-blue-500/20' },
  campaign_submitted: { label: 'Campaign Under Review', color: 'text-amber-400', bgColor: 'bg-amber-500/20' },
  campaign_approved: { label: 'Campaign Approved', color: 'text-emerald-400', bgColor: 'bg-emerald-500/20' },
  active: { label: 'Active', color: 'text-emerald-400', bgColor: 'bg-emerald-500/20' },
  needs_changes: { label: 'Action Required', color: 'text-red-400', bgColor: 'bg-red-500/20' },
  suspended: { label: 'Suspended', color: 'text-red-400', bgColor: 'bg-red-500/20' },
  failed: { label: 'Failed', color: 'text-red-400', bgColor: 'bg-red-500/20' },
};

export function A2PComplianceStatus({ 
  onStartRegistration, 
  compact = false,
  showActions = true 
}: A2PComplianceStatusProps) {
  const [status, setStatus] = useState<A2PStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchStatus();
  }, []);

  const fetchStatus = async () => {
    try {
      setLoading(true);
      const data = await textingApi.a2p.getStatus();
      
      if (data?.success === false) {
        setStatus({
          isRegistered: false,
          overallStatus: 'not_started',
          brandStatus: null,
          campaignStatus: null,
          textingEnabled: false,
          throughputLimit: null,
          useCase: null,
          businessName: null,
        });
        return;
      }

      if (data?.exists === false || !data?.registration) {
        setStatus({
          isRegistered: false,
          overallStatus: 'not_started',
          brandStatus: null,
          campaignStatus: null,
          textingEnabled: false,
          throughputLimit: null,
          useCase: null,
          businessName: null,
        });
        return;
      }

      const registration = data.registration;
      setStatus({
        isRegistered: !!registration.trust_hub_brand_sid,
        overallStatus: registration.overall_status || 'not_started',
        brandStatus: registration.trust_hub_brand_status,
        campaignStatus: registration.campaign_status,
        textingEnabled: registration.texting_enabled || false,
        throughputLimit: registration.throughput_messages_per_second,
        useCase: registration.campaign_use_case,
        businessName: registration.trust_hub_business_name,
      });
    } catch (err) {
      console.error('Failed to fetch A2P status:', err);
      setError('Unable to load compliance status');
      setStatus({
        isRegistered: false,
        overallStatus: 'not_started',
        brandStatus: null,
        campaignStatus: null,
        textingEnabled: false,
        throughputLimit: null,
        useCase: null,
        businessName: null,
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className={`${compact ? 'p-2' : 'p-4'} bg-white/5 rounded-xl border border-white/10`}>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded-full bg-gray-500/30 animate-pulse" />
          <span className="text-sm text-gray-400">Checking compliance status...</span>
        </div>
      </div>
    );
  }

  if (error && !status) {
    return (
      <div className={`${compact ? 'p-2' : 'p-4'} bg-red-500/10 rounded-xl border border-red-500/20`}>
        <span className="text-sm text-red-400">{error}</span>
      </div>
    );
  }

  const statusConfig = STATUS_CONFIG[status?.overallStatus || 'not_started'] || STATUS_CONFIG.not_started;
  const isCompliant = status?.textingEnabled === true;
  const needsAction = ['not_started', 'draft', 'needs_changes', 'failed'].includes(status?.overallStatus || '');

  if (compact) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -5 }}
        animate={{ opacity: 1, y: 0 }}
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${statusConfig.bgColor}`}
      >
        <div className={`w-2 h-2 rounded-full ${isCompliant ? 'bg-emerald-400' : needsAction ? 'bg-amber-400' : 'bg-blue-400'} ${!isCompliant && !needsAction ? 'animate-pulse' : ''}`} />
        <span className={`text-xs font-medium ${statusConfig.color}`}>
          {statusConfig.label}
        </span>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`p-4 rounded-xl border ${
        isCompliant 
          ? 'bg-emerald-500/10 border-emerald-500/20' 
          : needsAction 
            ? 'bg-amber-500/10 border-amber-500/20'
            : 'bg-blue-500/10 border-blue-500/20'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
            <div className={`w-3 h-3 rounded-full ${
              isCompliant ? 'bg-emerald-400' : needsAction ? 'bg-amber-400' : 'bg-blue-400'
            } ${!isCompliant && !needsAction ? 'animate-pulse' : ''}`} />
            <h4 className={`font-semibold ${statusConfig.color}`}>
              A2P 10DLC Compliance: {statusConfig.label}
            </h4>
          </div>

          {status?.businessName && (
            <p className="text-sm text-gray-400 mb-2">
              Registered as: <span className="text-white/80">{status.businessName}</span>
            </p>
          )}

          {status?.useCase && (
            <p className="text-sm text-gray-400 mb-2">
              Use Case: <span className="text-white/80">{status.useCase}</span>
            </p>
          )}

          {status?.throughputLimit && (
            <p className="text-sm text-gray-400 mb-2">
              Throughput: <span className="text-white/80">{status.throughputLimit} msg/sec</span>
            </p>
          )}

          {!isCompliant && (
            <p className="text-sm text-gray-400 mt-3">
              {status?.overallStatus === 'not_started' || status?.overallStatus === 'draft'
                ? 'Complete A2P registration to send SMS messages. This is required by carriers for business texting.'
                : status?.overallStatus === 'needs_changes' || status?.overallStatus === 'failed'
                  ? 'Your registration requires attention. Please review and update your information.'
                  : 'Your registration is being processed. This typically takes 1-5 business days.'}
            </p>
          )}
        </div>

        {showActions && needsAction && onStartRegistration && (
          <button
            onClick={onStartRegistration}
            className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
          >
            {status?.overallStatus === 'not_started' || status?.overallStatus === 'draft'
              ? 'Start Registration'
              : 'Review Registration'}
          </button>
        )}
      </div>

      {!isCompliant && !needsAction && (
        <div className="mt-4 pt-3 border-t border-white/10">
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ 
                  width: status?.overallStatus === 'brand_submitted' ? '33%' 
                       : status?.overallStatus === 'brand_approved' ? '50%'
                       : status?.overallStatus === 'campaign_submitted' ? '66%'
                       : status?.overallStatus === 'campaign_approved' || status?.overallStatus === 'active' ? '100%'
                       : '0%'
                }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full"
              />
            </div>
            <span className="text-xs text-gray-400 whitespace-nowrap">
              {status?.overallStatus === 'brand_submitted' ? 'Step 1/3'
               : status?.overallStatus === 'brand_approved' ? 'Step 2/3'
               : status?.overallStatus === 'campaign_submitted' ? 'Step 3/3'
               : status?.overallStatus === 'campaign_approved' || status?.overallStatus === 'active' ? 'Complete'
               : 'Not Started'}
            </span>
          </div>
        </div>
      )}
    </motion.div>
  );
}

export function A2PComplianceBadge() {
  const [status, setStatus] = useState<'loading' | 'compliant' | 'pending' | 'action_required'>('loading');

  useEffect(() => {
    checkStatus();
  }, []);

  const checkStatus = async () => {
    try {
      const data = await textingApi.a2p.getStatus();
      
      if (data?.success === false || data?.exists === false || !data?.registration) {
        setStatus('action_required');
        return;
      }
      
      const registration = data.registration;
      if (registration?.texting_enabled) {
        setStatus('compliant');
      } else if (['not_started', 'draft', 'needs_changes', 'failed'].includes(registration?.overall_status)) {
        setStatus('action_required');
      } else {
        setStatus('pending');
      }
    } catch {
      setStatus('action_required');
    }
  };

  const config = {
    loading: { bg: 'bg-gray-500/20', text: 'text-gray-400', label: 'Checking...', dot: 'bg-gray-400' },
    compliant: { bg: 'bg-emerald-500/20', text: 'text-emerald-400', label: 'A2P Compliant', dot: 'bg-emerald-400' },
    pending: { bg: 'bg-blue-500/20', text: 'text-blue-400', label: 'A2P Pending', dot: 'bg-blue-400 animate-pulse' },
    action_required: { bg: 'bg-amber-500/20', text: 'text-amber-400', label: 'A2P Required', dot: 'bg-amber-400' },
  }[status];

  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}

export default A2PComplianceStatus;
