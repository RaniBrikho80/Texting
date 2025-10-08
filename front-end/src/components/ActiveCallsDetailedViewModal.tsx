import { createPortal } from 'react-dom';
import { X, Phone, Clock, RefreshCcw, User, PhoneCall, Timer, Zap, Activity } from 'lucide-react';
import { ActiveCall, statusDisplayMap, CallStatus } from '../types';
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
        duration: 0.3, 
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.05
      }
    },
    exit: { 
      opacity: 0,
      scale: 0.95,
      y: 40,
      transition: { duration: 0.2, ease: "easeIn" }
    }
  };

  const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.2 } },
    exit: { opacity: 0, transition: { duration: 0.15 } }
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
      case 'in-progress': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40';
      case 'ringing': return 'bg-amber-500/20 text-amber-400 border-amber-500/40';
      case 'queued': return 'bg-blue-500/20 text-blue-400 border-blue-500/40';
      case 'completed': return 'bg-purple-500/20 text-purple-400 border-purple-500/40';
      case 'failed': return 'bg-red-500/20 text-red-400 border-red-500/40';
      default: return 'bg-slate-500/20 text-slate-400 border-slate-500/40';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status.toLowerCase()) {
      case 'in-progress': return <PhoneCall className="w-3.5 h-3.5" />;
      case 'ringing': return <Activity className="w-3.5 h-3.5 animate-pulse" />;
      case 'queued': return <Timer className="w-3.5 h-3.5" />;
      default: return <Phone className="w-3.5 h-3.5" />;
    }
  };

  const modalContent = (
    <AnimatePresence>
      <motion.div 
        variants={overlayVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="fixed inset-0 bg-black/70 backdrop-blur-sm pointer-events-auto flex items-center justify-center p-4 z-[100] lg:ml-80"
        onClick={onClose}
      >
        <motion.div
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="bg-slate-800 rounded-2xl shadow-2xl border border-slate-700
                   w-full max-w-7xl max-h-[90vh] z-[110] relative flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="p-6 border-b border-slate-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <div className="w-14 h-14 bg-blue-500/20 rounded-xl flex items-center justify-center">
                    <Phone className="w-7 h-7 text-blue-400" />
                  </div>
                  {activeCalls.length > 0 && (
                    <div className="absolute -top-1 -right-1 w-6 h-6 bg-emerald-500 rounded-full 
                                 flex items-center justify-center text-white text-xs font-bold
                                 shadow-lg shadow-emerald-500/50 animate-pulse">
                      {activeCalls.length}
                    </div>
                  )}
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-white">
                    Active Calls - Detailed View
                  </h2>
                  <p className="text-slate-400 mt-1">
                    {activeCalls.length} {activeCalls.length === 1 ? 'call' : 'calls'} currently in progress
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onRefresh && (
                  <button
                    onClick={onRefresh}
                    className="p-2.5 text-blue-400 hover:text-blue-300 rounded-lg bg-slate-700/50 hover:bg-slate-700
                             border border-slate-600 hover:border-blue-500/50
                             transition-all duration-200"
                    title="Refresh calls"
                  >
                    <RefreshCcw className="w-5 h-5" />
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="p-2.5 text-slate-400 hover:text-white rounded-lg bg-slate-700/50 hover:bg-slate-700
                           border border-slate-600 hover:border-slate-500
                           transition-all duration-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto min-h-0 scrollbar-thin scrollbar-track-slate-800 scrollbar-thumb-slate-600">
            {activeCalls.length === 0 ? (
              <div className="text-center py-20 px-8">
                <div className="w-20 h-20 bg-slate-700/50 rounded-2xl flex items-center justify-center mx-auto mb-6">
                  <Phone className="w-10 h-10 text-slate-500" />
                </div>
                <h3 className="text-xl font-bold text-white mb-3">
                  No Active Calls
                </h3>
                <p className="text-slate-400 max-w-md mx-auto">
                  All calls have been completed or there are no ongoing calls at the moment.
                </p>
              </div>
            ) : (
              <div className="p-6">
                <div className="bg-slate-900/50 rounded-xl border border-slate-700 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="bg-slate-800/80 border-b border-slate-700">
                          <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            <div className="flex items-center gap-2">
                              <User className="w-4 h-4 text-blue-400" />
                              <span>Lead Name</span>
                            </div>
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            <div className="flex items-center gap-2">
                              <Phone className="w-4 h-4 text-indigo-400" />
                              <span>Phone Number</span>
                            </div>
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            <div className="flex items-center gap-2">
                              <Activity className="w-4 h-4 text-purple-400" />
                              <span>Status</span>
                            </div>
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            <div className="flex items-center gap-2">
                              <Clock className="w-4 h-4 text-emerald-400" />
                              <span>Duration</span>
                            </div>
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            <div className="flex items-center gap-2">
                              <Zap className="w-4 h-4 text-amber-400" />
                              <span>Call SID</span>
                            </div>
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            <div className="flex items-center gap-2">
                              <Timer className="w-4 h-4 text-rose-400" />
                              <span>Start Time</span>
                            </div>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/50">
                        {activeCalls.map((call, index) => (
                          <motion.tr 
                            key={call.callSid}
                            variants={tableRowVariants}
                            initial="hidden"
                            animate="visible"
                            transition={{ delay: index * 0.05 }}
                            className="hover:bg-slate-700/30 transition-colors duration-200"
                          >
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center
                                             border border-blue-500/30">
                                  {call.leadName && call.leadName !== 'Unknown' ? (
                                    <span className="text-sm font-bold text-blue-400">
                                      {call.leadName.split(' ').map(n => n?.[0] || '').join('')}
                                    </span>
                                  ) : (
                                    <span className="text-sm font-bold text-slate-500">?</span>
                                  )}
                                </div>
                                <div>
                                  <p className="font-semibold text-white">{call.leadName || 'Unknown'}</p>
                                  <p className="text-sm text-slate-400">Lead Contact</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="font-mono text-slate-300 bg-slate-800/50 px-3 py-1.5 rounded-lg 
                                          border border-slate-600 inline-block">
                                {formatPhoneNumber(call.phoneNumber)}
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium 
                                            border ${getEnhancedStatusColor(call.status)}`}>
                                {getStatusIcon(call.status)}
                                {statusDisplayMap[call.status as CallStatus] || call.status}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <div className="font-mono font-semibold text-emerald-400 bg-emerald-500/10 
                                          px-3 py-1.5 rounded-lg border border-emerald-500/30 text-center min-w-[80px] inline-block">
                                {formatDuration(call.duration)}
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="font-mono text-sm text-slate-400 bg-slate-800/50 px-3 py-1.5 rounded-lg 
                                          border border-slate-600 max-w-[200px] truncate" 
                                   title={call.callSid}>
                                {call.callSid}
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="text-sm text-slate-300 bg-slate-800/50 px-3 py-1.5 rounded-lg 
                                          border border-slate-600 inline-block">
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
                  <div className="p-4 border-t border-slate-700 bg-slate-800/50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-500/20 rounded-lg flex items-center justify-center">
                          <Phone className="w-5 h-5 text-blue-400" />
                        </div>
                        <div>
                          <p className="font-bold text-white">
                            {activeCalls.length} Active {activeCalls.length === 1 ? 'Call' : 'Calls'}
                          </p>
                          <p className="text-sm text-slate-400">Real-time call monitoring</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-4">
                        <div className="bg-slate-700/50 rounded-lg px-4 py-2 border border-emerald-500/30">
                          <div className="flex items-center gap-2 mb-1">
                            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
                            <span className="text-xs font-semibold text-emerald-400 uppercase">In Progress</span>
                          </div>
                          <div className="text-xl font-bold text-emerald-400">
                            {activeCalls.filter(call => call.status === 'in-progress').length}
                          </div>
                        </div>
                        
                        <div className="bg-slate-700/50 rounded-lg px-4 py-2 border border-amber-500/30">
                          <div className="flex items-center gap-2 mb-1">
                            <div className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></div>
                            <span className="text-xs font-semibold text-amber-400 uppercase">Ringing</span>
                          </div>
                          <div className="text-xl font-bold text-amber-400">
                            {activeCalls.filter(call => call.status === 'ringing').length}
                          </div>
                        </div>
                        
                        <div className="bg-slate-700/50 rounded-lg px-4 py-2 border border-blue-500/30">
                          <div className="flex items-center gap-2 mb-1">
                            <div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>
                            <span className="text-xs font-semibold text-blue-400 uppercase">Queued</span>
                          </div>
                          <div className="text-xl font-bold text-blue-400">
                            {activeCalls.filter(call => call.status === 'queued').length}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Close Button */}
          <div className="p-4 border-t border-slate-700 bg-slate-800/50">
            <button
              onClick={onClose}
              className="w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl 
                       font-medium transition-all duration-200 shadow-lg shadow-blue-500/20
                       hover:shadow-blue-500/30"
            >
              Close
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
}
