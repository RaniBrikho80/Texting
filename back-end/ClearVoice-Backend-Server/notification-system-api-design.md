# 🔔 Dashboard Notification System - API & Service Architecture Design

## 📋 Overview

This document outlines the complete API endpoints and service architecture for the dashboard notification system, designed to support both user-level and organization-level notifications with real-time delivery and comprehensive management features.

## 🚀 API Endpoints Design

### **Core Notification Endpoints**

```typescript
// GET /api/v1/notifications
// Fetch notifications for current user/organization
interface GetNotificationsQuery {
  scope?: 'user' | 'organization';           // Default: 'user'
  type?: 'billing' | 'campaign' | 'quality' | 'system' | 'transfer';
  severity?: 'critical' | 'warning' | 'info' | 'success';
  is_read?: boolean;
  limit?: number;                            // Default: 50, Max: 200
  offset?: number;
  since?: string;                            // ISO date string for incremental fetch
}

interface NotificationResponse {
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

// POST /api/v1/notifications/:id/mark-read
// Mark specific notification as read
interface MarkReadResponse {
  success: boolean;
  notification: NotificationResponse;
}

// POST /api/v1/notifications/mark-all-read
// Mark all notifications as read (with optional filters)
interface MarkAllReadRequest {
  scope?: 'user' | 'organization';
  type?: string;
  severity?: string;
}

// DELETE /api/v1/notifications/:id
// Delete specific notification (admin only)
interface DeleteNotificationResponse {
  success: boolean;
  message: string;
}

// GET /api/v1/notifications/summary
// Get notification counts and summary
interface NotificationSummary {
  total_unread: number;
  by_type: Record<string, number>;
  by_severity: Record<string, number>;
  recent_critical: NotificationResponse[];
}
```

### **Notification Preferences Endpoints**

```typescript
// GET /api/v1/notification-preferences
// Get user's notification preferences
interface NotificationPreferences {
  user_id: string;
  global_preferences: {
    dashboard_enabled: boolean;
    email_enabled: boolean;
    push_enabled: boolean;
    min_severity: string;
  };
  organization_preferences: Record<string, {
    notification_type: string;
    dashboard_enabled: boolean;
    email_enabled: boolean;
    push_enabled: boolean;
    min_severity: string;
  }>;
}

// PUT /api/v1/notification-preferences
// Update notification preferences
interface UpdatePreferencesRequest {
  global_preferences?: Partial<NotificationPreferences['global_preferences']>;
  organization_preferences?: Record<string, Partial<{
    dashboard_enabled: boolean;
    email_enabled: boolean;
    push_enabled: boolean;
    min_severity: string;
  }>>;
}

// POST /api/v1/notification-preferences/reset
// Reset to default preferences
interface ResetPreferencesResponse {
  success: boolean;
  preferences: NotificationPreferences;
}
```

### **Administrative Endpoints**

```typescript
// POST /api/v1/notifications/send (Admin/System Only)
// Create and send notification programmatically
interface SendNotificationRequest {
  scope: 'user' | 'organization';
  target_id: string;                         // user_id or organization_id
  type: string;
  subtype: string;
  severity?: string;
  title: string;
  message: string;
  metadata?: Record<string, any>;
  action_type?: string;
  action_url?: string;
  expires_at?: string;
  send_immediately?: boolean;                // Default: true
}

// GET /api/v1/notifications/templates
// Get available notification templates
interface NotificationTemplate {
  id: string;
  type: string;
  subtype: string;
  title_template: string;
  message_template: string;
  default_severity: string;
  default_action_type?: string;
  default_action_url_template?: string;
}

// PUT /api/v1/notifications/templates/:id (Admin Only)
// Update notification template
interface UpdateTemplateRequest {
  title_template?: string;
  message_template?: string;
  default_severity?: string;
  default_action_type?: string;
  default_action_url_template?: string;
  is_active?: boolean;
}

// GET /api/v1/notifications/analytics (Admin Only)
// Get notification system analytics
interface NotificationAnalytics {
  total_sent: number;
  total_read: number;
  read_rate: number;
  delivery_stats: {
    dashboard: { sent: number; delivered: number };
    email: { sent: number; delivered: number; failed: number };
    push: { sent: number; delivered: number; failed: number };
  };
  by_type: Record<string, number>;
  by_organization: Record<string, number>;
}
```

