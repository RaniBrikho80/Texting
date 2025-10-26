import React from 'react';
import { motion } from 'framer-motion';
import { CampaignIconAnimator } from './CampaignIconAnimator';

interface CampaignTitleProps {
  name: string;
  state: 'paused' | 'active' | 'completed' | 'draft';
  onPowerUpComplete?: () => void;
  onPowerDownComplete?: () => void;
}

export function CampaignTitle({ name, state, onPowerUpComplete, onPowerDownComplete }: CampaignTitleProps) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-emerald-500/20 text-emerald-400 border-emerald-400/50';
      case 'paused': return 'bg-amber-500/20 text-amber-400 border-amber-400/50';
      case 'completed': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'draft': return 'bg-gray-100 text-gray-800 border-gray-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 w-full sm:w-auto">
      <motion.div 
        initial={{ scale: 0, rotate: -180 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
        className="relative"
      >
        <CampaignIconAnimator 
          campaignStatus={state} 
          onPowerUpComplete={onPowerUpComplete}
          onPowerDownComplete={onPowerDownComplete}
        />
      </motion.div>
      
      <div className="text-center sm:text-left">
        <motion.h3 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3, duration: 0.4 }}
          className="campaign-title text-2xl font-bold mb-1 text-white cursor-pointer
                   hover:animation-paused"
          style={{
            background: 'linear-gradient(45deg, #A78BFA 0%, #F0ABFC 25%, #38BDF8 50%, #A78BFA 75%, #F0ABFC 100%)',
            backgroundSize: '200% 100%',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            filter: 'drop-shadow(0 0 6px rgba(168,85,247,0.25))',
            animation: 'aurora-shimmer 12s linear infinite'
          }}
        >
          {name}
        </motion.h3>
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.4, duration: 0.4 }}
          className="flex items-center gap-3 mt-2"
        >
          <motion.span 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.5, type: "spring", stiffness: 300 }}
            className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold border ${getStatusColor(state)}`}
          >
            {state.charAt(0).toUpperCase() + state.slice(1)}
          </motion.span>
        </motion.div>
      </div>
    </div>
  );
}