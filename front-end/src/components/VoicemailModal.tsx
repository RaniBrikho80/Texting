import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Voicemail, Play, Pause, Download, Calendar, Clock, Phone, User, Trash2, CheckCircle, RefreshCcw, Loader2, VolumeX, Volume2 } from 'lucide-react';
import { useOrganization } from '../lib/context';

interface ReceptionistConfig {
  id: string;
  name: string;
  phone_number?: string;
}

interface VoicemailModalProps {
  isOpen: boolean;
  onClose: () => void;
  receptionist?: ReceptionistConfig;
  showAllAgents?: boolean;
}

interface VoicemailRecord {
  id: string;
  caller_phone: string;
  destination_phone?: string;
  duration_seconds: number;
  recording_url: string;
  transcription?: string;
  created_at: string;
  status: 'new' | 'listened' | 'archived';
  priority?: 'low' | 'normal' | 'high' | 'urgent';
}

export function VoicemailModal({ isOpen, onClose, receptionist, showAllAgents = false }: VoicemailModalProps) {
  const { organization } = useOrganization();
  const [voicemails, setVoicemails] = useState<VoicemailRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioElements, setAudioElements] = useState<{ [key: string]: HTMLAudioElement }>({});
  const [selectedVoicemails, setSelectedVoicemails] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isOpen && (showAllAgents || receptionist?.id)) {
      fetchVoicemails();
    }
  }, [isOpen, receptionist?.id, showAllAgents]);

  const fetchVoicemails = async () => {
    if (!organization?.id) return;
    if (!showAllAgents && !receptionist?.id) return;

    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');

      const response = await fetch(`/api/v1/voicemails?limit=50&sortOrder=desc`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch voicemails');
      }

      const data = await response.json();
      
      if (data.success) {
        let voicemailsList = data.data || [];
        
        // Only filter by receptionist if not showing all agents and receptionist has a phone number
        if (!showAllAgents && receptionist?.phone_number) {
          const cleanPhoneNumber = receptionist.phone_number.replace(/\D/g, '');
          voicemailsList = voicemailsList.filter((vm: VoicemailRecord) => {
            const vmPhone = vm.destination_phone?.replace(/\D/g, '') || '';
            return vmPhone === cleanPhoneNumber || vmPhone.endsWith(cleanPhoneNumber) || cleanPhoneNumber.endsWith(vmPhone);
          });
        }
        
        setVoicemails(voicemailsList);
      } else {
        throw new Error(data.error || 'Failed to fetch voicemails');
      }
    } catch (error) {
      console.error('Error fetching voicemails:', error);
      setError(error instanceof Error ? error.message : 'Failed to load voicemails');
    } finally {
      setLoading(false);
    }
  };

  const handlePlayPause = (voicemailId: string, recordingUrl: string) => {
    // Stop any currently playing audio
    Object.values(audioElements).forEach(audio => {
      audio.pause();
      audio.currentTime = 0;
    });

    if (playingId === voicemailId) {
      setPlayingId(null);
      return;
    }

    let audio = audioElements[voicemailId];
    if (!audio) {
      audio = new Audio(recordingUrl);
      setAudioElements(prev => ({ ...prev, [voicemailId]: audio }));
      
      audio.addEventListener('ended', () => {
        setPlayingId(null);
        markAsPlayed(voicemailId);
      });

      audio.addEventListener('error', (e) => {
        console.error('Audio playback error:', e);
        setPlayingId(null);
      });
    }

    audio.play()
      .then(() => setPlayingId(voicemailId))
      .catch((err) => {
        console.error('Failed to play audio:', err);
        setPlayingId(null);
      });
  };

  const markAsPlayed = async (voicemailId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(`/api/v1/voicemails/${voicemailId}/listened`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || ''
        }
      });

      setVoicemails(prev => prev.map(vm => 
        vm.id === voicemailId ? { ...vm, status: 'listened' } : vm
      ));
    } catch (error) {
      console.error('Failed to mark voicemail as played:', error);
    }
  };

  const handleDelete = async (voicemailId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`/api/v1/voicemails/${voicemailId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || ''
        }
      });

      if (response.ok) {
        setVoicemails(prev => prev.filter(vm => vm.id !== voicemailId));
        setSelectedVoicemails(prev => {
          const newSet = new Set(prev);
          newSet.delete(voicemailId);
          return newSet;
        });
      }
    } catch (error) {
      console.error('Failed to delete voicemail:', error);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedVoicemails.size === 0) return;

    try {
      const token = localStorage.getItem('jwt_token');
      const promises = Array.from(selectedVoicemails).map(id =>
        fetch(`/api/v1/voicemails/${id}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization?.id || ''
          }
        })
      );

      await Promise.all(promises);
      setVoicemails(prev => prev.filter(vm => !selectedVoicemails.has(vm.id)));
      setSelectedVoicemails(new Set());
    } catch (error) {
      console.error('Failed to delete voicemails:', error);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatPhoneNumber = (phone: string) => {
    if (!phone) return 'Unknown';
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    }
    return phone;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (!isOpen) return null;

  const modalContent = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto flex items-center p-4 lg:ml-80 z-[100]"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-slate-900/95 backdrop-blur-xl rounded-3xl border border-slate-700/50
                 w-full h-[85vh] flex flex-col z-[110]
                 shadow-[0_32px_80px_rgba(0,0,0,0.4)]"
        style={{ maxWidth: '100%' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex-shrink-0 p-4 sm:p-6 border-b border-slate-700/50 bg-slate-800/30 backdrop-blur-sm">
          <div className="flex items-center justify-between flex-wrap sm:flex-nowrap gap-3">
            <div className="flex items-center gap-2 sm:gap-4">
              <motion.div 
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ duration: 0.5, type: "spring" }}
                className="w-10 h-10 sm:w-14 sm:h-14 bg-gradient-to-br from-purple-500 via-purple-600 to-pink-600 
                           rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg"
              >
                <Voicemail className="w-5 h-5 sm:w-7 sm:h-7 text-white" />
              </motion.div>
              <div>
                <h2 className="text-lg sm:text-2xl font-bold text-white">
                  {showAllAgents ? 'All Voicemails' : `Voicemails for ${receptionist?.name || ''}`}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {showAllAgents ? 'Voicemails from all AI agents' : formatPhoneNumber(receptionist?.phone_number || '')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <motion.button
                onClick={fetchVoicemails}
                whileHover={{ scale: 1.05, rotate: 90 }}
                whileTap={{ scale: 0.95 }}
                className="p-2 text-slate-300 hover:text-white rounded-lg hover:bg-slate-700/50
                         transition-all duration-200"
              >
                <RefreshCcw className="w-5 h-5" />
              </motion.button>
              <motion.button
                onClick={onClose}
                whileHover={{ scale: 1.05, rotate: 90 }}
                whileTap={{ scale: 0.95 }}
                className="p-2 text-slate-300 hover:text-white rounded-lg hover:bg-slate-700/50
                         transition-all duration-200"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>
          </div>

          {/* Bulk Actions */}
          {selectedVoicemails.size > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center justify-between mt-4 p-3 bg-purple-500/20 rounded-lg border border-purple-400/30"
            >
              <span className="text-purple-300 font-medium">
                {selectedVoicemails.size} voicemail(s) selected
              </span>
              <div className="flex gap-2">
                <motion.button
                  onClick={() => setSelectedVoicemails(new Set())}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="px-3 py-1.5 text-slate-300 bg-slate-700/50 hover:bg-slate-600/50 
                           rounded-lg text-sm font-medium transition-all duration-200"
                >
                  Clear Selection
                </motion.button>
                <motion.button
                  onClick={handleBulkDelete}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="px-3 py-1.5 text-red-300 bg-red-500/20 hover:bg-red-500/30 
                           rounded-lg text-sm font-medium transition-all duration-200"
                >
                  Delete Selected
                </motion.button>
              </div>
            </motion.div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6" style={{ minHeight: 0 }}>
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full">
              <Loader2 className="w-8 h-8 text-purple-400 animate-spin mb-4" />
              <p className="text-slate-400">Loading voicemails...</p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-full">
              <VolumeX className="w-12 h-12 text-red-400 mb-4" />
              <p className="text-red-400">{error}</p>
              <motion.button
                onClick={fetchVoicemails}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="mt-4 px-4 py-2 bg-purple-500/20 text-purple-300 rounded-lg
                         hover:bg-purple-500/30 transition-all duration-200 font-medium"
              >
                Retry
              </motion.button>
            </div>
          ) : voicemails.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", duration: 0.5 }}
                className="w-20 h-20 bg-purple-500/20 rounded-full flex items-center justify-center mb-4"
              >
                <Voicemail className="w-10 h-10 text-purple-400" />
              </motion.div>
              <p className="text-slate-400 text-lg">No voicemails yet</p>
              <p className="text-slate-500 text-sm mt-2">New voicemails will appear here</p>
            </div>
          ) : (
            <div className="space-y-2 sm:space-y-3">
              {voicemails.map((voicemail, index) => (
                <motion.div
                  key={voicemail.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className={`bg-slate-800/50 rounded-xl border ${
                    voicemail.status === 'new' ? 'border-purple-400/50 shadow-lg shadow-purple-500/10' : 'border-slate-700/50'
                  } p-3 sm:p-4 hover:bg-slate-800/70 transition-all duration-200`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
                    {/* Checkbox */}
                    <input
                      type="checkbox"
                      checked={selectedVoicemails.has(voicemail.id)}
                      onChange={(e) => {
                        const newSet = new Set(selectedVoicemails);
                        if (e.target.checked) {
                          newSet.add(voicemail.id);
                        } else {
                          newSet.delete(voicemail.id);
                        }
                        setSelectedVoicemails(newSet);
                      }}
                      className="mt-1 w-4 h-4 text-purple-500 bg-slate-700 border-slate-600 rounded
                               focus:ring-purple-500 focus:ring-2"
                    />

                    {/* Main Content */}
                    <div className="flex-1">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-0 mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <Phone className="w-4 h-4 text-purple-400" />
                            <span className="text-white font-medium">
                              {formatPhoneNumber(voicemail.caller_phone)}
                            </span>
                            {voicemail.status === 'new' && (
                              <span className="px-2 py-0.5 bg-purple-500/30 text-purple-300 text-xs rounded-full font-medium">
                                NEW
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 sm:gap-4 mt-1 text-xs sm:text-sm text-slate-400">
                            <div className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatDate(voicemail.created_at)}
                            </div>
                            <div className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatDuration(voicemail.duration_seconds)}
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1 sm:gap-2">
                          <motion.button
                            onClick={() => handlePlayPause(voicemail.id, voicemail.recording_url)}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            className={`p-1.5 sm:p-2 rounded-lg transition-all duration-200 ${
                              playingId === voicemail.id
                                ? 'bg-purple-500/30 text-purple-300'
                                : 'bg-slate-700/50 text-slate-300 hover:text-white'
                            }`}
                          >
                            {playingId === voicemail.id ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4" />
                            )}
                          </motion.button>

                          <motion.a
                            href={voicemail.recording_url}
                            download
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            className="p-1.5 sm:p-2 bg-slate-700/50 text-slate-300 rounded-lg hover:text-white
                                     transition-all duration-200"
                          >
                            <Download className="w-4 h-4" />
                          </motion.a>

                          <motion.button
                            onClick={() => handleDelete(voicemail.id)}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            className="p-1.5 sm:p-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30
                                     transition-all duration-200"
                          >
                            <Trash2 className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </div>

                      {/* Transcription */}
                      {voicemail.transcription && (
                        <div className="mt-3 p-3 bg-slate-700/30 rounded-lg">
                          <p className="text-xs text-slate-400 mb-1">TRANSCRIPT</p>
                          <p className="text-sm text-slate-200 leading-relaxed">
                            {voicemail.transcription}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Stats */}
        <div className="flex-shrink-0 p-4 border-t border-slate-700/50 bg-slate-800/30">
          <div className="flex items-center justify-between text-sm">
            <div className="text-slate-400">
              Total: <span className="text-white font-medium">{voicemails.length}</span> voicemails
            </div>
            <div className="text-slate-400">
              Unplayed: <span className="text-purple-400 font-medium">
                {voicemails.filter(vm => vm.status === 'new').length}
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );

  return createPortal(modalContent, document.body);
}