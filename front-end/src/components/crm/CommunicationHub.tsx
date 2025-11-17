import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Phone,
  MessageSquare,
  Copy,
  Check,
  PhoneOutgoing,
  PhoneIncoming,
  Play,
  Pause,
  Clock,
  Send,
  Sparkles
} from 'lucide-react';
import { CRMClient } from '../../types/crm';
import { SMSComposer } from './SMSComposer';
import { AICallModal } from './AICallModal';

interface CommunicationHubProps {
  client: CRMClient;
}

interface Communication {
  id: string;
  type: 'call' | 'sms';
  direction: 'inbound' | 'outbound';
  timestamp: string;
  duration?: number;
  status: string;
  content?: string;
  recordingUrl?: string;
  sender?: string;
}

export function CommunicationHub({ client }: CommunicationHubProps) {
  const [communications, setCommunications] = useState<Communication[]>([]);
  const [loading, setLoading] = useState(true);
  const [phoneCopied, setPhoneCopied] = useState(false);
  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [playingRecording, setPlayingRecording] = useState<string | null>(null);

  useEffect(() => {
    loadCommunications();
  }, [client.id]);

  const loadCommunications = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/v1/portal/clients/${client.id}/communications`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setCommunications(data.data || []);
      }
    } catch (error) {
      console.error('Failed to load communications:', error);
    } finally {
      setLoading(false);
    }
  };

  const copyPhoneNumber = () => {
    if (client.phone) {
      navigator.clipboard.writeText(client.phone);
      setPhoneCopied(true);
      setTimeout(() => setPhoneCopied(false), 2000);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) {
      return `${diffMins} minutes ago`;
    } else if (diffHours < 24) {
      return `${diffHours} hours ago`;
    } else if (diffDays < 7) {
      return `${diffDays} days ago`;
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
      });
    }
  };

  const toggleRecording = (recordingUrl: string) => {
    if (playingRecording === recordingUrl) {
      setPlayingRecording(null);
    } else {
      setPlayingRecording(recordingUrl);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl 
                    rounded-xl border border-slate-700/40 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Phone className="w-5 h-5 text-blue-400" />
            <div>
              <h3 className="text-lg font-semibold text-white">
                {client.phone || 'No phone number'}
              </h3>
              <p className="text-sm text-slate-400">Primary contact number</p>
            </div>
          </div>
          
          {client.phone && (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={copyPhoneNumber}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-700/50 
                       hover:bg-slate-700 text-slate-300 hover:text-white transition-all"
            >
              {phoneCopied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span className="text-sm">Copy</span>
                </>
              )}
            </motion.button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setCallModalOpen(true)}
            disabled={!client.phone}
            className="flex items-center justify-center gap-2 px-6 py-4 rounded-xl 
                     bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 
                     hover:to-blue-700 text-white font-medium shadow-lg 
                     shadow-blue-500/30 transition-all disabled:opacity-50 
                     disabled:cursor-not-allowed"
          >
            <Sparkles className="w-5 h-5" />
            Start AI Call
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setSmsModalOpen(true)}
            disabled={!client.phone}
            className="flex items-center justify-center gap-2 px-6 py-4 rounded-xl 
                     bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 
                     hover:to-purple-700 text-white font-medium shadow-lg 
                     shadow-purple-500/30 transition-all disabled:opacity-50 
                     disabled:cursor-not-allowed"
          >
            <Send className="w-5 h-5" />
            Send SMS
          </motion.button>
        </div>
      </div>

      <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700/40 p-6">
        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <Clock className="w-5 h-5 text-emerald-400" />
          Activity Timeline
        </h3>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-400"></div>
          </div>
        ) : communications.length === 0 ? (
          <div className="text-center py-12">
            <MessageSquare className="w-16 h-16 text-slate-600 mx-auto mb-4" />
            <h4 className="text-xl font-semibold text-white mb-2">
              No Communications Yet
            </h4>
            <p className="text-slate-400 mb-6">
              Start engaging with {client.client_name} by making a call or sending an SMS
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <AnimatePresence>
              {communications.map((comm, index) => (
                <motion.div
                  key={comm.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className="bg-slate-900/50 rounded-lg border border-slate-700/40 p-4 
                           hover:border-slate-600/60 transition-all"
                >
                  <div className="flex items-start gap-4">
                    <div className={`p-3 rounded-lg ${
                      comm.type === 'call'
                        ? comm.direction === 'outbound'
                          ? 'bg-blue-500/20 text-blue-400'
                          : 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-purple-500/20 text-purple-400'
                    }`}>
                      {comm.type === 'call' ? (
                        comm.direction === 'outbound' ? (
                          <PhoneOutgoing className="w-5 h-5" />
                        ) : (
                          <PhoneIncoming className="w-5 h-5" />
                        )
                      ) : (
                        <MessageSquare className="w-5 h-5" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h4 className="text-white font-medium">
                            {comm.type === 'call'
                              ? `${comm.direction === 'outbound' ? 'Outbound' : 'Inbound'} Call`
                              : `SMS ${comm.direction === 'outbound' ? 'Sent' : 'Received'}`}
                          </h4>
                          <p className="text-sm text-slate-400">
                            {formatTimestamp(comm.timestamp)}
                          </p>
                        </div>
                        
                        {comm.type === 'call' && comm.duration !== undefined && (
                          <div className="flex items-center gap-2 px-3 py-1 rounded-full 
                                        bg-slate-700/50 text-slate-300">
                            <Clock className="w-4 h-4" />
                            <span className="text-sm font-medium">
                              {formatDuration(comm.duration)}
                            </span>
                          </div>
                        )}
                      </div>

                      {comm.content && (
                        <p className="text-slate-300 mb-3">
                          {comm.content}
                        </p>
                      )}

                      <div className="flex items-center gap-2">
                        <span className={`inline-flex px-3 py-1 rounded-full text-xs font-medium ${
                          comm.status === 'completed' || comm.status === 'delivered'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                            : comm.status === 'failed'
                            ? 'bg-red-500/20 text-red-300 border border-red-400/50'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                        }`}>
                          {comm.status}
                        </span>

                        {comm.recordingUrl && (
                          <motion.button
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => toggleRecording(comm.recordingUrl!)}
                            className="flex items-center gap-2 px-3 py-1 rounded-full 
                                     bg-blue-500/20 text-blue-300 border border-blue-400/50 
                                     hover:bg-blue-500/30 transition-all text-xs font-medium"
                          >
                            {playingRecording === comm.recordingUrl ? (
                              <>
                                <Pause className="w-3 h-3" />
                                Pause Recording
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3" />
                                Play Recording
                              </>
                            )}
                          </motion.button>
                        )}
                      </div>

                      {playingRecording === comm.recordingUrl && comm.recordingUrl && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mt-3"
                        >
                          <audio
                            src={comm.recordingUrl}
                            controls
                            autoPlay
                            className="w-full"
                            onEnded={() => setPlayingRecording(null)}
                          />
                        </motion.div>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <SMSComposer
        isOpen={smsModalOpen}
        onClose={() => setSmsModalOpen(false)}
        client={client}
        onSmsSent={loadCommunications}
      />

      <AICallModal
        isOpen={callModalOpen}
        onClose={() => setCallModalOpen(false)}
        client={client}
        onCallInitiated={loadCommunications}
      />
    </div>
  );
}
