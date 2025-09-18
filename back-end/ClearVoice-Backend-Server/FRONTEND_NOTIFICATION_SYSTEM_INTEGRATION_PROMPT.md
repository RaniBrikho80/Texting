# Frontend Integration: ClearVoice Notification System API Integration

## 🎯 Objective
Replace the mock notification data in the dashboard with real API calls to the ClearVoice notification system backend. The notification panel should display live system alerts, billing notifications, call quality alerts, and campaign updates.

## 📡 API Endpoints Overview
**Base URL**: Your existing API base + `/api/v1/notifications`
**Authentication**: Use existing JWT token from current dashboard auth system

## 🔗 Available API Endpoints

### 1. Get Notifications
```
GET /api/v1/notifications
Headers: Authorization: Bearer <jwt_token>
Query Parameters:
- scope: 'user' | 'organization' (default: 'user')
- type: 'billing' | 'campaign' | 'quality' | 'system' | 'transfer'
- severity: 'critical' | 'warning' | 'info' | 'success'
- is_read: true | false
- limit: number (default: 50, max: 200)
- offset: number (default: 0)
- since: ISO date string (for incremental updates)
```

**Response Format:**
```json
{
  "success": true,
  "notifications": [
    {
      "id": "uuid",
      "scope": "organization",
      "type": "quality",
      "subtype": "high_failure_rate",
      "severity": "critical",
      "title": "High Call Failure Rate Detected",
      "message": "Ultravox failure rate (23.5%) exceeds threshold (15%)",
      "metadata": {
        "service": "ultravox",
        "failure_rate": 0.235,
        "threshold": 0.15
      },
      "action_type": "view_diagnostics",
      "action_url": "/diagnostics/call-quality",
      "is_read": false,
      "read_at": null,
      "created_at": "2024-01-15T10:30:00Z",
      "expires_at": null
    }
  ]
}
```

### 2. Get Notification Summary
```
GET /api/v1/notifications/summary
Headers: Authorization: Bearer <jwt_token>
```

**Response:**
```json
{
  "success": true,
  "summary": {
    "total_unread": 3,
    "by_type": {
      "billing": 1,
      "quality": 1,
      "campaign": 1
    },
    "by_severity": {
      "critical": 1,
      "warning": 2,
      "info": 0
    },
    "recent_critical": [
      {
        "id": "uuid",
        "title": "Account Balance Exhausted",
        "severity": "critical",
        "created_at": "2024-01-15T10:30:00Z"
      }
    ]
  }
}
```

### 3. Mark Notification as Read
```
POST /api/v1/notifications/:id/mark-read
Headers: Authorization: Bearer <jwt_token>
```

**Response:**
```json
{
  "success": true,
  "notification": { /* updated notification object */ }
}
```

### 4. Mark All Notifications as Read
```
POST /api/v1/notifications/mark-all-read
Headers: Authorization: Bearer <jwt_token>
Content-Type: application/json

Body (optional filters):
{
  "scope": "organization",
  "type": "billing",
  "severity": "critical"
}
```

## 🎨 Notification UI Mapping

Based on the current dashboard design, map these notification types to the existing UI:

### Notification Type Mapping:
- **"System Update"** → `type: "system", subtype: "feature_update"`
- **"Quality Alert"** → `type: "quality", subtype: "high_failure_rate" | "call_quality_degraded"`
- **"Campaign Complete"** → `type: "campaign", subtype: "campaign_complete"`
- **"API Rate Limit"** → `type: "quality", subtype: "api_rate_limit"`

### Severity to Visual Mapping:
- **`"critical"`** → Red left border, error/warning icon
- **`"warning"`** → Orange/yellow left border, alert icon
- **`"info"`** → Blue left border, info icon
- **`"success"`** → Green left border, checkmark icon

## 💻 Integration Code Examples

