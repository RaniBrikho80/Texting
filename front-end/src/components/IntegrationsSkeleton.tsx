import { motion } from 'framer-motion';
import { Plug, Settings, Loader2 } from 'lucide-react';

interface IntegrationsSkeletonProps {
  className?: string;
  cardCount?: number;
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

function SkeletonIntegrationCard({ index }: { index: number }) {
  return (
    <motion.div
      variants={itemVariants}
      transition={{ delay: index * 0.05 }}
      className="bg-white/50 dark:bg-slate-800/50 rounded-xl p-6 border border-slate-200/50 dark:border-slate-700/50 relative overflow-hidden"
    >
      {/* Shimmer effect */}
      <motion.div
        variants={shimmerVariants}
        animate="animate"
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent"
        style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
      />
      
      {/* Icon and title */}
      <div className="flex items-center gap-3 mb-4">
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="p-2 bg-purple-500/20 rounded-lg"
        >
          <div className="w-5 h-5 bg-slate-200 dark:bg-slate-600/50 rounded" />
        </motion.div>
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-6 w-32 bg-slate-200 dark:bg-slate-600/50 rounded"
        />
      </div>
      
      {/* Description lines */}
      <div className="space-y-2 mb-4">
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-4 w-full bg-slate-200/70 dark:bg-slate-700/40 rounded"
        />
        <motion.div
          variants={pulseVariants}
          animate="animate"
          className="h-4 w-3/4 bg-slate-200/70 dark:bg-slate-700/40 rounded"
        />
      </div>
      
      {/* Button */}
      <motion.div
        variants={pulseVariants}
        animate="animate"
        className="h-10 w-full bg-slate-200 dark:bg-slate-600/50 rounded-lg"
      />
    </motion.div>
  );
}

export function IntegrationsSkeleton({ className = '', cardCount = 3 }: IntegrationsSkeletonProps) {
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
        className="bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 rounded-xl p-6 border border-slate-200/50 dark:border-slate-700/50 shadow-xl relative overflow-hidden"
      >
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent"
          style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
        />
        
        <div className="flex items-center gap-3 mb-2">
          <motion.div
            variants={pulseVariants}
            animate="animate"
            className="p-2 bg-purple-500/20 rounded-lg"
          >
            <Plug className="w-6 h-6 text-purple-400" />
          </motion.div>
          <div className="space-y-2">
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="h-8 w-40 bg-slate-200 dark:bg-slate-600/50 rounded"
            />
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="h-4 w-64 bg-slate-200/70 dark:bg-slate-700/40 rounded"
            />
          </div>
        </div>
      </motion.div>

      {/* Tabs */}
      <motion.div
        variants={itemVariants}
        className="flex gap-2 border-b border-slate-200/50 dark:border-slate-700/50"
      >
        <div className="px-4 py-2 border-b-2 border-purple-400">
          <div className="flex items-center gap-2">
            <Plug className="w-4 h-4 text-purple-400" />
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="h-5 w-40 bg-slate-200 dark:bg-slate-600/50 rounded"
            />
          </div>
        </div>
        <div className="px-4 py-2">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-slate-400" />
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="h-5 w-28 bg-slate-200/70 dark:bg-slate-700/40 rounded"
            />
          </div>
        </div>
      </motion.div>

      {/* Integration Cards Grid */}
      <motion.div
        variants={itemVariants}
        className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
      >
        {Array.from({ length: cardCount }).map((_, index) => (
          <SkeletonIntegrationCard key={index} index={index} />
        ))}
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
        <span className="font-medium">Loading integrations...</span>
      </motion.div>
    </motion.div>
  );
}

export default IntegrationsSkeleton;
