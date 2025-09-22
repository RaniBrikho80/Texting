import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Play, 
  Pause, 
  SkipForward, 
  SkipBack, 
  Volume2, 
  VolumeX, 
  Download, 
  RefreshCw,
  Loader,
  Headphones,
  Activity
} from 'lucide-react';

interface AudioPlayerProps {
  callId: number;
  ultravoxCallId?: string;
  organizationId: string;
  onError?: (error: string) => void;
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({ 
  callId, 
  ultravoxCallId,
  organizationId,
  onError 
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string>('');
  
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const volumeBarRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<number>();

  // Fetch recording function (extracted for reuse)
  const fetchRecording = async () => {
    try {
      setIsLoading(true);
      setHasError(false);
      setErrorMessage('');
      
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('Authentication required');
      }

      // Get organization ID from localStorage if not provided or empty
      const orgId = organizationId || localStorage.getItem('current_organization_id') || '';
      if (!orgId) {
        throw new Error('Organization ID not found');
      }

      // Use the database call ID (backend will lookup ultravox_call_id internally)
      console.log(`Fetching recording for call ID: ${callId}, Org ID: ${orgId}`);
      
      const response = await fetch(`/api/v1/telephony/recordings/${callId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': orgId,
          'Accept': 'application/json'
        }
      });

      console.log('Recording API Response:', response.status, response.ok);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch recording (${response.status})`);
      }

      const result = await response.json();
      const url = result.data?.recordingUrl || result.data?.recording_url || result.data?.url;
      
      if (!url) {
        throw new Error('No recording URL found');
      }

      setRecordingUrl(url);
      
      // Create or update audio element
      if (!audioRef.current) {
        audioRef.current = new Audio(url);
      } else {
        audioRef.current.src = url;
      }
      
      // Set up audio event listeners
      const audio = audioRef.current;
      
      audio.addEventListener('loadedmetadata', () => {
        setDuration(audio.duration);
        setIsLoading(false);
      });
      
      audio.addEventListener('timeupdate', () => {
        setCurrentTime(audio.currentTime);
      });
      
      audio.addEventListener('progress', () => {
        if (audio.buffered.length > 0) {
          const bufferedEnd = audio.buffered.end(audio.buffered.length - 1);
          setBuffered((bufferedEnd / audio.duration) * 100);
        }
      });
      
      audio.addEventListener('waiting', () => setIsBuffering(true));
      audio.addEventListener('playing', () => setIsBuffering(false));
      audio.addEventListener('canplay', () => setIsBuffering(false));
      
      audio.addEventListener('ended', () => {
        setIsPlaying(false);
        setCurrentTime(0);
      });
      
      audio.addEventListener('error', (e) => {
        console.error('Audio loading error:', e);
        setHasError(true);
        setErrorMessage('Failed to load audio');
        setIsLoading(false);
      });
      
    } catch (error) {
      console.error('Audio error:', error);
      setHasError(true);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to load recording');
      setIsLoading(false);
      if (onError) {
        onError(error instanceof Error ? error.message : 'Failed to load recording');
      }
    }
  };

  // Fetch the recording URL when component mounts
  useEffect(() => {
    fetchRecording();
    
    // Cleanup
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [callId, organizationId, onError]);

  // Format time display
  const formatTime = (time: number): string => {
    if (isNaN(time)) return '0:00';
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  // Play/Pause toggle
  const togglePlayPause = async () => {
    if (!audioRef.current) return;
    
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch (error) {
        console.error('Playback error:', error);
        setHasError(true);
        setErrorMessage('Failed to play audio');
      }
    }
  };

  // Skip forward/backward
  const skip = (seconds: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, Math.min(duration, audioRef.current.currentTime + seconds));
  };

