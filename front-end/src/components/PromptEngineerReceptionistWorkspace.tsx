import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  CheckCircle, 
  XCircle, 
  Clock, 
  Loader2, 
  AlertCircle, 
  Bot, 
  Phone, 
  User, 
  Building2,
  Calendar,
  Settings,
  PlayCircle,
  RefreshCw,
  FileText
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useNotifications } from './NotificationSystem';
import { MessagingPanel } from './MessagingPanel';

interface Receptionist {
  agent_id: string;
  agent_name: string;
  phone_number: string;
  prompt: string;
  configuration_status: 'draft' | 'pending_review' | 'published';
  agent_configured: boolean;
  agent_tested?: boolean;
  ready_for_launch?: boolean;
  organization_id: string;
  organization_name?: string;
  industry?: string;
  assigned_at?: string;
  created_at: string;
  approval_notes?: string;
}

export function PromptEngineerReceptionistWorkspace() {
  const { user } = useAuth();
  const { addNotification } = useNotifications();
  const [receptionists, setReceptionists] = useState<Receptionist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReceptionist, setSelectedReceptionist] = useState<Receptionist | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchReceptionists();
  }, [user]);

  const fetchReceptionists = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/all?assignedEngineerId=${user?.id}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );

      if (!response.ok) throw new Error('Failed to fetch assigned receptionists');

      const data = await response.json();
      setReceptionists(data.receptionists || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load receptionists');
    } finally {
      setLoading(false);
    }
  };

  const refreshReceptionists = async () => {
    try {
      setRefreshing(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/all?assignedEngineerId=${user?.id}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );

      if (!response.ok) throw new Error('Failed to refresh receptionists');

      const data = await response.json();
      const freshReceptionists = data.receptionists || [];
      setReceptionists(freshReceptionists);
      
      // Update selected receptionist with fresh data
      if (selectedReceptionist) {
        const updated = freshReceptionists.find((r: Receptionist) => r.agent_id === selectedReceptionist.agent_id);
        if (updated) {
          setSelectedReceptionist(updated);
        }
      }
    } catch (err) {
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

  const handleApprove = async () => {
    if (!selectedReceptionist) return;

    setSubmitting(true);
    setError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionist-workflow/${selectedReceptionist.agent_id}/approve`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            organizationId: selectedReceptionist.organization_id,
            notes: reviewNotes
          })
        }
      );

      if (!response.ok) throw new Error('Failed to approve receptionist');

      addNotification({
        type: 'success',
        title: 'Receptionist Approved',
        message: `${selectedReceptionist.agent_name} has been approved`,
        duration: 5000
      });

      setSelectedReceptionist(null);
      setReviewNotes('');
      fetchReceptionists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedReceptionist || !reviewNotes.trim()) {
      setError('Please provide feedback for rejection');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionist-workflow/${selectedReceptionist.agent_id}/reject`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            organizationId: selectedReceptionist.organization_id,
            notes: reviewNotes
          })
        }
      );

      if (!response.ok) throw new Error('Failed to reject receptionist');

      addNotification({
        type: 'info',
        title: 'Receptionist Rejected',
        message: `${selectedReceptionist.agent_name} has been sent back for revisions`,
        duration: 5000
      });

      setSelectedReceptionist(null);
      setReviewNotes('');
      fetchReceptionists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject');
    } finally {
      setSubmitting(false);
    }
  };

  const updateReceptionistProgress = async (receptionistId: string, progress: Partial<{ agent_configured: boolean; agent_tested: boolean; ready_for_launch: boolean }>) => {
    try {
      setSubmitting(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${receptionistId}/progress`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(progress)
        }
      );

      if (!response.ok) {
        throw new Error('Failed to update receptionist progress');
      }

      // Show appropriate notification
      if (progress.agent_configured) {
        addNotification({
          type: 'success',
          title: 'Configuration Complete',
          message: `${selectedReceptionist?.agent_name} has been configured`,
          duration: 5000
        });
      } else if (progress.agent_tested) {
        addNotification({
          type: 'success',
          title: 'Testing Complete',
          message: `${selectedReceptionist?.agent_name} has been tested`,
          duration: 5000
        });
      } else if (progress.ready_for_launch) {
        addNotification({
          type: 'success',
          title: 'Ready for Launch',
          message: `${selectedReceptionist?.agent_name} is ready for production`,
          duration: 5000
        });
      }

      // Refresh data
      await refreshReceptionists();
    } catch (error) {
      console.error('Failed to update progress:', error);
      addNotification({
        type: 'error',
        title: 'Update Failed',
        message: 'Failed to update receptionist progress',
        duration: 3000
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getProgressPercent = (receptionist: Receptionist) => {
    let progress = 25; // Always assigned
    if (receptionist.agent_configured) progress += 25;
    if (receptionist.agent_tested) progress += 25;
    if (receptionist.ready_for_launch) progress += 25;
    return progress;
  };

  const getProgressColor = (progress: number) => {
    if (progress === 100) return 'from-green-500 to-emerald-500';
    if (progress >= 75) return 'from-blue-500 to-cyan-500';
    if (progress >= 50) return 'from-yellow-500 to-orange-500';
    return 'from-red-500 to-pink-500';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
      case 'pending_review': return 'text-blue-400 bg-blue-400/10 border-blue-400/20';
      case 'published': return 'text-green-400 bg-green-400/10 border-green-400/20';
      default: return 'text-slate-400 bg-slate-400/10 border-slate-400/20';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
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
    <div className="flex h-[calc(100vh-146px)]">
      {/* Receptionists List - Left Side (1/3) */}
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

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-4 bg-red-500/10 border border-red-500/50 rounded-lg p-3 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-red-400">{error}</p>
            </motion.div>
          )}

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
              {receptionists.map((receptionist, index) => (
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
                      <div className="flex items-center gap-2 text-sm text-slate-400 mb-1">
                        <Building2 className="w-4 h-4" />
                        <span>{receptionist.organization_name || 'Unknown Organization'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-slate-400">
                        <Phone className="w-4 h-4" />
                        <span>{receptionist.phone_number}</span>
                      </div>
                    </div>
                    <span className={`px-2 py-1 text-xs font-medium rounded-lg border ${getStatusColor(receptionist.configuration_status)}`}>
                      {receptionist.configuration_status === 'pending_review' ? 'Pending' : 
                       receptionist.configuration_status === 'draft' ? 'Draft' : 'Published'}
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
                      { key: 'configured', value: receptionist.agent_configured, icon: Settings },
                      { key: 'tested', value: receptionist.agent_tested || false, icon: CheckCircle },
                      { key: 'ready', value: receptionist.ready_for_launch || false, icon: PlayCircle },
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

      {/* Receptionist Details - Right Side (2/3) */}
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
                        <span className="text-slate-300">{selectedReceptionist.organization_name || 'Unknown Organization'}</span>
                      </div>
                      {selectedReceptionist.assigned_at && (
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-slate-400" />
                          <span className="text-slate-300">Assigned {new Date(selectedReceptionist.assigned_at).toLocaleDateString()}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-slate-400" />
                        <span className="text-slate-300">{selectedReceptionist.phone_number}</span>
                      </div>
                    </div>
                  </div>
                  <span className={`px-3 py-1 text-sm font-medium rounded-lg border ${getStatusColor(selectedReceptionist.configuration_status)}`}>
                    {selectedReceptionist.configuration_status === 'pending_review' ? 'Pending Review' : 
                     selectedReceptionist.configuration_status === 'draft' ? 'Draft' : 'Published'}
                  </span>
                </div>

                {selectedReceptionist.approval_notes && (
                  <div className="bg-blue-500/10 border border-blue-400/20 rounded-lg p-4">
                    <h4 className="text-sm font-medium text-blue-300 mb-2">Previous Review Notes</h4>
                    <p className="text-blue-200">{selectedReceptionist.approval_notes}</p>
                  </div>
                )}
              </div>

              {/* AI Prompt Section */}
              <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl p-6 border border-slate-700/50">
                <h3 className="text-lg font-semibold text-white mb-4">AI Prompt</h3>
                <div className="bg-slate-900/50 rounded-lg p-4 border border-slate-700 max-h-64 overflow-y-auto">
                  <p className="text-slate-300 whitespace-pre-wrap">{selectedReceptionist.prompt}</p>
                </div>
              </div>

              {/* Progress Tracking */}
              <div className="bg-slate-800/50 backdrop-blur-sm rounded-xl p-6 border border-slate-700/50">
                <h3 className="text-lg font-semibold text-white mb-4">Setup Progress</h3>
                
                <div className="space-y-4">
                  {/* Prompt Review Step */}
                  {selectedReceptionist.configuration_status === 'pending_review' && (
                    <div className="flex items-center justify-between p-4 rounded-lg border bg-blue-500/10 border-blue-400/20">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center bg-blue-500/20 text-blue-400">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-medium text-white">Prompt Review</h4>
                          <p className="text-sm text-slate-400">Review and approve the AI receptionist prompt</p>
                        </div>
                      </div>
                      
                      <div className="flex gap-2">
                        <motion.button
                          onClick={handleApprove}
                          disabled={submitting}
                          whileHover={{ scale: submitting ? 1 : 1.05 }}
                          whileTap={{ scale: submitting ? 1 : 0.95 }}
                          className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-slate-600 text-white rounded-lg text-sm font-medium transition-colors"
                        >
                          {submitting ? 'Processing...' : 'Approve'}
                        </motion.button>
                        <motion.button
                          onClick={handleReject}
                          disabled={submitting || !reviewNotes.trim()}
                          whileHover={{ scale: (submitting || !reviewNotes.trim()) ? 1 : 1.05 }}
                          whileTap={{ scale: (submitting || !reviewNotes.trim()) ? 1 : 0.95 }}
                          className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-600 text-white rounded-lg text-sm font-medium transition-colors"
                        >
                          Reject
                        </motion.button>
                      </div>
                    </div>
                  )}

                  {/* Review Notes Input (for pending review) */}
                  {selectedReceptionist.configuration_status === 'pending_review' && (
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Review Notes {!reviewNotes.trim() && <span className="text-red-400">(Required for rejection)</span>}
                      </label>
                      <textarea
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        placeholder="Add feedback or approval notes..."
                        rows={3}
                        className="w-full bg-slate-900/50 border border-slate-700 rounded-lg p-3 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none resize-none"
                      />
                    </div>
                  )}

                  {/* Configuration Step */}
                  <div className={`flex items-center justify-between p-4 rounded-lg border ${
                    selectedReceptionist.agent_configured 
                      ? 'bg-green-500/10 border-green-400/20' 
                      : 'bg-slate-700/30 border-slate-600/30'
                  }`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                        selectedReceptionist.agent_configured ? 'bg-green-500/20 text-green-400' : 'bg-slate-600 text-slate-400'
                      }`}>
                        <Settings className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-medium text-white">Agent Configuration</h4>
                        <p className="text-sm text-slate-400">Configure AI agent settings and behavior</p>
                      </div>
                    </div>
                    
                    {selectedReceptionist.configuration_status === 'published' && !selectedReceptionist.agent_configured && (
                      <motion.button
                        onClick={() => updateReceptionistProgress(selectedReceptionist.agent_id, { agent_configured: true })}
                        disabled={submitting}
                        whileHover={{ scale: submitting ? 1 : 1.05 }}
                        whileTap={{ scale: submitting ? 1 : 0.95 }}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-600 text-white rounded-lg text-sm font-medium transition-colors"
                      >
                        Configure
                      </motion.button>
                    )}
                  </div>

                  {/* Testing Step */}
                  <div className={`flex items-center justify-between p-4 rounded-lg border ${
                    selectedReceptionist.agent_tested 
                      ? 'bg-green-500/10 border-green-400/20' 
                      : 'bg-slate-700/30 border-slate-600/30'
                  }`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                        selectedReceptionist.agent_tested ? 'bg-green-500/20 text-green-400' : 'bg-slate-600 text-slate-400'
                      }`}>
                        <CheckCircle className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-medium text-white">Agent Testing</h4>
                        <p className="text-sm text-slate-400">Test the AI agent with sample calls</p>
                      </div>
                    </div>
                    
                    {selectedReceptionist.agent_configured && !selectedReceptionist.agent_tested && (
                      <motion.button
                        onClick={() => updateReceptionistProgress(selectedReceptionist.agent_id, { agent_tested: true })}
                        disabled={submitting}
                        whileHover={{ scale: submitting ? 1 : 1.05 }}
                        whileTap={{ scale: submitting ? 1 : 0.95 }}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-600 text-white rounded-lg text-sm font-medium transition-colors"
                      >
                        Mark Tested
                      </motion.button>
                    )}
                  </div>

                  {/* Ready for Launch Step */}
                  <div className={`flex items-center justify-between p-4 rounded-lg border ${
                    selectedReceptionist.ready_for_launch 
                      ? 'bg-green-500/10 border-green-400/20' 
                      : 'bg-slate-700/30 border-slate-600/30'
                  }`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                        selectedReceptionist.ready_for_launch ? 'bg-green-500/20 text-green-400' : 'bg-slate-600 text-slate-400'
                      }`}>
                        <PlayCircle className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-medium text-white">Ready for Launch</h4>
                        <p className="text-sm text-slate-400">Mark receptionist as ready for production</p>
                      </div>
                    </div>
                    
                    {selectedReceptionist.agent_tested && !selectedReceptionist.ready_for_launch && (
                      <motion.button
                        onClick={() => updateReceptionistProgress(selectedReceptionist.agent_id, { ready_for_launch: true })}
                        disabled={submitting}
                        whileHover={{ scale: submitting ? 1 : 1.05 }}
                        whileTap={{ scale: submitting ? 1 : 0.95 }}
                        className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-slate-600 text-white rounded-lg text-sm font-medium transition-colors"
                      >
                        Mark Ready
                      </motion.button>
                    )}
                  </div>
                </div>
              </div>

              {/* Messaging Panel */}
              <MessagingPanel
                entityType="receptionist"
                entityId={selectedReceptionist.agent_id}
                organizationId={selectedReceptionist.organization_id}
              />
            </motion.div>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="h-full flex items-center justify-center"
          >
            <div className="text-center">
              <Bot className="w-16 h-16 text-slate-600 mx-auto mb-4" />
              <p className="text-slate-400 text-lg">Select a receptionist to review</p>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
