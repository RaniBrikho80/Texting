import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, Download, Phone, Calendar, Clock, MessageSquare, Trash2, CheckCircle, PhoneCall, Archive, CheckSquare, Square, FileDown, FolderArchive, ChevronDown } from 'lucide-react';
import axios from '../lib/axiosConfig';
import { motion, AnimatePresence } from 'framer-motion';
import JSZip from 'jszip';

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
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [zipExportLoading, setZipExportLoading] = useState(false);
  const exportDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchVoicemails();
  }, [organizationId, receptionistConfigId, filter]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(event.target as Node)) {
        setExportDropdownOpen(false);
      }
    };
    if (exportDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [exportDropdownOpen]);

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

  const initiateCallback = async (phoneNumber: string) => {
    try {
      await axios.post('/api/v1/calls/click-to-call', {
        to_number: phoneNumber,
        organization_id: organizationId
      });
      alert('Call initiated! You will receive a call shortly.');
    } catch (error) {
      console.error('Failed to initiate callback:', error);
      alert('Failed to initiate call. Please try again.');
    }
  };

  const toggleSelectVoicemail = (id: string) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === voicemails.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(voicemails.map(vm => vm.id)));
    }
  };

  const bulkMarkAsRead = async () => {
    if (selectedIds.size === 0) return;
    setBulkActionLoading(true);
    try {
      await Promise.all(
        Array.from(selectedIds).map(id =>
          axios.patch(`/api/v1/voicemails/${id}`, { status: 'listened' })
        )
      );
      setVoicemails(prev =>
        prev.map(vm => selectedIds.has(vm.id) ? { ...vm, status: 'listened' } : vm)
      );
      setSelectedIds(new Set());
    } catch (error) {
      console.error('Failed to mark voicemails as read:', error);
    } finally {
      setBulkActionLoading(false);
    }
  };

  const bulkArchive = async () => {
    if (selectedIds.size === 0) return;
    setBulkActionLoading(true);
    try {
      await Promise.all(
        Array.from(selectedIds).map(id =>
          axios.patch(`/api/v1/voicemails/${id}`, { status: 'archived' })
        )
      );
      setVoicemails(prev =>
        prev.map(vm => selectedIds.has(vm.id) ? { ...vm, status: 'archived' } : vm)
      );
      setSelectedIds(new Set());
    } catch (error) {
      console.error('Failed to archive voicemails:', error);
    } finally {
      setBulkActionLoading(false);
    }
  };

  const bulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Are you sure you want to delete ${selectedIds.size} voicemail(s)?`)) return;
    setBulkActionLoading(true);
    try {
      await Promise.all(
        Array.from(selectedIds).map(id => axios.delete(`/api/v1/voicemails/${id}`))
      );
      setVoicemails(prev => prev.filter(vm => !selectedIds.has(vm.id)));
      setSelectedIds(new Set());
    } catch (error) {
      console.error('Failed to delete voicemails:', error);
    } finally {
      setBulkActionLoading(false);
    }
  };

  const exportVoicemailsCSV = () => {
    const selectedVoicemails = selectedIds.size > 0 
      ? voicemails.filter(vm => selectedIds.has(vm.id))
      : voicemails;

    const csvContent = [
      ['Date', 'Time', 'Caller', 'Phone Number', 'Duration', 'Status', 'Transcription'].join(','),
      ...selectedVoicemails.map(vm => [
        new Date(vm.created_at).toLocaleDateString(),
        new Date(vm.created_at).toLocaleTimeString(),
        vm.caller_name || 'Unknown',
        vm.caller_phone_number,
        formatDuration(vm.duration_seconds),
        vm.status,
        `"${(vm.transcription || '').replace(/"/g, '""')}"`
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `voicemails_export_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    setExportDropdownOpen(false);
  };

  const exportVoicemailsZIP = async () => {
    const selectedVoicemails = selectedIds.size > 0 
      ? voicemails.filter(vm => selectedIds.has(vm.id))
      : voicemails;

    if (selectedVoicemails.length === 0) {
      alert('No voicemails to export');
      return;
    }

    setZipExportLoading(true);
    setExportDropdownOpen(false);

    try {
      const zip = new JSZip();
      const audioFolder = zip.folder('audio');
      
      const csvContent = [
        ['Date', 'Time', 'Caller', 'Phone Number', 'Duration', 'Status', 'Transcription', 'Audio Filename'].join(','),
        ...selectedVoicemails.map(vm => {
          const audioFilename = vm.recording_url 
            ? `${vm.caller_phone_number.replace(/\D/g, '')}_${new Date(vm.created_at).toISOString().replace(/[:.]/g, '-')}.mp3`
            : '';
          return [
            new Date(vm.created_at).toLocaleDateString(),
            new Date(vm.created_at).toLocaleTimeString(),
            vm.caller_name || 'Unknown',
            vm.caller_phone_number,
            formatDuration(vm.duration_seconds),
            vm.status,
            `"${(vm.transcription || '').replace(/"/g, '""')}"`,
            audioFilename
          ].join(',');
        })
      ].join('\n');

      zip.file('voicemails_metadata.csv', csvContent);

      const audioPromises = selectedVoicemails
        .filter(vm => vm.recording_url)
        .map(async (vm) => {
          try {
            const response = await fetch(vm.recording_url!);
            if (response.ok) {
              const blob = await response.blob();
              const filename = `${vm.caller_phone_number.replace(/\D/g, '')}_${new Date(vm.created_at).toISOString().replace(/[:.]/g, '-')}.mp3`;
              audioFolder?.file(filename, blob);
            }
          } catch (err) {
            console.warn(`Failed to fetch audio for voicemail ${vm.id}:`, err);
          }
        });

      await Promise.all(audioPromises);

      const content = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = `voicemails_export_${new Date().toISOString().split('T')[0]}.zip`;
      link.click();
    } catch (error) {
      console.error('Failed to export voicemails as ZIP:', error);
      alert('Failed to export voicemails. Please try again.');
    } finally {
      setZipExportLoading(false);
    }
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
      {/* Filter Tabs and Actions */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="flex gap-2 p-1 bg-slate-800/50 rounded-xl">
          {(['all', 'new', 'listened', 'archived'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-4 py-2 rounded-lg font-medium transition-all duration-200 ${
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

        <div ref={exportDropdownRef} className="relative">
          <button
            onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
            disabled={zipExportLoading}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700/50 text-slate-300 hover:text-white hover:bg-slate-600/50 rounded-lg transition-all duration-200 disabled:opacity-50"
          >
            {zipExportLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
                Exporting...
              </>
            ) : (
              <>
                <FileDown className="w-4 h-4" />
                Export {selectedIds.size > 0 ? `(${selectedIds.size})` : 'All'}
                <ChevronDown className="w-4 h-4" />
              </>
            )}
          </button>

          <AnimatePresence>
            {exportDropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="absolute right-0 mt-2 w-56 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-50"
              >
                <button
                  onClick={exportVoicemailsCSV}
                  className="flex items-center gap-3 w-full px-4 py-3 text-left text-slate-300 hover:bg-slate-700/50 hover:text-white transition-colors rounded-t-lg"
                >
                  <FileDown className="w-4 h-4 text-cyan-400" />
                  <div>
                    <div className="font-medium">Export as CSV</div>
                    <div className="text-xs text-slate-500">Metadata only</div>
                  </div>
                </button>
                <button
                  onClick={exportVoicemailsZIP}
                  className="flex items-center gap-3 w-full px-4 py-3 text-left text-slate-300 hover:bg-slate-700/50 hover:text-white transition-colors rounded-b-lg border-t border-slate-700"
                >
                  <FolderArchive className="w-4 h-4 text-emerald-400" />
                  <div>
                    <div className="font-medium">Export as ZIP</div>
                    <div className="text-xs text-slate-500">CSV + Audio files</div>
                  </div>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Bulk Actions Bar */}
      <AnimatePresence>
        {selectedIds.size > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-4 p-4 bg-blue-500/10 border border-blue-400/30 rounded-xl"
          >
            <div className="flex items-center gap-2">
              <button
                onClick={toggleSelectAll}
                className="p-1 hover:bg-blue-500/20 rounded transition-colors"
              >
                {selectedIds.size === voicemails.length ? (
                  <CheckSquare className="w-5 h-5 text-blue-400" />
                ) : (
                  <Square className="w-5 h-5 text-slate-400" />
                )}
              </button>
              <span className="text-blue-300 font-medium">{selectedIds.size} selected</span>
            </div>

            <div className="flex-1" />

            <div className="flex items-center gap-2">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={bulkMarkAsRead}
                disabled={bulkActionLoading}
                className="flex items-center gap-2 px-3 py-2 bg-blue-500/20 text-blue-300 hover:bg-blue-500/30 rounded-lg transition-colors disabled:opacity-50"
              >
                <CheckCircle className="w-4 h-4" />
                Mark Read
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={bulkArchive}
                disabled={bulkActionLoading}
                className="flex items-center gap-2 px-3 py-2 bg-slate-700/50 text-slate-300 hover:bg-slate-600/50 rounded-lg transition-colors disabled:opacity-50"
              >
                <Archive className="w-4 h-4" />
                Archive
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={bulkDelete}
                disabled={bulkActionLoading}
                className="flex items-center gap-2 px-3 py-2 bg-red-500/20 text-red-300 hover:bg-red-500/30 rounded-lg transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
                  {/* Selection Checkbox */}
                  <button
                    onClick={() => toggleSelectVoicemail(voicemail.id)}
                    className="p-1 hover:bg-slate-700/50 rounded transition-colors"
                  >
                    {selectedIds.has(voicemail.id) ? (
                      <CheckSquare className="w-5 h-5 text-blue-400" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-500" />
                    )}
                  </button>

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
                  {/* Call Back Button */}
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => initiateCallback(voicemail.caller_phone_number)}
                    className="p-2 bg-emerald-500/20 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/30 
                             rounded-lg transition-all duration-200"
                    title="Call back this number"
                  >
                    <PhoneCall className="w-5 h-5" />
                  </motion.button>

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