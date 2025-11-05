import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, ChevronDown, ChevronRight, Info, Loader2, AlertCircle } from 'lucide-react';

interface InjectionMetadata {
  name: string;
  description: string;
  entriesCount: number;
  hasContent: boolean;
  injectedAt: string;
  timestamp: string;
}

interface PromptPreviewData {
  rawPrompt: string;
  injectedPrompt: string;
  metadata: {
    agentType: string;
    totalInjections: number;
    totalEntriesInjected: number;
    timestamp: string;
  };
  injections: InjectionMetadata[];
  agent: {
    agent_id: string;
    agent_name: string;
    agent_type: string;
    organization_id: string;
  };
}

interface PromptPreviewPanelProps {
  agentId: string;
  agentType: 'receptionist' | 'campaign' | 'document_collection';
  rawPrompt: string;
  className?: string;
}

export function PromptPreviewPanel({ agentId, agentType, rawPrompt, className = '' }: PromptPreviewPanelProps) {
  const [showInjected, setShowInjected] = useState(false);
  const [previewData, setPreviewData] = useState<PromptPreviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedInjections, setExpandedInjections] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (showInjected && agentId) {
      fetchPromptPreview();
    }
  }, [showInjected, agentId, agentType, rawPrompt]);

  const fetchPromptPreview = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const token = localStorage.getItem('jwt_token');
      const organizationId = localStorage.getItem('current_organization_id');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      if (!organizationId) {
        throw new Error('No organization ID found');
      }

      // POST the current editor content to get real-time preview
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/prompts/${agentId}/preview`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Organization-ID': organizationId
          },
          body: JSON.stringify({
            prompt_content: rawPrompt,
            agent_type: agentType
          })
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch prompt preview');
      }

      const data = await response.json();
      setPreviewData(data);
    } catch (err) {
      console.error('Error fetching prompt preview:', err);
      setError(err instanceof Error ? err.message : 'Failed to load prompt preview');
    } finally {
      setLoading(false);
    }
  };

  const toggleInjectionExpanded = (injectionName: string) => {
    setExpandedInjections(prev => {
      const next = new Set(prev);
      if (next.has(injectionName)) {
        next.delete(injectionName);
      } else {
        next.add(injectionName);
      }
      return next;
    });
  };

  const parseInjectedPrompt = (injectedPrompt: string) => {
    const sections: Array<{ type: 'text' | 'injection'; content: string; metadata?: any }> = [];
    
    const injectionRegex = /<!-- INJECTION_START:({.*?}) -->([\s\S]*?)<!-- INJECTION_END -->/g;
    let lastIndex = 0;
    let match;

    while ((match = injectionRegex.exec(injectedPrompt)) !== null) {
      // Add text before injection
      if (match.index > lastIndex) {
        sections.push({
          type: 'text',
          content: injectedPrompt.substring(lastIndex, match.index)
        });
      }

      // Parse injection metadata
      try {
        const metadata = JSON.parse(match[1]);
        sections.push({
          type: 'injection',
          content: match[2].trim(),
          metadata
        });
      } catch (e) {
        // If metadata parsing fails, treat as text
        sections.push({
          type: 'text',
          content: match[0]
        });
      }

      lastIndex = match.index + match[0].length;
    }

    // Add remaining text
    if (lastIndex < injectedPrompt.length) {
      sections.push({
        type: 'text',
        content: injectedPrompt.substring(lastIndex)
      });
    }

    return sections;
  };

  const renderPromptContent = () => {
    if (!showInjected) {
      // Show raw prompt
      return (
        <pre className="font-mono text-sm text-slate-300 whitespace-pre-wrap bg-slate-900/50 rounded-lg p-4 border border-slate-700/50">
          {rawPrompt || 'No prompt content available'}
        </pre>
      );
    }

    // Show injected prompt with highlighting
    if (loading) {
      return (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <div>
            <p className="font-medium">Failed to load preview</p>
            <p className="text-sm text-red-400">{error}</p>
          </div>
        </div>
      );
    }

    if (!previewData) {
      return (
        <div className="text-center py-8 text-slate-400">
          <p>Loading prompt preview...</p>
        </div>
      );
    }

    const sections = parseInjectedPrompt(previewData.injectedPrompt);

    return (
      <div className="space-y-0 bg-slate-900/50 rounded-lg border border-slate-700/50 overflow-hidden">
        {sections.map((section, index) => {
          if (section.type === 'text') {
            return (
              <pre 
                key={index}
                className="font-mono text-sm text-slate-300 whitespace-pre-wrap p-4"
              >
                {section.content}
              </pre>
            );
          }

          // Injection section
          const isExpanded = expandedInjections.has(section.metadata.name);
          
          return (
            <div 
              key={index}
              className="border-y border-purple-500/30 bg-purple-500/5"
            >
              {/* Injection Header */}
              <button
                onClick={() => toggleInjectionExpanded(section.metadata.name)}
                className="w-full px-4 py-3 flex items-center justify-between hover:bg-purple-500/10 transition-colors"
              >
                <div className="flex items-center gap-3">
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-purple-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-purple-400" />
                  )}
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-purple-400 animate-pulse" />
                    <span className="font-medium text-purple-300 text-sm uppercase tracking-wide">
                      {section.metadata.name.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-4 text-xs">
                    <span className="px-2 py-1 bg-purple-500/20 text-purple-300 rounded">
                      {section.metadata.entriesCount} {section.metadata.entriesCount === 1 ? 'entry' : 'entries'}
                    </span>
                    <span className="text-slate-400">
                      {new Date(section.metadata.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  <Info className="w-4 h-4 text-slate-400" />
                </div>
              </button>

              {/* Injection Content */}
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="px-4 pb-4 border-t border-purple-500/20">
                      <div className="mt-3 mb-2 flex items-center gap-2 text-xs text-purple-400">
                        <div className="h-px flex-1 bg-purple-500/20" />
                        <span className="uppercase tracking-wider">Injected Content</span>
                        <div className="h-px flex-1 bg-purple-500/20" />
                      </div>
                      <pre className="font-mono text-sm text-slate-300 whitespace-pre-wrap bg-slate-900/50 rounded p-3 border border-purple-500/20">
                        {section.content}
                      </pre>
                      {section.metadata.source && (
                        <p className="mt-2 text-xs text-slate-500">
                          Source: {section.metadata.source}
                        </p>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className={className}>
      {/* Toggle Header */}
      <div className="flex items-center justify-between mb-3">
        <label className="block text-sm font-medium text-slate-300">
          Prompt Content
          {showInjected && previewData && (
            <span className="ml-2 text-xs text-purple-400">
              ({previewData.metadata.totalEntriesInjected} items injected)
            </span>
          )}
        </label>
        
        <button
          onClick={() => setShowInjected(!showInjected)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
            showInjected
              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
              : 'bg-slate-700/50 text-slate-400 border border-slate-600/50 hover:bg-slate-700'
          }`}
        >
          {showInjected ? (
            <>
              <Eye className="w-4 h-4" />
              Final Prompt (with injections)
            </>
          ) : (
            <>
              <EyeOff className="w-4 h-4" />
              Raw Prompt
            </>
          )}
        </button>
      </div>

      {/* Injection Summary */}
      {showInjected && previewData && previewData.metadata.totalInjections > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-3 p-3 bg-purple-500/10 border border-purple-500/30 rounded-lg"
        >
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-purple-400 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm text-purple-300 font-medium">
                Active Injections: {previewData.metadata.totalInjections}
              </p>
              <p className="text-xs text-purple-400/70 mt-1">
                The following data is automatically injected into this prompt when the AI agent runs:
              </p>
              <ul className="mt-2 space-y-1">
                {previewData.injections.map((inj) => (
                  <li key={inj.name} className="text-xs text-purple-300/80 flex items-center gap-2">
                    <div className="w-1 h-1 rounded-full bg-purple-400" />
                    {inj.description}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </motion.div>
      )}

      {/* Prompt Display */}
      {renderPromptContent()}
    </div>
  );
}
