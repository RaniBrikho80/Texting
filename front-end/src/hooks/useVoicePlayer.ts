import { useState, useRef, useCallback, useEffect } from 'react';

interface UseVoicePlayerOptions {
  onEnded?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
}

export const useVoicePlayer = (options: UseVoicePlayerOptions = {}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const animationFrameRef = useRef<number>();

  const updateTime = useCallback(() => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      animationFrameRef.current = requestAnimationFrame(updateTime);
    }
  }, []);

  const play = useCallback(async (audioUrl: string) => {
    try {
      if (audioRef.current && audioRef.current.src === audioUrl && !audioRef.current.paused) {
        return;
      }

      if (audioRef.current && audioRef.current.src !== audioUrl) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }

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
      } else {
        audioRef.current.src = audioUrl;
      }

      setIsLoading(true);
      await audioRef.current.play();
      updateTime();
    } catch (error) {
      console.error('Error playing audio:', error);
      setIsLoading(false);
      setIsPlaying(false);
    }
  }, [options, updateTime]);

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
    pause,
    stop,
    isPlaying,
    isLoading,
    duration,
    currentTime,
    progress: duration > 0 ? (currentTime / duration) * 100 : 0,
  };
};
