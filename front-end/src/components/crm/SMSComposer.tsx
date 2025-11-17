import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, MessageSquare, AlertCircle, Check } from 'lucide-react';
import { CRMClient } from '../../types/crm';

interface SMSComposerProps {
  isOpen: boolean;
  onClose: () => void;
  client: CRMClient;
  onSmsSent?: () => void;
}

const SMS_TEMPLATES = [
  {
    id: 'onboarding',
    label: 'Onboarding Check-In',
    message: 'Hi! Just checking in on your onboarding progress. Is there anything we can help you with to get you up and running?'
  },
  {
    id: 'feature',
    label: 'New Feature Announcement',
    message: 'Exciting news! We just released a new feature that we think you\'ll love. Let me know if you\'d like a quick walkthrough!'
  },
  {
    id: 'support',
    label: 'Technical Support Follow-Up',
    message: 'Following up on our recent conversation. Have you had a chance to try the solution we discussed? Let me know if you need any additional assistance.'
  },
  {
    id: 'meeting',
    label: 'Meeting Reminder',
    message: 'Just a friendly reminder about our scheduled meeting. Looking forward to connecting with you!'
  },
  {
    id: 'checkin',
    label: 'General Check-In',
    message: 'Hope everything is going well! Just wanted to reach out and see how things are progressing on your end.'
  }
];

const MAX_SMS_LENGTH = 160;

export function SMSComposer({ isOpen, onClose, client, onSmsSent }: SMSComposerProps) {
  const [message, setMessage] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleTemplateSelect = (templateId: string) => {
    const template = SMS_TEMPLATES.find(t => t.id === templateId);
    if (template) {
      setMessage(template.message);
      setSelectedTemplate(templateId);
    }
  };

  const handleSend = async () => {
    if (!message.trim()) {
      setError('Please enter a message');
      return;
    }

    try {
      setSending(true);
      setError('');

      const response = await fetch(`/api/v1/portal/clients/${client.id}/sms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
        },
        body: JSON.stringify({
          message: message.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to send SMS');
      }

      setSuccess(true);
      setTimeout(() => {
        setMessage('');
        setSelectedTemplate('');
        setSuccess(false);
        onSmsSent?.();
        onClose();
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to send SMS');
    } finally {
      setSending(false);
    }
  };

  const handleClose = () => {
    if (!sending) {
      setMessage('');
      setSelectedTemplate('');
      setError('');
      setSuccess(false);
      onClose();
    }
  };

  const characterCount = message.length;
  const isOverLimit = characterCount > MAX_SMS_LENGTH;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50"
            onClick={handleClose}
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed bottom-0 left-0 right-0 z-50 max-w-2xl mx-auto"
          >
            <div className="bg-gradient-to-br from-slate-800/95 to-slate-900/95 backdrop-blur-xl 
                          rounded-t-2xl border-t border-x border-slate-700/40 shadow-2xl p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-xl bg-gradient-to-r from-purple-500/20 to-purple-600/20 
                                border border-purple-400/30">
                    <MessageSquare className="w-6 h-6 text-purple-400" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">Send SMS</h3>
                    <p className="text-sm text-slate-400">
                      to {client.client_name}
                    </p>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.1, rotate: 90 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={handleClose}
                  disabled={sending}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 
                           rounded-lg transition-all disabled:opacity-50"
                >
                  <X className="w-6 h-6" />
                </motion.button>
              </div>

              <div className="bg-slate-700/30 rounded-lg p-3 mb-4">
                <p className="text-sm text-slate-400 mb-1">Recipient</p>
                <p className="text-white font-medium">{client.phone}</p>
              </div>

              <div className="mb-4">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Quick Templates
                </label>
                <select
                  value={selectedTemplate}
                  onChange={(e) => handleTemplateSelect(e.target.value)}
                  disabled={sending}
                  className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 
                           rounded-lg text-white placeholder-slate-400 
                           focus:outline-none focus:ring-2 focus:ring-purple-500/50 
                           focus:border-purple-500/50 transition-all disabled:opacity-50"
                >
                  <option value="">Select a template...</option>
                  {SMS_TEMPLATES.map(template => (
                    <option key={template.id} value={template.id}>
                      {template.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-slate-300">
                    Message
                  </label>
                  <span className={`text-sm font-medium ${
                    isOverLimit ? 'text-red-400' : 'text-slate-400'
                  }`}>
                    {characterCount} / {MAX_SMS_LENGTH}
                  </span>
                </div>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  disabled={sending}
                  rows={5}
                  placeholder="Type your message here..."
                  className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 
                           rounded-lg text-white placeholder-slate-400 resize-none
                           focus:outline-none focus:ring-2 focus:ring-purple-500/50 
                           focus:border-purple-500/50 transition-all disabled:opacity-50"
                />
                {isOverLimit && (
                  <p className="mt-2 text-sm text-red-400 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    Message exceeds {MAX_SMS_LENGTH} characters. It may be sent as multiple messages.
                  </p>
                )}
              </div>

              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-4 p-4 bg-red-500/20 border border-red-400/50 rounded-lg 
                           flex items-start gap-3"
                >
                  <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-red-300 font-medium">Error</p>
                    <p className="text-red-200 text-sm">{error}</p>
                  </div>
                </motion.div>
              )}

              {success && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-4 p-4 bg-emerald-500/20 border border-emerald-400/50 rounded-lg 
                           flex items-center gap-3"
                >
                  <Check className="w-5 h-5 text-emerald-400" />
                  <p className="text-emerald-300 font-medium">SMS sent successfully!</p>
                </motion.div>
              )}

              <div className="flex gap-3">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleClose}
                  disabled={sending}
                  className="flex-1 px-6 py-3 rounded-xl bg-slate-700/50 hover:bg-slate-700 
                           text-white font-medium transition-all disabled:opacity-50"
                >
                  Cancel
                </motion.button>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleSend}
                  disabled={sending || !message.trim() || success}
                  className="flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-xl 
                           bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 
                           hover:to-purple-700 text-white font-medium shadow-lg 
                           shadow-purple-500/30 transition-all disabled:opacity-50 
                           disabled:cursor-not-allowed"
                >
                  {sending ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white 
                                    rounded-full animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5" />
                      Send SMS
                    </>
                  )}
                </motion.button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
