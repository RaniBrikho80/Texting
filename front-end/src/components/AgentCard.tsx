import { motion } from 'framer-motion';
import { Bot, TrendingUp, Calendar, Tag, CheckCircle2, ArrowRight } from 'lucide-react';

interface AgentCardProps {
  agent: {
    id: string;
    name: string;
    description?: string;
    ai_generated_summary?: string;
    custom_icon?: string;
    use_case_tags?: string[];
    success_kpi_type: string;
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
  showActions?: boolean;
  compact?: boolean;
}

const KPI_LABELS: Record<string, { label: string; icon: string; badgeClasses: string; textClasses: string }> = {
  transfers_completed: { 
    label: 'Transfers', 
    icon: '📞', 
    badgeClasses: 'bg-blue-50 border-blue-200',
    textClasses: 'text-blue-700'
  },
  interest_expressed: { 
    label: 'Interest', 
    icon: '⭐', 
    badgeClasses: 'bg-purple-50 border-purple-200',
    textClasses: 'text-purple-700'
  },
  appointments_set: { 
    label: 'Appointments', 
    icon: '📅', 
    badgeClasses: 'bg-green-50 border-green-200',
    textClasses: 'text-green-700'
  },
  information_captured: { 
    label: 'Info Captured', 
    icon: '📋', 
    badgeClasses: 'bg-orange-50 border-orange-200',
    textClasses: 'text-orange-700'
  },
  positive_sentiment: { 
    label: 'Sentiment', 
    icon: '💚', 
    badgeClasses: 'bg-emerald-50 border-emerald-200',
    textClasses: 'text-emerald-700'
  }
};

export function AgentCard({ agent, onSelect, onEdit, showActions = true, compact = false }: AgentCardProps) {
  const kpiInfo = KPI_LABELS[agent.success_kpi_type] || KPI_LABELS.transfers_completed;
  
  const successRate = agent.performance_metrics?.success_rate || 0;
  const hasPerformanceData = (agent.performance_metrics?.total_connected_calls || 0) > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4, boxShadow: '0 20px 40px rgba(0,0,0,0.1)' }}
      transition={{ duration: 0.2 }}
      className="bg-white rounded-xl border border-gray-200 overflow-hidden group cursor-pointer"
      onClick={() => onSelect && onSelect(agent.id)}
    >
      {/* Header with Icon and Name */}
      <div className="p-6 pb-4">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-2xl shadow-lg">
              {agent.custom_icon || '🤖'}
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 text-lg group-hover:text-indigo-600 transition-colors">
                {agent.name}
              </h3>
              {agent.industry && (
                <p className="text-xs text-gray-500 mt-0.5">
                  {agent.industry.charAt(0).toUpperCase() + agent.industry.slice(1)}
                </p>
              )}
            </div>
          </div>
          
          {/* Success KPI Badge */}
          <div className={`px-3 py-1.5 rounded-full border flex items-center gap-1.5 ${kpiInfo.badgeClasses}`}>
            <span className="text-sm">{kpiInfo.icon}</span>
            <span className={`text-xs font-medium ${kpiInfo.textClasses}`}>
              {kpiInfo.label}
            </span>
          </div>
        </div>

        {/* AI-Generated Summary */}
        {agent.ai_generated_summary && !compact && (
          <p className="text-sm text-gray-600 leading-relaxed mb-4 line-clamp-3">
            {agent.ai_generated_summary}
          </p>
        )}

        {/* Manual Description (fallback) */}
        {!agent.ai_generated_summary && agent.description && !compact && (
          <p className="text-sm text-gray-600 leading-relaxed mb-4 line-clamp-3">
            {agent.description}
          </p>
        )}

        {/* Tags */}
        {agent.use_case_tags && agent.use_case_tags.length > 0 && !compact && (
          <div className="flex flex-wrap gap-2 mb-4">
            {agent.use_case_tags.slice(0, 3).map((tag, index) => (
              <span 
                key={index}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 rounded-full text-xs text-gray-700"
              >
                <Tag className="w-3 h-3" />
                {tag}
              </span>
            ))}
            {agent.use_case_tags.length > 3 && (
              <span className="inline-flex items-center px-2.5 py-1 bg-gray-100 rounded-full text-xs text-gray-500">
                +{agent.use_case_tags.length - 3} more
              </span>
            )}
          </div>
        )}
      </div>

      {/* Performance Stats */}
      {hasPerformanceData && !compact && (
        <div className="px-6 pb-4">
          <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-lg p-4 border border-indigo-100">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <div className="flex items-center gap-1 text-xs text-gray-600 mb-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Success Rate
                </div>
                <div className="text-xl font-bold text-indigo-600">
                  {successRate.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-600 mb-1">Connected Calls</div>
                <div className="text-xl font-bold text-gray-900">
                  {agent.performance_metrics?.total_connected_calls || 0}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-600 mb-1">Achieved KPI</div>
                <div className="text-xl font-bold text-green-600">
                  {agent.performance_metrics?.total_kpi_achieved || 0}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer with Usage Stats */}
      <div className="px-6 py-3 bg-gray-50 border-t border-gray-100">
        <div className="flex items-center justify-between text-xs text-gray-500">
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
              className="flex items-center gap-1 text-indigo-600 hover:text-indigo-700 font-medium transition-colors"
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
