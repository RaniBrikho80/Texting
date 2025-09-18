# 🚀 Dashboard Notification System - Complete Implementation Plan

## 📋 Executive Summary

This document provides a comprehensive, step-by-step implementation plan for the ClearVoice dashboard notification system. The plan is structured in phases to ensure minimal disruption to existing services while delivering immediate value.

## 🎯 Implementation Phases

### **Phase 1: Foundation & Critical Notifications (Week 1-2)**
**Goal**: Establish core infrastructure and implement critical P0 notifications

#### **Database Setup**
```sql
-- 1.1 Create core tables (Migration 027)
-- File: migrations/027_create_notification_system.sql

-- Main notifications table
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    subtype VARCHAR(50),
    severity VARCHAR(20) NOT NULL DEFAULT 'info',
    title VARCHAR(255) NOT NULL,
    message TEXT,
    is_read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE,
    read_by UUID REFERENCES users(id),
    metadata JSONB DEFAULT '{}',
    action_type VARCHAR(50),
    action_url VARCHAR(500),
    source_service VARCHAR(50),
    source_id VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    
    CONSTRAINT check_scope CHECK (
        (user_id IS NOT NULL AND organization_id IS NULL) OR 
        (user_id IS NULL AND organization_id IS NOT NULL)
    ),
    CONSTRAINT check_severity CHECK (severity IN ('critical', 'warning', 'info', 'success'))
);

-- Notification templates table
CREATE TABLE notification_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    type VARCHAR(50) NOT NULL,
    subtype VARCHAR(50) NOT NULL,
    title_template VARCHAR(255) NOT NULL,
    message_template TEXT,
    default_severity VARCHAR(20) DEFAULT 'info',
    default_action_type VARCHAR(50),
    default_action_url_template VARCHAR(500),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(type, subtype)
);

-- User preferences table
CREATE TABLE user_notification_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    notification_type VARCHAR(50) NOT NULL,
    dashboard_enabled BOOLEAN DEFAULT TRUE,
    email_enabled BOOLEAN DEFAULT FALSE,
    push_enabled BOOLEAN DEFAULT FALSE,
    min_severity VARCHAR(20) DEFAULT 'info',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, organization_id, notification_type),
    CONSTRAINT check_min_severity CHECK (min_severity IN ('critical', 'warning', 'info', 'success'))
);

-- Delivery tracking table
CREATE TABLE notification_deliveries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    delivery_method VARCHAR(20) NOT NULL,
    delivery_address VARCHAR(255),
    status VARCHAR(20) DEFAULT 'pending',
    attempted_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Performance indexes
CREATE INDEX idx_notifications_user_unread ON notifications(user_id) WHERE is_read = FALSE;
CREATE INDEX idx_notifications_org_unread ON notifications(organization_id) WHERE is_read = FALSE;
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX idx_notifications_type_subtype ON notifications(type, subtype);
CREATE INDEX idx_notifications_severity ON notifications(severity);
CREATE INDEX idx_notifications_expires_at ON notifications(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX idx_notifications_user_type_created ON notifications(user_id, type, created_at DESC);
CREATE INDEX idx_notifications_org_type_created ON notifications(organization_id, type, created_at DESC);
CREATE INDEX idx_user_prefs_user_org ON user_notification_preferences(user_id, organization_id);
CREATE INDEX idx_deliveries_notification ON notification_deliveries(notification_id);
CREATE INDEX idx_deliveries_status ON notification_deliveries(status, attempted_at);

-- RLS Policies
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_deliveries ENABLE ROW LEVEL SECURITY;

-- User notifications policy
CREATE POLICY "Users can view their own notifications" ON notifications
    FOR ALL USING (
        user_id = auth.uid() OR 
        (organization_id IS NOT NULL AND 
         EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND organization_id = notifications.organization_id))
    );

-- Service role access
CREATE POLICY "Service role has full access to notifications" ON notifications
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role has full access to templates" ON notification_templates
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role has full access to preferences" ON user_notification_preferences
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role has full access to deliveries" ON notification_deliveries
    FOR ALL USING (auth.role() = 'service_role');
```

