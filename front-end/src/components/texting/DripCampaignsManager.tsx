import { useState, useEffect } from 'react';
import { Plus, Play, Pause, Edit, Trash2, Users, MessageSquare, CheckCircle, XCircle, Clock, AlertCircle, Zap } from 'lucide-react';
import { motion } from 'framer-motion';
import { textingApi } from '../../services/texting/textingApi';
import { DripCampaignCreationWizard } from './DripCampaignCreationWizard';
import type { DripCampaignWithSteps } from '../../types/texting/drip-campaigns';
import { useNotifications } from '../NotificationSystem';
import { ConfirmationModal } from '../ui/ConfirmationModal';
import { CampaignCardSkeleton } from '../ui/TextingSkeletons';

export function DripCampaignsManager() {
  const [campaigns, setCampaigns] = useState<DripCampaignWithSteps[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreationWizard, setShowCreationWizard] = useState(false);
  const [voiceCampaigns] = useState<Array<{ id: string; name: string }>>([]);
  const { addNotification } = useNotifications();
  
  // Confirmation modal state
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    isOpen: boolean;
    campaignId: string | null;
    campaignName: string | null;
    isDeleting: boolean;
  }>({
    isOpen: false,
    campaignId: null,
    campaignName: null,
    isDeleting: false
  });

  const loadCampaigns = async () => {
    try {
      setLoading(true);
      const data = await textingApi.dripCampaigns.list();
      setCampaigns(data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load drip campaigns');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCampaigns();
  }, []);

  const handleActivate = async (id: string) => {
    try {
      await textingApi.dripCampaigns.activate(id);
      await loadCampaigns();
      addNotification({
        type: 'success',
        title: 'Campaign Activated',
        message: 'The drip campaign has been activated successfully',
        duration: 4000
      });
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Activation Failed',
        message: err.response?.data?.error || 'Failed to activate campaign',
        duration: 5000
      });
    }
  };

  const handlePause = async (id: string) => {
    try {
      await textingApi.dripCampaigns.pause(id);
      await loadCampaigns();
      addNotification({
        type: 'success',
        title: 'Campaign Paused',
        message: 'The drip campaign has been paused successfully',
        duration: 4000
      });
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Pause Failed',
        message: err.response?.data?.error || 'Failed to pause campaign',
        duration: 5000
      });
    }
  };

  const handleDelete = (id: string, name: string) => {
    setDeleteConfirmation({
      isOpen: true,
      campaignId: id,
      campaignName: name,
      isDeleting: false
    });
  };

  const confirmDelete = async () => {
    if (!deleteConfirmation.campaignId || !deleteConfirmation.campaignName) return;

    setDeleteConfirmation(prev => ({ ...prev, isDeleting: true }));
    
    try {
      await textingApi.dripCampaigns.delete(deleteConfirmation.campaignId);
      await loadCampaigns();
      addNotification({
        type: 'success',
        title: 'Campaign Deleted',
        message: `"${deleteConfirmation.campaignName}" has been deleted successfully`,
        duration: 4000
      });
      setDeleteConfirmation({ isOpen: false, campaignId: null, campaignName: null, isDeleting: false });
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Delete Failed',
        message: err.response?.data?.error || 'Failed to delete campaign',
        duration: 5000
      });
      setDeleteConfirmation(prev => ({ ...prev, isDeleting: false }));
    }
  };

  const getStatusBadge = (status: string) => {
    const badges = {
      draft: { color: 'bg-slate-700/40 text-slate-300', icon: Edit },
      pending_approval: { color: 'bg-yellow-500/20 text-yellow-300', icon: Clock },
      approved: { color: 'bg-green-500/20 text-green-300', icon: CheckCircle },
      active: { color: 'bg-blue-500/20 text-blue-300', icon: Play },
      paused: { color: 'bg-orange-500/20 text-orange-300', icon: Pause },
      completed: { color: 'bg-slate-700/40 text-slate-300', icon: CheckCircle },
      rejected: { color: 'bg-red-500/20 text-red-300', icon: XCircle },
    };

    const badge = badges[status as keyof typeof badges] || badges.draft;
    const Icon = badge.icon;

    return (
      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium ${badge.color}`}>
        <Icon className="w-3 h-3" />
        {status.replace('_', ' ').toUpperCase()}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-white">Drip Campaigns</h2>
            <p className="text-slate-400 mt-1">Create and manage automated text message sequences</p>
          </div>
        </div>
        <CampaignCardSkeleton count={3} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex items-center justify-between"
      >
        <div>
          <h2 className="text-2xl font-bold text-white">Drip Campaigns</h2>
          <p className="text-slate-400 mt-1">Create and manage automated text message sequences</p>
        </div>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setShowCreationWizard(true)}
          className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all flex items-center gap-2 shadow-lg shadow-blue-500/20"
        >
          <Plus className="w-5 h-5" />
          New Campaign
        </motion.button>
      </motion.div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 flex items-center gap-2 backdrop-blur-sm">
          <AlertCircle className="w-5 h-5" />
          {error}
        </div>
      )}

      {campaigns.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="text-center py-20 bg-slate-900/60 backdrop-blur-xl rounded-2xl border-2 border-dashed border-slate-700/40 relative overflow-hidden"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 via-transparent to-purple-500/5" />
          <div className="relative">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
              className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-blue-500/20 to-purple-500/20 rounded-2xl mb-6 relative"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-purple-500/10 rounded-2xl blur-xl" />
              <MessageSquare className="w-10 h-10 text-blue-400 relative" />
            </motion.div>
            <h3 className="text-2xl font-bold text-white mb-3">No Drip Campaigns Yet</h3>
            <p className="text-slate-400 mb-8 max-w-md mx-auto">
              Create your first automated text campaign to engage leads with perfectly timed message sequences
            </p>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowCreationWizard(true)}
              className="px-8 py-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl hover:from-blue-700 hover:to-purple-700 transition-all inline-flex items-center gap-3 shadow-lg shadow-blue-500/25"
            >
              <Zap className="w-5 h-5" />
              Create Your First Campaign
            </motion.button>
          </div>
        </motion.div>
      ) : (
        <motion.div
          className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6"
          initial="hidden"
          animate="visible"
          variants={{
            hidden: { opacity: 0 },
            visible: {
              opacity: 1,
              transition: {
                staggerChildren: 0.1
              }
            }
          }}
        >
          {campaigns.map((campaign) => (
            <motion.div
              key={campaign.id}
              variants={{
                hidden: { opacity: 0, y: 20 },
                visible: { opacity: 1, y: 0 }
              }}
              whileHover={{ y: -4, transition: { duration: 0.2 } }}
              className="bg-slate-900/60 backdrop-blur-xl rounded-2xl border border-slate-700/40 hover:border-blue-500/40 hover:shadow-lg hover:shadow-blue-500/10 transition-all group"
            >
              <div className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-white mb-1 group-hover:text-blue-300 transition-colors">{campaign.name}</h3>
                    {campaign.description && (
                      <p className="text-sm text-slate-400 line-clamp-2">{campaign.description}</p>
                    )}
                  </div>
                  {getStatusBadge(campaign.status)}
                </div>

                <div className="space-y-3 mb-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400 flex items-center gap-1">
                      <MessageSquare className="w-4 h-4" />
                      Steps
                    </span>
                    <span className="font-medium text-white">{campaign.steps?.length || 0}</span>
                  </div>
                  
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Users className="w-4 h-4" />
                      Active Enrollments
                    </span>
                    <span className="font-medium text-white">{campaign.active_enrollment_count || 0}</span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">Entry Point</span>
                    <span className="font-medium text-white">
                      {campaign.entry_point === 'voice_followup' ? 'Voice Follow-up' : 'Standalone'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">Persona</span>
                    <span className="font-medium text-white capitalize">{campaign.industry_persona}</span>
                  </div>
                </div>

                <div className="flex gap-2 pt-4 border-t border-slate-700/40">
                  {campaign.status === 'active' ? (
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handlePause(campaign.id)}
                      className="flex-1 px-4 py-2.5 bg-gradient-to-r from-orange-500/20 to-orange-600/20 text-orange-300 rounded-xl hover:from-orange-500/30 hover:to-orange-600/30 transition-all flex items-center justify-center gap-2 text-sm font-medium border border-orange-500/20"
                    >
                      <Pause className="w-4 h-4" />
                      Pause
                    </motion.button>
                  ) : campaign.status === 'approved' || campaign.status === 'paused' ? (
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleActivate(campaign.id)}
                      className="flex-1 px-4 py-2.5 bg-gradient-to-r from-blue-500/20 to-blue-600/20 text-blue-300 rounded-xl hover:from-blue-500/30 hover:to-blue-600/30 transition-all flex items-center justify-center gap-2 text-sm font-medium border border-blue-500/20"
                    >
                      <Play className="w-4 h-4" />
                      Activate
                    </motion.button>
                  ) : null}

                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleDelete(campaign.id, campaign.name)}
                    className="px-4 py-2.5 text-red-300 hover:bg-red-500/20 rounded-xl transition-all flex items-center gap-2 text-sm font-medium border border-transparent hover:border-red-500/20"
                  >
                    <Trash2 className="w-4 h-4" />
                  </motion.button>
                </div>
              </div>

              {campaign.steps && campaign.steps.length > 0 && (
                <div className="border-t border-slate-700/40 p-4 bg-slate-800/40">
                  <h4 className="text-xs font-semibold text-slate-300 mb-2">Message Sequence</h4>
                  <div className="space-y-2">
                    {campaign.steps.slice(0, 3).map((step, index) => (
                      <div key={step.id} className="text-xs text-slate-400 flex items-start gap-2">
                        <span className="flex-shrink-0 w-5 h-5 bg-blue-500/20 text-blue-300 rounded-full flex items-center justify-center font-medium">
                          {index + 1}
                        </span>
                        <div className="flex-1">
                          <p className="line-clamp-1 text-slate-300">{step.message_template}</p>
                          {step.delay_minutes > 0 && (
                            <p className="text-slate-500 mt-1">
                              Delay: {step.delay_minutes < 60 ? `${step.delay_minutes}m` : 
                                     step.delay_minutes < 1440 ? `${Math.floor(step.delay_minutes / 60)}h` :
                                     `${Math.floor(step.delay_minutes / 1440)}d`}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                    {campaign.steps.length > 3 && (
                      <p className="text-xs text-slate-500 pl-7">+ {campaign.steps.length - 3} more steps</p>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </motion.div>
      )}

      {showCreationWizard && (
        <DripCampaignCreationWizard
          onClose={() => setShowCreationWizard(false)}
          onSuccess={loadCampaigns}
          voiceCampaigns={voiceCampaigns}
        />
      )}

      <ConfirmationModal
        isOpen={deleteConfirmation.isOpen}
        isLoading={deleteConfirmation.isDeleting}
        onClose={() => setDeleteConfirmation({ isOpen: false, campaignId: null, campaignName: null, isDeleting: false })}
        onConfirm={confirmDelete}
        variant="destructive"
        title="Delete Campaign"
        message={`Are you sure you want to delete "${deleteConfirmation.campaignName}"? This action cannot be undone and will permanently remove all campaign data and message sequences.`}
        confirmText="Delete Campaign"
        cancelText="Cancel"
        icon={<Trash2 className="w-6 h-6 text-red-400" />}
      />
    </div>
  );
}
