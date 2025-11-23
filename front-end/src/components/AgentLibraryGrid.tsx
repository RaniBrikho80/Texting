import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Filter, X, TrendingUp, Calendar, Zap } from 'lucide-react';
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

  // Handle view details - select the agent and call parent handler
  const handleViewDetails = (agentId: string) => {
    setSelectedAgentId(agentId);
    onViewDetails?.(agentId);
  };

  // Get unique industries from agents
  const industries = useMemo(() => {
    const uniqueIndustries = new Set(agents.map(a => a.industry).filter(Boolean));
    return ['all', ...Array.from(uniqueIndustries)];
  }, [agents]);

  // Filter and sort agents
  const filteredAgents = useMemo(() => {
    let filtered = agents.filter(agent => {
      // Search filter
      const matchesSearch = !searchQuery || 
        agent.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        agent.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        agent.ai_generated_summary?.toLowerCase().includes(searchQuery.toLowerCase());

      // Industry filter
      const matchesIndustry = selectedIndustry === 'all' || agent.industry === selectedIndustry;

      return matchesSearch && matchesIndustry;
    });

    // Sort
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

  return (
    <div className="space-y-6">
      {/* Header with Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-500/20 rounded-lg flex items-center justify-center">
              <Zap className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Total Agents</p>
              <p className="text-2xl font-bold text-white">{agents.length}</p>
            </div>
          </div>
        </div>

        <div className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-green-500/20 rounded-lg flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Avg Performance</p>
              <p className="text-2xl font-bold text-white">
                {agents.length > 0 
                  ? (agents.reduce((sum, a) => sum + (a.performance_metrics?.success_rate || 0), 0) / agents.length).toFixed(1) 
                  : '0'}%
              </p>
            </div>
          </div>
        </div>

        <div className="bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-500/20 rounded-lg flex items-center justify-center">
              <Calendar className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Total Campaigns</p>
              <p className="text-2xl font-bold text-white">
                {agents.reduce((sum, a) => sum + (a.usage_count || 0), 0)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col md:flex-row gap-4">
        {/* Search */}
        <div className="flex-1 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search agents by name or description..."
            className="w-full pl-12 pr-10 py-3 bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 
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

        {/* Industry Filter */}
        <div className="relative">
          <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          <select
            value={selectedIndustry}
            onChange={(e) => setSelectedIndustry(e.target.value)}
            className="pl-12 pr-8 py-3 bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 
                     rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 
                     focus:border-blue-500/50 transition-all appearance-none cursor-pointer min-w-[200px]"
          >
            {industries.map(industry => (
              <option key={industry} value={industry}>
                {industry === 'all' ? 'All Industries' : industry.charAt(0).toUpperCase() + industry.slice(1)}
              </option>
            ))}
          </select>
        </div>

        {/* Sort */}
        <div className="relative">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'recent' | 'popular' | 'performance')}
            className="px-4 py-3 bg-slate-800/60 backdrop-blur-xl border border-slate-700/40 
                     rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 
                     focus:border-blue-500/50 transition-all appearance-none cursor-pointer min-w-[180px]"
          >
            <option value="recent">Most Recent</option>
            <option value="popular">Most Popular</option>
            <option value="performance">Best Performance</option>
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
      {!loading && filteredAgents.length === 0 && (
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
            <p className="text-slate-400">
              {searchQuery || selectedIndustry !== 'all'
                ? 'Try adjusting your search or filters'
                : 'Create your first AI agent to get started'}
            </p>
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
                onSelect={onSelectAgent}
                onViewDetails={handleViewDetails}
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
