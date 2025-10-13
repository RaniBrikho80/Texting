import { motion } from 'framer-motion';
import { PieChart, BarChart3, TrendingUp, Activity, Download, Loader2 } from 'lucide-react';

interface ReportsSkeletonProps {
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

export function ReportsSkeleton({ className = '' }: ReportsSkeletonProps) {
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
        className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-6 sm:p-8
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
              <PieChart className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
            </motion.div>
            <div className="space-y-3">
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-8 w-48 bg-slate-600/50 rounded"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-64 bg-slate-700/40 rounded"
              />
            </div>
          </div>
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="w-32 h-10 bg-slate-600/50 rounded-lg"
          />
        </div>
      </motion.div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { icon: Activity, gradient: 'from-blue-500 to-cyan-600' },
          { icon: TrendingUp, gradient: 'from-emerald-500 to-green-600' },
          { icon: BarChart3, gradient: 'from-purple-500 to-pink-600' },
          { icon: PieChart, gradient: 'from-orange-500 to-red-600' }
        ].map((metric, index) => (
          <motion.div
            key={index}
            variants={itemVariants}
            transition={{ delay: index * 0.1 }}
            className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6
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
                className={`w-12 h-12 bg-gradient-to-br ${metric.gradient} rounded-xl flex items-center justify-center`}
              >
                <metric.icon className="w-6 h-6 text-white" />
              </motion.div>
            </div>
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-8 w-20 bg-slate-600/50 rounded mb-2"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 w-28 bg-slate-700/40 rounded"
            />
          </motion.div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2].map((index) => (
          <motion.div
            key={index}
            variants={itemVariants}
            transition={{ delay: index * 0.15 }}
            className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-6
                     shadow-lg relative overflow-hidden"
          >
            <motion.div
              variants={shimmerVariants}
              animate="animate"
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent"
              style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
            />
            
            {/* Chart Header */}
            <div className="flex items-center justify-between mb-6">
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-6 w-40 bg-slate-600/50 rounded"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="w-8 h-8 rounded-lg bg-slate-600/50"
              />
            </div>

            {/* Chart Placeholder */}
            <div className="h-64 relative">
              <motion.div
                variants={pulseVariants}
                animate="animate"
                className="absolute inset-0 bg-slate-700/30 rounded-xl flex items-center justify-center"
              >
                <BarChart3 className="w-16 h-16 text-slate-400" />
              </motion.div>
            </div>

            {/* Chart Legend */}
            <div className="flex items-center justify-center gap-6 mt-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-2">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="w-3 h-3 rounded-full bg-slate-600/50"
                  />
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-3 w-16 bg-slate-600/50 rounded"
                  />
                </div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Data Table */}
      <motion.div
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-6
                   shadow-lg relative overflow-hidden"
      >
        <motion.div
          variants={shimmerVariants}
          animate="animate"
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent"
          style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
        />
        
        <div className="flex items-center justify-between mb-6">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-6 w-48 bg-slate-600/50 rounded"
          />
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="w-32 h-10 bg-slate-600/50 rounded-lg"
          />
        </div>

        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((index) => (
            <div key={index} className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl">
              <div className="flex items-center gap-4 flex-1">
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="h-5 w-32 bg-slate-600/50 rounded"
                />
              </div>
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-5 w-20 bg-slate-600/50 rounded"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-5 w-24 bg-slate-600/50 rounded"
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
        <span className="font-medium">Loading reports...</span>
      </motion.div>
    </motion.div>
  );
}
