import { motion } from 'framer-motion';
import { Users, UserCog, Shield, Mail, MoreVertical, Loader2 } from 'lucide-react';

interface UsersSkeletonProps {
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

function SkeletonUserRow({ index }: { index: number }) {
  return (
    <motion.tr
      variants={itemVariants}
      transition={{ delay: index * 0.05 }}
      className="bg-white/30 dark:bg-slate-800/30 backdrop-blur-xl border-b border-slate-200/50 dark:border-slate-700/30 
               hover:bg-slate-100/50 dark:bg-slate-700/30 transition-all duration-300 relative overflow-hidden"
    >
      {/* Shimmer effect */}
      <td colSpan={5} className="absolute inset-0 pointer-events-none">
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent"
          style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
        />
      </td>
      
      {/* User Info */}
      <td className="px-8 py-6">
        <div className="flex items-center gap-4">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="w-12 h-12 rounded-full bg-gradient-to-br from-purple-500/50 to-indigo-600/50 
                     flex items-center justify-center"
          >
            <UserCog className="w-6 h-6 text-white" />
          </motion.div>
          <div className="space-y-2">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 w-32 bg-slate-200 dark:bg-slate-600/50 rounded"
            />
            <div className="flex items-center gap-2">
              <Mail className="w-3 h-3 text-slate-400" />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-3 w-40 bg-slate-200/70 dark:bg-slate-700/40 rounded"
              />
            </div>
          </div>
        </div>
      </td>
      
      {/* Role */}
      <td className="px-8 py-6">
        <motion.div 
          variants={pulseVariants}
          animate="animate"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-200 dark:bg-slate-600/50 border border-slate-500/50"
        >
          <Shield className="w-3 h-3 text-slate-400" />
          <div className="w-16 h-4 bg-slate-200/70 dark:bg-slate-700/40 rounded" />
        </motion.div>
      </td>
      
      {/* Status */}
      <td className="px-8 py-6">
        <motion.div 
          variants={pulseVariants}
          animate="animate"
          className="inline-flex items-center px-3 py-1.5 rounded-full bg-slate-200 dark:bg-slate-600/50 border border-slate-500/50"
        >
          <div className="w-16 h-4 bg-slate-200/70 dark:bg-slate-700/40 rounded" />
        </motion.div>
      </td>
      
      {/* Last Active */}
      <td className="px-8 py-6">
        <motion.div 
          variants={pulseVariants}
          animate="animate"
          className="h-4 w-24 bg-slate-200 dark:bg-slate-600/50 rounded"
        />
      </td>
      
      {/* Actions */}
      <td className="px-8 py-6">
        <motion.div 
          variants={pulseVariants}
          animate="animate"
          className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-600/50 flex items-center justify-center"
        >
          <MoreVertical className="w-4 h-4 text-slate-400" />
        </motion.div>
      </td>
    </motion.tr>
  );
}

export function UsersSkeleton({ className = '', rowCount = 5 }: UsersSkeletonProps) {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={`space-y-6 ${className}`}
    >
      {/* Header */}
      <motion.div
        variants={itemVariants}
        className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 rounded-3xl p-6 sm:p-8
                   shadow-[0_12px_40px_rgba(0,0,0,0.4)] relative overflow-hidden"
      >
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent"
          style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
        />
        
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-purple-500/50 to-indigo-600/50 
                       rounded-3xl flex items-center justify-center shadow-lg"
            >
              <Users className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
            </motion.div>
            <div className="space-y-3">
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-8 w-48 bg-slate-200 dark:bg-slate-600/50 rounded"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-64 bg-slate-200/70 dark:bg-slate-700/40 rounded"
              />
            </div>
          </div>
        </div>
      </motion.div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[1, 2, 3].map((_, index) => (
          <motion.div
            key={index}
            variants={itemVariants}
            transition={{ delay: index * 0.1 }}
            className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 rounded-2xl p-6
                     shadow-lg relative overflow-hidden"
          >
            <motion.div
              variants={shimmerVariants}
              animate="animate"
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent"
              style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
            />
            
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-8 w-16 bg-slate-200 dark:bg-slate-600/50 rounded mb-2"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 w-24 bg-slate-200/70 dark:bg-slate-700/40 rounded"
            />
          </motion.div>
        ))}
      </div>

      {/* Table */}
      <motion.div
        variants={itemVariants}
        className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 rounded-3xl overflow-hidden
                   shadow-lg"
      >
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-100/50 dark:bg-slate-700/30 border-b border-slate-200/50 dark:border-slate-600/50">
              <tr>
                <th className="px-8 py-5 text-left">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-20 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </th>
                <th className="px-8 py-5 text-left">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-16 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </th>
                <th className="px-8 py-5 text-left">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-16 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </th>
                <th className="px-8 py-5 text-left">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-24 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </th>
                <th className="px-8 py-5 text-left">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-16 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rowCount }).map((_, index) => (
                <SkeletonUserRow key={index} index={index} />
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Loading Indicator */}
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.5 }}
        className="fixed bottom-6 right-6 bg-gradient-to-r from-purple-500 to-indigo-600 
                   text-white px-6 py-3 rounded-full shadow-2xl backdrop-blur-sm 
                   flex items-center gap-3 z-50 border border-purple-400/30"
      >
        <Loader2 className="w-5 h-5 animate-spin" />
        <span className="font-medium">Loading users...</span>
      </motion.div>
    </motion.div>
  );
}
