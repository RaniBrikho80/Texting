import { motion } from 'framer-motion';
import { CreditCard, DollarSign, TrendingUp, Calendar, Download, Loader2 } from 'lucide-react';

interface BillingSkeletonProps {
  className?: string;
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

export function BillingSkeleton({ className = '' }: BillingSkeletonProps) {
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
              <CreditCard className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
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
        {[
          { icon: DollarSign, gradient: 'from-emerald-500 to-green-600' },
          { icon: TrendingUp, gradient: 'from-blue-500 to-indigo-600' },
          { icon: Calendar, gradient: 'from-purple-500 to-pink-600' }
        ].map((stat, index) => (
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
            
            <div className="flex items-center justify-between mb-4">
              <motion.div
                variants={pulseVariants}
                animate="animate"
                className={`w-12 h-12 bg-gradient-to-br ${stat.gradient} rounded-xl flex items-center justify-center`}
              >
                <stat.icon className="w-6 h-6 text-white" />
              </motion.div>
            </div>
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-8 w-24 bg-slate-200 dark:bg-slate-600/50 rounded mb-2"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 w-32 bg-slate-200/70 dark:bg-slate-700/40 rounded"
            />
          </motion.div>
        ))}
      </div>

      {/* Main Content Area */}
      <motion.div
        variants={itemVariants}
        className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 rounded-3xl p-6 sm:p-8
                   shadow-lg relative overflow-hidden"
      >
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent"
          style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
        />
        
        <div className="space-y-4">
          {[1, 2, 3, 4].map((_, index) => (
            <div key={index} className="flex items-center justify-between p-4 bg-slate-100/50 dark:bg-slate-700/30 rounded-xl">
              <div className="flex items-center gap-4 flex-1">
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="h-5 w-32 bg-slate-200 dark:bg-slate-600/50 rounded"
                />
              </div>
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-5 w-20 bg-slate-200 dark:bg-slate-600/50 rounded"
              />
            </div>
          ))}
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
        <span className="font-medium">Loading billing...</span>
      </motion.div>
    </motion.div>
  );
}
