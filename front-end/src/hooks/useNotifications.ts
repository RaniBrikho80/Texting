import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';

export interface Notification {
  id: string;
  scope: 'user' | 'organization';
  type: 'billing' | 'campaign' | 'quality' | 'system' | 'transfer';
  subtype: string;
  severity: 'critical' | 'warning' | 'info' | 'success';
  title: string;
  message: string;
  metadata: Record<string, any>;
  action_type?: string;
  action_url?: string;
  is_read: boolean;
  read_at?: string;
  created_at: string;
  expires_at?: string;
}

interface NotificationSummary {
  total_unread: number;
  by_type: Record<string, number>;
  by_severity: Record<string, number>;
  recent_critical: Notification[];
}

interface UseNotificationsFilters {
  scope?: 'user' | 'organization';
  type?: 'billing' | 'campaign' | 'quality' | 'system' | 'transfer';
  severity?: 'critical' | 'warning' | 'info' | 'success';
  is_read?: boolean;
  limit?: number;
  offset?: number;
  since?: string;
}

export function useNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [summary, setSummary] = useState<NotificationSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastFetchTime, setLastFetchTime] = useState<Date | null>(null);
  
  const { user } = useAuth();
  const { organization } = useOrganization();

  const apiCall = useCallback(async (endpoint: string, options: RequestInit = {}) => {
    const token = localStorage.getItem('jwt_token');
    if (!token) {
      throw new Error('No authentication token found');
    }

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };

    if (organization?.id) {
      headers['X-Organization-ID'] = organization.id;
    }

    const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/notifications${endpoint}`, {
      ...options,
      headers: {
        ...headers,
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API Error: ${response.status} - ${errorText}`);
    }

    return response.json();
  }, [organization?.id]);

  const fetchNotifications = useCallback(async (filters: UseNotificationsFilters = {}) => {
    if (!user) {
      setLoading(false);
      return;
    }

    if (!organization || !organization.id) {
      setLoading(false);
      console.log('[Notifications] No organization available, skipping fetch');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      
      const params = new URLSearchParams();
      
      // Set default filters
      params.append('limit', '50');
      
      // Add custom filters
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          params.append(key, String(value));
        }
      });
      
      console.log('[Notifications] Fetching with params:', params.toString());
      
      const result = await apiCall(`?${params.toString()}`);
      
      if (result.success && Array.isArray(result.notifications)) {
        setNotifications(result.notifications);
        console.log('[Notifications] Fetched notifications:', result.notifications.length);
      } else {
        throw new Error('Invalid response format');
      }
      
      setLastFetchTime(new Date());
    } catch (err) {
      console.error('[Notifications] Error fetching notifications:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch notifications');
    } finally {
      setLoading(false);
    }
  }, [user, apiCall]);

  const fetchSummary = useCallback(async () => {
    if (!user || !organization?.id) return;

    try {
      const result = await apiCall('/summary');
      
      if (result.success && result.summary) {
        setSummary(result.summary);
        console.log('[Notifications] Fetched summary:', result.summary);
      } else {
        throw new Error('Invalid summary response format');
      }
    } catch (err) {
      console.error('[Notifications] Failed to fetch summary:', err);
      // Don't set error for summary failures to avoid disrupting the main UI
    }
  }, [user, apiCall]);

  const markAsRead = useCallback(async (notificationId: string) => {
    try {
      const result = await apiCall(`/${notificationId}/read`, { 
        method: 'PUT' 
      });
      
      if (result.success) {
        // Update local state
        setNotifications(prev => 
          prev.map(n => 
            n.id === notificationId 
              ? { ...n, is_read: true, read_at: new Date().toISOString() } 
              : n
          )
        );
        
        // Update summary
        setSummary(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            total_unread: Math.max(0, prev.total_unread - 1)
          };
        });
        
        console.log('[Notifications] Marked as read:', notificationId);
      }
    } catch (err) {
      console.error('[Notifications] Failed to mark as read:', err);
      // Show error feedback to user
      setError('Failed to mark notification as read');
      setTimeout(() => setError(null), 3000);
    }
  }, [apiCall]);

  const markAllAsRead = useCallback(async (filters: Record<string, any> = {}) => {
    try {
      const result = await apiCall('/mark-all-read', {
        method: 'POST',
        body: JSON.stringify(filters),
      });
      
      if (result.success) {
        // Refresh all data
        await Promise.all([
          fetchNotifications(),
          fetchSummary()
        ]);
        console.log('[Notifications] Marked all as read');
      }
    } catch (err) {
      console.error('[Notifications] Failed to mark all as read:', err);
      setError('Failed to mark all notifications as read');
      setTimeout(() => setError(null), 3000);
    }
  }, [apiCall, fetchNotifications, fetchSummary]);

  const archiveNotification = useCallback(async (notificationId: string) => {
    try {
      const result = await apiCall(`/${notificationId}/archive`, { 
        method: 'PUT' 
      });
      
      if (result.success) {
        // Remove from local state
        setNotifications(prev => prev.filter(n => n.id !== notificationId));
        
        // Update summary
        setSummary(prev => {
          if (!prev) return prev;
          const notification = notifications.find(n => n.id === notificationId);
          const wasUnread = notification && !notification.is_read;
          return {
            ...prev,
            total_unread: wasUnread ? Math.max(0, prev.total_unread - 1) : prev.total_unread
          };
        });
        
        console.log('[Notifications] Archived:', notificationId);
      }
    } catch (err) {
      console.error('[Notifications] Failed to archive:', err);
      setError('Failed to dismiss notification');
      setTimeout(() => setError(null), 3000);
    }
  }, [apiCall, notifications]);

  const archiveAll = useCallback(async () => {
    try {
      const result = await apiCall('/archive-all', {
        method: 'PUT',
      });
      
      if (result.success) {
        // Refresh all data to get updated state
        await Promise.all([
          fetchNotifications(),
          fetchSummary()
        ]);
        console.log('[Notifications] Archived all notifications:', result.archived_count);
        return result;
      }
    } catch (err) {
      console.error('[Notifications] Failed to archive all:', err);
      setError('Failed to clear all notifications');
      setTimeout(() => setError(null), 3000);
      throw err;
    }
  }, [apiCall, fetchNotifications, fetchSummary]);

  const refetch = useCallback(async () => {
    await Promise.all([
      fetchNotifications(),
      fetchSummary()
    ]);
  }, [fetchNotifications, fetchSummary]);

  // Initial data fetch
  useEffect(() => {
    if (user && organization?.id) {
      Promise.all([
        fetchNotifications(),
        fetchSummary()
      ]);
    }
  }, [user, organization?.id, fetchNotifications, fetchSummary]);

  // Set up polling for real-time updates
  useEffect(() => {
    if (!user || !organization?.id) return;
    
    const interval = setInterval(() => {
      // Only fetch unread notifications and summary for real-time updates
      fetchSummary();
      fetchNotifications({ is_read: false, limit: 10 });
    }, 30000); // Poll every 30 seconds

    return () => clearInterval(interval);
  }, [user, organization?.id, fetchNotifications, fetchSummary]);

  return {
    notifications,
    summary,
    loading,
    error,
    lastFetchTime,
    fetchNotifications,
    fetchSummary,
    markAsRead,
    markAllAsRead,
    archiveNotification,
    archiveAll,
    refetch
  };
}