import { motion } from 'framer-motion';
import { AgentHologram } from './AgentHologram';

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
  onSelect
}: AgentLibraryCardProps) {
  const gender = agent.voice_gender || 'male';

  return (
    <motion.button
      type="button"
      onClick={() => onSelect?.(agent.id)}
      className="group relative w-full text-left"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4, scale: 1.02 }}
      transition={{ duration: 0.2 }}
    >
      {/* Glassmorphic card - focused on hologram */}
      <div className={`relative bg-slate-800/60 backdrop-blur-xl rounded-2xl overflow-hidden
                    shadow-lg group-hover:shadow-2xl transition-all duration-300 p-6
                    ${isSelected 
                      ? 'border-2 border-blue-500 shadow-2xl shadow-blue-500/30' 
                      : 'border border-slate-700/40 group-hover:shadow-blue-500/10'}`}>
        
        {/* Selection indicator - top left corner */}
        {isSelected && (
          <div className="absolute top-3 left-3 z-10">
            <motion.div
              className="w-7 h-7 bg-blue-500 rounded-full flex items-center justify-center shadow-lg shadow-blue-500/50"
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 200 }}
            >
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            </motion.div>
          </div>
        )}

        {/* Card content - centered hologram */}
        <div className="flex flex-col items-center py-2">
          {/* Large Hologram - dominant visual element */}
          <AgentHologram gender={gender} size="xl" animated={true} />
          
          {/* Agent name */}
          <div className="text-center mt-4">
            <h3 className="text-lg font-bold text-white group-hover:text-transparent 
                         group-hover:bg-clip-text group-hover:bg-gradient-to-r 
                         group-hover:from-blue-400 group-hover:to-cyan-300 transition-all">
              {agent.name}
            </h3>
          </div>
        </div>

        {/* Hover glow effect */}
        <div className={`absolute inset-0 bg-gradient-to-br ${gender === 'male' ? 'from-blue-500/0 to-cyan-500/0' : 'from-pink-500/0 to-purple-500/0'} 
                      group-hover:from-blue-500/5 group-hover:to-cyan-500/5 
                      transition-all duration-300 pointer-events-none rounded-2xl`} />
      </div>

      {/* Subtle outer glow on hover */}
      <div className={`absolute -inset-0.5 bg-gradient-to-r ${gender === 'male' ? 'from-blue-600 to-cyan-600' : 'from-pink-600 to-purple-600'} 
                    rounded-2xl opacity-0 group-hover:opacity-20 blur-xl transition-opacity duration-300 -z-10`} />
    </motion.button>
  );
}
