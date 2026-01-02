import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Send, 
  Users, 
  Building2, 
  Shield, 
  Wrench,
  MessageSquare,
  History,
  CheckCircle,
  XCircle,
  Clock,
  Loader2
} from 'lucide-react';

interface BroadcastMessage {
  id: string;
  subject: string;
  message: string;
  target_type: string;
  delivery_method: string;
  status: string;
  recipients_count: number;
  success_count: number;
  failure_count: number;
  sent_at: string | null;
  created_at: string;
  creator?: {
    email: string;
    full_name: string | null;
  };
}

export default function SMSBroadcastPanel() {
  const [message, setMessage] = useState('');
  const [subject, setSubject] = useState('');
  const [targetType, setTargetType] = useState<'all_users' | 'org_admins' | 'prompt_engineers'>('all_users');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [history, setHistory] = useState<BroadcastMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    loadBroadcastHistory();
  }, []);

  const loadBroadcastHistory = async () => {
    try {
      setLoadingHistory(true);
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/broadcast/history`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setHistory(data.broadcasts || []);
      }
    } catch (error) {
      console.error('Failed to load broadcast history:', error);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSendBroadcast = async () => {
    if (!message.trim()) {
      setResult({ type: 'error', text: 'Please enter a message' });
      return;
    }

    try {
      setSending(true);
      setResult(null);

      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/broadcast/send`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          subject: subject || 'Lojiq Notification',
          message,
          target_type: targetType,
          delivery_method: 'sms'
        })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setResult({ 
          type: 'success', 
          text: `Broadcast sent! ${data.results?.success || 0} of ${data.results?.total || 0} recipients received the message.`
        });
        setMessage('');
        setSubject('');
        loadBroadcastHistory();
      } else {
        setResult({ type: 'error', text: data.error || 'Failed to send broadcast' });
      }
    } catch (error) {
      console.error('Broadcast error:', error);
      setResult({ type: 'error', text: 'Failed to send broadcast' });
    } finally {
      setSending(false);
    }
  };

  const handleSystemMaintenance = async () => {
    if (!message.trim()) {
      setResult({ type: 'error', text: 'Please enter a maintenance message' });
      return;
    }

    try {
      setSending(true);
      setResult(null);

      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/broadcast/system-maintenance`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message,
          scheduled_time: subject || null
        })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setResult({ 
          type: 'success', 
          text: `Maintenance alert sent to ${data.results?.success || 0} users.`
        });
        setMessage('');
        setSubject('');
        loadBroadcastHistory();
      } else {
        setResult({ type: 'error', text: data.error || 'Failed to send maintenance alert' });
      }
    } catch (error) {
      console.error('Maintenance alert error:', error);
      setResult({ type: 'error', text: 'Failed to send maintenance alert' });
    } finally {
      setSending(false);
    }
  };

  const targetOptions = [
    { value: 'all_users', label: 'All Users', icon: Users, description: 'Send to everyone with a phone number' },
    { value: 'org_admins', label: 'Organization Admins', icon: Building2, description: 'Send to organization administrators' },
    { value: 'prompt_engineers', label: 'Prompt Engineers', icon: Shield, description: 'Send to prompt engineering team' }
  ];

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'sent':
        return <CheckCircle className="w-4 h-4 text-green-400" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-400" />;
      case 'sending':
        return <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />;
      default:
        return <Clock className="w-4 h-4 text-slate-400" />;
    }
  };

  const formatTargetType = (type: string) => {
    switch (type) {
      case 'all_users': return 'All Users';
      case 'org_admins': return 'Org Admins';
      case 'prompt_engineers': return 'Prompt Engineers';
      case 'specific_org': return 'Specific Org';
      default: return type;
    }
  };

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-slate-900/60 backdrop-blur-xl rounded-2xl border border-slate-700/40 p-6"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-blue-500/20 rounded-xl">
            <MessageSquare className="w-6 h-6 text-blue-400" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">SMS Broadcast</h2>
            <p className="text-slate-400 text-sm">Send SMS notifications to users by role or to all users</p>
          </div>
        </div>

        {result && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mb-6 p-4 rounded-xl border ${
              result.type === 'success'
                ? 'bg-green-500/10 border-green-500/30 text-green-400'
                : 'bg-red-500/10 border-red-500/30 text-red-400'
            }`}
          >
            <div className="flex items-center gap-3">
              {result.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
              <span>{result.text}</span>
            </div>
          </motion.div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Target Audience</label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {targetOptions.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.value}
                    onClick={() => setTargetType(option.value as any)}
                    className={`p-4 rounded-xl border-2 transition-all text-left ${
                      targetType === option.value
                        ? 'border-blue-500 bg-blue-500/20'
                        : 'border-slate-600 bg-slate-800/30 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <Icon className={`w-5 h-5 ${targetType === option.value ? 'text-blue-400' : 'text-slate-400'}`} />
                      <span className={`font-medium ${targetType === option.value ? 'text-blue-400' : 'text-white'}`}>
                        {option.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{option.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Subject (Optional)</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Enter subject or scheduled time..."
              className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl text-white placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Message</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Enter your broadcast message..."
              rows={4}
              className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl text-white placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all resize-none"
            />
            <p className="text-xs text-slate-500 mt-1">{message.length}/160 characters (SMS limit)</p>
          </div>

          <div className="flex gap-3">
            <motion.button
              onClick={handleSendBroadcast}
              disabled={sending || !message.trim()}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sending ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  Send Broadcast
                </>
              )}
            </motion.button>

            <motion.button
              onClick={handleSystemMaintenance}
              disabled={sending || !message.trim()}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center justify-center gap-2 px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title="Send as System Maintenance Alert"
            >
              <Wrench className="w-5 h-5" />
              Maintenance Alert
            </motion.button>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-slate-900/60 backdrop-blur-xl rounded-2xl border border-slate-700/40 p-6"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-slate-500/20 rounded-xl">
            <History className="w-6 h-6 text-slate-400" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Broadcast History</h2>
            <p className="text-slate-400 text-sm">Recent SMS broadcasts sent from this panel</p>
          </div>
        </div>

        {loadingHistory ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
          </div>
        ) : history.length === 0 ? (
          <div className="text-center py-8 text-slate-400">
            <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>No broadcasts sent yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((broadcast) => (
              <div
                key={broadcast.id}
                className="p-4 bg-slate-800/30 rounded-xl border border-slate-700/30"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {getStatusIcon(broadcast.status)}
                    <span className="font-medium text-white">{broadcast.subject || 'No Subject'}</span>
                  </div>
                  <span className="text-xs text-slate-500">
                    {broadcast.sent_at ? new Date(broadcast.sent_at).toLocaleString() : new Date(broadcast.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm text-slate-400 mb-2 line-clamp-2">{broadcast.message}</p>
                <div className="flex items-center gap-4 text-xs text-slate-500">
                  <span className="px-2 py-1 bg-slate-700/50 rounded">{formatTargetType(broadcast.target_type)}</span>
                  <span className="text-green-400">{broadcast.success_count} sent</span>
                  {broadcast.failure_count > 0 && (
                    <span className="text-red-400">{broadcast.failure_count} failed</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}
