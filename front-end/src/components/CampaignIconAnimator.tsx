import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

type AnimationState = 'idle' | 'powering-up' | 'active' | 'powering-down';

interface CampaignIconAnimatorProps {
  campaignStatus: 'active' | 'paused' | 'completed' | 'draft';
  onPowerUpComplete?: () => void;
  onPowerDownComplete?: () => void;
}

export const CampaignIconAnimator: React.FC<CampaignIconAnimatorProps> = ({
  campaignStatus,
  onPowerUpComplete,
  onPowerDownComplete,
}) => {
  const [animationState, setAnimationState] = useState<AnimationState>('idle');
  const [showPowerDownText, setShowPowerDownText] = useState(false);
  
  const video1Ref = useRef<HTMLVideoElement>(null);
  const video2Ref = useRef<HTMLVideoElement>(null);

  const STILL_IMAGE = 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/images/StillFrameCampaigns.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZXMvU3RpbGxGcmFtZUNhbXBhaWducy5wbmciLCJpYXQiOjE3NjAzNjgzOTAsImV4cCI6MzM2ODcwNDM5MH0.nPqLwkD_IIDEBrRnTaLxRzRPyYbvwYFLILVGTrrTtEg';
  const VIDEO_1 = 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/Video1Campaigns-1.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvVmlkZW8xQ2FtcGFpZ25zLTEubXA0IiwiaWF0IjoxNzYwMzY4MzEzLCJleHAiOjMzNjg3MDQzMTN9.oZPpRTb8BAgss20sKsqb2HFiCZydfe89c_DuVLlEi9E';
  const VIDEO_2 = 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/Video2Campaigns-1.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvVmlkZW8yQ2FtcGFpZ25zLTEubXA0IiwiaWF0IjoxNzYwMzY4MzY2LCJleHAiOjMzNjg3MDQzNjZ9.hkelNU6e8lr82q1ocoO9Tpi0NrVyJZCVQe7NoPSzGEU';

  // Preload videos and image
  useEffect(() => {
    console.log('[CampaignIcon] Preloading assets...');
    const img = new Image();
    img.src = STILL_IMAGE;
    img.onload = () => console.log('[CampaignIcon] Still image loaded successfully');
    img.onerror = (e) => console.error('[CampaignIcon] Failed to load still image:', e);

    if (video1Ref.current) {
      video1Ref.current.addEventListener('loadeddata', () => {
        console.log('[CampaignIcon] Video 1 loaded successfully');
      });
      video1Ref.current.addEventListener('error', (e) => {
        console.error('[CampaignIcon] Video 1 failed to load:', e);
      });
      video1Ref.current.load();
    }
    if (video2Ref.current) {
      video2Ref.current.addEventListener('loadeddata', () => {
        console.log('[CampaignIcon] Video 2 loaded successfully');
      });
      video2Ref.current.addEventListener('error', (e) => {
        console.error('[CampaignIcon] Video 2 failed to load:', e);
      });
      video2Ref.current.load();
    }
  }, []);

  // Handle campaign status changes
  useEffect(() => {
    console.log('[CampaignIcon] Status effect:', { campaignStatus, animationState });
    
    if (campaignStatus === 'paused' && animationState === 'active') {
      // Start power down sequence
      console.log('[CampaignIcon] Starting power down sequence');
      handlePowerDown();
    } else if (campaignStatus === 'active' && (animationState === 'idle' || animationState === 'powering-down')) {
      // Start power up sequence (handles both idle and interrupted power-down states)
      console.log('[CampaignIcon] Starting power up sequence');
      setAnimationState('powering-up');
      setShowPowerDownText(false);
      
      // Play Video 1
      if (video1Ref.current) {
        console.log('[CampaignIcon] Playing Video 1...');
        video1Ref.current.currentTime = 0;
        video1Ref.current.play().then(() => {
          console.log('[CampaignIcon] Video 1 playback started');
        }).catch((e) => {
          console.error('[CampaignIcon] Video 1 playback failed:', e);
        });
      }
      
      // Reset Video 2 for next cycle
      if (video2Ref.current) {
        video2Ref.current.loop = true;
        video2Ref.current.pause();
        video2Ref.current.currentTime = 0;
      }
    } else if (campaignStatus === 'paused' && animationState === 'idle') {
      // Already idle, do nothing
      console.log('[CampaignIcon] Already idle');
    } else if (campaignStatus === 'active' && animationState === 'active') {
      // Already active, do nothing
      console.log('[CampaignIcon] Already active');
    }
  }, [campaignStatus, animationState]);

  const handlePowerUp = async () => {
    setAnimationState('powering-up');
    
    // Play Video 1
    if (video1Ref.current) {
      video1Ref.current.currentTime = 0;
      await video1Ref.current.play();
    }
  };

  const handleVideo1Ended = () => {
    setAnimationState('active');
    
    // Start Video 2 loop
    if (video2Ref.current) {
      video2Ref.current.currentTime = 0;
      video2Ref.current.play();
    }

    // Notify parent that power up is complete
    onPowerUpComplete?.();
  };

  const handlePowerDown = () => {
    setAnimationState('powering-down');
    setShowPowerDownText(true);

    // Let Video 2 finish its current cycle
    if (video2Ref.current) {
      video2Ref.current.loop = false; // Stop looping
    }
  };

  const handleVideo2Ended = () => {
    if (animationState === 'powering-down') {
      setAnimationState('idle');
      setShowPowerDownText(false);
      
      // Reset Video 2 for next time
      if (video2Ref.current) {
        video2Ref.current.currentTime = 0;
        video2Ref.current.loop = true;
      }

      // Notify parent that power down is complete
      onPowerDownComplete?.();
    }
  };

  return (
    <div className="relative w-16 h-16">
      {/* Still Image (Idle state) */}
      <AnimatePresence>
        {animationState === 'idle' && (
          <motion.img
            src={STILL_IMAGE}
            alt="Campaign Icon"
            className="absolute inset-0 w-full h-full object-contain"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          />
        )}
      </AnimatePresence>

      {/* Video 1 (Power Up animation) */}
      <AnimatePresence>
        {animationState === 'powering-up' && (
          <motion.video
            ref={video1Ref}
            src={VIDEO_1}
            className="absolute inset-0 w-full h-full object-contain"
            muted
            playsInline
            onEnded={handleVideo1Ended}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />
        )}
      </AnimatePresence>

      {/* Video 2 (Active loop) */}
      <AnimatePresence>
        {(animationState === 'active' || animationState === 'powering-down') && (
          <motion.video
            ref={video2Ref}
            src={VIDEO_2}
            className="absolute inset-0 w-full h-full object-contain"
            muted
            playsInline
            loop={animationState === 'active'}
            onEnded={handleVideo2Ended}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />
        )}
      </AnimatePresence>

      {/* Powering Down Text Overlay */}
      <AnimatePresence>
        {showPowerDownText && (
          <motion.div
            className="absolute -right-32 top-1/2 transform -translate-y-1/2"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            transition={{ duration: 0.3 }}
          >
            <span className="text-red-500 font-semibold text-sm whitespace-nowrap">
              Powering Down...
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
