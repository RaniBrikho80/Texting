import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Mail, Send, CheckCircle, XCircle, Loader2, AlertTriangle } from 'lucide-react';

interface NotificationType {
  id: string;
  name: string;
  description: string;
}

interface SendResult {
  notificationType: string;
  name: string;
  success: boolean;
  error?: string;
  simulated?: boolean;
}

const TestEmailPanel: React.FC = () => {
  const [notificationTypes, setNotificationTypes] = useState<NotificationType[]>([]);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [selectedType, setSelectedType] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [sendingAll, setSendingAll] = useState(false);
  const [results, setResults] = useState<SendResult[]>([]);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchNotificationTypes();
  }, []);

  const fetchNotificationTypes = async () => {
    try {
      const response = await fetch('/api/v1/staff-notifications/test-email/types', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      const data = await response.json();
      if (data.success) {
        setNotificationTypes(data.notificationTypes);
      }
    } catch (error) {
      console.error('Failed to fetch notification types:', error);
    }
  };

  const sendTestEmail = async (typeId: string) => {
    setLoading(true);
    setMessage(null);
    setResults([]);

    try {
      const response = await fetch('/api/v1/staff-notifications/test-email/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          notificationType: typeId,
          recipientEmail: recipientEmail || undefined
        })
      });

      const data = await response.json();

      if (data.success) {
        setMessage({ 
          type: 'success', 
          text: data.message + (data.simulated ? ' (Simulated - SendGrid not configured)' : '')
        });
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to send test email' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to send test email' });
    } finally {
      setLoading(false);
    }
  };

  const sendAllTestEmails = async () => {
    setSendingAll(true);
    setMessage(null);
    setResults([]);

    try {
      const response = await fetch('/api/v1/staff-notifications/test-email/send-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          recipientEmail: recipientEmail || undefined
        })
      });

      const data = await response.json();

      if (data.results) {
        setResults(data.results);
        const successCount = data.results.filter((r: SendResult) => r.success).length;
        setMessage({ 
          type: data.success ? 'success' : 'error', 
          text: `Sent ${successCount} of ${data.results.length} test emails`
        });
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to send test emails' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to send test emails' });
    } finally {
      setSendingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-3">
            <Mail className="w-7 h-7 text-blue-400" />
            Test Email Notifications
          </h2>
          <p className="text-gray-400 mt-1">
            Send test emails to verify notification templates are working correctly
          </p>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-6"
      >
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Recipient Email (optional - defaults to your email)
            </label>
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="recipient@example.com"
              className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {notificationTypes.map((type) => (
              <motion.button
                key={type.id}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setSelectedType(type.id);
                  sendTestEmail(type.id);
                }}
                disabled={loading || sendingAll}
                className={`p-4 rounded-xl border text-left transition-all ${
                  loading && selectedType === type.id
                    ? 'bg-blue-500/20 border-blue-500/50'
                    : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h3 className="font-medium text-white">{type.name}</h3>
                    <p className="text-sm text-gray-400 mt-1">{type.description}</p>
                  </div>
                  {loading && selectedType === type.id ? (
                    <Loader2 className="w-5 h-5 text-blue-400 animate-spin flex-shrink-0" />
                  ) : (
                    <Send className="w-5 h-5 text-gray-500 flex-shrink-0" />
                  )}
                </div>
              </motion.button>
            ))}
          </div>

          <div className="border-t border-white/10 pt-6">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={sendAllTestEmails}
              disabled={loading || sendingAll}
              className="w-full py-4 px-6 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 rounded-xl text-white font-medium flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sendingAll ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Sending All Test Emails...
                </>
              ) : (
                <>
                  <Mail className="w-5 h-5" />
                  Send All Test Emails
                </>
              )}
            </motion.button>
          </div>

          {message && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`p-4 rounded-lg flex items-center gap-3 ${
                message.type === 'success'
                  ? 'bg-green-500/10 border border-green-500/30 text-green-400'
                  : 'bg-red-500/10 border border-red-500/30 text-red-400'
              }`}
            >
              {message.type === 'success' ? (
                <CheckCircle className="w-5 h-5 flex-shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 flex-shrink-0" />
              )}
              <span>{message.text}</span>
            </motion.div>
          )}

          {results.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-gray-400">Results:</h4>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {results.map((result, index) => (
                  <div
                    key={index}
                    className={`p-3 rounded-lg flex items-center justify-between ${
                      result.success
                        ? 'bg-green-500/10 border border-green-500/20'
                        : 'bg-red-500/10 border border-red-500/20'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {result.success ? (
                        <CheckCircle className="w-4 h-4 text-green-400" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-400" />
                      )}
                      <span className={result.success ? 'text-green-300' : 'text-red-300'}>
                        {result.name}
                      </span>
                    </div>
                    {result.simulated && (
                      <span className="text-xs text-yellow-400 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Simulated
                      </span>
                    )}
                    {result.error && (
                      <span className="text-xs text-red-400">{result.error}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="font-medium text-amber-300">Testing Notes</h4>
            <p className="text-sm text-amber-200/70 mt-1">
              Test emails are prefixed with [TEST] to distinguish them from real notifications.
              If emails show as "Simulated", check that SENDGRID_API_KEY is properly configured.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TestEmailPanel;
