import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Phone, Sparkles, AlertCircle, Check, Loader } from 'lucide-react';
import { CRMClient } from '../../types/crm';

interface AICallModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: CRMClient;
  onCallInitiated?: () => void;
}

const CALL_SCRIPTS = [
  {
    id: 'onboarding',
    label: 'Onboarding Check-In',
    description: 'Check progress, answer questions, provide guidance'
  },
  {
    id: 'support',
    label: 'Technical Support',
    description: 'Help with setup issues and troubleshooting'
  },
  {
    id: 'demo',
    label: 'Feature Demo',
    description: 'Showcase new capabilities and features'
  },
  {
    id: 'renewal',
    label: 'Renewal Discussion',
    description: 'Discuss contract renewal and next steps'
  },
  {
    id: 'followup',
    label: 'General Follow-Up',
    description: 'Casual check-in and relationship building'
  }
];

type CallStatus = 'idle' | 'initiating' | 'connecting' | 'in-progress' | 'completed' | 'failed';

export function AICallModal({ isOpen, onClose, client, onCallInitiated }: AICallModalProps) {
  const [selectedScript, setSelectedScript] = useState('');
  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [error, setError] = useState('');
  const [callId, setCallId] = useState<string | null>(null);

  const handleStartCall = async () => {
    if (!selectedScript) {
      setError('Please select a call script');
      return;
    }

    try {
      setCallStatus('initiating');
      setError('');

      const response = await fetch(`/api/v1/portal/clients/${client.id}/call`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
        },
        body: JSON.stringify({
          scriptType: selectedScript,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to initiate call');
      }

      setCallId(data.data.callId);
      setCallStatus('connecting');
      
      setTimeout(() => {
        setCallStatus('in-progress');
      }, 2000);

      setTimeout(() => {
        setCallStatus('completed');
        onCallInitiated?.();
        
        setTimeout(() => {
          handleClose();
        }, 3000);
      }, 8000);
    } catch (err: any) {
      setError(err.message || 'Failed to initiate call');
      setCallStatus('failed');
    }
  };

  const handleClose = () => {
    if (callStatus === 'idle' || callStatus === 'completed' || callStatus === 'failed') {
      setSelectedScript('');
      setCallStatus('idle');
      setError('');
      setCallId(null);
      onClose();
    }
  };

  const getStatusDisplay = () => {
    switch (callStatus) {
      case 'initiating':
        return {
          icon: <Loader className="w-6 h-6 animate-spin" />,
          text: 'Initiating call...',
          color: 'text-blue-400'
        };
      case 'connecting':
        return {
          icon: <Phone className="w-6 h-6 animate-pulse" />,
          text: 'Connecting to client...',
          color: 'text-amber-400'
        };
      case 'in-progress':
        return {
          icon: <Phone className="w-6 h-6 animate-pulse" />,
          text: 'Call in progress...',
          color: 'text-emerald-400'
        };
      case 'completed':
        return {
          icon: <Check className="w-6 h-6" />,
          text: 'Call completed successfully',
          color: 'text-emerald-400'
        };
      case 'failed':
        return {
          icon: <AlertCircle className="w-6 h-6" />,
          text: 'Call failed',
          color: 'text-red-400'
        };
      default:
        return null;
    }
  };

  const statusDisplay = getStatusDisplay();
  const isCallActive = ['initiating', 'connecting', 'in-progress'].includes(callStatus);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-50"
            onClick={handleClose}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <div className="bg-gradient-to-br from-slate-800/95 to-slate-900/95 backdrop-blur-xl 
                          rounded-2xl border border-slate-700/40 shadow-2xl max-w-lg w-full p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-xl bg-gradient-to-r from-blue-500/20 to-blue-600/20 
                                border border-blue-400/30">
                    <Sparkles className="w-6 h-6 text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">AI Call</h3>
                    <p className="text-sm text-slate-400">
                      Initiate intelligent conversation
                    </p>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.1, rotate: 90 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={handleClose}
                  disabled={isCallActive}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 
                           rounded-lg transition-all disabled:opacity-50"
                >
                  <X className="w-6 h-6" />
                </motion.button>
              </div>

              <div className="bg-slate-700/30 rounded-xl p-4 mb-6">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm text-slate-400">Client</p>
                  <p className="text-white font-semibold">{client.client_name}</p>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-400">Phone</p>
                  <p className="text-white font-mono font-medium">{client.phone}</p>
                </div>
              </div>

              {callStatus === 'idle' && (
                <div className="mb-6">
                  <label className="block text-sm font-medium text-slate-300 mb-3">
                    Select Call Script
                  </label>
                  <div className="space-y-2">
                    {CALL_SCRIPTS.map(script => (
                      <motion.button
                        key={script.id}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setSelectedScript(script.id)}
                        className={`w-full text-left p-4 rounded-xl border transition-all ${
                          selectedScript === script.id
                            ? 'bg-blue-500/20 border-blue-400/50 shadow-lg shadow-blue-500/20'
                            : 'bg-slate-700/30 border-slate-600/30 hover:border-slate-500/50'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <h4 className={`font-semibold mb-1 ${
                              selectedScript === script.id ? 'text-blue-300' : 'text-white'
                            }`}>
                              {script.label}
                            </h4>
                            <p className="text-sm text-slate-400">
                              {script.description}
                            </p>
                          </div>
                          {selectedScript === script.id && (
                            <div className="p-1 rounded-full bg-blue-500 ml-3">
                              <Check className="w-4 h-4 text-white" />
                            </div>
                          )}
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {statusDisplay && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`mb-6 p-6 rounded-xl border ${
                    callStatus === 'completed'
                      ? 'bg-emerald-500/10 border-emerald-400/30'
                      : callStatus === 'failed'
                      ? 'bg-red-500/10 border-red-400/30'
                      : 'bg-blue-500/10 border-blue-400/30'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className={statusDisplay.color}>
                      {statusDisplay.icon}
                    </div>
                    <div className="flex-1">
                      <p className={`font-semibold ${statusDisplay.color}`}>
                        {statusDisplay.text}
                      </p>
                      {callId && (
                        <p className="text-sm text-slate-400 mt-1">
                          Call ID: {callId}
                        </p>
                      )}
                    </div>
                  </div>

                  {isCallActive && (
                    <div className="mt-4">
                      <div className="h-1 bg-slate-700/50 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: '100%' }}
                          transition={{ duration: 8, ease: 'linear' }}
                          className="h-full bg-gradient-to-r from-blue-500 to-emerald-500"
                        />
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-6 p-4 bg-red-500/20 border border-red-400/50 rounded-lg 
                           flex items-start gap-3"
                >
                  <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-red-300 font-medium">Error</p>
                    <p className="text-red-200 text-sm">{error}</p>
                  </div>
                </motion.div>
              )}

              <div className="flex gap-3">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleClose}
                  disabled={isCallActive}
                  className="flex-1 px-6 py-3 rounded-xl bg-slate-700/50 hover:bg-slate-700 
                           text-white font-medium transition-all disabled:opacity-50"
                >
                  {isCallActive ? 'Please Wait...' : 'Cancel'}
                </motion.button>

                {callStatus === 'idle' && (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleStartCall}
                    disabled={!selectedScript}
                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-xl 
                             bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 
                             hover:to-blue-700 text-white font-medium shadow-lg 
                             shadow-blue-500/30 transition-all disabled:opacity-50 
                             disabled:cursor-not-allowed"
                  >
                    <Phone className="w-5 h-5" />
                    Start Call
                  </motion.button>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
