import React, { useState, useEffect, createContext, useContext } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

interface Notification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
  duration?: number;
  campaign?: {
    id: string;
    name: string;
    organization_name: string;
  };
}

interface NotificationContextType {
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, 'id'>) => void;
  removeNotification: (id: string) => void;
  clearAll: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};

const notificationIcons = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info
};

const notificationColors = {
  success: 'green',
  error: 'red',
  warning: 'yellow',
  info: 'blue'
};

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const addNotification = (notification: Omit<Notification, 'id'>) => {
    const id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
    const newNotification = { ...notification, id };
    
    setNotifications(prev => [newNotification, ...prev]);

    // Auto-remove after duration (default 5 seconds)
    const duration = notification.duration || 5000;
    setTimeout(() => {
      removeNotification(id);
    }, duration);
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  return (
    <NotificationContext.Provider value={{ notifications, addNotification, removeNotification, clearAll }}>
      {children}
      <NotificationToasts notifications={notifications} onRemove={removeNotification} />
    </NotificationContext.Provider>
  );
};

const NotificationToasts: React.FC<{
  notifications: Notification[];
  onRemove: (id: string) => void;
}> = ({ notifications, onRemove }) => {
  return (
    <div className="fixed top-4 right-4 z-50 space-y-2">
      <AnimatePresence>
        {notifications.map((notification) => {
          const Icon = notificationIcons[notification.type];
          const color = notificationColors[notification.type];
          
          return (
            <motion.div
              key={notification.id}
              initial={{ opacity: 0, x: 300, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 300, scale: 0.9 }}
              className={`max-w-sm w-full bg-slate-800 border border-${color}-400/30 rounded-lg shadow-lg overflow-hidden`}
            >
              <div className="p-4">
                <div className="flex items-start gap-3">
                  <div className={`flex-shrink-0 w-6 h-6 text-${color}-400`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="text-sm font-medium text-white">{notification.title}</h4>
                        <p className="text-sm text-slate-300 mt-1">{notification.message}</p>
                        
                        {notification.campaign && (
                          <div className="mt-2 p-2 bg-slate-700/50 rounded border border-slate-600/50">
                            <p className="text-xs text-slate-400">
                              <span className="font-medium text-slate-300">{notification.campaign.name}</span>
                              <span className="mx-1">•</span>
                              <span>{notification.campaign.organization_name}</span>
                            </p>
                          </div>
                        )}
                      </div>
                      
                      <button
                        onClick={() => onRemove(notification.id)}
                        className="flex-shrink-0 ml-3 text-slate-400 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className={`h-1 bg-${color}-500/20`}>
                <motion.div
                  initial={{ width: '100%' }}
                  animate={{ width: '0%' }}
                  transition={{ duration: (notification.duration || 5000) / 1000, ease: 'linear' }}
                  className={`h-full bg-${color}-500`}
                />
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

// Campaign-specific notification helpers
export const createCampaignNotification = {
  assigned: (campaign: Notification['campaign'], engineerName: string) => ({
    type: 'info' as const,
    title: 'Campaign Assigned',
    message: `Assigned to ${engineerName} for setup and configuration`,
    campaign,
    duration: 6000
  }),
  
  configured: (campaign: Notification['campaign']) => ({
    type: 'success' as const,
    title: 'Agent Configured',
    message: 'AI agent has been configured and is ready for testing',
    campaign,
    duration: 5000
  }),
  
  tested: (campaign: Notification['campaign']) => ({
    type: 'success' as const,
    title: 'Agent Tested',
    message: 'AI agent has been successfully tested and validated',
    campaign,
    duration: 5000
  }),
  
  readyForLaunch: (campaign: Notification['campaign']) => ({
    type: 'success' as const,
    title: 'Ready for Launch!',
    message: 'Campaign is fully configured and ready to go live',
    campaign,
    duration: 7000
  }),
  
  launched: (campaign: Notification['campaign']) => ({
    type: 'success' as const,
    title: 'Campaign Launched',
    message: 'Campaign is now active and running',
    campaign,
    duration: 6000
  }),
  
  overdue: (campaign: Notification['campaign'], stage: string) => ({
    type: 'warning' as const,
    title: 'Campaign Overdue',
    message: `Setup stage "${stage}" has been pending for more than 48 hours`,
    campaign,
    duration: 8000
  }),
  
  error: (campaign: Notification['campaign'], error: string) => ({
    type: 'error' as const,
    title: 'Campaign Error',
    message: error,
    campaign,
    duration: 10000
  })
};