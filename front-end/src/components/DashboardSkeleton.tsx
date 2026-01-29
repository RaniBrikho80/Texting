import React from 'react';
import { motion } from 'framer-motion';
import { Phone, Users, Clock, ArrowRightLeft, Activity, Calendar, User, Bell, BarChart3, Building2 } from 'lucide-react';

interface DashboardSkeletonProps {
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

const SkeletonKPITile = ({ icon: Icon, color, delay = 0 }: { 
  icon: React.ComponentType<any>; 
  color: string; 
  delay?: number; 
}) => (
  <motion.div
    variants={itemVariants}
    transition={{ delay }}
    className="bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-200/50 dark:border-slate-700/50 
             p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_4px_16px_rgba(0,0,0,0.1)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_4px_16px_rgba(0,0,0,0.3)]
             relative overflow-hidden"
  >
    {/* Shimmer Effect */}
    <motion.div
      variants={shimmerVariants}
      animate="animate"
      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
               rounded-xl opacity-0 pointer-events-none"
      style={{ transform: 'translateX(-100%) skewX(-45deg)' }}
    />
    
    <div className="relative z-10 flex items-center justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3 mb-3">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className={`w-8 h-8 rounded-lg bg-gradient-to-br ${color} 
                      flex items-center justify-center shadow-lg`}
          >
            <Icon className="w-4 h-4 text-white" />
          </motion.div>
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-3 w-20 bg-slate-200 dark:bg-slate-600/50 rounded"
          />
        </div>
        
        <div className="flex items-baseline gap-2">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-8 w-16 bg-slate-200 dark:bg-slate-600/70 rounded mb-1"
          />
        </div>
      </div>
    </div>
  </motion.div>
);

const SkeletonCard = ({ 
  title, 
  icon: Icon, 
  height = 'h-64', 
  delay = 0,
  children 
}: { 
  title: string; 
  icon: React.ComponentType<any>; 
  height?: string;
  delay?: number;
  children?: React.ReactNode;
}) => (
  <motion.div
    variants={itemVariants}
    transition={{ delay }}
    className={`bg-white/30 dark:bg-slate-800/30 backdrop-blur-xl rounded-xl border border-slate-200/50 dark:border-slate-700/50 
               shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_8px_32px_rgba(0,0,0,0.1)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_8px_32px_rgba(0,0,0,0.3)]
               overflow-hidden relative ${height}`}
  >
    {/* Ambient glow effect */}
    <div className="absolute inset-0 bg-gradient-to-br from-white/5 via-transparent to-transparent 
                  opacity-50 group-hover:opacity-100 transition-opacity duration-300" />
    
    {/* Header */}
    <div className="relative z-10 p-6 border-b border-slate-200/50 dark:border-slate-600/30">
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                         rounded-xl flex items-center justify-center border border-purple-400/30">
              <Icon className="w-5 h-5 text-purple-400" />
            </div>
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 w-32 bg-slate-200 dark:bg-slate-200 dark:bg-slate-600/50 rounded"
            />
          </div>
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-3 w-24 bg-slate-200/70 dark:bg-slate-700/40 rounded"
          />
        </div>
        
        <motion.div 
          variants={pulseVariants}
          animate="animate"
          className="p-2 bg-slate-200 dark:bg-slate-700/50 rounded-lg"
        >
          <div className="w-4 h-4 bg-slate-200 dark:bg-slate-600/50 rounded" />
        </motion.div>
      </div>
    </div>

    {/* Content */}
    <div className="relative z-10 p-6">
      {children || (
        <div className="space-y-4">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-6 bg-slate-200 dark:bg-slate-600/50 rounded-lg w-3/4"
          />
          <div className="space-y-3">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 bg-slate-200/70 dark:bg-slate-700/40 rounded w-full"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 bg-slate-200/70 dark:bg-slate-700/40 rounded w-5/6"
            />
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-4 bg-slate-200/70 dark:bg-slate-700/40 rounded w-2/3"
            />
          </div>
        </div>
      )}
    </div>

    {/* Shimmer effect on hover */}
    <motion.div
      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
               rounded-xl opacity-0 pointer-events-none"
      animate={{
        x: ['-100%', '100%'],
        opacity: [0, 0.6, 0]
      }}
      transition={{
        duration: 2.5,
        repeat: Infinity,
        repeatDelay: 4,
        ease: "easeInOut"
      }}
    />
  </motion.div>
);

