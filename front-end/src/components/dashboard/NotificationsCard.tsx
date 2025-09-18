import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, AlertCircle, CheckCircle2, Info, X, Eye, Settings, ExternalLink, Clock, Shield, Zap, CreditCard, BarChart3, RefreshCcw } from 'lucide-react';
import { CardWrapper } from './CardWrapper';
import { useNotifications, Notification } from '../../hooks/useNotifications';

export function NotificationsCard() {
  const {
    notifications,
    summary,
    loading,
    error,
    lastFetchTime,
    markAsRead,
    markAllAsRead,
    refetch
  } = useNotifications();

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
      case 'error': return 'text-red-400 bg-red-500/20 border-red-400/50';
      case 'critical': return 'text-red-400 bg-red-500/20 border-red-400/50';
      case 'warning': return 'text-amber-400 bg-amber-500/20 border-amber-400/50';
      case 'success': return 'text-emerald-400 bg-emerald-500/20 border-emerald-400/50';
      default: return 'text-blue-400 bg-blue-500/20 border-blue-400/50';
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

  const unreadCount = summary?.total_unread || 0;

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
      {notifications.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-8"
        >
          <Bell className="w-12 h-12 text-slate-400 mx-auto mb-4" />
          <h4 className="text-white font-medium mb-2">All caught up!</h4>
          <p className="text-slate-400 text-sm">No new notifications</p>
          {lastFetchTime && (
            <p className="text-slate-500 text-xs mt-2">
              Last checked: {lastFetchTime.toLocaleTimeString()}
            </p>
          )}
        </motion.div>
      ) : (
        <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
          {/* Mark All Read Button */}
          {unreadCount > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="flex items-center justify-between p-3 bg-slate-700/30 rounded-lg border border-slate-600/50"
            >
              <span className="text-slate-300 text-sm font-medium">
                {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''}
              </span>
              <motion.button
                onClick={handleMarkAllRead}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="text-blue-400 hover:text-blue-300 text-sm font-medium
                         px-3 py-1 rounded-md hover:bg-blue-500/20 transition-all duration-200"
              >
                Mark all read
              </motion.button>
            </motion.div>
          )}
          
          <AnimatePresence>
            {notifications.map((notification, index) => {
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
                           ${notification.read ? 'opacity-60' : ''}
                           ${getSeverityColor(notification.severity)}`}
                >
                  <div className="flex items-start gap-3">
                    <motion.div 
                      className={`flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center
                                ${getSeverityColor(notification.severity).includes('red') ? 'bg-red-500/20' :
                                  getSeverityColor(notification.severity).includes('amber') ? 'bg-amber-500/20' :
                                  getSeverityColor(notification.severity).includes('emerald') ? 'bg-emerald-500/20' :
                                  'bg-blue-500/20'}`}
                      whileHover={{ scale: 1.1 }}
                    >
                      <TypeIcon className="w-4 h-4" />
                    </motion.div>
                    
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-medium text-white">
                            {notification.title}
                          </h4>
                          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                            {notification.message}
                          </p>
                          <div className="flex items-center gap-2 mt-3">
                            <span className="text-xs text-slate-400">
                              {formatTimeAgo(notification.created_at)}
                            </span>
                            <span className="text-xs px-2 py-1 bg-slate-600/50 rounded-full text-slate-400 capitalize border border-slate-500/30">
                              {notification.type}
                            </span>
                            {notification.severity === 'critical' && (
                              <motion.span 
                                animate={{ opacity: [0.5, 1, 0.5] }}
                                transition={{ duration: 2, repeat: Infinity }}
                                className="text-xs px-2 py-1 bg-red-500/20 text-red-300 rounded-full 
                                         border border-red-400/50 font-medium"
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
                              className="p-1 text-slate-400 hover:text-white rounded 
                                       transition-colors"
                              title="Mark as read"
                            >
                              <Eye className="w-3 h-3" />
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
            <div className="pt-2 border-t border-slate-600/30">
              <div className="flex items-center justify-center gap-2 text-slate-500 text-xs">
                <Clock className="w-3 h-3" />
                <span>Last updated: {lastFetchTime.toLocaleTimeString()}</span>
                <motion.button
                  onClick={refetch}
                  whileHover={{ scale: 1.1, rotate: 180 }}
                  whileTap={{ scale: 0.9 }}
                  className="p-1 hover:text-slate-300 transition-colors"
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