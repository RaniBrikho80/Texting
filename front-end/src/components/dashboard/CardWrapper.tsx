import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MoreVertical, RefreshCcw, Eye, Settings, AlertCircle, Loader2 } from 'lucide-react';
import { DashboardCardProps } from '../../types';

export function CardWrapper({
  title,
  subtitle,
  className = '',
  loading = false,
  error = null,
  onRefresh,
  onViewDetails,
  onConfigure,
  children
}: DashboardCardProps) {
  const [showMenu, setShowMenu] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    if (onRefresh && !isRefreshing) {
      setIsRefreshing(true);
      await onRefresh();
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  const cardVariants = {
    initial: { opacity: 0, y: 20, scale: 0.95 },
    animate: { 
      opacity: 1, 
      y: 0, 
      scale: 1,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    },
    hover: {
      y: -2,
      transition: { duration: 0.2, ease: "easeOut" }
    }
  };

  const skeletonVariants = {
    animate: {
      opacity: [0.3, 0.7, 0.3],
      transition: {
        duration: 1.2,
        repeat: Infinity,
        ease: "easeInOut"
      }
    }
  };

  return (
    <motion.div
      variants={cardVariants}
      initial="initial"
      animate="animate"
      whileHover="hover"
      className={`relative bg-slate-800/30 backdrop-blur-xl rounded-xl border border-slate-700/50 
                shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_8px_32px_rgba(0,0,0,0.3)]
                hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.15),_0_12px_40px_rgba(0,0,0,0.4)]
                hover:border-slate-600/50 transition-all duration-300 overflow-hidden ${className}`}
    >
      {/* Ambient glow effect */}
      <div className="absolute inset-0 bg-gradient-to-br from-white/5 via-transparent to-transparent 
                    opacity-0 hover:opacity-100 transition-opacity duration-300" />
      
      {/* Card Header */}
      <div className="relative z-10 p-6 border-b border-slate-600/30">
        <div className="flex items-start justify-between">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-white tracking-tight leading-tight">
              {title}
            </h3>
            {subtitle && (
              <p className="text-sm text-slate-400 mt-1 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          
          {/* Kebab Menu */}
          <div className="relative ml-4">
            <motion.button
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700/50 
                       transition-all duration-200"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <MoreVertical className="w-4 h-4" />
            </motion.button>
            
            <AnimatePresence>
              {showMenu && (
                <motion.div
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  className="absolute right-0 top-full mt-2 bg-slate-800/95 backdrop-blur-xl 
                           border border-slate-700/50 rounded-xl shadow-2xl py-2 min-w-[160px] z-50"
                  onMouseLeave={() => setShowMenu(false)}
                >
                  {onRefresh && (
                    <motion.button
                      onClick={handleRefresh}
                      disabled={isRefreshing}
                      className="w-full text-left px-4 py-2 text-slate-300 hover:text-white 
                               hover:bg-slate-700/50 transition-colors flex items-center gap-3
                               disabled:opacity-50"
                      whileHover={{ x: 4 }}
                    >
                      <RefreshCcw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                      Refresh
                    </motion.button>
                  )}
                  {onViewDetails && (
                    <motion.button
                      onClick={onViewDetails}
                      className="w-full text-left px-4 py-2 text-slate-300 hover:text-white 
                               hover:bg-slate-700/50 transition-colors flex items-center gap-3"
                      whileHover={{ x: 4 }}
                    >
                      <Eye className="w-4 h-4" />
                      View Details
                    </motion.button>
                  )}
                  {onConfigure && (
                    <motion.button
                      onClick={onConfigure}
                      className="w-full text-left px-4 py-2 text-slate-300 hover:text-white 
                               hover:bg-slate-700/50 transition-colors flex items-center gap-3"
                      whileHover={{ x: 4 }}
                    >
                      <Settings className="w-4 h-4" />
                      Configure
                    </motion.button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Card Content */}
      <div className="relative z-10 p-6">
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {/* Loading skeleton */}
              <motion.div variants={skeletonVariants} animate="animate">
                <div className="h-8 bg-slate-700/50 rounded-lg mb-4" />
                <div className="space-y-3">
                  <div className="h-4 bg-slate-700/30 rounded w-3/4" />
                  <div className="h-4 bg-slate-700/30 rounded w-1/2" />
                  <div className="h-4 bg-slate-700/30 rounded w-5/6" />
                </div>
              </motion.div>
            </motion.div>
          ) : error ? (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="text-center py-8"
            >
              <div className="w-12 h-12 bg-red-100 dark:bg-red-500/20 rounded-xl flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
              </div>
              <p className="text-red-600 dark:text-red-300 text-sm mb-4">{error}</p>
              {onRefresh && (
                <motion.button
                  onClick={handleRefresh}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="px-4 py-2 bg-red-100 hover:bg-red-200 dark:bg-red-500/20 dark:hover:bg-red-500/30 text-red-600 dark:text-red-300 
                           rounded-lg transition-colors text-sm font-medium"
                >
                  Retry
                </motion.button>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="content"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Shimmer effect on hover */}
      <motion.div
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                 rounded-xl opacity-0 pointer-events-none"
        animate={{
          x: ['-100%', '100%'],
          opacity: [0, 0.5, 0]
        }}
        transition={{
          duration: 2,
          repeat: Infinity,
          repeatDelay: 4,
          ease: "easeInOut"
        }}
      />
    </motion.div>
  );
}