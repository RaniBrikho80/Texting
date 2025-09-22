import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, SkipForward, SkipBack, Volume2, VolumeX, Download, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';

interface AudioPlayerProps {
  callId: number;
  ultravoxCallId?: string;
  organizationId: string;
  onError?: (error: string) => void;
  className?: string;
}

interface AudioState {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  loading: boolean;
  error: string | null;
  volume: number;
  isMuted: boolean;
  buffered: number;
}

export function AudioPlayer({ callId, ultravoxCallId, organizationId, onError, className = '' }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const [audioState, setAudioState] = useState<AudioState>({
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    loading: false,
    error: null,
    volume: 1,
    isMuted: false,
    buffered: 0
  });

  // Format time display
  const formatTime = (seconds: number): string => {
    if (isNaN(seconds) || seconds === 0) return '0:00';
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  // Load audio source
  const loadAudio = async () => {
    if (!audioRef.current || audioState.loading) return;

    setAudioState(prev => ({ ...prev, loading: true, error: null }));

    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('Authentication required');
      }

      // Use the numeric call ID (backend expects the database call ID, not ultravox ID)
      console.log(`Fetching recording for call ID: ${callId}`);
      
      const response = await fetch(`/api/telephony/recordings/${callId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId,
          'Accept': 'application/json'
        }
      });

      console.log('Recording API Response:', response.status, response.ok);

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Recording not found for this call');
        } else if (response.status === 403) {
          throw new Error('You do not have permission to access this recording');
        } else {
          throw new Error(`Failed to fetch recording (${response.status})`);
        }
      }
      
      const result = await response.json();
      console.log('Recording API Result:', result);
      
      const recordingUrl = result.data?.recording_url || result.data?.url || result.recordingUrl;
      
      if (!recordingUrl) {
        throw new Error('No recording URL found in response');
      }

      // Load the audio
      audioRef.current.src = recordingUrl;
      audioRef.current.load();

    } catch (error) {
      console.error('Audio loading error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to load recording';
      setAudioState(prev => ({ ...prev, error: errorMessage, loading: false }));
      onError?.(errorMessage);
    }
  };

  // Play/pause control
  const togglePlayback = async () => {
    if (!audioRef.current) return;

    if (audioState.error) {
      await loadAudio();
      return;
    }

    if (!audioRef.current.src) {
      await loadAudio();
      return;
    }

    try {
      if (audioState.isPlaying) {
        audioRef.current.pause();
      } else {
        await audioRef.current.play();
      }
    } catch (error) {
      console.error('Playback error:', error);
      setAudioState(prev => ({ ...prev, error: 'Failed to play audio' }));
    }
  };

  // Seek to position
  const seekTo = (percentage: number) => {
    if (!audioRef.current || !audioState.duration) return;
    const newTime = (percentage / 100) * audioState.duration;
    audioRef.current.currentTime = newTime;
  };

  // Skip forward/backward
  const skip = (seconds: number) => {
    if (!audioRef.current) return;
    const newTime = Math.max(0, Math.min(audioState.currentTime + seconds, audioState.duration));
    audioRef.current.currentTime = newTime;
  };

  // Volume control
  const setVolume = (volume: number) => {
    if (!audioRef.current) return;
    audioRef.current.volume = volume;
    setAudioState(prev => ({ ...prev, volume, isMuted: volume === 0 }));
  };

  // Mute toggle
  const toggleMute = () => {
    if (!audioRef.current) return;
    if (audioState.isMuted) {
      audioRef.current.volume = audioState.volume;
      setAudioState(prev => ({ ...prev, isMuted: false }));
    } else {
      audioRef.current.volume = 0;
      setAudioState(prev => ({ ...prev, isMuted: true }));
    }
  };

  // Handle progress bar click
  const handleProgressClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!progressRef.current || !audioState.duration) return;
    
    const rect = progressRef.current.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const percentage = (clickX / rect.width) * 100;
    seekTo(Math.max(0, Math.min(100, percentage)));
  };

  // Set up audio event listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleLoadedMetadata = () => {
      setAudioState(prev => ({ ...prev, duration: audio.duration, loading: false }));
    };

    const handleTimeUpdate = () => {
      setAudioState(prev => ({ ...prev, currentTime: audio.currentTime }));
    };

    const handleProgress = () => {
      if (audio.buffered.length > 0) {
        const buffered = (audio.buffered.end(audio.buffered.length - 1) / audio.duration) * 100;
        setAudioState(prev => ({ ...prev, buffered }));
      }
    };

    const handlePlay = () => {
      setAudioState(prev => ({ ...prev, isPlaying: true }));
    };

    const handlePause = () => {
      setAudioState(prev => ({ ...prev, isPlaying: false }));
    };

    const handleEnded = () => {
      setAudioState(prev => ({ ...prev, isPlaying: false, currentTime: 0 }));
    };

    const handleError = () => {
      setAudioState(prev => ({ 
        ...prev, 
        error: 'Failed to load or play audio', 
        loading: false, 
        isPlaying: false 
      }));
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('progress', handleProgress);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('progress', handleProgress);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
    };
  }, []);

  const progressPercentage = audioState.duration ? (audioState.currentTime / audioState.duration) * 100 : 0;

  return (
    <div className={`bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-4 ${className}`}>
      <audio ref={audioRef} preload="metadata" />
      
      {/* Error Display */}
      {audioState.error && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 p-3 bg-red-500/20 border border-red-400/50 rounded-xl text-red-300 text-sm"
        >
          <div className="flex items-center justify-between">
            <span>⚠️ {audioState.error}</span>
            <button 
              onClick={loadAudio}
              className="text-red-200 hover:text-white underline text-xs ml-2"
            >
              Retry
            </button>
          </div>
        </motion.div>
      )}

      {/* Main Player Controls */}
      <div className="flex items-center gap-4 mb-4">
        {/* Play/Pause Button */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={togglePlayback}
          disabled={audioState.loading}
          className="w-12 h-12 bg-blue-600 hover:bg-blue-700 rounded-full flex items-center justify-center 
                   text-white shadow-lg transition-all duration-200 disabled:opacity-50"
        >
          {audioState.loading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : audioState.isPlaying ? (
            <Pause className="w-5 h-5" />
          ) : (
            <Play className="w-5 h-5 ml-0.5" />
          )}
        </motion.button>

        {/* Skip Backward */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => skip(-10)}
          disabled={!audioState.duration}
          className="w-8 h-8 text-slate-400 hover:text-white disabled:opacity-50 transition-colors"
        >
          <SkipBack className="w-4 h-4" />
        </motion.button>

        {/* Time Display */}
        <div className="text-sm text-slate-400 font-mono">
          {formatTime(audioState.currentTime)} / {formatTime(audioState.duration)}
        </div>

        {/* Skip Forward */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => skip(10)}
          disabled={!audioState.duration}
          className="w-8 h-8 text-slate-400 hover:text-white disabled:opacity-50 transition-colors"
        >
          <SkipForward className="w-4 h-4" />
        </motion.button>

        {/* Volume Controls */}
        <div className="flex items-center gap-2 ml-auto">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={toggleMute}
            className="w-8 h-8 text-slate-400 hover:text-white transition-colors"
          >
            {audioState.isMuted || audioState.volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </motion.button>

          {/* Volume Slider */}
          <div className="w-20 h-1 bg-slate-600 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-blue-500 rounded-full cursor-pointer"
              style={{ width: `${audioState.isMuted ? 0 : audioState.volume * 100}%` }}
              onClick={(e) => {
                const rect = e.currentTarget.parentElement!.getBoundingClientRect();
                const clickX = e.clientX - rect.left;
                const newVolume = clickX / rect.width;
                setVolume(Math.max(0, Math.min(1, newVolume)));
              }}
            />
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-2">
        <div 
          ref={progressRef}
          className="h-2 bg-slate-600 rounded-full cursor-pointer overflow-hidden relative"
          onClick={handleProgressClick}
        >
          {/* Buffered Progress */}
          <div 
            className="absolute inset-y-0 left-0 bg-slate-500 rounded-full"
            style={{ width: `${audioState.buffered}%` }}
          />
          
          {/* Playback Progress */}
          <motion.div 
            className="absolute inset-y-0 left-0 bg-blue-500 rounded-full"
            style={{ width: `${progressPercentage}%` }}
            animate={{ width: `${progressPercentage}%` }}
            transition={{ duration: 0.1 }}
          />
          
          {/* Progress Handle */}
          {audioState.duration > 0 && (
            <motion.div 
              className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow-lg border border-slate-300"
              style={{ left: `${progressPercentage}%`, marginLeft: '-6px' }}
              whileHover={{ scale: 1.2 }}
            />
          )}
        </div>
      </div>

      {/* Additional Controls */}
      <div className="flex justify-between items-center text-xs text-slate-400 mt-2">
        <span>Call Recording #{callId}</span>
        {audioRef.current?.src && (
          <motion.a 
            href={audioRef.current.src} 
            download={`call-recording-${callId}.wav`}
            className="flex items-center gap-1 hover:text-white transition-colors"
            whileHover={{ scale: 1.05 }}
          >
            <Download className="w-3 h-3" />
            Download
          </motion.a>
        )}
      </div>
    </div>
  );
}