#### **Core Service Implementation**
```typescript
// 1.2 Create NotificationService
// File: src/domains/notifications/services/NotificationService.js

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logging-config.js';

export class NotificationService {
    constructor(supabase) {
        this.supabase = supabase;
        this.templateCache = new Map();
    }

    /**
     * Create a new notification
     */
    async createNotification(data) {
        try {
            const {
                scope,
                target_id,
                type,
                subtype,
                severity = 'info',
                title,
                message,
                metadata = {},
                action_type,
                action_url,
                source_service,
                source_id,
                expires_at
            } = data;

            const notificationData = {
                type,
                subtype,
                severity,
                title,
                message,
                metadata,
                action_type,
                action_url,
                source_service,
                source_id,
                expires_at
            };

            // Set scope
            if (scope === 'user') {
                notificationData.user_id = target_id;
            } else {
                notificationData.organization_id = target_id;
            }

            const { data: notification, error } = await this.supabase
                .from('notifications')
                .insert(notificationData)
                .select()
                .single();

            if (error) throw error;

            logInfo('NotificationService', `Created ${scope} notification`, {
                type,
                subtype,
                target_id,
                notification_id: notification.id
            });

            return notification;
        } catch (error) {
            logError('NotificationService', 'Failed to create notification', error);
            throw error;
        }
    }

    /**
     * Get notifications for user/organization
     */
    async getNotifications(userId, organizationId, filters = {}) {
        try {
            const {
                scope = 'user',
                type,
                severity,
                is_read,
                limit = 50,
                offset = 0,
                since
            } = filters;

            let query = this.supabase
                .from('notifications')
                .select('*');

            // Apply scope filter
            if (scope === 'user') {
                query = query.eq('user_id', userId);
            } else {
                query = query.eq('organization_id', organizationId);
            }

            // Apply filters
            if (type) query = query.eq('type', type);
            if (severity) query = query.eq('severity', severity);
            if (typeof is_read === 'boolean') query = query.eq('is_read', is_read);
            if (since) query = query.gte('created_at', since);

            // Apply pagination and ordering
            query = query
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1);

            const { data: notifications, error } = await query;

            if (error) throw error;

            return notifications || [];
        } catch (error) {
            logError('NotificationService', 'Failed to get notifications', error);
            throw error;
        }
    }

    /**
     * Mark notification as read
     */
    async markAsRead(notificationId, userId) {
        try {
            const { data, error } = await this.supabase
                .from('notifications')
                .update({
                    is_read: true,
                    read_at: new Date().toISOString(),
                    read_by: userId
                })
                .eq('id', notificationId)
                .select()
                .single();

            if (error) throw error;

            logDebug('NotificationService', `Marked notification as read`, {
                notification_id: notificationId,
                user_id: userId
            });

            return data;
        } catch (error) {
            logError('NotificationService', 'Failed to mark notification as read', error);
            throw error;
        }
    }

    /**
     * Get notification summary
     */
    async getNotificationSummary(userId, organizationId) {
        try {
            // Get unread counts
            const { data: userUnread, error: userError } = await this.supabase
                .from('notifications')
                .select('type, severity', { count: 'exact' })
                .eq('user_id', userId)
                .eq('is_read', false);

            const { data: orgUnread, error: orgError } = await this.supabase
                .from('notifications')
                .select('type, severity', { count: 'exact' })
                .eq('organization_id', organizationId)
                .eq('is_read', false);

            if (userError || orgError) {
                throw userError || orgError;
            }

            // Calculate totals and breakdowns
            const allUnread = [...(userUnread || []), ...(orgUnread || [])];
            const total_unread = allUnread.length;

            const by_type = {};
            const by_severity = {};

            allUnread.forEach(notification => {
                by_type[notification.type] = (by_type[notification.type] || 0) + 1;
                by_severity[notification.severity] = (by_severity[notification.severity] || 0) + 1;
            });

            // Get recent critical notifications
            const { data: recent_critical } = await this.supabase
                .from('notifications')
                .select('*')
                .or(`user_id.eq.${userId},organization_id.eq.${organizationId}`)
                .eq('severity', 'critical')
                .eq('is_read', false)
                .order('created_at', { ascending: false })
                .limit(5);

            return {
                total_unread,
                by_type,
                by_severity,
                recent_critical: recent_critical || []
            };
        } catch (error) {
            logError('NotificationService', 'Failed to get notification summary', error);
            throw error;
        }
    }
}
```

