import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, Phone, TrendingUp, Calendar, Edit3, Copy, Archive, Trash2 } from 'lucide-react';
import { AgentHologram } from './AgentHologram';
import { useState } from 'react';

interface AgentLibraryCardProps {
  agent: {
    id: string;
    name: string;
    voice_gender?: 'male' | 'female';
    industry?: string;
    created_at?: string;
    last_used_at?: string;
    total_calls?: number;
    conversion_rate?: number;
    quality_score?: number;
  };
  isSelected?: boolean;
  onSelect?: (agentId: string) => void;
  onViewDetails?: (agentId: string) => void;
  onEdit?: (agentId: string) => void;
  onDuplicate?: (agentId: string) => void;
  onArchive?: (agentId: string) => void;
  onDelete?: (agentId: string) => void;
  isMasterAdmin?: boolean;
}

export function AgentLibraryCard({ 
  agent, 
  isSelected = false,
  onSelect, 
  onViewDetails,
  onEdit,
  onDuplicate,
  onArchive,
  onDelete,
  isMasterAdmin = false
}: AgentLibraryCardProps) {
  const [showActions, setShowActions] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const gender = agent.voice_gender || 'male';

  // Format dates
  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Never';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  // Get quality badge color
  const getQualityBadge = (score?: number) => {
    if (!score) return null;
    if (score >= 90) return { label: 'Elite', color: 'from-yellow-500 to-orange-400', textColor: 'text-yellow-300' };
    if (score >= 75) return { label: 'Excellent', color: 'from-green-500 to-emerald-400', textColor: 'text-green-300' };
    if (score >= 60) return { label: 'Good', color: 'from-blue-500 to-cyan-400', textColor: 'text-blue-300' };
    return { label: 'Learning', color: 'from-slate-500 to-slate-400', textColor: 'text-slate-300' };
  };

  const qualityBadge = getQualityBadge(agent.quality_score);

  return (
    <motion.div
      className="group relative"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      onHoverStart={() => setShowActions(true)}
      onHoverEnd={() => setShowActions(false)}
    >
      {/* Glassmorphic card */}
      <div className={`relative bg-slate-800/60 backdrop-blur-xl rounded-2xl overflow-hidden
                    shadow-lg group-hover:shadow-2xl transition-all duration-300
                    ${isSelected 
                      ? 'border-2 border-blue-500 shadow-2xl shadow-blue-500/30' 
                      : 'border border-slate-700/40 group-hover:shadow-blue-500/10'}`}>
        
        {/* Selection indicator - top left corner */}
        {isSelected && (
          <div className="absolute top-4 left-4 z-10">
            <motion.div
              className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center shadow-lg shadow-blue-500/50"
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 200 }}
            >
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            </motion.div>
          </div>
        )}

        {/* Quality badge - top right corner */}
        {qualityBadge && (
          <div className="absolute top-4 right-4 z-10">
            <motion.div
              className={`px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r ${qualityBadge.color} text-white shadow-lg`}
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.2, type: "spring" }}
            >
              {qualityBadge.label}
            </motion.div>
          </div>
        )}

        {/* Card content */}
        <div className="p-6 space-y-4">
          {/* Hologram + Name section */}
          <div className="flex flex-col items-center space-y-4">
            {/* 3D Hologram */}
            <AgentHologram gender={gender} size="lg" animated={true} />
            
            {/* Agent name */}
            <div className="text-center">
              <h3 className="text-lg font-bold text-white group-hover:text-transparent 
                           group-hover:bg-clip-text group-hover:bg-gradient-to-r 
                           group-hover:from-blue-400 group-hover:to-cyan-300 transition-all">
                {agent.name}
              </h3>
              {agent.industry && (
                <p className="text-sm text-slate-400 mt-1">{agent.industry}</p>
              )}
            </div>
          </div>

          {/* Stats chips */}
          <div className="grid grid-cols-2 gap-2">
            {/* Total Calls */}
            {agent.total_calls !== undefined && (
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-700/40 rounded-lg border border-slate-600/30">
                <Phone className="w-4 h-4 text-blue-400" />
                <div>
                  <p className="text-xs text-slate-400">Calls</p>
                  <p className="text-sm font-bold text-white">{agent.total_calls.toLocaleString()}</p>
                </div>
              </div>
            )}

            {/* Conversion Rate */}
            {agent.conversion_rate !== undefined && (
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-700/40 rounded-lg border border-slate-600/30">
                <TrendingUp className="w-4 h-4 text-green-400" />
                <div>
                  <p className="text-xs text-slate-400">Conv.</p>
                  <p className="text-sm font-bold text-white">{agent.conversion_rate.toFixed(1)}%</p>
                </div>
              </div>
            )}
          </div>

          {/* Last used date */}
          <div className="flex items-center justify-center gap-2 text-xs text-slate-400 pt-2 border-t border-slate-700/50">
            <Calendar className="w-3.5 h-3.5" />
            <span>Last used: {formatDate(agent.last_used_at)}</span>
          </div>

          {/* Action buttons */}
          <div className="space-y-2">
            {/* Primary action - Preview Details */}
            <motion.button
              onClick={() => setShowPreview(!showPreview)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 
                       bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500
                       text-white font-medium rounded-xl transition-all duration-200
                       shadow-lg shadow-purple-500/20 hover:shadow-purple-500/40"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <span>{showPreview ? 'Hide' : 'Preview'} Details</span>
              <motion.div animate={{ rotate: showPreview ? 180 : 0 }}>
                <ChevronRight className="w-4 h-4" />
              </motion.div>
            </motion.button>

            {/* Secondary action - Select */}
            {onSelect && (
              <motion.button
                onClick={() => onSelect(agent.id)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2
                         bg-slate-700/60 hover:bg-slate-600/60 text-slate-200
                         font-medium rounded-xl transition-all duration-200
                         border border-slate-600/40 hover:border-slate-500/60"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <span>Select Agent</span>
              </motion.button>
            )}
          </div>

          {/* Preview Details Panel - Expands inside the card */}
          <AnimatePresence>
            {showPreview && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
                className="mt-4 pt-4 border-t border-slate-700/50 space-y-3"
              >
                {/* Agent summary/description */}
                <div className="text-sm text-slate-300 space-y-2">
                  {agent.industry && (
                    <div>
                      <p className="text-xs text-slate-400 font-medium">Industry</p>
                      <p className="text-slate-200">{agent.industry}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-slate-400 font-medium">Created</p>
                    <p className="text-slate-200">{formatDate(agent.created_at)}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <div className="bg-slate-700/30 rounded-lg p-2">
                      <p className="text-xs text-slate-400">Total Calls</p>
                      <p className="text-lg font-bold text-blue-400">{(agent.total_calls || 0).toLocaleString()}</p>
                    </div>
                    <div className="bg-slate-700/30 rounded-lg p-2">
                      <p className="text-xs text-slate-400">Success Rate</p>
                      <p className="text-lg font-bold text-green-400">{(agent.conversion_rate || 0).toFixed(1)}%</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Master Admin Actions */}
          {isMasterAdmin && showActions && (
            <motion.div
              className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-slate-900/95 via-slate-800/90 to-transparent 
                       backdrop-blur-sm p-4 border-t border-slate-700/50"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.2 }}
            >
              <div className="grid grid-cols-4 gap-2">
                {onEdit && (
                  <button
                    onClick={() => onEdit(agent.id)}
                    className="flex flex-col items-center justify-center gap-1 p-2 
                             bg-slate-700/60 hover:bg-blue-600/40 rounded-lg transition-colors"
                    title="Edit agent"
                  >
                    <Edit3 className="w-4 h-4 text-blue-400" />
                    <span className="text-xs text-slate-300">Edit</span>
                  </button>
                )}
                {onDuplicate && (
                  <button
                    onClick={() => onDuplicate(agent.id)}
                    className="flex flex-col items-center justify-center gap-1 p-2 
                             bg-slate-700/60 hover:bg-green-600/40 rounded-lg transition-colors"
                    title="Duplicate agent"
                  >
                    <Copy className="w-4 h-4 text-green-400" />
                    <span className="text-xs text-slate-300">Copy</span>
                  </button>
                )}
                {onArchive && (
                  <button
                    onClick={() => onArchive(agent.id)}
                    className="flex flex-col items-center justify-center gap-1 p-2 
                             bg-slate-700/60 hover:bg-yellow-600/40 rounded-lg transition-colors"
                    title="Archive agent"
                  >
                    <Archive className="w-4 h-4 text-yellow-400" />
                    <span className="text-xs text-slate-300">Archive</span>
                  </button>
                )}
                {onDelete && (
                  <button
                    onClick={() => onDelete(agent.id)}
                    className="flex flex-col items-center justify-center gap-1 p-2 
                             bg-slate-700/60 hover:bg-red-600/40 rounded-lg transition-colors"
                    title="Delete agent"
                  >
                    <Trash2 className="w-4 h-4 text-red-400" />
                    <span className="text-xs text-slate-300">Delete</span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </div>

        {/* Hover glow effect */}
        <div className={`absolute inset-0 bg-gradient-to-br ${gender === 'male' ? 'from-blue-500/0 to-cyan-500/0' : 'from-pink-500/0 to-purple-500/0'} 
                      group-hover:from-blue-500/5 group-hover:to-cyan-500/5 
                      transition-all duration-300 pointer-events-none rounded-2xl`} />
      </div>

      {/* Subtle outer glow on hover */}
      <div className={`absolute -inset-0.5 bg-gradient-to-r ${gender === 'male' ? 'from-blue-600 to-cyan-600' : 'from-pink-600 to-purple-600'} 
                    rounded-2xl opacity-0 group-hover:opacity-20 blur-xl transition-opacity duration-300 -z-10`} />
    </motion.div>
  );
}
