import React, { useState, useEffect } from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { CalendarDays, Clock, Plus, ChevronDown, ChevronUp, Loader2, Calendar, AlertCircle, Sparkles, Bot, Target, Phone, Mail, User, Zap, RefreshCcw } from 'lucide-react';
import { ScheduledCall } from '../types';
import { ScheduleCallModal } from '../components/ScheduleCallModal';
import { formatPhoneNumber } from '../utils/format';
import { motion, AnimatePresence } from 'framer-motion';

export function Scheduler() {
  const [scheduledCalls, setScheduledCalls] = useState<ScheduledCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedCall, setExpandedCall] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const MAX_RETRIES = 3;
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  // Mouse tracking for parallax effects
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    fetchScheduledCalls();
  }, []);

  const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  const fetchScheduledCalls = async (isRetry = false) => {
    try {
      if (!isRetry) {
        setLoading(true);
        setError(null);
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/ai5/ai-scheduler/`, {
        headers: {
          'Accept': 'application/json',
          'Cache-Control': 'no-cache'
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Server returned ${response.status}: ${errorText || response.statusText}`
        );
      }
      
      const data = await response.json();
      setScheduledCalls(Array.isArray(data) ? data : []);
      setRetryCount(0); // Reset retry count on success
    } catch (error) {
      console.error('Error fetching scheduled calls:', error);
      
      // Implement exponential backoff for retries
      if (retryCount < MAX_RETRIES) {
        const backoffDelay = Math.pow(2, retryCount) * 1000; // Exponential backoff
        await delay(backoffDelay);
        setRetryCount(prev => prev + 1);
        return fetchScheduledCalls(true);
      }

      setError(
        'Unable to load scheduled calls. Please check your connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleScheduleCall = async (data: any) => {
    try {
      console.log('[Schedule] Sending request:', data);
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/ai5/ai-scheduler/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[Schedule] Error response:', {
          status: response.status,
          text: errorText
        });
        throw new Error(
          `Failed to schedule call: ${
            response.status === 400 ? 'Invalid request data' :
            response.status === 429 ? 'Too many requests, please wait' :
            errorText || response.statusText
          }`
        );
      }

      // Refresh the calls list
      await fetchScheduledCalls();
      setShowModal(false);
    } catch (error) {
      console.error('Error scheduling call:', error);
      throw error;
    }
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 80) return 'text-emerald-600';
    if (confidence >= 60) return 'text-amber-600';
    return 'text-red-600';
  };

  const formatTime = (date: string) => {
    return new Date(date).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'failed': return 'bg-red-100 text-red-800 border-red-200';
      case 'cancelled': return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'in_progress': return 'bg-amber-100 text-amber-800 border-amber-200';
      default: return 'bg-blue-100 text-blue-800 border-blue-200';
    }
  };

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  // Animation variants
  const pageVariants = {
    initial: { 
      opacity: 0,
      y: 20,
      scale: 0.98
    },
    animate: { 
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: 0.6,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1
      }
    },
    exit: {
      opacity: 0,
      y: -20,
      scale: 0.98,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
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
    }
  };

  const itemVariants = {
    initial: { opacity: 0, x: -20 },
    animate: { 
      opacity: 1, 
      x: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="min-h-screen relative overflow-hidden"
             style={{
               background: `
                 radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
                 linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
                 radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
                 radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
               `
             }}>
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

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex items-center justify-center h-64">
              <motion.div 
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center"
              >
                <motion.div 
                  className="w-20 h-20 bg-gradient-to-br from-indigo-500/20 to-purple-500/20 
                           rounded-3xl flex items-center justify-center mx-auto mb-6
                           shadow-[0_12px_32px_rgba(79,70,229,0.25)] border border-indigo-400/30"
                  animate={{
                    scale: [1, 1.05, 1],
                    rotate: [0, 5, 0, -5, 0]
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                >
                  <Loader2 className="w-10 h-10 text-indigo-400 animate-spin" />
                </motion.div>
                <h3 className="text-2xl font-bold text-white mb-2">Loading Follow-up Scheduler</h3>
                <p className="text-slate-300 font-medium">Preparing your AI-powered scheduling interface...</p>
              </motion.div>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <motion.div 
        variants={pageVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="min-h-screen relative overflow-hidden"
        style={{
          background: `
            radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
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

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Enhanced Premium Header */}
          <motion.div 
            variants={cardVariants}
            className="bg-gradient-to-br from-slate-800/50 via-indigo-900/20 to-purple-900/30 
                     rounded-3xl border-2 border-slate-700/50 p-8 mb-8 
                     shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                     hover:shadow-[0_16px_48px_rgba(79,70,229,0.3)]
                     transition-all duration-300 backdrop-blur-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-6">
                <motion.div 
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                  className="relative"
                >
                  <div className="w-20 h-20 bg-gradient-to-br from-indigo-500 to-purple-600 
                               rounded-3xl flex items-center justify-center 
                               shadow-[0_12px_32px_rgba(79,70,229,0.25)]
                               hover:shadow-[0_16px_40px_rgba(79,70,229,0.35)]
                               transition-all duration-300">
                    <Calendar className="w-10 h-10 text-white" />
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
                    <Sparkles className="w-4 h-4 text-white" />
                  </motion.div>
                </motion.div>
                <div>
                  <motion.h1 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="text-4xl font-bold mb-2 leading-tight"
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
                    Follow-up Scheduler
                  </motion.h1>
                  <motion.p 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4, duration: 0.4 }}
                    className="text-lg text-blue-100/80 font-light leading-relaxed"
                  >
                    Schedule and manage AI-powered follow-up calls with intelligent automation
                  </motion.p>
                </div>
              </div>
              
              <div className="flex items-center gap-4">
                <motion.button
                  onClick={() => fetchScheduledCalls()}
                  disabled={loading}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.5, duration: 0.3 }}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-2 px-6 py-3 text-slate-300 bg-slate-700/50 
                           hover:bg-slate-600/50 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                           rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                           transform hover:-translate-y-0.5 font-semibold backdrop-blur-sm"
                >
                  <RefreshCcw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </motion.button>
                
                <motion.button
                  onClick={() => setShowModal(true)}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.6, duration: 0.3 }}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 
                           text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 
                           transition-all duration-200 shadow-lg hover:shadow-xl
                           transform hover:-translate-y-0.5 font-semibold"
                >
                  <Plus className="w-5 h-5" />
                  Schedule AI Call
                </motion.button>
              </div>
            </div>

            {/* Stats Cards - Enhanced */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mt-8">
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.7, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                         shadow-sm hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 
                               flex items-center justify-center shadow-[0_0_20px_rgba(79,70,229,0.5)]
                               group-hover:scale-110 transition-transform duration-300">
                    <Calendar className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-white mb-2">
                  {scheduledCalls.length}
                </div>
                <div className="text-slate-400 font-medium">Total Scheduled</div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.8, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                         shadow-sm hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 
                               flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.5)]
                               group-hover:scale-110 transition-transform duration-300">
                    <Target className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-white mb-2">
                  {scheduledCalls.filter(call => call.status === 'scheduled').length}
                </div>
                <div className="text-slate-400 font-medium">Pending Calls</div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.9, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                         shadow-sm hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 
                               flex items-center justify-center shadow-[0_0_20px_rgba(245,158,11,0.5)]
                               group-hover:scale-110 transition-transform duration-300">
                    <Clock className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-white mb-2">
                  {scheduledCalls.filter(call => call.status === 'completed').length}
                </div>
                <div className="text-slate-400 font-medium">Completed</div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 1.0, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50
                         shadow-sm hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 
                               flex items-center justify-center shadow-[0_0_20px_rgba(147,51,234,0.5)]
                               group-hover:scale-110 transition-transform duration-300">
                    <Bot className="w-6 h-6 text-white" />
                  </div>
                </div>
                <div className="text-3xl font-bold text-white mb-2">
                  {Math.round(scheduledCalls.filter(call => call.status === 'completed').length / Math.max(scheduledCalls.length, 1) * 100)}%
                </div>
                <div className="text-slate-400 font-medium">Success Rate</div>
              </motion.div>
            </div>
          </motion.div>

          {/* Error Message - Enhanced */}
          <AnimatePresence>
            {error && (
              <motion.div 
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.95 }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                className="flex items-center gap-4 p-6 bg-red-500/20 border border-red-400/50
                         text-red-300 rounded-2xl backdrop-blur-sm shadow-lg mb-6"
              >
                <motion.div
                  animate={{ rotate: [0, 10, -10, 0] }}
                  transition={{ duration: 0.5 }}
                >
                  <AlertCircle className="w-6 h-6 flex-shrink-0" />
                </motion.div>
                <p className="text-base font-medium flex-1">{error}</p>
                <motion.button
                  onClick={() => {
                    setRetryCount(0);
                    fetchScheduledCalls();
                  }}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="px-4 py-2 bg-red-600/20 hover:bg-red-500/30 border border-red-400/50
                           rounded-lg transition-all duration-200 font-medium"
                >
                  Try Again
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Premium Scheduled Calls Section */}
          <motion.div 
            variants={cardVariants}
            className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-3xl overflow-hidden
                     shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                     hover:shadow-[0_12px_32px_rgba(59,130,246,0.2)] transition-all duration-300"
          >
            {/* Enhanced Header */}
            <div className="p-8 border-b border-slate-600/50 bg-slate-700/30">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                               rounded-2xl flex items-center justify-center
                               shadow-[0_4px_16px_rgba(147,51,234,0.3)]">
                    <CalendarDays className="w-6 h-6 text-purple-600" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-white tracking-tight">Scheduled Follow-ups</h2>
                    <p className="text-sm text-slate-400 mt-0.5 leading-relaxed">
                      {scheduledCalls.length} call{scheduledCalls.length !== 1 ? 's' : ''} scheduled • AI-powered automation
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Scheduled Calls Content */}
            <div className="min-h-[400px]">
              {scheduledCalls.length === 0 ? (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.3, duration: 0.8 }}
                  className="text-center py-16"
                >
                  <motion.div 
                    className="w-24 h-24 bg-gradient-to-br from-slate-700/50 to-slate-600/50 
                             rounded-3xl flex items-center justify-center mx-auto mb-8
                             shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
                    animate={{
                      y: [0, -5, 0],
                      rotate: [0, 2, -2, 0]
                    }}
                    transition={{
                      duration: 4,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                  >
                    <Calendar className="w-12 h-12 text-slate-400" />
                  </motion.div>
                  <h3 className="text-2xl font-bold text-white mb-3">No Follow-up Calls Scheduled</h3>
                  <p className="text-slate-400 text-lg mb-8 max-w-md mx-auto leading-relaxed">
                    Get started by scheduling your first AI-powered follow-up call to enhance customer engagement
                  </p>
                  <motion.button
                    onClick={() => setShowModal(true)}
                    whileHover={{ scale: 1.05, y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-indigo-600 to-purple-600 
                             text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 
                             transition-all duration-200 shadow-lg hover:shadow-xl
                             transform hover:-translate-y-0.5 text-lg font-semibold"
                  >
                    <Plus className="w-6 h-6" />
                    Schedule Your First Call
                  </motion.button>
                </motion.div>
              ) : (
                <div className="divide-y divide-slate-600/30">
                  <AnimatePresence>
                    {scheduledCalls.map((call, index) => (
                      <motion.div
                        key={call.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20 }}
                        transition={{ delay: index * 0.1, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                        className="hover:bg-slate-700/30 transition-all duration-200"
                      >
                        <motion.div 
                          className="p-8 cursor-pointer"
                          onClick={() => setExpandedCall(
                            expandedCall === call.id ? null : call.id
                          )}
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.99 }}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-6">
                              <motion.div 
                                className="w-16 h-16 bg-gradient-to-br from-indigo-500/20 to-purple-500/20 
                                         rounded-2xl flex items-center justify-center shadow-sm border border-indigo-400/30"
                                whileHover={{ scale: 1.1, rotate: 5 }}
                              >
                                <Bot className="w-8 h-8 text-indigo-400" />
                              </motion.div>
                              <div>
                                <h3 className="text-xl font-bold text-white mb-1">{call.leadName}</h3>
                                <div className="flex items-center gap-4 text-slate-300">
                                  <div className="flex items-center gap-2">
                                    <Phone className="w-4 h-4" />
                                    <span className="font-mono">{formatPhoneNumber(call.leadPhone)}</span>
                                  </div>
                                  {call.leadEmail && (
                                    <div className="flex items-center gap-2">
                                      <Mail className="w-4 h-4" />
                                      <span>{call.leadEmail}</span>
                                    </div>
                                  )}
                                </div>
                                <div className="mt-2 text-sm text-slate-400">
                                  {call.refinedPurpose || call.purposeOfCall}
                                </div>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-6">
                              <div className="text-right">
                                <div className="text-lg font-bold text-white mb-1">
                                  {formatDateTime(call.scheduledUtc)}
                                </div>
                                <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-sm font-semibold border ${getStatusColor(call.status)}`}>
                                  {call.status.charAt(0).toUpperCase() + call.status.slice(1)}
                                </span>
                              </div>
                              <motion.div
                                animate={{ rotate: expandedCall === call.id ? 180 : 0 }}
                                transition={{ duration: 0.2 }}
                              >
                                <ChevronDown className="w-6 h-6 text-slate-400" />
                              </motion.div>
                            </div>
                          </div>
                        </motion.div>

                        {/* Expanded Details */}
                        <AnimatePresence>
                          {expandedCall === call.id && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                              className="border-t border-slate-600/50 bg-slate-700/30 overflow-hidden"
                            >
                              <div className="p-8 space-y-6">
                                {/* AI Insights */}
                                {call.insights && call.insights.length > 0 && (
                                  <div>
                                    <h4 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                      <Zap className="w-5 h-5 text-cyan-400" />
                                      AI Insights
                                    </h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      {call.insights.map((insight, idx) => (
                                        <motion.div
                                          key={idx}
                                          initial={{ opacity: 0, y: 10 }}
                                          animate={{ opacity: 1, y: 0 }}
                                          transition={{ delay: idx * 0.1 }}
                                          className="bg-slate-600/30 rounded-xl p-4 border border-slate-500/30"
                                        >
                                          <div className="flex items-center gap-2 mb-2">
                                            <div className="w-6 h-6 bg-cyan-400/20 rounded-lg flex items-center justify-center">
                                              <Bot className="w-4 h-4 text-cyan-400" />
                                            </div>
                                            <span className="font-semibold text-white">{insight.title}</span>
                                          </div>
                                          <p className="text-slate-300 text-sm">{insight.description}</p>
                                          <div className="mt-2">
                                            <div className="flex items-center justify-between text-xs">
                                              <span className="text-slate-400">Confidence</span>
                                              <span className="text-cyan-400 font-bold">{insight.confidence}%</span>
                                            </div>
                                            <div className="w-full bg-slate-600/50 rounded-full h-2 mt-1">
                                              <motion.div 
                                                className="bg-gradient-to-r from-cyan-400 to-blue-500 h-2 rounded-full"
                                                initial={{ width: 0 }}
                                                animate={{ width: `${insight.confidence}%` }}
                                                transition={{ duration: 1, ease: "easeOut" }}
                                              />
                                            </div>
                                          </div>
                                        </motion.div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Preferred Times */}
                                {call.preferredTimes && call.preferredTimes.length > 0 && (
                                  <div>
                                    <h4 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                      <Clock className="w-5 h-5 text-amber-400" />
                                      Optimal Call Times
                                    </h4>
                                    <div className="flex flex-wrap gap-3">
                                      {call.preferredTimes.map((time, idx) => (
                                        <motion.div
                                          key={idx}
                                          initial={{ opacity: 0, scale: 0.8 }}
                                          animate={{ opacity: 1, scale: 1 }}
                                          transition={{ delay: idx * 0.1 }}
                                          className="bg-amber-500/20 border border-amber-400/50 rounded-xl px-4 py-2
                                                   flex items-center gap-2"
                                        >
                                          <span className="text-amber-300 font-medium">{time.day}</span>
                                          <div className="w-1 h-1 bg-amber-400 rounded-full" />
                                          <span className="text-amber-400 text-sm font-bold">{time.score}% optimal</span>
                                        </motion.div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Call Details */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  <div className="space-y-3">
                                    <h4 className="text-lg font-bold text-white flex items-center gap-2">
                                      <User className="w-5 h-5 text-blue-400" />
                                      Contact Details
                                    </h4>
                                    <div className="bg-slate-600/30 rounded-xl p-4 border border-slate-500/30 space-y-2">
                                      <div className="flex justify-between">
                                        <span className="text-slate-400">Phone:</span>
                                        <span className="text-white font-mono">{formatPhoneNumber(call.leadPhone)}</span>
                                      </div>
                                      {call.leadEmail && (
                                        <div className="flex justify-between">
                                          <span className="text-slate-400">Email:</span>
                                          <span className="text-white">{call.leadEmail}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  
                                  <div className="space-y-3">
                                    <h4 className="text-lg font-bold text-white flex items-center gap-2">
                                      <Target className="w-5 h-5 text-emerald-400" />
                                      Call Settings
                                    </h4>
                                    <div className="bg-slate-600/30 rounded-xl p-4 border border-slate-500/30 space-y-2">
                                      <div className="flex justify-between">
                                        <span className="text-slate-400">AI Confidence:</span>
                                        <span className="text-emerald-400 font-bold">{call.aiConfidence}%</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-slate-400">Purpose:</span>
                                        <span className="text-white text-sm">{call.purpose}</span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </motion.div>

          {/* Schedule Call Modal */}
          <ScheduleCallModal
            isOpen={showModal}
            onClose={() => setShowModal(false)}
            onSubmit={handleScheduleCall}
          />
        </div>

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
    </DashboardLayout>
  );
}