## 🏗️ Service Architecture

### **Core Services**

```typescript
// NotificationService - Main business logic
class NotificationService {
  // Core notification management
  async createNotification(data: CreateNotificationData): Promise<NotificationResponse>;
  async getNotifications(userId: string, orgId: string, filters: GetNotificationsQuery): Promise<NotificationResponse[]>;
  async markAsRead(notificationId: string, userId: string): Promise<void>;
  async markAllAsRead(userId: string, orgId: string, filters: MarkAllReadRequest): Promise<void>;
  async deleteNotification(notificationId: string, userId: string): Promise<void>;
  async getNotificationSummary(userId: string, orgId: string): Promise<NotificationSummary>;
  
  // Template management
  async renderNotificationFromTemplate(type: string, subtype: string, variables: Record<string, any>): Promise<{title: string, message: string}>;
  async getTemplates(): Promise<NotificationTemplate[]>;
  async updateTemplate(templateId: string, updates: UpdateTemplateRequest): Promise<NotificationTemplate>;
  
  // Analytics
  async getAnalytics(orgId?: string): Promise<NotificationAnalytics>;
}

// NotificationDeliveryService - Handle different delivery methods
class NotificationDeliveryService {
  async deliverToUser(notification: NotificationResponse, userId: string): Promise<void>;
  async sendEmail(notification: NotificationResponse, emailAddress: string): Promise<void>;
  async sendPush(notification: NotificationResponse, deviceTokens: string[]): Promise<void>;
  async sendSMS(notification: NotificationResponse, phoneNumber: string): Promise<void>;
  
  // Real-time delivery
  async broadcastToUser(userId: string, notification: NotificationResponse): Promise<void>;
  async broadcastToOrganization(orgId: string, notification: NotificationResponse): Promise<void>;
}

// NotificationPreferencesService - Manage user preferences
class NotificationPreferencesService {
  async getUserPreferences(userId: string): Promise<NotificationPreferences>;
  async updatePreferences(userId: string, updates: UpdatePreferencesRequest): Promise<NotificationPreferences>;
  async resetToDefaults(userId: string): Promise<NotificationPreferences>;
  async shouldDeliverNotification(userId: string, orgId: string, notification: NotificationResponse): Promise<boolean>;
}

// NotificationIntegrationService - Integration with existing services
class NotificationIntegrationService {
  // Billing integrations
  async onLowBalance(orgId: string, currentBalance: number, threshold: number): Promise<void>;
  async onPaymentFailed(orgId: string, paymentDetails: PaymentFailedData): Promise<void>;
  async onAutoRechargeSuccess(orgId: string, amount: number, newBalance: number): Promise<void>;
  
  // Campaign integrations
  async onCampaignComplete(orgId: string, campaignData: CampaignCompleteData): Promise<void>;
  async onCampaignError(orgId: string, campaignId: string, error: string): Promise<void>;
  async onLowSuccessRate(orgId: string, campaignId: string, currentRate: number): Promise<void>;
  
  // Quality/System integrations
  async onAPIRateLimit(orgId: string, service: string, retryAfter: number): Promise<void>;
  async onServiceOutage(service: string, estimatedRecovery: string): Promise<void>;
  async onTransferFailed(orgId: string, transferData: TransferFailedData): Promise<void>;
}
```

### **Background Job Processing**

