import React, { useState } from 'react';
import { X, Target, Users, Phone, Clock, Settings, Zap, Bot, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useOrganization } from '../lib/context';
import { TransferModeSettings } from './TransferModeSettings';

interface CreateCampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function CreateCampaignModal({ isOpen, onClose, onSuccess }: CreateCampaignModalProps) {
  const { organization } = useOrganization();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [attemptSpacing, setAttemptSpacing] = useState(60);
  const [dialingWindowStart, setDialingWindowStart] = useState('09:00');
  const [dialingWindowEnd, setDialingWindowEnd] = useState('17:00');
  const [autoFlagThreshold, setAutoFlagThreshold] = useState(3);
  const [transferTimeout, setTransferTimeout] = useState(30);
  const [transferMode, setTransferMode] = useState<'softphone' | 'phone'>('softphone');
  const [transferNumber, setTransferNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication required');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name,
          description,
          max_attempts: maxAttempts,
          attempt_spacing_minutes: attemptSpacing,
          dialing_window_start: dialingWindowStart,
          dialing_window_end: dialingWindowEnd,
          auto_flag_threshold: autoFlagThreshold,
          transfer_mode: transferMode,
          transfer_number: transferMode === 'phone' ? transferNumber.replace(/\D/g, '') : null
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create campaign');
      }

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error creating campaign:', error);
      setError(error instanceof Error ? error.message : 'Failed to create campaign');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-700/50
                   w-full max-w-2xl max-h-[85vh] overflow-hidden
                   shadow-[0_32px_80px_rgba(0,0,0,0.4)] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Fixed Header */}
          <div className="flex items-center justify-between p-6 border-b border-slate-700/50 bg-slate-800/50 flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-600 
                           rounded-xl flex items-center justify-center shadow-lg">
                <Target className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Create AI Campaign</h2>
                <p className="text-sm text-slate-400">Design intelligent outbound campaigns</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto min-h-0">
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {/* Basic Information */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <Bot className="w-5 h-5 text-blue-400" />
                  <h3 className="text-lg font-semibold text-white">Campaign Details</h3>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Campaign Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Q1 Enterprise Outreach"
                    className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                             text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Description
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the purpose and goals of your campaign..."
                    rows={3}
                    className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                             text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none resize-none"
                  />
                </div>
              </div>

              {/* Call Settings */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <Phone className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-lg font-semibold text-white">Call Settings</h3>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Max Attempts per Lead
                    </label>
                    <input
                      type="number"
                      value={maxAttempts}
                      onChange={(e) => setMaxAttempts(parseInt(e.target.value))}
                      min="1"
                      max="10"
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white focus:border-purple-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Minutes Between Attempts
                    </label>
                    <input
                      type="number"
                      value={attemptSpacing}
                      onChange={(e) => setAttemptSpacing(parseInt(e.target.value))}
                      min="15"
                      max="1440"
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white focus:border-purple-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Dialing Window Start
                    </label>
                    <input
                      type="time"
                      value={dialingWindowStart}
                      onChange={(e) => setDialingWindowStart(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white focus:border-purple-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Dialing Window End
                    </label>
                    <input
                      type="time"
                      value={dialingWindowEnd}
                      onChange={(e) => setDialingWindowEnd(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white focus:border-purple-400 focus:outline-none"
                    />
                  </div>
                </div>

                <TransferModeSettings
                  transferMode={transferMode}
                  transferNumber={transferNumber}
                  onTransferModeChange={setTransferMode}
                  onTransferNumberChange={setTransferNumber}
                />

                {/* Transfer Timeout */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Transfer Timeout (seconds)
                  </label>
                  <input
                    type="number"
                    value={transferTimeout}
                    onChange={(e) => setTransferTimeout(parseInt(e.target.value))}
                    min="10"
                    max="300"
                    className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                             text-white focus:border-purple-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Error Display */}
              {error && (
                <div className="flex items-center gap-2 p-4 bg-red-500/20 border border-red-400/50
                             text-red-300 rounded-xl">
                  <Target className="w-5 h-5 flex-shrink-0" />
                  <p className="text-sm">{error}</p>
                </div>
              )}
            </form>
          </div>

          {/* Fixed Footer */}
          <div className="flex-shrink-0 p-6 border-t border-slate-700/50 bg-slate-800/50">
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2 text-slate-300 hover:text-white bg-slate-700/50 
                         hover:bg-slate-600/50 border border-slate-600/50 
                         rounded-xl transition-all duration-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                onClick={handleSubmit}
                disabled={loading || !name.trim()}
                className="px-6 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 
                         text-white rounded-xl hover:from-purple-700 hover:to-indigo-700 
                         transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                         flex items-center gap-2"
              >
                {loading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Create Campaign
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}