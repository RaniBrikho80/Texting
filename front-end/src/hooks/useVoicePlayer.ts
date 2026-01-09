import { useState, useRef, useCallback, useEffect } from 'react';

interface UseVoicePlayerOptions {
  onEnded?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onError?: (error: Error) => void;
}

// Cache for voice preview audio blobs
const voicePreviewCache = new Map<string, string>();

export const useVoicePlayer = (options: UseVoicePlayerOptions = {}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const animationFrameRef = useRef<number>();
  const abortControllerRef = useRef<AbortController | null>(null);

  const updateTime = useCallback(() => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      animationFrameRef.current = requestAnimationFrame(updateTime);
    }
  }, []);

  const setupAudioElement = useCallback((audioUrl: string) => {
    if (!audioRef.current) {
      audioRef.current = new Audio(audioUrl);
      
      audioRef.current.addEventListener('loadedmetadata', () => {
        setDuration(audioRef.current?.duration || 0);
        setIsLoading(false);
      });

      audioRef.current.addEventListener('ended', () => {
        setIsPlaying(false);
        setCurrentTime(0);
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
        options.onEnded?.();
      });

      audioRef.current.addEventListener('play', () => {
        setIsPlaying(true);
        options.onPlay?.();
      });

      audioRef.current.addEventListener('pause', () => {
        setIsPlaying(false);
        options.onPause?.();
      });

      audioRef.current.addEventListener('error', () => {
        setIsLoading(false);
        setIsPlaying(false);
        setError('Failed to load audio');
        options.onError?.(new Error('Failed to load audio'));
      });
    } else {
      audioRef.current.src = audioUrl;
    }
    return audioRef.current;
  }, [options]);

  const play = useCallback(async (audioUrl: string) => {
    try {
      setError(null);
      if (audioRef.current && audioRef.current.src === audioUrl && !audioRef.current.paused) {
        return;
      }

      if (audioRef.current && audioRef.current.src !== audioUrl) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }

      setupAudioElement(audioUrl);

      setIsLoading(true);
      await audioRef.current!.play();
      updateTime();
    } catch (err) {
      console.error('Error playing audio:', err);
      setIsLoading(false);
      setIsPlaying(false);
      setError('Failed to play audio');
    }
  }, [setupAudioElement, updateTime]);

  /**
   * Play voice preview from the Ultravox API
   * @param voiceId - The voice ID to preview
   * @param text - Optional custom text for the preview
   */
  const playVoicePreview = useCallback(async (voiceId: string, text?: string) => {
    try {
      setError(null);
      setIsLoading(true);

      // Check cache first
      const cacheKey = `${voiceId}-${text || 'default'}`;
      if (voicePreviewCache.has(cacheKey)) {
        const cachedUrl = voicePreviewCache.get(cacheKey)!;
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        }
        setupAudioElement(cachedUrl);
        await audioRef.current!.play();
        updateTime();
        return;
      }

      // Cancel any pending request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/voices/${voiceId}/preview`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ text }),
          signal: abortControllerRef.current.signal,
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to fetch voice preview: ${response.status}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      
      // Cache the blob URL
      voicePreviewCache.set(cacheKey, audioUrl);

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }

      setupAudioElement(audioUrl);
      await audioRef.current!.play();
      updateTime();
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('[VoicePlayer] Request cancelled');
        return;
      }
      console.error('[VoicePlayer] Error playing voice preview:', err);
      setIsLoading(false);
      setIsPlaying(false);
      setError(err.message || 'Failed to play voice preview');
      options.onError?.(err);
    }
  }, [options, setupAudioElement, updateTime]);

  const pause = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    }
  }, []);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  return {
    play,
    playVoicePreview,
    pause,
    stop,
    isPlaying,
    isLoading,
    duration,
    currentTime,
    error,
    progress: duration > 0 ? (currentTime / duration) * 100 : 0,
  };
};
