import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, 
  Settings, 
  CheckCircle2, 
  User, 
  Building2, 
  Phone, 
  FileText, 
  Calendar,
  AlertCircle,
  PlayCircle,
  RefreshCw,
  Megaphone,
  Bot
} from 'lucide-react';
import { useNotifications, createCampaignNotification } from '../components/NotificationSystem';
import { ConfigureAgentModal } from '../components/ConfigureAgentModal';
import { TestAgentModal } from '../components/TestAgentModal';
import { MessagingPanel } from '../components/MessagingPanel';
import { PromptEngineerReceptionistWorkspace } from '../components/PromptEngineerReceptionistWorkspace';
import { EmailIntakeReviewWorkspace } from '../components/EmailIntakeReviewWorkspace';
import { Mail } from 'lucide-react';

interface Campaign {
  id: string;
  name: string;
  description: string;
  status: string;
  organization: {
    id: string;
    name: string;
    industry: string;
  };
  assigned_at: string;
  assignment_notes?: string;
  agent_configured: boolean;
  agent_tested: boolean;
  ready_for_launch: boolean;
  setup_progress: string;
  configuration_status?: 'draft' | 'published' | null;
  created_at: string;
  total_leads: number;
}

type WorkspaceTab = 'campaigns' | 'receptionists' | 'email-intake';

