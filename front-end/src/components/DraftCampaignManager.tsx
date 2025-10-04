import { useState, useEffect } from 'react';
import { Target, Users, Play, Zap, CheckCircle2, AlertCircle, Upload, Eye, UserCheck, Settings, Phone, Clock, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { useOrganization } from '../lib/context';
import { useAuth } from '../lib/auth';
import { fetchWithAuth } from '../lib/fetchWithAuth';
import CampaignLeadsModal from './CampaignLeadsModal';
import { TestAgentModal } from './TestAgentModal';
import { MessagingPanel } from './MessagingPanel';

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
  };
  onRefresh: () => void;
}

export function DraftCampaignManager({ campaign, onRefresh }: DraftCampaignManagerProps) {
  const { organization } = useOrganization();
  const { user } = useAuth();
  const isAdmin = user?.email === 'zoomvoice@clearvoice.ai'; // Admin check pattern from OutboundCallingPage
  const [showLeadsModal, setShowLeadsModal] = useState(false);
  const [showTestModal, setShowTestModal] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [messageCount, setMessageCount] = useState<number>(0);

  // Helper functions for workflow status
  const isPromptEngineerAssigned = Boolean(campaign.assigned_prompt_engineer_id);
  const isAgentConfigured = campaign.agent_configured || false;
  const isAgentTested = campaign.agent_tested || false;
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
  const canManageTestCalls = isAdmin;
  const canLaunchCampaign = isAdmin;
  const canDeleteCampaign = isAdmin;

  const handleLaunchCampaign = async () => {
    if (!campaign.id || !organization?.id) return;
    
    // Check if campaign has leads
    if (!campaign.leadCount || campaign.leadCount === 0) {
      setError('Please upload leads before launching the campaign');
      return;
    }

    try {
      setIsLaunching(true);
      setError(null);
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
      
      // Refresh campaigns after a short delay to show success message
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
          <div className="relative">
            <div className="w-16 h-16 bg-gradient-to-br from-amber-400 to-amber-600 
                         rounded-2xl flex items-center justify-center 
                         shadow-[0_8px_24px_rgba(251,191,36,0.25)]">
              <Target className="w-8 h-8 text-white" />
            </div>
            <div className="absolute -top-1 -right-1 w-6 h-6 bg-amber-500 rounded-full 
                         flex items-center justify-center animate-pulse">
              <div className="w-2 h-2 bg-white rounded-full"></div>
            </div>
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h3 className="text-2xl font-bold text-white group-hover:text-blue-100 transition-colors mb-1">{campaign.name}</h3>
              <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold border bg-amber-400/20 text-amber-300 border-amber-400/30">
                Draft
              </span>
            </div>
            <p className="text-slate-400 font-medium mt-2 group-hover:text-slate-300 transition-colors">{campaign.description}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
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
            onClick={handleLaunchCampaign}
            disabled={isLaunching || !canLaunch || !campaign.hasLeads || !campaign.leadCount || !canLaunchCampaign}
            title={!canLaunchCampaign ? "Admin access required to launch campaigns" : undefined}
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
                !isPromptEngineerAssigned ? '25%' :
                !isAgentConfigured ? '50%' :
                !isAgentTested ? '75%' : '100%'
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
             isPromptEngineerAssigned ? 'Agent configuration in progress' :
             (campaign.hasLeads && campaign.leadCount) ? 'Awaiting prompt engineer assignment' :
             'Upload leads to begin'}
          </div>
        </div>
      </div>

      {/* Lead Management Section */}
      <div className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50 shadow-lg mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-500/20 to-blue-600/30 
                         rounded-xl flex items-center justify-center shadow-sm border border-blue-400/30">
              <Users className="w-6 h-6 text-blue-300" />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-white">Lead Management</h4>
              <p className="text-sm text-slate-300">
                {campaign.hasLeads && campaign.leadCount ? `${campaign.leadCount} leads uploaded` : 'No leads uploaded yet'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowLeadsModal(true)}
              className="flex items-center gap-2 px-4 py-2 text-blue-300 bg-blue-500/20
                       hover:bg-blue-500/30 border border-blue-400/30 hover:border-blue-300 rounded-lg transition-all duration-200"
            >
              {campaign.hasLeads && campaign.leadCount ? (
                <>
                  <Eye className="w-4 h-4" />
                  Manage Leads
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Upload Leads
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Prompt Engineer Approval Section */}
      <div className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50 shadow-lg mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 bg-gradient-to-br rounded-xl flex items-center justify-center shadow-sm ${
              isPromptEngineerAssigned 
                ? 'from-green-500/20 to-green-600/30 border border-green-400/30' 
                : 'from-orange-500/20 to-orange-600/30 border border-orange-400/30'
            }`}>
              <UserCheck className={`w-6 h-6 ${
                isPromptEngineerAssigned ? 'text-green-300' : 'text-orange-300'
              }`} />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-white">Prompt Engineer Approval</h4>
              <p className="text-sm text-slate-300">
                {isPromptEngineerAssigned 
                  ? 'Campaign assigned to prompt engineer' 
                  : 'Awaiting prompt engineer assignment'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {isPromptEngineerAssigned ? (
              <div className="flex items-center gap-2 px-3 py-1 bg-green-500/20 text-green-300 border border-green-400/30 rounded-lg">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-sm font-medium">Assigned</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1 bg-orange-500/20 text-orange-300 border border-orange-400/30 rounded-lg">
                <Clock className="w-4 h-4" />
                <span className="text-sm font-medium">Pending</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Agent Configuration Section */}
      <div className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50 shadow-lg mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 bg-gradient-to-br rounded-xl flex items-center justify-center shadow-sm ${
              isAgentConfigured 
                ? 'from-green-500/20 to-green-600/30 border border-green-400/30' 
                : 'from-slate-500/20 to-slate-600/30 border border-slate-400/30'
            }`}>
              <Settings className={`w-6 h-6 ${
                isAgentConfigured ? 'text-green-300' : 'text-slate-400'
              }`} />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-white">Agent Configuration</h4>
              <p className="text-sm text-slate-300">
                {isAgentConfigured 
                  ? 'AI agent configured and ready' 
                  : isPromptEngineerAssigned ? 'Configuration in progress' : 'Waiting for prompt engineer'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {isAgentConfigured ? (
              <div className="flex items-center gap-2 px-3 py-1 bg-green-500/20 text-green-300 border border-green-400/30 rounded-lg">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-sm font-medium">Configured</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1 bg-slate-500/20 text-slate-400 border border-slate-400/30 rounded-lg">
                <Clock className="w-4 h-4" />
                <span className="text-sm font-medium">Pending</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Test Call Section */}
      <div className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50 shadow-lg mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 bg-gradient-to-br rounded-xl flex items-center justify-center shadow-sm ${
              isAgentTested 
                ? 'from-green-500/20 to-green-600/30 border border-green-400/30' 
                : isAgentConfigured ? 'from-blue-500/20 to-blue-600/30 border border-blue-400/30' : 'from-slate-500/20 to-slate-600/30 border border-slate-400/30'
            }`}>
              <Phone className={`w-6 h-6 ${
                isAgentTested ? 'text-green-300' : isAgentConfigured ? 'text-blue-300' : 'text-slate-400'
              }`} />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-white">Test Calls</h4>
              <p className="text-sm text-slate-300">
                {isAgentTested 
                  ? 'Test calls completed successfully' 
                  : isAgentConfigured ? 'Ready for test calls' : 'Agent configuration required'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {isAgentTested && (
              <div className="flex items-center gap-2 px-3 py-1 bg-green-500/20 text-green-300 border border-green-400/30 rounded-lg">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-sm font-medium">Tested</span>
              </div>
            )}
            <button
              onClick={handleTestCall}
              disabled={!canManageTestCalls || !isAgentConfigured}
              className="flex items-center gap-2 px-4 py-2 bg-blue-500/20 text-blue-300 rounded-lg 
                       hover:bg-blue-500/30 border border-blue-400/30 hover:border-blue-300 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              title={!canManageTestCalls ? "Admin access required for test calls" : !isAgentConfigured ? "Agent configuration required before testing" : "Test the campaign agent"}
            >
              {false ? (
                <>
                  <Zap className="w-4 h-4 animate-pulse" />
                  Testing...
                </>
              ) : (
                <>
                  <Phone className="w-4 h-4" />
                  {isAgentTested ? 'Test Again' : 'Start Test Call'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>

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
          ready_for_launch: campaign.ready_for_launch || false
        }}
        onSuccess={handleTestCallSuccess}
      />
    </div>
  );
}