export function DashboardSkeleton({ className = "" }: DashboardSkeletonProps) {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={`min-h-screen relative overflow-hidden ${className}`}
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

      {/* Ambient lighting effects */}
      <motion.div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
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
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl"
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

      {/* Sidebar Skeleton - Hidden on mobile, shown on desktop */}
      <motion.div 
        variants={itemVariants}
        className="hidden lg:block fixed top-0 left-0 bottom-0 w-80 z-50 bg-white/80 dark:bg-slate-800/50 backdrop-blur-xl 
                   border-r border-slate-200/50 dark:border-slate-700/50 shadow-[0_8px_32px_rgba(0,0,0,0.1)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
      >
        {/* Sidebar Header */}
        <div className="p-6 border-b border-slate-200/50 dark:border-slate-600/50 bg-slate-50/50 dark:bg-slate-800/30">
          <motion.div 
            variants={pulseVariants}
            animate="animate"
            className="h-20 w-auto bg-slate-200 dark:bg-slate-600/50 rounded-lg mb-4"
          />
          
          <div className="bg-slate-100/50 dark:bg-slate-700/30 rounded-xl p-3 border border-slate-200/50 dark:border-slate-600/50">
            <div className="text-center space-y-2">
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-8 w-8 bg-slate-200 dark:bg-slate-600/50 rounded-lg mx-auto"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-4 w-24 bg-slate-200 dark:bg-slate-600/50 rounded mx-auto"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-3 w-20 bg-slate-200 dark:bg-slate-600/50 rounded mx-auto"
              />
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <div className="p-3 space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <motion.div
              key={i}
              variants={itemVariants}
              transition={{ delay: i * 0.05 }}
              className="flex items-center gap-4 px-6 py-3 rounded-xl bg-slate-100/50 dark:bg-slate-700/30 
                       border border-slate-200/50 dark:border-slate-600/30 relative overflow-hidden"
            >
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="w-9 h-9 bg-slate-200 dark:bg-slate-600/50 rounded-lg"
              />
              <div className="flex-1 space-y-1">
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="h-4 bg-slate-200 dark:bg-slate-600/50 rounded w-3/4"
                />
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="h-3 bg-slate-200/70 dark:bg-slate-700/40 rounded w-1/2"
                />
              </div>
            </motion.div>
          ))}
        </div>

        {/* Footer Actions */}
        <div className="absolute bottom-0 left-0 right-0 p-3 border-t border-slate-200/50 dark:border-slate-600/50 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <motion.div
              key={i}
              variants={pulseVariants}
              animate="animate"
              className="h-11 bg-slate-200 dark:bg-slate-700/50 rounded-xl border border-slate-200/50 dark:border-slate-600/50"
            />
          ))}
        </div>
      </motion.div>

      {/* Main Content - Responsive margins and padding */}
      <div className="ml-0 lg:ml-80 p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 relative z-10">
        {/* Welcome Header Skeleton */}
        <motion.div 
          variants={itemVariants}
          className="pt-4 sm:pt-6 lg:pt-8 mb-4 sm:mb-6 lg:mb-8"
        >
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="space-y-3 flex-1 min-w-0">
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-8 sm:h-10 lg:h-12 w-full max-w-xs lg:max-w-md bg-gradient-to-r from-slate-600/50 to-slate-700/50 rounded-lg"
              />
            </div>
            
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-9 sm:h-10 w-28 sm:w-32 bg-slate-200 dark:bg-slate-700/50 rounded-lg sm:rounded-xl border border-slate-200/50 dark:border-slate-600/50"
            />
          </div>
        </motion.div>

        {/* KPI Tiles Row - Responsive grid */}
        <motion.div 
          variants={itemVariants}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        >
          <SkeletonKPITile icon={Phone} color="from-emerald-500 to-emerald-600" delay={0} />
          <SkeletonKPITile icon={Users} color="from-emerald-500 to-emerald-600" delay={0.1} />
          <SkeletonKPITile icon={Clock} color="from-blue-500 to-blue-600" delay={0.2} />
          <SkeletonKPITile icon={ArrowRightLeft} color="from-blue-500 to-blue-600" delay={0.3} />
        </motion.div>

        {/* Second Row: User Activity + Today's Schedule + Recent Leads - Responsive grid */}
        <motion.div 
          variants={itemVariants}
          className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4"
        >
          {/* User Activity - Full width on mobile, 4 columns on desktop */}
          <div className="lg:col-span-4">
            <SkeletonCard title="User Activity" icon={Activity} delay={0.4}>
              <div className="flex justify-center mb-6">
                <div className="relative w-24 h-24">
                  <motion.div
                    variants={pulseVariants}
                    animate="animate"
                    className="w-24 h-24 rounded-full bg-slate-200 dark:bg-slate-600/50 border-4 border-slate-700/50"
                  />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <motion.div 
                      variants={pulseVariants}
                      animate="animate"
                      className="text-center"
                    >
                      <div className="h-6 w-8 bg-slate-200 dark:bg-slate-600/70 rounded mx-auto mb-1" />
                      <div className="h-3 w-12 bg-slate-200 dark:bg-slate-700/50 rounded" />
                    </motion.div>
                  </div>
                </div>
              </div>
              
              <div className="grid grid-cols-3 gap-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="text-center">
                    <div className="flex items-center justify-center gap-2 mb-2">
                      <motion.div 
                        variants={pulseVariants}
                        animate="animate"
                        className="w-4 h-4 bg-slate-200 dark:bg-slate-600/50 rounded"
                      />
                      <motion.div 
                        variants={pulseVariants}
                        animate="animate"
                        className="h-3 w-12 bg-slate-200/70 dark:bg-slate-700/40 rounded"
                      />
                    </div>
                    <motion.div 
                      variants={pulseVariants}
                      animate="animate"
                      className="h-6 w-8 bg-slate-200 dark:bg-slate-600/70 rounded mx-auto mb-1"
                    />
                  </div>
                ))}
              </div>
            </SkeletonCard>
          </div>
          
          {/* Today's Schedule - Full width on mobile, 4 columns on desktop */}
          <div className="lg:col-span-4">
            <SkeletonCard title="Today's Schedule" icon={Calendar} delay={0.5}>
              <div className="text-center py-8">
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="w-12 h-12 bg-slate-200 dark:bg-slate-600/50 rounded-xl mx-auto mb-4"
                />
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="h-5 w-40 bg-slate-200 dark:bg-slate-600/50 rounded mx-auto mb-2"
                />
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="h-4 w-32 bg-slate-200/70 dark:bg-slate-700/40 rounded mx-auto mb-4"
                />
                <motion.div 
                  variants={pulseVariants}
                  animate="animate"
                  className="h-9 w-36 bg-blue-600/50 rounded-lg mx-auto"
                />
              </div>
            </SkeletonCard>
          </div>
          
          {/* Recent Leads - Full width on mobile, 4 columns on desktop */}
          <div className="lg:col-span-4">
            <SkeletonCard title="Recent Leads" icon={User} delay={0.6}>
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <motion.div
                    key={i}
                    variants={itemVariants}
                    transition={{ delay: 0.1 * i + 0.7 }}
                    className="p-3 rounded-lg bg-slate-100/50 dark:bg-slate-700/30 border border-slate-200/50 dark:border-slate-600/30"
                  >
                    <div className="flex items-center gap-3">
                      <motion.div 
                        variants={pulseVariants}
                        animate="animate"
                        className="w-8 h-8 bg-slate-200 dark:bg-slate-600/50 rounded-lg"
                      />
                      <div className="flex-1 space-y-2">
                        <motion.div 
                          variants={pulseVariants}
                          animate="animate"
                          className="h-4 bg-slate-200 dark:bg-slate-600/50 rounded w-3/4"
                        />
                        <motion.div 
                          variants={pulseVariants}
                          animate="animate"
                          className="h-3 bg-slate-200/70 dark:bg-slate-700/40 rounded w-1/2"
                        />
                      </div>
                      <motion.div 
                        variants={pulseVariants}
                        animate="animate"
                        className="w-16 h-6 bg-slate-200 dark:bg-slate-600/50 rounded-full"
                      />
                    </div>
                  </motion.div>
                ))}
              </div>
            </SkeletonCard>
          </div>
        </motion.div>

        {/* Third Row: Notifications + Quality Metrics - Responsive grid */}
        <motion.div 
          variants={itemVariants}
          className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4"
        >
          {/* Notifications - Full width on mobile, 6 columns on desktop */}
          <div className="lg:col-span-6">
            <SkeletonCard title="Notifications" icon={Bell} delay={0.8}>
              <div className="space-y-3 max-h-96">
                {Array.from({ length: 4 }).map((_, i) => (
                  <motion.div
                    key={i}
                    variants={itemVariants}
                    transition={{ delay: 0.1 * i + 0.9 }}
                    className="p-4 rounded-lg border bg-slate-100/50 dark:bg-slate-700/30 border-slate-200/50 dark:border-slate-600/50"
                  >
                    <div className="flex items-start gap-3">
                      <motion.div 
                        variants={pulseVariants}
                        animate="animate"
                        className="w-8 h-8 bg-slate-200 dark:bg-slate-600/50 rounded-lg flex-shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-2">
                        <motion.div 
                          variants={pulseVariants}
                          animate="animate"
                          className="h-4 bg-slate-200 dark:bg-slate-600/50 rounded w-3/4"
                        />
                        <motion.div 
                          variants={pulseVariants}
                          animate="animate"
                          className="h-3 bg-slate-200/70 dark:bg-slate-700/40 rounded w-full"
                        />
                        <div className="flex items-center gap-2 mt-3">
                          <motion.div 
                            variants={pulseVariants}
                            animate="animate"
                            className="h-3 w-16 bg-slate-200/70 dark:bg-slate-700/40 rounded"
                          />
                          <motion.div 
                            variants={pulseVariants}
                            animate="animate"
                            className="h-5 w-12 bg-slate-200 dark:bg-slate-600/50 rounded-full"
                          />
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </SkeletonCard>
          </div>
          
          {/* Quality Metrics - Full width on mobile, 6 columns on desktop */}
          <div className="lg:col-span-6">
            <SkeletonCard title="Quality Metrics" icon={BarChart3} delay={0.9}>
              <div className="space-y-6">
                {/* Metric Selector */}
                <div className="flex items-center gap-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <motion.div
                      key={i}
                      variants={pulseVariants}
                      animate="animate"
                      className={`flex-1 p-3 rounded-lg border transition-all duration-200
                               ${i === 0 
                                 ? 'bg-slate-200 dark:bg-slate-700/50 border-slate-500/50' 
                                 : 'bg-slate-800/30 border-slate-700/30'
                               }`}
                    >
                      <div className="text-center space-y-2">
                        <div className="h-3 bg-slate-200 dark:bg-slate-600/50 rounded w-8 mx-auto" />
                        <div className="h-5 bg-slate-200 dark:bg-slate-600/70 rounded w-12 mx-auto" />
                      </div>
                    </motion.div>
                  ))}
                </div>
                
                {/* Chart Area */}
                <div className="relative h-16 w-full">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="absolute inset-0 bg-slate-200 dark:bg-slate-600/50 rounded-lg"
                  />
                  
                  {/* Simulated chart line */}
                  <div className="absolute inset-0 overflow-hidden rounded-lg">
                    <motion.div
                      className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-blue-500/30 to-transparent"
                      animate={{
                        opacity: [0.3, 0.6, 0.3]
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: "easeInOut"
                      }}
                    />
                  </div>
                </div>
                
                {/* Summary Stats */}
                <div className="grid grid-cols-3 gap-4 pt-2 border-t border-slate-200/50 dark:border-slate-600/30">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="text-center">
                      <motion.div 
                        variants={pulseVariants}
                        animate="animate"
                        className="h-3 w-12 bg-slate-200/70 dark:bg-slate-700/40 rounded mx-auto mb-1"
                      />
                      <motion.div 
                        variants={pulseVariants}
                        animate="animate"
                        className="h-4 w-8 bg-slate-200 dark:bg-slate-600/50 rounded mx-auto"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </SkeletonCard>
          </div>
        </motion.div>

        {/* Call Handling Section */}
        <motion.div 
          variants={itemVariants}
          className="space-y-6"
        >
          {/* Section Header */}
          <div className="flex items-center justify-between">
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-8 w-48 bg-slate-200 dark:bg-slate-600/50 rounded-lg"
            />
            
            <motion.div 
              variants={pulseVariants}
              animate="animate"
              className="h-11 w-32 bg-slate-200 dark:bg-slate-700/50 rounded-xl border border-slate-200/50 dark:border-slate-600/50"
            />
          </div>

          {/* Call Management Cards Grid - Responsive */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
            {/* Phone Status - Full width on mobile, 4 columns on desktop */}
            <div className="lg:col-span-4">
              <SkeletonCard title="Phone Status" icon={Phone} height="h-80" delay={1.1}>
                <div className="space-y-4">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-10 bg-slate-200 dark:bg-slate-600/50 rounded-lg"
                  />
                  
                  <div className="mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-600/50">
                    <div className="grid grid-cols-1 gap-3">
                      {Array.from({ length: 2 }).map((_, i) => (
                        <div key={i}>
                          <motion.div 
                            variants={pulseVariants}
                            animate="animate"
                            className="h-3 w-16 bg-slate-200/70 dark:bg-slate-700/40 rounded mb-2"
                          />
                          <motion.div 
                            variants={pulseVariants}
                            animate="animate"
                            className="h-8 bg-slate-200 dark:bg-slate-700/50 rounded-lg border border-slate-200/50 dark:border-slate-600/50"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </SkeletonCard>
            </div>
            
            {/* Active Calls - Full width on mobile, 4 columns on desktop */}
            <div className="lg:col-span-4">
              <SkeletonCard title="Active Calls" icon={Phone} height="h-80" delay={1.2}>
                <div className="text-center py-8">
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="w-16 h-16 bg-slate-200 dark:bg-slate-600/50 rounded-2xl mx-auto mb-4"
                  />
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-5 w-32 bg-slate-200 dark:bg-slate-600/50 rounded mx-auto mb-2"
                  />
                  <motion.div 
                    variants={pulseVariants}
                    animate="animate"
                    className="h-4 w-40 bg-slate-200/70 dark:bg-slate-700/40 rounded mx-auto"
                  />
                </div>
                
                {/* Action buttons */}
                <div className="flex items-center gap-2 pt-4 border-t border-slate-200/50 dark:border-slate-600/50">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <motion.div 
                      key={i}
                      variants={pulseVariants}
                      animate="animate"
                      className="flex-1 h-8 bg-slate-200 dark:bg-slate-700/50 rounded-lg border border-slate-200/50 dark:border-slate-600/50"
                    />
                  ))}
                </div>
              </SkeletonCard>
            </div>
            
            {/* Transfer History - Full width on mobile, 4 columns on desktop */}
            <div className="lg:col-span-4">
              <SkeletonCard title="Transfer History" icon={ArrowRightLeft} height="h-80" delay={1.3}>
                <div className="space-y-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <motion.div
                      key={i}
                      variants={itemVariants}
                      transition={{ delay: 0.1 * i + 1.4 }}
                      className="bg-slate-100/50 dark:bg-slate-700/30 rounded-lg border border-slate-200/50 dark:border-slate-600/30 p-4"
                    >
                      <div className="flex items-center gap-3">
                        <motion.div 
                          variants={pulseVariants}
                          animate="animate"
                          className="w-10 h-10 bg-slate-200 dark:bg-slate-600/50 rounded-lg"
                        />
                        <div className="flex-1 space-y-2">
                          <motion.div 
                            variants={pulseVariants}
                            animate="animate"
                            className="h-4 bg-slate-200 dark:bg-slate-600/50 rounded w-3/4"
                          />
                          <motion.div 
                            variants={pulseVariants}
                            animate="animate"
                            className="h-3 bg-slate-200/70 dark:bg-slate-700/40 rounded w-1/2"
                          />
                        </div>
                        <motion.div 
                          variants={pulseVariants}
                          animate="animate"
                          className="w-16 h-6 bg-slate-200 dark:bg-slate-600/50 rounded"
                        />
                      </div>
                    </motion.div>
                  ))}
                </div>
              </SkeletonCard>
            </div>
          </div>
        </motion.div>

        {/* Loading Status Indicator */}
        <motion.div
          variants={itemVariants}
          transition={{ delay: 1.5 }}
          className="fixed bottom-8 right-8 bg-white/90 dark:bg-slate-800/90 backdrop-blur-xl border border-slate-200/50 dark:border-slate-700/50 
                   rounded-2xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.4)]"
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
                className="h-4 w-32 bg-slate-200 dark:bg-slate-600/50 rounded mb-1"
              />
              <motion.div 
                variants={pulseVariants}
                animate="animate"
                className="h-3 w-24 bg-slate-200/70 dark:bg-slate-700/40 rounded"
              />
            </div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}