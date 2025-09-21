import React, { useState, useEffect } from 'react';
import { Play, Pause, Download, Phone, Calendar, Clock, MessageSquare, Trash2, CheckCircle } from 'lucide-react';
import axios from '../lib/axiosConfig';
import { motion } from 'framer-motion';

interface Voicemail {
  id: string;
  caller_phone_number: string;
  caller_name?: string;
  created_at: string;
  duration_seconds?: number;
  transcription?: string;
  recording_url?: string;
  status: 'new' | 'listened' | 'archived';
  metadata?: any;
}

interface VoicemailTabProps {
  organizationId: string;
  receptionistConfigId?: string;
}

const VoicemailTab: React.FC<VoicemailTabProps> = ({ organizationId, receptionistConfigId }) => {
  const [voicemails, setVoicemails] = useState<Voicemail[]>([]);
  const [loading, setLoading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioElements, setAudioElements] = useState<{ [key: string]: HTMLAudioElement }>({});
  const [filter, setFilter] = useState<'all' | 'new' | 'listened' | 'archived'>('all');

  useEffect(() => {
    fetchVoicemails();
  }, [organizationId, receptionistConfigId, filter]);

  const fetchVoicemails = async () => {
    setLoading(true);
    try {
      const params: any = {
        organization_id: organizationId,
        limit: 50
      };
      
      if (receptionistConfigId) {
        params.receptionist_config_id = receptionistConfigId;
      }
      
      if (filter !== 'all') {
        params.status = filter;
      }
      
      const response = await axios.get('/api/v1/voicemails', { params });
      setVoicemails(response.data);
    } catch (error) {
      console.error('Failed to fetch voicemails:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePlayPause = async (voicemail: Voicemail) => {
    if (!voicemail.recording_url) return;
    
    if (playingId === voicemail.id) {
      // Pause current
      audioElements[voicemail.id]?.pause();
      setPlayingId(null);
    } else {
      // Stop any playing audio
      Object.values(audioElements).forEach(audio => audio.pause());
      
      // Create or get audio element
      let audio = audioElements[voicemail.id];
      if (!audio) {
        audio = new Audio(voicemail.recording_url);
        audio.onended = () => setPlayingId(null);
        setAudioElements(prev => ({ ...prev, [voicemail.id]: audio }));
      }
      
      // Play new audio
      audio.play();
      setPlayingId(voicemail.id);
      
      // Mark as listened if new
      if (voicemail.status === 'new') {
        markAsListened(voicemail.id);
      }
    }
  };

  const markAsListened = async (id: string) => {
    try {
      await axios.patch(`/api/v1/voicemails/${id}`, { status: 'listened' });
      setVoicemails(prev => 
        prev.map(vm => vm.id === id ? { ...vm, status: 'listened' } : vm)
      );
    } catch (error) {
      console.error('Failed to mark voicemail as listened:', error);
    }
  };

  const deleteVoicemail = async (id: string) => {
    if (!confirm('Are you sure you want to delete this voicemail?')) return;
    
    try {
      await axios.delete(`/api/v1/voicemails/${id}`);
      setVoicemails(prev => prev.filter(vm => vm.id !== id));
    } catch (error) {
      console.error('Failed to delete voicemail:', error);
    }
  };

  const downloadRecording = (voicemail: Voicemail) => {
    if (!voicemail.recording_url) return;
    
    const a = document.createElement('a');
    a.href = voicemail.recording_url;
    a.download = `voicemail_${voicemail.caller_phone_number}_${new Date(voicemail.created_at).toISOString()}.mp3`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const formatDuration = (seconds?: number) => {
    if (!seconds) return '--:--';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11 && cleaned[0] === '1') {
      return `+1 (${cleaned.substring(1, 4)}) ${cleaned.substring(4, 7)}-${cleaned.substring(7)}`;
    }
    if (cleaned.length === 10) {
      return `(${cleaned.substring(0, 3)}) ${cleaned.substring(3, 6)}-${cleaned.substring(6)}`;
    }
    return phone;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'new':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
            <span className="w-1.5 h-1.5 bg-red-600 rounded-full mr-1.5 animate-pulse" />
            New
          </span>
        );
      case 'listened':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
            <CheckCircle className="w-3 h-3 mr-1" />
            Listened
          </span>
        );
      case 'archived':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
            Archived
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter Tabs */}
      <div className="flex gap-2 p-1 bg-slate-800/50 rounded-xl">
        {(['all', 'new', 'listened', 'archived'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`flex-1 px-4 py-2 rounded-lg font-medium transition-all duration-200 ${
              filter === tab
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg'
                : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
            {tab === 'new' && voicemails.filter(vm => vm.status === 'new').length > 0 && (
              <span className="ml-2 inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-red-500 rounded-full">
                {voicemails.filter(vm => vm.status === 'new').length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Voicemail List */}
      <div className="space-y-4">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-400"></div>
          </div>
        ) : voicemails.length === 0 ? (
          <div className="text-center py-12">
            <MessageSquare className="w-16 h-16 text-slate-600 mx-auto mb-4" />
            <p className="text-slate-400 text-lg">No voicemails found</p>
            <p className="text-slate-500 text-sm mt-2">
              {filter !== 'all' ? `No ${filter} voicemails` : 'Voicemails will appear here when received'}
            </p>
          </div>
        ) : (
          voicemails.map((voicemail) => (
            <motion.div
              key={voicemail.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`bg-slate-800/50 backdrop-blur-xl rounded-xl p-6 border ${
                voicemail.status === 'new' 
                  ? 'border-red-500/30 shadow-red-500/10' 
                  : 'border-slate-700/50'
              } hover:border-slate-600/50 transition-all duration-200`}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    voicemail.status === 'new' 
                      ? 'bg-red-500/20 text-red-400' 
                      : 'bg-slate-700/50 text-slate-400'
                  }`}>
                    <Phone className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="text-white font-semibold">
                        {voicemail.caller_name || formatPhoneNumber(voicemail.caller_phone_number)}
                      </h3>
                      {getStatusBadge(voicemail.status)}
                    </div>
                    <div className="flex items-center gap-4 text-sm text-slate-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(voicemail.created_at).toLocaleDateString()}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(voicemail.created_at).toLocaleTimeString()}
                      </span>
                      <span className="flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {formatDuration(voicemail.duration_seconds)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2">
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handlePlayPause(voicemail)}
                    disabled={!voicemail.recording_url}
                    className={`p-2 rounded-lg transition-all duration-200 ${
                      playingId === voicemail.id
                        ? 'bg-cyan-500/20 text-cyan-400'
                        : 'bg-slate-700/50 text-slate-400 hover:text-white hover:bg-slate-600/50'
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {playingId === voicemail.id ? (
                      <Pause className="w-5 h-5" />
                    ) : (
                      <Play className="w-5 h-5" />
                    )}
                  </motion.button>

                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => downloadRecording(voicemail)}
                    disabled={!voicemail.recording_url}
                    className="p-2 bg-slate-700/50 text-slate-400 hover:text-white hover:bg-slate-600/50 
                             rounded-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Download className="w-5 h-5" />
                  </motion.button>

                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => deleteVoicemail(voicemail.id)}
                    className="p-2 bg-red-500/20 text-red-400 hover:text-red-300 hover:bg-red-500/30 
                             rounded-lg transition-all duration-200"
                  >
                    <Trash2 className="w-5 h-5" />
                  </motion.button>
                </div>
              </div>

              {/* Transcription */}
              {voicemail.transcription && (
                <div className="mt-4 p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                  <h4 className="text-sm font-medium text-slate-400 mb-2">Transcription</h4>
                  <p className="text-white leading-relaxed">{voicemail.transcription}</p>
                </div>
              )}
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
};

export default VoicemailTab;