import React from 'react';
import { motion } from 'framer-motion';
import { CampaignIconAnimator } from './CampaignIconAnimator';
import { useTheme } from '../contexts/ThemeContext';

interface CampaignTitleProps {
  name: string;
  state: 'paused' | 'active' | 'completed' | 'draft';
  onPowerUpComplete?: () => void;
  onPowerDownComplete?: () => void;
}

export function CampaignTitle({ name, state, onPowerUpComplete, onPowerDownComplete }: CampaignTitleProps) {
  const { theme } = useTheme();
  
  const getStatusColor = (status: string) => {
    if (theme === 'light') {
      switch (status) {
        case 'active': return 'bg-emerald-100 text-emerald-700 border-emerald-300';
        case 'paused': return 'bg-amber-100 text-amber-700 border-amber-300';
        case 'completed': return 'bg-blue-100 text-blue-700 border-blue-300';
        case 'draft': return 'bg-gray-100 text-gray-700 border-gray-300';
        default: return 'bg-gray-100 text-gray-700 border-gray-300';
      }
    }
    
    // Dark theme
    switch (status) {
      case 'active': return 'bg-emerald-500/20 text-emerald-400 border-emerald-400/50';
      case 'paused': return 'bg-amber-500/20 text-amber-400 border-amber-400/50';
      case 'completed': return 'bg-blue-500/20 text-blue-400 border-blue-400/50';
      case 'draft': return 'bg-gray-500/20 text-gray-400 border-gray-400/50';
      default: return 'bg-gray-500/20 text-gray-400 border-gray-400/50';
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
          className={`text-2xl font-bold mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}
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