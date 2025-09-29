import React from 'react';
import { motion } from 'framer-motion';
import { 
  Clock, CheckCircle2, AlertCircle, User, Settings, 
  TestTube, Rocket, Calendar, Timer 
} from 'lucide-react';

interface Campaign {
  id: string;
  name: string;
  organization_name: string;
  status: string;
  assigned_prompt_engineer_id?: string;
  assigned_engineer_name?: string;
  assigned_at?: string;
  agent_configured: boolean;
  agent_tested: boolean;
  ready_for_launch: boolean;
  configuration_completed_at?: string;
  testing_completed_at?: string;
  setup_progress?: string;
}

interface CampaignReadinessTrackerProps {
  campaign: Campaign;
  showTimeline?: boolean;
  compact?: boolean;
}

const readinessStages = [
  {
    key: 'assigned',
    label: 'Engineer Assigned',
    icon: User,
    getStatus: (campaign: Campaign) => !!campaign.assigned_prompt_engineer_id,
    getTimestamp: (campaign: Campaign) => campaign.assigned_at
  },
  {
    key: 'configured',
    label: 'Agent Configured',
    icon: Settings,
    getStatus: (campaign: Campaign) => campaign.agent_configured,
    getTimestamp: (campaign: Campaign) => campaign.configuration_completed_at
  },
  {
    key: 'tested',
    label: 'Agent Tested',
    icon: TestTube,
    getStatus: (campaign: Campaign) => campaign.agent_tested,
    getTimestamp: (campaign: Campaign) => campaign.testing_completed_at
  },
  {
    key: 'ready',
    label: 'Ready for Launch',
    icon: Rocket,
    getStatus: (campaign: Campaign) => campaign.ready_for_launch,
    getTimestamp: (campaign: Campaign) => null // This doesn't have a specific timestamp
  }
];

const getOverallProgress = (campaign: Campaign) => {
  const completedStages = readinessStages.filter(stage => stage.getStatus(campaign)).length;
  return (completedStages / readinessStages.length) * 100;
};

const getProgressColorClasses = (progress: number) => {
  if (progress === 100) return {
    text: 'text-emerald-500',
    ring: 'text-emerald-500',
    gradient: 'bg-gradient-to-r from-emerald-500 to-emerald-400'
  };
  if (progress >= 75) return {
    text: 'text-blue-500',
    ring: 'text-blue-500',
    gradient: 'bg-gradient-to-r from-blue-500 to-blue-400'
  };
  if (progress >= 50) return {
    text: 'text-yellow-500',
    ring: 'text-yellow-500',
    gradient: 'bg-gradient-to-r from-yellow-500 to-yellow-400'
  };
  return {
    text: 'text-red-500',
    ring: 'text-red-500',
    gradient: 'bg-gradient-to-r from-red-500 to-red-400'
  };
};

const getUrgencyLevel = (campaign: Campaign) => {
  const assignedDate = campaign.assigned_at ? new Date(campaign.assigned_at) : null;
  if (!assignedDate) return null;
  
  const daysSinceAssigned = (Date.now() - assignedDate.getTime()) / (1000 * 60 * 60 * 24);
  
  if (daysSinceAssigned > 5 && !campaign.ready_for_launch) return 'high';
  if (daysSinceAssigned > 3 && !campaign.agent_tested) return 'medium';
  if (daysSinceAssigned > 1 && !campaign.agent_configured) return 'low';
  
  return null;
};

const formatTimeAgo = (timestamp: string | null) => {
  if (!timestamp) return null;
  
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  
  if (days > 0) {
    return `${days} day${days === 1 ? '' : 's'} ago`;
  } else if (hours > 0) {
    return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  } else {
    return 'Recently';
  }
};

