import { useState, useEffect } from 'react';
import { Zap, Sparkles, Settings, AlertCircle, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { useOrganization } from '../../lib/context';
import { useNotifications } from '../NotificationSystem';
import { SuperchargeConfigModal } from './SuperchargeConfigModal';
import axios from '../../lib/axiosConfig';

interface Campaign {
  id: string;
  name: string;
  status: string;
  sms_on_voicemail_enabled: boolean;
  sms_template: string | null;
  sms_ai_instructions: string | null;
  sms_generation_mode?: 'template' | 'ai_generated';
}

export function SuperChargedVoiceCampaigns() {
  const { organization } = useOrganization();
  const { addNotification } = useNotifications();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);

  useEffect(() => {
    if (organization?.id) {
      loadCampaigns();
    }
  }, [organization?.id]);

  const loadCampaigns = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/api/v1/campaigns');
      const campaigns = response.data?.campaigns ?? [];
      const activeCampaigns = campaigns.filter(
        (c: Campaign) => c.status === 'active' || c.status === 'paused'
      );
      setCampaigns(activeCampaigns);
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to load campaigns',
        message: error.response?.data?.error || 'Could not fetch campaigns',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSupercharge = async (campaign: Campaign) => {
    if (!campaign.sms_on_voicemail_enabled && (!campaign.sms_template || !campaign.sms_ai_instructions)) {
      setSelectedCampaign(campaign);
      setShowConfigModal(true);
      return;
    }

    try {
      await axios.put(`/api/v1/campaigns/${campaign.id}/supercharge`, {
        sms_on_voicemail_enabled: !campaign.sms_on_voicemail_enabled,
      });

      addNotification({
        type: 'success',
        title: campaign.sms_on_voicemail_enabled ? 'SuperCharge Disabled' : 'SuperCharge Enabled',
        message: `${campaign.name} ${campaign.sms_on_voicemail_enabled ? 'will no longer' : 'will now'} send AI-powered SMS on voicemail`,
      });

      loadCampaigns();
    } catch (error: any) {
      addNotification({
        type: 'error',
        title: 'Failed to update campaign',
        message: error.response?.data?.error || 'Could not update supercharge settings',
      });
    }
  };

  const nonSuperchargedActive = campaigns.filter(
    (c) => c.status === 'active' && !c.sms_on_voicemail_enabled
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-400"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Notification for non-supercharged active campaigns */}
      {nonSuperchargedActive.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-yellow-500/10 to-orange-500/10 border border-yellow-500/30 rounded-xl p-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-yellow-400 mt-0.5 flex-shrink-0" />
            <div>
              <h3 className="text-yellow-100 font-semibold mb-1">
                Supercharge Your Campaigns!
              </h3>
              <p className="text-yellow-200/80 text-sm">
                You have {nonSuperchargedActive.length} active campaign{nonSuperchargedActive.length > 1 ? 's' : ''} that aren't getting supercharged. 
                Enable AI-powered SMS on voicemail to convert more missed calls into engaged leads.
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-purple-400" />
            SuperCharged Voice Campaigns
          </h2>
          <p className="text-slate-400 mt-1">
            Automatically send AI-generated SMS when calls go to voicemail
          </p>
        </div>
      </div>

      {/* Campaigns List */}
      {campaigns.length === 0 ? (
        <div className="bg-slate-900/60 backdrop-blur-xl border border-slate-700/40 rounded-xl p-12 text-center">
          <Zap className="w-16 h-16 text-slate-600 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-slate-300 mb-2">No Active Campaigns</h3>
          <p className="text-slate-400">
            You don't have any active or paused voice campaigns yet.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {campaigns.map((campaign) => (
            <motion.div
              key={campaign.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-slate-900/60 backdrop-blur-xl border border-slate-700/40 rounded-xl p-6 hover:border-slate-600/60 transition-all"
            >
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-semibold text-white">{campaign.name}</h3>
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        campaign.status === 'active'
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-yellow-500/20 text-yellow-400'
                      }`}
                    >
                      {campaign.status}
                    </span>
                    {campaign.sms_on_voicemail_enabled && (
                      <span className="px-2 py-1 rounded-full text-xs font-medium bg-purple-500/20 text-purple-400 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        SuperCharged
                      </span>
                    )}
                  </div>
                  {campaign.sms_on_voicemail_enabled && campaign.sms_template && (
                    <p className="text-sm text-slate-400 mt-2 line-clamp-1">
                      Template: {campaign.sms_template}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {campaign.sms_on_voicemail_enabled && (
                    <button
                      onClick={() => {
                        setSelectedCampaign(campaign);
                        setShowConfigModal(true);
                      }}
                      className="px-4 py-2 bg-slate-700/50 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors flex items-center gap-2"
                    >
                      <Settings className="w-4 h-4" />
                      Configure
                    </button>
                  )}
                  <button
                    onClick={() => handleToggleSupercharge(campaign)}
                    className={`px-6 py-2 rounded-lg font-medium transition-all flex items-center gap-2 ${
                      campaign.sms_on_voicemail_enabled
                        ? 'bg-slate-700/50 hover:bg-slate-700 text-slate-200'
                        : 'bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white shadow-lg shadow-purple-500/20'
                    }`}
                  >
                    {campaign.sms_on_voicemail_enabled ? (
                      <>
                        <Check className="w-4 h-4" />
                        Enabled
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Enable SuperCharge
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Config Modal */}
      {selectedCampaign && (
        <SuperchargeConfigModal
          campaign={selectedCampaign}
          isOpen={showConfigModal}
          onClose={() => {
            setShowConfigModal(false);
            setSelectedCampaign(null);
          }}
          onSave={() => {
            loadCampaigns();
          }}
        />
      )}
    </div>
  );
}
