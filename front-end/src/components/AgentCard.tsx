import { motion } from 'framer-motion';
import { Bot, TrendingUp, Calendar, Tag, CheckCircle2, ArrowRight, Trash2 } from 'lucide-react';

interface AgentCardProps {
  agent: {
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
  };
  onSelect?: (agentId: string) => void;
  onEdit?: (agentId: string) => void;
  onDelete?: (agentId: string) => void;
  showActions?: boolean;
  showDeleteButton?: boolean;
  compact?: boolean;
  isSelected?: boolean;
}

const KPI_LABELS: Record<string, { label: string; icon: string; badgeClasses: string; textClasses: string }> = {
  transfers_completed: { 
    label: 'Transfers', 
    icon: '📞', 
    badgeClasses: 'bg-blue-500/20 border-blue-500/30',
    textClasses: 'text-blue-400'
  },
  interest_expressed: { 
    label: 'Interest', 
    icon: '⭐', 
    badgeClasses: 'bg-green-500/20 border-green-500/30',
    textClasses: 'text-green-400'
  },
  appointments_set: { 
    label: 'Appointments', 
    icon: '📅', 
    badgeClasses: 'bg-purple-500/20 border-purple-500/30',
    textClasses: 'text-purple-400'
  },
  information_captured: { 
    label: 'Info Captured', 
    icon: '📋', 
    badgeClasses: 'bg-orange-500/20 border-orange-500/30',
    textClasses: 'text-orange-400'
  },
  positive_sentiment: { 
    label: 'Sentiment', 
    icon: '💚', 
    badgeClasses: 'bg-yellow-500/20 border-yellow-500/30',
    textClasses: 'text-yellow-400'
  }
};

export function AgentCard({ agent, onSelect, onEdit, onDelete, showActions = true, showDeleteButton = false, compact = false, isSelected = false }: AgentCardProps) {
  const kpiInfo = agent.success_kpi_type ? KPI_LABELS[agent.success_kpi_type] : null;
  
  const successRate = agent.performance_metrics?.success_rate || 0;
  const hasPerformanceData = (agent.performance_metrics?.total_connected_calls || 0) > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4, scale: 1.02 }}
      transition={{ duration: 0.2 }}
      className={`rounded-xl border-2 overflow-hidden group cursor-pointer transition-all duration-200 relative
        ${isSelected 
          ? 'bg-gradient-to-br from-[#5B7A9F]/20 to-[#4A6B8A]/20 border-[#6A8AAF] shadow-lg shadow-[#6A8AAF]/20' 
          : 'bg-[#1A2332] border-[#2A3F5F] hover:border-[#3D5573] hover:shadow-md'
        }`}
      onClick={() => onSelect && onSelect(agent.id)}
    >
      {/* Delete Button (Top Right Corner) */}
      {showDeleteButton && onDelete && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete(agent.id);
          }}
          className="absolute top-3 right-3 z-10 w-8 h-8 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 hover:border-red-500/50 rounded-lg flex items-center justify-center text-red-400 hover:text-red-300 transition-all opacity-0 group-hover:opacity-100"
          title="Delete agent"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}

      {/* Header with Icon and Name */}
      <div className="p-6 pb-4">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-br from-[#6A8AAF] to-[#5B7A9F] rounded-xl flex items-center justify-center text-2xl shadow-lg">
              {agent.custom_icon || '🤖'}
            </div>
            <div>
              <h3 className="font-semibold text-gray-100 text-lg group-hover:text-[#6A8AAF] transition-colors">
                {agent.name}
              </h3>
              {agent.industry && (
                <p className="text-xs text-gray-400 mt-0.5">
                  {agent.industry.charAt(0).toUpperCase() + agent.industry.slice(1)}
                </p>
              )}
            </div>
          </div>
          
          {/* Success KPI Badge (only show if defined) */}
          {kpiInfo && (
            <div className={`px-3 py-1.5 rounded-full border flex items-center gap-1.5 ${kpiInfo.badgeClasses}`}>
              <span className="text-sm">{kpiInfo.icon}</span>
              <span className={`text-xs font-medium ${kpiInfo.textClasses}`}>
                {kpiInfo.label}
              </span>
            </div>
          )}
        </div>

        {/* AI-Generated Summary */}
        {agent.ai_generated_summary && !compact && (
          <p className="text-sm text-gray-300 leading-relaxed mb-4 line-clamp-3">
            {agent.ai_generated_summary}
          </p>
        )}

        {/* Manual Description (fallback) */}
        {!agent.ai_generated_summary && agent.description && !compact && (
          <p className="text-sm text-gray-300 leading-relaxed mb-4 line-clamp-3">
            {agent.description}
          </p>
        )}

        {/* Tags */}
        {agent.use_case_tags && agent.use_case_tags.length > 0 && !compact && (
          <div className="flex flex-wrap gap-2 mb-4">
            {agent.use_case_tags.slice(0, 3).map((tag, index) => (
              <span 
                key={index}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#2A3F5F] rounded-full text-xs text-gray-300"
              >
                <Tag className="w-3 h-3" />
                {tag}
              </span>
            ))}
            {agent.use_case_tags.length > 3 && (
              <span className="inline-flex items-center px-2.5 py-1 bg-[#2A3F5F] rounded-full text-xs text-gray-400">
                +{agent.use_case_tags.length - 3} more
              </span>
            )}
          </div>
        )}
      </div>

      {/* Performance Stats */}
      {hasPerformanceData && !compact && (
        <div className="px-6 pb-4">
          <div className="bg-gradient-to-r from-[#2A3F5F]/50 to-[#3D5573]/50 rounded-lg p-4 border border-[#3D5573]">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <div className="flex items-center gap-1 text-xs text-gray-400 mb-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Success Rate
                </div>
                <div className="text-xl font-bold text-[#6A8AAF]">
                  {successRate.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-400 mb-1">Connected Calls</div>
                <div className="text-xl font-bold text-gray-100">
                  {agent.performance_metrics?.total_connected_calls || 0}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-400 mb-1">Achieved KPI</div>
                <div className="text-xl font-bold text-green-400">
                  {agent.performance_metrics?.total_kpi_achieved || 0}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer with Usage Stats */}
      <div className="px-6 py-3 bg-[#0F1621] border-t border-[#2A3F5F]">
        <div className="flex items-center justify-between text-xs text-gray-400">
          <div className="flex items-center gap-4">
            {agent.usage_count !== undefined && agent.usage_count > 0 && (
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Used {agent.usage_count} {agent.usage_count === 1 ? 'time' : 'times'}
              </span>
            )}
            {agent.last_used_at && (
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Last: {new Date(agent.last_used_at).toLocaleDateString()}
              </span>
            )}
          </div>
          
          {showActions && onSelect && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSelect(agent.id);
              }}
              className="flex items-center gap-1 text-[#6A8AAF] hover:text-[#7B9BC0] font-medium transition-colors"
            >
              Select
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