export const CampaignReadinessTracker: React.FC<CampaignReadinessTrackerProps> = ({ 
  campaign, 
  showTimeline = false,
  compact = false 
}) => {
  const progress = getOverallProgress(campaign);
  const progressColorClasses = getProgressColorClasses(progress);
  const urgency = getUrgencyLevel(campaign);

  if (compact) {
    return (
      <div className="flex items-center gap-3">
        {/* Progress Ring */}
        <div className="relative w-8 h-8">
          <svg className="w-8 h-8 transform -rotate-90" viewBox="0 0 32 32">
            <circle
              cx="16"
              cy="16"
              r="12"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="text-slate-600"
            />
            <motion.circle
              cx="16"
              cy="16"
              r="12"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray={`${2 * Math.PI * 12}`}
              initial={{ strokeDashoffset: 2 * Math.PI * 12 }}
              animate={{ strokeDashoffset: 2 * Math.PI * 12 * (1 - progress / 100) }}
              transition={{ duration: 1, ease: "easeOut" }}
              className={progressColorClasses.ring}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-xs font-semibold text-white">{Math.round(progress)}%</span>
          </div>
        </div>

        {/* Status Indicators */}
        <div className="flex items-center gap-1">
          {readinessStages.map((stage) => {
            const isCompleted = stage.getStatus(campaign);
            const Icon = stage.icon;
            
            return (
              <div
                key={stage.key}
                className={`w-5 h-5 rounded-full flex items-center justify-center ${
                  isCompleted 
                    ? 'bg-green-500/20 text-green-400' 
                    : 'bg-slate-600/50 text-slate-500'
                }`}
                title={stage.label}
              >
                <Icon className="w-3 h-3" />
              </div>
            );
          })}
        </div>

        {/* Urgency Indicator */}
        {urgency && (
          <div className={`px-2 py-1 rounded text-xs font-medium ${
            urgency === 'high' 
              ? 'bg-red-500/20 text-red-400 border border-red-400/30'
              : urgency === 'medium'
              ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-400/30'
              : 'bg-blue-500/20 text-blue-400 border border-blue-400/30'
          }`}>
            {urgency === 'high' ? 'Urgent' : urgency === 'medium' ? 'Overdue' : 'Attention'}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Overall Progress */}
      <div className="bg-slate-800/50 backdrop-blur-sm rounded-lg p-4 border border-slate-700/50">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-semibold text-white">Setup Progress</h3>
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-400">{Math.round(progress)}% Complete</span>
            {urgency && (
              <div className={`px-2 py-1 rounded text-xs font-medium ${
                urgency === 'high' 
                  ? 'bg-red-500/20 text-red-400 border border-red-400/30'
                  : urgency === 'medium'
                  ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-400/30'
                  : 'bg-blue-500/20 text-blue-400 border border-blue-400/30'
              }`}>
                <AlertCircle className="w-3 h-3 inline mr-1" />
                {urgency === 'high' ? 'Urgent' : urgency === 'medium' ? 'Overdue' : 'Needs Attention'}
              </div>
            )}
          </div>
        </div>
        
        <div className="w-full bg-slate-700 rounded-full h-3">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 1, ease: "easeOut" }}
            className={`h-3 rounded-full ${progressColorClasses.gradient}`}
          />
        </div>
      </div>

      {/* Detailed Stage Progress */}
      <div className="space-y-3">
        {readinessStages.map((stage, index) => {
          const isCompleted = stage.getStatus(campaign);
          const timestamp = stage.getTimestamp(campaign);
          const Icon = stage.icon;
          
          return (
            <motion.div
              key={stage.key}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.1 }}
              className={`flex items-center gap-4 p-4 rounded-lg border ${
                isCompleted
                  ? 'bg-green-500/10 border-green-400/30'
                  : 'bg-slate-800/30 border-slate-600/30'
              }`}
            >
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                isCompleted ? 'bg-green-500/20 text-green-400' : 'bg-slate-600 text-slate-400'
              }`}>
                {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
              </div>
              
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium text-white">{stage.label}</h4>
                  {isCompleted && timestamp && (
                    <div className="flex items-center gap-1 text-xs text-slate-400">
                      <Timer className="w-3 h-3" />
                      <span>{formatTimeAgo(timestamp)}</span>
                    </div>
                  )}
                </div>
                
                {stage.key === 'assigned' && campaign.assigned_engineer_name && (
                  <p className="text-sm text-slate-400 mt-1">
                    Assigned to {campaign.assigned_engineer_name}
                  </p>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Timeline View */}
      {showTimeline && (
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-lg p-4 border border-slate-700/50">
          <h3 className="text-lg font-semibold text-white mb-4">Timeline</h3>
          <div className="space-y-3">
            {readinessStages
              .filter(stage => stage.getStatus(campaign) && stage.getTimestamp(campaign))
              .sort((a, b) => {
                const timestampA = a.getTimestamp(campaign);
                const timestampB = b.getTimestamp(campaign);
                if (!timestampA || !timestampB) return 0;
                return new Date(timestampA).getTime() - new Date(timestampB).getTime();
              })
              .map((stage) => {
                const timestamp = stage.getTimestamp(campaign);
                const Icon = stage.icon;
                
                return (
                  <div key={stage.key} className="flex items-center gap-3 text-sm">
                    <div className="w-6 h-6 rounded-full bg-green-500/20 text-green-400 flex items-center justify-center">
                      <Icon className="w-3 h-3" />
                    </div>
                    <span className="text-white font-medium">{stage.label}</span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-400">{formatTimeAgo(timestamp)}</span>
                    {timestamp && (
                      <>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-500">{new Date(timestamp).toLocaleDateString()}</span>
                      </>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
};