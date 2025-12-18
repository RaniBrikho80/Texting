import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { 
  Mail, CheckCircle2, XCircle, Clock, Eye, Edit2, 
  Loader2, AlertCircle, Building2, RefreshCw, ChevronRight,
  Type, Hash, Calendar, ToggleLeft, List, Phone, AtSign, MessageSquare
} from 'lucide-react';

interface Question {
  id: string;
  type: 'text' | 'email' | 'phone' | 'choice' | 'date' | 'boolean' | 'number';
  label: string;
  required: boolean;
  description?: string;
  options?: string[];
}

interface PendingReview {
  id: string;
  config_id: string;
  version_number: number;
  status: string;
  questions_json: Question[];
  email_recipients: string[];
  email_subject_template: string;
  prompt_snippet?: string;
  created_at: string;
  organization_name: string;
  receptionist_name: string;
  organization_id: string;
  receptionist_config_id: string;
}

const questionTypeIcons: Record<string, React.ElementType> = {
  text: Type,
  email: AtSign,
  phone: Phone,
  number: Hash,
  date: Calendar,
  boolean: ToggleLeft,
  choice: List
};

export function EmailIntakeReviewWorkspace() {
  const [pendingReviews, setPendingReviews] = useState<PendingReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedReview, setSelectedReview] = useState<PendingReview | null>(null);
  const [processing, setProcessing] = useState(false);
  const [promptSnippet, setPromptSnippet] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [showPromptEditor, setShowPromptEditor] = useState(false);

  const fetchPendingReviews = useCallback(async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/integrations/email-intake/admin/pending`,
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch pending reviews');
      }

      const result = await response.json();
      if (result.success) {
        setPendingReviews(result.data || []);
      }
    } catch (err) {
      console.error('Error fetching pending reviews:', err);
      setError(err instanceof Error ? err.message : 'Failed to load pending reviews');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPendingReviews();
  }, [fetchPendingReviews]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchPendingReviews();
  };

  const handleSelectReview = (review: PendingReview) => {
    setSelectedReview(review);
    setPromptSnippet(review.prompt_snippet || generateDefaultPromptSnippet(review));
    setReviewNotes('');
    setShowPromptEditor(false);
  };

  const generateDefaultPromptSnippet = (review: PendingReview) => {
    const questionList = review.questions_json
      .map((q, i) => `${i + 1}. ${q.label}${q.required ? ' (Required)' : ''}`)
      .join('\n');
    
    return `When the caller wants to be contacted by email or needs to provide their information, collect the following details:

${questionList}

After collecting all required information, use the submitIntakeViaEmail tool to send the details to the business.`;
  };

  const handleApprove = async () => {
    if (!selectedReview) return;

    try {
      setProcessing(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/integrations/email-intake/admin/versions/${selectedReview.id}/approve`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            prompt_snippet: promptSnippet,
            notes: reviewNotes || 'Approved'
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to approve');
      }

      setPendingReviews(reviews => reviews.filter(r => r.id !== selectedReview.id));
      setSelectedReview(null);
      setError(null);
    } catch (err) {
      console.error('Error approving:', err);
      setError(err instanceof Error ? err.message : 'Failed to approve');
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!selectedReview || !reviewNotes.trim()) {
      setError('Please provide notes explaining why this configuration was rejected');
      return;
    }

    try {
      setProcessing(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/integrations/email-intake/admin/versions/${selectedReview.id}/reject`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            notes: reviewNotes
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to reject');
      }

      setPendingReviews(reviews => reviews.filter(r => r.id !== selectedReview.id));
      setSelectedReview(null);
      setError(null);
    } catch (err) {
      console.error('Error rejecting:', err);
      setError(err instanceof Error ? err.message : 'Failed to reject');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-green-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Email Intake Review Queue</h2>
          <p className="text-sm text-slate-400">Review and approve email intake configurations submitted by organizations</p>
        </div>
        <motion.button
          onClick={handleRefresh}
          disabled={refreshing}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="flex items-center gap-2 px-4 py-2 bg-slate-700/50 hover:bg-slate-600/50 
                   text-slate-300 hover:text-white rounded-lg transition-all"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </motion.button>
      </div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 p-4 mb-6 bg-red-500/20 text-red-300 rounded-xl border border-red-400/50"
        >
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
          <button onClick={() => setError(null)} className="ml-auto"><XCircle className="w-4 h-4" /></button>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">
            Pending Reviews ({pendingReviews.length})
          </h3>
          
          {pendingReviews.length === 0 ? (
            <div className="text-center py-12 bg-slate-800/30 rounded-xl border border-slate-700/50">
              <CheckCircle2 className="w-12 h-12 text-green-400 mx-auto mb-3" />
              <p className="text-slate-400">All caught up! No pending reviews.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingReviews.map((review) => (
                <motion.button
                  key={review.id}
                  onClick={() => handleSelectReview(review)}
                  whileHover={{ scale: 1.01 }}
                  className={`w-full text-left p-4 rounded-xl border transition-all ${
                    selectedReview?.id === review.id
                      ? 'bg-green-500/10 border-green-400/50'
                      : 'bg-slate-800/50 border-slate-700/50 hover:border-slate-600/50'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 bg-amber-500/20 rounded-lg flex items-center justify-center flex-shrink-0">
                        <Clock className="w-5 h-5 text-amber-400" />
                      </div>
                      <div>
                        <h4 className="text-white font-medium">{review.receptionist_name}</h4>
                        <div className="flex items-center gap-2 text-sm text-slate-400 mt-1">
                          <Building2 className="w-3.5 h-3.5" />
                          <span>{review.organization_name}</span>
                        </div>
                        <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                          <span>{review.questions_json?.length || 0} questions</span>
                          <span>{review.email_recipients?.length || 0} recipients</span>
                        </div>
                      </div>
                    </div>
                    <ChevronRight className={`w-5 h-5 transition-colors ${
                      selectedReview?.id === review.id ? 'text-green-400' : 'text-slate-500'
                    }`} />
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </div>

        <div>
          {selectedReview ? (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden"
            >
              <div className="p-4 border-b border-slate-700/50 bg-slate-700/30">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-white">{selectedReview.receptionist_name}</h3>
                    <p className="text-sm text-slate-400">{selectedReview.organization_name}</p>
                  </div>
                  <div className="px-3 py-1 bg-amber-500/20 border border-amber-400/30 rounded-full">
                    <span className="text-sm font-medium text-amber-400">Version {selectedReview.version_number}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-4 max-h-[60vh] overflow-y-auto">
                <div>
                  <h4 className="text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
                    <Mail className="w-4 h-4" />
                    Email Recipients
                  </h4>
                  <div className="bg-slate-700/30 rounded-lg p-3">
                    {selectedReview.email_recipients?.map((email, i) => (
                      <div key={i} className="text-sm text-slate-300">{email}</div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-medium text-slate-300 mb-2">Subject Template</h4>
                  <div className="bg-slate-700/30 rounded-lg p-3 text-sm text-slate-300">
                    {selectedReview.email_subject_template}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-medium text-slate-300 mb-2">
                    Questions ({selectedReview.questions_json?.length || 0})
                  </h4>
                  <div className="space-y-2">
                    {selectedReview.questions_json?.map((question, index) => {
                      const Icon = questionTypeIcons[question.type] || Type;
                      return (
                        <div key={question.id} className="bg-slate-700/30 rounded-lg p-3">
                          <div className="flex items-start gap-3">
                            <div className="w-6 h-6 bg-slate-600/50 rounded flex items-center justify-center flex-shrink-0 mt-0.5">
                              <Icon className="w-3.5 h-3.5 text-slate-400" />
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-white">{index + 1}. {question.label || '(Untitled)'}</span>
                                {question.required && (
                                  <span className="px-1.5 py-0.5 text-xs bg-red-500/20 text-red-400 rounded">Required</span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 mt-1 capitalize">{question.type}</div>
                              {question.type === 'choice' && question.options && (
                                <div className="mt-2 pl-2 border-l-2 border-slate-600/50">
                                  {question.options.map((opt, i) => (
                                    <div key={i} className="text-xs text-slate-400">{opt}</div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-medium text-slate-300 flex items-center gap-2">
                      <MessageSquare className="w-4 h-4" />
                      AI Prompt Snippet
                    </h4>
                    <button
                      onClick={() => setShowPromptEditor(!showPromptEditor)}
                      className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                    >
                      <Edit2 className="w-3 h-3" />
                      {showPromptEditor ? 'Preview' : 'Edit'}
                    </button>
                  </div>
                  {showPromptEditor ? (
                    <textarea
                      value={promptSnippet}
                      onChange={(e) => setPromptSnippet(e.target.value)}
                      rows={8}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-lg text-sm text-white
                               focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400"
                      placeholder="Enter the prompt snippet that will be injected for this receptionist..."
                    />
                  ) : (
                    <div className="bg-slate-700/30 rounded-lg p-3 text-sm text-slate-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
                      {promptSnippet || 'No prompt snippet defined'}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-sm font-medium text-slate-300 mb-2">Review Notes</h4>
                  <textarea
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    rows={3}
                    placeholder="Add notes for the organization (required for rejection)..."
                    className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-lg text-sm text-white
                             focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="p-4 border-t border-slate-700/50 bg-slate-700/30 flex justify-end gap-3">
                <motion.button
                  onClick={handleReject}
                  disabled={processing}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex items-center gap-2 px-5 py-2.5 bg-red-500/20 hover:bg-red-500/30 
                           text-red-300 border border-red-400/50 rounded-lg transition-all font-medium"
                >
                  {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                  Reject
                </motion.button>
                <motion.button
                  onClick={handleApprove}
                  disabled={processing}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-green-500 to-emerald-600 
                           text-white rounded-lg hover:from-green-600 hover:to-emerald-700 
                           transition-all font-medium shadow-lg"
                >
                  {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  Approve
                </motion.button>
              </div>
            </motion.div>
          ) : (
            <div className="flex items-center justify-center py-12 bg-slate-800/30 rounded-xl border border-slate-700/50">
              <div className="text-center">
                <Eye className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                <p className="text-slate-400">Select a configuration to review</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default EmailIntakeReviewWorkspace;
