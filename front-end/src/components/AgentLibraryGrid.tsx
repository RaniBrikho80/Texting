import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Star } from 'lucide-react';
import { AgentLibraryCard } from './AgentLibraryCard';

interface Agent {
  id: string;
  name: string;
  description?: string;
  ai_generated_summary?: string;
  custom_icon?: string;
  use_case_tags?: string[];
  success_kpi_type?: string;
  usage_count?: number;
  last_used_at?: string;
  performance_metrics?: {
    success_rate?: number;
    total_connected_calls?: number;
    total_kpi_achieved?: number;
  };
  industry?: string;
  approved_at?: string;
  voice_settings?: {
    voice_id?: string;
    voice_gender?: 'male' | 'female';
  };
}

interface AgentLibraryGridProps {
  agents: Agent[];
  loading?: boolean;
  onSelectAgent?: (agentId: string) => void;
  onViewDetails?: (agentId: string) => void;
  onEdit?: (agentId: string) => void;
  onDuplicate?: (agentId: string) => void;
  onArchive?: (agentId: string) => void;
  onDelete?: (agentId: string) => void;
  isMasterAdmin?: boolean;
}

export function AgentLibraryGrid({
  agents,
  loading = false,
  onSelectAgent,
  onViewDetails,
  onEdit,
  onDuplicate,
  onArchive,
  onDelete,
  isMasterAdmin = false
}: AgentLibraryGridProps) {
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  const handleSelectAgent = (agentId: string) => {
    setSelectedAgentId(agentId);
    onSelectAgent?.(agentId);
  };

  const sortedAgents = useMemo(() => {
    return [...agents].sort((a, b) => {
      return new Date(b.last_used_at || b.approved_at || 0).getTime() - 
             new Date(a.last_used_at || a.approved_at || 0).getTime();
    });
  }, [agents]);

  return (
    <div className="h-full flex flex-col">
      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
        </div>
      )}

      {/* Empty State */}
      {!loading && sortedAgents.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-12 px-6 bg-gradient-to-br from-slate-800/40 to-slate-900/40 
                   rounded-xl border border-slate-700/30"
        >
          <div className="w-16 h-16 bg-gradient-to-br from-amber-500/20 to-orange-500/20 
                        rounded-full flex items-center justify-center mx-auto mb-4 
                        border border-amber-500/30">
            <Sparkles className="w-8 h-8 text-amber-400" />
          </div>
          <h3 className="text-lg font-semibold text-white mb-2">Your Agent Library is Empty</h3>
          <p className="text-slate-400 text-sm max-w-md mx-auto mb-4">
            When our prompt engineers create and curate high-performing agents for your campaigns, 
            they'll appear here for instant reuse.
          </p>
          <div className="flex items-center justify-center gap-2 text-xs text-amber-400">
            <Star className="w-3 h-3" />
            <span>Expert-curated agents save you time and deliver proven results</span>
          </div>
        </motion.div>
      )}

      {/* Agent Grid - Full height, scrollable */}
      {!loading && sortedAgents.length > 0 && (
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 flex-1"
          layout
        >
          <AnimatePresence mode="popLayout">
            {sortedAgents.map((agent) => (
              <AgentLibraryCard
                key={agent.id}
                agent={{
                  id: agent.id,
                  name: agent.name,
                  voice_gender: agent.voice_settings?.voice_gender || 'male',
                  industry: agent.industry,
                  created_at: agent.approved_at,
                  last_used_at: agent.last_used_at,
                  total_calls: agent.performance_metrics?.total_connected_calls,
                  conversion_rate: agent.performance_metrics?.success_rate,
                  quality_score: agent.performance_metrics?.success_rate
                }}
                isSelected={selectedAgentId === agent.id}
                onSelect={handleSelectAgent}
                onViewDetails={onViewDetails}
                onEdit={onEdit}
                onDuplicate={onDuplicate}
                onArchive={onArchive}
                onDelete={onDelete}
                isMasterAdmin={isMasterAdmin}
              />
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}
