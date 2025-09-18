import React, { useState, useEffect } from 'react';
import { X, Calendar, Clock, Loader2, User, Phone, Mail, FileText, Sparkles, Bot, Target, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ScheduleCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    lead_name: string;
    lead_phone: string;
    lead_email?: string;
    purpose_of_call: string;
    scheduled_utc: string;
    timezone: string;
    notes?: string;
  }) => Promise<void>;
}

export function ScheduleCallModal({ isOpen, onClose, onSubmit }: ScheduleCallModalProps) {
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [purposeOfCall, setPurposeOfCall] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  // Mouse tracking for parallax effects
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };

    if (isOpen) {
      window.addEventListener('mousemove', handleMouseMove);
    }
    
    return () => {
      if (isOpen) {
        window.removeEventListener('mousemove', handleMouseMove);
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Set default date and time to tomorrow at 2 PM
  useEffect(() => {
    if (isOpen && !scheduledDate) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      setScheduledDate(tomorrow.toISOString().split('T')[0]);
      setScheduledTime('14:00');
    }
  }, [isOpen, scheduledDate]);

  const formatPhoneNumber = (value: string) => {
    const phoneNumber = value.replace(/\D/g, '');
    if (phoneNumber.length <= 3) {
      return phoneNumber;
    } else if (phoneNumber.length <= 6) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3)}`;
    } else if (phoneNumber.length <= 10) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6)}`;
    }
    return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6, 10)}`;
  };

  const handlePhoneNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    setLeadPhone(formatted);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // Validate phone number
      const cleanedPhone = leadPhone.replace(/\D/g, '');
      if (cleanedPhone.length !== 10) {
        throw new Error('Please enter a valid 10-digit phone number');
      }

      // Validate email if provided
      if (leadEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadEmail)) {
        throw new Error('Please enter a valid email address');
      }

      // Combine date and time and convert to UTC
      const localDateTime = new Date(`${scheduledDate}T${scheduledTime}`);
      if (isNaN(localDateTime.getTime())) {
        throw new Error('Please select a valid date and time');
      }
      
      // Get user's timezone
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

      await onSubmit({
        lead_name: leadName,
        lead_phone: `+1${cleanedPhone}`,
        lead_email: leadEmail || undefined,
        purpose_of_call: purposeOfCall,
        scheduled_utc: localDateTime.toISOString(),
        timezone,
        notes: undefined
      });

      // Reset form
      setLeadName('');
      setLeadPhone('');
      setLeadEmail('');
      setPurposeOfCall('');
      setScheduledDate('');
      setScheduledTime('');
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to schedule call');
    } finally {
      setLoading(false);
    }
  };

  // Animation variants
  const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { duration: 0.3, ease: "easeOut" }
    },
    exit: { 
      opacity: 0,
      transition: { duration: 0.2, ease: "easeIn" }
    }
  };

  const modalVariants = {
    hidden: { 
      opacity: 0,
      scale: 0.95,
      y: 40
    },
    visible: { 
      opacity: 1,
      scale: 1,
      y: 0,
      transition: { 
        duration: 0.4, 
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.05
      }
    },
    exit: { 
      opacity: 0,
      scale: 0.95,
      y: 40,
      transition: { duration: 0.3, ease: "easeIn" }
    }
  };

  const formFieldVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.3, ease: "easeOut" }
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        variants={overlayVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        style={{
          background: `
            radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
            linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
            radial-gradient(ellipse at 20% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
            radial-gradient(ellipse at 80% 20%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
          `
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {/* Floating particles background */}
        <div className="absolute inset-0 overflow-hidden">
          {Array.from({ length: 20 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 bg-blue-400/20 rounded-full"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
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

        <motion.div
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="bg-slate-900/95 backdrop-blur-xl rounded-3xl border border-slate-700/50
                   w-full max-w-lg shadow-[0_32px_80px_rgba(0,0,0,0.4)]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Enhanced Header */}
          <motion.div 
            variants={formFieldVariants}
            className="p-8 border-b border-slate-700/50 bg-slate-800/30 backdrop-blur-sm relative overflow-hidden"
          >
            {/* Animated background elements */}
            <div className="absolute inset-0 overflow-hidden">
              {Array.from({ length: 6 }).map((_, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ 
                    opacity: [0.1, 0.2, 0.1], 
                    scale: [1, 1.2, 1],
                    x: [0, Math.random() * 20 - 10, 0],
                    y: [0, Math.random() * 20 - 10, 0]
                  }}
                  transition={{
                    repeat: Infinity,
                    duration: 4 + Math.random() * 2,
                    delay: Math.random() * 2
                  }}
                  className="absolute rounded-full bg-blue-400/10"
                  style={{
                    width: `${Math.random() * 100 + 50}px`,
                    height: `${Math.random() * 100 + 50}px`,
                    left: `${Math.random() * 100}%`,
                    top: `${Math.random() * 100}%`,
                    transform: 'translate(-50%, -50%)'
                  }}
                />
              ))}
            </div>
            
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-3">
                <motion.div 
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                  className="relative"
                >
                  <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 via-purple-600 to-blue-600 
                               rounded-3xl flex items-center justify-center
                               shadow-[0_16px_40px_rgba(79,70,229,0.3)]
                               hover:shadow-[0_20px_48px_rgba(79,70,229,0.4)]
                               transition-all duration-300 border-2 border-white/20">
                    <Calendar className="w-8 h-8 text-white" />
                  </div>
                  <motion.div
                    animate={{
                      scale: [1, 1.2, 1],
                      rotate: [0, 10, -10, 0]
                    }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      repeatDelay: 3
                    }}
                    className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-r from-cyan-400 to-blue-500 
                             rounded-full flex items-center justify-center shadow-lg"
                  >
                    <Bot className="w-4 h-4 text-white" />
                  </motion.div>
                </motion.div>
                <div>
                  <motion.h2 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2, duration: 0.4 }}
                    className="text-3xl font-bold mb-2 leading-tight"
                    style={{
                      background: `linear-gradient(135deg, 
                        #ffffff 0%, 
                        #e0e7ff 25%, 
                        #c7d2fe 50%, 
                        #a5b4fc 75%, 
                        #8b5cf6 100%
                      )`,
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text'
                    }}
                  >
                    Schedule AI Call
                  </motion.h2>
                  <motion.p 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="text-lg text-blue-100/80 font-light leading-relaxed"
                  >
                    Create an intelligent follow-up appointment
                  </motion.p>
                </div>
              </div>
              <motion.button
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.5, duration: 0.3 }}
                whileHover={{ scale: 1.05, rotate: 90 }}
                whileTap={{ scale: 0.95 }}
                onClick={onClose}
                className="p-4 text-slate-300 hover:text-white rounded-xl hover:bg-slate-700/50
                         transition-all duration-200 shadow-lg hover:shadow-xl"
              >
                <X className="w-7 h-7" />
              </motion.button>
            </div>
          </motion.div>

          {/* Enhanced Form */}
          <form onSubmit={handleSubmit} className="p-8 space-y-6 bg-slate-800/20">
            <motion.div 
              variants={formFieldVariants}
              className="space-y-6"
            >
              {/* Lead Information Section */}
              <div className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50">
                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <User className="w-5 h-5 text-cyan-400" />
                  Lead Information
                </h3>
                
                <div className="space-y-4">
                  <motion.div variants={formFieldVariants}>
                    <label htmlFor="leadName" className="block text-sm font-semibold text-slate-300 mb-3">
                      Lead Name <span className="text-red-400">*</span>
                    </label>
                    <motion.input
                      type="text"
                      id="leadName"
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      whileFocus={{ scale: 1.02 }}
                      className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                               focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                               bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                               shadow-sm hover:border-slate-500/60 transition-all duration-200
                               placeholder-slate-400"
                      placeholder="Enter lead's full name"
                      required
                    />
                  </motion.div>

                  <motion.div variants={formFieldVariants}>
                    <label htmlFor="leadPhone" className="block text-sm font-semibold text-slate-300 mb-3">
                      Phone Number <span className="text-red-400">*</span>
                    </label>
                    <motion.input
                      type="tel"
                      id="leadPhone"
                      value={leadPhone}
                      onChange={handlePhoneNumberChange}
                      whileFocus={{ scale: 1.02 }}
                      className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                               focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                               bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium font-mono
                               shadow-sm hover:border-slate-500/60 transition-all duration-200
                               placeholder-slate-400"
                      placeholder="(555) 123-4567"
                      required
                    />
                  </motion.div>

                  <motion.div variants={formFieldVariants}>
                    <label htmlFor="leadEmail" className="block text-sm font-semibold text-slate-300 mb-3">
                      Email Address
                    </label>
                    <motion.input
                      type="email"
                      id="leadEmail"
                      value={leadEmail}
                      onChange={(e) => setLeadEmail(e.target.value)}
                      whileFocus={{ scale: 1.02 }}
                      className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                               focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                               bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                               shadow-sm hover:border-slate-500/60 transition-all duration-200
                               placeholder-slate-400"
                      placeholder="lead@example.com"
                    />
                  </motion.div>
                </div>
              </div>

              {/* Call Details Section */}
              <div className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50">
                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <Target className="w-5 h-5 text-purple-400" />
                  Call Details
                </h3>
                
                <div className="space-y-4">
                  <motion.div variants={formFieldVariants}>
                    <label htmlFor="purposeOfCall" className="block text-sm font-semibold text-slate-300 mb-3">
                      Purpose of Call <span className="text-red-400">*</span>
                    </label>
                    <motion.textarea
                      id="purposeOfCall"
                      value={purposeOfCall}
                      onChange={(e) => setPurposeOfCall(e.target.value)}
                      rows={4}
                      whileFocus={{ scale: 1.02 }}
                      className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                               focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                               bg-slate-700/50 backdrop-blur-sm text-white text-base
                               shadow-sm hover:border-slate-500/60 transition-all duration-200
                               placeholder-slate-400 resize-none"
                      placeholder="Describe the purpose and goals of this follow-up call..."
                      required
                    />
                  </motion.div>
                </div>
              </div>

              {/* Scheduling Section */}
              <div className="bg-slate-700/30 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50">
                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-400" />
                  Schedule Settings
                </h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <motion.div variants={formFieldVariants}>
                    <label htmlFor="date" className="block text-sm font-semibold text-slate-300 mb-3">
                      Date <span className="text-red-400">*</span>
                    </label>
                    <motion.input
                      type="date"
                      id="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      min={new Date().toISOString().split('T')[0]}
                      whileFocus={{ scale: 1.02 }}
                      className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                               focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                               bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                               shadow-sm hover:border-slate-500/60 transition-all duration-200"
                      required
                    />
                  </motion.div>

                  <motion.div variants={formFieldVariants}>
                    <label htmlFor="time" className="block text-sm font-semibold text-slate-300 mb-3">
                      Time <span className="text-red-400">*</span>
                    </label>
                    <motion.input
                      type="time"
                      id="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      whileFocus={{ scale: 1.02 }}
                      className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                               focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                               bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                               shadow-sm hover:border-slate-500/60 transition-all duration-200"
                      required
                    />
                  </motion.div>
                </div>
              </div>
            </motion.div>

            {/* Enhanced Error Display */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  className="flex items-center gap-3 p-6 bg-red-500/20 border border-red-400/50
                           text-red-300 rounded-2xl backdrop-blur-sm shadow-lg"
                >
                  <motion.div
                    animate={{ rotate: [0, 10, -10, 0] }}
                    transition={{ duration: 0.5 }}
                  >
                    <AlertCircle className="w-6 h-6 flex-shrink-0" />
                  </motion.div>
                  <p className="text-base font-medium">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Enhanced Footer Actions */}
            <motion.div 
              variants={formFieldVariants}
              className="flex justify-end gap-4 pt-6 border-t border-slate-700/50"
            >
              <motion.button
                type="button"
                onClick={onClose}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-6 py-3 text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-600/50 
                         border border-slate-600/50 hover:border-slate-500/50 
                         rounded-xl transition-all duration-200 font-medium
                         shadow-lg hover:shadow-xl backdrop-blur-sm"
              >
                Cancel
              </motion.button>
              
              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ scale: loading ? 1 : 1.02 }}
                whileTap={{ scale: loading ? 1 : 0.98 }}
                className="px-8 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 
                         text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 
                         transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                         flex items-center gap-3 shadow-lg hover:shadow-xl
                         transform hover:-translate-y-0.5 font-semibold relative overflow-hidden"
              >
                {/* Button shine effect */}
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                  animate={{
                    x: ['-100%', '100%']
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    repeatDelay: 3,
                    ease: "easeInOut"
                  }}
                  style={{ transform: 'skewX(-45deg)' }}
                />
                
                <motion.div className="relative z-10 flex items-center gap-3">
                  {loading ? (
                    <>
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                      >
                        <Loader2 className="w-5 h-5" />
                      </motion.div>
                      Scheduling Call...
                    </>
                  ) : (
                    <>
                      <motion.div
                        whileHover={{ rotate: 15 }}
                        transition={{ type: "spring", stiffness: 300 }}
                      >
                        <Calendar className="w-5 h-5" />
                      </motion.div>
                      Schedule Call
                    </>
                  )}
                </motion.div>
              </motion.button>
            </motion.div>
          </form>

          {/* Ambient lighting effects */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <motion.div
              className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
              style={{
                background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
                transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`
              }}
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
              style={{
                background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
                transform: `translate(${mousePosition.x * -0.03}px, ${mousePosition.y * -0.03}px)`
              }}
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
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}