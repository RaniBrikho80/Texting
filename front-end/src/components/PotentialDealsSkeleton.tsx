import React from 'react';
import { motion } from 'framer-motion';
import { Bot, User, Clock, Sparkles } from 'lucide-react';

const pulseVariants = {
  animate: {
    opacity: [0.4, 0.8, 0.4],
    scale: [1, 1.02, 1],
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

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.6,
      staggerChildren: 0.1
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.5,
      ease: [0.22, 1, 0.36, 1]
    }
  }
};

interface PotentialDealsSkeletonProps {
  dealCount?: number;
}

function SkeletonDealCard({ index }: { index: number }) {
  return (
    <motion.div
      variants={itemVariants}
      className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 overflow-hidden 
               rounded-3xl shadow-[0_8px_24px_rgba(0,0,0,0.3)] relative"
    >
      {/* Shimmer effect */}
      <motion.div
        variants={shimmerVariants}
        animate="animate"
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
                 rounded-3xl opacity-0 pointer-events-none"
      />
      
      <div className="p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4 flex-1">
            {/* Deal icon placeholder */}
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="w-12 h-12 bg-slate-200 dark:bg-slate-600/50 rounded-xl flex items-center justify-center"
            >
              <Clock className="w-6 h-6 text-slate-400" />
            </motion.div>
            
            <div className="flex flex-col flex-1">
              {/* Timestamp placeholder */}
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-3 w-16 bg-slate-200 dark:bg-slate-600/50 rounded mb-2"
              />
              
              {/* Lead name placeholder */}
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-5 w-32 bg-slate-200 dark:bg-slate-600/50 rounded mb-1"
              />
              
              {/* Phone number placeholder */}
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-28 bg-slate-200 dark:bg-slate-600/50 rounded"
              />
            </div>
          </div>

          <div className="flex items-center gap-6">
            {/* Grab Deal button placeholder */}
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-10 w-24 bg-emerald-500/30 rounded-lg border border-emerald-400/30"
            />
            
            <div className="text-right">
              {/* AI confidence badge placeholder */}
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full mb-1
                         bg-slate-200/70 dark:bg-slate-600/30 border border-slate-200/50 dark:border-slate-500/30"
              >
                <Sparkles className="w-4 h-4 text-slate-400" />
                <motion.div className="h-4 w-8 bg-slate-200 dark:bg-slate-600/50 rounded" />
              </motion.div>
              
              {/* Duration placeholder */}
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-12 bg-slate-200 dark:bg-slate-600/50 rounded mx-auto"
              />
            </div>
            
            {/* Chevron placeholder */}
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="w-5 h-5 bg-slate-200 dark:bg-slate-600/50 rounded"
            />
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function PotentialDealsSkeleton({ dealCount = 3 }: PotentialDealsSkeletonProps) {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="min-h-screen overflow-x-hidden"
      style={{
        background: `
          radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
          linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
          radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
          radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
        `
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: 30 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 bg-white/10 rounded-full"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`
            }}
            animate={{
              y: [0, -30, 0],
              opacity: [0.1, 0.6, 0.1],
              scale: [1, 2, 1]
            }}
            transition={{
              duration: 6 + Math.random() * 4,
              repeat: Infinity,
              delay: Math.random() * 8,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 relative z-10">
        {/* Header Skeleton */}
        <motion.div 
          variants={itemVariants}
          className="mb-8"
        >
          <div className="flex items-center gap-3">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="w-12 h-12 bg-slate-200 dark:bg-slate-600/50 rounded-2xl flex items-center justify-center"
            >
              <Bot className="w-6 h-6 text-slate-400" />
            </motion.div>
            <div>
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-5 w-64 bg-slate-200 dark:bg-slate-600/50 rounded mb-2"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-80 bg-slate-200 dark:bg-slate-600/50 rounded"
              />
            </div>
          </div>
        </motion.div>

        {/* Enhanced Tabs Navigation Skeleton */}
        <motion.div 
          variants={itemVariants}
          className="max-w-2xl mx-auto mb-12"
        >
          <div className="bg-white/30 dark:bg-slate-800/30 backdrop-blur-xl rounded-2xl border border-slate-200/50 dark:border-slate-700/50 shadow-xl">
            <div className="flex p-2">
              <motion.div
                variants={pulseVariants}
                animate="animate"
                className="flex-1 px-6 py-4 rounded-xl bg-slate-200/70 dark:bg-slate-600/30 border border-slate-200/50 dark:border-slate-500/30"
              >
                <div className="flex items-center justify-center gap-3">
                  <Bot className="w-5 h-5 text-slate-400" />
                  <motion.div className="h-4 w-32 bg-slate-200 dark:bg-slate-600/50 rounded" />
                  <motion.div className="w-6 h-6 bg-slate-200 dark:bg-slate-600/50 rounded-full" />
                </div>
              </motion.div>
              <motion.div
                variants={pulseVariants}
                animate="animate"
                className="flex-1 px-6 py-4 rounded-xl bg-slate-100/50 dark:bg-slate-700/30 border border-slate-200/50 dark:border-slate-600/30 ml-2"
              >
                <div className="flex items-center justify-center gap-3">
                  <User className="w-5 h-5 text-slate-400" />
                  <motion.div className="h-4 w-36 bg-slate-200 dark:bg-slate-600/50 rounded" />
                  <motion.div className="w-6 h-6 bg-slate-200 dark:bg-slate-600/50 rounded-full" />
                </div>
              </motion.div>
            </div>
          </div>
        </motion.div>

        {/* Deal Cards Skeleton */}
        <div className="space-y-6">
          {dealCount === 0 ? (
            /* Empty state skeleton */
            <motion.div 
              variants={itemVariants}
              className="text-center py-16 bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 
                       rounded-3xl shadow-[0_12px_40px_rgba(0,0,0,0.4)] overflow-hidden"
            >
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="w-20 h-20 bg-slate-200 dark:bg-slate-600/50 rounded-2xl flex items-center justify-center mx-auto mb-6"
              >
                <Bot className="w-10 h-10 text-slate-400" />
              </motion.div>
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-6 w-48 bg-slate-200 dark:bg-slate-600/50 rounded mx-auto mb-2"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-72 bg-slate-200 dark:bg-slate-600/50 rounded mx-auto"
              />
            </motion.div>
          ) : (
            /* Deal cards skeleton */
            Array.from({ length: dealCount }).map((_, index) => (
              <SkeletonDealCard key={index} index={index} />
            ))
          )}
        </div>
      </div>

      {/* Ambient lighting effects */}
      <motion.div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none"
        style={{ background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)` }}
        animate={{
          scale: [1, 1.2, 1],
          opacity: [0.1, 0.3, 0.1]
        }}
        transition={{
          duration: 8,
          repeat: Infinity,
          ease: "easeInOut"
        }}
      />
      <motion.div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl pointer-events-none"
        style={{ background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)` }}
        animate={{
          scale: [1.2, 1, 1.2],
          opacity: [0.15, 0.25, 0.15]
        }}
        transition={{
          duration: 10,
          repeat: Infinity,
          ease: "easeInOut"
        }}
      />
    </motion.div>
  );
}