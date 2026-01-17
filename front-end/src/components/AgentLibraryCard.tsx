import { motion } from 'framer-motion';
import { Phone, TrendingUp, Star, Trash2 } from 'lucide-react';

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
  onDelete,
  isMasterAdmin = false
}: AgentLibraryCardProps) {
  const gender = agent.voice_gender || 'male';

  const getQualityBadge = (score?: number) => {
    if (!score) return null;
    if (score >= 90) return { label: 'Elite', color: 'bg-gradient-to-r from-yellow-500 to-orange-400' };
    if (score >= 75) return { label: 'Excellent', color: 'bg-gradient-to-r from-green-500 to-emerald-400' };
    if (score >= 60) return { label: 'Good', color: 'bg-gradient-to-r from-blue-500 to-cyan-400' };
    return { label: 'Learning', color: 'bg-gradient-to-r from-slate-500 to-slate-400' };
  };

  const qualityBadge = getQualityBadge(agent.quality_score);

  return (
    <motion.div
      className="group relative"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ scale: 1.01 }}
      transition={{ duration: 0.15 }}
    >
      <button
        onClick={() => onSelect?.(agent.id)}
        className={`w-full text-left relative bg-slate-800/60 backdrop-blur-xl rounded-xl overflow-hidden
                  transition-all duration-200 p-4
                  ${isSelected 
                    ? 'border-2 border-blue-500 shadow-lg shadow-blue-500/20' 
                    : 'border border-slate-700/40 hover:border-slate-600/60 hover:shadow-md'}`}
      >
        <div className="flex items-center gap-4">
          {/* Compact Avatar */}
          <div className={`relative w-12 h-12 rounded-xl flex-shrink-0 flex items-center justify-center
                        ${gender === 'male' 
                          ? 'bg-gradient-to-br from-blue-500/20 to-cyan-500/20 border border-blue-500/30' 
                          : 'bg-gradient-to-br from-pink-500/20 to-purple-500/20 border border-pink-500/30'}`}>
            <div className={`w-8 h-8 rounded-full ${gender === 'male' ? 'bg-blue-500/40' : 'bg-pink-500/40'} 
                          flex items-center justify-center`}>
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
              </svg>
            </div>
            {isSelected && (
              <motion.div
                className="absolute -top-1 -right-1 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center shadow-lg"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              </motion.div>
            )}
          </div>

          {/* Agent Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="text-sm font-semibold text-white truncate">{agent.name}</h3>
              {qualityBadge && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${qualityBadge.color} text-white`}>
                  {qualityBadge.label}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              {agent.industry && (
                <span className="truncate">{agent.industry}</span>
              )}
              <span className="flex items-center gap-1">
                <Star className="w-3 h-3 text-amber-400" />
                <span className="text-amber-400 font-medium">Curated</span>
              </span>
            </div>
          </div>

          {/* Compact Stats */}
          <div className="flex items-center gap-3 flex-shrink-0">
            {agent.total_calls !== undefined && agent.total_calls > 0 && (
              <div className="text-center px-2">
                <div className="flex items-center gap-1 text-blue-400">
                  <Phone className="w-3 h-3" />
                  <span className="text-sm font-bold">{agent.total_calls >= 1000 ? `${(agent.total_calls/1000).toFixed(1)}k` : agent.total_calls}</span>
                </div>
                <span className="text-[10px] text-slate-500">calls</span>
              </div>
            )}
            {agent.conversion_rate !== undefined && agent.conversion_rate > 0 && (
              <div className="text-center px-2">
                <div className="flex items-center gap-1 text-green-400">
                  <TrendingUp className="w-3 h-3" />
                  <span className="text-sm font-bold">{agent.conversion_rate.toFixed(0)}%</span>
                </div>
                <span className="text-[10px] text-slate-500">success</span>
              </div>
            )}
            
            {/* Delete button for master admin */}
            {isMasterAdmin && onDelete && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(agent.id);
                }}
                className="p-2 hover:bg-red-500/20 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                title="Delete agent"
              >
                <Trash2 className="w-4 h-4 text-red-400" />
              </button>
            )}
          </div>
        </div>
      </button>
    </motion.div>
  );
}
