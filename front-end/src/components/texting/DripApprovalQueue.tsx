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
  Eye,
  MessageSquare,
  Building2,
} from 'lucide-react';
import { dripApi } from '../../services/texting/dripApi';
import type { DripCampaignWithSteps } from '../../types/texting/drip-campaigns';
import { format } from 'date-fns';
import { useOrganization } from '../../lib/context';
import { useNotifications } from '../NotificationSystem';
import { ConfirmationModal } from '../ui/ConfirmationModal';
import { KanbanColumnSkeleton } from '../ui/TextingSkeletons';

export function DripApprovalQueue() {
  console.log('[DripApprovalQueue] Component rendering');
  const { organization } = useOrganization();
  const { addNotification } = useNotifications();
  const [campaigns, setCampaigns] = useState<DripCampaignWithSteps[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(null);
  const [inReviewIds, setInReviewIds] = useState<Set<string>>(new Set());
  const [approvedRecent, setApprovedRecent] = useState<DripCampaignWithSteps[]>([]);
  const [rejectedRecent, setRejectedRecent] = useState<DripCampaignWithSteps[]>([]);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<DripCampaignWithSteps | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  console.log('[DripApprovalQueue] Organization:', organization?.id);

  // Group campaigns by Kanban columns
  const pendingCampaigns = campaigns.filter(c => !inReviewIds.has(c.id));
  const inReviewCampaigns = campaigns.filter(c => inReviewIds.has(c.id));

  useEffect(() => {
    console.log('[DripApprovalQueue] useEffect triggered');
    loadPendingCampaigns();
  }, [organization?.id]);

  const loadPendingCampaigns = async () => {
    try {
      console.log('[DripApprovalQueue] Loading campaigns...');
      setLoading(true);
      setError(null);
      const data = await dripApi.fetchPendingDripCampaigns();
      console.log('[DripApprovalQueue] Received data:', data);
      setCampaigns(data);
    } catch (err: any) {
      console.error('[DripApprovalQueue] Error:', err);
      setError(err.response?.data?.error || 'Failed to load pending campaigns');
    } finally {
      setLoading(false);
    }
  };

  const handleExpand = async (campaign: DripCampaignWithSteps) => {
    if (expandedCampaignId === campaign.id) {
      setExpandedCampaignId(null);
    } else {
      // Move to "In Review" column when opened
      if (!inReviewIds.has(campaign.id)) {
        try {
          const details = await dripApi.fetchDripCampaignDetails(campaign.id);
          const updatedCampaigns = campaigns.map(c =>
            c.id === campaign.id ? details : c
          );
          setCampaigns(updatedCampaigns);
          setInReviewIds(prev => new Set(prev).add(campaign.id));
        } catch (err: any) {
          console.error('Failed to load campaign details:', err);
          setInReviewIds(prev => new Set(prev).add(campaign.id));
        }
      }
      setExpandedCampaignId(campaign.id);
    }
  };

  const handleApproveClick = (campaign: DripCampaignWithSteps) => {
    setSelectedCampaign(campaign);
    setShowApproveConfirm(true);
  };

  const handleApproveConfirm = async () => {
    if (!selectedCampaign) return;

    try {
      setActionLoading(true);
      setActionError(null);
      await dripApi.approveDripCampaign(selectedCampaign.id);
      
      // Move to approved column
      setApprovedRecent(prev => [{ ...selectedCampaign, status: 'approved' as const }, ...prev].slice(0, 10));
      setCampaigns(prev => prev.filter(c => c.id !== selectedCampaign.id));
      setInReviewIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(selectedCampaign.id);
        return newSet;
      });
      setExpandedCampaignId(null);
      setShowApproveConfirm(false);
      addNotification({
        type: 'success',
        title: 'Campaign Approved',
        message: `"${selectedCampaign.name}" has been approved and is now live`,
        duration: 5000
      });
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Failed to approve campaign';
      setActionError(errorMsg);
      addNotification({
        type: 'error',
        title: 'Approval Failed',
        message: errorMsg,
        duration: 5000
      });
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
      
      // Move to rejected column
      setRejectedRecent(prev => [{ ...selectedCampaign, status: 'rejected' as const }, ...prev].slice(0, 10));
      setCampaigns(prev => prev.filter(c => c.id !== selectedCampaign.id));
      setInReviewIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(selectedCampaign.id);
        return newSet;
      });
      setShowRejectModal(false);
      setExpandedCampaignId(null);
      addNotification({
        type: 'success',
        title: 'Campaign Rejected',
        message: `"${selectedCampaign.name}" has been rejected`,
        duration: 5000
      });
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Failed to reject campaign';
      setActionError(errorMsg);
      addNotification({
        type: 'error',
        title: 'Rejection Failed',
        message: errorMsg,
        duration: 5000
      });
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
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <KanbanColumnSkeleton />
        <KanbanColumnSkeleton />
        <KanbanColumnSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <SparklesIcon className="w-7 h-7 text-emerald-400" />
            Drip Campaign Approval Queue
          </h2>
          <p className="text-slate-400 mt-1">
            Review and approve drip campaigns from all organizations
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="px-4 py-2 bg-slate-900/60 backdrop-blur-xl border border-slate-700/40 rounded-xl">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse" />
              <span className="text-sm font-medium text-slate-300">{campaigns.length} Pending</span>
            </div>
          </div>
        </div>
      </motion.div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 flex items-center gap-2 backdrop-blur-sm"
        >
          <AlertCircle className="w-5 h-5" />
          {error}
        </motion.div>
      )}

      {campaigns.length === 0 && approvedRecent.length === 0 && rejectedRecent.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-20 bg-slate-900/60 backdrop-blur-xl rounded-2xl border-2 border-dashed border-slate-700/40 relative overflow-hidden"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 via-transparent to-blue-500/5" />
          <div className="relative">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-emerald-500/20 to-blue-500/20 rounded-2xl mb-6">
              <CheckCircleIcon className="w-10 h-10 text-emerald-400" />
            </div>
            <h3 className="text-2xl font-bold text-white mb-3">
              All Clear!
            </h3>
            <p className="text-slate-400 max-w-md mx-auto">
              No campaigns pending approval. New submissions from organizations will appear here for review.
            </p>
          </div>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Column 1: Pending Review */}
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-700/40">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <ClockIcon className="w-5 h-5 text-yellow-400" />
                Pending Review
              </h3>
              <span className="px-3 py-1 bg-yellow-500/20 text-yellow-300 rounded-lg text-sm font-medium">
                {pendingCampaigns.length}
              </span>
            </div>
            <div className="space-y-3">
            {pendingCampaigns.length === 0 ? (
              <div className="text-center py-12 bg-slate-900/40 backdrop-blur-xl rounded-xl border border-dashed border-slate-700/40">
                <p className="text-slate-500 text-sm">No pending campaigns</p>
              </div>
            ) : (
              pendingCampaigns.map((campaign, index) => (
            <motion.div
              key={campaign.id}
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: index * 0.08, type: "spring", stiffness: 200 }}
              whileHover={{ y: -4, transition: { duration: 0.2 } }}
              className="bg-slate-900/60 backdrop-blur-xl rounded-2xl border border-slate-700/40 overflow-hidden hover:border-emerald-500/40 hover:shadow-lg hover:shadow-emerald-500/10 transition-all group"
            >
              {/* Card Header */}
              <div className="p-6 border-b border-slate-700/40 bg-gradient-to-r from-emerald-500/5 to-blue-500/5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-white mb-1 group-hover:text-emerald-300 transition-colors line-clamp-1">
                      {campaign.name}
                    </h3>
                    {campaign.description && (
                      <p className="text-sm text-slate-400 line-clamp-2">{campaign.description}</p>
                    )}
                  </div>
                  <span className="ml-2 px-2.5 py-1 bg-yellow-500/20 text-yellow-300 rounded-lg text-xs font-medium flex-shrink-0 border border-yellow-500/30">
                    Pending
                  </span>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-400">
                  <div className="flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" />
                    <span className="capitalize">{campaign.industry_persona}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{campaign.steps?.length || 0} steps</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <ClockIcon className="w-3.5 h-3.5" />
                    <span>{format(new Date(campaign.created_at), 'MMM d')}</span>
                  </div>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-slate-400 mb-1">Entry Point</div>
                    <div className="font-medium text-slate-200">{getEntryPointLabel(campaign.entry_point)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 mb-1">Enrollments</div>
                    <div className="font-medium text-slate-200">{campaign.active_enrollment_count || 0}</div>
                  </div>
                </div>

                {/* Quick View Button */}
                <button
                  onClick={() => handleExpand(campaign)}
                  className="w-full px-4 py-2.5 bg-slate-800/60 hover:bg-slate-700/60 border border-slate-600/40 rounded-xl transition-all flex items-center justify-center gap-2 text-sm font-medium text-slate-300 hover:text-white"
                >
                  <Eye className="w-4 h-4" />
                  {expandedCampaignId === campaign.id ? 'Hide Details' : 'View Details'}
                  {expandedCampaignId === campaign.id ? (
                    <ChevronUpIcon className="w-4 h-4" />
                  ) : (
                    <ChevronDownIcon className="w-4 h-4" />
                  )}
                </button>
              </div>

              <AnimatePresence>
                {expandedCampaignId === campaign.id && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="border-t border-slate-700/40"
                  >
                    <div className="p-6 space-y-5 bg-slate-800/30">
                      {/* Campaign Steps */}
                      <div>
                        <h4 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
                          <MessageSquare className="w-4 h-4 text-emerald-400" />
                          Message Sequence ({campaign.steps?.length || 0} steps)
                        </h4>
                        <div className="space-y-2.5">
                          {campaign.steps?.map((step) => (
                            <div
                              key={step.id}
                              className="bg-slate-900/40 rounded-xl border border-slate-700/40 p-4"
                            >
                              <div className="flex items-start gap-3">
                                <div className="flex-shrink-0 w-7 h-7 bg-gradient-to-br from-emerald-500/20 to-blue-500/20 text-emerald-300 rounded-lg flex items-center justify-center font-bold text-sm">
                                  {step.step_order}
                                </div>
                                <div className="flex-1 space-y-2">
                                  <div className="text-sm text-slate-200 leading-relaxed">
                                    {step.message_template}
                                  </div>
                                  <div className="flex items-center gap-3 text-xs">
                                    <span className="px-2 py-1 bg-blue-500/10 text-blue-300 rounded-md border border-blue-500/20">
                                      Delay: {formatDelay(step.delay_minutes)}
                                    </span>
                                    {step.send_only_if_no_reply && (
                                      <span className="px-2 py-1 bg-orange-500/20 text-orange-300 rounded-md border border-orange-500/30">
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
                        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 text-sm flex items-center gap-2">
                          <AlertCircle className="w-4 h-4" />
                          {actionError}
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="flex items-center gap-3 pt-4 border-t border-slate-700/40">
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => handleRejectClick(campaign)}
                          disabled={actionLoading}
                          className="flex-1 px-5 py-3 bg-gradient-to-r from-red-600/20 to-red-700/20 text-red-300 rounded-xl hover:from-red-600/30 hover:to-red-700/30 transition-all flex items-center justify-center gap-2 font-medium border border-red-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <XCircleIcon className="w-5 h-5" />
                          Reject
                        </motion.button>
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => handleApproveClick(campaign)}
                          disabled={actionLoading}
                          className="flex-1 px-5 py-3 bg-gradient-to-r from-emerald-600 to-emerald-700 text-white rounded-xl hover:from-emerald-700 hover:to-emerald-800 transition-all flex items-center justify-center gap-2 font-medium shadow-lg shadow-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {actionLoading ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <CheckCircleIcon className="w-5 h-5" />
                          )}
                          Approve Campaign
                        </motion.button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))
            )}
            </div>
          </div>
          
          {/* Column 2: In Review */}
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-700/40">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Eye className="w-5 h-5 text-blue-400" />
                In Review
              </h3>
              <span className="px-3 py-1 bg-blue-500/20 text-blue-300 rounded-lg text-sm font-medium">
                {inReviewCampaigns.length}
              </span>
            </div>
            <div className="space-y-3">
            {inReviewCampaigns.length === 0 ? (
              <div className="text-center py-12 bg-slate-900/40 backdrop-blur-xl rounded-xl border border-dashed border-slate-700/40">
                <p className="text-slate-500 text-sm">Click a campaign to start review</p>
              </div>
            ) : (
              inReviewCampaigns.map((campaign) => (
                <motion.div key={campaign.id} className="bg-slate-900/60 backdrop-blur-xl rounded-xl border border-blue-500/40 overflow-hidden">
                  <div className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="font-semibold text-white text-sm">{campaign.name}</h4>
                      <span className="px-2 py-0.5 bg-blue-500/20 text-blue-300 rounded text-xs border border-blue-500/30">
                        Reviewing
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mb-3">{campaign.steps?.length || 0} steps • {campaign.industry_persona}</p>
                    <button
                      onClick={() => handleExpand(campaign)}
                      className="text-xs text-blue-400 hover:text-blue-300 font-medium"
                    >
                      {expandedCampaignId === campaign.id ? '↑ Collapse' : '↓ View Full Details'}
                    </button>
                  </div>

                  <AnimatePresence>
                    {expandedCampaignId === campaign.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="border-t border-slate-700/40"
                      >
                        <div className="p-4 space-y-4 bg-slate-800/30">
                          <div>
                            <h5 className="text-xs font-semibold text-slate-200 mb-2 flex items-center gap-1">
                              <MessageSquare className="w-3 h-3" />
                              Message Sequence
                            </h5>
                            <div className="space-y-2">
                              {campaign.steps?.map((step) => (
                                <div key={step.id} className="bg-slate-900/40 rounded-lg p-3 text-xs">
                                  <div className="flex gap-2">
                                    <span className="flex-shrink-0 w-5 h-5 bg-blue-500/20 text-blue-300 rounded flex items-center justify-center font-bold text-[10px]">
                                      {step.step_order}
                                    </span>
                                    <div className="flex-1">
                                      <p className="text-slate-200 leading-relaxed mb-1">{step.message_template}</p>
                                      <span className="text-slate-500">Delay: {formatDelay(step.delay_minutes)}</span>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="flex gap-2 pt-2">
                            <button
                              onClick={() => handleRejectClick(campaign)}
                              disabled={actionLoading}
                              className="flex-1 px-4 py-2 bg-red-600/20 text-red-300 rounded-lg hover:bg-red-600/30 text-xs font-medium border border-red-500/30"
                            >
                              Reject
                            </button>
                            <button
                              onClick={() => handleApproveClick(campaign)}
                              disabled={actionLoading}
                              className="flex-1 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-xs font-medium"
                            >
                              Approve
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))
            )}
            </div>
          </div>
          
          {/* Column 3: Recently Actioned */}
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-700/40">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <CheckCircleIcon className="w-5 h-5 text-emerald-400" />
                Recently Actioned
              </h3>
              <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 rounded-lg text-sm font-medium">
                {approvedRecent.length + rejectedRecent.length}
              </span>
            </div>
            <div className="space-y-3">
            {approvedRecent.length === 0 && rejectedRecent.length === 0 ? (
              <div className="text-center py-12 bg-slate-900/40 backdrop-blur-xl rounded-xl border border-dashed border-slate-700/40">
                <p className="text-slate-500 text-sm">Recent decisions will appear here</p>
              </div>
            ) : (
              <>
                {approvedRecent.map((campaign) => (
                  <div key={campaign.id} className="bg-slate-900/60 backdrop-blur-xl rounded-xl border border-emerald-500/40 p-4">
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="font-semibold text-white text-sm">{campaign.name}</h4>
                      <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 rounded text-xs border border-emerald-500/30 flex items-center gap-1">
                        <CheckCircleIcon className="w-3 h-3" />
                        Approved
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{campaign.steps?.length || 0} steps • {campaign.industry_persona}</p>
                  </div>
                ))}
                {rejectedRecent.map((campaign) => (
                  <div key={campaign.id} className="bg-slate-900/60 backdrop-blur-xl rounded-xl border border-red-500/40 p-4">
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="font-semibold text-white text-sm">{campaign.name}</h4>
                      <span className="px-2 py-0.5 bg-red-500/20 text-red-300 rounded text-xs border border-red-500/30 flex items-center gap-1">
                        <XCircleIcon className="w-3 h-3" />
                        Rejected
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{campaign.steps?.length || 0} steps • {campaign.industry_persona}</p>
                  </div>
                ))}
              </>
            )}
            </div>
          </div>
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

      {/* Approve Confirmation Modal */}
      {showApproveConfirm && selectedCampaign && (
        <ConfirmationModal
          isOpen={showApproveConfirm}
          onClose={() => setShowApproveConfirm(false)}
          onConfirm={handleApproveConfirm}
          title="Approve Campaign"
          message={`Are you sure you want to approve "${selectedCampaign.name}"? This campaign will become active immediately.`}
          confirmText="Approve Campaign"
          variant="primary"
          loading={actionLoading}
        />
      )}
    </div>
  );
}
