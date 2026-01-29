import { motion } from 'framer-motion';

// Thread List Skeleton for Conversations Panel
export function ThreadListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <div 
          key={i}
          className="p-4 bg-slate-100/50 dark:bg-slate-800/30 rounded-lg border border-slate-200/50 dark:border-slate-700/40"
        >
          <div className="flex items-start gap-3">
            {/* Avatar skeleton */}
            <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700/40 animate-pulse" />
            
            <div className="flex-1 space-y-2">
              {/* Name/Phone skeleton */}
              <div className="h-4 bg-slate-200 dark:bg-slate-700/40 rounded animate-pulse" style={{ width: `${60 + Math.random() * 25}%` }} />
              
              {/* Message preview skeleton */}
              <div className="h-3 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" style={{ width: `${40 + Math.random() * 40}%` }} />
            </div>

            {/* Time skeleton */}
            <div className="h-3 w-12 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Message Detail Skeleton for Conversation Detail Pane
export function MessageDetailSkeleton() {
  return (
    <div className="h-full flex flex-col">
      {/* Header skeleton */}
      <div className="p-4 border-b border-slate-200/50 dark:border-slate-700/40 bg-slate-100/50 dark:bg-slate-800/30">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-700/40 animate-pulse" />
          <div className="flex-1 space-y-2">
            <div className="h-5 bg-slate-200 dark:bg-slate-700/40 rounded animate-pulse" style={{ width: '40%' }} />
            <div className="h-3 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" style={{ width: '25%' }} />
          </div>
        </div>
      </div>

      {/* Messages skeleton */}
      <div className="flex-1 p-4 space-y-4 overflow-y-auto">
        {Array.from({ length: 4 }).map((_, i) => (
          <div 
            key={i}
            className={`flex ${i % 2 === 0 ? 'justify-start' : 'justify-end'}`}
          >
            <div 
              className={`max-w-md p-3 rounded-lg ${
                i % 2 === 0 
                  ? 'bg-slate-100/60 dark:bg-slate-800/40' 
                  : 'bg-blue-100/40 dark:bg-blue-600/20'
              }`}
            >
              <div className="h-4 bg-slate-200 dark:bg-slate-700/40 rounded animate-pulse mb-2" style={{ width: `${100 + Math.random() * 100}px` }} />
              <div className="h-3 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" style={{ width: '60px' }} />
            </div>
          </div>
        ))}
      </div>

      {/* Input skeleton */}
      <div className="p-4 border-t border-slate-200/50 dark:border-slate-700/40 bg-slate-100/50 dark:bg-slate-800/30">
        <div className="h-10 bg-slate-200 dark:bg-slate-700/40 rounded-lg animate-pulse" />
      </div>
    </div>
  );
}

// Kanban Column Skeleton for Drip Approval Queue
export function KanbanColumnSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: i * 0.1 }}
          className="bg-slate-100/60 dark:bg-slate-800/40 backdrop-blur-sm rounded-lg border border-slate-200/50 dark:border-slate-700/40 p-4"
        >
          {/* Header */}
          <div className="flex items-start justify-between mb-3">
            <div className="flex-1 space-y-2">
              <div className="h-5 bg-slate-200 dark:bg-slate-700/40 rounded animate-pulse" style={{ width: '60%' }} />
              <div className="h-3 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" style={{ width: '40%' }} />
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700/40 animate-pulse" />
          </div>

          {/* Content */}
          <div className="space-y-2">
            <div className="h-3 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" style={{ width: '80%' }} />
            <div className="h-3 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" style={{ width: '65%' }} />
          </div>

          {/* Footer */}
          <div className="mt-4 pt-3 border-t border-slate-200/50 dark:border-slate-700/40 flex items-center justify-between">
            <div className="h-3 w-16 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" />
            <div className="h-6 w-20 bg-slate-200 dark:bg-slate-700/40 rounded animate-pulse" />
          </div>
        </motion.div>
      ))}
    </div>
  );
}

// Campaign Card Skeleton for Drip Campaigns
export function CampaignCardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.1 }}
          className="bg-slate-50/60 dark:bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-200/50 dark:border-slate-700/40 p-6"
        >
          {/* Header with icon and status */}
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-700/40 animate-pulse" />
            <div className="h-6 w-20 bg-slate-200 dark:bg-slate-700/40 rounded-full animate-pulse" />
          </div>

          {/* Title */}
          <div className="h-6 bg-slate-200 dark:bg-slate-700/40 rounded animate-pulse mb-2" style={{ width: '70%' }} />

          {/* Description */}
          <div className="space-y-2 mb-4">
            <div className="h-3 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" />
            <div className="h-3 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" style={{ width: '85%' }} />
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 mb-4 py-4 border-y border-slate-200/50 dark:border-slate-700/40">
            {[1, 2].map((j) => (
              <div key={j} className="space-y-2">
                <div className="h-3 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" style={{ width: '60%' }} />
                <div className="h-5 bg-slate-200 dark:bg-slate-700/40 rounded animate-pulse" style={{ width: '40%' }} />
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <div className="h-9 flex-1 bg-slate-200 dark:bg-slate-700/40 rounded-lg animate-pulse" />
            <div className="h-9 w-9 bg-slate-200 dark:bg-slate-700/40 rounded-lg animate-pulse" />
          </div>
        </motion.div>
      ))}
    </div>
  );
}

// DNC List Row Skeleton
export function DNCListSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <div 
          key={i}
          className="flex items-center gap-4 p-4 bg-slate-100/50 dark:bg-slate-800/30 rounded-lg border border-slate-200/50 dark:border-slate-700/40"
        >
          {/* Checkbox skeleton */}
          <div className="w-5 h-5 bg-slate-200 dark:bg-slate-700/40 rounded animate-pulse" />
          
          {/* Phone number skeleton */}
          <div className="flex-1">
            <div className="h-4 bg-slate-200 dark:bg-slate-700/40 rounded animate-pulse" style={{ width: '150px' }} />
          </div>

          {/* Reason skeleton */}
          <div className="flex-1">
            <div className="h-4 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" style={{ width: `${100 + Math.random() * 100}px` }} />
          </div>

          {/* Date skeleton */}
          <div className="w-32">
            <div className="h-4 bg-slate-200/70 dark:bg-slate-700/30 rounded animate-pulse" />
          </div>

          {/* Action button skeleton */}
          <div className="w-20 h-8 bg-slate-200 dark:bg-slate-700/40 rounded-lg animate-pulse" />
        </div>
      ))}
    </div>
  );
}
