import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone } from 'lucide-react';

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

  // Handle campaign status changes
  useEffect(() => {
    if (campaignStatus === 'active' && animationState === 'idle') {
      // Start power up sequence
      setAnimationState('powering-up');
      
      // After power-up animation completes, transition to active
      const timer = setTimeout(() => {
        setAnimationState('active');
        onPowerUpComplete?.();
      }, 1000); // 1 second power-up animation
      
      return () => clearTimeout(timer);
    } else if (campaignStatus === 'paused' && animationState === 'active') {
      // Start power down sequence
      setShowPowerDownText(true);
      setAnimationState('powering-down');
      
      // After power-down animation completes, transition to idle
      const timer = setTimeout(() => {
        setAnimationState('idle');
        setShowPowerDownText(false);
        onPowerDownComplete?.();
      }, 1000); // 1 second power-down animation
      
      return () => clearTimeout(timer);
    }
  }, [campaignStatus, animationState, onPowerUpComplete, onPowerDownComplete]);

  return (
    <div className="relative w-12 h-12 flex items-center justify-center">
      <AnimatePresence mode="wait">
        {/* Idle State - Static Phone Icon */}
        {animationState === 'idle' && (
          <motion.div
            key="idle"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="absolute inset-0 flex items-center justify-center"
          >
            <Phone className="w-8 h-8 text-slate-400" />
          </motion.div>
        )}

        {/* Powering Up State - Pulsing with Energy */}
        {animationState === 'powering-up' && (
          <motion.div
            key="powering-up"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex items-center justify-center"
          >
            {/* Outer glow ring */}
            <motion.div
              className="absolute inset-0 rounded-full bg-blue-500/20"
              animate={{
                scale: [1, 1.5, 1],
                opacity: [0.5, 0, 0.5],
              }}
              transition={{
                duration: 1,
                repeat: 0,
                ease: "easeOut"
              }}
            />
            
            {/* Phone icon with energy */}
            <motion.div
              animate={{
                scale: [1, 1.1, 1],
              }}
              transition={{
                duration: 0.5,
                repeat: 1,
                ease: "easeInOut"
              }}
            >
              <Phone className="w-8 h-8 text-blue-500" />
            </motion.div>
          </motion.div>
        )}

        {/* Active State - Animated Conversation */}
        {animationState === 'active' && (
          <motion.div
            key="active"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="absolute inset-0 flex items-center justify-center"
          >
            {/* Pulsing ring effect */}
            <motion.div
              className="absolute inset-0 rounded-full bg-green-500/10"
              animate={{
                scale: [1, 1.3, 1],
                opacity: [0.3, 0, 0.3],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            />
            
            {/* Phone icon with subtle bounce */}
            <motion.div
              animate={{
                y: [-2, 2, -2],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            >
              <Phone className="w-8 h-8 text-green-500" />
            </motion.div>
            
            {/* Sound wave indicators */}
            <motion.div
              className="absolute -right-1 top-2"
              animate={{
                opacity: [0.5, 1, 0.5],
              }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            >
              <div className="flex gap-0.5">
                <motion.div 
                  className="w-0.5 h-2 bg-green-400 rounded-full"
                  animate={{ scaleY: [1, 1.5, 1] }}
                  transition={{ duration: 0.5, repeat: Infinity, delay: 0 }}
                />
                <motion.div 
                  className="w-0.5 h-2 bg-green-400 rounded-full"
                  animate={{ scaleY: [1, 1.5, 1] }}
                  transition={{ duration: 0.5, repeat: Infinity, delay: 0.1 }}
                />
                <motion.div 
                  className="w-0.5 h-2 bg-green-400 rounded-full"
                  animate={{ scaleY: [1, 1.5, 1] }}
                  transition={{ duration: 0.5, repeat: Infinity, delay: 0.2 }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Powering Down State - Fading Energy */}
        {animationState === 'powering-down' && (
          <motion.div
            key="powering-down"
            initial={{ opacity: 1, scale: 1 }}
            animate={{ opacity: 0, scale: 0.8 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex items-center justify-center"
          >
            <Phone className="w-8 h-8 text-green-500" />
            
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