#### **Critical Integration Points**
```typescript
// 1.3 Create NotificationIntegrationService
// File: src/domains/notifications/services/NotificationIntegrationService.js

export class NotificationIntegrationService {
    constructor(notificationService) {
        this.notificationService = notificationService;
    }

    /**
     * P0 Critical Notifications
     */
    async onBalanceExhausted(organizationId) {
        return await this.notificationService.createNotification({
            scope: 'organization',
            target_id: organizationId,
            type: 'billing',
            subtype: 'balance_exhausted',
            severity: 'critical',
            title: 'Account Balance Exhausted',
            message: 'Your account balance has reached $0.00. Add funds immediately to continue service.',
            action_type: 'add_balance',
            action_url: '/billing/add-funds',
            source_service: 'billing_service'
        });
    }

    async onPaymentFailed(organizationId, paymentData) {
        return await this.notificationService.createNotification({
            scope: 'organization',
            target_id: organizationId,
            type: 'billing',
            subtype: 'payment_failed',
            severity: 'critical',
            title: 'Payment Failed',
            message: `Payment of $${paymentData.amount} failed. Please update your payment method.`,
            metadata: paymentData,
            action_type: 'update_payment_method',
            action_url: '/billing/payment-methods',
            source_service: 'stripe_service'
        });
    }

    async onHighFailureRate(organizationId, service, failureRate, threshold) {
        return await this.notificationService.createNotification({
            scope: 'organization',
            target_id: organizationId,
            type: 'quality',
            subtype: 'high_failure_rate',
            severity: 'critical',
            title: 'High Call Failure Rate Detected',
            message: `${service} failure rate (${(failureRate * 100).toFixed(1)}%) exceeds threshold (${(threshold * 100).toFixed(1)}%)`,
            metadata: { service, failure_rate: failureRate, threshold },
            action_type: 'view_diagnostics',
            action_url: '/diagnostics/call-quality',
            source_service: 'concurrency_manager'
        });
    }

    async onQueueOverflow(organizationId, queueData) {
        return await this.notificationService.createNotification({
            scope: 'organization',
            target_id: organizationId,
            type: 'transfer',
            subtype: 'queue_overflow',
            severity: 'critical',
            title: 'Transfer Queue Overflow',
            message: `Queue "${queueData.queue_name}" has exceeded capacity (${queueData.current_size}/${queueData.max_capacity})`,
            metadata: queueData,
            action_type: 'manage_queue',
            action_url: '/transfers/queue-management',
            source_service: 'transfer_service'
        });
    }
}
```

#### **Basic API Routes**
```typescript
// 1.4 Create basic notification routes
// File: src/domains/notifications/routes/notification-routes.js

import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requirePermission } from '../../../shared/middleware/rbac.js';
import { NotificationService } from '../services/NotificationService.js';
import { createSupabaseClient } from '../../../shared/supabase.js';

const router = express.Router();
const supabase = createSupabaseClient();
const notificationService = new NotificationService(supabase);

// GET /api/v1/notifications
router.get('/', authenticateToken, requirePermission('notifications:read'), async (req, res) => {
    try {
        const { user, organization_id } = req;
        const notifications = await notificationService.getNotifications(
            user.id,
            organization_id,
            req.query
        );

        res.json({
            success: true,
            notifications
        });
    } catch (error) {
        console.error('Error getting notifications:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get notifications'
        });
    }
});

// GET /api/v1/notifications/summary
router.get('/summary', authenticateToken, requirePermission('notifications:read'), async (req, res) => {
    try {
        const { user, organization_id } = req;
        const summary = await notificationService.getNotificationSummary(user.id, organization_id);

        res.json({
            success: true,
            summary
        });
    } catch (error) {
        console.error('Error getting notification summary:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get notification summary'
        });
    }
});

// POST /api/v1/notifications/:id/mark-read
router.post('/:id/mark-read', authenticateToken, requirePermission('notifications:read'), async (req, res) => {
    try {
        const { user } = req;
        const { id } = req.params;
        
        const notification = await notificationService.markAsRead(id, user.id);

        res.json({
            success: true,
            notification
        });
    } catch (error) {
        console.error('Error marking notification as read:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to mark notification as read'
        });
    }
});

export default router;
```

### **Phase 2: High-Value Notifications (Week 3-4)**
**Goal**: Implement P1 notifications and basic delivery system

