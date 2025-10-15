import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle, Clock, AlertCircle, Phone, PlayCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useOrganization } from '../lib/context';

interface Receptionist {
  agent_id: string;
  agent_name: string;
  phone_number: string;
  configuration_status: 'draft' | 'pending_review' | 'published' | 'approved';
  agent_configured: boolean;
  approval_notes?: string;
  library_agent_id?: string;
}

interface ReceptionistWorkflowModalProps {
  isOpen: boolean;
  onClose: () => void;
  receptionist: Receptionist;
  onSuccess: () => void;
}

type WorkflowStep = 'prompt' | 'config' | 'test';

export function ReceptionistWorkflowModal({ isOpen, onClose, receptionist, onSuccess }: ReceptionistWorkflowModalProps) {
  const { organization } = useOrganization();
  const [currentStep, setCurrentStep] = useState<WorkflowStep>('prompt');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (receptionist) {
      // Determine starting step based on configuration status
      if (receptionist.configuration_status === 'published') {
        setCurrentStep('test');
      } else if (receptionist.agent_configured) {
        setCurrentStep('config');
      } else {
        setCurrentStep('prompt');
      }
    }
  }, [receptionist]);

  if (!isOpen) return null;

  const submitForReview = async () => {
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionist-workflow/${receptionist.agent_id}/submit-review`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            organizationId: organization?.id
          })
        }
      );

      if (!response.ok) throw new Error('Failed to submit for review');
      
      onSuccess();
      setCurrentStep('config');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit');
    } finally {
      setLoading(false);
    }
  };

  const makeTestCall = () => {
    // In a real implementation, this would initiate a call to the receptionist's number
    // For now, just alert the user to call the number
    alert(`Call ${receptionist.phone_number} from your phone to test the receptionist`);
  };

  const launchReceptionist = async () => {
    setLoading(true);
    setError(null);

    try {
      // Mark receptionist as live/active
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionist.agent_id}/launch`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            organizationId: organization?.id
          })
        }
      );

      if (!response.ok) throw new Error('Failed to launch receptionist');
      
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to launch');
    } finally {
      setLoading(false);
    }
  };

  const getStepStatus = (step: WorkflowStep) => {
    const steps: WorkflowStep[] = ['prompt', 'config', 'test'];
    const currentIndex = steps.indexOf(currentStep);
    const stepIndex = steps.indexOf(step);

    if (stepIndex < currentIndex) return 'completed';
    if (stepIndex === currentIndex) return 'current';
    return 'upcoming';
  };

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden border border-gray-700"
          >
            {/* Header */}
            <div className="relative p-6 border-b border-gray-700">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-white">{receptionist.agent_name} - Workflow</h2>
                  <p className="text-sm text-gray-400 mt-1">Configure and launch your AI receptionist</p>
                </div>
                <button
                  onClick={onClose}
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Progress Steps */}
              <div className="flex items-center justify-between mt-6 relative">
                <div className="absolute top-5 left-0 right-0 h-0.5 bg-gray-700">
                  <motion.div
                    className="h-full bg-blue-500"
                    initial={{ width: '0%' }}
                    animate={{
                      width: currentStep === 'prompt' ? '0%' : currentStep === 'config' ? '50%' : '100%'
                    }}
                    transition={{ duration: 0.3 }}
                  />
                </div>

                {(['prompt', 'config', 'test'] as WorkflowStep[]).map((step) => {
                  const status = getStepStatus(step);
                  const labels = {
                    prompt: 'Prompt Approval',
                    config: 'Configuration',
                    test: 'Test & Launch'
                  };
                  
                  return (
                    <div key={step} className="flex flex-col items-center relative z-10">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all ${
                          status === 'completed'
                            ? 'bg-green-500 border-green-500'
                            : status === 'current'
                            ? 'bg-blue-500 border-blue-500'
                            : 'bg-gray-800 border-gray-600'
                        }`}
                      >
                        {status === 'completed' ? (
                          <CheckCircle className="w-5 h-5 text-white" />
                        ) : status === 'current' ? (
                          <div className="w-3 h-3 bg-white rounded-full animate-pulse" />
                        ) : (
                          <div className="w-3 h-3 bg-gray-600 rounded-full" />
                        )}
                      </div>
                      <span className={`text-xs mt-2 ${status === 'current' ? 'text-white font-medium' : 'text-gray-400'}`}>
                        {labels[step]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-280px)]">
              <AnimatePresence mode="wait">
                {currentStep === 'prompt' && (
                  <motion.div
                    key="prompt"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="space-y-4"
                  >
                    <div className="bg-gray-800/50 rounded-lg p-6 border border-gray-700">
                      <h3 className="text-lg font-semibold text-white mb-4">Prompt Review Status</h3>
                      
                      <div className="flex items-start gap-4 mb-6">
                        <div className={`p-3 rounded-lg ${
                          receptionist.configuration_status === 'draft' ? 'bg-yellow-500/10' :
                          receptionist.configuration_status === 'pending_review' ? 'bg-blue-500/10' :
                          'bg-green-500/10'
                        }`}>
                          {receptionist.configuration_status === 'draft' ? (
                            <Clock className="w-6 h-6 text-yellow-500" />
                          ) : receptionist.configuration_status === 'pending_review' ? (
                            <Clock className="w-6 h-6 text-blue-500" />
                          ) : (
                            <CheckCircle className="w-6 h-6 text-green-500" />
                          )}
                        </div>
                        <div className="flex-1">
                          <h4 className="text-white font-medium">
                            {receptionist.configuration_status === 'draft' && 'Draft - Ready for Review'}
                            {receptionist.configuration_status === 'pending_review' && 'Pending Prompt Engineer Review'}
                            {receptionist.configuration_status === 'published' && 'Approved and Published'}
                          </h4>
                          <p className="text-sm text-gray-400 mt-1">
                            {receptionist.configuration_status === 'draft' && 'Submit your receptionist prompt for review by a prompt engineer'}
                            {receptionist.configuration_status === 'pending_review' && 'A prompt engineer will review your configuration shortly'}
                            {receptionist.configuration_status === 'published' && 'Your receptionist prompt has been approved'}
                          </p>
                        </div>
                      </div>

                      {receptionist.approval_notes && (
                        <div className="bg-gray-900/50 rounded-lg p-4 border border-gray-700">
                          <p className="text-sm font-medium text-gray-300 mb-2">Feedback:</p>
                          <p className="text-sm text-gray-400">{receptionist.approval_notes}</p>
                        </div>
                      )}
                    </div>

                    {error && (
                      <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-4 flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                        <p className="text-sm text-red-400">{error}</p>
                      </div>
                    )}
                  </motion.div>
                )}

                {currentStep === 'config' && (
                  <motion.div
                    key="config"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="space-y-4"
                  >
                    <div className="bg-gray-800/50 rounded-lg p-6 border border-gray-700">
                      <h3 className="text-lg font-semibold text-white mb-4">Agent Configuration</h3>
                      
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">Agent Name</label>
                            <div className="bg-gray-900/50 rounded-lg p-3 border border-gray-700">
                              <p className="text-white">{receptionist.agent_name}</p>
                            </div>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">Phone Number</label>
                            <div className="bg-gray-900/50 rounded-lg p-3 border border-gray-700 flex items-center gap-2">
                              <Phone className="w-4 h-4 text-gray-400" />
                              <p className="text-white">{receptionist.phone_number}</p>
                            </div>
                          </div>
                        </div>

                        <div className="bg-blue-500/10 border border-blue-500/50 rounded-lg p-4">
                          <p className="text-sm text-blue-400">
                            Configuration is complete. Your receptionist is ready for testing.
                          </p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {currentStep === 'test' && (
                  <motion.div
                    key="test"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="space-y-4"
                  >
                    <div className="bg-gray-800/50 rounded-lg p-6 border border-gray-700">
                      <h3 className="text-lg font-semibold text-white mb-4">Test & Launch</h3>
                      
                      <div className="space-y-6">
                        <div className="bg-gray-900/50 rounded-lg p-4 border border-gray-700">
                          <div className="flex items-center gap-3 mb-3">
                            <Phone className="w-5 h-5 text-blue-500" />
                            <h4 className="text-white font-medium">Test Your Receptionist</h4>
                          </div>
                          <p className="text-sm text-gray-400 mb-4">
                            Call <span className="text-white font-medium">{receptionist.phone_number}</span> to test your receptionist. 
                            All test calls are recorded and unlimited until launch.
                          </p>
                          <button
                            onClick={makeTestCall}
                            className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center justify-center gap-2 transition-colors"
                          >
                            <Phone className="w-4 h-4" />
                            Make Test Call
                          </button>
                        </div>

                        <div className="bg-green-500/10 border border-green-500/50 rounded-lg p-4">
                          <div className="flex items-center gap-3 mb-3">
                            <PlayCircle className="w-5 h-5 text-green-500" />
                            <h4 className="text-white font-medium">Ready to Launch</h4>
                          </div>
                          <p className="text-sm text-gray-400 mb-4">
                            Once you're satisfied with testing, launch your receptionist to make it live and available to handle real calls.
                          </p>
                          <button
                            onClick={launchReceptionist}
                            disabled={loading}
                            className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg flex items-center justify-center gap-2 transition-colors"
                          >
                            {loading ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Launching...
                              </>
                            ) : (
                              <>
                                <PlayCircle className="w-4 h-4" />
                                Launch Receptionist
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {error && (
                      <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-4 flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                        <p className="text-sm text-red-400">{error}</p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer */}
            <div className="p-6 border-t border-gray-700 flex justify-between">
              <button
                onClick={onClose}
                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
              >
                Close
              </button>
              
              <div className="flex gap-3">
                {currentStep === 'prompt' && receptionist.configuration_status === 'draft' && (
                  <button
                    onClick={submitForReview}
                    disabled={loading}
                    className="px-6 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white rounded-lg transition-colors flex items-center gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      'Submit for Review'
                    )}
                  </button>
                )}
                
                {currentStep === 'config' && (
                  <button
                    onClick={() => setCurrentStep('test')}
                    className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                  >
                    Continue to Testing
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
}
