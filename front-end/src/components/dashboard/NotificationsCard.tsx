import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, AlertCircle, CheckCircle2, Info, X, Eye, Settings, ExternalLink, Clock, Shield, Zap, CreditCard, BarChart3, RefreshCcw, AlertTriangle, Trash2 } from 'lucide-react';
import { CardWrapper } from './CardWrapper';
import { useNotifications, Notification } from '../../hooks/useNotifications';
import { useNavigate } from 'react-router-dom';

export function NotificationsCard() {
  const {
    notifications,
    summary,
    loading,
    error,
    lastFetchTime,
    markAsRead,
    markAllAsRead,
    archiveNotification,
    archiveAll,
    refetch
  } = useNotifications();

  const [clearingAll, setClearingAll] = useState(false);

  const getSeverityIcon = (severity: Notification['severity']) => {
    switch (severity) {
      case 'error': return AlertCircle;
      case 'critical': return AlertCircle;
      case 'warning': return AlertCircle;
      case 'success': return CheckCircle2;
      default: return Info;
    }
  };

  const getSeverityColor = (severity: Notification['severity']) => {
    switch (severity) {
      case 'error': return 'badge-error';
      case 'critical': return 'badge-critical';
      case 'warning': return 'badge-warning';
      case 'success': return 'badge-success';
      default: return 'badge-info';
    }
  };

  const getTypeIcon = (type: Notification['type'], subtype?: string) => {
    switch (type) {
      case 'billing': return CreditCard;
      case 'campaign': return BarChart3;
      case 'quality': return Shield;
      case 'system': return Settings;
      case 'transfer': return Zap;
      default: return Info;
    }
  };

  const getSeverityIconBg = (severity: Notification['severity']) => {
    switch (severity) {
      case 'error':
      case 'critical':
        return 'bg-red-500/20';
      case 'warning':
        return 'bg-amber-500/20';
      case 'success':
        return 'bg-emerald-500/20';
      default:
        return 'bg-blue-500/20';
    }
  };

  const formatTimeAgo = (isoString: string) => {
    const now = new Date();
    const timestamp = new Date(isoString);
    const diffInHours = Math.floor((now.getTime() - timestamp.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 1) return 'Just now';
    if (diffInHours < 24) return `${diffInHours}h ago`;
    return `${Math.floor(diffInHours / 24)}d ago`;
  };

  const handleMarkRead = (id: string) => {
    markAsRead(id);
  };

  const handleMarkAllRead = () => {
    markAllAsRead();
  };

  const handleDismiss = (id: string) => {
    archiveNotification(id);
  };

  const navigate = useNavigate();

  const isLowBalanceNotification = (notification: Notification) => {
    return notification.type === 'billing' && 
           (notification.subtype === 'low_balance' || notification.subtype === 'low_balance_warning');
  };

  // Separate low balance notifications from regular ones
  const { lowBalanceNotification, regularNotifications } = useMemo(() => {
    const lowBalance = notifications.find(n => isLowBalanceNotification(n));
    const regular = notifications.filter(n => !isLowBalanceNotification(n));
    return { lowBalanceNotification: lowBalance, regularNotifications: regular };
  }, [notifications]);

  const unreadCount = summary?.total_unread || 0;

  const handleAddFunds = () => {
    navigate('/admin?tab=billing');
  };

  const handleClearAll = async () => {
    if (clearingAll) return;
    setClearingAll(true);
    try {
      await archiveAll();
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <CardWrapper
      title={
        <div className="flex items-center gap-3">
          <span>Notifications</span>
          {unreadCount > 0 && (
            <motion.span 
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="inline-flex items-center justify-center w-5 h-5 bg-red-500 
                       text-white text-xs font-bold rounded-full"
            >
              {unreadCount}
            </motion.span>
          )}
        </div>
      }
      subtitle="System and QA alerts"
      loading={loading}
      error={error}
      onRefresh={refetch}
    >
      {/* Low Balance Banner - persistent, non-dismissible */}
      {lowBalanceNotification && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 p-4 rounded-lg border-2 border-amber-500/50 bg-gradient-to-r from-amber-500/20 to-orange-500/20"
        >
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-amber-500/30 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-sm font-semibold text-amber-200">
                {lowBalanceNotification.title}
              </h4>
              <p className="text-xs text-amber-300/80 mt-1">
                {lowBalanceNotification.message}
              </p>
              <motion.button
                onClick={handleAddFunds}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="mt-3 inline-flex items-center gap-2 px-4 py-2 
                         bg-amber-500 hover:bg-amber-400 text-black font-semibold
                         rounded-lg text-sm transition-all duration-200 shadow-lg"
              >
                <CreditCard className="w-4 h-4" />
                Add Funds
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}

      {regularNotifications.length === 0 && !lowBalanceNotification ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-8"
        >
          <Bell className="w-12 h-12 text-theme-tertiary mx-auto mb-4" />
          <h4 className="text-theme-primary font-medium mb-2">All caught up!</h4>
          <p className="text-theme-secondary text-sm">No new notifications</p>
          {lastFetchTime && (
            <p className="text-theme-tertiary text-xs mt-2">
              Last checked: {lastFetchTime.toLocaleTimeString()}
            </p>
          )}
        </motion.div>
      ) : regularNotifications.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-4"
        >
          <p className="text-theme-secondary text-sm">No other notifications</p>
        </motion.div>
      ) : (
        <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
          {/* Action Buttons */}
          {(unreadCount > 0 || regularNotifications.length > 0) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="flex items-center justify-between p-3 bg-slate-700/30 rounded-lg border border-slate-600/50"
            >
              <span className="text-theme-secondary text-sm font-medium">
                {regularNotifications.length} notification{regularNotifications.length !== 1 ? 's' : ''}
                {unreadCount > 0 && ` (${unreadCount} unread)`}
              </span>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <motion.button
                    onClick={handleMarkAllRead}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="text-blue-400 hover:text-blue-300 text-sm font-medium
                             px-3 py-1 rounded-md hover:bg-blue-500/20 transition-all duration-200"
                  >
                    Mark all read
                  </motion.button>
                )}
                <motion.button
                  onClick={handleClearAll}
                  disabled={clearingAll}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-1.5 text-red-400 hover:text-red-300 text-sm font-medium
                           px-3 py-1 rounded-md hover:bg-red-500/20 transition-all duration-200
                           disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {clearingAll ? 'Clearing...' : 'Clear All'}
                </motion.button>
              </div>
            </motion.div>
          )}
          
          <AnimatePresence>
            {regularNotifications.map((notification, index) => {
              const SeverityIcon = getSeverityIcon(notification.severity);
              const TypeIcon = getTypeIcon(notification.type, notification.subtype);
              
              return (
                <motion.div
                  key={notification.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20, height: 0 }}
                  transition={{ delay: index * 0.05, duration: 0.4 }}
                  className={`relative p-4 rounded-lg border transition-all duration-200
                           ${notification.is_read ? 'opacity-60' : ''}
                           ${getSeverityColor(notification.severity)}`}
                >
                  <div className="flex items-start gap-3">
                    <motion.div 
                      className={`flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center
                                ${getSeverityIconBg(notification.severity)}`}
                      whileHover={{ scale: 1.1 }}
                    >
                      <TypeIcon className="w-4 h-4" />
                    </motion.div>
                    
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-medium text-theme-primary">
                            {notification.title}
                          </h4>
                          <p className="text-xs text-theme-secondary mt-1 leading-relaxed">
                            {notification.message}
                          </p>
                          <div className="flex items-center gap-2 mt-3">
                            <span className="text-xs text-theme-tertiary">
                              {formatTimeAgo(notification.created_at)}
                            </span>
                            <span className="text-xs px-2 py-1 surface-muted rounded-full text-theme-tertiary capitalize border border-theme">
                              {notification.type}
                            </span>
                            {notification.severity === 'critical' && (
                              <motion.span 
                                animate={{ opacity: [0.5, 1, 0.5] }}
                                transition={{ duration: 2, repeat: Infinity }}
                                className="text-xs px-2 py-1 rounded-full font-medium badge-critical"
                              >
                                URGENT
                              </motion.span>
                            )}
                          </div>
                          
                          {/* Action Button */}
                          {notification.action_url && (
                            <motion.a
                              href={notification.action_url}
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              className="inline-flex items-center gap-2 mt-3 px-3 py-1.5 
                                       bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 hover:text-blue-200
                                       border border-blue-400/50 rounded-lg text-xs font-medium
                                       transition-all duration-200"
                            >
                              <ExternalLink className="w-3 h-3" />
                              {notification.action_type === 'view_diagnostics' ? 'View Diagnostics' : 'Take Action'}
                            </motion.a>
                          )}
                        </div>
                        
                        <div className="flex items-center gap-1 ml-2">
                          <div className="flex items-center gap-1">
                            <SeverityIcon className={`w-3 h-3 ${
                              notification.severity === 'critical' ? 'text-red-400' :
                              notification.severity === 'warning' ? 'text-amber-400' :
                              notification.severity === 'success' ? 'text-emerald-400' :
                              'text-blue-400'
                            }`} />
                          </div>
                          
                          {!notification.is_read && (
                            <motion.button
                              onClick={() => handleMarkRead(notification.id)}
                              whileHover={{ scale: 1.1 }}
                              whileTap={{ scale: 0.9 }}
                              className="p-1 text-theme-tertiary hover:text-theme-primary rounded 
                                       transition-colors"
                              title="Mark as read"
                            >
                              <Eye className="w-3 h-3" />
                            </motion.button>
                          )}
                          
                          {/* X button to dismiss - hide for low balance notifications */}
                          {!isLowBalanceNotification(notification) && (
                            <motion.button
                              onClick={() => handleDismiss(notification.id)}
                              whileHover={{ scale: 1.1 }}
                              whileTap={{ scale: 0.9 }}
                              className="p-1 text-theme-tertiary hover:text-red-400 rounded 
                                       transition-colors"
                              title="Dismiss notification"
                            >
                              <X className="w-3 h-3" />
                            </motion.button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          
          {/* Footer with last update time */}
          {lastFetchTime && (
            <div className="pt-2 border-t border-theme">
              <div className="flex items-center justify-center gap-2 text-theme-tertiary text-xs">
                <Clock className="w-3 h-3" />
                <span>Last updated: {lastFetchTime.toLocaleTimeString()}</span>
                <motion.button
                  onClick={refetch}
                  whileHover={{ scale: 1.1, rotate: 180 }}
                  whileTap={{ scale: 0.9 }}
                  className="p-1 hover:text-theme-secondary transition-colors"
                  title="Refresh now"
                >
                  <RefreshCcw className="w-3 h-3" />
                </motion.button>
              </div>
            </div>
          )}
        </div>
      )}
    </CardWrapper>
  );
}