import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Phone, 
  Play, 
  CheckCircle2, 
  XCircle,
  Loader2, 
  AlertCircle,
  Volume2,
  RefreshCw,
  ThumbsUp,
  MessageSquare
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
  configuration_status?: string;
  campaign_agent_id?: string | null; // Track if campaign was created from a library agent
}

interface TestAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: Campaign | null;
  onSuccess: () => void;
  userRole?: string;
  entityType?: 'campaign' | 'receptionist'; // Add entity type detection
}

interface TestCallResult {
  call_id: string;
  join_url: string;
  status: 'initiated' | 'connecting' | 'in_progress' | 'completed' | 'failed';
  duration?: number;
  transcript_snippet?: string;
  error_message?: string;
}

export function TestAgentModal({ isOpen, onClose, campaign, onSuccess, userRole, entityType = 'campaign' }: TestAgentModalProps) {
  const isPromptEngineer = userRole === 'prompt_engineer';
  const isReceptionist = entityType === 'receptionist';
  const entityLabel = isReceptionist ? 'receptionist' : 'campaign';
  const entityLabelCap = isReceptionist ? 'Receptionist' : 'Campaign';
  const { addNotification } = useNotifications();

  // Determine if this is a brand new agent (vs. one from the library)
  // Only show "Save to library" checkbox for brand new agents
  const isNewAgent = !campaign?.campaign_agent_id;
  
  // DEBUG: Log campaign data to see if campaign_agent_id is present
  useEffect(() => {
    if (isOpen && campaign) {
      console.log('[TestAgentModal] Campaign data:', {
        id: campaign.id,
        name: campaign.name,
        campaign_agent_id: campaign.campaign_agent_id,
        isNewAgent: isNewAgent
      });
    }
  }, [isOpen, campaign, isNewAgent]);

  // State management
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isCallInProgress, setIsCallInProgress] = useState(false);
  const [callResult, setCallResult] = useState<TestCallResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isApproving, setIsApproving] = useState(false);
  const [isRequestingChanges, setIsRequestingChanges] = useState(false);
  const [changeMessage, setChangeMessage] = useState('');
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const [showSaveConfirmation, setShowSaveConfirmation] = useState(false);

  // Polling reference
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Stop polling when modal closes
  useEffect(() => {
    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };
  }, []);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setPhoneNumber('');
      setIsCallInProgress(false);
      setCallResult(null);
      setError(null);
      setChangeMessage('');
      setIsApproving(false);
      setIsRequestingChanges(false);
      setSaveToLibrary(true);
      setShowSaveConfirmation(false);
      
      // Stop polling when modal closes
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    }
  }, [isOpen, campaign]);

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

  const pollCallStatus = async (callId: string) => {
    try {
      const url = `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/call-history/${callId}`;
      console.log('[POLL] Checking status for call:', callId, 'URL:', url);
      // Note: fetchWithAuth automatically adds X-Organization-ID from localStorage
      const response = await fetchWithAuth(url);
      
      console.log('[POLL] Response status:', response.status, response.statusText, 'Content-Type:', response.headers.get('content-type'));
      
      if (response.ok) {
        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
          console.error('[POLL] Unexpected content type:', contentType);
          const text = await response.text();
          console.error('[POLL] Response body (first 200 chars):', text.substring(0, 200));
          return;
        }
        const data = await response.json();
        if (data.success && data.data) {
          const callData = data.data;
          
          // Map backend status to our UI status
          let uiStatus: 'initiated' | 'connecting' | 'in_progress' | 'completed' | 'failed' = 'initiated';
          
          if (callData.status === 'completed') {
            uiStatus = 'completed';
          } else if (callData.status === 'failed' || callData.status === 'busy' || callData.status === 'no-answer') {
            uiStatus = 'failed';
          } else if (callData.status === 'in-progress') {
            uiStatus = 'in_progress';
          } else if (callData.status === 'initiated' || callData.status === 'ringing') {
            uiStatus = 'connecting';
          }

          console.log('[POLL] Status update:', {
            backendStatus: callData.status,
            uiStatus,
            callId
          });

          // Update call result with new status
          setCallResult(prev => ({
            call_id: prev?.call_id || callId,
            join_url: prev?.join_url || '',
            status: uiStatus,
            duration: callData.duration,
            error_message: callData.failure_reason
          }));

          // Stop polling if we've reached a terminal state
          if (uiStatus === 'completed' || uiStatus === 'failed') {
            if (pollingIntervalRef.current) {
              clearInterval(pollingIntervalRef.current);
              pollingIntervalRef.current = null;
            }
          }
        }
      }
    } catch (error) {
      console.error('Error polling call status:', error);
    }
  };

  const startPolling = (callId: string) => {
    // Clear any existing polling interval
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
    }

    // Poll immediately
    pollCallStatus(callId);

    // Then poll every 1 second for fast status updates
    pollingIntervalRef.current = setInterval(() => {
      pollCallStatus(callId);
    }, 1000);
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

    if (!campaign.agent_configured && !campaign.configuration_status) {
      setError('Agent must be configured before testing');
      return;
    }

    try {
      setIsCallInProgress(true);
      setError(null);
      setCallResult(null);

      const cleanPhone = phoneNumber.replace(/\D/g, '');

      // Use different endpoint based on entity type
      const apiUrl = isReceptionist
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaign.id}/test-call`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/test-call`;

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

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          // Set initial status to 'connecting' for immediate UI feedback
          setCallResult({
            call_id: data.call_id,
            join_url: data.join_url,
            status: 'connecting'
          });
          setIsCallInProgress(false);

          // Start polling immediately for call status updates
          startPolling(data.call_id);

          addNotification({
            type: 'success',
            title: 'Test Call Initiated',
            message: `Test call started to ${phoneNumber}.`,
            duration: 5000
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

  const handleApprove = async (skipConfirmation = false) => {
    if (!campaign) return;

    // If user hasn't checked the box and hasn't confirmed, show confirmation (only for campaigns)
    if (!isReceptionist && !saveToLibrary && !skipConfirmation) {
      setShowSaveConfirmation(true);
      return;
    }

    try {
      setIsApproving(true);
      setError(null);
      setShowSaveConfirmation(false);

      // Use different endpoint based on entity type
      const endpoint = isReceptionist
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaign.id}/approve`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/approve`;

      const response = await fetchWithAuth(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            // Only save to library for brand new agents (not from library) when checkbox is checked
            save_to_library: isReceptionist ? false : (isNewAgent && saveToLibrary)
          })
        }
      );

      if (response.ok) {
        const responseData = await response.json();
        
        // Use the backend's actual message which reflects the real save status
        const successMessage = responseData.message || 
          `${campaign.name} has been approved and marked as ready for launch`;
        
        // Determine notification type based on actual library save result
        const notificationType = (!isReceptionist && saveToLibrary && responseData.library_error) ? 'warning' : 'success';
          
        addNotification({
          type: notificationType,
          title: `${entityLabelCap} Approved`,
          message: successMessage,
          duration: 5000
        });
        
        onSuccess();
        onClose();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || `Failed to approve ${entityLabel}`);
      }
    } catch (error) {
      console.error(`Error approving ${entityLabel}:`, error);
      setError(error instanceof Error ? error.message : `Failed to approve ${entityLabel}`);
      addNotification({
        type: 'error',
        title: 'Approval Failed',
        message: error instanceof Error ? error.message : `Failed to approve ${entityLabel}`,
        duration: 5000
      });
    } finally {
      setIsApproving(false);
    }
  };

  const handleRequestChanges = async () => {
    if (!campaign) return;

    try {
      setIsRequestingChanges(true);
      setError(null);

      // Use different endpoint based on entity type
      const endpoint = isReceptionist
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionists/${campaign.id}/request-changes`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/campaigns/${campaign.id}/request-changes`;

      const response = await fetchWithAuth(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: changeMessage || 'Changes requested after test call evaluation'
          })
        }
      );

      if (response.ok) {
        const responseData = await response.json();
        const chatActive = responseData.chatAlreadyActive;
        
        addNotification({
          type: chatActive ? 'warning' : 'info',
          title: chatActive ? 'Chat Session Active' : 'Chat Session Started',
          message: chatActive 
            ? 'You have an active chat session. Please continue the conversation in the chat panel below.'
            : `Chat started with prompt engineer for ${campaign.name}`,
          duration: 6000
        });
        
        onSuccess();
        onClose();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to request changes');
      }
    } catch (error) {
      console.error('Error requesting changes:', error);
      setError(error instanceof Error ? error.message : 'Failed to request changes');
      addNotification({
        type: 'error',
        title: 'Request Failed',
        message: error instanceof Error ? error.message : 'Failed to request changes',
        duration: 5000
      });
    } finally {
      setIsRequestingChanges(false);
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

  const modalContent = (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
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

                {callResult.status === 'failed' && callResult.error_message && (
                  <div className="flex items-center gap-2 text-sm text-red-400">
                    <XCircle className="w-4 h-4" />
                    <span>{callResult.error_message}</span>
                  </div>
                )}
              </motion.div>
            )}

            {/* Action Buttons */}
            <div className="space-y-3 pt-4">
              {!callResult && (
                <div className="flex items-center gap-3">
                  <button
                    onClick={initiateTestCall}
                    disabled={
                      isCallInProgress || 
                      !phoneNumber.trim() || 
                      (!campaign.agent_configured && !campaign.configuration_status)
                    }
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
                </div>
              )}

              {/* Approval workflow - Only show to customers, not prompt engineers */}
              {!isPromptEngineer && !campaign.ready_for_launch && (
                <>
                  {/* Save to library checkbox - only show for brand new agents (not from library) */}
                  {!isReceptionist && isNewAgent && (
                    <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4">
                      <label className="flex items-start gap-3 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={saveToLibrary}
                          onChange={(e) => setSaveToLibrary(e.target.checked)}
                          className="mt-1 w-5 h-5 rounded border-2 border-slate-500 
                                   checked:bg-blue-600 checked:border-blue-600
                                   focus:ring-2 focus:ring-blue-500/50 
                                   cursor-pointer transition-colors"
                        />
                        <div className="flex-1">
                          <span className="text-white font-medium block mb-1">
                            Save this agent to my library for future campaigns
                          </span>
                          <span className="text-slate-400 text-sm">
                            Approved agents can be instantly reused in future campaigns, skipping the configuration and testing workflow entirely.
                          </span>
                        </div>
                      </label>
                    </div>
                  )}

                  {/* Optional message for request changes */}
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-300">
                      Optional: Add a note for requested changes
                    </label>
                    <textarea
                      value={changeMessage}
                      onChange={(e) => setChangeMessage(e.target.value)}
                      placeholder="Describe what needs to be changed..."
                      rows={3}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600 rounded-xl 
                               text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                               focus:ring-blue-500/50 focus:border-blue-500/50 resize-none"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleApprove()}
                      disabled={
                        isApproving || 
                        isRequestingChanges || 
                        (callResult?.status !== 'in_progress' && callResult?.status !== 'completed')
                      }
                      className="flex items-center gap-2 px-6 py-3 bg-green-600 hover:bg-green-700 
                               disabled:bg-slate-600 disabled:cursor-not-allowed text-white 
                               rounded-xl font-medium transition-all duration-200 flex-1"
                      title={
                        (callResult?.status !== 'in_progress' && callResult?.status !== 'completed')
                          ? "Complete a test call before approving"
                          : "Approve campaign and mark as ready for launch"
                      }
                    >
                      {isApproving ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Approving...</span>
                        </>
                      ) : (
                        <>
                          <ThumbsUp className="w-5 h-5" />
                          <span>Approve & Launch</span>
                        </>
                      )}
                    </button>
                    
                    <button
                      onClick={handleRequestChanges}
                      disabled={
                        isApproving || 
                        isRequestingChanges || 
                        (callResult?.status !== 'in_progress' && callResult?.status !== 'completed')
                      }
                      className="flex items-center gap-2 px-6 py-3 bg-orange-600 hover:bg-orange-700 
                               disabled:bg-slate-600 disabled:cursor-not-allowed text-white 
                               rounded-xl font-medium transition-all duration-200 flex-1"
                      title={
                        (callResult?.status !== 'in_progress' && callResult?.status !== 'completed')
                          ? "Complete a test call before requesting changes"
                          : "Request changes to campaign configuration"
                      }
                    >
                      {isRequestingChanges ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Requesting...</span>
                        </>
                      ) : (
                        <>
                          <MessageSquare className="w-5 h-5" />
                          <span>Request Changes</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}

              {/* Test Again button - Show after a call has been made */}
              {callResult && (
                <button
                  onClick={() => {
                    setCallResult(null);
                    setPhoneNumber('');
                    setChangeMessage('');
                  }}
                  disabled={isApproving || isRequestingChanges}
                  className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-slate-600 hover:bg-slate-500 
                           disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-medium 
                           transition-all duration-200"
                >
                  <RefreshCw className="w-5 h-5" />
                  <span>Test Again with Different Number</span>
                </button>
              )}

              {callResult?.status === 'failed' && (
                <div className="flex items-center gap-3">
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
                </div>
              )}
            </div>
          </div>

          {/* Confirmation Dialog for Save to Library */}
          <AnimatePresence>
            {showSaveConfirmation && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 backdrop-blur-sm rounded-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.9, opacity: 0 }}
                  className="bg-slate-800 border border-slate-700 rounded-xl p-6 max-w-md mx-4 shadow-2xl"
                >
                  <div className="flex items-start gap-3 mb-4">
                    <div className="flex items-center justify-center w-10 h-10 bg-blue-500/20 rounded-lg flex-shrink-0">
                      <AlertCircle className="w-6 h-6 text-blue-400" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white mb-1">
                        Save Agent to Library?
                      </h3>
                      <p className="text-slate-400 text-sm">
                        You haven't checked the option to save this agent to your library. 
                        Saving it will allow you to instantly reuse it in future campaigns without 
                        going through configuration and testing again.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      onClick={() => {
                        setSaveToLibrary(true);
                        handleApprove(true);
                      }}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 
                               hover:bg-blue-700 text-white rounded-lg font-medium transition-all"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Yes, Save to Library & Approve</span>
                    </button>
                    
                    <button
                      onClick={() => handleApprove(true)}
                      className="w-full px-4 py-3 bg-slate-600 hover:bg-slate-500 text-white 
                               rounded-lg font-medium transition-all"
                    >
                      Approve Without Saving
                    </button>
                    
                    <button
                      onClick={() => setShowSaveConfirmation(false)}
                      className="w-full px-4 py-2 text-slate-400 hover:text-white 
                               transition-colors text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
}