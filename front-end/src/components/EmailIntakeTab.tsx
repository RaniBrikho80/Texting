import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mail, Plus, Trash2, GripVertical, Save, Loader2, Send, 
  CheckCircle2, AlertCircle, Clock, XCircle, Edit2, Eye,
  Type, Hash, Calendar, ToggleLeft, List, Phone, AtSign
} from 'lucide-react';
import { useOrganization } from '../lib/context';

interface Question {
  id: string;
  type: 'text' | 'email' | 'phone' | 'choice' | 'date' | 'boolean' | 'number';
  label: string;
  required: boolean;
  description?: string;
  options?: string[];
}

interface EmailIntakeConfig {
  id: string;
  receptionist_config_id: string;
  organization_id: string;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
  active_version?: EmailIntakeVersion | null;
  draft_version?: EmailIntakeVersion | null;
  pending_version?: EmailIntakeVersion | null;
}

interface EmailIntakeVersion {
  id: string;
  config_id: string;
  version_number: number;
  status: 'draft' | 'pending_review' | 'approved' | 'rejected';
  questions_json: Question[];
  email_recipients: string[];
  email_subject_template: string;
  prompt_snippet?: string;
  reviewer_notes?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
}

interface EmailIntakeTabProps {
  receptionistId: string;
}

const questionTypes = [
  { type: 'text', label: 'Text', icon: Type, description: 'Short or long text response' },
  { type: 'email', label: 'Email', icon: AtSign, description: 'Email address' },
  { type: 'phone', label: 'Phone', icon: Phone, description: 'Phone number' },
  { type: 'number', label: 'Number', icon: Hash, description: 'Numeric value' },
  { type: 'date', label: 'Date', icon: Calendar, description: 'Date selection' },
  { type: 'boolean', label: 'Yes/No', icon: ToggleLeft, description: 'True or false question' },
  { type: 'choice', label: 'Choice', icon: List, description: 'Multiple choice options' }
];

const statusConfig = {
  draft: { label: 'Draft', color: 'text-slate-400', bg: 'bg-slate-500/20', border: 'border-slate-400/30', icon: Edit2 },
  pending_review: { label: 'Pending Review', color: 'text-amber-400', bg: 'bg-amber-500/20', border: 'border-amber-400/30', icon: Clock },
  approved: { label: 'Approved', color: 'text-emerald-400', bg: 'bg-emerald-500/20', border: 'border-emerald-400/30', icon: CheckCircle2 },
  rejected: { label: 'Rejected', color: 'text-red-400', bg: 'bg-red-500/20', border: 'border-red-400/30', icon: XCircle }
};

