import { useState, useEffect } from 'react';
import { Plus, Play, Pause, Trash2, Calendar, Users, MessageSquare, Clock, CheckCircle, XCircle, AlertCircle, Send } from 'lucide-react';
import { motion } from 'framer-motion';
import { textingApi } from '../../services/texting/textingApi';
import { SMSScheduledCampaignWizard } from './SMSScheduledCampaignWizard';
import type { SMSScheduledCampaign } from '../../types/texting/scheduled-campaigns';
import { useNotifications } from '../NotificationSystem';
import { ConfirmationModal } from '../ui/ConfirmationModal';
import { CampaignCardSkeleton } from '../ui/TextingSkeletons';
import { format } from 'date-fns';

export function SMSScheduledCampaignsManager() {
  const [campaigns, setCampaigns] = useState<SMSScheduledCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreationWizard, setShowCreationWizard] = useState(false);
  const { addNotification } = useNotifications();
  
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
      const data = await textingApi.scheduledCampaigns.list();
      setCampaigns(data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load scheduled campaigns');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCampaigns();
  }, []);

  const handleStart = async (id: string) => {
    try {
      await textingApi.scheduledCampaigns.start(id);
      await loadCampaigns();
      addNotification({
        type: 'success',
        title: 'Campaign Started',
        message: 'The SMS campaign is now sending messages',
        duration: 4000
      });
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Start Failed',
        message: err.response?.data?.error || 'Failed to start campaign',
        duration: 5000
      });
    }
  };

  const handlePause = async (id: string) => {
    try {
      await textingApi.scheduledCampaigns.pause(id);
      await loadCampaigns();
      addNotification({
        type: 'success',
        title: 'Campaign Paused',
        message: 'The SMS campaign has been paused',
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
      await textingApi.scheduledCampaigns.delete(deleteConfirmation.campaignId);
      await loadCampaigns();
      addNotification({
        type: 'success',
        title: 'Campaign Deleted',
        message: `"${deleteConfirmation.campaignName}" has been deleted`,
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
    const badges: Record<string, { color: string; icon: typeof CheckCircle }> = {
      draft: { color: 'bg-slate-700/40 text-slate-300', icon: AlertCircle },
      scheduled: { color: 'bg-blue-500/20 text-blue-400', icon: Clock },
      running: { color: 'bg-green-500/20 text-green-400', icon: Play },
      paused: { color: 'bg-yellow-500/20 text-yellow-400', icon: Pause },
      completed: { color: 'bg-emerald-500/20 text-emerald-400', icon: CheckCircle },
      cancelled: { color: 'bg-red-500/20 text-red-400', icon: XCircle }
    };
    const badge = badges[status] || badges.draft;
    const Icon = badge.icon;
    
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${badge.color}`}>
        <Icon className="w-3 h-3" />
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  const getProgressPercentage = (campaign: SMSScheduledCampaign) => {
    if (campaign.total_leads === 0) return 0;
    return Math.round((campaign.leads_sent / campaign.total_leads) * 100);
  };

  if (showCreationWizard) {
    return (
      <SMSScheduledCampaignWizard
        onClose={() => setShowCreationWizard(false)}
        onSuccess={() => {
          setShowCreationWizard(false);
          loadCampaigns();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">Scheduled SMS Campaigns</h2>
          <p className="text-slate-400 text-sm mt-1">
            Send bulk SMS messages to leads from uploaded files
          </p>
        </div>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setShowCreationWizard(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 
                   text-white rounded-xl font-medium shadow-lg shadow-blue-500/25
                   hover:shadow-blue-500/40 transition-all duration-300"
        >
          <Plus className="w-5 h-5" />
          New Campaign
        </motion.button>
      </div>

      {loading ? (
        <div className="grid gap-4">
          {[1, 2, 3].map(i => <CampaignCardSkeleton key={i} />)}
        </div>
      ) : error ? (
        <div className="text-center py-12 bg-slate-800/30 rounded-xl border border-red-500/20">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <p className="text-red-400">{error}</p>
          <button 
            onClick={loadCampaigns}
            className="mt-4 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors"
          >
            Retry
          </button>
        </div>
      ) : campaigns.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-16 bg-slate-800/30 rounded-xl border border-slate-700/50"
        >
          <Send className="w-16 h-16 text-slate-600 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-white mb-2">No Scheduled Campaigns</h3>
          <p className="text-slate-400 mb-6 max-w-md mx-auto">
            Create your first scheduled SMS campaign to send bulk messages to your leads
          </p>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowCreationWizard(true)}
            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 
                     text-white rounded-xl font-medium"
          >
            <Plus className="w-5 h-5" />
            Create Campaign
          </motion.button>
        </motion.div>
      ) : (
        <div className="grid gap-4">
          {campaigns.map((campaign) => (
            <motion.div
              key={campaign.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-slate-800/40 backdrop-blur-sm rounded-xl border border-slate-700/50 p-5
                       hover:border-slate-600/50 transition-all duration-300"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-lg font-semibold text-white truncate">{campaign.name}</h3>
                    {getStatusBadge(campaign.status)}
                  </div>
                  
                  {campaign.description && (
                    <p className="text-slate-400 text-sm mb-3 line-clamp-2">{campaign.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-4 text-sm">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Users className="w-4 h-4" />
                      <span>{campaign.total_leads} leads</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <MessageSquare className="w-4 h-4" />
                      <span>{campaign.leads_sent} sent</span>
                    </div>
                    {campaign.scheduled_start_time && (
                      <div className="flex items-center gap-1.5 text-slate-400">
                        <Calendar className="w-4 h-4" />
                        <span>{format(new Date(campaign.scheduled_start_time), 'MMM d, yyyy h:mm a')}</span>
                      </div>
                    )}
                  </div>

                  {(campaign.status === 'running' || campaign.status === 'completed') && (
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                        <span>Progress</span>
                        <span>{getProgressPercentage(campaign)}%</span>
                      </div>
                      <div className="h-2 bg-slate-700/50 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${getProgressPercentage(campaign)}%` }}
                          transition={{ duration: 0.5 }}
                          className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {(campaign.status === 'draft' || campaign.status === 'scheduled' || campaign.status === 'paused') && (
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleStart(campaign.id)}
                      className="p-2.5 bg-green-500/20 text-green-400 rounded-lg hover:bg-green-500/30 transition-colors"
                      title="Start Campaign"
                    >
                      <Play className="w-4 h-4" />
                    </motion.button>
                  )}
                  {campaign.status === 'running' && (
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handlePause(campaign.id)}
                      className="p-2.5 bg-yellow-500/20 text-yellow-400 rounded-lg hover:bg-yellow-500/30 transition-colors"
                      title="Pause Campaign"
                    >
                      <Pause className="w-4 h-4" />
                    </motion.button>
                  )}
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleDelete(campaign.id, campaign.name)}
                    className="p-2.5 text-slate-400 hover:text-red-400 hover:bg-red-500/20 rounded-lg transition-colors"
                    title="Delete Campaign"
                  >
                    <Trash2 className="w-4 h-4" />
                  </motion.button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <ConfirmationModal
        isOpen={deleteConfirmation.isOpen}
        onClose={() => setDeleteConfirmation({ isOpen: false, campaignId: null, campaignName: null, isDeleting: false })}
        onConfirm={confirmDelete}
        title="Delete Campaign"
        message={`Are you sure you want to delete "${deleteConfirmation.campaignName}"? This action cannot be undone.`}
        confirmText="Delete"
        confirmVariant="danger"
        isLoading={deleteConfirmation.isDeleting}
      />
    </div>
  );
}
