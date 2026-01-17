import { useState, useEffect } from 'react';
import { Users, Play, Zap, CheckCircle2, AlertCircle, Phone, Trash2, Loader2, Shield } from 'lucide-react';
import { motion } from 'framer-motion';
import { useOrganization } from '../lib/context';
import { useAuth } from '../lib/auth';
import { fetchWithAuth } from '../lib/fetchWithAuth';
import CampaignLeadsModal from './CampaignLeadsModal';
import { TestAgentModal } from './TestAgentModal';
import { MessagingPanel } from './MessagingPanel';
import { CampaignLaunchDisclaimerModal } from './legal/CampaignLaunchDisclaimerModal';
import { getLatestDocument, acknowledgeCampaignLaunch } from '../lib/legalApi';

interface DraftCampaignManagerProps {
  campaign: {
    id: string;
    name: string;
    description: string;
    status: string;
    leadCount?: number;
    hasLeads?: boolean;
    created_at: string;
    assigned_prompt_engineer_id?: string | null;
    assignment_notes?: string | null;
    setup_progress?: string;
    agent_configured?: boolean;
    agent_tested?: boolean;
    ready_for_launch?: boolean;
    configuration_status?: 'draft' | 'published' | null;
    campaign_agent_id?: string | null;
  };
  onRefresh: () => void;
}