### React Hook for Notifications:
```typescript
import { useState, useEffect } from 'react';
import { useAuth } from '../path/to/your/auth/hook';

interface Notification {
  id: string;
  scope: 'user' | 'organization';
  type: string;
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

export const useNotifications = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [summary, setSummary] = useState<NotificationSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { token } = useAuth(); // Use your existing auth hook

  const apiCall = async (endpoint: string, options: RequestInit = {}) => {
    const response = await fetch(`/api/v1/notifications${endpoint}`, {
      ...options,
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }

    return response.json();
  };

  const fetchNotifications = async (filters: {
    scope?: 'user' | 'organization';
    type?: string;
    severity?: string;
    is_read?: boolean;
    limit?: number;
  } = {}) => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined) params.append(key, String(value));
      });
      
      const result = await apiCall(`?${params.toString()}`);
      setNotifications(result.notifications);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch notifications');
    } finally {
      setLoading(false);
    }
  };

  const fetchSummary = async () => {
    try {
      const result = await apiCall('/summary');
      setSummary(result.summary);
    } catch (err) {
      console.error('Failed to fetch notification summary:', err);
    }
  };

  const markAsRead = async (notificationId: string) => {
    try {
      await apiCall(`/${notificationId}/mark-read`, { method: 'POST' });
      // Update local state
      setNotifications(prev => 
        prev.map(n => n.id === notificationId ? { ...n, is_read: true, read_at: new Date().toISOString() } : n)
      );
      // Refresh summary
      fetchSummary();
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  const markAllAsRead = async (filters: Record<string, any> = {}) => {
    try {
      await apiCall('/mark-all-read', {
        method: 'POST',
        body: JSON.stringify(filters),
      });
      // Refresh data
      await Promise.all([fetchNotifications(), fetchSummary()]);
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  useEffect(() => {
    if (token) {
      Promise.all([
        fetchNotifications(),
        fetchSummary()
      ]);
    }
  }, [token]);

  return {
    notifications,
    summary,
    loading,
    error,
    refetch: fetchNotifications,
    markAsRead,
    markAllAsRead,
    fetchSummary
  };
};
```

### Notification Component Integration:
```typescript
import React from 'react';
import { useNotifications } from './useNotifications';

const NotificationPanel: React.FC = () => {
  const { 
    notifications, 
    summary, 
    loading, 
    error, 
    markAsRead, 
    markAllAsRead 
  } = useNotifications();

  const getSeverityColor = (severity: string) => {
    const colors = {
      critical: 'border-red-500',
      warning: 'border-yellow-500',
      info: 'border-blue-500',
      success: 'border-green-500'
    };
    return colors[severity] || colors.info;
  };

  const getSeverityIcon = (severity: string) => {
    const icons = {
      critical: '⚠️',
      warning: '⚡',
      info: 'ℹ️',
      success: '✅'
    };
    return icons[severity] || icons.info;
  };

  const formatTimeAgo = (dateString: string) => {
    const now = new Date();
    const date = new Date(dateString);
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 1) return 'Just now';
    if (diffInHours < 24) return `${diffInHours}h ago`;
    return `${Math.floor(diffInHours / 24)}d ago`;
  };

  if (loading) {
    return <div className="p-4">Loading notifications...</div>;
  }

  if (error) {
    return <div className="p-4 text-red-500">Error: {error}</div>;
  }

  return (
    <div className="bg-dark-card rounded-lg p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-white font-medium">
            Notifications
            {summary?.total_unread > 0 && (
              <span className="ml-2 bg-red-500 text-white text-xs rounded-full px-2 py-1">
                {summary.total_unread}
              </span>
            )}
          </h3>
          <p className="text-gray-400 text-sm">System and QA alerts</p>
        </div>
        <button 
          onClick={() => markAllAsRead()}
          className="text-gray-400 hover:text-white text-sm"
        >
          Mark all read
        </button>
      </div>

      {/* Notifications List */}
      <div className="space-y-3 max-h-96 overflow-y-auto">
        {notifications.length === 0 ? (
          <p className="text-gray-500 text-center py-4">No notifications</p>
        ) : (
          notifications.map((notification) => (
            <div
              key={notification.id}
              className={`
                bg-dark-bg rounded-lg p-3 border-l-4 
                ${getSeverityColor(notification.severity)}
                ${notification.is_read ? 'opacity-75' : ''}
              `}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-lg">{getSeverityIcon(notification.severity)}</span>
                    <h4 className="text-white font-medium text-sm">
                      {notification.title}
                    </h4>
                  </div>
                  <p className="text-gray-300 text-sm mb-2">
                    {notification.message}
                  </p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500">
                        {formatTimeAgo(notification.created_at)}
                      </span>
                      <span className="text-xs bg-gray-700 px-2 py-1 rounded">
                        {notification.type}
                      </span>
                    </div>
                    {notification.action_url && (
                      <a 
                        href={notification.action_url}
                        className="text-blue-400 hover:text-blue-300 text-xs"
                      >
                        Take Action →
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 ml-2">
                  {!notification.is_read && (
                    <button
                      onClick={() => markAsRead(notification.id)}
                      className="text-gray-400 hover:text-white p-1"
                      title="Mark as read"
                    >
                      👁️
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default NotificationPanel;
```

