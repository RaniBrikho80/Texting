import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle, XCircle, Clock, Loader2, AlertCircle, Bot, Phone, User } from 'lucide-react';
import { useOrganization } from '../lib/context';

interface PendingReceptionist {
  agent_id: string;
  agent_name: string;
  phone_number: string;
  prompt: string;
  configuration_status: 'pending_review';
  organization_id: string;
  organization_name?: string;
  created_at: string;
}

export function PromptEngineerReceptionistWorkspace() {
  const { organization } = useOrganization();
  const [pendingReceptionists, setPendingReceptionists] = useState<PendingReceptionist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReceptionist, setSelectedReceptionist] = useState<PendingReceptionist | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchPendingReceptionists();
  }, [organization]);

  const fetchPendingReceptionists = async () => {
    if (!organization) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionist-workflow/pending`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization.id
          }
        }
      );

      if (!response.ok) throw new Error('Failed to fetch pending receptionists');

      const data = await response.json();
      setPendingReceptionists(data.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load receptionists');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!selectedReceptionist) return;

    setSubmitting(true);
    setError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionist-workflow/${selectedReceptionist.agent_id}/approve`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            organizationId: selectedReceptionist.organization_id,
            notes: reviewNotes
          })
        }
      );

      if (!response.ok) throw new Error('Failed to approve receptionist');

      setSelectedReceptionist(null);
      setReviewNotes('');
      fetchPendingReceptionists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedReceptionist || !reviewNotes.trim()) {
      setError('Please provide feedback for rejection');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/receptionist-workflow/${selectedReceptionist.agent_id}/reject`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            organizationId: selectedReceptionist.organization_id,
            notes: reviewNotes
          })
        }
      );

      if (!response.ok) throw new Error('Failed to reject receptionist');

      setSelectedReceptionist(null);
      setReviewNotes('');
      fetchPendingReceptionists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-3xl font-bold text-white mb-2">Receptionist Prompt Review</h1>
          <p className="text-gray-400">Review and approve AI receptionist prompts</p>
        </motion.div>

        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 bg-red-500/10 border border-red-500/50 rounded-lg p-4 flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-400">{error}</p>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Pending List */}
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5 text-yellow-500" />
              Pending Review ({pendingReceptionists.length})
            </h2>

            {pendingReceptionists.length === 0 ? (
              <div className="bg-gray-800/50 rounded-lg p-8 text-center border border-gray-700">
                <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3" />
                <p className="text-gray-400">No receptionists pending review</p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingReceptionists.map((receptionist) => (
                  <motion.div
                    key={receptionist.agent_id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    onClick={() => setSelectedReceptionist(receptionist)}
                    className={`bg-gray-800/50 rounded-lg p-4 border cursor-pointer transition-all ${
                      selectedReceptionist?.agent_id === receptionist.agent_id
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-gray-700 hover:border-gray-600'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Bot className="w-5 h-5 text-blue-400" />
                          <h3 className="text-white font-semibold">{receptionist.agent_name}</h3>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-400">
                          <Phone className="w-4 h-4" />
                          <span>{receptionist.phone_number}</span>
                        </div>
                        {receptionist.organization_name && (
                          <div className="flex items-center gap-2 text-sm text-gray-400 mt-1">
                            <User className="w-4 h-4" />
                            <span>{receptionist.organization_name}</span>
                          </div>
                        )}
                        <p className="text-xs text-gray-500 mt-2">
                          Submitted {new Date(receptionist.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="ml-4">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-yellow-500/20 text-yellow-400 rounded-lg text-xs font-semibold border border-yellow-400/50">
                          <Clock className="w-3 h-3" />
                          Pending
                        </span>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          {/* Review Panel */}
          <div className="lg:sticky lg:top-8 lg:self-start">
            <AnimatePresence mode="wait">
              {selectedReceptionist ? (
                <motion.div
                  key={selectedReceptionist.agent_id}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="bg-gray-800/50 rounded-lg p-6 border border-gray-700 space-y-6"
                >
                  <div>
                    <h2 className="text-xl font-semibold text-white mb-4">Review Details</h2>
                    
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">Receptionist Name</label>
                        <div className="bg-gray-900/50 rounded-lg p-3 border border-gray-700">
                          <p className="text-white">{selectedReceptionist.agent_name}</p>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">Phone Number</label>
                        <div className="bg-gray-900/50 rounded-lg p-3 border border-gray-700">
                          <p className="text-white">{selectedReceptionist.phone_number}</p>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">AI Prompt</label>
                        <div className="bg-gray-900/50 rounded-lg p-4 border border-gray-700 max-h-64 overflow-y-auto">
                          <p className="text-gray-300 whitespace-pre-wrap">{selectedReceptionist.prompt}</p>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Review Notes {!reviewNotes.trim() && <span className="text-red-400">(Required for rejection)</span>}
                        </label>
                        <textarea
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder="Add feedback or approval notes..."
                          rows={4}
                          className="w-full bg-gray-900/50 border border-gray-700 rounded-lg p-3 text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none resize-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={handleApprove}
                      disabled={submitting}
                      className="flex-1 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white px-4 py-3 rounded-lg flex items-center justify-center gap-2 transition-colors font-semibold"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-5 h-5" />
                          Approve
                        </>
                      )}
                    </button>

                    <button
                      onClick={handleReject}
                      disabled={submitting || !reviewNotes.trim()}
                      className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white px-4 py-3 rounded-lg flex items-center justify-center gap-2 transition-colors font-semibold"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <XCircle className="w-5 h-5" />
                          Reject
                        </>
                      )}
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="bg-gray-800/50 rounded-lg p-12 text-center border border-gray-700"
                >
                  <Bot className="w-16 h-16 text-gray-600 mx-auto mb-4" />
                  <p className="text-gray-400">Select a receptionist to review</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
