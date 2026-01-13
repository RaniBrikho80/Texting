import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '../lib/auth';

export interface StaffNotification {
  id: string;
  type: 'campaign_progress' | 'prompt_engineer_request' | 'support_ticket' | 'system_alert';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  metadata?: {
    organizationId?: string;
    organizationName?: string;
    campaignId?: string;
    campaignName?: string;
    ticketId?: string;
    userId?: string;
    userName?: string;
    progress?: number;
    actionUrl?: string;
  };
  createdAt: string;
  readAt?: string;
  dismissedAt?: string;
}

interface StaffNotificationContextType {
  notifications: StaffNotification[];
  unreadCount: number;
  isConnected: boolean;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  dismissNotification: (id: string) => void;
  clearAll: () => void;
  refreshNotifications: () => Promise<void>;
}

const StaffNotificationContext = createContext<StaffNotificationContextType | undefined>(undefined);

export function StaffNotificationProvider({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, systemRole } = useAuth();
  const [notifications, setNotifications] = useState<StaffNotification[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isStaff = isAdmin || systemRole === 'master_admin' || systemRole === 'prompt_engineer';

  const playNotificationSound = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio('/notification.mp3');
      audioRef.current.volume = 0.3;
    }
    audioRef.current.play().catch(() => {});
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!isStaff) return;

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications`,
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );

      if (response.ok) {
        const data = await response.json();
        setNotifications(data.notifications || []);
      }
    } catch (error) {
      console.error('[StaffNotifications] Error fetching:', error);
    }
  }, [isStaff]);

  useEffect(() => {
    if (!user || !isStaff) return;

    const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000';
    const token = localStorage.getItem('jwt_token');

    const socket = io(`${API_BASE_URL}/staff-notifications`, {
      path: '/api/v1/socket.io/',
      auth: { token },
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 10
    });

    socket.on('connect', () => {
      console.log('[StaffNotifications] Socket connected');
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('[StaffNotifications] Socket disconnected');
      setIsConnected(false);
    });

    socket.on('staff:notification', (notification: StaffNotification) => {
      console.log('[StaffNotifications] New notification:', notification);
      setNotifications(prev => [notification, ...prev]);
      playNotificationSound();
    });

    socket.on('staff:notification_update', (update: { id: string; readAt?: string; dismissedAt?: string }) => {
      setNotifications(prev => 
        prev.map(n => n.id === update.id ? { ...n, ...update } : n)
      );
    });

    socketRef.current = socket;
    fetchNotifications();

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [user, isStaff, fetchNotifications, playNotificationSound]);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications(prev =>
      prev.map(n => n.id === id ? { ...n, readAt: new Date().toISOString() } : n)
    );

    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/${id}/read`,
        {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
    } catch (error) {
      console.error('[StaffNotifications] Error marking as read:', error);
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    const now = new Date().toISOString();
    setNotifications(prev => prev.map(n => ({ ...n, readAt: now })));

    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/read-all`,
        {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
    } catch (error) {
      console.error('[StaffNotifications] Error marking all as read:', error);
    }
  }, []);

  const dismissNotification = useCallback(async (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));

    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/${id}/dismiss`,
        {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
    } catch (error) {
      console.error('[StaffNotifications] Error dismissing:', error);
    }
  }, []);

  const clearAll = useCallback(async () => {
    setNotifications([]);

    try {
      const token = localStorage.getItem('jwt_token');
      await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/staff-notifications/clear-all`,
        {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
    } catch (error) {
      console.error('[StaffNotifications] Error clearing all:', error);
    }
  }, []);

  const unreadCount = notifications.filter(n => !n.readAt && !n.dismissedAt).length;

  const value: StaffNotificationContextType = {
    notifications: notifications.filter(n => !n.dismissedAt),
    unreadCount,
    isConnected,
    markAsRead,
    markAllAsRead,
    dismissNotification,
    clearAll,
    refreshNotifications: fetchNotifications
  };

  return (
    <StaffNotificationContext.Provider value={value}>
      {children}
    </StaffNotificationContext.Provider>
  );
}

export function useStaffNotifications() {
  const context = useContext(StaffNotificationContext);
  if (!context) {
    throw new Error('useStaffNotifications must be used within StaffNotificationProvider');
  }
  return context;
}
