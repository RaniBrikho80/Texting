import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles,
  Building2,
  Phone,
  Mic,
  FileText,
  AlertCircle,
  Target,
  Users,
  CheckCircle,
  MessageSquare,
  Shield,
  Loader2,
  ChevronDown,
  ChevronUp,
  Clock
} from 'lucide-react';
import { fetchWithAuth } from '../lib/fetchWithAuth';

interface SectionItem {
  label: string;
  value: string | string[];
  type?: 'text' | 'list';
}

interface Section {
  id: string;
  title: string;
  icon: string;
  items: SectionItem[];
}

interface IntakeSummary {
  entityType: 'agent' | 'campaign';
  agentType?: string;
  name: string;
  summary: string;
  sections: Section[];
  sessionId: string;
  sessionCreatedAt: string;
  sessionStatus: string;
  rawData?: any;
}

interface AIBriefPanelProps {
  entityId: string;
  entityType: 'agent' | 'campaign';
  className?: string;
}

const iconMap: Record<string, React.ComponentType<any>> = {
  Building2,
  Phone,
  Mic,
  FileText,
  AlertCircle,
  Target,
  Users,
  CheckCircle,
  MessageSquare,
  Shield
};

export function AIBriefPanel({ entityId, entityType, className = '' }: AIBriefPanelProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<IntakeSummary | null>(null);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (entityId) {
      loadIntakeSummary();
    }
  }, [entityId, entityType]);

  const loadIntakeSummary = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const endpoint = entityType === 'agent'
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/intake-summary/agents/${entityId}/intake-summary`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/intake-summary/campaigns/${entityId}/intake-summary`;
      
      const response = await fetchWithAuth(endpoint);
      
      if (!response.ok) {
        throw new Error('Failed to load intake summary');
      }
      
      const data = await response.json();
      
      if (data.success && data.data) {
        setSummary(data.data);
        const allSectionIds = new Set<string>(data.data.sections.map((s: Section) => s.id));
        setExpandedSections(allSectionIds);
      } else {
        setSummary(null);
      }
    } catch (err: any) {
      console.error('[AIBriefPanel] Error loading summary:', err);
      setError(err.message || 'Failed to load intake summary');
    } finally {
      setLoading(false);
    }
  };

  const toggleSection = (sectionId: string) => {
    setExpandedSections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(sectionId)) {
        newSet.delete(sectionId);
      } else {
        newSet.add(sectionId);
      }
      return newSet;
    });
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className={`flex items-center justify-center py-12 ${className}`}>
        <Loader2 className="w-8 h-8 animate-spin text-violet-400" />
        <span className="ml-3 text-gray-400">Loading AI consultation summary...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`flex flex-col items-center justify-center py-12 ${className}`}>
        <AlertCircle className="w-12 h-12 text-red-400 mb-4" />
        <p className="text-red-400 text-center">{error}</p>
        <button
          onClick={loadIntakeSummary}
          className="mt-4 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className={`flex flex-col items-center justify-center py-12 ${className}`}>
        <Sparkles className="w-16 h-16 text-gray-600 mb-4" />
        <h3 className="text-xl font-semibold text-gray-300 mb-2">No AI Brief Available</h3>
        <p className="text-gray-500 text-center max-w-md">
          This {entityType === 'agent' ? 'agent' : 'campaign'} was not created through the AI Consultant flow,
          so there's no consultation summary to display.
        </p>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      <div className="bg-gradient-to-r from-violet-900/30 to-purple-900/30 border border-violet-500/30 rounded-xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-violet-500/20 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-6 h-6 text-violet-400" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-xl font-semibold text-white">{summary.name}</h2>
              {summary.agentType && (
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                  summary.agentType === 'custom' 
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                    : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                }`}>
                  {summary.agentType === 'custom' ? 'Custom Agent' : 'Receptionist'}
                </span>
              )}
            </div>
            <p className="text-gray-300 leading-relaxed">{summary.summary}</p>
            <div className="flex items-center gap-4 mt-4 text-sm text-gray-500">
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                <span>Gathered on {formatDate(summary.sessionCreatedAt)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {summary.sections.map((section) => {
          const IconComponent = iconMap[section.icon] || FileText;
          const isExpanded = expandedSections.has(section.id);
          
          return (
            <motion.div
              key={section.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden"
            >
              <button
                onClick={() => toggleSection(section.id)}
                className="w-full flex items-center justify-between p-4 hover:bg-gray-700/30 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-violet-500/10 flex items-center justify-center">
                    <IconComponent className="w-5 h-5 text-violet-400" />
                  </div>
                  <h3 className="text-lg font-medium text-white">{section.title}</h3>
                </div>
                {isExpanded ? (
                  <ChevronUp className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </button>
              
              {isExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="px-4 pb-4"
                >
                  <div className="pl-[52px] space-y-3">
                    {section.items.map((item, idx) => (
                      <div key={idx}>
                        <span className="text-sm text-gray-500">{item.label}</span>
                        {item.type === 'list' && Array.isArray(item.value) ? (
                          <ul className="mt-1 space-y-1">
                            {item.value.map((val, vidx) => (
                              <li key={vidx} className="flex items-start gap-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
                                <span className="text-gray-200">{val}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-gray-200 mt-1">
                            {typeof item.value === 'string' ? item.value : JSON.stringify(item.value)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export default AIBriefPanel;
