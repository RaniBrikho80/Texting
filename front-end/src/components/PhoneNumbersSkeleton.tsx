import { motion } from 'framer-motion';
import { Phone, MapPin, DollarSign, TrendingUp, Search, Filter, MoreVertical } from 'lucide-react';

interface PhoneNumbersSkeletonProps {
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
      className="bg-white/30 dark:bg-slate-800/30 backdrop-blur-xl border-b border-slate-200/50 dark:border-slate-700/30 
               hover:bg-slate-100/50 dark:bg-slate-700/30 transition-all duration-300 relative overflow-hidden"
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
      
      {/* Phone Number */}
      <td className="px-8 py-6">
        <div className="flex items-center gap-4">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="w-12 h-12 rounded-xl bg-slate-200 dark:bg-slate-600/50 flex items-center justify-center"
          >
            <Phone className="w-6 h-6 text-slate-400" />
          </motion.div>
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-5 w-32 bg-slate-200 dark:bg-slate-600/50 rounded"
          />
        </div>
      </td>
      
      {/* Area Code */}
      <td className="px-8 py-6">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-slate-400" />
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-4 w-12 bg-slate-200 dark:bg-slate-600/50 rounded"
          />
        </div>
      </td>
      
      {/* Type */}
      <td className="px-8 py-6">
        <motion.div 
          variants={pulseVariants}
          animate="animate"
          className="inline-flex items-center px-3 py-1.5 rounded-full bg-slate-200 dark:bg-slate-600/50 border border-slate-500/50"
        >
          <div className="w-16 h-4 bg-slate-200/70 dark:bg-slate-700/40 rounded" />
        </motion.div>
      </td>
      
      {/* Monthly Cost */}
      <td className="px-8 py-6">
        <div className="flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-slate-400" />
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-4 w-16 bg-slate-200 dark:bg-slate-600/50 rounded"
          />
        </div>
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
      
      {/* Actions */}
      <td className="px-8 py-6">
        <motion.div 
          variants={pulseVariants}
          animate="animate"
          className="w-8 h-8 bg-slate-200 dark:bg-slate-600/50 rounded-lg"
        />
      </td>
    </motion.tr>
  );
}

export default function PhoneNumbersSkeleton({ className = "", rowCount = 6 }: PhoneNumbersSkeletonProps) {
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
        className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 rounded-3xl p-8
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
              className="w-20 h-20 bg-gradient-to-r from-purple-500/20 to-indigo-500/20 rounded-3xl 
                       flex items-center justify-center border border-purple-500/30"
            >
              <Phone className="w-10 h-10 text-purple-400" />
            </motion.div>
            <div>
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-8 w-48 bg-slate-200 dark:bg-slate-600/50 rounded mb-2"
              />
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-11 w-44 bg-gradient-to-r from-blue-500/20 to-indigo-500/20 
                       rounded-xl border border-blue-500/30"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-11 w-32 bg-slate-200 dark:bg-slate-700/50 rounded-xl border border-slate-200/50 dark:border-slate-600/50"
            />
          </div>
        </div>

        {/* Stats Grid Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {Array.from({ length: 2 }).map((_, i) => (
            <motion.div
              key={i}
              variants={itemVariants}
              transition={{ delay: i * 0.1 }}
              className="bg-gradient-to-br from-slate-700/30 to-slate-800/30 backdrop-blur-sm 
                       rounded-2xl p-6 border border-slate-200/50 dark:border-slate-600/50 relative overflow-hidden"
            >
              <motion.div
                variants={shimmerVariants}
                animate="animate"
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent rounded-2xl"
              />
              
              <div className="relative z-10">
                <div className="flex items-center gap-4 mb-4">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="w-12 h-12 bg-slate-200 dark:bg-slate-600/50 rounded-xl"
                  />
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-32 bg-slate-200 dark:bg-slate-600/50 rounded"
                  />
                  <TrendingUp className="w-4 h-4 text-slate-400 ml-auto" />
                </div>
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="h-10 w-20 bg-slate-200 dark:bg-slate-600/50 rounded mb-2"
                />
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="h-4 w-32 bg-slate-200/70 dark:bg-slate-700/40 rounded"
                />
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Search and Filters Skeleton */}
      <motion.div 
        variants={itemVariants}
        className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 rounded-2xl p-6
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
              className="h-11 w-full bg-slate-200 dark:bg-slate-700/50 rounded-xl border border-slate-200/50 dark:border-slate-600/50"
            />
          </div>
          
          <motion.div
            variants={pulseVariants}
            animate="animate"
            className="h-10 w-24 bg-slate-200 dark:bg-slate-700/50 rounded-lg border border-slate-200/50 dark:border-slate-600/50 
                     flex items-center justify-center gap-2"
          >
            <Filter className="w-4 h-4 text-slate-400" />
          </motion.div>
        </div>
      </motion.div>

      {/* Table Skeleton */}
      <motion.div 
        variants={itemVariants}
        className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 rounded-3xl overflow-hidden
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
            <thead className="bg-slate-100/50 dark:bg-slate-700/30 border-b border-slate-200/50 dark:border-slate-600/50">
              <tr>
                {[
                  { icon: Phone, width: 'w-24', label: 'Phone Number' },
                  { icon: MapPin, width: 'w-20', label: 'Area Code' },
                  { icon: Phone, width: 'w-16', label: 'Type' },
                  { icon: DollarSign, width: 'w-24', label: 'Monthly Cost' },
                  { icon: TrendingUp, width: 'w-16', label: 'Status' },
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
                          className={`h-4 bg-slate-200 dark:bg-slate-600/50 rounded ${header.width}`}
                        />
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200/50 dark:divide-slate-600/30">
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
        className="fixed bottom-8 right-8 bg-gradient-to-r from-purple-500/10 to-indigo-500/10 
                 backdrop-blur-xl border border-purple-500/30 
                 rounded-2xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.4)] z-50"
      >
        <div className="flex items-center gap-4">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            className="w-8 h-8 border-2 border-purple-400 border-t-transparent rounded-full"
          />
          <div>
            <div className="text-purple-200 font-medium mb-1">Loading Phone Numbers</div>
            <div className="text-xs text-purple-300/70">Fetching your inventory...</div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
