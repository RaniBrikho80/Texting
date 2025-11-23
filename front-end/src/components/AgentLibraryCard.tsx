import { motion } from 'framer-motion';
import { Eye, Phone, TrendingUp, Calendar, Edit3, Copy, Archive, Trash2 } from 'lucide-react';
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
  onSelect, 
  onViewDetails,
  onEdit,
  onDuplicate,
  onArchive,
  onDelete,
  isMasterAdmin = false
}: AgentLibraryCardProps) {
  const [showActions, setShowActions] = useState(false);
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
      <div className="relative bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 rounded-2xl overflow-hidden
                    shadow-lg group-hover:shadow-2xl group-hover:shadow-blue-500/10 transition-all duration-300">
        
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
            {/* Primary action - View Details */}
            <motion.button
              onClick={() => onViewDetails?.(agent.id)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 
                       bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500
                       text-white font-medium rounded-xl transition-all duration-200
                       shadow-lg shadow-blue-500/20 hover:shadow-blue-500/40"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <Eye className="w-4 h-4" />
              <span>View Details</span>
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
