import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Filter, X, TrendingUp, Star, Zap, Sparkles } from 'lucide-react';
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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'popular' | 'performance'>('recent');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  const handleSelectAgent = (agentId: string) => {
    setSelectedAgentId(agentId);
    onSelectAgent?.(agentId);
  };

  const industries = useMemo(() => {
    const uniqueIndustries = new Set(agents.map(a => a.industry).filter(Boolean));
    return ['all', ...Array.from(uniqueIndustries)];
  }, [agents]);

  const filteredAgents = useMemo(() => {
    let filtered = agents.filter(agent => {
      const matchesSearch = !searchQuery || 
        agent.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        agent.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        agent.ai_generated_summary?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesIndustry = selectedIndustry === 'all' || agent.industry === selectedIndustry;

      return matchesSearch && matchesIndustry;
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
  }, [agents, searchQuery, selectedIndustry, sortBy]);

  const avgPerformance = agents.length > 0 
    ? agents.reduce((sum, a) => sum + (a.performance_metrics?.success_rate || 0), 0) / agents.length 
    : 0;

  const totalCampaigns = agents.reduce((sum, a) => sum + (a.usage_count || 0), 0);

  return (
    <div className="space-y-4">
      {/* Compact Single-Row Stats Header */}
      <div className="flex items-center justify-between gap-4 py-2 px-3 bg-slate-800/40 rounded-xl border border-slate-700/30">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-blue-400" />
            <span className="text-lg font-bold text-white">{agents.length}</span>
            <span className="text-xs text-slate-400">agents</span>
          </div>
          
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-green-400" />
            <span className="text-lg font-bold text-white">{avgPerformance.toFixed(0)}%</span>
            <span className="text-xs text-slate-400">avg</span>
          </div>

          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-purple-400" />
            <span className="text-lg font-bold text-white">{totalCampaigns}</span>
            <span className="text-xs text-slate-400">campaigns</span>
          </div>
        </div>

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

      {/* Search and Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search agents by name or description..."
            className="w-full pl-12 pr-10 py-2.5 bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 
                     rounded-xl text-white placeholder-slate-400 focus:outline-none focus:ring-2 
                     focus:ring-blue-500/50 focus:border-blue-500/50 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-700 rounded-lg transition-colors"
            >
              <X className="w-4 h-4 text-slate-400" />
            </button>
          )}
        </div>

        <div className="relative">
          <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          <select
            value={selectedIndustry}
            onChange={(e) => setSelectedIndustry(e.target.value)}
            className="pl-12 pr-8 py-2.5 bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 
                     rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 
                     focus:border-blue-500/50 transition-all appearance-none cursor-pointer min-w-[180px]"
          >
            {industries.map(industry => (
              <option key={industry} value={industry}>
                {industry === 'all' ? 'All Industries' : industry.charAt(0).toUpperCase() + industry.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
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
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-12 space-y-4"
        >
          <div className="w-20 h-20 bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 
                        rounded-full flex items-center justify-center mx-auto">
            <Search className="w-10 h-10 text-slate-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white mb-2">No agents found</h3>
            <p className="text-slate-400">Try adjusting your search or filters</p>
          </div>
        </motion.div>
      )}

      {/* Agent Grid */}
      {!loading && filteredAgents.length > 0 && (
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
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

      {/* Results count */}
      {!loading && filteredAgents.length > 0 && (
        <div className="text-center">
          <p className="text-sm text-slate-400">
            Showing {filteredAgents.length} of {agents.length} agents
          </p>
        </div>
      )}
    </div>
  );
}
