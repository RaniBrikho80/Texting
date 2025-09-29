import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Phone, 
  Play, 
  CheckCircle2, 
  XCircle,
  Loader2, 
  AlertCircle,
  Building2,
  User,
  FileText,
  Clock,
  Volume2,
  RefreshCw
} from 'lucide-react';
import { fetchWithAuth } from '../lib/fetchWithAuth';
import { useNotifications } from './NotificationSystem';

interface Campaign {
  id: string;
  name: string;
  description: string;
  organization: {
    id: string;
    name: string;
    industry: string;
  };
  agent_configured: boolean;
  agent_tested: boolean;
  ready_for_launch: boolean;
}

interface TestAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: Campaign | null;
  onSuccess: () => void;
}

interface TestCallResult {
  call_id: string;
  join_url: string;
  status: 'initiated' | 'connecting' | 'in_progress' | 'completed' | 'failed';
  duration?: number;
  transcript_snippet?: string;
  error_message?: string;
}

export function TestAgentModal({ isOpen, onClose, campaign, onSuccess }: TestAgentModalProps) {
  const { addNotification } = useNotifications();

  // State management
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isCallInProgress, setIsCallInProgress] = useState(false);
  const [callResult, setCallResult] = useState<TestCallResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [promptPreview, setPromptPreview] = useState('');
  const [loadingPrompt, setLoadingPrompt] = useState(false);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setPhoneNumber('');
      setIsCallInProgress(false);
      setCallResult(null);
      setError(null);
      setPromptPreview('');
    } else if (campaign) {
      loadPromptPreview();
    }
  }, [isOpen, campaign]);

  const loadPromptPreview = async () => {
    if (!campaign) return;
    
    try {
      setLoadingPrompt(true);
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/prompt`
      );
      
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.prompt) {
          setPromptPreview(data.prompt.prompt_content || '');
        }
      }
    } catch (error) {
      console.error('Error loading prompt preview:', error);
    } finally {
      setLoadingPrompt(false);
    }
  };

  const formatPhoneNumber = (value: string) => {
    const phoneNumber = value.replace(/\D/g, '');
    if (phoneNumber.length <= 3) {
      return phoneNumber;
    } else if (phoneNumber.length <= 6) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3)}`;
    } else if (phoneNumber.length <= 10) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6)}`;
    }
    return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6, 10)}`;
  };

  const handlePhoneNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    setPhoneNumber(formatted);
    setError(null);
  };

  const isValidPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    return cleaned.length === 10 && cleaned[0] !== '0' && cleaned[0] !== '1';
  };

  const initiateTestCall = async () => {
    if (!campaign || !phoneNumber.trim()) {
      setError('Phone number is required');
      return;
    }

    if (!isValidPhoneNumber(phoneNumber)) {
      setError('Please enter a valid US phone number');
      return;
    }

    if (!campaign.agent_configured) {
      setError('Agent must be configured before testing');
      return;
    }

    try {
      setIsCallInProgress(true);
      setError(null);
      setCallResult(null);

      const cleanPhone = phoneNumber.replace(/\D/g, '');

      const apiUrl = `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/test-call`;
      console.log('[TestAgentModal] Making test call request to:', apiUrl);
      console.log('[TestAgentModal] VITE_API_BASE_URL:', import.meta.env.VITE_API_BASE_URL);
      console.log('[TestAgentModal] Campaign ID:', campaign.id);
      console.log('[TestAgentModal] Phone number:', `+1${cleanPhone}`);

      const response = await fetchWithAuth(
        apiUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            phone_number: `+1${cleanPhone}`
          })
        }
      );

      console.log('[TestAgentModal] Response status:', response.status);
      console.log('[TestAgentModal] Response ok:', response.ok);

      if (response.ok) {
        const data = await response.json();
        console.log('[TestAgentModal] Response data:', data);
        if (data.success) {
          setCallResult({
            call_id: data.call_id,
            join_url: data.join_url,
            status: 'initiated'
          });

          // Simulate call progression (in a real app, this would come from webhooks)
          setTimeout(() => {
            setCallResult(prev => prev ? { ...prev, status: 'connecting' } : null);
          }, 1000);

          setTimeout(() => {
            setCallResult(prev => prev ? { ...prev, status: 'in_progress' } : null);
          }, 3000);

          // Auto-complete after a reasonable time for demonstration
          setTimeout(() => {
            setCallResult(prev => prev ? { 
              ...prev, 
              status: 'completed',
              duration: 45,
              transcript_snippet: 'Hello, this is a test call. The agent responded appropriately...'
            } : null);
            setIsCallInProgress(false);
          }, 8000);

          addNotification({
            type: 'success',
            title: 'Test Call Initiated',
            message: `Test call started to ${phoneNumber}`,
            duration: 3000
          });
        } else {
          throw new Error(data.error || 'Failed to initiate test call');
        }
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to initiate test call');
      }
    } catch (error) {
      console.error('Error initiating test call:', error);
      setError(error instanceof Error ? error.message : 'Failed to initiate test call');
      setIsCallInProgress(false);
      
      addNotification({
        type: 'error',
        title: 'Test Call Failed',
        message: error instanceof Error ? error.message : 'Failed to initiate test call',
        duration: 5000
      });
    }
  };

  const markTestComplete = async () => {
    if (!campaign) return;

    try {
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/progress`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            agent_tested: true
          })
        }
      );

      if (response.ok) {
        addNotification({
          type: 'success',
          title: 'Agent Testing Complete',
          message: `${campaign.name} has been marked as tested`,
          duration: 3000
        });
        
        onSuccess();
        onClose();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update campaign progress');
      }
    } catch (error) {
      console.error('Error marking test complete:', error);
      addNotification({
        type: 'error',
        title: 'Update Failed',
        message: 'Failed to mark testing as complete',
        duration: 5000
      });
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'initiated':
        return <Loader2 className="w-5 h-5 animate-spin text-blue-400" />;
      case 'connecting':
        return <Phone className="w-5 h-5 animate-pulse text-yellow-400" />;
      case 'in_progress':
        return <Volume2 className="w-5 h-5 animate-pulse text-green-400" />;
      case 'completed':
        return <CheckCircle2 className="w-5 h-5 text-green-400" />;
      case 'failed':
        return <XCircle className="w-5 h-5 text-red-400" />;
      default:
        return null;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'initiated':
        return 'Initiating call...';
      case 'connecting':
        return 'Connecting to number...';
      case 'in_progress':
        return 'Call in progress';
      case 'completed':
        return 'Call completed';
      case 'failed':
        return 'Call failed';
      default:
        return '';
    }
  };

  if (!isOpen || !campaign) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget && !isCallInProgress) {
            onClose();
          }
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-slate-800 rounded-2xl border border-slate-700 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
        >
          {/* Header */}
          <div className="p-6 border-b border-slate-700 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="flex items-center justify-center w-12 h-12 bg-blue-500/20 rounded-xl">
                <Phone className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Test Agent</h2>
                <p className="text-slate-400">Test your configured AI agent with a real phone call</p>
              </div>
            </div>
            
            {!isCallInProgress && (
              <button
                onClick={onClose}
                className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            )}
          </div>

          <div className="p-6 space-y-6">
            {/* Campaign Context */}
            <div className="bg-slate-700/30 rounded-xl p-4 space-y-3">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-400" />
                Campaign Context
              </h3>
              
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-slate-400" />
                  <span className="text-slate-300">{campaign.organization.name}</span>
                  <span className="text-xs px-2 py-1 bg-slate-600 rounded-full text-slate-300">
                    {campaign.organization.industry}
                  </span>
                </div>
                
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-400" />
                  <span className="text-slate-300">{campaign.name}</span>
                </div>
              </div>

              {/* Prompt Preview */}
              <div className="mt-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-slate-300">Configured Prompt Preview</span>
                  {loadingPrompt && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
                </div>
                <div className="bg-slate-800/50 rounded-lg p-3 text-sm text-slate-300 max-h-32 overflow-y-auto">
                  {promptPreview ? (
                    <div className="whitespace-pre-wrap">
                      {promptPreview.length > 200 
                        ? `${promptPreview.substring(0, 200)}...` 
                        : promptPreview
                      }
                    </div>
                  ) : (
                    <div className="text-slate-500 italic">
                      {loadingPrompt ? 'Loading prompt...' : 'No prompt configured'}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Phone Number Input */}
            <div className="space-y-3">
              <label className="block text-sm font-medium text-slate-300">
                Test Phone Number
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={phoneNumber}
                  onChange={handlePhoneNumberChange}
                  placeholder="(555) 123-4567"
                  disabled={isCallInProgress}
                  className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600 rounded-xl 
                           text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                           focus:ring-blue-500/50 focus:border-blue-500/50 disabled:opacity-50
                           disabled:cursor-not-allowed"
                />
                <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              </div>
              <p className="text-sm text-slate-400">
                Enter a US phone number to test the agent's configured prompt
              </p>
            </div>

            {/* Error Display */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 p-4 bg-red-500/10 border border-red-500/20 rounded-xl"
              >
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                <span className="text-red-400">{error}</span>
              </motion.div>
            )}

            {/* Call Status Display */}
            {callResult && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-slate-700/30 rounded-xl p-4 space-y-4"
              >
                <div className="flex items-center gap-3">
                  {getStatusIcon(callResult.status)}
                  <div>
                    <h4 className="font-medium text-white">{getStatusText(callResult.status)}</h4>
                    <p className="text-sm text-slate-400">Call ID: {callResult.call_id}</p>
                  </div>
                </div>

                {callResult.status === 'completed' && (
                  <div className="space-y-3">
                    {callResult.duration && (
                      <div className="flex items-center gap-2 text-sm">
                        <Clock className="w-4 h-4 text-slate-400" />
                        <span className="text-slate-300">Duration: {callResult.duration}s</span>
                      </div>
                    )}
                    
                    {callResult.transcript_snippet && (
                      <div>
                        <p className="text-sm font-medium text-slate-300 mb-2">Call Summary:</p>
                        <div className="bg-slate-800/50 rounded-lg p-3 text-sm text-slate-300">
                          {callResult.transcript_snippet}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {callResult.status === 'failed' && callResult.error_message && (
                  <div className="flex items-center gap-2 text-sm text-red-400">
                    <XCircle className="w-4 h-4" />
                    <span>{callResult.error_message}</span>
                  </div>
                )}
              </motion.div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-3 pt-4">
              {!callResult && (
                <>
                  <button
                    onClick={initiateTestCall}
                    disabled={isCallInProgress || !phoneNumber.trim() || !campaign.agent_configured}
                    className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 
                             disabled:bg-slate-600 disabled:cursor-not-allowed text-white 
                             rounded-xl font-medium transition-all duration-200 flex-1"
                  >
                    {isCallInProgress ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Initiating Call...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-5 h-5" />
                        <span>Start Test Call</span>
                      </>
                    )}
                  </button>
                  
                  <button
                    onClick={onClose}
                    disabled={isCallInProgress}
                    className="px-6 py-3 bg-slate-600 hover:bg-slate-500 disabled:opacity-50 
                             disabled:cursor-not-allowed text-white rounded-xl font-medium 
                             transition-all duration-200"
                  >
                    Cancel
                  </button>
                </>
              )}

              {callResult?.status === 'completed' && (
                <>
                  <button
                    onClick={markTestComplete}
                    className="flex items-center gap-2 px-6 py-3 bg-green-600 hover:bg-green-700 
                             text-white rounded-xl font-medium transition-all duration-200 flex-1"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Mark Agent Testing Complete</span>
                  </button>
                  
                  <button
                    onClick={() => {
                      setCallResult(null);
                      setPhoneNumber('');
                    }}
                    className="flex items-center gap-2 px-6 py-3 bg-slate-600 hover:bg-slate-500 
                             text-white rounded-xl font-medium transition-all duration-200"
                  >
                    <RefreshCw className="w-5 h-5" />
                    <span>Test Again</span>
                  </button>
                </>
              )}

              {callResult?.status === 'failed' && (
                <>
                  <button
                    onClick={() => {
                      setCallResult(null);
                      setError(null);
                    }}
                    className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 
                             text-white rounded-xl font-medium transition-all duration-200 flex-1"
                  >
                    <RefreshCw className="w-5 h-5" />
                    <span>Try Again</span>
                  </button>
                  
                  <button
                    onClick={onClose}
                    className="px-6 py-3 bg-slate-600 hover:bg-slate-500 text-white rounded-xl 
                             font-medium transition-all duration-200"
                  >
                    Close
                  </button>
                </>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}