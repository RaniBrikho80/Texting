import React from 'react';
import { motion } from 'framer-motion';

interface ProgressBarProps {
  progress: number;
  className?: string;
}

export function ProgressBar({ progress, className = "" }: ProgressBarProps) {
  return (
    <div className={`fixed top-0 left-0 right-0 z-[100] ${className}`}>
      <div className="h-1 bg-white/10 backdrop-blur-sm">
        <motion.div
          className="h-full bg-gradient-to-r from-blue-400 via-indigo-500 to-purple-600 
                   shadow-[0_0_12px_rgba(59,130,246,0.6)]"
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{
            duration: 0.8,
            ease: [0.22, 1, 0.36, 1]
          }}
        />
      </div>
      
      {/* Glow effect */}
      <motion.div
        className="absolute top-0 h-1 bg-gradient-to-r from-blue-400 via-indigo-500 to-purple-600 
                 blur-sm opacity-50"
        initial={{ width: 0 }}
        animate={{ width: `${progress}%` }}
        transition={{
          duration: 0.8,
          ease: [0.22, 1, 0.36, 1]
        }}
      />
    </div>
  );
}