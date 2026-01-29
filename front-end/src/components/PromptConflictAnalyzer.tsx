import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  AlertTriangle, 
  AlertCircle, 
  Info, 
  Search,
  Loader2,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import { fetchWithAuth } from '../lib/fetchWithAuth';

interface Conflict {
  id: string;
  type: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  promptExcerpt?: string;
  injectionSource?: string;
  recommendation?: string;
}

interface AnalysisResult {
  success: boolean;
  conflicts: Conflict[];
  summary: {
    total: number;
    bySeverity: {
      critical: number;
      warning: number;
      info: number;
    };
    hasBlockingIssues: boolean;
  };
  injectionsSampled: string[];
  analyzedAt: string;
  analysisTimeMs: number;
  error?: string;
}

interface PromptConflictAnalyzerProps {
  agentId: string;
  agentType: 'receptionist' | 'custom_agent' | 'campaign';
  organizationId: string;
  onAnalysisComplete?: (result: AnalysisResult) => void;
}

export function PromptConflictAnalyzer({ 
  agentId, 
  agentType, 
  organizationId,
  onAnalysisComplete 
}: PromptConflictAnalyzerProps) {
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [expandedConflicts, setExpandedConflicts] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async () => {
    setAnalyzing(true);
    setError(null);
    
    try {
      const endpoint = `${import.meta.env.VITE_API_BASE_URL}/api/v1/agents/${agentId}/analyze-conflicts?agentType=${agentType}&organizationId=${organizationId}`;
      
      const response = await fetchWithAuth(endpoint, {
        method: 'POST'
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Analysis failed');
      }

      const data: AnalysisResult = await response.json();
      setResult(data);
      
      if (onAnalysisComplete) {
        onAnalysisComplete(data);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to analyze prompt';
      setError(message);
    } finally {
      setAnalyzing(false);
    }
  };

  const toggleConflict = (id: string) => {
    setExpandedConflicts(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical':
        return <XCircle className="w-5 h-5 text-red-400" />;
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-amber-400" />;
      case 'info':
        return <Info className="w-5 h-5 text-blue-400" />;
      default:
        return <AlertCircle className="w-5 h-5 text-gray-400" />;
    }
  };

  const getSeverityBg = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-red-500/10 border-red-500/30';
      case 'warning':
        return 'bg-amber-500/10 border-amber-500/30';
      case 'info':
        return 'bg-blue-500/10 border-blue-500/30';
      default:
        return 'bg-gray-500/10 border-gray-500/30';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Search className="w-5 h-5 text-purple-400" />
          <span className="text-sm font-medium text-white">Prompt Conflict Analysis</span>
        </div>
        
        <button
          onClick={runAnalysis}
          disabled={analyzing}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600/20 border border-purple-500/30 text-purple-300 hover:bg-purple-600/30 hover:border-purple-400/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {analyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Analyzing...</span>
            </>
          ) : (
            <>
              <Search className="w-4 h-4" />
              <span>Run Analysis</span>
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
          {error}
        </div>
      )}

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-4"
          >
            <div className="flex items-center gap-4 p-3 rounded-lg bg-white/5 border border-white/10">
              {result.summary?.total === 0 ? (
                <div className="flex items-center gap-2 text-green-400">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="font-medium">No conflicts detected</span>
                </div>
              ) : (
                <div className="flex items-center gap-4 text-sm">
                  <span className="text-white/60">Found:</span>
                  {result.summary?.bySeverity?.critical > 0 && (
                    <span className="flex items-center gap-1 text-red-400">
                      <XCircle className="w-4 h-4" />
                      {result.summary.bySeverity.critical} critical
                    </span>
                  )}
                  {result.summary?.bySeverity?.warning > 0 && (
                    <span className="flex items-center gap-1 text-amber-400">
                      <AlertTriangle className="w-4 h-4" />
                      {result.summary.bySeverity.warning} warnings
                    </span>
                  )}
                  {result.summary?.bySeverity?.info > 0 && (
                    <span className="flex items-center gap-1 text-blue-400">
                      <Info className="w-4 h-4" />
                      {result.summary.bySeverity.info} suggestions
                    </span>
                  )}
                </div>
              )}
              
              <span className="ml-auto text-xs text-white/40">
                Analyzed in {result.analysisTimeMs}ms
              </span>
            </div>

            {result.conflicts?.length > 0 && (
              <div className="space-y-2">
                {result.conflicts.map((conflict) => (
                  <motion.div
                    key={conflict.id}
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-lg border ${getSeverityBg(conflict.severity)}`}
                  >
                    <button
                      onClick={() => toggleConflict(conflict.id)}
                      className="w-full flex items-center gap-3 p-3 text-left"
                    >
                      {getSeverityIcon(conflict.severity)}
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-white text-sm">
                          {conflict.title}
                        </div>
                        <div className="text-xs text-white/60 truncate">
                          {conflict.injectionSource && `Source: ${conflict.injectionSource}`}
                        </div>
                      </div>
                      {expandedConflicts.has(conflict.id) ? (
                        <ChevronUp className="w-4 h-4 text-white/40" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-white/40" />
                      )}
                    </button>
                    
                    <AnimatePresence>
                      {expandedConflicts.has(conflict.id) && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="px-3 pb-3 space-y-2"
                        >
                          <p className="text-sm text-white/80">
                            {conflict.description}
                          </p>
                          
                          {conflict.promptExcerpt && (
                            <div className="p-2 rounded bg-black/30 text-xs font-mono text-white/60 overflow-x-auto">
                              <span className="text-white/40">From prompt: </span>
                              "{conflict.promptExcerpt}"
                            </div>
                          )}
                          
                          {conflict.recommendation && (
                            <div className="p-2 rounded bg-green-500/10 border border-green-500/20">
                              <span className="text-xs text-green-400 font-medium">Recommendation: </span>
                              <span className="text-xs text-green-300">{conflict.recommendation}</span>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                ))}
              </div>
            )}

            {result.injectionsSampled?.length > 0 && (
              <div className="text-xs text-white/40">
                Checked against: {result.injectionsSampled.join(', ')}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
