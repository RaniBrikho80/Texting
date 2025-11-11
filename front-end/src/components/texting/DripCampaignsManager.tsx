import { useState, useEffect } from 'react';
import { Plus, Play, Pause, Edit, Trash2, Users, MessageSquare, CheckCircle, XCircle, Clock, AlertCircle } from 'lucide-react';
import { textingApi } from '../../services/texting/textingApi';
import { DripCampaignCreationWizard } from './DripCampaignCreationWizard';
import type { DripCampaignWithSteps } from '../../types/texting/drip-campaigns';

export function DripCampaignsManager() {
  const [campaigns, setCampaigns] = useState<DripCampaignWithSteps[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreationWizard, setShowCreationWizard] = useState(false);
  const [voiceCampaigns] = useState<Array<{ id: string; name: string }>>([]);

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
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to activate campaign');
    }
  };

  const handlePause = async (id: string) => {
    try {
      await textingApi.dripCampaigns.pause(id);
      await loadCampaigns();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to pause campaign');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
    
    try {
      await textingApi.dripCampaigns.delete(id);
      await loadCampaigns();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to delete campaign');
    }
  };

  const getStatusBadge = (status: string) => {
    const badges = {
      draft: { color: 'bg-gray-100 text-gray-700', icon: Edit },
      pending_approval: { color: 'bg-yellow-100 text-yellow-700', icon: Clock },
      approved: { color: 'bg-green-100 text-green-700', icon: CheckCircle },
      active: { color: 'bg-blue-100 text-blue-700', icon: Play },
      paused: { color: 'bg-orange-100 text-orange-700', icon: Pause },
      completed: { color: 'bg-gray-100 text-gray-700', icon: CheckCircle },
      rejected: { color: 'bg-red-100 text-red-700', icon: XCircle },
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
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Drip Campaigns</h1>
          <p className="text-gray-600 mt-1">Create and manage automated text message sequences</p>
        </div>
        <button
          onClick={() => setShowCreationWizard(true)}
          className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2 shadow-lg"
        >
          <Plus className="w-5 h-5" />
          New Campaign
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2">
          <AlertCircle className="w-5 h-5" />
          {error}
        </div>
      )}

      {campaigns.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
          <MessageSquare className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-700 mb-2">No drip campaigns yet</h3>
          <p className="text-gray-500 mb-6">Create your first automated text campaign to engage leads</p>
          <button
            onClick={() => setShowCreationWizard(true)}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors inline-flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            Create Campaign
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
          {campaigns.map((campaign) => (
            <div key={campaign.id} className="bg-white rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
              <div className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-900 mb-1">{campaign.name}</h3>
                    {campaign.description && (
                      <p className="text-sm text-gray-600 line-clamp-2">{campaign.description}</p>
                    )}
                  </div>
                  {getStatusBadge(campaign.status)}
                </div>

                <div className="space-y-3 mb-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600 flex items-center gap-1">
                      <MessageSquare className="w-4 h-4" />
                      Steps
                    </span>
                    <span className="font-medium text-gray-900">{campaign.steps?.length || 0}</span>
                  </div>
                  
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600 flex items-center gap-1">
                      <Users className="w-4 h-4" />
                      Active Enrollments
                    </span>
                    <span className="font-medium text-gray-900">{campaign.active_enrollment_count || 0}</span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Entry Point</span>
                    <span className="font-medium text-gray-900">
                      {campaign.entry_point === 'voice_followup' ? 'Voice Follow-up' : 'Standalone'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Persona</span>
                    <span className="font-medium text-gray-900 capitalize">{campaign.industry_persona}</span>
                  </div>
                </div>

                <div className="flex gap-2 pt-4 border-t border-gray-100">
                  {campaign.status === 'active' ? (
                    <button
                      onClick={() => handlePause(campaign.id)}
                      className="flex-1 px-4 py-2 bg-orange-100 text-orange-700 rounded-lg hover:bg-orange-200 transition-colors flex items-center justify-center gap-2 text-sm font-medium"
                    >
                      <Pause className="w-4 h-4" />
                      Pause
                    </button>
                  ) : campaign.status === 'approved' || campaign.status === 'paused' ? (
                    <button
                      onClick={() => handleActivate(campaign.id)}
                      className="flex-1 px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors flex items-center justify-center gap-2 text-sm font-medium"
                    >
                      <Play className="w-4 h-4" />
                      Activate
                    </button>
                  ) : null}

                  <button
                    onClick={() => handleDelete(campaign.id, campaign.name)}
                    className="px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {campaign.steps && campaign.steps.length > 0 && (
                <div className="border-t border-gray-100 p-4 bg-gray-50">
                  <h4 className="text-xs font-semibold text-gray-700 mb-2">Message Sequence</h4>
                  <div className="space-y-2">
                    {campaign.steps.slice(0, 3).map((step, index) => (
                      <div key={step.id} className="text-xs text-gray-600 flex items-start gap-2">
                        <span className="flex-shrink-0 w-5 h-5 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-medium">
                          {index + 1}
                        </span>
                        <div className="flex-1">
                          <p className="line-clamp-1">{step.message_template}</p>
                          {step.delay_minutes > 0 && (
                            <p className="text-gray-400 mt-1">
                              Delay: {step.delay_minutes < 60 ? `${step.delay_minutes}m` : 
                                     step.delay_minutes < 1440 ? `${Math.floor(step.delay_minutes / 60)}h` :
                                     `${Math.floor(step.delay_minutes / 1440)}d`}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                    {campaign.steps.length > 3 && (
                      <p className="text-xs text-gray-400 pl-7">+ {campaign.steps.length - 3} more steps</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showCreationWizard && (
        <DripCampaignCreationWizard
          onClose={() => setShowCreationWizard(false)}
          onSuccess={loadCampaigns}
          voiceCampaigns={voiceCampaigns}
        />
      )}
    </div>
  );
}
