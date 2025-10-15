import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { motion } from 'framer-motion';
import { 
  Settings, 
  CheckCircle2, 
  User, 
  Building2, 
  Phone, 
  Calendar,
  AlertCircle,
  PlayCircle,
  RefreshCw,
  FileText
} from 'lucide-react';
import { useNotifications } from './NotificationSystem';
import { ConfigureAgentModal } from './ConfigureAgentModal';
import { TestAgentModal } from './TestAgentModal';
import { MessagingPanel } from './MessagingPanel';

interface Receptionist {
  agent_id: string;
  agent_name: string;
  phone_number: string;
  prompt?: string;
  organization_id: string;
  organization_name: string;
  industry: string;
  configuration_status: 'pending_review' | 'draft' | 'published';
  assigned_prompt_engineer_id: string;
  assigned_engineer_name?: string;
  agent_configured: boolean;
  approval_notes?: string;
  created_at: string;
  updated_at: string;
  assigned_at: string;
}

export function PromptEngineerReceptionistWorkspace() {
  const { user, systemRole } = useAuth();
  const navigate = useNavigate();
  const { addNotification } = useNotifications();
  const [receptionists, setReceptionists] = useState<Receptionist[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReceptionist, setSelectedReceptionist] = useState<Receptionist | null>(null);
  const [updating, setUpdating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showConfigureModal, setShowConfigureModal] = useState(false);
  const [showTestModal, setShowTestModal] = useState(false);

  // Local progress tracking (since backend doesn't have agent_tested/ready_for_launch yet)
  const [progress, setProgress] = useState<{ [key: string]: { configured: boolean; tested: boolean; ready: boolean } }>({});

  useEffect(() => {
    fetchAssignedReceptionists();
  }, [user]);

  const fetchAssignedReceptionists = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        navigate('/login');
        return;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/all`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch assigned receptionists');
      }

      const data = await response.json();
      setReceptionists(data.receptionists || []);
    } catch (error) {
      console.error('Failed to fetch assigned receptionists:', error);
      addNotification({
        type: 'error',
        title: 'Fetch Failed',
        message: 'Failed to fetch assigned receptionists',
        duration: 3000
      });
    } finally {
      setLoading(false);
    }
  };

  const updateReceptionistProgress = async (agentId: string, progressUpdate: { configured?: boolean; tested?: boolean; ready?: boolean }) => {
    try {
      setUpdating(true);
      
      // Update local progress state
      setProgress(prev => ({
        ...prev,
        [agentId]: {
          ...prev[agentId],
          configured: progressUpdate.configured ?? prev[agentId]?.configured ?? false,
          tested: progressUpdate.tested ?? prev[agentId]?.tested ?? false,
          ready: progressUpdate.ready ?? prev[agentId]?.ready ?? false
        }
      }));

      // Show appropriate notification
      if (progressUpdate.configured !== undefined) {
        addNotification({
          type: 'success',
          title: progressUpdate.configured ? 'Agent Configured' : 'Configuration Reset',
          message: `${selectedReceptionist?.agent_name} configuration ${progressUpdate.configured ? 'saved' : 'reset'} successfully`,
          duration: 3000
        });
      } else if (progressUpdate.tested !== undefined) {
        addNotification({
          type: 'success',
          title: progressUpdate.tested ? 'Agent Tested' : 'Testing Reset',
          message: `${selectedReceptionist?.agent_name} ${progressUpdate.tested ? 'has been tested' : 'testing status reset'}`,
          duration: 3000
        });
      } else if (progressUpdate.ready !== undefined) {
        addNotification({
          type: 'success',
          title: progressUpdate.ready ? 'Ready for Launch' : 'Launch Status Reset',
          message: `${selectedReceptionist?.agent_name} ${progressUpdate.ready ? 'is ready for production' : 'launch status reset'}`,
          duration: 3000
        });
      }

      await fetchAssignedReceptionists();
    } catch (error) {
      console.error('Failed to update receptionist progress:', error);
    } finally {
      setUpdating(false);
    }
  };

  const handleConfigureAgent = () => {
    if (selectedReceptionist) {
      setShowConfigureModal(true);
    }
  };

  const handleTestAgent = () => {
    if (selectedReceptionist) {
      setShowTestModal(true);
    }
  };

  const refreshReceptionists = async () => {
    try {
      setRefreshing(true);
      await fetchAssignedReceptionists();
      
      // Update selected receptionist with fresh data if one is selected
      if (selectedReceptionist) {
        const updated = receptionists.find(r => r.agent_id === selectedReceptionist.agent_id);
        if (updated) {
          setSelectedReceptionist(updated);
        }
      }
    } catch (error) {
      console.error('Failed to refresh receptionists:', error);
      addNotification({
        type: 'error',
        title: 'Refresh Failed',
        message: 'Failed to refresh receptionist data',
        duration: 3000
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleModalSuccess = () => {
    refreshReceptionists();
    setShowConfigureModal(false);
    setShowTestModal(false);
    
    // Mark as configured when modal succeeds
    if (selectedReceptionist) {
      updateReceptionistProgress(selectedReceptionist.agent_id, { configured: true });
    }
  };

  const handleMarkReadyForLaunch = async () => {
    if (!selectedReceptionist) return;

    try {
      setUpdating(true);
      
      // Update progress
      updateReceptionistProgress(selectedReceptionist.agent_id, { ready: true });
      
      addNotification({
        type: 'success',
        title: 'Receptionist Ready for Launch',
        message: `${selectedReceptionist.agent_name} has been marked as ready for launch`,
        duration: 5000
      });

      await refreshReceptionists();
    } catch (error) {
      console.error('Failed to mark receptionist as ready for launch:', error);
      addNotification({
        type: 'error',
        title: 'Update Failed',
        message: 'Failed to mark receptionist as ready for launch',
        duration: 5000
      });
    } finally {
      setUpdating(false);
    }
  };

  const getProgressPercent = (receptionist: Receptionist) => {
    const prog = progress[receptionist.agent_id] || {};
    let percent = 25; // Always assigned
    if (receptionist.agent_configured || prog.configured) percent += 25;
    if (prog.tested) percent += 25;
    if (prog.ready) percent += 25;
    return percent;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending_review': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
      case 'draft': return 'text-blue-400 bg-blue-400/10 border-blue-400/20';
      case 'published': return 'text-green-400 bg-green-400/10 border-green-400/20';
      default: return 'text-slate-400 bg-slate-400/10 border-slate-400/20';
    }
  };

  const getProgressColor = (percent: number) => {
    if (percent === 100) return 'from-green-500 to-emerald-500';
    if (percent >= 75) return 'from-blue-500 to-cyan-500';
    if (percent >= 50) return 'from-yellow-500 to-orange-500';
    return 'from-red-500 to-pink-500';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-146px)]">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex items-center gap-3 text-white"
        >
          <RefreshCw className="w-6 h-6 animate-spin" />
          <span className="text-lg">Loading your assigned receptionists...</span>
        </motion.div>
      </div>
    );
  }

  return (
    <>
      <div className="flex h-[calc(100vh-146px)]">
        {/* Receptionists List */}
        <div className="w-1/3 border-r border-slate-700/50 bg-slate-800/30 overflow-y-auto">
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-white">Assigned Receptionists</h2>
              <motion.button
                onClick={refreshReceptionists}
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

            {receptionists.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center py-12"
              >
                <FileText className="w-12 h-12 text-slate-500 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-white mb-2">No Receptionists Assigned</h3>
                <p className="text-slate-400">You don't have any receptionists assigned to you yet.</p>
              </motion.div>
            ) : (
              <div className="space-y-4">
                {receptionists.map((receptionist, index) => {
                  const prog = progress[receptionist.agent_id] || {};
                  return (
                    <motion.div
                      key={receptionist.agent_id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 }}
                      onClick={() => setSelectedReceptionist(receptionist)}
                      className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 ${
                        selectedReceptionist?.agent_id === receptionist.agent_id
                          ? 'bg-green-500/10 border-green-400/30 shadow-lg'
                          : 'bg-slate-800/50 border-slate-700/50 hover:bg-slate-700/50 hover:border-slate-600/50'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <h3 className="font-medium text-white mb-1">{receptionist.agent_name}</h3>
                          <div className="flex items-center gap-2 text-sm text-slate-400">
                            <Building2 className="w-4 h-4" />
                            <span>{receptionist.organization_name}</span>
                          </div>
                        </div>
                        <span className={`px-2 py-1 text-xs font-medium rounded-lg border ${getStatusColor(receptionist.configuration_status)}`}>
                          {receptionist.configuration_status === 'pending_review' ? 'Pending' : receptionist.configuration_status.charAt(0).toUpperCase() + receptionist.configuration_status.slice(1)}
                        </span>
                      </div>

                      {/* Progress Bar */}
                      <div className="mb-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs text-slate-400">Setup Progress</span>
                          <span className="text-xs text-slate-300">{getProgressPercent(receptionist)}%</span>
                        </div>
                        <div className="w-full bg-slate-700 rounded-full h-2">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${getProgressPercent(receptionist)}%` }}
                            transition={{ duration: 1, delay: index * 0.1 }}
                            className={`h-2 rounded-full bg-gradient-to-r ${getProgressColor(getProgressPercent(receptionist))}`}
                          />
                        </div>
                      </div>

                      {/* Progress Indicators */}
                      <div className="flex items-center gap-1">
                        {[
                          { key: 'assigned', value: true, icon: User },
                          { key: 'configured', value: receptionist.agent_configured || prog.configured, icon: Settings },
                          { key: 'tested', value: prog.tested, icon: CheckCircle2 },
                          { key: 'ready', value: prog.ready, icon: PlayCircle },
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
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Receptionist Details */}
        <div className="flex-1 overflow-y-auto">
          {selectedReceptionist ? (
            <div className="p-6">
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-6"
              >
                {/* Receptionist Header */}
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl p-6 border border-slate-700/50">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h2 className="text-2xl font-bold text-white mb-2">{selectedReceptionist.agent_name}</h2>
                      <p className="text-slate-300 mb-4">AI Receptionist for {selectedReceptionist.organization_name}</p>
                      
                      <div className="flex items-center gap-6 text-sm">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-slate-400" />
                          <span className="text-slate-300">{selectedReceptionist.organization_name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-slate-400" />
                          <span className="text-slate-300">Assigned {new Date(selectedReceptionist.assigned_at).toLocaleDateString()}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-slate-400" />
                          <span className="text-slate-300">{selectedReceptionist.phone_number || '+15862501636'}</span>
                        </div>
                      </div>
                    </div>
                    <span className={`px-3 py-1 text-sm font-medium rounded-lg border ${getStatusColor(selectedReceptionist.configuration_status)}`}>
                      {selectedReceptionist.configuration_status === 'pending_review' ? 'Pending Review' : selectedReceptionist.configuration_status.charAt(0).toUpperCase() + selectedReceptionist.configuration_status.slice(1)}
                    </span>
                  </div>
                </div>

                {/* AI Prompt Preview */}
                {selectedReceptionist.prompt && (
                  <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl p-6 border border-slate-700/50">
                    <h3 className="text-lg font-semibold text-white mb-3">AI Prompt</h3>
                    <div className="bg-slate-900/50 rounded-lg p-4 border border-slate-600/30">
                      <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{selectedReceptionist.prompt}</p>
                    </div>
                  </div>
                )}

                {/* Progress Tracking */}
                <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl p-6 border border-slate-700/50">
                  <h3 className="text-lg font-semibold text-white mb-4">Setup Progress</h3>
                  
                  <div className="space-y-4">
                    {[
                      {
                        key: 'agent_configured',
                        title: 'Agent Configuration',
                        description: 'Configure AI agent prompts and behavior',
                        completed: selectedReceptionist.agent_configured || progress[selectedReceptionist.agent_id]?.configured,
                        icon: Settings
                      },
                      {
                        key: 'agent_tested',
                        title: 'Agent Testing',
                        description: 'Test the AI agent with sample calls',
                        completed: progress[selectedReceptionist.agent_id]?.tested,
                        icon: CheckCircle2
                      },
                      {
                        key: 'ready_for_launch',
                        title: 'Ready for Launch',
                        description: 'Mark receptionist as ready for production',
                        completed: progress[selectedReceptionist.agent_id]?.ready,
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
                                updateReceptionistProgress(selectedReceptionist.agent_id, { configured: false });
                              } else {
                                handleConfigureAgent();
                              }
                            } else if (key === 'agent_tested') {
                              if (completed) {
                                updateReceptionistProgress(selectedReceptionist.agent_id, { tested: false });
                              } else {
                                handleTestAgent();
                              }
                            } else if (key === 'ready_for_launch') {
                              if (completed) {
                                updateReceptionistProgress(selectedReceptionist.agent_id, { ready: false });
                              } else {
                                handleMarkReadyForLaunch();
                              }
                            }
                          }}
                          disabled={updating || (key === 'agent_tested' && !selectedReceptionist.agent_configured && !progress[selectedReceptionist.agent_id]?.configured) || (key === 'ready_for_launch' && (!selectedReceptionist.agent_configured && !progress[selectedReceptionist.agent_id]?.configured || !progress[selectedReceptionist.agent_id]?.tested))}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          className={`px-4 py-2 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${
                            completed
                              ? 'bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-400/30'
                              : updating || (key === 'agent_tested' && !selectedReceptionist.agent_configured && !progress[selectedReceptionist.agent_id]?.configured) || (key === 'ready_for_launch' && (!selectedReceptionist.agent_configured && !progress[selectedReceptionist.agent_id]?.configured || !progress[selectedReceptionist.agent_id]?.tested))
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
                    disabled={!selectedReceptionist.agent_configured && !progress[selectedReceptionist.agent_id]?.configured}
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
                    campaignId={selectedReceptionist.agent_id}
                    campaignName={selectedReceptionist.agent_name}
                    currentUserId={user?.id || ''}
                    currentUserRole="prompt_engineer"
                    entityType="receptionist"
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
                <h3 className="text-xl font-medium text-white mb-2">Select a receptionist to review</h3>
                <p className="text-slate-400">Choose a receptionist from the list to view details and manage configuration.</p>
              </motion.div>
            </div>
          )}
        </div>
      </div>

      {/* Configure Agent Modal */}
      <ConfigureAgentModal
        isOpen={showConfigureModal}
        onClose={() => setShowConfigureModal(false)}
        campaign={selectedReceptionist ? {
          id: selectedReceptionist.agent_id,
          name: selectedReceptionist.agent_name,
          organization: {
            id: selectedReceptionist.organization_id,
            name: selectedReceptionist.organization_name,
            industry: selectedReceptionist.industry
          }
        } as any : null}
        onSuccess={handleModalSuccess}
        entityType="receptionist"
      />

      {/* Test Agent Modal */}
      <TestAgentModal
        isOpen={showTestModal}
        onClose={() => setShowTestModal(false)}
        campaign={selectedReceptionist ? {
          id: selectedReceptionist.agent_id,
          name: selectedReceptionist.agent_name,
          organization: {
            id: selectedReceptionist.organization_id,
            name: selectedReceptionist.organization_name,
            industry: selectedReceptionist.industry
          }
        } as any : null}
        onSuccess={handleModalSuccess}
        userRole={systemRole}
        entityType="receptionist"
      />
    </>
  );
}