export function EmailIntakeTab({ receptionistId }: EmailIntakeTabProps) {
  const { organization } = useOrganization();
  const [config, setConfig] = useState<EmailIntakeConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [emailRecipients, setEmailRecipients] = useState<string[]>(['']);
  const [emailSubject, setEmailSubject] = useState('New Inquiry from {{caller_name}}');
  const [isEnabled, setIsEnabled] = useState(false);

  const fetchConfig = useCallback(async () => {
    if (!organization?.id || !receptionistId) return;

    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/integrations/email-intake/receptionist/${receptionistId}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id
          }
        }
      );

      if (response.status === 404) {
        setConfig(null);
        setQuestions([]);
        setEmailRecipients(['']);
        setEmailSubject('New Inquiry from {{caller_name}}');
        setIsEnabled(false);
        return;
      }

      if (!response.ok) {
        throw new Error('Failed to fetch email intake configuration');
      }

      const result = await response.json();
      if (result.success && result.data) {
        const configData = result.data;
        setConfig(configData);
        setIsEnabled(configData.is_enabled);

        const versionToEdit = configData.draft_version || configData.pending_version || configData.active_version;
        if (versionToEdit) {
          setQuestions(versionToEdit.questions_json || []);
          setEmailRecipients(versionToEdit.email_recipients?.length > 0 ? versionToEdit.email_recipients : ['']);
          setEmailSubject(versionToEdit.email_subject_template || 'New Inquiry from {{caller_name}}');
        }
      }
    } catch (err) {
      console.error('Error fetching email intake config:', err);
      setError(err instanceof Error ? err.message : 'Failed to load configuration');
    } finally {
      setLoading(false);
    }
  }, [organization?.id, receptionistId]);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  const handleCreateConfig = async () => {
    if (!organization?.id || !receptionistId) return;

    try {
      setSaving(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/integrations/email-intake`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            receptionist_config_id: receptionistId,
            email_recipients: emailRecipients.filter(e => e.trim()),
            email_subject_template: emailSubject,
            questions_json: questions
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create configuration');
      }

      const result = await response.json();
      if (result.success) {
        setSuccess('Configuration created successfully');
        await fetchConfig();
        setTimeout(() => setSuccess(null), 3000);
      }
    } catch (err) {
      console.error('Error creating config:', err);
      setError(err instanceof Error ? err.message : 'Failed to create configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!organization?.id || !config?.id) return;

    try {
      setSaving(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/integrations/email-intake/${config.id}/draft`,
        {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            email_recipients: emailRecipients.filter(e => e.trim()),
            email_subject_template: emailSubject,
            questions_json: questions
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to save draft');
      }

      const result = await response.json();
      if (result.success) {
        setSuccess('Draft saved successfully');
        await fetchConfig();
        setTimeout(() => setSuccess(null), 3000);
      }
    } catch (err) {
      console.error('Error saving draft:', err);
      setError(err instanceof Error ? err.message : 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (!organization?.id || !config?.id) return;

    if (questions.length === 0) {
      setError('Please add at least one question before submitting for review');
      return;
    }

    if (emailRecipients.filter(e => e.trim()).length === 0) {
      setError('Please add at least one email recipient');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/integrations/email-intake/${config.id}/submit`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id
          }
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to submit for review');
      }

      const result = await response.json();
      if (result.success) {
        setSuccess('Configuration submitted for review. Our team will review and approve it shortly.');
        await fetchConfig();
        setTimeout(() => setSuccess(null), 5000);
      }
    } catch (err) {
      console.error('Error submitting for review:', err);
      setError(err instanceof Error ? err.message : 'Failed to submit for review');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleEnabled = async () => {
    if (!organization?.id || !config?.id) return;

    try {
      setSaving(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/integrations/email-intake/${config.id}/toggle`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ is_enabled: !isEnabled })
        }
      );

      if (!response.ok) {
        throw new Error('Failed to toggle email intake');
      }

      setIsEnabled(!isEnabled);
      setSuccess(`Email intake ${!isEnabled ? 'enabled' : 'disabled'}`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Error toggling:', err);
      setError(err instanceof Error ? err.message : 'Failed to toggle');
    } finally {
      setSaving(false);
    }
  };

  const addQuestion = (type: Question['type']) => {
    const newQuestion: Question = {
      id: `q_${Date.now()}`,
      type,
      label: '',
      required: true,
      options: type === 'choice' ? ['Option 1', 'Option 2'] : undefined
    };
    setQuestions([...questions, newQuestion]);
  };

  const updateQuestion = (id: string, updates: Partial<Question>) => {
    setQuestions(questions.map(q => q.id === id ? { ...q, ...updates } : q));
  };

  const removeQuestion = (id: string) => {
    setQuestions(questions.filter(q => q.id !== id));
  };

  const moveQuestion = (fromIndex: number, toIndex: number) => {
    const newQuestions = [...questions];
    const [removed] = newQuestions.splice(fromIndex, 1);
    newQuestions.splice(toIndex, 0, removed);
    setQuestions(newQuestions);
  };

  const addRecipient = () => {
    setEmailRecipients([...emailRecipients, '']);
  };

  const updateRecipient = (index: number, value: string) => {
    const newRecipients = [...emailRecipients];
    newRecipients[index] = value;
    setEmailRecipients(newRecipients);
  };

  const removeRecipient = (index: number) => {
    if (emailRecipients.length <= 1) return;
    setEmailRecipients(emailRecipients.filter((_, i) => i !== index));
  };

  const getCurrentVersionStatus = () => {
    if (config?.pending_version) return 'pending_review';
    if (config?.draft_version) return 'draft';
    if (config?.active_version) return 'approved';
    return null;
  };

  const canEdit = () => {
    const status = getCurrentVersionStatus();
    return status === 'draft' || status === null || !config;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
      </div>
    );
  }

  const currentStatus = getCurrentVersionStatus();
  const StatusIcon = currentStatus ? statusConfig[currentStatus]?.icon : null;

  return (
    <div className="space-y-6">
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 p-4 bg-red-500/20 text-red-300 rounded-xl border border-red-400/50"
        >
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
          <button onClick={() => setError(null)} className="ml-auto"><XCircle className="w-4 h-4" /></button>
        </motion.div>
      )}

      {success && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 p-4 bg-emerald-500/20 text-emerald-300 rounded-xl border border-emerald-400/50"
        >
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{success}</p>
        </motion.div>
      )}

      <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-r from-orange-400 to-pink-500 rounded-xl flex items-center justify-center shadow-lg">
              <Mail className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Email Intake Configuration</h3>
              <p className="text-sm text-slate-400">Collect caller information and send it via email</p>
            </div>
          </div>
          
          {config && currentStatus && (
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${statusConfig[currentStatus].bg} ${statusConfig[currentStatus].border} border`}>
              {StatusIcon && <StatusIcon className={`w-4 h-4 ${statusConfig[currentStatus].color}`} />}
              <span className={`text-sm font-medium ${statusConfig[currentStatus].color}`}>
                {statusConfig[currentStatus].label}
              </span>
            </div>
          )}
        </div>

        {config && (
          <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50 mb-6">
            <div>
              <label className="text-sm font-medium text-slate-300">Enable Email Intake</label>
              <p className="text-xs text-slate-400 mt-1">
                {isEnabled ? 'AI will collect information and send emails' : 'Email collection is disabled'}
              </p>
            </div>
            <button
              onClick={handleToggleEnabled}
              disabled={saving || !config.active_version}
              className={`relative w-12 h-6 rounded-full transition-colors duration-200 ${
                isEnabled ? 'bg-cyan-500' : 'bg-slate-600'
              } ${(!config.active_version) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform duration-200 ${
                isEnabled ? 'translate-x-7' : 'translate-x-1'
              }`} />
            </button>
          </div>
        )}

        {currentStatus === 'pending_review' && (
          <div className="p-4 bg-amber-500/10 border border-amber-400/30 rounded-xl mb-6">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-medium text-amber-300">Pending Approval</h4>
                <p className="text-xs text-amber-200/70 mt-1">
                  Your configuration is being reviewed by our team. You'll be notified once it's approved.
                </p>
              </div>
            </div>
          </div>
        )}

        {config?.pending_version?.status === 'rejected' && config.pending_version.reviewer_notes && (
          <div className="p-4 bg-red-500/10 border border-red-400/30 rounded-xl mb-6">
            <div className="flex items-start gap-3">
              <XCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-medium text-red-300">Changes Requested</h4>
                <p className="text-xs text-red-200/70 mt-1">{config.pending_version.reviewer_notes}</p>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-3">Email Recipients</label>
            <div className="space-y-2">
              {emailRecipients.map((email, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => updateRecipient(index, e.target.value)}
                    disabled={!canEdit()}
                    placeholder="email@example.com"
                    className="flex-1 px-4 py-2.5 rounded-lg border border-slate-600/50 bg-slate-700/50 text-white text-sm
                             focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400 disabled:opacity-50"
                  />
                  {emailRecipients.length > 1 && canEdit() && (
                    <button
                      onClick={() => removeRecipient(index)}
                      className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              {canEdit() && (
                <button
                  onClick={addRecipient}
                  className="flex items-center gap-2 text-sm text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add recipient
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Email Subject Template</label>
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              disabled={!canEdit()}
              placeholder="New Inquiry from {{caller_name}}"
              className="w-full px-4 py-2.5 rounded-lg border border-slate-600/50 bg-slate-700/50 text-white text-sm
                       focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400 disabled:opacity-50"
            />
            <p className="text-xs text-slate-500 mt-1">Use {'{{caller_name}}'} to include the caller's name</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-sm font-medium text-slate-300">Questions to Ask</label>
              <span className="text-xs text-slate-500">{questions.length} question(s)</span>
            </div>
            
            {questions.length === 0 ? (
              <div className="text-center py-8 bg-slate-700/20 rounded-xl border border-dashed border-slate-600/50">
                <Mail className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                <p className="text-slate-400 text-sm mb-4">No questions configured yet</p>
                {canEdit() && (
                  <p className="text-xs text-slate-500">Click a question type below to add one</p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <AnimatePresence mode="popLayout">
                  {questions.map((question, index) => {
                    const TypeIcon = questionTypes.find(t => t.type === question.type)?.icon || Type;
                    return (
                      <motion.div
                        key={question.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                        className="bg-slate-700/30 rounded-xl border border-slate-600/50 p-4"
                      >
                        <div className="flex items-start gap-3">
                          {canEdit() && (
                            <div className="flex flex-col gap-1 pt-1">
                              <button
                                onClick={() => index > 0 && moveQuestion(index, index - 1)}
                                disabled={index === 0}
                                className="p-1 text-slate-500 hover:text-slate-300 disabled:opacity-30"
                              >
                                <GripVertical className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                          
                          <div className="w-8 h-8 bg-slate-600/50 rounded-lg flex items-center justify-center flex-shrink-0">
                            <TypeIcon className="w-4 h-4 text-slate-400" />
                          </div>
                          
                          <div className="flex-1 space-y-3">
                            <input
                              type="text"
                              value={question.label}
                              onChange={(e) => updateQuestion(question.id, { label: e.target.value })}
                              disabled={!canEdit()}
                              placeholder="Enter your question..."
                              className="w-full px-3 py-2 rounded-lg border border-slate-600/50 bg-slate-700/50 text-white text-sm
                                       focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400 disabled:opacity-50"
                            />
                            
                            {question.type === 'choice' && (
                              <div className="space-y-2 pl-2 border-l-2 border-slate-600/50">
                                {question.options?.map((option, optIndex) => (
                                  <div key={optIndex} className="flex items-center gap-2">
                                    <input
                                      type="text"
                                      value={option}
                                      onChange={(e) => {
                                        const newOptions = [...(question.options || [])];
                                        newOptions[optIndex] = e.target.value;
                                        updateQuestion(question.id, { options: newOptions });
                                      }}
                                      disabled={!canEdit()}
                                      placeholder={`Option ${optIndex + 1}`}
                                      className="flex-1 px-3 py-1.5 rounded border border-slate-600/50 bg-slate-700/50 text-white text-xs
                                               focus:ring-1 focus:ring-cyan-400/20 focus:border-cyan-400 disabled:opacity-50"
                                    />
                                    {canEdit() && (question.options?.length || 0) > 2 && (
                                      <button
                                        onClick={() => {
                                          const newOptions = question.options?.filter((_, i) => i !== optIndex);
                                          updateQuestion(question.id, { options: newOptions });
                                        }}
                                        className="p-1 text-red-400 hover:text-red-300"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                ))}
                                {canEdit() && (
                                  <button
                                    onClick={() => {
                                      const newOptions = [...(question.options || []), `Option ${(question.options?.length || 0) + 1}`];
                                      updateQuestion(question.id, { options: newOptions });
                                    }}
                                    className="text-xs text-cyan-400 hover:text-cyan-300"
                                  >
                                    + Add option
                                  </button>
                                )}
                              </div>
                            )}
                            
                            <div className="flex items-center gap-4">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={question.required}
                                  onChange={(e) => updateQuestion(question.id, { required: e.target.checked })}
                                  disabled={!canEdit()}
                                  className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500"
                                />
                                <span className="text-xs text-slate-400">Required</span>
                              </label>
                            </div>
                          </div>
                          
                          {canEdit() && (
                            <button
                              onClick={() => removeQuestion(question.id)}
                              className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}

            {canEdit() && (
              <div className="mt-4">
                <p className="text-xs text-slate-500 mb-2">Add question type:</p>
                <div className="flex flex-wrap gap-2">
                  {questionTypes.map((qType) => {
                    const Icon = qType.icon;
                    return (
                      <motion.button
                        key={qType.type}
                        onClick={() => addQuestion(qType.type as Question['type'])}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className="flex items-center gap-2 px-3 py-2 bg-slate-700/50 hover:bg-slate-600/50 
                                 border border-slate-600/50 hover:border-cyan-400/30 rounded-lg transition-all text-sm"
                      >
                        <Icon className="w-4 h-4 text-cyan-400" />
                        <span className="text-slate-300">{qType.label}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {canEdit() && (
        <div className="flex justify-end gap-3">
          {!config ? (
            <motion.button
              onClick={handleCreateConfig}
              disabled={saving || questions.length === 0}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 
                       text-white rounded-xl hover:from-cyan-600 hover:to-blue-700 
                       transition-all disabled:opacity-50 disabled:cursor-not-allowed font-medium shadow-lg"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Create Configuration
            </motion.button>
          ) : (
            <>
              <motion.button
                onClick={handleSaveDraft}
                disabled={saving}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-5 py-2.5 bg-slate-700/50 hover:bg-slate-600/50 
                         text-slate-300 border border-slate-600/50 rounded-xl transition-all font-medium"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Draft
              </motion.button>
              
              <motion.button
                onClick={handleSubmitForReview}
                disabled={submitting || questions.length === 0}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-500 to-pink-600 
                         text-white rounded-xl hover:from-orange-600 hover:to-pink-700 
                         transition-all disabled:opacity-50 disabled:cursor-not-allowed font-medium shadow-lg"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Submit for Review
              </motion.button>
            </>
          )}
        </div>
      )}

      {config?.active_version && currentStatus !== 'draft' && (
        <div className="bg-slate-800/30 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50">
          <div className="flex items-center gap-3 mb-4">
            <Eye className="w-5 h-5 text-emerald-400" />
            <h4 className="text-sm font-medium text-white">Currently Active Configuration</h4>
          </div>
          <div className="space-y-3">
            <div className="text-xs text-slate-400">
              <span className="text-slate-500">Version:</span> {config.active_version.version_number}
            </div>
            <div className="text-xs text-slate-400">
              <span className="text-slate-500">Questions:</span> {config.active_version.questions_json?.length || 0}
            </div>
            <div className="text-xs text-slate-400">
              <span className="text-slate-500">Recipients:</span> {config.active_version.email_recipients?.join(', ')}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default EmailIntakeTab;