#### **Billing Integration**
```typescript
// 2.1 Integrate with BillingService
// File: src/domains/billing/services/BillingService.js (additions)

// Add to existing BillingService class
async addBalance(organizationId, amount, type = 'manual', description = null) {
    // ... existing implementation ...
    
    // Add notification integration
    const balance = await this.getOrganizationBalance(organizationId);
    const threshold = await this.getBalanceThreshold(organizationId);
    
    // Check for low balance warning
    if (balance <= threshold && balance > 0) {
        await NotificationIntegrationService.onLowBalance(organizationId, balance, threshold);
    }
    
    // Check for balance recovery (was exhausted, now has funds)
    if (prevBalance <= 0 && balance > 0) {
        await NotificationIntegrationService.onBalanceRecovered(organizationId, balance);
    }
    
    return result;
}
```

#### **Campaign Integration**
```typescript
// 2.2 Integrate with CampaignService
// File: src/domains/campaigns/services/CampaignService.js (additions)

async completeCampaign(organizationId, campaignId) {
    // ... existing implementation ...
    
    // Add notification integration
    const stats = await this.getCampaignStats(organizationId, campaignId);
    
    await NotificationIntegrationService.onCampaignComplete(organizationId, {
        campaign_id: campaignId,
        campaign_name: campaign.name,
        total_calls: stats.calls.total,
        successful_calls: stats.calls.answered,
        success_rate: stats.successRate,
        duration_minutes: Math.round((Date.now() - new Date(campaign.launched_at)) / 60000),
        leads_contacted: stats.leads.contacted
    });
    
    return campaign;
}
```

#### **Template System**
```sql
-- 2.3 Insert notification templates
-- File: migrations/028_insert_notification_templates.sql

INSERT INTO notification_templates (type, subtype, title_template, message_template, default_severity, default_action_type, default_action_url_template) VALUES
-- Billing templates
('billing', 'low_balance', 'Low Account Balance', 'Your account balance (${{current_balance}}) is below the recommended threshold of ${{threshold}}', 'warning', 'add_balance', '/billing/add-funds'),
('billing', 'balance_exhausted', 'Account Balance Exhausted', 'Your account balance has reached $0.00. Add funds immediately to continue service.', 'critical', 'add_balance', '/billing/add-funds'),
('billing', 'payment_failed', 'Payment Failed', 'Payment of ${{amount}} failed. Error: {{error_message}}', 'critical', 'update_payment_method', '/billing/payment-methods'),
('billing', 'auto_recharge_success', 'Auto-recharge Successful', 'Successfully added ${{amount_added}} to your account. New balance: ${{new_balance}}', 'success', 'view_balance', '/billing/overview'),

-- Campaign templates
('campaign', 'campaign_complete', 'Campaign "{{campaign_name}}" Completed', 'Campaign completed with {{total_calls}} calls made and {{success_rate}}% success rate', 'success', 'view_campaign', '/campaigns/{{campaign_id}}/analytics'),
('campaign', 'low_success_rate', 'Low Campaign Success Rate', 'Campaign "{{campaign_name}}" success rate ({{current_success_rate}}%) is below expected minimum', 'warning', 'optimize_campaign', '/campaigns/{{campaign_id}}/settings'),

-- Quality templates
('quality', 'api_rate_limit', 'API Rate Limit Reached', '{{service}} API rate limit reached. Calls will resume automatically in {{retry_after_seconds}} seconds.', 'warning', null, null),
('quality', 'high_failure_rate', 'High Call Failure Rate', '{{service}} failure rate ({{failure_rate}}%) exceeds threshold', 'critical', 'view_diagnostics', '/diagnostics/call-quality'),

-- Transfer templates
('transfer', 'queue_overflow', 'Transfer Queue Overflow', 'Queue "{{queue_name}}" has exceeded capacity ({{current_size}}/{{max_capacity}})', 'critical', 'manage_queue', '/transfers/queue-management');
```

### **Phase 3: Operational Notifications (Week 5-6)**
**Goal**: Complete notification types and add delivery mechanisms

