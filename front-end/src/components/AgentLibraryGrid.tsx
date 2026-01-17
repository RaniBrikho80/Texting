import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Zap, TrendingUp, Star, Sparkles } from 'lucide-react';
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
  onDelete,
  isMasterAdmin = false
}: AgentLibraryGridProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'popular' | 'performance'>('recent');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  const handleSelectAgent = (agentId: string) => {
    setSelectedAgentId(agentId);
    onSelectAgent?.(agentId);
  };

  const filteredAgents = useMemo(() => {
    let filtered = agents.filter(agent => {
      const matchesSearch = !searchQuery || 
        agent.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        agent.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        agent.industry?.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesSearch;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'recent') {
        return new Date(b.last_used_at || b.approved_at || 0).getTime() - 
               new Date(a.last_used_at || a.approved_at || 0).getTime();
      } else if (sortBy === 'popular') {
        return (b.usage_count || 0) - (a.usage_count || 0);
      } else {
        return (b.performance_metrics?.success_rate || 0) - (a.performance_metrics?.success_rate || 0);
      }
    });

    return filtered;
  }, [agents, searchQuery, sortBy]);

  const avgPerformance = agents.length > 0 
    ? agents.reduce((sum, a) => sum + (a.performance_metrics?.success_rate || 0), 0) / agents.length 
    : 0;

  const totalCampaigns = agents.reduce((sum, a) => sum + (a.usage_count || 0), 0);

  return (
    <div className="space-y-4">
      {/* Compact Header Stats Row */}
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-700/40">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-500/20 rounded-lg flex items-center justify-center">
              <Zap className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <span className="text-xl font-bold text-white">{agents.length}</span>
              <span className="text-xs text-slate-400 ml-1">agents</span>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-green-500/20 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-green-400" />
            </div>
            <div>
              <span className="text-xl font-bold text-white">{avgPerformance.toFixed(0)}%</span>
              <span className="text-xs text-slate-400 ml-1">avg success</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-purple-500/20 rounded-lg flex items-center justify-center">
              <Star className="w-4 h-4 text-purple-400" />
            </div>
            <div>
              <span className="text-xl font-bold text-white">{totalCampaigns}</span>
              <span className="text-xs text-slate-400 ml-1">campaigns</span>
            </div>
          </div>
        </div>

        {/* Sort dropdown */}
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'recent' | 'popular' | 'performance')}
          className="px-3 py-1.5 bg-slate-700/50 border border-slate-600/50 rounded-lg text-sm text-white 
                   focus:outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer"
        >
          <option value="recent">Most Recent</option>
          <option value="popular">Most Popular</option>
          <option value="performance">Best Performance</option>
        </select>
      </div>

      {/* Compact Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search agents..."
          className="w-full pl-10 pr-4 py-2 bg-slate-800/40 border border-slate-700/40 
                   rounded-lg text-sm text-white placeholder-slate-400 focus:outline-none 
                   focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/30"
        />
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center py-8">
          <div className="w-8 h-8 border-3 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
        </div>
      )}

      {/* Empty State */}
      {!loading && filteredAgents.length === 0 && agents.length === 0 && (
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

      {/* No search results */}
      {!loading && filteredAgents.length === 0 && agents.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-8"
        >
          <p className="text-slate-400">No agents match your search</p>
        </motion.div>
      )}

      {/* Agent List - Compact vertical layout for maximum visibility */}
      {!loading && filteredAgents.length > 0 && (
        <motion.div
          className="space-y-2"
          layout
        >
          <AnimatePresence mode="popLayout">
            {filteredAgents.map((agent) => (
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
                onDelete={onDelete}
                isMasterAdmin={isMasterAdmin}
              />
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Results count */}
      {!loading && filteredAgents.length > 0 && (
        <div className="text-center pt-2">
          <p className="text-xs text-slate-500">
            Showing {filteredAgents.length} of {agents.length} curated agents
          </p>
        </div>
      )}
    </div>
  );
}
