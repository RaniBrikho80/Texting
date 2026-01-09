import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, Bell, CheckCheck, Trash2, AlertTriangle, MessageSquare, 
  Zap, Headphones, Send, Users, Clock, CheckCircle2, XCircle
} from 'lucide-react';
import { useStaffNotifications, StaffNotification } from '../contexts/StaffNotificationContext';
import { formatDistanceToNow } from 'date-fns';

interface StaffMember {
  id: string;
  email: string;
  name: string;
}

interface StaffNotificationManagerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function StaffNotificationManager({ isOpen, onClose }: StaffNotificationManagerProps) {
  const { 
    notifications, 
    unreadCount, 
    markAsRead, 
    markAllAsRead, 
    dismissNotification,
    clearAll 
  } = useStaffNotifications();

  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [selectedNotificationId, setSelectedNotificationId] = useState<string | null>(null);
  const [nudgeLoading, setNudgeLoading] = useState(false);
  const [nudgeMessage, setNudgeMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');

  useEffect(() => {
    if (isOpen) {
      fetchStaffMembers();
    }
  }, [isOpen]);

  const fetchStaffMembers = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/support/staff`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );
      if (response.ok) {
        const data = await response.json();
        setStaffMembers(data.staff || []);
      }
    } catch (error) {
      console.error('Failed to fetch staff members:', error);
    }
  };

  const handleNudge = async () => {
    if (!selectedStaffId || !selectedNotificationId) return;

    setNudgeLoading(true);
    setNudgeMessage(null);

    try {
      const token = localStorage.getItem('jwt_token');
      const notification = notifications.find(n => n.id === selectedNotificationId);
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/nudge`,
        {
          method: 'POST',
          headers: { 
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            staffId: selectedStaffId,
            notificationId: selectedNotificationId,
            notificationTitle: notification?.title,
            notificationMessage: notification?.message
          })
        }
      );

      if (response.ok) {
        const staff = staffMembers.find(s => s.id === selectedStaffId);
        setNudgeMessage({ 
          type: 'success', 
          text: `Nudge sent to ${staff?.name || staff?.email}!` 
        });
        setSelectedNotificationId(null);
        setSelectedStaffId('');
      } else {
        const data = await response.json();
        setNudgeMessage({ type: 'error', text: data.error || 'Failed to send nudge' });
      }
    } catch (error) {
      setNudgeMessage({ type: 'error', text: 'Failed to send nudge' });
    } finally {
      setNudgeLoading(false);
      setTimeout(() => setNudgeMessage(null), 3000);
    }
  };

  const getNotificationIcon = (type: StaffNotification['type']) => {
    switch (type) {
      case 'campaign_progress':
        return <Zap className="w-5 h-5 text-amber-400" />;
      case 'prompt_engineer_request':
        return <Headphones className="w-5 h-5 text-purple-400" />;
      case 'support_ticket':
        return <MessageSquare className="w-5 h-5 text-blue-400" />;
      case 'system_alert':
        return <AlertTriangle className="w-5 h-5 text-red-400" />;
      default:
        return <Bell className="w-5 h-5 text-gray-400" />;
    }
  };

  const getSeverityBadge = (severity: StaffNotification['severity']) => {
    switch (severity) {
      case 'critical':
        return <span className="px-2 py-0.5 text-xs rounded-full bg-red-500/20 text-red-400">Critical</span>;
      case 'warning':
        return <span className="px-2 py-0.5 text-xs rounded-full bg-amber-500/20 text-amber-400">Warning</span>;
      default:
        return <span className="px-2 py-0.5 text-xs rounded-full bg-blue-500/20 text-blue-400">Info</span>;
    }
  };

  const filteredNotifications = notifications.filter(n => {
    if (filter === 'unread') return !n.readAt;
    if (filter === 'read') return !!n.readAt;
    return true;
  });

  const readCount = notifications.filter(n => n.readAt).length;

  if (!isOpen) return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="w-full max-w-4xl max-h-[85vh] bg-gray-900 border border-gray-700/50 rounded-2xl 
                     shadow-2xl shadow-black/50 overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-6 border-b border-gray-700/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 
                            flex items-center justify-center">
                <Bell className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-white">Staff Notifications</h2>
                <p className="text-sm text-gray-400">Manage and respond to pending notifications</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-white hover:bg-gray-800/50 rounded-lg transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 border-b border-gray-700/50 bg-gray-800/30">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex gap-3">
                <div className="flex items-center gap-2 px-4 py-2 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                  <Clock className="w-4 h-4 text-amber-400" />
                  <span className="text-amber-400 font-medium">{unreadCount}</span>
                  <span className="text-gray-400 text-sm">Pending</span>
                </div>
                <div className="flex items-center gap-2 px-4 py-2 bg-green-500/10 border border-green-500/20 rounded-lg">
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                  <span className="text-green-400 font-medium">{readCount}</span>
                  <span className="text-gray-400 text-sm">Read</span>
                </div>
                <div className="flex items-center gap-2 px-4 py-2 bg-gray-500/10 border border-gray-500/20 rounded-lg">
                  <Bell className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-300 font-medium">{notifications.length}</span>
                  <span className="text-gray-400 text-sm">Total</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as 'all' | 'unread' | 'read')}
                  className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-gray-300
                           focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                >
                  <option value="all">All Notifications</option>
                  <option value="unread">Unread Only</option>
                  <option value="read">Read Only</option>
                </select>
                {notifications.length > 0 && (
                  <>
                    <button
                      onClick={markAllAsRead}
                      className="px-3 py-2 text-sm text-gray-300 hover:text-green-400 hover:bg-green-500/10 
                               border border-gray-700 rounded-lg transition-all flex items-center gap-2"
                    >
                      <CheckCheck className="w-4 h-4" />
                      Mark All Read
                    </button>
                    <button
                      onClick={clearAll}
                      className="px-3 py-2 text-sm text-gray-300 hover:text-red-400 hover:bg-red-500/10 
                               border border-gray-700 rounded-lg transition-all flex items-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      Clear All
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="p-4 border-b border-gray-700/50 bg-gradient-to-r from-purple-500/5 to-blue-500/5">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-purple-400" />
                <span className="text-sm text-gray-300">Nudge Staff Member:</span>
              </div>
              <select
                value={selectedStaffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="flex-1 max-w-xs px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-gray-300
                         focus:outline-none focus:ring-2 focus:ring-purple-500/50"
              >
                <option value="">Select staff member...</option>
                {staffMembers.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.name} ({staff.email})
                  </option>
                ))}
              </select>
              <button
                onClick={handleNudge}
                disabled={!selectedStaffId || !selectedNotificationId || nudgeLoading}
                className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-all
                          ${selectedStaffId && selectedNotificationId
                            ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-500 hover:to-blue-500'
                            : 'bg-gray-700 text-gray-500 cursor-not-allowed'
                          }`}
              >
                {nudgeLoading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Send Nudge
              </button>
              {!selectedNotificationId && selectedStaffId && (
                <span className="text-xs text-gray-500">Select a notification below to nudge about</span>
              )}
            </div>
            {nudgeMessage && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`mt-3 px-3 py-2 rounded-lg text-sm flex items-center gap-2 ${
                  nudgeMessage.type === 'success' 
                    ? 'bg-green-500/20 text-green-400' 
                    : 'bg-red-500/20 text-red-400'
                }`}
              >
                {nudgeMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                {nudgeMessage.text}
              </motion.div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto">
            {filteredNotifications.length === 0 ? (
              <div className="p-12 text-center">
                <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gray-800/50 flex items-center justify-center">
                  <Bell className="w-8 h-8 text-gray-600" />
                </div>
                <p className="text-gray-400 text-lg">No notifications</p>
                <p className="text-gray-500 text-sm mt-1">You're all caught up!</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-800/50">
                {filteredNotifications.map((notification) => (
                  <motion.div
                    key={notification.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={`p-4 hover:bg-gray-800/30 transition-all cursor-pointer relative group
                              ${selectedNotificationId === notification.id 
                                ? 'bg-purple-500/10 border-l-4 border-l-purple-500' 
                                : !notification.readAt 
                                  ? 'bg-gray-800/20 border-l-4 border-l-amber-500' 
                                  : 'border-l-4 border-l-transparent'
                              }`}
                    onClick={() => {
                      setSelectedNotificationId(
                        selectedNotificationId === notification.id ? null : notification.id
                      );
                      if (!notification.readAt) {
                        markAsRead(notification.id);
                      }
                    }}
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-gray-800/50 flex items-center justify-center">
                        {getNotificationIcon(notification.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-1">
                          <p className={`font-medium ${notification.readAt ? 'text-gray-300' : 'text-white'}`}>
                            {notification.title}
                          </p>
                          {getSeverityBadge(notification.severity)}
                          {!notification.readAt && (
                            <span className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
                          )}
                          {selectedNotificationId === notification.id && (
                            <span className="px-2 py-0.5 text-xs rounded-full bg-purple-500/20 text-purple-400">
                              Selected for Nudge
                            </span>
                          )}
                        </div>
                        <p className="text-gray-400 text-sm">
                          {notification.message}
                        </p>
                        <div className="flex items-center gap-4 mt-2">
                          {notification.metadata?.organizationName && (
                            <span className="text-purple-400 text-xs">
                              {notification.metadata.organizationName}
                            </span>
                          )}
                          <span className="text-gray-500 text-xs">
                            {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                        {notification.metadata?.actionUrl && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              window.location.href = notification.metadata!.actionUrl!;
                            }}
                            className="px-3 py-1.5 text-xs bg-purple-500/20 text-purple-400 rounded-lg 
                                     hover:bg-purple-500/30 transition-all"
                          >
                            View Details
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            dismissNotification(notification.id);
                          }}
                          className="p-1.5 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                          title="Dismiss"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}