  // Handle progress bar click
  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current || !progressBarRef.current) return;
    
    const rect = progressBarRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;
    const percentage = clickX / width;
    const newTime = percentage * duration;
    
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  // Handle volume change
  const handleVolumeChange = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current || !volumeBarRef.current) return;
    
    const rect = volumeBarRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;
    const newVolume = Math.max(0, Math.min(1, clickX / width));
    
    setVolume(newVolume);
    audioRef.current.volume = newVolume;
    setIsMuted(newVolume === 0);
  };

  // Toggle mute
  const toggleMute = () => {
    if (!audioRef.current) return;
    
    if (isMuted) {
      audioRef.current.volume = volume || 0.5;
      setIsMuted(false);
      if (volume === 0) setVolume(0.5);
    } else {
      audioRef.current.volume = 0;
      setIsMuted(true);
    }
  };

  // Download recording
  const handleDownload = () => {
    if (recordingUrl) {
      const a = document.createElement('a');
      a.href = recordingUrl;
      a.download = `call-recording-${callId}.mp3`;
      a.click();
    }
  };

  // Retry loading
  const retry = () => {
    // Reset states and refetch the recording
    setHasError(false);
    setErrorMessage('');
    setIsLoading(true);
    fetchRecording();
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="bg-gradient-to-br from-slate-900/95 via-slate-800/95 to-slate-900/95 backdrop-blur-xl rounded-2xl p-6 shadow-2xl border border-slate-700/50 w-full" style={{ minHeight: '200px' }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-500/10 rounded-lg">
            <Headphones className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <h4 className="text-white font-medium">Call Recording</h4>
            <p className="text-slate-400 text-sm">ID: #{callId}</p>
          </div>
        </div>
        {!isLoading && !hasError && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleDownload}
            className="p-2 bg-slate-800/50 hover:bg-slate-700/50 rounded-lg transition-colors duration-200 group"
            title="Download recording"
          >
            <Download className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
          </motion.button>
        )}
      </div>

      {/* Error State */}
      {hasError && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-500/20 rounded-lg">
                <VolumeX className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <p className="text-red-400 font-medium">Unable to load recording</p>
                <p className="text-red-300/70 text-sm mt-1">{errorMessage}</p>
              </div>
            </div>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={retry}
              className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg font-medium transition-colors duration-200 flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Retry
            </motion.button>
          </div>
        </motion.div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center" style={{ minHeight: '120px' }}>
          <div className="flex flex-col items-center gap-4">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              className="p-4 bg-blue-500/10 rounded-full"
            >
              <Loader className="w-8 h-8 text-blue-400" />
            </motion.div>
            <p className="text-slate-400 font-medium">Loading recording...</p>
          </div>
        </div>
      )}

      {/* Player Controls */}
      {!isLoading && !hasError && (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            {/* Main Controls */}
            <div className="flex items-center gap-4 mb-6">
              {/* Play/Pause Button */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={togglePlayPause}
                className="relative p-4 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 rounded-full shadow-lg transition-all duration-200 group"
                disabled={isBuffering}
              >
                {isBuffering ? (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  >
                    <Activity className="w-6 h-6 text-white" />
                  </motion.div>
                ) : isPlaying ? (
                  <Pause className="w-6 h-6 text-white" />
                ) : (
                  <Play className="w-6 h-6 text-white ml-0.5" />
                )}
              </motion.button>

              {/* Skip Controls */}
              <div className="flex items-center gap-2">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => skip(-10)}
                  className="p-2.5 bg-slate-800/50 hover:bg-slate-700/50 rounded-lg transition-colors duration-200 group"
                  title="Skip back 10 seconds"
                >
                  <SkipBack className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => skip(10)}
                  className="p-2.5 bg-slate-800/50 hover:bg-slate-700/50 rounded-lg transition-colors duration-200 group"
                  title="Skip forward 10 seconds"
                >
                  <SkipForward className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
                </motion.button>
              </div>

              {/* Time Display */}
              <div className="flex items-center gap-2 text-sm font-mono ml-auto">
                <span className="text-white">{formatTime(currentTime)}</span>
                <span className="text-slate-500">/</span>
                <span className="text-slate-400">{formatTime(duration)}</span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mb-6">
              <div 
                ref={progressBarRef}
                onClick={handleProgressClick}
                className="relative h-2 bg-slate-800/50 rounded-full cursor-pointer group"
              >
                {/* Buffered Progress */}
                <div 
                  className="absolute top-0 left-0 h-full bg-slate-700/30 rounded-full"
                  style={{ width: `${buffered}%` }}
                />
                
                {/* Play Progress */}
                <motion.div 
                  className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full"
                  style={{ width: `${progress}%` }}
                  layoutId="progress"
                />
                
                {/* Progress Handle */}
                <motion.div
                  className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                  style={{ left: `${progress}%`, marginLeft: '-8px' }}
                  whileHover={{ scale: 1.2 }}
                />
              </div>
            </div>

            {/* Volume Control */}
            <div className="flex items-center gap-3">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={toggleMute}
                className="p-2 bg-slate-800/50 hover:bg-slate-700/50 rounded-lg transition-colors duration-200 group"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
                ) : (
                  <Volume2 className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
                )}
              </motion.button>
              
              <div 
                ref={volumeBarRef}
                onClick={handleVolumeChange}
                className="relative w-24 h-1.5 bg-slate-800/50 rounded-full cursor-pointer group"
              >
                <motion.div 
                  className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full"
                  style={{ width: `${isMuted ? 0 : volume * 100}%` }}
                  layoutId="volume"
                />
                <motion.div
                  className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                  style={{ left: `${isMuted ? 0 : volume * 100}%`, marginLeft: '-6px' }}
                  whileHover={{ scale: 1.2 }}
                />
              </div>
              
              <span className="text-slate-500 text-xs ml-1">{Math.round((isMuted ? 0 : volume) * 100)}%</span>
            </div>
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
};