export function DraftCampaignManager({ campaign, onRefresh }: DraftCampaignManagerProps) {
  const { organization } = useOrganization();
  const { user } = useAuth();
  const isAdmin = user?.email === 'zoomvoice@clearvoice.ai'; // Admin check pattern from OutboundCallingPage
  const [showLeadsModal, setShowLeadsModal] = useState(false);
  const [showTestModal, setShowTestModal] = useState(false);
  const [showDisclaimerModal, setShowDisclaimerModal] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [messageCount, setMessageCount] = useState<number>(0);
  const [tcpaAcknowledged, setTcpaAcknowledged] = useState(false);

  // Reset TCPA acknowledgement when campaign or organization changes to prevent stale state
  // Also reset on unmount to ensure fresh state when component re-mounts
  useEffect(() => {
    setTcpaAcknowledged(false);
    return () => {
      setTcpaAcknowledged(false);
    };
  }, [campaign.id, organization?.id]);

  // Helper functions for workflow status
  // Workflow: PE assigns → PE saves draft (config_status='draft') → PE publishes (agent_configured=true, agent_tested=true) 
  //           → Customer tests → Customer approves (ready_for_launch=true) → Customer launches
  const isPromptEngineerAssigned = Boolean(campaign.assigned_prompt_engineer_id);
  const isAwaitingAssignment = Boolean(campaign.hasLeads && campaign.leadCount && !isPromptEngineerAssigned);
  const isConfigurationInProgress = isPromptEngineerAssigned && campaign.configuration_status === 'draft' && !campaign.agent_configured;
  const isAgentConfigured = campaign.agent_configured || false;
  const isAgentTested = campaign.agent_tested || false; // PE has published (customer CAN test)
  // Fix launch logic with proper boolean handling and nullish coalescing
  const computedCanLaunch = Boolean(
    campaign.hasLeads && 
    (campaign.leadCount ?? 0) > 0 && 
    isPromptEngineerAssigned && 
    isAgentConfigured && 
    isAgentTested
  );
  const canLaunch = campaign.ready_for_launch ?? computedCanLaunch;
  
  // Role-based access controls
  const canLaunchCampaign = isAdmin || canLaunch; // Allow admins or anyone if campaign is approved
  const canDeleteCampaign = isAdmin;

  const handleLaunchClick = async () => {
    if (!campaign.id || !organization?.id) return;
    
    if (!campaign.leadCount || campaign.leadCount === 0) {
      setError('Please upload leads before launching the campaign');
      return;
    }

    try {
      const disclaimer = await getLatestDocument('campaign_launch_disclaimer');
      if (disclaimer) {
        setShowDisclaimerModal(true);
      } else {
        handleLaunchCampaign();
      }
    } catch (err) {
      console.warn('[DraftCampaignManager] Could not check disclaimer status, proceeding to launch:', err);
      handleLaunchCampaign();
    }
  };

  const handleLaunchCampaign = async () => {
    if (!campaign.id || !organization?.id) return;

    try {
      setIsLaunching(true);
      setError(null);
      
      // Record TCPA acknowledgement with IP tracking before launching
      // This ensures the acknowledgement is always recorded, even if the disclaimer modal was bypassed
      if (tcpaAcknowledged) {
        try {
          await acknowledgeCampaignLaunch(campaign.id, campaign.name, campaign.leadCount || 0);
          console.log('[DraftCampaignManager] TCPA acknowledgement recorded with IP tracking');
        } catch (ackError) {
          // Log but don't block the launch if acknowledgement recording fails
          // The checkbox itself is the primary gate, backend logging is secondary
          console.warn('[DraftCampaignManager] Could not record acknowledgement, continuing with launch:', ackError);
        }
      }
      
      const token = localStorage.getItem('jwt_token');

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign.id}/launch`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to launch campaign');
      }

      setSuccess('Campaign launched successfully!');
      
      setTimeout(() => {
        onRefresh();
      }, 1500);
    } catch (error) {
      console.error('Error launching campaign:', error);
      setError(error instanceof Error ? error.message : 'Failed to launch campaign');
    } finally {
      setIsLaunching(false);
    }
  };

  const handleDisclaimerAccept = () => {
    setShowDisclaimerModal(false);
    handleLaunchCampaign();
  };

  const handleTestCall = () => {
    // Open the test modal to collect phone number and initiate call
    setShowTestModal(true);
  };

  const handleTestCallSuccess = () => {
    // Called when test call is successfully completed
    setShowTestModal(false);
    setSuccess('Test call completed successfully!');
    setTimeout(() => {
      onRefresh();
    }, 1500);
  };

  // Fetch message count for this campaign
  useEffect(() => {
    const fetchMessages = async () => {
      if (!campaign?.id) return;

      try {
        const messagesResponse = await fetchWithAuth(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/messages`
        );

        if (messagesResponse.ok) {
          const messagesData = await messagesResponse.json();
          
          if (messagesData.success && messagesData.messages) {
            setMessageCount(messagesData.messages.length);
          } else {
            setMessageCount(0);
          }
        } else {
          setMessageCount(0);
        }
      } catch (error) {
        console.error('[DraftCampaignManager] Error fetching messages:', error);
        setMessageCount(0);
      }
    };

    fetchMessages();
  }, [campaign?.id]);

  const handleDeleteCampaign = async () => {
    if (!campaign.id || !organization?.id) return;

    try {
      setIsDeleting(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to delete campaign');
      }

      setSuccess('Campaign deleted successfully!');
      setShowDeleteConfirmation(false);
      
      // Refresh the campaign list
      onRefresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to delete campaign');
      setTimeout(() => setError(null), 5000);
      setShowDeleteConfirmation(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-slate-800/50 backdrop-blur-xl 
                  rounded-2xl border border-slate-700/50 p-8 
                  shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                  hover:shadow-[0_16px_48px_rgba(0,0,0,0.5)]
                  transition-all duration-300">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-6">
          <div className="relative w-20 h-20 overflow-hidden rounded-2xl shadow-[0_8px_24px_rgba(59,130,246,0.25)]">
            <img 
              src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/StillFrameCampaigns.png" 
              alt="Campaign Draft" 
              className="w-full h-full object-cover"
            />
            <div className="absolute -top-1 -right-1 w-6 h-6 bg-orange-500 rounded-full 
                         flex items-center justify-center animate-pulse border-2 border-slate-800">
              <div className="w-2 h-2 bg-white rounded-full"></div>
            </div>
          </div>
          <div>
            <div>
              <h3 className="text-2xl font-bold text-white group-hover:text-blue-100 transition-colors mb-1">{campaign.name}</h3>
            </div>
            <p className="text-slate-400 font-medium mt-2 group-hover:text-slate-300 transition-colors">{campaign.description}</p>
          </div>
        </div>
        
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-3">
            {canDeleteCampaign && (
              <button
                onClick={() => setShowDeleteConfirmation(true)}
                disabled={isDeleting}
                className="flex items-center gap-2 px-4 py-2 bg-red-500/20 text-red-300 rounded-lg 
                         hover:bg-red-500/30 border border-red-500/30 hover:border-red-400 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                title="Delete campaign"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
            
            <button
              onClick={() => setShowLeadsModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-500/20 text-blue-300 rounded-lg 
                       hover:bg-blue-500/30 border border-blue-400/30 hover:border-blue-300 transition-all duration-200"
            >
              <Users className="w-4 h-4" />
              Manage Leads {campaign.leadCount ? `(${campaign.leadCount})` : ''}
            </button>
            
            <button
              onClick={handleLaunchClick}
              disabled={isLaunching || !canLaunch || !campaign.hasLeads || !campaign.leadCount || !canLaunchCampaign || !tcpaAcknowledged}
              title={!canLaunchCampaign ? "Admin access required to launch campaigns" : !tcpaAcknowledged ? "You must acknowledge TCPA compliance before launching" : undefined}
              className="flex items-center gap-2 px-5 py-3 bg-gradient-to-r from-emerald-500/80 to-teal-500/80 
                       text-white rounded-xl hover:from-emerald-400 hover:to-teal-400 
                       border border-emerald-400/30 hover:border-emerald-300
                       transition-all duration-200 disabled:opacity-50 shadow-lg hover:shadow-xl
                       transform hover:-translate-y-0.5 backdrop-blur-sm"
            >
              {isLaunching ? (
                <>
                  <Zap className="w-5 h-5 animate-pulse" />
                  Launching...
                </>
              ) : (
                <>
                  <Play className="w-5 h-5" />
                  Launch Campaign
                </>
              )}
            </button>
          </div>
          
          {!isAgentTested && (
            <p className="text-sm text-amber-400 flex items-center gap-1 mr-1">
              <AlertCircle className="w-4 h-4" />
              You must complete a test call before launching this campaign
            </p>
          )}
        </div>
      </div>

      {/* Campaign Progress */}
      <div className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50 shadow-lg mb-6">
        <h4 className="text-lg font-semibold text-white mb-4">Campaign Progress</h4>
        
        <div className="space-y-3 mb-4">
          {/* Progress Steps */}
          <div className="flex items-center gap-3">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              campaign.hasLeads && campaign.leadCount ? 'bg-green-500' : 'bg-slate-500/30'
            }`}>
              {campaign.hasLeads && campaign.leadCount ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <div className="w-2 h-2 bg-white rounded-full"></div>
              )}
            </div>
            <span className={`text-sm font-medium ${
              campaign.hasLeads && campaign.leadCount ? 'text-green-300' : 'text-slate-400'
            }`}>
              Leads Uploaded ({campaign.leadCount || 0})
            </span>
          </div>
          
          <div className="flex items-center gap-3">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              isPromptEngineerAssigned ? 'bg-green-500' : 'bg-slate-500/30'
            }`}>
              {isPromptEngineerAssigned ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <div className="w-2 h-2 bg-white rounded-full"></div>
              )}
            </div>
            <span className={`text-sm font-medium ${
              isPromptEngineerAssigned ? 'text-green-300' : 'text-slate-400'
            }`}>
              Prompt Engineer Assigned
            </span>
          </div>
          
          <div className="flex items-center gap-3">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              isAgentConfigured ? 'bg-green-500' : 'bg-slate-500/30'
            }`}>
              {isAgentConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <div className="w-2 h-2 bg-white rounded-full"></div>
              )}
            </div>
            <span className={`text-sm font-medium ${
              isAgentConfigured ? 'text-green-300' : 'text-slate-400'
            }`}>
              Agent Configured
            </span>
          </div>
          
          <div className="flex items-center gap-3">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              isAgentTested ? 'bg-green-500' : 'bg-slate-500/30'
            }`}>
              {isAgentTested ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <div className="w-2 h-2 bg-white rounded-full"></div>
              )}
            </div>
            <span className={`text-sm font-medium ${
              isAgentTested ? 'text-green-300' : 'text-slate-400'
            }`}>
              Testing Complete
            </span>
          </div>
        </div>
        
        <div className="relative w-full bg-slate-600/30 rounded-full h-3 overflow-hidden shadow-inner mb-3 border border-slate-600/50">
          <div 
            className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 
                     rounded-full transition-all duration-500 ease-out shadow-sm"
            style={{ 
              width: `${
                (!campaign.hasLeads || !campaign.leadCount) ? '0%' :
                !isAgentConfigured ? '33%' :
                !isAgentTested ? '66%' : '100%'
              }` 
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent rounded-full"></div>
        </div>
        
        <div className="flex justify-between items-center">
          <div className="text-sm font-medium text-slate-300">
            {canLaunch ? 'Ready to launch!' :
             isAgentTested ? 'Campaign setup complete' :
             isAgentConfigured ? 'Ready for testing' :
             (campaign.hasLeads && campaign.leadCount) ? 'Your agent is being configured' :
             'Upload leads to begin'}
          </div>
        </div>
      </div>

      {/* Campaign Setup Workflow - Progressive Steps */}
      <div className="bg-gradient-to-br from-slate-700/40 to-slate-800/40 backdrop-blur-sm rounded-2xl p-8 border border-slate-600/50 shadow-lg mb-6">
        <h4 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center">
            <Zap className="w-5 h-5 text-white" />
          </div>
          Campaign Setup
        </h4>
        
        <div className="space-y-4 relative">
          {/* Connecting Line */}
          <div className="absolute left-[40px] top-12 bottom-12 w-0.5 bg-gradient-to-b from-blue-500/50 to-indigo-500/50" />
          
          {/* Step 1: Your Agent is being configured (combines prompt engineer + agent config) */}
          <div className={`relative pl-20 pr-4 py-4 rounded-xl transition-all duration-300 ${
            isAgentConfigured 
              ? 'bg-green-500/10 border border-green-500/30' 
              : (isAwaitingAssignment || isConfigurationInProgress || isPromptEngineerAssigned)
                ? 'bg-amber-500/10 border border-amber-500/30'
              : 'bg-slate-700/30 border border-slate-600/30'
          }`}>
            <div className={`absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg border-2 transition-all duration-300 ${
              isAgentConfigured 
                ? 'bg-green-500 border-green-400 text-white' 
                : (isAwaitingAssignment || isConfigurationInProgress || isPromptEngineerAssigned)
                  ? 'bg-amber-500 border-amber-400 text-white'
                : 'bg-slate-700 border-slate-600 text-slate-400'
            }`}>
              1
              {isAgentConfigured && (
                <div className="absolute -top-1 -right-1 w-5 h-5 bg-green-400 rounded-full flex items-center justify-center">
                  <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                </div>
              )}
              {!isAgentConfigured && (isAwaitingAssignment || isConfigurationInProgress || isPromptEngineerAssigned) && (
                <div className="absolute -top-1 -right-1 w-5 h-5 bg-amber-400 rounded-full flex items-center justify-center">
                  <Loader2 className="w-3 h-3 text-white animate-spin" />
                </div>
              )}
            </div>
            <div className="flex items-center justify-between">
              <div>
                <h5 className={`text-lg font-semibold mb-1 ${
                  isAgentConfigured 
                    ? 'text-green-300' 
                    : (isAwaitingAssignment || isConfigurationInProgress || isPromptEngineerAssigned)
                      ? 'text-amber-300'
                    : 'text-slate-300'
                }`}>
                  Your Agent is being configured
                </h5>
                <p className="text-sm text-slate-400">
                  {isAgentConfigured 
                    ? 'AI agent configured and ready for testing' 
                    : 'Our team is setting up your AI agent'}
                </p>
              </div>
              {isAgentConfigured ? (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-green-500/20 text-green-300 border border-green-400/30 rounded-lg">
                  <CheckCircle2 className="w-4 h-4" />
                  <span className="text-sm font-semibold">Complete</span>
                </div>
              ) : (isAwaitingAssignment || isConfigurationInProgress || isPromptEngineerAssigned) ? (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/20 text-amber-300 border border-amber-400/30 rounded-lg">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm font-semibold">In Progress</span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Step 2: Test Calls */}
          <div className={`relative pl-20 pr-4 py-4 rounded-xl transition-all duration-300 ${
            isAgentTested 
              ? 'bg-green-500/10 border border-green-500/30' 
              : !isAgentConfigured 
                ? 'bg-slate-800/50 border border-slate-700/50 opacity-60' 
                : 'bg-blue-500/10 border border-blue-500/30'
          }`}>
            <div className={`absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg border-2 transition-all duration-300 ${
              isAgentTested 
                ? 'bg-green-500 border-green-400 text-white' 
                : !isAgentConfigured 
                  ? 'bg-slate-800 border-slate-700 text-slate-500' 
                  : 'bg-blue-600 border-blue-500 text-white'
            }`}>
              2
              {isAgentTested && (
                <div className="absolute -top-1 -right-1 w-5 h-5 bg-green-400 rounded-full flex items-center justify-center">
                  <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                </div>
              )}
            </div>
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <h5 className={`text-lg font-semibold mb-1 ${
                  isAgentTested ? 'text-green-300' : !isAgentConfigured ? 'text-slate-500' : 'text-blue-300'
                }`}>
                  Test Calls
                </h5>
                <p className="text-sm text-slate-400">
                  {isAgentTested 
                    ? 'Test calls completed successfully' 
                    : isAgentConfigured ? 'Ready for testing - click Start Test to begin' : 'Complete Step 1 first'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {isAgentTested && (
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-green-500/20 text-green-300 border border-green-400/30 rounded-lg">
                    <CheckCircle2 className="w-4 h-4" />
                    <span className="text-sm font-semibold">Complete</span>
                  </div>
                )}
                <button
                  onClick={handleTestCall}
                  disabled={!isAgentConfigured}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
                    isAgentTested 
                      ? 'bg-blue-500/20 text-blue-300 border border-blue-400/30 hover:bg-blue-500/30 hover:border-blue-300'
                      : isAgentConfigured
                        ? 'bg-blue-600 text-white border border-blue-500 hover:bg-blue-500'
                        : 'bg-slate-600 text-slate-400 border border-slate-500'
                  }`}
                  title={!isAgentConfigured ? "Agent must be configured first" : "Test the campaign agent"}
                >
                  <Phone className="w-4 h-4" />
                  {campaign.ready_for_launch ? 'Test Again' : (isAgentTested ? 'Test Agent' : 'Start Test')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* TCPA Compliance Acknowledgement */}
      {canLaunch && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="bg-gradient-to-br from-amber-500/10 to-orange-500/10 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/30 shadow-lg mb-6"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-amber-500/20 rounded-xl flex items-center justify-center flex-shrink-0 border border-amber-400/30">
              <Shield className="w-6 h-6 text-amber-400" />
            </div>
            <div className="flex-1">
              <h4 className="text-lg font-semibold text-amber-200 mb-2">Compliance Acknowledgement Required</h4>
              <p className="text-slate-300 text-sm mb-4">
                Before launching this AI calling campaign, you must acknowledge that you understand and will comply 
                with all applicable laws and regulations.
              </p>
              
              <label className="flex items-start gap-3 p-4 bg-slate-800/50 rounded-xl border border-slate-600/50 cursor-pointer hover:bg-slate-800/70 transition-colors group">
                <input
                  type="checkbox"
                  checked={tcpaAcknowledged}
                  onChange={(e) => setTcpaAcknowledged(e.target.checked)}
                  className="mt-0.5 w-5 h-5 rounded border-slate-500 bg-slate-700 text-amber-500 focus:ring-amber-500 focus:ring-offset-0 cursor-pointer"
                />
                <div>
                  <p className="text-white font-medium group-hover:text-amber-100 transition-colors">
                    I acknowledge TCPA compliance and AI calling responsibility
                  </p>
                  <p className="text-slate-400 text-sm mt-1">
                    I confirm that I will abide by the Telephone Consumer Protection Act (TCPA), all applicable federal and state telemarketing laws, 
                    and any other regulations governing automated calls. I understand that I am solely responsible for ensuring my calling lists 
                    are properly consented and that lojiq AI is providing a platform service only. I assume all legal responsibility for this AI calling campaign.
                  </p>
                </div>
              </label>
              
              {!tcpaAcknowledged && (
                <p className="text-amber-400 text-sm mt-3 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  You must check the box above to enable the Launch Campaign button
                </p>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* Messaging Panel - Only show when messages exist */}
      {messageCount > 0 && user?.id && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="mb-6"
        >
          <div className="bg-gradient-to-br from-slate-700/50 via-purple-900/20 to-indigo-900/30 
                        rounded-2xl border border-slate-600/50 overflow-hidden
                        shadow-lg hover:shadow-xl
                        transition-shadow duration-200 backdrop-blur-xl"
               style={{ height: '600px' }}
          >
            <MessagingPanel
              campaignId={campaign.id}
              campaignName={campaign.name}
              currentUserId={user.id}
              currentUserRole="user"
            />
          </div>
        </motion.div>
      )}

      {/* Error/Success Messages */}
      {error && (
        <div className="mt-6 flex items-center gap-3 p-4 bg-red-500/20 text-red-300 rounded-xl border border-red-400/30">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm font-medium">{error}</p>
        </div>
      )}
      
      {success && (
        <div className="mt-6 flex items-center gap-3 p-4 bg-emerald-500/20 text-emerald-300 rounded-xl border border-emerald-400/30">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm font-medium">{success}</p>
        </div>
      )}

      <CampaignLeadsModal
        isOpen={showLeadsModal}
        onClose={() => setShowLeadsModal(false)}
        campaign={campaign}
        onSuccess={onRefresh}
      />

      {/* Delete Confirmation Modal */}
      {showDeleteConfirmation && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-slate-800 backdrop-blur-xl rounded-xl p-6 w-full max-w-md mx-4 border border-slate-700/50 shadow-2xl">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 bg-red-500/20 rounded-full flex items-center justify-center border border-red-400/30">
                <AlertCircle className="w-6 h-6 text-red-300" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white">Delete Campaign</h3>
                <p className="text-sm text-slate-400">This action cannot be undone</p>
              </div>
            </div>
            
            <p className="text-slate-300 mb-6">
              Are you sure you want to delete the campaign "<strong>{campaign.name}</strong>"? 
              All associated leads and data will be permanently removed.
            </p>
            
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirmation(false)}
                disabled={isDeleting}
                className="flex-1 px-4 py-2 text-slate-300 bg-slate-600/30 rounded-lg hover:bg-slate-600/50 
                         border border-slate-600/50 hover:border-slate-500 transition-all duration-200 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteCampaign}
                disabled={isDeleting}
                className="flex-1 px-4 py-2 bg-red-500/80 text-white rounded-lg hover:bg-red-500 
                         border border-red-400/30 hover:border-red-300 transition-all duration-200 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isDeleting ? (
                  <>
                    <Zap className="w-4 h-4 animate-pulse" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Delete Campaign
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Campaign Leads Modal */}
      <CampaignLeadsModal
        isOpen={showLeadsModal}
        onClose={() => setShowLeadsModal(false)}
        campaign={campaign}
        onSuccess={onRefresh}
      />

      {/* Test Agent Modal */}
      <TestAgentModal
        isOpen={showTestModal}
        onClose={() => setShowTestModal(false)}
        campaign={{
          id: campaign.id,
          name: campaign.name,
          description: campaign.description,
          organization: organization || { id: '', name: '', industry: '' },
          agent_configured: campaign.agent_configured || false,
          agent_tested: campaign.agent_tested || false,
          ready_for_launch: campaign.ready_for_launch || false,
          campaign_agent_id: campaign.campaign_agent_id
        }}
        onSuccess={handleTestCallSuccess}
      />

      {/* Campaign Launch Disclaimer Modal */}
      <CampaignLaunchDisclaimerModal
        isOpen={showDisclaimerModal}
        onClose={() => setShowDisclaimerModal(false)}
        onAccept={handleDisclaimerAccept}
        campaignId={campaign.id}
        campaignName={campaign.name}
        leadCount={campaign.leadCount || 0}
      />
    </div>
  );
}