#### **Email Delivery Service**
```typescript
// 3.1 Create NotificationDeliveryService
// File: src/domains/notifications/services/NotificationDeliveryService.js

import nodemailer from 'nodemailer';
import { logInfo, logError } from '../../../shared/logging-config.js';

export class NotificationDeliveryService {
    constructor(notificationService, supabase) {
        this.notificationService = notificationService;
        this.supabase = supabase;
        this.emailTransporter = this.createEmailTransporter();
    }

    createEmailTransporter() {
        return nodemailer.createTransporter({
            host: process.env.SMTP_HOST,
            port: process.env.SMTP_PORT,
            secure: false,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            }
        });
    }

    async deliverNotification(notification) {
        try {
            // Check user preferences
            const preferences = await this.getUserPreferences(notification);
            
            // Deliver to dashboard (always enabled for critical notifications)
            if (preferences.dashboard_enabled || notification.severity === 'critical') {
                await this.deliverToDashboard(notification);
            }

            // Deliver via email if enabled
            if (preferences.email_enabled) {
                await this.deliverViaEmail(notification);
            }

            // Deliver via push if enabled
            if (preferences.push_enabled) {
                await this.deliverViaPush(notification);
            }

        } catch (error) {
            logError('NotificationDeliveryService', 'Failed to deliver notification', error);
        }
    }

    async deliverViaEmail(notification) {
        try {
            // Get user email
            const { data: user } = await this.supabase
                .from('users')
                .select('email')
                .eq('id', notification.user_id || notification.read_by)
                .single();

            if (!user?.email) return;

            // Create delivery record
            const { data: delivery } = await this.supabase
                .from('notification_deliveries')
                .insert({
                    notification_id: notification.id,
                    delivery_method: 'email',
                    delivery_address: user.email,
                    status: 'pending'
                })
                .select()
                .single();

            // Send email
            const mailOptions = {
                from: process.env.FROM_EMAIL,
                to: user.email,
                subject: `[ClearVoice] ${notification.title}`,
                html: this.generateEmailTemplate(notification)
            };

            await this.emailTransporter.sendMail(mailOptions);

            // Update delivery status
            await this.supabase
                .from('notification_deliveries')
                .update({
                    status: 'sent',
                    attempted_at: new Date().toISOString()
                })
                .eq('id', delivery.id);

            logInfo('NotificationDeliveryService', 'Email delivered successfully', {
                notification_id: notification.id,
                email: user.email
            });

        } catch (error) {
            logError('NotificationDeliveryService', 'Email delivery failed', error);
            // Update delivery status to failed
        }
    }

    generateEmailTemplate(notification) {
        return `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color: ${this.getSeverityColor(notification.severity)};">
                    ${notification.title}
                </h2>
                <p>${notification.message}</p>
                ${notification.action_url ? `
                    <a href="${process.env.FRONTEND_URL}${notification.action_url}" 
                       style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">
                        Take Action
                    </a>
                ` : ''}
                <hr>
                <p style="color: #666; font-size: 12px;">
                    This notification was sent from your ClearVoice dashboard. 
                    <a href="${process.env.FRONTEND_URL}/settings/notifications">Manage your notification preferences</a>
                </p>
            </div>
        `;
    }

    getSeverityColor(severity) {
        const colors = {
            critical: '#dc3545',
            warning: '#ffc107',
            info: '#17a2b8',
            success: '#28a745'
        };
        return colors[severity] || colors.info;
    }
}
```

#### **Background Job Processing**
```typescript
// 3.2 Create notification job processor
// File: src/domains/notifications/jobs/notification-delivery-job.js

import Queue from 'bull';
import { NotificationDeliveryService } from '../services/NotificationDeliveryService.js';
import { NotificationService } from '../services/NotificationService.js';
import { createSupabaseClient } from '../../../shared/supabase.js';

const supabase = createSupabaseClient();
const notificationService = new NotificationService(supabase);
const deliveryService = new NotificationDeliveryService(notificationService, supabase);

// Create notification delivery queue
export const notificationQueue = new Queue('notification delivery', process.env.REDIS_URL);

// Process notification delivery jobs
notificationQueue.process('deliver_notification', async (job) => {
    const { notification_id } = job.data;
    
    try {
        // Get notification details
        const { data: notification } = await supabase
            .from('notifications')
            .select('*')
            .eq('id', notification_id)
            .single();

        if (!notification) {
            throw new Error(`Notification ${notification_id} not found`);
        }

        // Deliver notification
        await deliveryService.deliverNotification(notification);
        
        return { success: true, notification_id };
    } catch (error) {
        console.error('Notification delivery job failed:', error);
        throw error;
    }
});

// Cleanup expired notifications job
notificationQueue.process('cleanup_expired', async (job) => {
    try {
        const { data: expiredNotifications } = await supabase
            .from('notifications')
            .delete()
            .lt('expires_at', new Date().toISOString())
            .select('id');

        return { 
            success: true, 
            deleted_count: expiredNotifications?.length || 0 
        };
    } catch (error) {
        console.error('Cleanup job failed:', error);
        throw error;
    }
});

// Schedule cleanup job to run every hour
notificationQueue.add('cleanup_expired', {}, {
    repeat: { cron: '0 * * * *' },
    removeOnComplete: 5,
    removeOnFail: 3
});
```

