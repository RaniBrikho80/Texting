import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, Sparkles, Bell, Calendar } from 'lucide-react';

interface AgentComingSoonOverlayProps {
  open?: boolean;
  estimatedLaunch?: string;
  onNotify?: (email: string) => Promise<void> | void;
}

export function AgentComingSoonOverlay({ 
  open = true, 
  estimatedLaunch = 'Q1 2025',
  onNotify 
}: AgentComingSoonOverlayProps) {
  const [email, setEmail] = useState('');
  const [notifyLoading, setNotifyLoading] = useState(false);
  const [notifySuccess, setNotifySuccess] = useState(false);

  const handleNotify = async () => {
    if (!email || !onNotify) return;
    
    setNotifyLoading(true);
    try {
      await onNotify(email);
      setNotifySuccess(true);
      setTimeout(() => {
        setNotifySuccess(false);
        setEmail('');
      }, 3000);
    } catch (error) {
      console.error('Notification signup failed:', error);
    } finally {
      setNotifyLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 z-40 pointer-events-auto overflow-hidden"
          role="dialog"
          aria-modal="false"
          aria-labelledby="coming-soon-title"
          aria-describedby="coming-soon-description"
        >
          {/* Semi-transparent overlay with premium blur */}
          <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-xl border-t border-white/10" />

          {/* Animated floating particles */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {Array.from({ length: 12 }).map((_, i) => (
              <motion.div
                key={i}
                className="absolute w-1 h-1 bg-gradient-to-r from-purple-400 to-pink-400 rounded-full opacity-60"
                style={{
                  left: `${Math.random() * 100}%`,
                  top: `${Math.random() * 100}%`,
                }}
                animate={{
                  y: [-20, -40, -20],
                  x: [0, Math.random() * 20 - 10, 0],
                  opacity: [0.3, 0.8, 0.3],
                  scale: [1, 1.5, 1],
                }}
                transition={{
                  duration: 8 + Math.random() * 4,
                  repeat: Infinity,
                  delay: Math.random() * 2,
                  ease: "easeInOut"
                }}
              />
            ))}

            {/* Larger floating orbs */}
            {Array.from({ length: 3 }).map((_, i) => (
              <motion.div
                key={`orb-${i}`}
                className={`absolute rounded-full blur-3xl ${
                  i === 0 ? 'w-64 h-64 bg-purple-500/10' :
                  i === 1 ? 'w-48 h-48 bg-pink-500/10' :
                  'w-56 h-56 bg-blue-500/10'
                }`}
                style={{
                  left: `${30 + i * 25}%`,
                  top: `${20 + i * 30}%`,
                }}
                animate={{
                  y: [-30, 30, -30],
                  x: [-20, 20, -20],
                  scale: [1, 1.2, 1],
                }}
                transition={{
                  duration: 15 + i * 3,
                  repeat: Infinity,
                  delay: i * 2,
                  ease: "easeInOut"
                }}
              />
            ))}
          </div>

          {/* Main content card with glassmorphism */}
          <div className="absolute inset-0 flex items-center justify-center p-8">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ 
                delay: 0.2, 
                duration: 0.5,
                ease: [0.22, 1, 0.36, 1]
              }}
              className="relative max-w-2xl w-full"
            >
              {/* Glass card */}
              <div className="glass-card glass-card-hover bg-white/5 backdrop-blur-2xl border border-white/10 rounded-3xl p-10 shadow-2xl">
                {/* Gradient border effect */}
                <div className="absolute inset-0 rounded-3xl bg-gradient-to-r from-purple-500/20 via-pink-500/20 to-blue-500/20 blur-xl -z-10" />
                
                {/* Pulsing ring behind icon */}
                <div className="flex justify-center mb-8 relative">
                  <motion.div
                    className="absolute w-32 h-32 rounded-2xl bg-gradient-to-r from-purple-600/20 to-pink-600/20"
                    animate={{
                      scale: [1, 1.2, 1],
                      opacity: [0.5, 0.2, 0.5],
                    }}
                    transition={{
                      duration: 3,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                  />
                  <motion.div
                    className="relative w-24 h-24 bg-gradient-to-br from-purple-600 to-pink-600 rounded-2xl shadow-2xl shadow-purple-500/25 flex items-center justify-center"
                    animate={{
                      rotate: [0, 5, -5, 5, 0],
                    }}
                    transition={{
                      duration: 6,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                  >
                    <Bot className="w-12 h-12 text-white" />
                  </motion.div>
                </div>

                {/* Title with flowing gradient */}
                <motion.h2
                  id="coming-soon-title"
                  className="text-5xl sm:text-6xl font-black text-center mb-4 flowing-gradient"
                  style={{
                    fontFamily: 'Satoshi, Poppins, sans-serif',
                    letterSpacing: '0.02em',
                    lineHeight: '1.2',
                  }}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                >
                  Coming Soon
                </motion.h2>

                {/* Subtitle */}
                <motion.p
                  id="coming-soon-description"
                  className="text-xl text-center text-slate-300 mb-8 max-w-lg mx-auto"
                  style={{ fontFamily: 'Inter, sans-serif' }}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 }}
                >
                  The World's Best AI Assistant is being perfected for you. Get ready for a revolutionary experience.
                </motion.p>

                {/* Feature pills */}
                <motion.div
                  className="flex flex-wrap gap-3 justify-center mb-10"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 }}
                >
                  {['Advanced Intelligence', 'Lightning Fast', 'Secure & Private'].map((feature, i) => (
                    <motion.div
                      key={feature}
                      className="px-4 py-2 bg-white/5 backdrop-blur-xl border border-white/10 rounded-full text-sm text-slate-300"
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.6 + i * 0.1 }}
                      whileHover={{ scale: 1.05, backgroundColor: 'rgba(255,255,255,0.1)' }}
                    >
                      <span className="flex items-center gap-2">
                        <Sparkles className="w-3 h-3 text-purple-400" />
                        {feature}
                      </span>
                    </motion.div>
                  ))}
                </motion.div>

                {/* Notify Me section */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.7 }}
                  className="max-w-md mx-auto"
                >
                  {!notifySuccess ? (
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter your email for early access"
                        className="flex-1 px-5 py-3 bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:border-purple-500/50 focus:shadow-lg focus:shadow-purple-500/10 transition-all duration-300"
                        aria-label="Email for notifications"
                        disabled={notifyLoading}
                      />
                      <motion.button
                        onClick={handleNotify}
                        disabled={!email || notifyLoading}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className="px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-medium rounded-xl shadow-lg shadow-purple-500/25 hover:shadow-xl hover:shadow-purple-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 flex items-center gap-2"
                        aria-label="Notify me when available"
                      >
                        {notifyLoading ? (
                          <motion.div
                            className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full"
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                          />
                        ) : (
                          <>
                            <Bell className="w-4 h-4" />
                            Notify Me
                          </>
                        )}
                      </motion.button>
                    </div>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="text-center py-4"
                    >
                      <div className="inline-flex items-center gap-2 px-4 py-2 bg-green-500/20 border border-green-500/30 rounded-full text-green-400">
                        <Sparkles className="w-4 h-4" />
                        <span>You're on the list! We'll notify you soon.</span>
                      </div>
                    </motion.div>
                  )}
                </motion.div>

                {/* Launch date */}
                <motion.div
                  className="flex items-center justify-center gap-2 mt-8 text-sm text-slate-400"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.8 }}
                >
                  <Calendar className="w-4 h-4" />
                  <span>Expected Launch: {estimatedLaunch}</span>
                </motion.div>

                {/* Animated bottom accent */}
                <motion.div
                  className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-600 via-pink-600 to-blue-600 rounded-b-3xl"
                  animate={{
                    backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'],
                  }}
                  transition={{
                    duration: 5,
                    repeat: Infinity,
                    ease: "linear"
                  }}
                  style={{
                    backgroundSize: '200% 100%',
                  }}
                />
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}