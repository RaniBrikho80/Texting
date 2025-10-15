import React from 'react';
import { motion } from 'framer-motion';
import { Bot } from 'lucide-react';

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
    transition={{ delay, duration: 0.4 }}
    className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 
               shadow-[0_8px_32px_rgba(0,0,0,0.3)] relative overflow-hidden"
  >
    {/* Shimmer Effect */}
    <motion.div
      variants={shimmerVariants}
      animate="animate"
      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
               pointer-events-none z-20"
      style={{ transform: 'translateX(-100%)' }}
    />

    {/* Status Badge Skeleton */}
    <div className="absolute top-4 right-4 z-10">
      <motion.div
        variants={pulseVariants}
        animate="animate"
        className="h-8 w-24 bg-slate-600/50 rounded-lg"
      />
    </div>

    {/* Card Content */}
    <div className="p-8">
      <div className="flex items-start gap-6 mb-6">
        {/* Icon Skeleton */}
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="w-32 h-32 rounded-xl bg-gradient-to-br from-slate-700/50 to-slate-800/50 
                   flex items-center justify-center border border-slate-600/50"
        >
          <Bot className="w-12 h-12 text-slate-500" />
        </motion.div>

        {/* Name & Phone Skeleton */}
        <div className="flex-1 pt-2">
          <motion.div
            variants={pulseVariants}
            animate="animate"
            className="h-8 w-48 bg-slate-600/70 rounded-lg mb-4"
          />
          <motion.div
            variants={pulseVariants}
            animate="animate"
            className="h-5 w-40 bg-slate-700/50 rounded mb-2"
          />
          <motion.div
            variants={pulseVariants}
            animate="animate"
            className="h-4 w-56 bg-slate-700/40 rounded"
          />
        </div>
      </div>

      {/* Action Buttons Row */}
      <div className="flex items-center gap-4">
        {[1, 2, 3, 4].map((i) => (
          <motion.div
            key={i}
            variants={pulseVariants}
            animate="animate"
            className="h-10 flex-1 bg-slate-700/50 rounded-xl border border-slate-600/50"
          />
        ))}
      </div>

      {/* Stats Section Skeleton */}
      <div className="mt-6 pt-6 border-t border-slate-600/30">
        <div className="grid grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <motion.div
                variants={pulseVariants}
                animate="animate"
                className="h-3 w-20 bg-slate-700/40 rounded mx-auto"
              />
              <motion.div
                variants={pulseVariants}
                animate="animate"
                className="h-8 w-16 bg-slate-600/60 rounded-lg mx-auto"
              />
            </div>
          ))}
        </div>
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
          className="h-10 w-64 bg-slate-700/50 rounded-lg"
        />
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-12 w-48 bg-indigo-600/30 rounded-xl border border-indigo-500/50"
        />
      </div>

      {/* Receptionist Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ReceptionistCardSkeleton delay={0} />
        <ReceptionistCardSkeleton delay={0.1} />
        <ReceptionistCardSkeleton delay={0.2} />
        <ReceptionistCardSkeleton delay={0.3} />
      </div>
    </motion.div>
  );
}
