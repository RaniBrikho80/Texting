import React from 'react';
import { createPortal } from 'react-dom';
import { X, Phone, Clock, Users, RefreshCcw, User, PhoneCall, Timer, Zap, Activity } from 'lucide-react';
import { ActiveCall, statusDisplayMap, statusColorMap, CallStatus } from '../types';
import { formatPhoneNumber, formatDuration } from '../utils/format';
import { motion, AnimatePresence } from 'framer-motion';

interface ActiveCallsDetailedViewModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeCalls: ActiveCall[];
  onRefresh?: () => void;
}

export function ActiveCallsDetailedViewModal({ 
  isOpen, 
  onClose, 
  activeCalls,
  onRefresh 
}: ActiveCallsDetailedViewModalProps) {
  if (!isOpen) return null;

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

  const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.3 } },
    exit: { opacity: 0, transition: { duration: 0.2 } }
  };

  const tableRowVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: { 
      opacity: 1, 
      x: 0,
      transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] }
    }
  };

  const getEnhancedStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'in-progress': return 'bg-gradient-to-r from-emerald-100 to-emerald-200 text-emerald-800 border-emerald-300 shadow-emerald-100';
      case 'ringing': return 'bg-gradient-to-r from-amber-100 to-amber-200 text-amber-800 border-amber-300 shadow-amber-100';
      case 'queued': return 'bg-gradient-to-r from-blue-100 to-blue-200 text-blue-800 border-blue-300 shadow-blue-100';
      case 'completed': return 'bg-gradient-to-r from-purple-100 to-purple-200 text-purple-800 border-purple-300 shadow-purple-100';
      case 'failed': return 'bg-gradient-to-r from-red-100 to-red-200 text-red-800 border-red-300 shadow-red-100';
      default: return 'bg-gradient-to-r from-gray-100 to-gray-200 text-gray-800 border-gray-300 shadow-gray-100';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status.toLowerCase()) {
      case 'in-progress': return <PhoneCall className="w-3 h-3" />;
      case 'ringing': return <Activity className="w-3 h-3 animate-pulse" />;
      case 'queued': return <Timer className="w-3 h-3" />;
      default: return <Phone className="w-3 h-3" />;
    }
  };

  const modalContent = (
    <AnimatePresence>
      <motion.div 
        variants={overlayVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="fixed inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto flex items-center p-4 z-50"
        onClick={onClose}
      >
        <motion.div
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="bg-white rounded-3xl shadow-[0_32px_80px_rgba(0,0,0,0.2)] 
                   w-full max-h-[95vh] ml-0
                   border-2 border-gray-100/80 relative flex flex-col"
          style={{ maxWidth: '100%' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.4 }}
            className="p-8 border-b-2 border-gray-100/80 bg-gradient-to-br from-blue-50/70 via-indigo-50/50 to-purple-50/30 
                     backdrop-blur-sm relative overflow-hidden"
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
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <motion.div 
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                  className="relative"
                >
                  <div className="w-16 h-16 bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600 
                               rounded-2xl flex items-center justify-center
                               shadow-[0_12px_32px_rgba(59,130,246,0.3)]
                               hover:shadow-[0_16px_40px_rgba(59,130,246,0.4)]
                               transition-all duration-300">
                    <Phone className="w-8 h-8 text-white" />
                  </div>
                  {activeCalls.length > 0 && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.4, type: "spring", stiffness: 300 }}
                      className="absolute -top-2 -right-2 w-6 h-6 bg-gradient-to-r from-emerald-400 to-emerald-500 
                               rounded-full flex items-center justify-center text-white text-xs font-bold
                               shadow-[0_4px_12px_rgba(16,185,129,0.4)] animate-pulse"
                    >
                      {activeCalls.length}
                    </motion.div>
                  )}
                </motion.div>
                <div className="relative z-10">
                  <motion.h2 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2, duration: 0.4 }}
                    className="text-3xl font-bold bg-gradient-to-r from-gray-900 via-blue-900 to-indigo-900 
                             bg-clip-text text-transparent"
                  >
                    Active Calls - Detailed View
                  </motion.h2>
                  <motion.p 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="text-lg text-gray-600 font-medium mt-1"
                  >
                    {activeCalls.length} {activeCalls.length === 1 ? 'call' : 'calls'} currently in progress
                  </motion.p>
                </div>
              </div>
              <div className="flex items-center gap-3 relative z-10">
                {onRefresh && (
                  <motion.button
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.4, duration: 0.3 }}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={onRefresh}
                    className="p-3 text-blue-600 hover:text-blue-700 rounded-xl bg-white/80 hover:bg-white
                             border-2 border-blue-200/60 hover:border-blue-300
                             shadow-[0_4px_12px_rgba(59,130,246,0.15)]
                             hover:shadow-[0_6px_16px_rgba(59,130,246,0.25)]
                             transition-all duration-200 backdrop-blur-sm"
                    title="Refresh calls"
                  >
                    <RefreshCcw className="w-5 h-5" />
                  </motion.button>
                )}
                <motion.button
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.5, duration: 0.3 }}
                  whileHover={{ scale: 1.05, rotate: 90 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={onClose}
                  className="p-3 text-gray-500 hover:text-gray-700 rounded-xl bg-white/80 hover:bg-white
                           border-2 border-gray-200/60 hover:border-gray-300
                           shadow-[0_4px_12px_rgba(0,0,0,0.1)]
                           hover:shadow-[0_6px_16px_rgba(0,0,0,0.15)]
                           transition-all duration-200 backdrop-blur-sm"
                >
                  <X className="w-6 h-6" />
                </motion.button>
              </div>
            </div>
          </motion.div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto min-h-0" style={{ maxHeight: 'calc(95vh - 200px)' }}>
            {activeCalls.length === 0 ? (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2, duration: 0.5 }}
                className="text-center py-20 px-8"
              >
                <motion.div 
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.3, type: "spring", stiffness: 200 }}
                  className="w-24 h-24 bg-gradient-to-br from-blue-100 via-indigo-100 to-purple-100 
                           rounded-3xl flex items-center justify-center mx-auto mb-8
                           shadow-[0_12px_32px_rgba(79,70,229,0.15)]"
                >
                  <Phone className="w-12 h-12 text-blue-500" />
                </motion.div>
                <motion.h3 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4, duration: 0.5 }}
                  className="text-2xl font-bold text-gray-900 mb-4"
                >
                  No Active Calls
                </motion.h3>
                <motion.p 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5, duration: 0.5 }}
                  className="text-gray-600 text-lg leading-relaxed max-w-md mx-auto"
                >
                  All calls have been completed or there are no ongoing calls at the moment.
                </motion.p>
              </motion.div>
            ) : (
              <div className="p-8">
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, duration: 0.5 }}
                  className="bg-gradient-to-br from-white via-blue-50/20 to-indigo-50/30 
                           rounded-2xl border-2 border-gray-100/80 overflow-hidden
                           shadow-[0_12px_32px_rgba(0,0,0,0.08)]
                           hover:shadow-[0_16px_40px_rgba(0,0,0,0.12)]
                           transition-all duration-300"
                >
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="bg-gradient-to-r from-blue-50/80 via-indigo-50/60 to-purple-50/40 
                                     border-b-2 border-gray-100/80">
                          <th className="px-8 py-6 text-left text-sm font-bold text-gray-700 uppercase tracking-wider">
                            <div className="flex items-center gap-3">
                              <User className="w-5 h-5 text-blue-600" />
                              <span>Lead Name</span>
                            </div>
                          </th>
                          <th className="px-8 py-6 text-left text-sm font-bold text-gray-700 uppercase tracking-wider">
                            <div className="flex items-center gap-3">
                              <Phone className="w-5 h-5 text-indigo-600" />
                              <span>Phone Number</span>
                            </div>
                          </th>
                          <th className="px-8 py-6 text-left text-sm font-bold text-gray-700 uppercase tracking-wider">
                            <div className="flex items-center gap-3">
                              <Activity className="w-5 h-5 text-purple-600" />
                              <span>Status</span>
                            </div>
                          </th>
                          <th className="px-8 py-6 text-left text-sm font-bold text-gray-700 uppercase tracking-wider">
                            <div className="flex items-center gap-3">
                              <Clock className="w-5 h-5 text-emerald-600" />
                              <span>Duration</span>
                            </div>
                          </th>
                          <th className="px-8 py-6 text-left text-sm font-bold text-gray-700 uppercase tracking-wider">
                            <div className="flex items-center gap-3">
                              <Zap className="w-5 h-5 text-amber-600" />
                              <span>Call SID</span>
                            </div>
                          </th>
                          <th className="px-8 py-6 text-left text-sm font-bold text-gray-700 uppercase tracking-wider">
                            <div className="flex items-center gap-3">
                              <Timer className="w-5 h-5 text-rose-600" />
                              <span>Start Time</span>
                            </div>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y-2 divide-gray-100/60">
                        {activeCalls.map((call, index) => (
                          <motion.tr 
                            key={call.callSid}
                            variants={tableRowVariants}
                            initial="hidden"
                            animate="visible"
                            transition={{ delay: index * 0.05 }}
                            whileHover={{ 
                              backgroundColor: "rgba(59, 130, 246, 0.03)",
                              transition: { duration: 0.2 }
                            }}
                            className="hover:bg-gradient-to-r hover:from-blue-50/40 hover:to-indigo-50/30 
                                     transition-all duration-300 cursor-pointer"
                          >
                            <td className="px-8 py-6">
                              <div className="flex items-center gap-4">
                                <motion.div 
                                  whileHover={{ scale: 1.1, rotate: 5 }}
                                  className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-100 via-indigo-100 to-purple-100 
                                           flex items-center justify-center shadow-[0_4px_12px_rgba(79,70,229,0.15)]
                                           border-2 border-white"
                                >
                                  {call.leadName && call.leadName !== 'Unknown' ? (
                                    <span className="text-sm font-bold bg-gradient-to-r from-blue-700 to-indigo-700 
                                                   bg-clip-text text-transparent">
                                      {call.leadName.split(' ').map(n => n?.[0] || '').join('')}
                                    </span>
                                  ) : (
                                    <span className="text-sm font-bold text-gray-500">?</span>
                                  )}
                                </motion.div>
                                <div>
                                  <p className="font-semibold text-gray-900 text-base">{call.leadName || 'Unknown'}</p>
                                  <p className="text-sm text-gray-500">Lead Contact</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-8 py-6">
                              <div className="font-mono font-semibold text-gray-900 text-base bg-gray-50/50 
                                            px-3 py-2 rounded-lg border border-gray-200/60">
                                {formatPhoneNumber(call.phoneNumber)}
                              </div>
                            </td>
                            <td className="px-8 py-6">
                              <motion.span 
                                whileHover={{ scale: 1.05 }}
                                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold 
                                          border-2 shadow-sm ${getEnhancedStatusColor(call.status)}`}
                              >
                                {getStatusIcon(call.status)}
                                {statusDisplayMap[call.status as CallStatus] || call.status}
                              </motion.span>
                            </td>
                            <td className="px-8 py-6">
                              <div className="font-mono font-semibold text-gray-900 text-lg bg-emerald-50/50 
                                            px-3 py-2 rounded-lg border border-emerald-200/60 text-center min-w-[80px]">
                                {formatDuration(call.duration)}
                              </div>
                            </td>
                            <td className="px-8 py-6">
                              <div className="font-mono text-sm text-gray-600 bg-gray-50/50 px-3 py-2 rounded-lg 
                                            border border-gray-200/60 max-w-[200px] truncate" 
                                   title={call.callSid}>
                                {call.callSid}
                              </div>
                            </td>
                            <td className="px-8 py-6">
                              <div className="text-sm font-medium text-gray-700 bg-rose-50/50 px-3 py-2 rounded-lg 
                                            border border-rose-200/60">
                                {call.startTime ? (() => {
                                  const startDate = new Date(call.startTime);
                                  return !isNaN(startDate.getTime()) ? startDate.toLocaleTimeString() : 'Invalid Date';
                                })() : 'N/A'}
                              </div>
                            </td>
                          </motion.tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Enhanced Footer with summary */}
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4, duration: 0.5 }}
                    className="p-6 border-t-2 border-gray-100/80 bg-gradient-to-r from-gray-50/60 via-blue-50/30 to-indigo-50/20"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <motion.div 
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ delay: 0.5, type: "spring" }}
                          className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 
                                   rounded-xl flex items-center justify-center shadow-lg"
                        >
                          <Phone className="w-5 h-5 text-white" />
                        </motion.div>
                        <div>
                          <p className="font-bold text-gray-900 text-lg">
                            {activeCalls.length} Active {activeCalls.length === 1 ? 'Call' : 'Calls'}
                          </p>
                          <p className="text-sm text-gray-600">Real-time call monitoring</p>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-6 text-center">
                        <motion.div 
                          whileHover={{ scale: 1.05 }}
                          className="bg-white/60 backdrop-blur-sm rounded-xl p-4 border border-emerald-200/60 shadow-sm"
                        >
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse"></div>
                            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wide">In Progress</span>
                          </div>
                          <div className="text-xl font-bold text-emerald-800">
                            {activeCalls.filter(call => call.status === 'in-progress').length}
                          </div>
                        </motion.div>
                        
                        <motion.div 
                          whileHover={{ scale: 1.05 }}
                          className="bg-white/60 backdrop-blur-sm rounded-xl p-4 border border-amber-200/60 shadow-sm"
                        >
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <div className="w-3 h-3 rounded-full bg-amber-500 animate-pulse"></div>
                            <span className="text-xs font-bold text-amber-700 uppercase tracking-wide">Ringing</span>
                          </div>
                          <div className="text-xl font-bold text-amber-800">
                            {activeCalls.filter(call => call.status === 'ringing').length}
                          </div>
                        </motion.div>
                        
                        <motion.div 
                          whileHover={{ scale: 1.05 }}
                          className="bg-white/60 backdrop-blur-sm rounded-xl p-4 border border-blue-200/60 shadow-sm"
                        >
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                            <span className="text-xs font-bold text-blue-700 uppercase tracking-wide">Queued</span>
                          </div>
                          <div className="text-xl font-bold text-blue-800">
                            {activeCalls.filter(call => call.status === 'queued').length}
                          </div>
                        </motion.div>
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              </div>
            )}
          </div>

          {/* Footer */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6, duration: 0.4 }}
            className="flex-shrink-0 p-8 border-t-2 border-gray-100/80 bg-gradient-to-r from-gray-50/60 via-blue-50/40 to-indigo-50/30 
                     backdrop-blur-sm"
          >
            <div className="flex justify-end">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onClose}
                className="px-8 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 
                         text-white rounded-xl hover:from-blue-700 hover:via-indigo-700 hover:to-purple-700 
                         transition-all duration-200 shadow-[0_8px_24px_rgba(59,130,246,0.25)]
                         hover:shadow-[0_12px_32px_rgba(59,130,246,0.35)]
                         transform hover:-translate-y-0.5 font-semibold text-lg
                         border-2 border-white/20"
              >
                Close
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );

  const portalContainer = document.getElementById('dashboard-portal') || document.body;
  return createPortal(modalContent, portalContainer);
}