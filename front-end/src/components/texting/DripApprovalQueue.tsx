import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircleIcon,
  XCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  SparklesIcon,
  AlertCircle,
  Loader2,
  X,
} from 'lucide-react';
import { dripApi } from '../../services/texting/dripApi';
import type { DripCampaignWithSteps } from '../../types/texting/drip-campaigns';
import { format } from 'date-fns';
import { useOrganization } from '../../lib/context';

export function DripApprovalQueue() {
  const { organization } = useOrganization();
  const [campaigns, setCampaigns] = useState<DripCampaignWithSteps[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<DripCampaignWithSteps | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  console.log('[DripApprovalQueue] Component mounted/updated:', { organization: organization?.id });

  useEffect(() => {
    console.log('[DripApprovalQueue] useEffect triggered, calling loadPendingCampaigns');
    loadPendingCampaigns();
  }, [organization?.id]);

  const loadPendingCampaigns = async () => {
    try {
      console.log('[DripApprovalQueue] loadPendingCampaigns called');
      setLoading(true);
      setError(null);
      console.log('[DripApprovalQueue] About to call dripApi.fetchPendingDripCampaigns()');
      const data = await dripApi.fetchPendingDripCampaigns();
      console.log('[DripApprovalQueue] Received data:', data);
      setCampaigns(data);
    } catch (err: any) {
      console.error('[DripApprovalQueue] Error loading campaigns:', err);
      setError(err.response?.data?.error || 'Failed to load pending campaigns');
    } finally {
      setLoading(false);
    }
  };

  const handleExpand = async (campaign: DripCampaignWithSteps) => {
    if (expandedCampaignId === campaign.id) {
      setExpandedCampaignId(null);
    } else {
      try {
        const details = await dripApi.fetchDripCampaignDetails(campaign.id);
        const updatedCampaigns = campaigns.map(c =>
          c.id === campaign.id ? details : c
        );
        setCampaigns(updatedCampaigns);
        setExpandedCampaignId(campaign.id);
      } catch (err: any) {
        console.error('Failed to load campaign details:', err);
        setExpandedCampaignId(campaign.id);
      }
    }
  };

  const handleApprove = async (campaign: DripCampaignWithSteps) => {
    if (!confirm(`Are you sure you want to approve "${campaign.name}"?`)) {
      return;
    }

    try {
      setActionLoading(true);
      setActionError(null);
      await dripApi.approveDripCampaign(campaign.id);
      await loadPendingCampaigns();
      setExpandedCampaignId(null);
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to approve campaign');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectClick = (campaign: DripCampaignWithSteps) => {
    setSelectedCampaign(campaign);
    setRejectionReason('');
    setActionError(null);
    setShowRejectModal(true);
  };

  const handleRejectSubmit = async () => {
    if (!selectedCampaign || !rejectionReason.trim()) {
      setActionError('Rejection reason is required');
      return;
    }

    try {
      setActionLoading(true);
      setActionError(null);
      await dripApi.rejectDripCampaign(selectedCampaign.id, rejectionReason);
      setShowRejectModal(false);
      await loadPendingCampaigns();
      setExpandedCampaignId(null);
    } catch (err: any) {
      setActionError(err.response?.data?.error || 'Failed to reject campaign');
    } finally {
      setActionLoading(false);
    }
  };

  const formatDelay = (minutes: number): string => {
    if (minutes < 60) {
      return `${minutes} min`;
    }
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    if (hours < 24) {
      return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
    }
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
  };

  const getEntryPointLabel = (entryPoint: string): string => {
    return entryPoint === 'voice_followup' ? 'Voice Follow-up' : 'Standalone';
  };

  if (!organization?.id || (loading && campaigns.length === 0)) {
    return (
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <div
            key={i}
            className="h-24 bg-slate-900/40 backdrop-blur-xl rounded-lg border border-slate-700/40 animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <SparklesIcon className="w-7 h-7 text-blue-400" />
            Drip Campaign Approvals
          </h2>
          <p className="text-slate-400 mt-1">
            Review and approve pending drip campaigns ({campaigns.length} pending)
          </p>
        </div>
      </div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 flex items-center gap-2 backdrop-blur-sm"
        >
          <AlertCircle className="w-5 h-5" />
          {error}
        </motion.div>
      )}

      {campaigns.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-16 bg-slate-900/60 backdrop-blur-xl rounded-lg border-2 border-dashed border-slate-700/40"
        >
          <CheckCircleIcon className="w-16 h-16 text-slate-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-white mb-2">
            No drip campaigns pending approval
          </h3>
          <p className="text-slate-400">
            All campaigns have been reviewed. New campaigns will appear here when submitted.
          </p>
        </motion.div>
      ) : (
        <div className="space-y-3">
          {campaigns.map((campaign, index) => (
            <motion.div
              key={campaign.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="bg-slate-900/60 backdrop-blur-xl rounded-lg border border-slate-700/40 overflow-hidden hover:border-slate-600/60 transition-colors"
            >
              <div
                onClick={() => handleExpand(campaign)}
                className="px-6 py-4 cursor-pointer hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                      <div className="text-sm text-slate-400 mb-1">Campaign Name</div>
                      <div className="font-semibold text-white">{campaign.name}</div>
                    </div>
                    <div>
                      <div className="text-sm text-slate-400 mb-1">Industry Persona</div>
                      <div className="text-slate-200">{campaign.industry_persona}</div>
                    </div>
                    <div>
                      <div className="text-sm text-slate-400 mb-1">Entry Point</div>
                      <div className="text-slate-200">{getEntryPointLabel(campaign.entry_point)}</div>
                    </div>
                    <div>
                      <div className="text-sm text-slate-400 mb-1">Submitted</div>
                      <div className="text-slate-200">
                        {format(new Date(campaign.created_at), 'MMM d, yyyy')}
                      </div>
                    </div>
                  </div>
                  <div className="ml-4 flex items-center gap-2">
                    <span className="px-3 py-1 bg-blue-500/20 text-blue-300 rounded-full text-sm font-medium">
                      {campaign.steps?.length || 0} steps
                    </span>
                    {expandedCampaignId === campaign.id ? (
                      <ChevronUpIcon className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronDownIcon className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                </div>
              </div>

              <AnimatePresence>
                {expandedCampaignId === campaign.id && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="border-t border-slate-700/40"
                  >
                    <div className="px-6 py-6 space-y-6 bg-slate-800/20">
                      {campaign.description && (
                        <div>
                          <h4 className="text-sm font-semibold text-slate-300 mb-2">Description</h4>
                          <p className="text-slate-400">{campaign.description}</p>
                        </div>
                      )}

                      <div>
                        <h4 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                          <ClockIcon className="w-4 h-4" />
                          Campaign Steps ({campaign.steps?.length || 0})
                        </h4>
                        <div className="space-y-3">
                          {campaign.steps?.map((step) => (
                            <div
                              key={step.id}
                              className="bg-slate-900/60 backdrop-blur-sm rounded-lg border border-slate-700/40 p-4"
                            >
                              <div className="flex items-start gap-4">
                                <div className="flex-shrink-0 w-8 h-8 bg-blue-500/20 text-blue-300 rounded-full flex items-center justify-center font-semibold text-sm">
                                  {step.step_order}
                                </div>
                                <div className="flex-1 space-y-2">
                                  <div className="text-slate-200">
                                    {step.message_template.length > 100
                                      ? `${step.message_template.substring(0, 100)}...`
                                      : step.message_template}
                                  </div>
                                  <div className="flex items-center gap-4 text-sm">
                                    <span className="text-slate-400">
                                      Delay: <span className="text-slate-300">{formatDelay(step.delay_minutes)}</span>
                                    </span>
                                    {step.send_only_if_no_reply && (
                                      <span className="px-2 py-1 bg-orange-500/20 text-orange-300 rounded text-xs">
                                        Only if no reply
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {actionError && (
                        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 text-sm flex items-center gap-2">
                          <AlertCircle className="w-4 h-4" />
                          {actionError}
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-700/40">
                        <button
                          onClick={() => handleRejectClick(campaign)}
                          disabled={actionLoading}
                          className="px-6 py-2.5 bg-red-600/20 text-red-300 rounded-lg hover:bg-red-600/30 transition-colors flex items-center gap-2 font-medium border border-red-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <XCircleIcon className="w-5 h-5" />
                          Reject
                        </button>
                        <button
                          onClick={() => handleApprove(campaign)}
                          disabled={actionLoading}
                          className="px-6 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2 font-medium shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {actionLoading ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <CheckCircleIcon className="w-5 h-5" />
                          )}
                          Approve
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {showRejectModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => !actionLoading && setShowRejectModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-700/40 rounded-lg p-6 max-w-md w-full shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <XCircleIcon className="w-6 h-6 text-red-400" />
                  Reject Campaign
                </h3>
                <button
                  onClick={() => !actionLoading && setShowRejectModal(false)}
                  disabled={actionLoading}
                  className="text-slate-400 hover:text-slate-200 transition-colors disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-slate-400 mb-4">
                Please provide a reason for rejecting "{selectedCampaign?.name}":
              </p>

              <textarea
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Enter rejection reason (required)..."
                rows={4}
                disabled={actionLoading}
                className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/40 focus:border-red-500/40 disabled:opacity-50 resize-none"
              />

              {actionError && (
                <div className="mt-3 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  {actionError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowRejectModal(false)}
                  disabled={actionLoading}
                  className="px-4 py-2 bg-slate-700/60 text-slate-200 rounded-lg hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRejectSubmit}
                  disabled={actionLoading || !rejectionReason.trim()}
                  className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {actionLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Rejecting...
                    </>
                  ) : (
                    <>
                      <XCircleIcon className="w-4 h-4" />
                      Reject Campaign
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
