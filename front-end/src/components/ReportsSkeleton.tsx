import { motion, AnimatePresence } from 'framer-motion';
import { BarChart3, Phone, Activity, Clock, TrendingUp, Zap, Building2 } from 'lucide-react';

interface ReportsSkeletonProps {
  className?: string;
}

const pulseVariants = {
  animate: {
    opacity: [0.4, 0.7, 0.4],
    transition: {
      duration: 1.5,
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
      duration: 0.4,
      staggerChildren: 0.08
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 12, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.4,
      ease: [0.22, 1, 0.36, 1]
    }
  }
};

export function ReportsSkeleton({ className = '' }: ReportsSkeletonProps) {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={`space-y-4 sm:space-y-6 lg:space-y-8 ${className}`}
    >
      {/* Header Section - Matches System Analytics */}
      <motion.div
        variants={itemVariants}
        className="bg-white/50 dark:bg-slate-800/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 p-6 relative overflow-hidden"
      >
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent pointer-events-none"
          style={{ transform: 'translateX(-100%) skewX(-15deg)' }}
        />
        
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 sm:mb-6 lg:mb-8 gap-3 sm:gap-4">
          {/* Left side - Icon + Title */}
          <div className="flex items-center gap-3 sm:gap-4 lg:gap-6">
            <motion.div
              variants={pulseVariants}
              animate="animate"
              className="w-12 h-12 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center flex-shrink-0"
            >
              <BarChart3 className="w-6 h-6 text-white/40" />
            </motion.div>
            <div className="min-w-0">
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-9 w-56 bg-slate-200 dark:bg-slate-600/40 rounded"
              />
            </div>
          </div>
          
          {/* Right side - Live Data + Dropdown + Refresh */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 lg:gap-4 w-full sm:w-auto">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-slate-200 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg h-9 w-24"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="flex-1 sm:flex-initial h-10 w-full sm:w-32 bg-slate-200 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-10 w-28 bg-slate-200 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg"
            />
          </div>
        </div>

        {/* KPI Stats Cards - 3 Cards (matching System Analytics) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
          {[Phone, Activity, Clock].map((Icon, index) => (
            <motion.div
              key={index}
              variants={itemVariants}
              transition={{ delay: index * 0.05 }}
              className="p-4 bg-white/50 dark:bg-slate-800/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 relative overflow-hidden"
            >
              <motion.div
                variants={shimmerVariants}
                animate="animate"
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent pointer-events-none"
                style={{ transform: 'translateX(-100%) skewX(-15deg)' }}
              />
              
              <div className="flex items-center gap-3">
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="w-10 h-10 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center flex-shrink-0"
                >
                  <Icon className="w-5 h-5 text-slate-400/40" />
                </motion.div>
                <div className="min-w-0 space-y-2 flex-1">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-24 bg-slate-200 dark:bg-slate-600/40 rounded"
                  />
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-6 w-16 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Charts Row - 2 Charts Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 lg:gap-6">
        {[
          { icon: TrendingUp, title: 'Call Completion Rate' },
          { icon: Zap, title: 'Daily Activity' }
        ].map((chart, index) => (
          <motion.div
            key={index}
            variants={itemVariants}
            transition={{ delay: index * 0.1 }}
            className="bg-white/50 dark:bg-slate-800/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 p-6 relative overflow-hidden"
          >
            <motion.div
              variants={shimmerVariants}
              animate="animate"
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent pointer-events-none"
              style={{ transform: 'translateX(-100%) skewX(-15deg)' }}
            />
            
            {/* Chart Header */}
            <div className="flex items-center gap-3 mb-4">
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="w-10 h-10 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center"
              >
                <chart.icon className="w-5 h-5 text-slate-400/40" />
              </motion.div>
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-6 w-48 bg-slate-200 dark:bg-slate-600/40 rounded"
              />
            </div>

            {/* Chart Placeholder */}
            <div className="h-48 sm:h-64 lg:h-80 relative">
              <motion.div
                variants={pulseVariants}
                animate="animate"
                className="absolute inset-0 bg-slate-100/50 dark:bg-slate-700/20 rounded-xl flex items-center justify-center"
              >
                <BarChart3 className="w-16 h-16 text-slate-500/30" />
              </motion.div>
            </div>

            {/* Empty State Message (matches actual component) */}
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="mt-4 text-center"
            >
              <div className="h-4 w-48 bg-slate-200/70 dark:bg-slate-600/30 rounded mx-auto" />
            </motion.div>
          </motion.div>
        ))}
      </div>

      {/* System Health Status Card - Centered */}
      <div className="flex justify-center">
        <motion.div
          variants={itemVariants}
          className="bg-white/50 dark:bg-slate-800/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 p-6 w-full max-w-md relative overflow-hidden"
        >
          <motion.div
            variants={shimmerVariants}
            animate="animate"
            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent pointer-events-none"
            style={{ transform: 'translateX(-100%) skewX(-15deg)' }}
          />
          
          <div className="flex items-center gap-4 mb-4">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="w-12 h-12 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center"
            >
              <Building2 className="w-6 h-6 text-slate-400/40" />
            </motion.div>
            <div>
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-5 w-32 bg-slate-200 dark:bg-slate-600/40 rounded mb-2"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-24 bg-slate-200/70 dark:bg-slate-600/30 rounded"
              />
            </div>
          </div>
          
          <div className="mt-4">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-8 w-40 bg-slate-200 dark:bg-slate-600/50 rounded mb-2"
            />
            <div className="flex items-center gap-2">
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="w-3 h-3 rounded-full bg-slate-500/40"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-48 bg-slate-200/70 dark:bg-slate-600/30 rounded"
              />
            </div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