```typescript
// NotificationJobProcessor - Handle async notification processing
class NotificationJobProcessor {
  // Job types
  async processNotificationDelivery(notificationId: string): Promise<void>;
  async processEmailBatch(notificationIds: string[]): Promise<void>;
  async processPushBatch(notificationIds: string[]): Promise<void>;
  async cleanupExpiredNotifications(): Promise<void>;
  async generatePeriodicSummaries(): Promise<void>;
  
  // Retry logic
  async retryFailedDeliveries(): Promise<void>;
  async handleDeliveryFailure(deliveryId: string, error: string): Promise<void>;
}

// Job Queue Integration (using existing queue system)
interface NotificationJob {
  type: 'deliver_notification' | 'send_email_batch' | 'send_push_batch' | 'cleanup_expired';
  data: {
    notification_id?: string;
    notification_ids?: string[];
    organization_id?: string;
    user_id?: string;
    delivery_method?: 'email' | 'push' | 'sms';
  };
  options: {
    delay?: number;
    attempts?: number;
    backoff?: 'fixed' | 'exponential';
    priority?: number;
  };
}
```

## 🔄 Real-time Integration

### **WebSocket/Server-Sent Events**

```typescript
// Real-time notification streaming
interface NotificationStream {
  // WebSocket connection for real-time notifications
  connection: WebSocket;
  userId: string;
  organizationId: string;
  subscriptions: {
    user_notifications: boolean;
    org_notifications: boolean;
    specific_types: string[];
  };
}

// Real-time events
interface NotificationEvent {
  type: 'notification_created' | 'notification_read' | 'notification_deleted';
  notification: NotificationResponse;
  timestamp: string;
}

// Integration with existing WebSocket infrastructure
class NotificationWebSocketHandler {
  async handleConnection(userId: string, orgId: string): Promise<NotificationStream>;
  async broadcastNotification(notification: NotificationResponse): Promise<void>;
  async sendToUser(userId: string, event: NotificationEvent): Promise<void>;
  async sendToOrganization(orgId: string, event: NotificationEvent): Promise<void>;
}
```

## 🔌 Integration Patterns

### **Service Integration Points**

```typescript
// Integration with existing services
interface ServiceIntegrations {
  // Billing Service Integration
  billing: {
    hooks: ['balance_low', 'balance_exhausted', 'payment_failed', 'auto_recharge_success'];
    implementation: 'NotificationIntegrationService.onBillingEvent()';
  };
  
  // Campaign Service Integration
  campaigns: {
    hooks: ['campaign_complete', 'campaign_error', 'low_success_rate', 'quota_exhausted'];
    implementation: 'NotificationIntegrationService.onCampaignEvent()';
  };
  
  // Telephony Service Integration
  telephony: {
    hooks: ['api_rate_limit', 'did_allocation_failed', 'call_quality_degraded'];
    implementation: 'NotificationIntegrationService.onTelephonyEvent()';
  };
  
  // Transfer Service Integration
  transfers: {
    hooks: ['transfer_failed', 'queue_overflow', 'agent_offline'];
    implementation: 'NotificationIntegrationService.onTransferEvent()';
  };
  
  // System Monitoring Integration
  system: {
    hooks: ['service_outage', 'maintenance_scheduled', 'usage_threshold'];
    implementation: 'NotificationIntegrationService.onSystemEvent()';
  };
}

// Event-driven architecture using existing patterns
class NotificationEventHandler {
  // Register event listeners with existing services
  async registerBillingHooks(): Promise<void>;
  async registerCampaignHooks(): Promise<void>;
  async registerTelephonyHooks(): Promise<void>;
  async registerTransferHooks(): Promise<void>;
  async registerSystemHooks(): Promise<void>;
  
  // Generic event processor
  async processEvent(source: string, eventType: string, data: Record<string, any>): Promise<void>;
}
```

### **Middleware Integration**

```typescript
// RBAC Integration
interface NotificationPermissions {
  'notifications:read': 'Read own notifications';
  'notifications:read_org': 'Read organization notifications';
  'notifications:manage': 'Manage notification preferences';
  'notifications:admin': 'Admin notification management';
  'notifications:send': 'Send notifications programmatically';
}

// Middleware for notification endpoints
const notificationMiddleware = [
  authenticateToken,
  extractOrganizationContext,
  requirePermission('notifications:read'),
  validateNotificationAccess
];

// Organization context validation
async function validateNotificationAccess(req: Request, res: Response, next: NextFunction) {
  const { scope } = req.query;
  const { user, organization_id } = req;
  
  if (scope === 'organization' && !organization_id) {
    return res.status(400).json({ error: 'Organization context required for organization notifications' });
  }
  
  // Validate user has access to organization notifications
  if (scope === 'organization') {
    const hasAccess = await checkOrganizationAccess(user.id, organization_id);
    if (!hasAccess) {
      return res.status(403).json({ error: 'Insufficient permissions for organization notifications' });
    }
  }
  
  next();
}
```

