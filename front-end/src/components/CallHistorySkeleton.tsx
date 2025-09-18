import React from 'react';
import { motion } from 'framer-motion';
import { Phone, Clock, Search, Filter, MoreVertical, Activity, User, Calendar } from 'lucide-react';

interface CallHistorySkeletonProps {
  className?: string;
  rowCount?: number;
}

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

function SkeletonTableRow({ index }: { index: number }) {
  return (
    <motion.tr
      variants={itemVariants}
      transition={{ delay: index * 0.05 }}
      className="bg-slate-800/30 backdrop-blur-xl border-b border-slate-700/30 
               hover:bg-slate-700/30 transition-all duration-300 relative overflow-hidden"
    >
      {/* Shimmer effect */}
      <td colSpan={6} className="absolute inset-0 pointer-events-none">
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent"
          style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
        />
      </td>
      
      {/* Caller Information */}
      <td className="px-8 py-6">
        <div className="flex items-center gap-4">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="w-12 h-12 rounded-xl bg-slate-600/50 flex items-center justify-center"
          >
            <User className="w-6 h-6 text-slate-400" />
          </motion.div>
          <div className="space-y-2">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 w-32 bg-slate-600/50 rounded"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-3 w-24 bg-slate-700/40 rounded"
            />
          </div>
        </div>
      </td>
      
      {/* Duration */}
      <td className="px-8 py-6">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-400" />
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-4 w-16 bg-slate-600/50 rounded"
          />
        </div>
      </td>
      
      {/* Date/Time */}
      <td className="px-8 py-6">
        <div className="space-y-2">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-4 w-20 bg-slate-600/50 rounded"
          />
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-3 w-16 bg-slate-700/40 rounded"
          />
        </div>
      </td>
      
      {/* Status */}
      <td className="px-8 py-6">
        <motion.div 
          variants={pulseVariants}
          animate="animate"
          className="inline-flex items-center px-3 py-1.5 rounded-full bg-slate-600/50 border border-slate-500/50"
        >
          <div className="w-16 h-4 bg-slate-700/40 rounded" />
        </motion.div>
      </td>
      
      {/* Campaign/Source */}
      <td className="px-8 py-6">
        <motion.div 
          variants={pulseVariants}
          animate="animate"
          className="h-4 w-24 bg-slate-600/50 rounded"
        />
      </td>
      
      {/* Actions */}
      <td className="px-8 py-6">
        <div className="flex items-center gap-2">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="w-8 h-8 bg-slate-600/50 rounded-lg"
          />
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="w-8 h-8 bg-slate-600/50 rounded-lg"
          />
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="w-8 h-8 bg-slate-600/50 rounded-lg"
          />
        </div>
      </td>
    </motion.tr>
  );
}

export default function CallHistorySkeleton({ className = "", rowCount = 8 }: CallHistorySkeletonProps) {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={`space-y-8 ${className}`}
    >
      {/* Header Skeleton */}
      <motion.div 
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8
                 shadow-[0_12px_40px_rgba(0,0,0,0.4)] relative overflow-hidden"
      >
        {/* Header shimmer effect */}
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent rounded-3xl"
        />
        
        <div className="flex items-center justify-between mb-8 relative z-10">
          <div className="flex items-center gap-6">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="w-20 h-20 bg-slate-600/50 rounded-3xl flex items-center justify-center"
            >
              <Phone className="w-10 h-10 text-slate-400" />
            </motion.div>
            <div>
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-8 w-48 bg-slate-600/50 rounded mb-2"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-5 w-64 bg-slate-700/40 rounded"
              />
            </div>
          </div>
          
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-11 w-32 bg-slate-700/50 rounded-xl border border-slate-600/50"
          />
        </div>

        {/* Stats Grid Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <motion.div
              key={i}
              variants={itemVariants}
              transition={{ delay: i * 0.1 }}
              className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50 relative overflow-hidden"
            >
              <motion.div
                variants={shimmerVariants}
                animate="animate"
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent rounded-2xl"
              />
              
              <div className="relative z-10 flex items-center gap-4 mb-4">
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="w-12 h-12 bg-slate-600/50 rounded-xl"
                />
              </div>
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-8 w-16 bg-slate-600/50 rounded mb-2"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-20 bg-slate-700/40 rounded"
              />
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Search and Filters Skeleton */}
      <motion.div 
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)] relative overflow-hidden"
      >
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent rounded-2xl"
        />
        
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between relative z-10">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-11 w-full bg-slate-700/50 rounded-xl border border-slate-600/50"
            />
          </div>
          
          <div className="flex items-center gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <motion.div
                key={i}
                variants={pulseVariants}
                animate="animate"
                className="h-10 w-24 bg-slate-700/50 rounded-lg border border-slate-600/50"
              />
            ))}
          </div>
        </div>
      </motion.div>

      {/* Table Skeleton */}
      <motion.div 
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl overflow-hidden
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)] relative"
      >
        {/* Table shimmer effect */}
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent rounded-3xl z-10 pointer-events-none"
        />
        
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-700/30 border-b border-slate-600/50">
              <tr>
                {[
                  { icon: User, width: 'w-20', label: 'Caller Information' },
                  { icon: Clock, width: 'w-16', label: 'Duration' },
                  { icon: Calendar, width: 'w-24', label: 'Date & Time' },
                  { icon: Activity, width: 'w-20', label: 'Status' },
                  { icon: Phone, width: 'w-24', label: 'Campaign/Source' },
                  { icon: MoreVertical, width: 'w-16', label: 'Actions' }
                ].map((header, i) => {
                  const Icon = header.icon;
                  return (
                    <th key={i} className="px-8 py-6 text-left">
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-slate-400" />
                        <motion.div 
                          variants={pulseVariants}
                          animate="animate"
                          className={`h-4 bg-slate-600/50 rounded ${header.width}`}
                        />
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-600/30">
              {Array.from({ length: rowCount }).map((_, index) => (
                <SkeletonTableRow key={index} index={index} />
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Loading Status Indicator */}
      <motion.div
        variants={itemVariants}
        transition={{ delay: 0.5 }}
        className="fixed bottom-8 right-8 bg-slate-800/90 backdrop-blur-xl border border-slate-700/50 
                 rounded-2xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.4)] z-50"
      >
        <div className="flex items-center gap-4">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            className="w-8 h-8 border-2 border-blue-400 border-t-transparent rounded-full"
          />
          <div>
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 w-32 bg-slate-600/50 rounded mb-1"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-3 w-24 bg-slate-700/40 rounded"
            />
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}