export function PromptEngineerWorkspace() {
  const { user, systemRole } = useAuth();
  const navigate = useNavigate();
  const { addNotification } = useNotifications();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('campaigns');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [updating, setUpdating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showConfigureModal, setShowConfigureModal] = useState(false);
  const [showTestModal, setShowTestModal] = useState(false);

  // Check if user has prompt engineer access
  const hasAccess = systemRole === 'prompt_engineer' || systemRole === 'master_admin';

  useEffect(() => {
    if (!hasAccess) {
      navigate('/select-org');
      return;
    }
    fetchAssignedCampaigns();
  }, [user, hasAccess]);

  const fetchAssignedCampaigns = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        navigate('/login');
        return;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/all?assignedEngineerId=${user?.id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch assigned campaigns');
      }

      const data = await response.json();
      setCampaigns(data.campaigns || []);
    } catch (error) {
      console.error('Failed to fetch assigned campaigns:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateCampaignProgress = async (campaignId: string, progress: Partial<{ agent_configured: boolean; agent_tested: boolean; ready_for_launch: boolean }>) => {
    try {
      setUpdating(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaignId}/progress`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(progress)
      });

      if (!response.ok) {
        throw new Error('Failed to update campaign progress');
      }

      // Show appropriate notification based on what was updated
      const campaignInfo = selectedCampaign ? {
        id: selectedCampaign.id,
        name: selectedCampaign.name,
        organization_name: selectedCampaign.organization.name
      } : undefined;

      if (progress.agent_configured) {
        addNotification(createCampaignNotification.configured(campaignInfo));
      } else if (progress.agent_tested) {
        addNotification(createCampaignNotification.tested(campaignInfo));
      } else if (progress.ready_for_launch) {
        addNotification(createCampaignNotification.readyForLaunch(campaignInfo));
      }

      // Refresh campaigns list
      await fetchAssignedCampaigns();
      
      // Update selected campaign if it was the one being updated
      if (selectedCampaign?.id === campaignId) {
        const updatedCampaign = campaigns.find(c => c.id === campaignId);
        if (updatedCampaign) {
          setSelectedCampaign({ ...updatedCampaign, ...progress });
        }
      }
    } catch (error) {
      console.error('Failed to update campaign progress:', error);
    } finally {
      setUpdating(false);
    }
  };

  const handleConfigureAgent = () => {
    if (selectedCampaign) {
      setShowConfigureModal(true);
    }
  };

  const handleTestAgent = () => {
    if (selectedCampaign) {
      setShowTestModal(true);
    }
  };

  const refreshCampaigns = async () => {
    try {
      setRefreshing(true);
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        navigate('/login');
        return;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/all?assignedEngineerId=${user?.id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch assigned campaigns');
      }

      const data = await response.json();
      const freshCampaigns = data.campaigns || [];
      setCampaigns(freshCampaigns);
      
      // Update selected campaign with fresh data if one is selected
      if (selectedCampaign) {
        const updatedCampaign = freshCampaigns.find((c: Campaign) => c.id === selectedCampaign.id);
        if (updatedCampaign) {
          setSelectedCampaign(updatedCampaign);
        }
      }
    } catch (error) {
      console.error('Failed to refresh campaigns:', error);
      addNotification({
        type: 'error',
        title: 'Refresh Failed',
        message: 'Failed to refresh campaign data',
        duration: 3000
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleModalSuccess = () => {
    // Refresh campaigns data after successful save
    refreshCampaigns();
    
    // Close modals
    setShowConfigureModal(false);
    setShowTestModal(false);
  };

  const handleMarkReadyForLaunch = async () => {
    if (!selectedCampaign) return;

    try {
      setUpdating(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${selectedCampaign.id}/progress`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ready_for_launch: true
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to mark campaign as ready for launch');
      }

      const data = await response.json();

      // Show success notification
      addNotification({
        type: 'success',
        title: 'Campaign Ready for Launch',
        message: `${selectedCampaign.name} has been marked as ready for launch`,
        duration: 5000,
        campaign: {
          id: selectedCampaign.id,
          name: selectedCampaign.name,
          organization_name: selectedCampaign.organization.name
        }
      });

      // Refresh campaigns list
      await refreshCampaigns();
    } catch (error) {
      console.error('Failed to mark campaign as ready for launch:', error);
      addNotification({
        type: 'error',
        title: 'Update Failed',
        message: error instanceof Error ? error.message : 'Failed to mark campaign as ready for launch',
        duration: 5000
      });
    } finally {
      setUpdating(false);
    }
  };

  const getProgressPercent = (campaign: Campaign) => {
    let progress = 25; // Always assigned
    if (campaign.agent_configured) progress += 25;
    if (campaign.agent_tested) progress += 25;
    if (campaign.ready_for_launch) progress += 25;
    return progress;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
      case 'active': return 'text-green-400 bg-green-400/10 border-green-400/20';
      case 'paused': return 'text-orange-400 bg-orange-400/10 border-orange-400/20';
      case 'completed': return 'text-blue-400 bg-blue-400/10 border-blue-400/20';
      default: return 'text-slate-400 bg-slate-400/10 border-slate-400/20';
    }
  };

  const getProgressColor = (progress: number) => {
    if (progress === 100) return 'from-green-500 to-emerald-500';
    if (progress >= 75) return 'from-blue-500 to-cyan-500';
    if (progress >= 50) return 'from-yellow-500 to-orange-500';
    return 'from-red-500 to-pink-500';
  };

  if (!hasAccess) {
    return null;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex items-center gap-3 text-white"
        >
          <RefreshCw className="w-6 h-6 animate-spin" />
          <span className="text-lg">Loading your assigned campaigns...</span>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      {/* Header */}
      <motion.header 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-black/20 backdrop-blur-xl border-b border-white/10"
      >
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <motion.button
                onClick={() => navigate('/select-org')}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-2 px-4 py-2 bg-slate-700/50 hover:bg-slate-600/50 
                         text-slate-300 hover:text-white rounded-lg transition-all duration-200"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Organizations</span>
              </motion.button>
              
              <div>
                <h1 className="text-2xl font-bold text-white">Prompt Engineer Workspace</h1>
                <p className="text-slate-400">Manage your assigned campaigns and AI agent configurations</p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-sm font-medium text-white">{user?.user_metadata?.full_name || user?.email}</div>
                <div className="text-xs text-slate-400 capitalize">{systemRole?.replace('_', ' ')}</div>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex border-t border-white/10">
            <motion.button
              onClick={() => setActiveTab('campaigns')}
              className={`flex items-center gap-2 px-6 py-3 border-b-2 transition-all duration-200 ${
                activeTab === 'campaigns'
                  ? 'border-green-400 text-green-400 bg-green-400/5'
                  : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-700/30'
              }`}
            >
              <Megaphone className="w-5 h-5" />
              <span className="font-medium">Campaigns</span>
            </motion.button>
            <motion.button
              onClick={() => setActiveTab('receptionists')}
              className={`flex items-center gap-2 px-6 py-3 border-b-2 transition-all duration-200 ${
                activeTab === 'receptionists'
                  ? 'border-green-400 text-green-400 bg-green-400/5'
                  : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-700/30'
              }`}
            >
              <Bot className="w-5 h-5" />
              <span className="font-medium">Receptionists</span>
            </motion.button>
            <motion.button
              onClick={() => setActiveTab('email-intake')}
              className={`flex items-center gap-2 px-6 py-3 border-b-2 transition-all duration-200 ${
                activeTab === 'email-intake'
                  ? 'border-green-400 text-green-400 bg-green-400/5'
                  : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-700/30'
              }`}
            >
              <Mail className="w-5 h-5" />
              <span className="font-medium">Email Intake</span>
            </motion.button>
          </div>
        </div>
      </motion.header>

      {activeTab === 'campaigns' ? (
        <div className="flex h-[calc(100vh-146px)]">
          {/* Campaigns List */}
          <div className="w-1/3 border-r border-slate-700/50 bg-slate-800/30 overflow-y-auto">
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-white">Assigned Campaigns</h2>
              <motion.button
                onClick={refreshCampaigns}
                disabled={refreshing}
                whileHover={{ scale: refreshing ? 1 : 1.05 }}
                whileTap={{ scale: refreshing ? 1 : 0.95 }}
                className={`p-2 rounded-lg transition-all duration-200 ${
                  refreshing 
                    ? 'bg-slate-600/30 text-slate-400 cursor-not-allowed'
                    : 'bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 hover:text-white'
                }`}
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </motion.button>
            </div>

            {campaigns.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center py-12"
              >
                <FileText className="w-12 h-12 text-slate-500 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-white mb-2">No Campaigns Assigned</h3>
                <p className="text-slate-400">You don't have any campaigns assigned to you yet.</p>
              </motion.div>
            ) : (
              <div className="space-y-4">
                {campaigns.map((campaign, index) => (
                  <motion.div
                    key={campaign.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    onClick={() => setSelectedCampaign(campaign)}
                    className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 ${
                      selectedCampaign?.id === campaign.id
                        ? 'bg-green-500/10 border-green-400/30 shadow-lg'
                        : 'bg-slate-800/50 border-slate-700/50 hover:bg-slate-700/50 hover:border-slate-600/50'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="font-medium text-white mb-1">{campaign.name}</h3>
                        <div className="flex items-center gap-2 text-sm text-slate-400">
                          <Building2 className="w-4 h-4" />
                          <span>{campaign.organization?.name || 'Unknown Organization'}</span>
                        </div>
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded-lg border ${getStatusColor(campaign.status)}`}>
                        {campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1)}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="mb-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-slate-400">Setup Progress</span>
                        <span className="text-xs text-slate-300">{getProgressPercent(campaign)}%</span>
                      </div>
                      <div className="w-full bg-slate-700 rounded-full h-2">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${getProgressPercent(campaign)}%` }}
                          transition={{ duration: 1, delay: index * 0.1 }}
                          className={`h-2 rounded-full bg-gradient-to-r ${getProgressColor(getProgressPercent(campaign))}`}
                        />
                      </div>
                    </div>

                    {/* Progress Indicators */}
                    <div className="flex items-center gap-1">
                      {[
                        { key: 'assigned', value: true, icon: User },
                        { key: 'configured', value: campaign.agent_configured, icon: Settings },
                        { key: 'tested', value: campaign.agent_tested, icon: CheckCircle2 },
                        { key: 'ready', value: campaign.ready_for_launch, icon: PlayCircle },
                      ].map(({ key, value, icon: Icon }) => (
                        <div
                          key={key}
                          className={`w-6 h-6 rounded-full flex items-center justify-center ${
                            value ? 'bg-green-500/20 text-green-400' : 'bg-slate-700 text-slate-500'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                        </div>
                      ))}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Campaign Details */}
        <div className="flex-1 overflow-y-auto">
          {selectedCampaign ? (
            <div className="p-6">
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-6"
              >
                {/* Campaign Header */}
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl p-6 border border-slate-700/50">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h2 className="text-2xl font-bold text-white mb-2">{selectedCampaign.name}</h2>
                      <p className="text-slate-300 mb-4">{selectedCampaign.description || 'No description provided'}</p>
                      
                      <div className="flex items-center gap-6 text-sm">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-slate-400" />
                          <span className="text-slate-300">{selectedCampaign.organization?.name || 'Unknown Organization'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-slate-400" />
                          <span className="text-slate-300">Assigned {new Date(selectedCampaign.assigned_at).toLocaleDateString()}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-slate-400" />
                          <span className="text-slate-300">{selectedCampaign.total_leads} leads</span>
                        </div>
                      </div>
                    </div>
                    <span className={`px-3 py-1 text-sm font-medium rounded-lg border ${getStatusColor(selectedCampaign.status)}`}>
                      {selectedCampaign.status.charAt(0).toUpperCase() + selectedCampaign.status.slice(1)}
                    </span>
                  </div>

                  {selectedCampaign.assignment_notes && (
                    <div className="bg-blue-500/10 border border-blue-400/20 rounded-lg p-4">
                      <h4 className="text-sm font-medium text-blue-300 mb-2">Assignment Notes</h4>
                      <p className="text-blue-200">{selectedCampaign.assignment_notes}</p>
                    </div>
                  )}
                </div>

                {/* Progress Tracking */}
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl p-6 border border-slate-700/50">
                  <h3 className="text-lg font-semibold text-white mb-4">Setup Progress</h3>
                  
                  <div className="space-y-4">
                    {[
                      {
                        key: 'agent_configured',
                        title: 'Agent Configuration',
                        description: 'Configure AI agent prompts and behavior',
                        completed: selectedCampaign.agent_configured,
                        icon: Settings
                      },
                      {
                        key: 'agent_tested',
                        title: 'Agent Testing',
                        description: 'Test the AI agent with sample calls',
                        completed: selectedCampaign.agent_tested,
                        icon: CheckCircle2
                      },
                      {
                        key: 'ready_for_launch',
                        title: 'Ready for Launch',
                        description: 'Mark campaign as ready for production',
                        completed: selectedCampaign.ready_for_launch,
                        icon: PlayCircle
                      }
                    ].map(({ key, title, description, completed, icon: Icon }) => (
                      <div
                        key={key}
                        className={`flex items-center justify-between p-4 rounded-lg border ${
                          completed 
                            ? 'bg-green-500/10 border-green-400/20' 
                            : 'bg-slate-700/30 border-slate-600/30'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                            completed ? 'bg-green-500/20 text-green-400' : 'bg-slate-600 text-slate-400'
                          }`}>
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-medium text-white">{title}</h4>
                            <p className="text-sm text-slate-400">{description}</p>
                          </div>
                        </div>
                        
                        <motion.button
                          onClick={() => {
                            if (key === 'agent_configured') {
                              if (completed) {
                                updateCampaignProgress(selectedCampaign.id, { [key]: !completed });
                              } else {
                                handleConfigureAgent();
                              }
                            } else if (key === 'agent_tested') {
                              if (completed) {
                                updateCampaignProgress(selectedCampaign.id, { [key]: !completed });
                              } else {
                                handleTestAgent();
                              }
                            } else if (key === 'ready_for_launch') {
                              if (completed) {
                                updateCampaignProgress(selectedCampaign.id, { [key]: !completed });
                              } else {
                                handleMarkReadyForLaunch();
                              }
                            }
                          }}
                          disabled={updating || (key === 'agent_tested' && !selectedCampaign?.agent_configured && !selectedCampaign?.configuration_status) || (key === 'ready_for_launch' && (!selectedCampaign?.agent_configured || !selectedCampaign?.agent_tested))}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          className={`px-4 py-2 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
                            completed
                              ? 'bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-400/30'
                              : (updating || (key === 'agent_tested' && !selectedCampaign?.agent_configured && !selectedCampaign?.configuration_status) || (key === 'ready_for_launch' && (!selectedCampaign?.agent_configured || !selectedCampaign?.agent_tested)))
                                ? 'bg-slate-600/30 text-slate-500 border border-slate-500/30 cursor-not-allowed'
                                : 'bg-green-500/20 hover:bg-green-500/30 text-green-300 border border-green-400/30'
                          }`}
                        >
                          {updating ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            completed ? 'Mark Incomplete' : (key === 'agent_configured' ? 'Configure' : key === 'agent_tested' ? 'Test' : 'Mark Complete')
                          )}
                        </motion.button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-4">
                  <motion.button
                    onClick={handleConfigureAgent}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg 
                             transition-all duration-200 flex items-center gap-2"
                  >
                    <Settings className="w-4 h-4" />
                    Configure Agent
                  </motion.button>
                  
                  <motion.button
                    onClick={handleTestAgent}
                    disabled={!selectedCampaign?.agent_configured && !selectedCampaign?.configuration_status}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="px-6 py-3 bg-green-600 hover:bg-green-700 disabled:bg-slate-600 
                             disabled:cursor-not-allowed text-white font-medium rounded-lg 
                             transition-all duration-200 flex items-center gap-2"
                  >
                    <PlayCircle className="w-4 h-4" />
                    Test Agent
                  </motion.button>
                </div>

                {/* Messaging Panel */}
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl border border-slate-700/50 h-[600px]">
                  <MessagingPanel
                    campaignId={selectedCampaign.id}
                    campaignName={selectedCampaign.name}
                    currentUserId={user?.id || ''}
                    currentUserRole="prompt_engineer"
                  />
                </div>
              </motion.div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center"
              >
                <AlertCircle className="w-16 h-16 text-slate-500 mx-auto mb-4" />
                <h3 className="text-xl font-medium text-white mb-2">Select a Campaign</h3>
                <p className="text-slate-400">Choose a campaign from the list to view details and manage configuration.</p>
              </motion.div>
            </div>
          )}
        </div>
      </div>
      ) : activeTab === 'receptionists' ? (
        <PromptEngineerReceptionistWorkspace />
      ) : (
        <EmailIntakeReviewWorkspace />
      )}

      {/* Configure Agent Modal */}
      <ConfigureAgentModal
        isOpen={showConfigureModal}
        onClose={() => setShowConfigureModal(false)}
        campaign={selectedCampaign}
        onSuccess={handleModalSuccess}
      />

      {/* Test Agent Modal */}
      <TestAgentModal
        isOpen={showTestModal}
        onClose={() => setShowTestModal(false)}
        campaign={selectedCampaign}
        onSuccess={handleModalSuccess}
        userRole={systemRole}
      />
    </div>
  );
}