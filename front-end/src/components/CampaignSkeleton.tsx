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

const CampaignTableRowSkeleton = ({ delay = 0 }: { delay?: number }) => (
  <motion.tr
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay, duration: 0.4 }}
    className="border-l-4 border-transparent"
  >
    {/* Campaign Name & Description */}
    <td className="px-8 py-6 relative overflow-hidden">
      <motion.div
        variants={shimmerVariants}
        animate="animate"
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent pointer-events-none"
        style={{ transform: 'translateX(-100%)' }}
      />
      <div className="space-y-2 relative">
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-6 w-48 bg-slate-200 dark:bg-slate-600/70 rounded-lg"
        />
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-4 w-64 bg-slate-200 dark:bg-slate-700/50 rounded"
        />
      </div>
    </td>

    {/* Status Badge */}
    <td className="px-8 py-6 whitespace-nowrap relative overflow-hidden">
      <motion.div
        variants={shimmerVariants}
        animate="animate"
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent pointer-events-none"
        style={{ transform: 'translateX(-100%)' }}
      />
      <motion.div
        variants={pulseVariants}
        animate="animate"
        className="h-8 w-24 bg-slate-200 dark:bg-slate-600/60 rounded-full relative"
      />
    </td>

    {/* Created Date */}
    <td className="px-8 py-6 whitespace-nowrap relative overflow-hidden">
      <motion.div
        variants={shimmerVariants}
        animate="animate"
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent pointer-events-none"
        style={{ transform: 'translateX(-100%)' }}
      />
      <motion.div
        variants={pulseVariants}
        animate="animate"
        className="h-5 w-32 bg-slate-200 dark:bg-slate-700/50 rounded relative"
      />
    </td>

    {/* Actions */}
    <td className="px-8 py-6 whitespace-nowrap relative overflow-hidden">
      <motion.div
        variants={shimmerVariants}
        animate="animate"
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent pointer-events-none"
        style={{ transform: 'translateX(-100%)' }}
      />
      <div className="flex items-center gap-3 relative">
        {[1, 2].map((i) => (
          <motion.div
            key={i}
            variants={pulseVariants}
            animate="animate"
            className="h-9 w-9 bg-slate-200 dark:bg-slate-700/50 rounded-lg"
          />
        ))}
      </div>
    </td>
  </motion.tr>
);

export function CampaignSkeleton() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="space-y-8"
    >
      {/* KPI Cards Skeleton */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <motion.div
            key={i}
            variants={pulseVariants}
            animate="animate"
            className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-200/50 dark:border-slate-700/50 p-6 
                     shadow-[0_8px_32px_rgba(0,0,0,0.3)] relative overflow-hidden"
          >
            <motion.div
              variants={shimmerVariants}
              animate="animate"
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
                       pointer-events-none"
              style={{ transform: 'translateX(-100%)' }}
            />
            <div className="relative space-y-3">
              <motion.div
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-24 bg-slate-200 dark:bg-slate-600/50 rounded"
              />
              <motion.div
                variants={pulseVariants}
                animate="animate"
                className="h-10 w-20 bg-slate-200 dark:bg-slate-600/70 rounded-lg"
              />
            </div>
          </motion.div>
        ))}
      </div>

      {/* Header Skeleton */}
      <div className="flex items-center justify-between">
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-8 w-48 bg-slate-200 dark:bg-slate-700/50 rounded-lg"
        />
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-12 w-40 bg-indigo-600/30 rounded-xl border border-indigo-500/50"
        />
      </div>

      {/* Table Skeleton */}
      <div className="bg-white/60 dark:bg-slate-800/40 backdrop-blur-xl rounded-2xl border border-slate-200/50 dark:border-slate-700/50 
                    shadow-[0_8px_32px_rgba(0,0,0,0.3)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gradient-to-r from-slate-100/60 to-slate-200/60 dark:from-slate-700/40 dark:to-slate-600/40 border-b border-slate-200/50 dark:border-slate-500/50">
                <th className="px-8 py-6 text-left">
                  <motion.div
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-24 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </th>
                <th className="px-8 py-6 text-left">
                  <motion.div
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-16 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </th>
                <th className="px-8 py-6 text-left">
                  <motion.div
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-20 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </th>
                <th className="px-8 py-6 text-left">
                  <motion.div
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-16 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-slate-600/30">
              <CampaignTableRowSkeleton delay={0} />
              <CampaignTableRowSkeleton delay={0.1} />
              <CampaignTableRowSkeleton delay={0.2} />
              <CampaignTableRowSkeleton delay={0.3} />
              <CampaignTableRowSkeleton delay={0.4} />
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
