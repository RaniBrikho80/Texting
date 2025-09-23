import React, { useState } from 'react';
import { Target, Users, Play, Zap, CheckCircle2, AlertCircle, Upload, Eye } from 'lucide-react';
import { useOrganization } from '../lib/context';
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
  };
  onRefresh: () => void;
}

export function DraftCampaignManager({ campaign, onRefresh }: DraftCampaignManagerProps) {
  const { organization } = useOrganization();
  const [showLeadsModal, setShowLeadsModal] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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
          <button
            onClick={handleLaunchCampaign}
            disabled={isLaunching || !campaign.hasLeads || !campaign.leadCount}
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

      {/* Campaign Progress */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-gray-100/50">
        <h4 className="text-lg font-semibold text-gray-900 mb-4">Campaign Progress</h4>
        
        <div className="relative w-full bg-gray-200 rounded-full h-4 overflow-hidden shadow-inner mb-3">
          <div 
            className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 
                     rounded-full transition-all duration-500 ease-out shadow-sm"
            style={{ width: campaign.hasLeads && campaign.leadCount ? '50%' : '0%' }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent rounded-full"></div>
        </div>
        
        <div className="flex justify-between items-center">
          <div className="text-sm font-medium text-gray-700">
            {campaign.hasLeads && campaign.leadCount ? 'Ready to launch' : 'Upload leads to continue'}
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
    </div>
  );
}