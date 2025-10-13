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
  console.log('[🎬 CampaignIconAnimator] Component rendered with status:', campaignStatus);
  
  const [animationState, setAnimationState] = useState<AnimationState>('idle');
  const [showPowerDownText, setShowPowerDownText] = useState(false);
  
  const video1Ref = useRef<HTMLVideoElement>(null);
  const video2Ref = useRef<HTMLVideoElement>(null);

  const STILL_IMAGE = 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/images/StillFrameCampaigns.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZXMvU3RpbGxGcmFtZUNhbXBhaWducy5wbmciLCJpYXQiOjE3NjAzNjgzOTAsImV4cCI6MzM2ODcwNDM5MH0.nPqLwkD_IIDEBrRnTaLxRzRPyYbvwYFLILVGTrrTtEg';
  const VIDEO_1 = 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/Video1Campaigns-1.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvVmlkZW8xQ2FtcGFpZ25zLTEubXA0IiwiaWF0IjoxNzYwMzY4MzEzLCJleHAiOjMzNjg3MDQzMTN9.oZPpRTb8BAgss20sKsqb2HFiCZydfe89c_DuVLlEi9E';
  const VIDEO_2 = 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/Video2Campaigns-1.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvVmlkZW8yQ2FtcGFpZ25zLTEubXA0IiwiaWF0IjoxNzYwMzY4MzY2LCJleHAiOjMzNjg3MDQzNjZ9.hkelNU6e8lr82q1ocoO9Tpi0NrVyJZCVQe7NoPSzGEU';

  // Preload videos and image
  useEffect(() => {
    console.log('[🎬 CampaignIconAnimator] Preloading assets...');
    
    const img = new Image();
    img.onload = () => console.log('[🎬 CampaignIconAnimator] ✅ Still image loaded');
    img.onerror = (e) => console.error('[🎬 CampaignIconAnimator] ❌ Still image failed to load:', e);
    img.src = STILL_IMAGE;

    if (video1Ref.current) {
      video1Ref.current.onloadeddata = () => console.log('[🎬 CampaignIconAnimator] ✅ Video 1 loaded');
      video1Ref.current.onerror = (e) => console.error('[🎬 CampaignIconAnimator] ❌ Video 1 failed to load:', e);
      video1Ref.current.load();
    }
    if (video2Ref.current) {
      video2Ref.current.onloadeddata = () => console.log('[🎬 CampaignIconAnimator] ✅ Video 2 loaded');
      video2Ref.current.onerror = (e) => console.error('[🎬 CampaignIconAnimator] ❌ Video 2 failed to load:', e);
      video2Ref.current.load();
    }
  }, []);

  // Handle campaign status changes
  useEffect(() => {
    console.log('[🎬 CampaignIconAnimator] Status effect triggered:', { campaignStatus, animationState });
    
    if (campaignStatus === 'paused' && animationState === 'active') {
      console.log('[🎬 CampaignIconAnimator] 🔴 Starting power down (active → paused)');
      handlePowerDown();
    } else if (campaignStatus === 'active' && (animationState === 'idle' || animationState === 'powering-down')) {
      console.log('[🎬 CampaignIconAnimator] 🟢 Starting power up (paused → active)');
      setAnimationState('powering-up');
      setShowPowerDownText(false);
      
      // Play Video 1
      if (video1Ref.current) {
        console.log('[🎬 CampaignIconAnimator] ▶️  Playing Video 1 (power-up)');
        video1Ref.current.currentTime = 0;
        video1Ref.current.play().catch((e) => {
          console.error('[🎬 CampaignIconAnimator] ❌ Video 1 play failed:', e);
        });
      }
      
      // Reset Video 2 for next cycle
      if (video2Ref.current) {
        video2Ref.current.loop = true;
        video2Ref.current.pause();
        video2Ref.current.currentTime = 0;
      }
    } else if (campaignStatus === 'paused' && animationState === 'idle') {
      console.log('[🎬 CampaignIconAnimator] ⏸️  Already idle, no change');
    } else if (campaignStatus === 'active' && animationState === 'active') {
      console.log('[🎬 CampaignIconAnimator] ✅ Already active, no change');
    }
  }, [campaignStatus, animationState]);

  const handlePowerUp = async () => {
    setAnimationState('powering-up');
    
    // Play Video 1
    if (video1Ref.current) {
      video1Ref.current.currentTime = 0;
      await video1Ref.current.play().catch(console.error);
    }
    
    // Reset Video 2
    if (video2Ref.current) {
      video2Ref.current.loop = true;
      video2Ref.current.pause();
      video2Ref.current.currentTime = 0;
    }
  };

  const handlePowerDown = () => {
    setShowPowerDownText(true);
    setAnimationState('powering-down');
    
    // Stop looping Video 2 so it plays to completion
    if (video2Ref.current) {
      video2Ref.current.loop = false;
    }
  };

  const handleVideo1End = () => {
    // When Video 1 (power-up) completes, start Video 2 (active loop)
    setAnimationState('active');
    
    if (video2Ref.current) {
      video2Ref.current.currentTime = 0;
      video2Ref.current.loop = true;
      video2Ref.current.play().catch(console.error);
    }
    
    // Notify parent that power-up is complete
    onPowerUpComplete?.();
  };

  const handleVideo2End = () => {
    // When Video 2 (active loop) completes in non-loop mode, go to idle
    if (animationState === 'powering-down') {
      setAnimationState('idle');
      setShowPowerDownText(false);
      onPowerDownComplete?.();
    }
  };

  return (
    <div className="relative w-12 h-12">
      <AnimatePresence mode="wait">
        {/* Idle State - Still Image */}
        {animationState === 'idle' && (
          <motion.div
            key="idle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0"
          >
            <img 
              src={STILL_IMAGE} 
              alt="Campaign Idle" 
              className="w-full h-full object-contain"
            />
          </motion.div>
        )}

        {/* Power-Up State - Video 1 */}
        {animationState === 'powering-up' && (
          <motion.div
            key="powering-up"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0"
          >
            <video
              ref={video1Ref}
              src={VIDEO_1}
              className="w-full h-full object-contain"
              onEnded={handleVideo1End}
              playsInline
              muted
            />
          </motion.div>
        )}

        {/* Active State - Video 2 (looping) */}
        {animationState === 'active' && (
          <motion.div
            key="active"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0"
          >
            <video
              ref={video2Ref}
              src={VIDEO_2}
              className="w-full h-full object-contain"
              onEnded={handleVideo2End}
              playsInline
              muted
              loop
            />
          </motion.div>
        )}

        {/* Power-Down State - Video 2 completing */}
        {animationState === 'powering-down' && (
          <motion.div
            key="powering-down"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0"
          >
            <video
              ref={video2Ref}
              src={VIDEO_2}
              className="w-full h-full object-contain"
              onEnded={handleVideo2End}
              playsInline
              muted
            />
            
            {/* Power down text overlay */}
            {showPowerDownText && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap"
              >
                <span className="text-xs font-medium text-red-400">
                  Powering Down...
                </span>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