### **Phase 4: Advanced Features (Week 7-8)**
**Goal**: Add real-time features, preferences, and analytics

#### **WebSocket Integration**
```typescript
// 4.1 Add real-time notification streaming
// File: src/domains/notifications/websocket/NotificationWebSocketHandler.js

export class NotificationWebSocketHandler {
    constructor(io, notificationService) {
        this.io = io;
        this.notificationService = notificationService;
        this.userConnections = new Map(); // userId -> socket
        this.orgConnections = new Map();  // orgId -> [sockets]
    }

    handleConnection(socket, user) {
        // Store user connection
        this.userConnections.set(user.id, socket);
        
        // Store organization connection
        if (user.organization_id) {
            if (!this.orgConnections.has(user.organization_id)) {
                this.orgConnections.set(user.organization_id, new Set());
            }
            this.orgConnections.get(user.organization_id).add(socket);
        }

        // Handle disconnection
        socket.on('disconnect', () => {
            this.userConnections.delete(user.id);
            if (user.organization_id) {
                this.orgConnections.get(user.organization_id)?.delete(socket);
            }
        });

        // Send initial notification summary
        this.sendNotificationSummary(socket, user);
    }

    async sendNotificationSummary(socket, user) {
        try {
            const summary = await this.notificationService.getNotificationSummary(
                user.id, 
                user.organization_id
            );
            socket.emit('notification_summary', summary);
        } catch (error) {
            console.error('Error sending notification summary:', error);
        }
    }

    broadcastNotificationToUser(userId, notification) {
        const socket = this.userConnections.get(userId);
        if (socket) {
            socket.emit('new_notification', notification);
        }
    }

    broadcastNotificationToOrganization(orgId, notification) {
        const sockets = this.orgConnections.get(orgId);
        if (sockets) {
            sockets.forEach(socket => {
                socket.emit('new_notification', notification);
            });
        }
    }
}
```

#### **User Preferences Management**
```typescript
// 4.2 Create preferences service
// File: src/domains/notifications/services/NotificationPreferencesService.js

export class NotificationPreferencesService {
    constructor(supabase) {
        this.supabase = supabase;
    }

    async getUserPreferences(userId) {
        try {
            const { data: preferences } = await this.supabase
                .from('user_notification_preferences')
                .select('*')
                .eq('user_id', userId);

            // Group by organization (null for global)
            const grouped = {
                global_preferences: this.getGlobalPreferences(preferences),
                organization_preferences: this.getOrganizationPreferences(preferences)
            };

            return grouped;
        } catch (error) {
            console.error('Error getting user preferences:', error);
            throw error;
        }
    }

    async updatePreferences(userId, updates) {
        try {
            const results = [];

            // Update global preferences
            if (updates.global_preferences) {
                for (const [type, prefs] of Object.entries(updates.global_preferences)) {
                    const { data } = await this.supabase
                        .from('user_notification_preferences')
                        .upsert({
                            user_id: userId,
                            organization_id: null,
                            notification_type: type,
                            ...prefs,
                            updated_at: new Date().toISOString()
                        })
                        .select()
                        .single();
                    results.push(data);
                }
            }

            // Update organization-specific preferences
            if (updates.organization_preferences) {
                for (const [orgId, orgPrefs] of Object.entries(updates.organization_preferences)) {
                    for (const [type, prefs] of Object.entries(orgPrefs)) {
                        const { data } = await this.supabase
                            .from('user_notification_preferences')
                            .upsert({
                                user_id: userId,
                                organization_id: orgId,
                                notification_type: type,
                                ...prefs,
                                updated_at: new Date().toISOString()
                            })
                            .select()
                            .single();
                        results.push(data);
                    }
                }
            }

            return await this.getUserPreferences(userId);
        } catch (error) {
            console.error('Error updating preferences:', error);
            throw error;
        }
    }
}
```

