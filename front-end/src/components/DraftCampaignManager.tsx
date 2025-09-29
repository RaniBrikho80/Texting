import { useState } from 'react';
import { Target, Users, Play, Zap, CheckCircle2, AlertCircle, Upload, Eye, UserCheck, Settings, Phone, Clock, Trash2 } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { useAuth } from '../lib/auth';
import CampaignLeadsModal from './CampaignLeadsModal';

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
  const [isLaunching, setIsLaunching] = useState(false);
  const [isTestCalling, setIsTestCalling] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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

  const handleTestCall = async () => {
    if (!campaign.id || !organization?.id) return;

    try {
      setIsTestCalling(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign.id}/test-call`, {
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
        throw new Error(errorData.error || 'Failed to initiate test call');
      }

      setSuccess('Test call initiated successfully!');
      
      setTimeout(() => {
        onRefresh();
      }, 1500);
    } catch (error) {
      console.error('Error initiating test call:', error);
      setError(error instanceof Error ? error.message : 'Failed to initiate test call');
    } finally {
      setIsTestCalling(false);
    }
  };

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
      setError(error.message || 'Failed to delete campaign');
      setTimeout(() => setError(null), 5000);
      setShowDeleteConfirmation(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-white via-blue-50/30 to-indigo-50/50 
                  rounded-2xl border-2 border-blue-100/60 p-8 
                  shadow-[0_8px_32px_rgba(59,130,246,0.12)]">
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
              <h3 className="text-2xl font-bold text-gray-900 mb-1">{campaign.name}</h3>
              <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold border bg-amber-100 text-amber-800 border-amber-200">
                Draft
              </span>
            </div>
            <p className="text-gray-600 font-medium mt-2">{campaign.description}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          {canDeleteCampaign && (
            <button
              onClick={() => setShowDeleteConfirmation(true)}
              disabled={isDeleting}
              className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg 
                       hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
            className="flex items-center gap-2 px-5 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 
                     text-white rounded-xl hover:from-emerald-600 hover:to-teal-600 
                     transition-all duration-200 disabled:opacity-50 shadow-lg hover:shadow-xl
                     transform hover:-translate-y-0.5"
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

      {/* Lead Management Section */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-gray-100/50 shadow-sm mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-blue-200 
                         rounded-xl flex items-center justify-center shadow-sm">
              <Users className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-gray-900">Lead Management</h4>
              <p className="text-sm text-gray-600">
                {campaign.hasLeads && campaign.leadCount ? `${campaign.leadCount} leads uploaded` : 'No leads uploaded yet'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowLeadsModal(true)}
              className="flex items-center gap-2 px-4 py-2 text-blue-700 bg-blue-50
                       hover:bg-blue-100 rounded-lg transition-colors"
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
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-gray-100/50 shadow-sm mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 bg-gradient-to-br rounded-xl flex items-center justify-center shadow-sm ${
              isPromptEngineerAssigned 
                ? 'from-green-100 to-green-200' 
                : 'from-orange-100 to-orange-200'
            }`}>
              <UserCheck className={`w-6 h-6 ${
                isPromptEngineerAssigned ? 'text-green-600' : 'text-orange-600'
              }`} />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-gray-900">Prompt Engineer Approval</h4>
              <p className="text-sm text-gray-600">
                {isPromptEngineerAssigned 
                  ? 'Campaign assigned to prompt engineer' 
                  : 'Awaiting prompt engineer assignment'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {isPromptEngineerAssigned ? (
              <div className="flex items-center gap-2 px-3 py-1 bg-green-100 text-green-700 rounded-lg">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-sm font-medium">Assigned</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1 bg-orange-100 text-orange-700 rounded-lg">
                <Clock className="w-4 h-4" />
                <span className="text-sm font-medium">Pending</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Agent Configuration Section */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-gray-100/50 shadow-sm mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 bg-gradient-to-br rounded-xl flex items-center justify-center shadow-sm ${
              isAgentConfigured 
                ? 'from-green-100 to-green-200' 
                : 'from-gray-100 to-gray-200'
            }`}>
              <Settings className={`w-6 h-6 ${
                isAgentConfigured ? 'text-green-600' : 'text-gray-500'
              }`} />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-gray-900">Agent Configuration</h4>
              <p className="text-sm text-gray-600">
                {isAgentConfigured 
                  ? 'AI agent configured and ready' 
                  : isPromptEngineerAssigned ? 'Configuration in progress' : 'Waiting for prompt engineer'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {isAgentConfigured ? (
              <div className="flex items-center gap-2 px-3 py-1 bg-green-100 text-green-700 rounded-lg">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-sm font-medium">Configured</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1 bg-gray-100 text-gray-600 rounded-lg">
                <Clock className="w-4 h-4" />
                <span className="text-sm font-medium">Pending</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Test Call Section */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-gray-100/50 shadow-sm mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 bg-gradient-to-br rounded-xl flex items-center justify-center shadow-sm ${
              isAgentTested 
                ? 'from-green-100 to-green-200' 
                : isAgentConfigured ? 'from-blue-100 to-blue-200' : 'from-gray-100 to-gray-200'
            }`}>
              <Phone className={`w-6 h-6 ${
                isAgentTested ? 'text-green-600' : isAgentConfigured ? 'text-blue-600' : 'text-gray-500'
              }`} />
            </div>
            <div>
              <h4 className="text-lg font-semibold text-gray-900">Test Calls</h4>
              <p className="text-sm text-gray-600">
                {isAgentTested 
                  ? 'Test calls completed successfully' 
                  : isAgentConfigured ? 'Ready for test calls' : 'Agent configuration required'}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {isAgentTested ? (
              <div className="flex items-center gap-2 px-3 py-1 bg-green-100 text-green-700 rounded-lg">
                <CheckCircle2 className="w-4 h-4" />
                <span className="text-sm font-medium">Tested</span>
              </div>
            ) : (
              <button
                onClick={handleTestCall}
                disabled={isTestCalling || !isAgentConfigured || !canManageTestCalls}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg 
                         hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                title={!canManageTestCalls ? "Admin access required for test calls" : undefined}
              >
                {isTestCalling ? (
                  <>
                    <Zap className="w-4 h-4 animate-pulse" />
                    Testing...
                  </>
                ) : (
                  <>
                    <Phone className="w-4 h-4" />
                    Start Test Call
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Campaign Progress */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-gray-100/50">
        <h4 className="text-lg font-semibold text-gray-900 mb-4">Campaign Progress</h4>
        
        <div className="space-y-3 mb-4">
          {/* Progress Steps */}
          <div className="flex items-center gap-3">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              campaign.hasLeads && campaign.leadCount ? 'bg-green-500' : 'bg-gray-300'
            }`}>
              {campaign.hasLeads && campaign.leadCount ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <div className="w-2 h-2 bg-white rounded-full"></div>
              )}
            </div>
            <span className={`text-sm font-medium ${
              campaign.hasLeads && campaign.leadCount ? 'text-green-700' : 'text-gray-500'
            }`}>
              Leads Uploaded ({campaign.leadCount || 0})
            </span>
          </div>
          
          <div className="flex items-center gap-3">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              isPromptEngineerAssigned ? 'bg-green-500' : 'bg-gray-300'
            }`}>
              {isPromptEngineerAssigned ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <div className="w-2 h-2 bg-white rounded-full"></div>
              )}
            </div>
            <span className={`text-sm font-medium ${
              isPromptEngineerAssigned ? 'text-green-700' : 'text-gray-500'
            }`}>
              Prompt Engineer Assigned
            </span>
          </div>
          
          <div className="flex items-center gap-3">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              isAgentConfigured ? 'bg-green-500' : 'bg-gray-300'
            }`}>
              {isAgentConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <div className="w-2 h-2 bg-white rounded-full"></div>
              )}
            </div>
            <span className={`text-sm font-medium ${
              isAgentConfigured ? 'text-green-700' : 'text-gray-500'
            }`}>
              Agent Configured
            </span>
          </div>
          
          <div className="flex items-center gap-3">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
              isAgentTested ? 'bg-green-500' : 'bg-gray-300'
            }`}>
              {isAgentTested ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : (
                <div className="w-2 h-2 bg-white rounded-full"></div>
              )}
            </div>
            <span className={`text-sm font-medium ${
              isAgentTested ? 'text-green-700' : 'text-gray-500'
            }`}>
              Testing Complete
            </span>
          </div>
        </div>
        
        <div className="relative w-full bg-gray-200 rounded-full h-3 overflow-hidden shadow-inner mb-3">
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
          <div className="text-sm font-medium text-gray-700">
            {canLaunch ? 'Ready to launch!' :
             isAgentTested ? 'Campaign setup complete' :
             isAgentConfigured ? 'Ready for testing' :
             isPromptEngineerAssigned ? 'Agent configuration in progress' :
             (campaign.hasLeads && campaign.leadCount) ? 'Awaiting prompt engineer assignment' :
             'Upload leads to begin'}
          </div>
        </div>
      </div>

      {/* Error/Success Messages */}
      {error && (
        <div className="mt-6 flex items-center gap-3 p-4 bg-red-50 text-red-700 rounded-xl border border-red-200">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm font-medium">{error}</p>
        </div>
      )}
      
      {success && (
        <div className="mt-6 flex items-center gap-3 p-4 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-200">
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
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md mx-4">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Delete Campaign</h3>
                <p className="text-sm text-gray-600">This action cannot be undone</p>
              </div>
            </div>
            
            <p className="text-gray-700 mb-6">
              Are you sure you want to delete the campaign "<strong>{campaign.name}</strong>"? 
              All associated leads and data will be permanently removed.
            </p>
            
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirmation(false)}
                disabled={isDeleting}
                className="flex-1 px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 
                         transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteCampaign}
                disabled={isDeleting}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 
                         transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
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
    </div>
  );
}