### Vue.js Alternative (if using Vue):
```vue
<template>
  <div class="bg-dark-card rounded-lg p-4">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4">
      <div>
        <h3 class="text-white font-medium">
          Notifications
          <span 
            v-if="summary?.total_unread > 0" 
            class="ml-2 bg-red-500 text-white text-xs rounded-full px-2 py-1"
          >
            {{ summary.total_unread }}
          </span>
        </h3>
        <p class="text-gray-400 text-sm">System and QA alerts</p>
      </div>
      <button 
        @click="markAllAsRead()"
        class="text-gray-400 hover:text-white text-sm"
      >
        Mark all read
      </button>
    </div>

    <!-- Loading State -->
    <div v-if="loading" class="p-4">Loading notifications...</div>
    
    <!-- Error State -->
    <div v-else-if="error" class="p-4 text-red-500">Error: {{ error }}</div>
    
    <!-- Notifications List -->
    <div v-else class="space-y-3 max-h-96 overflow-y-auto">
      <p v-if="notifications.length === 0" class="text-gray-500 text-center py-4">
        No notifications
      </p>
      
      <div
        v-for="notification in notifications"
        :key="notification.id"
        :class="[
          'bg-dark-bg rounded-lg p-3 border-l-4',
          getSeverityColor(notification.severity),
          notification.is_read ? 'opacity-75' : ''
        ]"
      >
        <div class="flex items-start justify-between">
          <div class="flex-1">
            <div class="flex items-center gap-2 mb-1">
              <span class="text-lg">{{ getSeverityIcon(notification.severity) }}</span>
              <h4 class="text-white font-medium text-sm">
                {{ notification.title }}
              </h4>
            </div>
            <p class="text-gray-300 text-sm mb-2">
              {{ notification.message }}
            </p>
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-xs text-gray-500">
                  {{ formatTimeAgo(notification.created_at) }}
                </span>
                <span class="text-xs bg-gray-700 px-2 py-1 rounded">
                  {{ notification.type }}
                </span>
              </div>
              <a 
                v-if="notification.action_url"
                :href="notification.action_url"
                class="text-blue-400 hover:text-blue-300 text-xs"
              >
                Take Action →
              </a>
            </div>
          </div>
          <div class="flex items-center gap-1 ml-2">
            <button
              v-if="!notification.is_read"
              @click="markAsRead(notification.id)"
              class="text-gray-400 hover:text-white p-1"
              title="Mark as read"
            >
              👁️
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, onMounted, computed } from 'vue'
import { useAuth } from '@/composables/useAuth'

export default {
  name: 'NotificationPanel',
  setup() {
    const { token } = useAuth()
    const notifications = ref([])
    const summary = ref(null)
    const loading = ref(true)
    const error = ref(null)

    const apiCall = async (endpoint, options = {}) => {
      const response = await fetch(`/api/v1/notifications${endpoint}`, {
        ...options,
        headers: {
          'Authorization': `Bearer ${token.value}`,
          'Content-Type': 'application/json',
          ...options.headers,
        },
      })

      if (!response.ok) {
        throw new Error(`API Error: ${response.status}`)
      }

      return response.json()
    }

    const fetchNotifications = async (filters = {}) => {
      try {
        loading.value = true
        const params = new URLSearchParams()
        Object.entries(filters).forEach(([key, value]) => {
          if (value !== undefined) params.append(key, String(value))
        })
        
        const result = await apiCall(`?${params.toString()}`)
        notifications.value = result.notifications
        error.value = null
      } catch (err) {
        error.value = err.message || 'Failed to fetch notifications'
      } finally {
        loading.value = false
      }
    }

    const fetchSummary = async () => {
      try {
        const result = await apiCall('/summary')
        summary.value = result.summary
      } catch (err) {
        console.error('Failed to fetch notification summary:', err)
      }
    }

    const markAsRead = async (notificationId) => {
      try {
        await apiCall(`/${notificationId}/mark-read`, { method: 'POST' })
        // Update local state
        const index = notifications.value.findIndex(n => n.id === notificationId)
        if (index !== -1) {
          notifications.value[index].is_read = true
          notifications.value[index].read_at = new Date().toISOString()
        }
        // Refresh summary
        fetchSummary()
      } catch (err) {
        console.error('Failed to mark notification as read:', err)
      }
    }

    const markAllAsRead = async (filters = {}) => {
      try {
        await apiCall('/mark-all-read', {
          method: 'POST',
          body: JSON.stringify(filters),
        })
        // Refresh data
        await Promise.all([fetchNotifications(), fetchSummary()])
      } catch (err) {
        console.error('Failed to mark all as read:', err)
      }
    }

    const getSeverityColor = (severity) => {
      const colors = {
        critical: 'border-red-500',
        warning: 'border-yellow-500',
        info: 'border-blue-500',
        success: 'border-green-500'
      }
      return colors[severity] || colors.info
    }

    const getSeverityIcon = (severity) => {
      const icons = {
        critical: '⚠️',
        warning: '⚡',
        info: 'ℹ️',
        success: '✅'
      }
      return icons[severity] || icons.info
    }

    const formatTimeAgo = (dateString) => {
      const now = new Date()
      const date = new Date(dateString)
      const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60))
      
      if (diffInHours < 1) return 'Just now'
      if (diffInHours < 24) return `${diffInHours}h ago`
      return `${Math.floor(diffInHours / 24)}d ago`
    }

    onMounted(() => {
      if (token.value) {
        Promise.all([
          fetchNotifications(),
          fetchSummary()
        ])
      }
    })

    return {
      notifications,
      summary,
      loading,
      error,
      markAsRead,
      markAllAsRead,
      getSeverityColor,
      getSeverityIcon,
      formatTimeAgo
    }
  }
}
</script>
```

