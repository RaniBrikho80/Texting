import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Star, ChevronUp, ChevronDown } from 'lucide-react';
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

const CARDS_PER_ROW = 3;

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
  const [currentPage, setCurrentPage] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const isScrollingRef = useRef(false);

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

  const totalPages = Math.ceil(sortedAgents.length / CARDS_PER_ROW);

  const currentRowAgents = useMemo(() => {
    const start = currentPage * CARDS_PER_ROW;
    return sortedAgents.slice(start, start + CARDS_PER_ROW);
  }, [sortedAgents, currentPage]);

  const goToPage = useCallback((page: number) => {
    if (page >= 0 && page < totalPages && !isScrollingRef.current) {
      isScrollingRef.current = true;
      setCurrentPage(page);
      setTimeout(() => {
        isScrollingRef.current = false;
      }, 500);
    }
  }, [totalPages]);

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    if (isScrollingRef.current) return;

    if (e.deltaY > 0 && currentPage < totalPages - 1) {
      goToPage(currentPage + 1);
    } else if (e.deltaY < 0 && currentPage > 0) {
      goToPage(currentPage - 1);
    }
  }, [currentPage, totalPages, goToPage]);

  useEffect(() => {
    const container = containerRef.current;
    if (container) {
      container.addEventListener('wheel', handleWheel, { passive: false });
      return () => container.removeEventListener('wheel', handleWheel);
    }
  }, [handleWheel]);

  useEffect(() => {
    setCurrentPage(0);
  }, [agents.length]);

  return (
    <div ref={containerRef} className="h-full flex flex-col">
      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center flex-1">
          <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
        </div>
      )}

      {/* Empty State */}
      {!loading && sortedAgents.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-12 px-6 bg-gradient-to-br from-slate-800/40 to-slate-900/40 
                   rounded-xl border border-slate-700/30 flex-1 flex flex-col items-center justify-center"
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

      {/* Paginated Agent Grid */}
      {!loading && sortedAgents.length > 0 && (
        <div className="flex-1 flex flex-col">
          {/* Top navigation arrow */}
          {totalPages > 1 && (
            <div className="flex justify-center pb-3">
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 0}
                className={`p-2 rounded-full bg-slate-700/80 backdrop-blur-sm border border-slate-600/50
                         transition-all duration-200
                         ${currentPage === 0 
                           ? 'opacity-30 cursor-not-allowed' 
                           : 'hover:bg-slate-600/80 hover:scale-110 opacity-70 hover:opacity-100'}`}
              >
                <ChevronUp className="w-5 h-5 text-white" />
              </button>
            </div>
          )}

          {/* Cards container with animation and page dots */}
          <div className="flex-1 overflow-hidden flex">
            {/* Cards grid */}
            <div className="flex-1 px-2">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentPage}
                  initial={{ opacity: 0, y: 50 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -50 }}
                  transition={{ 
                    type: "spring",
                    stiffness: 300,
                    damping: 30,
                    duration: 0.4
                  }}
                  className="grid grid-cols-3 gap-4 h-full"
                >
                  {currentRowAgents.map((agent) => (
                    <div key={agent.id} className="aspect-[4/4.2]">
                      <AgentLibraryCard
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
                    </div>
                  ))}
                </motion.div>
              </AnimatePresence>
            </div>
            
            {/* Page indicator dots on the right */}
            {totalPages > 1 && (
              <div className="flex flex-col justify-center gap-2 pl-3 pr-1">
                {Array.from({ length: totalPages }).map((_, i) => (
                  <button
                    key={i}
                    onClick={() => goToPage(i)}
                    className={`w-2 h-2 rounded-full transition-all duration-300
                             ${i === currentPage 
                               ? 'bg-blue-500 scale-125' 
                               : 'bg-slate-600 hover:bg-slate-500'}`}
                    aria-label={`Go to row ${i + 1}`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Bottom navigation arrow */}
          {totalPages > 1 && (
            <div className="flex justify-center pt-3">
              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages - 1}
                className={`p-2 rounded-full bg-slate-700/80 backdrop-blur-sm border border-slate-600/50
                         transition-all duration-200
                         ${currentPage === totalPages - 1 
                           ? 'opacity-30 cursor-not-allowed' 
                           : 'hover:bg-slate-600/80 hover:scale-110 opacity-70 hover:opacity-100'}`}
              >
                <ChevronDown className="w-5 h-5 text-white" />
              </button>
            </div>
          )}

          {/* Page counter */}
          {totalPages > 1 && (
            <div className="text-center pt-2">
              <span className="text-xs text-slate-500">
                {currentPage + 1} / {totalPages}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
