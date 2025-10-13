import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';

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
  const [animationState, setAnimationState] = useState<AnimationState>(() => {
    // On initial mount, if campaign is already active, start in 'active' state
    // This skips the power-up animation for already-running campaigns
    return campaignStatus === 'active' ? 'active' : 'idle';
  });
  const [showPowerDownText, setShowPowerDownText] = useState(false);
  
  const video1Ref = useRef<HTMLVideoElement>(null);
  const video2Ref = useRef<HTMLVideoElement>(null);
  const powerUpCallbackRef = useRef(onPowerUpComplete);
  const powerDownCallbackRef = useRef(onPowerDownComplete);
  const hasHandledStatusChangeRef = useRef(false);
  const isInitialMountRef = useRef(true);

  const STILL_IMAGE = 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/images/StillFrameCampaigns.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZXMvU3RpbGxGcmFtZUNhbXBhaWducy5wbmciLCJpYXQiOjE3NjAzNjgzOTAsImV4cCI6MzM2ODcwNDM5MH0.nPqLwkD_IIDEBrRnTaLxRzRPyYbvwYFLILVGTrrTtEg';
  const VIDEO_1 = 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/Video1Campaigns-1.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvVmlkZW8xQ2FtcGFpZ25zLTEubXA0IiwiaWF0IjoxNzYwMzY4MzEzLCJleHAiOjMzNjg3MDQzMTN9.oZPpRTb8BAgss20sKsqb2HFiCZydfe89c_DuVLlEi9E';
  const VIDEO_2 = 'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/Video2Campaigns-1.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvVmlkZW8yQ2FtcGFpZ25zLTEubXA0IiwiaWF0IjoxNzYwMzY4MzY2LCJleHAiOjMzNjg3MDQzNjZ9.hkelNU6e8lr82q1ocoO9Tpi0NrVyJZCVQe7NoPSzGEU';

  // Update callback refs when they change
  useEffect(() => {
    powerUpCallbackRef.current = onPowerUpComplete;
    powerDownCallbackRef.current = onPowerDownComplete;
  }, [onPowerUpComplete, onPowerDownComplete]);

  // Handle campaign status changes with debouncing
  useEffect(() => {
    hasHandledStatusChangeRef.current = false;
    
    const timer = setTimeout(() => {
      if (hasHandledStatusChangeRef.current) return;
      hasHandledStatusChangeRef.current = true;

      // Skip transitions on initial mount - we already set the correct initial state
      if (isInitialMountRef.current) {
        isInitialMountRef.current = false;
        console.log('[🎬 CampaignIconAnimator] Initial mount, skipping transition');
        return;
      }

      console.log('[🎬 CampaignIconAnimator] Status change:', { campaignStatus, animationState });
      
      if (campaignStatus === 'paused' && animationState === 'active') {
        console.log('[🎬 CampaignIconAnimator] 🔴 Starting power down');
        handlePowerDown();
      } else if (campaignStatus === 'active' && (animationState === 'idle' || animationState === 'powering-down')) {
        console.log('[🎬 CampaignIconAnimator] 🟢 Starting power up');
        setAnimationState('powering-up');
        setShowPowerDownText(false);
      }
    }, 50);

    return () => clearTimeout(timer);
  }, [campaignStatus, animationState]);

  // Play Video 1 when entering power-up state
  useEffect(() => {
    if (animationState === 'powering-up' && video1Ref.current) {
      console.log('[🎬 CampaignIconAnimator] ▶️  Playing Video 1 (ref exists)');
      const video = video1Ref.current;
      video.currentTime = 0;
      video.play().catch((e) => {
        console.error('[🎬 CampaignIconAnimator] ❌ Video 1 play failed:', e);
      });
    }
  }, [animationState]);

  const handlePowerDown = useCallback(() => {
    setShowPowerDownText(true);
    setAnimationState('powering-down');
  }, []);

  const handleVideo1End = useCallback(() => {
    console.log('[🎬 CampaignIconAnimator] ✅ Video 1 ended, transitioning to active');
    setAnimationState('active');
    
    if (powerUpCallbackRef.current) {
      console.log('[🎬 CampaignIconAnimator] 📞 Calling onPowerUpComplete');
      powerUpCallbackRef.current();
    }
  }, []);

  const handleVideo2End = useCallback(() => {
    if (animationState === 'powering-down') {
      console.log('[🎬 CampaignIconAnimator] ✅ Video 2 ended (power-down), calling onPowerDownComplete');
      setAnimationState('idle');
      setShowPowerDownText(false);
      
      if (powerDownCallbackRef.current) {
        console.log('[🎬 CampaignIconAnimator] 📞 Calling onPowerDownComplete');
        powerDownCallbackRef.current();
      }
    }
  }, [animationState]);

  // Play Video 2 when entering active state
  useEffect(() => {
    if (animationState === 'active' && video2Ref.current) {
      console.log('[🎬 CampaignIconAnimator] ▶️  Playing Video 2 (active loop)');
      const video = video2Ref.current;
      video.currentTime = 0;
      video.loop = true;
      video.play().catch(console.error);
    }
  }, [animationState]);

  // Finish current loop when entering power-down state  
  useEffect(() => {
    if (animationState === 'powering-down' && video2Ref.current) {
      console.log('[🎬 CampaignIconAnimator] 🔴 Power-down: finishing current loop');
      const video = video2Ref.current;
      video.loop = false;
      // Don't restart - let it finish the current iteration
    }
  }, [animationState]);

  return (
    <div className="relative max-w-[192px]" style={{ borderRadius: '0.75rem', overflow: 'hidden' }}>
      <AnimatePresence mode="wait">
        {/* Idle State - Still Image */}
        {animationState === 'idle' && (
          <div key="idle">
            <img 
              src={STILL_IMAGE} 
              alt="Campaign Idle" 
              className="block w-full h-auto"
            />
          </div>
        )}

        {/* Power-Up State - Video 1 */}
        {animationState === 'powering-up' && (
          <div key="powering-up">
            <video
              ref={video1Ref}
              src={VIDEO_1}
              className="block w-full h-auto"
              onEnded={handleVideo1End}
              onLoadedData={() => console.log('[🎬 CampaignIconAnimator] ✅ Video 1 loaded')}
              onError={(e) => console.error('[🎬 CampaignIconAnimator] ❌ Video 1 error:', e)}
              playsInline
              muted
              autoPlay
            />
          </div>
        )}

        {/* Active State - Video 2 (looping) */}
        {animationState === 'active' && (
          <div key="active">
            <video
              ref={video2Ref}
              src={VIDEO_2}
              className="block w-full h-auto"
              onEnded={handleVideo2End}
              onLoadedData={() => console.log('[🎬 CampaignIconAnimator] ✅ Video 2 loaded')}
              onError={(e) => console.error('[🎬 CampaignIconAnimator] ❌ Video 2 error:', e)}
              playsInline
              muted
              loop
              autoPlay
            />
          </div>
        )}

        {/* Power-Down State - Video 2 completing */}
        {animationState === 'powering-down' && (
          <div key="powering-down" className="relative">
            <video
              ref={video2Ref}
              src={VIDEO_2}
              className="block w-full h-auto"
              onEnded={handleVideo2End}
              onLoadedData={() => console.log('[🎬 CampaignIconAnimator] ✅ Video 2 loaded (power-down)')}
              onError={(e) => console.error('[🎬 CampaignIconAnimator] ❌ Video 2 error (power-down):', e)}
              playsInline
              muted
              autoPlay
            />
            
            {/* Power down text overlay */}
            {showPowerDownText && (
              <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 whitespace-nowrap bg-gray-900/80 px-3 py-1 rounded-full">
                <span className="text-xs font-medium text-red-400">
                  Powering Down...
                </span>
              </div>
            )}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