## 🔄 Real-time Updates (Optional Enhancement)
For real-time notifications, you can add polling:

```typescript
useEffect(() => {
  const interval = setInterval(() => {
    fetchSummary();
    // Only fetch new notifications, not all
    fetchNotifications({ is_read: false, limit: 10 });
  }, 30000); // Poll every 30 seconds

  return () => clearInterval(interval);
}, []);
```

## 🧪 Testing the Integration

1. **Test with different notification types** by triggering them in the backend
2. **Verify authentication** works with existing token system
3. **Test mark as read** functionality
4. **Check responsive behavior** with 0, 1, and many notifications
5. **Validate error handling** when API is unavailable

## 🎯 Specific Implementation Tasks

### Phase 1: Basic Integration
1. **Replace mock data array** with `useNotifications()` hook
2. **Update notification card rendering** to use real data structure
3. **Connect authentication** using existing auth system
4. **Add loading and error states**

### Phase 2: Interactive Features
5. **Implement mark as read** functionality on eye icon click
6. **Add notification count badge** using summary data from API
7. **Connect action buttons** to `action_url` field from notifications
8. **Add mark all as read** functionality

### Phase 3: Polish & Enhancement
9. **Add real-time polling** (every 30-60 seconds)
10. **Implement severity-based filtering** (optional)
11. **Add pagination** for large notification lists
12. **Test error scenarios** and edge cases

## 📝 Testing Checklist

- [ ] Notifications load correctly on dashboard load
- [ ] Authentication token is properly included in API calls
- [ ] Notification count badge updates correctly
- [ ] Mark as read functionality works (individual notifications)
- [ ] Mark all as read functionality works
- [ ] Action URLs navigate to correct pages
- [ ] Loading states display appropriately
- [ ] Error states handle API failures gracefully
- [ ] Visual styling matches existing dashboard theme
- [ ] Responsive behavior works on mobile/tablet
- [ ] Real-time updates work (if implemented)

## 🚨 Important Notes

1. **Use existing authentication system** - Don't create new auth logic
2. **Maintain current UI styling** - Match the dark theme and card layouts
3. **Handle API errors gracefully** - Show user-friendly error messages
4. **Optimize performance** - Don't fetch notifications too frequently
5. **Test thoroughly** - Verify all functionality before deployment

The backend API is fully implemented and ready to use. Focus on replacing the existing mock data with these API calls while maintaining the current UI design and user experience.

## 🔗 API Base URL
Make sure to use the correct API base URL for your environment:
- **Development**: `http://localhost:3000/api/v1/notifications`
- **Production**: `https://your-domain.com/api/v1/notifications`

The notification system backend is production-ready and these endpoints are available immediately for integration.