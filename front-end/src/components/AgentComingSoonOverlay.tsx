import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Lock, X } from 'lucide-react';

interface AgentComingSoonOverlayProps {
  open?: boolean;
  estimatedLaunch?: string;
  onClose?: () => void;
}

export function AgentComingSoonOverlay({ 
  open = true, 
  estimatedLaunch = 'Q1 2025',
  onClose
}: AgentComingSoonOverlayProps) {
  const [isMinimized, setIsMinimized] = useState(false);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Very subtle full-screen overlay - just a hint of tint */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 bg-slate-900/10 backdrop-blur-[2px] pointer-events-none z-30"
          />
          
          {/* Small floating banner in top-right corner */}
          {!isMinimized ? (
            <motion.div
              initial={{ opacity: 0, y: -20, x: 20 }}
              animate={{ opacity: 1, y: 0, x: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ 
                type: "spring",
                stiffness: 300,
                damping: 25
              }}
              className="absolute top-4 right-4 z-40 pointer-events-auto"
            >
              <div className="relative">
                {/* Subtle glow effect */}
                <div className="absolute inset-0 bg-gradient-to-r from-purple-500/20 to-pink-500/20 blur-xl rounded-2xl" />
                
                {/* Main banner */}
                <div className="relative bg-slate-800/90 backdrop-blur-xl border border-purple-500/20 rounded-2xl p-4 pr-10 shadow-2xl max-w-sm">
                  {/* Close/Minimize button */}
                  <button
                    onClick={() => setIsMinimized(true)}
                    className="absolute top-3 right-3 p-1 text-slate-400 hover:text-white transition-colors"
                    aria-label="Minimize banner"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  
                  <div className="flex items-start gap-3">
                    {/* Icon */}
                    <motion.div
                      className="flex-shrink-0 w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-xl flex items-center justify-center shadow-lg"
                      animate={{
                        rotate: [0, 5, -5, 0],
                      }}
                      transition={{
                        duration: 4,
                        repeat: Infinity,
                        ease: "easeInOut"
                      }}
                    >
                      <Lock className="w-5 h-5 text-white" />
                    </motion.div>
                    
                    {/* Content */}
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-sm font-semibold text-white">Coming Soon</h3>
                        <motion.div
                          animate={{
                            scale: [1, 1.2, 1],
                            opacity: [0.5, 1, 0.5],
                          }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: "easeInOut"
                          }}
                        >
                          <Sparkles className="w-3 h-3 text-purple-400" />
                        </motion.div>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        The World's Best AI Assistant is being perfected. Launch: {estimatedLaunch}
                      </p>
                    </div>
                  </div>
                  
                  {/* Animated bottom accent - very subtle */}
                  <motion.div
                    className="absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-purple-500 via-pink-500 to-purple-500 rounded-b-2xl opacity-50"
                    animate={{
                      backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'],
                    }}
                    transition={{
                      duration: 3,
                      repeat: Infinity,
                      ease: "linear"
                    }}
                    style={{
                      backgroundSize: '200% 100%',
                    }}
                  />
                </div>
              </div>
            </motion.div>
          ) : (
            /* Minimized state - tiny floating badge */
            <motion.button
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setIsMinimized(false)}
              className="absolute top-4 right-4 z-40 pointer-events-auto"
              aria-label="Show coming soon banner"
            >
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-purple-500 to-pink-500 blur-md opacity-50" />
                <div className="relative w-12 h-12 bg-gradient-to-br from-purple-500 to-pink-500 rounded-xl flex items-center justify-center shadow-lg border border-white/10">
                  <Lock className="w-6 h-6 text-white" />
                </div>
                {/* Pulsing dot indicator */}
                <motion.div
                  className="absolute -top-1 -right-1 w-3 h-3 bg-yellow-400 rounded-full border-2 border-slate-800"
                  animate={{
                    scale: [1, 1.2, 1],
                  }}
                  transition={{
                    duration: 1.5,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                />
              </div>
            </motion.button>
          )}
        </>
      )}
    </AnimatePresence>
  );
}