## 📊 Caching Strategy

```typescript
// Redis caching for performance
interface NotificationCache {
  // User notification summary cache
  user_summary: {
    key: `notifications:summary:user:${userId}`;
    ttl: 300; // 5 minutes
    data: NotificationSummary;
  };
  
  // Organization notification summary cache
  org_summary: {
    key: `notifications:summary:org:${orgId}`;
    ttl: 300; // 5 minutes
    data: NotificationSummary;
  };
  
  // User preferences cache
  preferences: {
    key: `notifications:prefs:${userId}`;
    ttl: 3600; // 1 hour
    data: NotificationPreferences;
  };
  
  // Recent notifications cache
  recent: {
    key: `notifications:recent:${userId}:${orgId}`;
    ttl: 600; // 10 minutes
    data: NotificationResponse[];
  };
}

class NotificationCacheService {
  async getCachedSummary(userId: string, orgId: string): Promise<NotificationSummary | null>;
  async setCachedSummary(userId: string, orgId: string, summary: NotificationSummary): Promise<void>;
  async invalidateUserCache(userId: string): Promise<void>;
  async invalidateOrganizationCache(orgId: string): Promise<void>;
  async invalidateGlobalCache(): Promise<void>;
}
```

## 🚦 Rate Limiting & Performance

```typescript
// Rate limiting for notification API
interface NotificationRateLimits {
  read_notifications: '100 requests per minute per user';
  mark_read: '50 requests per minute per user';
  update_preferences: '10 requests per minute per user';
  send_notification: '5 requests per minute per admin'; // Admin only
}

// Performance monitoring
interface NotificationMetrics {
  response_times: {
    get_notifications: number;
    mark_read: number;
    send_notification: number;
  };
  delivery_rates: {
    dashboard: number;
    email: number;
    push: number;
  };
  error_rates: {
    api_errors: number;
    delivery_failures: number;
    template_errors: number;
  };
}
```

## 📁 File Structure

```
src/domains/notifications/
├── services/
│   ├── NotificationService.js
│   ├── NotificationDeliveryService.js
│   ├── NotificationPreferencesService.js
│   ├── NotificationIntegrationService.js
│   ├── NotificationJobProcessor.js
│   ├── NotificationCacheService.js
│   └── NotificationWebSocketHandler.js
├── routes/
│   ├── notification-routes.js
│   ├── preference-routes.js
│   └── admin-routes.js
├── middleware/
│   ├── notification-auth.js
│   ├── notification-validation.js
│   └── rate-limiting.js
├── models/
│   ├── Notification.js
│   ├── NotificationTemplate.js
│   ├── NotificationPreference.js
│   └── NotificationDelivery.js
├── jobs/
│   ├── notification-delivery-job.js
│   ├── email-batch-job.js
│   ├── cleanup-job.js
│   └── analytics-job.js
└── utils/
    ├── template-renderer.js
    ├── notification-formatter.js
    └── delivery-helpers.js
```

This comprehensive API and service architecture design provides:

✅ **Complete REST API**: Full CRUD operations with proper filtering and pagination  
✅ **Real-time Support**: WebSocket integration for live notifications  
✅ **Service Integration**: Clear patterns for connecting with existing services  
✅ **Performance Optimization**: Caching, rate limiting, and background processing  
✅ **Security & Permissions**: RBAC integration and access validation  
✅ **Scalability**: Queue-based processing and caching strategies  
✅ **Monitoring**: Analytics and metrics collection  
✅ **Flexibility**: Template system and configurable preferences  

The design follows existing patterns in the codebase while adding comprehensive notification capabilities that can integrate seamlessly with all identified services and use cases.