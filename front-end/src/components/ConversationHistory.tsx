import { useState, useEffect } from 'react';
import { MessageCircle, TrendingUp, TrendingDown, Phone, Clock, AlertCircle } from 'lucide-react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';

interface ConversationHistoryProps {
  requestId: string;
  organizationId: string;
}

interface ConversationItem {
  id: string;
  agentType: string;
  agentName: string;
  timestamp: string;
  summary: string;
  sentimentScore: number | null;
  trustLevel: string | null;
  callDuration: number;
  commitments: any[];
  objections: any[];
  memoryContext: string;
  nextRecommendedAction: string;
}

const getTrustLevelColor = (level: string | null) => {
  if (!level) return 'text-slate-400';
  const colors: Record<string, string> = {
    'highly_trusting': 'text-emerald-400',
    'trusting': 'text-green-400',
    'neutral': 'text-yellow-400',
    'cautious': 'text-orange-400',
    'skeptical': 'text-red-400'
  };
  return colors[level] || 'text-slate-400';
};

const getTrustLevelLabel = (level: string | null) => {
  if (!level) return 'Unknown';
  const labels: Record<string, string> = {
    'highly_trusting': 'Highly Trusting',
    'trusting': 'Trusting',
    'neutral': 'Neutral',
    'cautious': 'Cautious',
    'skeptical': 'Skeptical'
  };
  return labels[level] || level;
};

const formatDuration = (seconds: number) => {
  if (!seconds) return 'N/A';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
};

export function ConversationHistory({ requestId, organizationId }: ConversationHistoryProps) {
  const [history, setHistory] = useState<ConversationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchHistory();
  }, [requestId]);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');
      const response = await axios.get(
        `/api/v1/document-collection/requests/${requestId}/conversation-history`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'x-organization-id': organizationId
          }
        }
      );
      setHistory(response.data.conversationHistory || []);
      setError(null);
    } catch (err: any) {
      console.error('Failed to fetch conversation history:', err);
      setError('Failed to load conversation history');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-slate-800/30 rounded-lg p-6 border border-slate-700/50">
        <div className="flex items-center gap-2 mb-4">
          <MessageCircle className="w-5 h-5 text-indigo-400" />
          <h3 className="text-lg font-semibold text-white">Conversation History</h3>
        </div>
        <div className="text-center text-slate-400 py-4">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-slate-800/30 rounded-lg p-6 border border-slate-700/50">
        <div className="flex items-center gap-2 mb-4">
          <MessageCircle className="w-5 h-5 text-indigo-400" />
          <h3 className="text-lg font-semibold text-white">Conversation History</h3>
        </div>
        <div className="text-center text-red-400 py-4">{error}</div>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="bg-slate-800/30 rounded-lg p-6 border border-slate-700/50">
        <div className="flex items-center gap-2 mb-4">
          <MessageCircle className="w-5 h-5 text-indigo-400" />
          <h3 className="text-lg font-semibold text-white">Conversation History</h3>
        </div>
        <div className="text-center text-slate-400 py-4">
          No conversations yet. AI will remember insights from every interaction.
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-800/30 rounded-lg p-6 border border-slate-700/50">
      <div className="flex items-center gap-2 mb-4">
        <MessageCircle className="w-5 h-5 text-indigo-400" />
        <h3 className="text-lg font-semibold text-white">Conversation History</h3>
        <span className="ml-auto text-xs text-slate-400">{history.length} interactions</span>
      </div>

      <div className="space-y-3 max-h-80 overflow-y-auto">
        <AnimatePresence>
          {history.map((item, index) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              className="bg-slate-800/50 rounded-lg p-4 border border-slate-700/30"
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-indigo-400" />
                  <span className="text-xs font-medium text-indigo-400">
                    {item.agentName || item.agentType}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatDuration(item.callDuration)}
                  </div>
                  <span>{new Date(item.timestamp).toLocaleDateString()}</span>
                </div>
              </div>

              {/* Summary */}
              {item.summary && (
                <p className="text-sm text-slate-300 mb-3">{item.summary}</p>
              )}

              {/* Insights Grid */}
              <div className="grid grid-cols-2 gap-2 mb-3">
                {/* Trust Level */}
                {item.trustLevel && (
                  <div className="bg-slate-900/50 rounded p-2">
                    <p className="text-xs text-slate-500 mb-1">Trust Level</p>
                    <p className={`text-xs font-medium ${getTrustLevelColor(item.trustLevel)}`}>
                      {getTrustLevelLabel(item.trustLevel)}
                    </p>
                  </div>
                )}

                {/* Sentiment */}
                {item.sentimentScore !== null && (
                  <div className="bg-slate-900/50 rounded p-2">
                    <p className="text-xs text-slate-500 mb-1">Sentiment</p>
                    <div className="flex items-center gap-1">
                      {item.sentimentScore > 0.3 ? (
                        <TrendingUp className="w-3 h-3 text-emerald-400" />
                      ) : item.sentimentScore < -0.3 ? (
                        <TrendingDown className="w-3 h-3 text-red-400" />
                      ) : null}
                      <p className={`text-xs font-medium ${
                        item.sentimentScore > 0.3 ? 'text-emerald-400' : 
                        item.sentimentScore < -0.3 ? 'text-red-400' : 
                        'text-yellow-400'
                      }`}>
                        {item.sentimentScore > 0.3 ? 'Positive' : 
                         item.sentimentScore < -0.3 ? 'Negative' : 
                         'Neutral'}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Commitments */}
              {item.commitments && item.commitments.length > 0 && (
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded p-2 mb-2">
                  <p className="text-xs text-emerald-400 font-medium mb-1">Commitments:</p>
                  {item.commitments.map((commitment, idx) => (
                    <p key={idx} className="text-xs text-emerald-300">
                      • {commitment.action || JSON.stringify(commitment)}
                    </p>
                  ))}
                </div>
              )}

              {/* Objections */}
              {item.objections && item.objections.length > 0 && (
                <div className="bg-orange-500/10 border border-orange-500/20 rounded p-2 mb-2">
                  <p className="text-xs text-orange-400 font-medium mb-1">Objections:</p>
                  {item.objections.map((objection, idx) => (
                    <p key={idx} className="text-xs text-orange-300">
                      • {objection.objection || JSON.stringify(objection)}
                      {objection.resolved && <span className="ml-2 text-emerald-400">✓ Resolved</span>}
                    </p>
                  ))}
                </div>
              )}

              {/* AI Recommendation */}
              {item.nextRecommendedAction && (
                <div className="bg-indigo-500/10 border border-indigo-500/20 rounded p-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-3 h-3 text-indigo-400 mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-indigo-300">{item.nextRecommendedAction}</p>
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
