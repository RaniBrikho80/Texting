import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Phone,
  Clock,
  FileText,
  MessageSquare,
  User,
  CheckCircle2,
  XCircle,
  Play,
  Pause,
  Volume2,
  AlertCircle,
  Loader2,
  Download,
} from 'lucide-react';
import { callHistoryApi, CallDetails } from '../lib/callHistoryApi';
import { useOrganization } from '../lib/context';

interface CallDetailsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  callId: string;
  transcriptEnabled?: boolean;
}

type TabType = 'summary' | 'transcript';

export function CallDetailsDrawer({ isOpen, onClose, callId, transcriptEnabled = true }: CallDetailsDrawerProps) {
  const { organization } = useOrganization();
  const [activeTab, setActiveTab] = useState<TabType>('summary');
  const [callDetails, setCallDetails] = useState<CallDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Recording player state
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (isOpen && callId && organization?.id) {
      // Reset all state before fetching new call details
      setCallDetails(null);
      setRecordingUrl(null);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setActiveTab('summary');
      fetchCallDetails();
    }
  }, [isOpen, callId, organization?.id]);

  const fetchCallDetails = async () => {
    if (!organization?.id) return;

    try {
      setLoading(true);
      setError(null);

      const response = await callHistoryApi.getCallDetails(organization.id, callId);
      setCallDetails(response.data);

      // Fetch recording URL if available
      if (response.data.recording_url) {
        const recordingResponse = await callHistoryApi.getRecordingUrl(
          organization.id,
          callId
        );
        setRecordingUrl(recordingResponse.recording_url);
      } else {
        setRecordingUrl(null);
      }
    } catch (err: any) {
      console.error('Error fetching call details:', err);
      setError(err.response?.data?.error || 'Failed to load call details');
    } finally {
      setLoading(false);
    }
  };

  // Audio player controls
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const togglePlayPause = () => {
    if (!audioRef.current) return;

    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const [downloadLoading, setDownloadLoading] = useState(false);

  const handleDownloadRecording = async () => {
    if (!recordingUrl) return;
    
    setDownloadLoading(true);
    try {
      const response = await fetch(recordingUrl);
      if (!response.ok) {
        throw new Error(`Download failed: ${response.status}`);
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = callDetails?.created_at 
        ? new Date(callDetails.created_at).toISOString().split('T')[0] 
        : new Date().toISOString().split('T')[0];
      const phoneNum = callDetails?.to_number?.replace(/[^0-9]/g, '') || 'unknown';
      const fileName = `call-recording-${phoneNum}-${dateStr}.mp3`;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error('Error downloading recording:', err);
      setError('Failed to download recording. Please try again.');
    } finally {
      setDownloadLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'text-emerald-400';
      case 'failed':
      case 'busy':
        return 'text-red-400';
      case 'no-answer':
        return 'text-amber-400';
      default:
        return 'text-slate-400';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-5 h-5" />;
      case 'failed':
      case 'busy':
        return <XCircle className="w-5 h-5" />;
      default:
        return <Phone className="w-5 h-5" />;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[120]"
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-2xl bg-slate-900 border-l border-slate-700 z-[130] overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="bg-slate-800/50 border-b border-slate-700 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                  <Phone className="w-6 h-6 text-cyan-400" />
                  Call Details
                </h2>
                <button
                  onClick={onClose}
                  className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <X className="w-6 h-6 text-slate-400" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex gap-2">
                <button
                  onClick={() => setActiveTab('summary')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
                    activeTab === 'summary'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-700/50 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span className="font-medium">Summary</span>
                </button>
                <button
                  onClick={() => transcriptEnabled && setActiveTab('transcript')}
                  disabled={!transcriptEnabled}
                  title={!transcriptEnabled ? 'Please enable call transcripts in your Receptionist settings' : undefined}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
                    !transcriptEnabled
                      ? 'bg-slate-700/30 text-slate-500 cursor-not-allowed opacity-60'
                      : activeTab === 'transcript'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-700/50 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                  <span className="font-medium">Transcript</span>
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {loading ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <Loader2 className="w-12 h-12 text-indigo-400 animate-spin mx-auto mb-4" />
                    <p className="text-slate-400">Loading call details...</p>
                  </div>
                </div>
              ) : error ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
                    <p className="text-red-400 font-medium mb-2">Error Loading Call</p>
                    <p className="text-slate-400 text-sm">{error}</p>
                  </div>
                </div>
              ) : callDetails ? (
                <div className="space-y-6">
                  {activeTab === 'summary' && (
                    <>
                      {/* Recording Player */}
                      {recordingUrl && (
                        <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                          <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                            <Volume2 className="w-5 h-5 text-purple-400" />
                            Recording
                          </h3>
                          
                          <audio
                            ref={audioRef}
                            src={recordingUrl}
                            onTimeUpdate={handleTimeUpdate}
                            onLoadedMetadata={handleLoadedMetadata}
                            onEnded={() => setIsPlaying(false)}
                          />

                          <div className="space-y-4">
                            {/* Play/Pause Button */}
                            <div className="flex items-center gap-4">
                              <button
                                onClick={togglePlayPause}
                                className="w-12 h-12 bg-indigo-600 hover:bg-indigo-700 rounded-full flex items-center justify-center transition-colors"
                              >
                                {isPlaying ? (
                                  <Pause className="w-5 h-5 text-white" />
                                ) : (
                                  <Play className="w-5 h-5 text-white ml-0.5" />
                                )}
                              </button>
                              <div className="flex-1">
                                <div className="flex items-center justify-between text-sm text-slate-400 mb-2">
                                  <span>{formatTime(currentTime)}</span>
                                  <span>{formatTime(duration)}</span>
                                </div>
                                <input
                                  type="range"
                                  min="0"
                                  max={duration || 0}
                                  value={currentTime}
                                  onChange={handleSeek}
                                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer
                                           [&::-webkit-slider-thumb]:appearance-none
                                           [&::-webkit-slider-thumb]:w-4
                                           [&::-webkit-slider-thumb]:h-4
                                           [&::-webkit-slider-thumb]:bg-indigo-500
                                           [&::-webkit-slider-thumb]:rounded-full
                                           [&::-webkit-slider-thumb]:cursor-pointer"
                                />
                              </div>
                            </div>

                            {/* Volume Control and Download */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <Volume2 className="w-4 h-4 text-slate-400" />
                                <input
                                  type="range"
                                  min="0"
                                  max="1"
                                  step="0.1"
                                  value={volume}
                                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                                  className="w-24 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer
                                           [&::-webkit-slider-thumb]:appearance-none
                                           [&::-webkit-slider-thumb]:w-3
                                           [&::-webkit-slider-thumb]:h-3
                                           [&::-webkit-slider-thumb]:bg-indigo-500
                                           [&::-webkit-slider-thumb]:rounded-full
                                           [&::-webkit-slider-thumb]:cursor-pointer"
                                />
                              </div>
                              <button
                                onClick={handleDownloadRecording}
                                disabled={downloadLoading}
                                className="flex items-center gap-2 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-800 disabled:opacity-60 text-white rounded-lg transition-colors text-sm font-medium"
                                title="Download Recording"
                              >
                                {downloadLoading ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Download className="w-4 h-4" />
                                )}
                                {downloadLoading ? 'Downloading...' : 'Download'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Call Information */}
                      <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                        <h3 className="text-lg font-semibold text-white mb-4">Call Information</h3>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <div className="text-sm text-slate-400 mb-1">Status</div>
                            <div className={`flex items-center gap-2 font-medium ${getStatusColor(callDetails.status)}`}>
                              {getStatusIcon(callDetails.status)}
                              <span className="capitalize">{callDetails.status}</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-sm text-slate-400 mb-1">Duration</div>
                            <div className="text-white font-medium flex items-center gap-2">
                              <Clock className="w-4 h-4 text-purple-400" />
                              {callHistoryApi.formatDuration(callDetails.duration)}
                            </div>
                          </div>
                          <div>
                            <div className="text-sm text-slate-400 mb-1">Phone Number</div>
                            <div className="text-white font-mono">
                              {callHistoryApi.formatPhoneNumber(callDetails.to_number)}
                            </div>
                          </div>
                          <div>
                            <div className="text-sm text-slate-400 mb-1">Date & Time</div>
                            <div className="text-white">
                              {callHistoryApi.formatDateTime(callDetails.created_at)}
                            </div>
                          </div>
                          {callDetails.answered_by && (
                            <div>
                              <div className="text-sm text-slate-400 mb-1">Answered By</div>
                              <div className="text-white flex items-center gap-2">
                                <User className="w-4 h-4 text-cyan-400" />
                                {callDetails.answered_by}
                              </div>
                            </div>
                          )}
                          {callDetails.disposition && (
                            <div>
                              <div className="text-sm text-slate-400 mb-1">Disposition</div>
                              <div className="text-white capitalize">{callDetails.disposition}</div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* AI Summary */}
                      {callDetails.summary && (
                        <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                          <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                            <FileText className="w-5 h-5 text-indigo-400" />
                            AI Summary
                          </h3>
                          <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {callDetails.summary}
                          </p>
                        </div>
                      )}

                      {/* Additional Metadata */}
                      {callDetails.agent_name && (
                        <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                          <h3 className="text-lg font-semibold text-white mb-4">Agent Details</h3>
                          <div className="text-slate-300">
                            <span className="text-slate-400">Agent:</span> {callDetails.agent_name}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {activeTab === 'transcript' && (
                    <div className="space-y-3">
                      {(() => {
                        // Parse and validate transcript
                        const transcriptText = callDetails.transcript?.trim();
                        if (!transcriptText) {
                          return (
                            <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                              <div className="text-center py-12">
                                <MessageSquare className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                                <h3 className="text-xl font-semibold text-white mb-2">
                                  No Transcript Available
                                </h3>
                                <p className="text-slate-400 max-w-md mx-auto">
                                  The conversation transcript for this call is not available.
                                  You can view the AI-generated summary in the Summary tab.
                                </p>
                              </div>
                            </div>
                          );
                        }

                        // Split transcript into messages, handling various line break formats
                        const messages = transcriptText
                          .split(/\r?\n\s*\n/)
                          .map(msg => msg.trim())
                          .filter(Boolean);

                        if (messages.length === 0) {
                          return (
                            <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                              <div className="text-center py-12">
                                <MessageSquare className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                                <h3 className="text-xl font-semibold text-white mb-2">
                                  No Transcript Available
                                </h3>
                                <p className="text-slate-400 max-w-md mx-auto">
                                  The conversation transcript for this call is not available.
                                  You can view the AI-generated summary in the Summary tab.
                                </p>
                              </div>
                            </div>
                          );
                        }

                        return messages.map((message, index) => {
                          const isUser = /^User:/i.test(message);
                          const isAgent = /^Agent:/i.test(message);
                          
                          // Skip messages without proper prefix
                          if (!isUser && !isAgent) return null;
                          
                          const text = message.replace(/^(User|Agent):\s*/i, '');
                          
                          return (
                            <div key={index} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                              <div className={`max-w-[70%] rounded-2xl px-4 py-2.5 shadow-sm ${
                                isUser 
                                  ? 'bg-blue-600 text-white rounded-br-sm' 
                                  : 'bg-slate-700 text-slate-100 rounded-bl-sm'
                              }`}>
                                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                  {text}
                                </p>
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
