import React from 'react';
import { motion } from 'framer-motion';

const pulseVariants = {
  animate: {
    opacity: [0.4, 0.8, 0.4],
    transition: {
      duration: 1.8,
      repeat: Infinity,
      ease: "easeInOut"
    }
  }
};

const shimmerVariants = {
  animate: {
    x: ['-100%', '100%'],
    transition: {
      duration: 2,
      repeat: Infinity,
      ease: "easeInOut"
    }
  }
};

const ReceptionistCardSkeleton = ({ delay = 0 }: { delay?: number }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay, duration: 0.6 }}
    className="relative bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-slate-200/50 dark:border-slate-700/50 
               shadow-[0_8px_32px_rgba(0,0,0,0.3)] overflow-hidden"
  >
    {/* Shimmer Effect */}
    <motion.div
      variants={shimmerVariants}
      animate="animate"
      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
               pointer-events-none z-20"
      style={{ transform: 'translateX(-100%)' }}
    />

    {/* Status Badge Skeleton - Top Right */}
    <div className="absolute top-4 right-4 z-10">
      <motion.div
        variants={pulseVariants}
        animate="animate"
        className="h-7 w-28 bg-slate-200 dark:bg-slate-600/50 rounded-lg"
      />
    </div>

    {/* Card Content */}
    <div className="p-4 sm:p-8">
      {/* Main Row: Icon + Info + Buttons */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 sm:mb-6 gap-4">
        <div className="flex items-start sm:items-center gap-3 sm:gap-6 w-full sm:w-auto">
          {/* AI Icon Skeleton */}
          <motion.div
            variants={pulseVariants}
            animate="animate"
            className="w-24 h-24 sm:w-32 sm:h-32 rounded-xl bg-gradient-to-br from-slate-700/50 to-slate-800/50 
                     flex-shrink-0 border border-slate-200/50 dark:border-slate-600/50"
          />
          
          {/* Name & Status Skeleton */}
          <div className="flex-1 space-y-3">
            {/* Name */}
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="h-7 w-48 bg-slate-200 dark:bg-slate-600/70 rounded-lg"
            />
            
            {/* Phone Number */}
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="h-6 w-40 bg-slate-200 dark:bg-slate-700/50 rounded"
            />
            
            {/* Status Text */}
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="h-5 w-64 bg-slate-200/70 dark:bg-slate-700/40 rounded"
            />
          </div>
        </div>

        {/* Action Buttons Skeleton */}
        <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <motion.div
              key={i}
              variants={pulseVariants}
              animate="animate"
              className="h-9 sm:h-10 w-20 sm:w-24 bg-slate-200 dark:bg-slate-700/50 rounded-lg sm:rounded-xl border border-slate-200/50 dark:border-slate-600/50"
            />
          ))}
        </div>
      </div>

      {/* Stats Section Skeleton */}
      <div className="grid grid-cols-3 gap-2 sm:gap-6 mt-4 sm:mt-8">
        {[1, 2, 3].map((i) => (
          <div key={i} className="text-center p-2 sm:p-4 bg-slate-100/50 dark:bg-slate-700/30 rounded-lg sm:rounded-xl border border-slate-200/50 dark:border-slate-600/30">
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="h-7 w-12 bg-slate-200 dark:bg-slate-600/60 rounded mx-auto mb-2"
            />
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="h-4 w-20 bg-slate-200/70 dark:bg-slate-700/40 rounded mx-auto"
            />
          </div>
        ))}
      </div>
    </div>
  </motion.div>
);

export function ReceptionistSkeleton() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="space-y-6"
    >
      {/* Header skeleton */}
      <div className="flex items-center justify-between mb-8">
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-10 w-64 bg-slate-200 dark:bg-slate-700/50 rounded-lg"
        />
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-12 w-48 bg-indigo-600/30 rounded-xl border border-indigo-500/50"
        />
      </div>

      {/* Receptionist Cards Grid */}
      <div className="grid grid-cols-1 gap-6">
        <ReceptionistCardSkeleton delay={0} />
        <ReceptionistCardSkeleton delay={0.1} />
      </div>
    </motion.div>
  );
}