## 🧪 Testing Strategy

### **Unit Tests**
```typescript
// File: tests/notifications/NotificationService.test.js

describe('NotificationService', () => {
    describe('createNotification', () => {
        it('should create user notification', async () => {
            const data = {
                scope: 'user',
                target_id: 'user-123',
                type: 'billing',
                subtype: 'low_balance',
                title: 'Test Notification',
                message: 'Test message'
            };

            const notification = await notificationService.createNotification(data);
            
            expect(notification.user_id).toBe('user-123');
            expect(notification.organization_id).toBeNull();
            expect(notification.type).toBe('billing');
        });

        it('should create organization notification', async () => {
            const data = {
                scope: 'organization',
                target_id: 'org-123',
                type: 'campaign',
                subtype: 'campaign_complete',
                title: 'Campaign Complete',
                message: 'Campaign finished'
            };

            const notification = await notificationService.createNotification(data);
            
            expect(notification.organization_id).toBe('org-123');
            expect(notification.user_id).toBeNull();
        });
    });
});
```

### **Integration Tests**
```typescript
// File: tests/notifications/integration.test.js

describe('Notification Integration', () => {
    it('should trigger low balance notification', async () => {
        // Setup: Create organization with low balance
        const orgId = await createTestOrganization({ balance: 10 });
        
        // Action: Trigger balance check
        await billingService.checkBalanceThreshold(orgId);
        
        // Assert: Notification created
        const notifications = await notificationService.getNotifications(null, orgId);
        expect(notifications).toHaveLength(1);
        expect(notifications[0].type).toBe('billing');
        expect(notifications[0].subtype).toBe('low_balance');
    });
});
```

## 📊 Success Metrics

### **Phase 1 Metrics**
- ✅ Database tables created successfully
- ✅ Core API endpoints responding
- ✅ Critical notifications (P0) triggering correctly
- ✅ Basic notification display in dashboard

### **Phase 2 Metrics**
- ✅ All P1 notifications implemented
- ✅ Template system operational
- ✅ Service integrations working
- ✅ User notification preferences functional

### **Phase 3 Metrics**
- ✅ Email delivery working
- ✅ Background job processing stable
- ✅ All notification types implemented
- ✅ Performance benchmarks met (<100ms API response)

### **Phase 4 Metrics**
- ✅ Real-time notifications working
- ✅ WebSocket integration stable
- ✅ User engagement with notifications >60%
- ✅ System reliability >99.9%

## 🚀 Deployment Checklist

### **Database Deployment**
- [ ] Run migration 027 (core tables)
- [ ] Run migration 028 (templates)
- [ ] Verify RLS policies active
- [ ] Test database performance with indexes

### **Service Deployment**
- [ ] Deploy NotificationService
- [ ] Deploy NotificationIntegrationService
- [ ] Deploy notification routes
- [ ] Update existing service integrations

### **Infrastructure**
- [ ] Configure Redis for job queue
- [ ] Setup email SMTP configuration
- [ ] Configure WebSocket support
- [ ] Setup monitoring and alerting

### **Frontend Integration**
- [ ] Update API client with notification endpoints
- [ ] Implement notification panel UI
- [ ] Add real-time WebSocket connection
- [ ] Implement user preferences UI

## 🔧 Maintenance & Monitoring

### **Regular Maintenance Tasks**
- **Daily**: Monitor notification delivery rates
- **Weekly**: Review notification engagement metrics
- **Monthly**: Cleanup old notification data
- **Quarterly**: Review and update notification templates

### **Key Performance Indicators**
- Notification delivery success rate: >95%
- API response time: <100ms
- Real-time delivery latency: <500ms
- User engagement rate: >60%
- Email delivery rate: >90%

### **Error Monitoring**
- Database connection failures
- Email delivery failures
- WebSocket connection issues
- Background job failures
- Integration service timeouts

This comprehensive implementation plan provides a clear roadmap for building a robust, scalable notification system that will enhance user experience and operational efficiency across the ClearVoice platform.