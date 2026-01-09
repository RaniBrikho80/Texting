import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, X, CheckCheck, Trash2, AlertTriangle, MessageSquare, Zap, Headphones } from 'lucide-react';
import { useStaffNotifications, StaffNotification } from '../contexts/StaffNotificationContext';
import { formatDistanceToNow } from 'date-fns';

export function NotificationBell() {
  const { 
    notifications, 
    unreadCount, 
    isConnected,
    markAsRead, 
    markAllAsRead, 
    dismissNotification,
    clearAll 
  } = useStaffNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const getNotificationIcon = (type: StaffNotification['type']) => {
    switch (type) {
      case 'campaign_progress':
        return <Zap className="w-4 h-4 text-amber-400" />;
      case 'prompt_engineer_request':
        return <Headphones className="w-4 h-4 text-purple-400" />;
      case 'support_ticket':
        return <MessageSquare className="w-4 h-4 text-blue-400" />;
      case 'system_alert':
        return <AlertTriangle className="w-4 h-4 text-red-400" />;
      default:
        return <Bell className="w-4 h-4 text-gray-400" />;
    }
  };

  const getSeverityStyle = (severity: StaffNotification['severity']) => {
    switch (severity) {
      case 'critical':
        return 'border-l-4 border-l-red-500 bg-red-500/5';
      case 'warning':
        return 'border-l-4 border-l-amber-500 bg-amber-500/5';
      default:
        return 'border-l-4 border-l-blue-500 bg-blue-500/5';
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <motion.button
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className={`relative p-2.5 rounded-lg border transition-all duration-300 group ${
          isOpen 
            ? 'bg-purple-500/20 border-purple-500/50' 
            : 'theme-toggle hover:border-purple-500/30'
        }`}
        aria-label="Staff Notifications"
        title="Staff Notifications"
      >
        <Bell className={`w-5 h-5 transition-colors ${
          isOpen ? 'text-purple-400' : 'text-slate-300 group-hover:text-purple-400'
        }`} />
        
        {unreadCount > 0 && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center
                     bg-gradient-to-r from-red-500 to-pink-500 text-white text-[10px] font-bold rounded-full
                     shadow-lg shadow-red-500/30"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </motion.span>
        )}

        {!isConnected && (
          <span className="absolute bottom-0 right-0 w-2 h-2 bg-yellow-500 rounded-full animate-pulse" 
                title="Reconnecting..." />
        )}
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="absolute right-0 mt-2 w-96 max-h-[500px] overflow-hidden
                     bg-gray-900/95 backdrop-blur-xl border border-gray-700/50 rounded-xl
                     shadow-2xl shadow-black/50 z-[100]"
          >
            <div className="p-4 border-b border-gray-700/50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-white">Notifications</h3>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 bg-purple-500/20 text-purple-400 text-xs rounded-full">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {notifications.length > 0 && (
                  <>
                    <button
                      onClick={markAllAsRead}
                      className="p-1.5 text-gray-400 hover:text-green-400 hover:bg-green-500/10 rounded-lg transition-all"
                      title="Mark all as read"
                    >
                      <CheckCheck className="w-4 h-4" />
                    </button>
                    <button
                      onClick={clearAll}
                      className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                      title="Clear all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="overflow-y-auto max-h-[400px] scrollbar-thin scrollbar-thumb-gray-700">
              {notifications.length === 0 ? (
                <div className="p-8 text-center">
                  <Bell className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                  <p className="text-gray-400">No notifications</p>
                  <p className="text-gray-500 text-sm mt-1">You're all caught up!</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-800/50">
                  {notifications.map((notification) => (
                    <motion.div
                      key={notification.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      className={`p-4 hover:bg-gray-800/30 transition-colors cursor-pointer relative group
                                ${getSeverityStyle(notification.severity)}
                                ${!notification.readAt ? 'bg-gray-800/20' : ''}`}
                      onClick={() => {
                        markAsRead(notification.id);
                        if (notification.metadata?.actionUrl) {
                          window.location.href = notification.metadata.actionUrl;
                          setIsOpen(false);
                        }
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-gray-800/50 flex items-center justify-center">
                          {getNotificationIcon(notification.type)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className={`font-medium text-sm ${notification.readAt ? 'text-gray-300' : 'text-white'}`}>
                              {notification.title}
                            </p>
                            {!notification.readAt && (
                              <span className="w-2 h-2 bg-purple-500 rounded-full flex-shrink-0" />
                            )}
                          </div>
                          <p className="text-gray-400 text-sm mt-1 line-clamp-2">
                            {notification.message}
                          </p>
                          {notification.metadata?.organizationName && (
                            <p className="text-purple-400 text-xs mt-1">
                              {notification.metadata.organizationName}
                            </p>
                          )}
                          <p className="text-gray-500 text-xs mt-2">
                            {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                          </p>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            dismissNotification(notification.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 text-gray-500 hover:text-red-400 
                                   hover:bg-red-500/10 rounded transition-all"
                          title="Dismiss"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>

            {notifications.length > 0 && (
              <div className="p-3 border-t border-gray-700/50 text-center">
                <button
                  onClick={() => {
                    setIsOpen(false);
                    window.location.href = '/staff-support';
                  }}
                  className="text-sm text-purple-400 hover:text-purple-300 transition-colors"
                >
                  View all in Support Portal
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
