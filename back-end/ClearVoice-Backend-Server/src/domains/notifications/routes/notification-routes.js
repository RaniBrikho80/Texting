import express from 'express';
import NotificationService from '../services/NotificationService.js';
import NotificationIntegrationService from '../services/NotificationIntegrationService.js';
import VoicemailNotificationService from '../services/VoicemailNotificationService.js';
import BroadcastNotificationService from '../services/BroadcastNotificationService.js';
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';

const router = express.Router();

// Create notification service instances
const notificationService = new NotificationService();
const broadcastService = new BroadcastNotificationService();

// ============================================================================
// NOTIFICATION MANAGEMENT ROUTES
// ============================================================================

/**
 * GET /api/v1/notifications
 * Get notifications for user or organization
 */
router.get('/', authenticateToken, async (req, res) => {
    try {
        // Extract organization ID - prioritize explicit sources over user's default org
        // This allows master admins to view notifications for any org they're viewing
        const organizationId = req.headers['x-organization-id'] || req.query.organizationId || req.params.organizationId || req.body.organizationId || req.user?.organization_id;
        const userId = req.user?.id;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        const filters = {
            organizationId,
            userId: req.query.user_specific === 'true' ? userId : null,
            status: req.query.status,
            severity: req.query.severity,
            limit: parseInt(req.query.limit) || 50,
            offset: parseInt(req.query.offset) || 0
        };

        const notifications = await notificationService.getNotifications(filters);
        res.json({ success: true, notifications });
    } catch (error) {
        console.error('Error getting notifications:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get notifications',
            details: error.message
        });
    }
});

/**
 * GET /api/v1/notifications/summary
 * Get notification summary for user
 */
router.get('/summary', authenticateToken, async (req, res) => {
    try {
        // Extract organization ID - prioritize explicit sources over user's default org
        const organizationId = req.headers['x-organization-id'] || req.query.organizationId || req.params.organizationId || req.body.organizationId || req.user?.organization_id;
        const userId = req.user?.id;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        const summary = await notificationService.getNotificationSummary(
            organizationId,
            req.query.user_specific === 'true' ? userId : null
        );
        
        res.json({ success: true, summary });
    } catch (error) {
        console.error('Error getting notification summary:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get notification summary',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications
 * Create a new notification (admin only)
 */
router.post('/', authenticateToken, requireAnyPermission(['notifications:create', 'notifications:manage']), async (req, res) => {
    try {
        const {
            organizationId,
            userId,
            typeId,
            severity,
            title,
            message,
            actionUrl,
            actionLabel,
            metadata,
            expiresAt
        } = req.body;

        if (!organizationId || !typeId || !severity || !title || !message) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, typeId, severity, title, and message are required'
            });
        }

        const result = await notificationService.createNotification({
            organizationId,
            userId,
            typeId,
            severity,
            title,
            message,
            actionUrl,
            actionLabel,
            metadata,
            expiresAt
        });

        res.json({ success: true, notification: result.notification });
    } catch (error) {
        console.error('Error creating notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to create notification',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/from-template
 * Create notification from template (admin only)
 */
router.post('/from-template', authenticateToken, requireAnyPermission(['notifications:create', 'notifications:manage']), async (req, res) => {
    try {
        const {
            typeName,
            organizationId,
            variables,
            userId,
            options
        } = req.body;

        if (!typeName || !organizationId) {
            return res.status(400).json({
                success: false,
                error: 'typeName and organizationId are required'
            });
        }

        const result = await notificationService.createFromTemplate(
            typeName,
            organizationId,
            variables || {},
            userId,
            options || {}
        );

        res.json({ success: true, notification: result.notification });
    } catch (error) {
        console.error('Error creating notification from template:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to create notification from template',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/mark-all-read
 * Mark all notifications as read for the current user
 */
router.post('/mark-all-read', authenticateToken, async (req, res) => {
    try {
        // Extract organization ID - prioritize explicit sources over user's default org
        const organizationId = req.headers['x-organization-id'] || req.query.organizationId || req.body.organizationId || req.user?.organization_id;
        const userId = req.user?.id;
        const filters = req.body || {};

        if (!userId) {
            return res.status(400).json({
                success: false,
                error: 'User ID is required'
            });
        }

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        const result = await notificationService.markAllAsRead(organizationId, userId, filters);
        res.json({ success: true, count: result.count });
    } catch (error) {
        console.error('Error marking all notifications as read:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to mark all notifications as read',
            details: error.message
        });
    }
});

/**
 * PUT /api/v1/notifications/:id/read
 * Mark notification as read (except for non-dismissible notifications like low_balance_warning)
 */
router.put('/:id/read', authenticateToken, async (req, res) => {
    try {
        const notificationId = req.params.id;
        const userId = req.user?.id;

        if (!userId) {
            return res.status(400).json({
                success: false,
                error: 'User ID is required'
            });
        }

        // Check if this is a non-dismissible notification type (they should stay visible)
        const notification = await notificationService.getNotificationById(notificationId);
        if (notification) {
            const nonDismissibleTypes = ['low_balance_warning', 'balance_exhausted', 'critical_balance'];
            if (nonDismissibleTypes.includes(notification.type_id)) {
                return res.status(403).json({
                    success: false,
                    error: 'This notification cannot be marked as read. Please add funds to resolve this alert.'
                });
            }
            // Also check metadata for dismissible flag
            if (notification.metadata?.dismissible === false) {
                return res.status(403).json({
                    success: false,
                    error: 'This notification cannot be marked as read.'
                });
            }
        }

        const result = await notificationService.markAsRead(notificationId, userId);
        res.json({ success: true, notification: result.notification });
    } catch (error) {
        console.error('Error marking notification as read:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to mark notification as read',
            details: error.message
        });
    }
});

/**
 * PUT /api/v1/notifications/:id/archive
 * Mark notification as archived (except for non-dismissible notifications like low_balance_warning)
 */
router.put('/:id/archive', authenticateToken, async (req, res) => {
    try {
        const notificationId = req.params.id;
        const userId = req.user?.id;

        if (!userId) {
            return res.status(400).json({
                success: false,
                error: 'User ID is required'
            });
        }

        // Check if this is a non-dismissible notification type
        const notification = await notificationService.getNotificationById(notificationId);
        if (notification) {
            const nonDismissibleTypes = ['low_balance_warning', 'balance_exhausted', 'critical_balance'];
            if (nonDismissibleTypes.includes(notification.type_id)) {
                return res.status(403).json({
                    success: false,
                    error: 'This notification cannot be dismissed. Please add funds to resolve this alert.'
                });
            }
            // Also check metadata for dismissible flag
            if (notification.metadata?.dismissible === false) {
                return res.status(403).json({
                    success: false,
                    error: 'This notification cannot be dismissed.'
                });
            }
        }

        const result = await notificationService.markAsArchived(notificationId, userId);
        res.json({ success: true, notification: result.notification });
    } catch (error) {
        console.error('Error marking notification as archived:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to mark notification as archived',
            details: error.message
        });
    }
});

/**
 * PUT /api/v1/notifications/archive-all
 * Archive all dismissible notifications for the current user/organization
 */
router.put('/archive-all', authenticateToken, async (req, res) => {
    try {
        const userId = req.user?.id;
        const organizationId = req.headers['x-organization-id'] || req.query.organizationId || req.user?.organization_id;

        if (!userId) {
            return res.status(400).json({
                success: false,
                error: 'User ID is required'
            });
        }

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        const result = await notificationService.archiveAllDismissible(organizationId, userId);

        console.log(`[Notifications] Archived ${result.archivedCount} notifications for org ${organizationId}`);

        res.json({
            success: true,
            message: result.message,
            archived_count: result.archivedCount
        });
    } catch (error) {
        console.error('Error archiving all notifications:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to archive all notifications',
            details: error.message
        });
    }
});

/**
 * DELETE /api/v1/notifications/:id
 * Delete notification (admin only)
 */
router.delete('/:id', authenticateToken, requireAnyPermission(['notifications:delete', 'notifications:manage']), async (req, res) => {
    try {
        const notificationId = req.params.id;
        // Extract organization ID from multiple sources
        const organizationId = req.user?.organization_id || req.params.organizationId || req.body.organizationId || req.query.organizationId || req.headers['x-organization-id'];

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        const result = await notificationService.deleteNotification(notificationId, organizationId);
        res.json({ success: true, notificationId: result.notificationId });
    } catch (error) {
        console.error('Error deleting notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete notification',
            details: error.message
        });
    }
});

// ============================================================================
// NOTIFICATION TYPES ROUTES
// ============================================================================

/**
 * GET /api/v1/notifications/types
 * Get all notification types
 */
router.get('/types', authenticateToken, async (req, res) => {
    try {
        const activeOnly = req.query.active_only !== 'false'; // Default to true
        const types = await notificationService.getNotificationTypes(activeOnly);
        res.json({ success: true, types });
    } catch (error) {
        console.error('Error getting notification types:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get notification types',
            details: error.message
        });
    }
});

/**
 * GET /api/v1/notifications/types/:name
 * Get notification type by name
 */
router.get('/types/:name', authenticateToken, async (req, res) => {
    try {
        const typeName = req.params.name;
        const type = await notificationService.getNotificationTypeByName(typeName);
        
        if (!type) {
            return res.status(404).json({
                success: false,
                error: 'Notification type not found'
            });
        }
        
        res.json({ success: true, type });
    } catch (error) {
        console.error('Error getting notification type:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get notification type',
            details: error.message
        });
    }
});

// ============================================================================
// USER PREFERENCES ROUTES
// ============================================================================

/**
 * GET /api/v1/notifications/preferences
 * Get user notification preferences
 */
router.get('/preferences', authenticateToken, async (req, res) => {
    try {
        const userId = req.user?.id;
        const typeId = req.query.type_id;

        if (!userId) {
            return res.status(400).json({
                success: false,
                error: 'User ID is required'
            });
        }

        const preferences = await notificationService.getUserNotificationPreferences(userId, typeId);
        res.json({ success: true, preferences });
    } catch (error) {
        console.error('Error getting notification preferences:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get notification preferences',
            details: error.message
        });
    }
});

/**
 * PUT /api/v1/notifications/preferences/:typeId
 * Update user notification preferences for a specific type
 */
router.put('/preferences/:typeId', authenticateToken, async (req, res) => {
    try {
        const userId = req.user?.id;
        const typeId = req.params.typeId;
        const preferences = req.body;

        if (!userId) {
            return res.status(400).json({
                success: false,
                error: 'User ID is required'
            });
        }

        const result = await notificationService.updateUserNotificationPreferences(
            userId,
            typeId,
            preferences
        );

        res.json({ success: true, preferences: result.preferences });
    } catch (error) {
        console.error('Error updating notification preferences:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update notification preferences',
            details: error.message
        });
    }
});

// ============================================================================
// INTEGRATION SERVICE ROUTES (Admin/System Only)
// ============================================================================

/**
 * POST /api/v1/notifications/integrations/balance-exhausted
 * Trigger balance exhausted notification (system/admin only)
 */
router.post('/integrations/balance-exhausted', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const { organizationId, organizationName, currentBalance, userId } = req.body;

        if (!organizationId || !organizationName || currentBalance === undefined) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, and currentBalance are required'
            });
        }

        const result = await NotificationIntegrationService.onBalanceExhausted({
            organizationId,
            organizationName,
            currentBalance,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering balance exhausted notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger balance exhausted notification',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/integrations/payment-failed
 * Trigger payment failed notification (system/admin only)
 */
router.post('/integrations/payment-failed', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const { organizationId, organizationName, amount, failureReason, paymentMethodId, userId } = req.body;

        if (!organizationId || !organizationName || !amount || !failureReason) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, amount, and failureReason are required'
            });
        }

        const result = await NotificationIntegrationService.onPaymentFailed({
            organizationId,
            organizationName,
            amount,
            failureReason,
            paymentMethodId,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering payment failed notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger payment failed notification',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/integrations/high-failure-rate
 * Trigger high failure rate notification (system/admin only)
 */
router.post('/integrations/high-failure-rate', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const { organizationId, organizationName, failureRate, timePeriod, totalCalls, failedCalls, userId } = req.body;

        if (!organizationId || !organizationName || failureRate === undefined || !timePeriod) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, failureRate, and timePeriod are required'
            });
        }

        const result = await NotificationIntegrationService.onHighFailureRate({
            organizationId,
            organizationName,
            failureRate,
            timePeriod,
            totalCalls,
            failedCalls,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering high failure rate notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger high failure rate notification',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/integrations/queue-overflow
 * Trigger queue overflow notification (system/admin only)
 */
router.post('/integrations/queue-overflow', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const { organizationId, organizationName, queueSize, maxCapacity, queueType, userId } = req.body;

        if (!organizationId || !organizationName || queueSize === undefined) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, and queueSize are required'
            });
        }

        const result = await NotificationIntegrationService.onQueueOverflow({
            organizationId,
            organizationName,
            queueSize,
            maxCapacity,
            queueType,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering queue overflow notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger queue overflow notification',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/integrations/low-balance-warning
 * Trigger low balance warning notification (system/admin only)
 */
router.post('/integrations/low-balance-warning', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const { organizationId, organizationName, currentBalance, threshold, estimatedCallsRemaining, userId } = req.body;

        if (!organizationId || !organizationName || currentBalance === undefined) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, and currentBalance are required'
            });
        }

        const result = await NotificationIntegrationService.onLowBalanceWarning({
            organizationId,
            organizationName,
            currentBalance,
            threshold,
            estimatedCallsRemaining,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering low balance warning notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger low balance warning notification',
            details: error.message
        });
    }
});

// ============================================================================
// ADMIN/SYSTEM MAINTENANCE ROUTES
// ============================================================================

/**
 * POST /api/v1/notifications/cleanup
 * Clean up expired notifications (admin only)
 */
router.post('/cleanup', authenticateToken, requirePermission('notifications:manage'), async (req, res) => {
    try {
        const batchSize = parseInt(req.body.batchSize) || 100;
        const result = await notificationService.cleanupExpiredNotifications(batchSize);
        res.json({ success: true, result });
    } catch (error) {
        console.error('Error cleaning up notifications:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to cleanup notifications',
            details: error.message
        });
    }
});

/**
 * GET /api/v1/notifications/integrations/cooldown-status/:organizationId/:notificationType
 * Get cooldown status for notification type (admin only)
 */
router.get('/integrations/cooldown-status/:organizationId/:notificationType', 
    authenticateToken, 
    requirePermission('notifications:manage'), 
    async (req, res) => {
        try {
            const { organizationId, notificationType } = req.params;
            const status = NotificationIntegrationService.getCooldownStatus(organizationId, notificationType);
            res.json({ success: true, status });
        } catch (error) {
            console.error('Error getting cooldown status:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get cooldown status',
                details: error.message
            });
        }
    }
);

/**
 * POST /api/v1/notifications/integrations/clear-cooldown
 * Clear cooldown for notification type (admin only)
 */
router.post('/integrations/clear-cooldown', authenticateToken, requirePermission('notifications:manage'), async (req, res) => {
    try {
        const { organizationId, notificationType } = req.body;

        if (!organizationId || !notificationType) {
            return res.status(400).json({
                success: false,
                error: 'organizationId and notificationType are required'
            });
        }

        NotificationIntegrationService.clearCooldown(organizationId, notificationType);
        res.json({ success: true, message: 'Cooldown cleared successfully' });
    } catch (error) {
        console.error('Error clearing cooldown:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to clear cooldown',
            details: error.message
        });
    }
});

// ============================================================================
// VOICEMAIL NOTIFICATION ROUTES
// ============================================================================

/**
 * POST /api/v1/notifications/integrations/new-voicemail
 * Trigger new voicemail notification (system/admin only)
 */
router.post('/integrations/new-voicemail', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const {
            organizationId,
            organizationName,
            voicemailId,
            callerName,
            callerPhoneNumber,
            durationMinutes,
            transcriptionPreview,
            priority,
            userId
        } = req.body;

        if (!organizationId || !organizationName || !voicemailId || !callerPhoneNumber) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, voicemailId, and callerPhoneNumber are required'
            });
        }

        const result = await VoicemailNotificationService.sendNewVoicemailNotification({
            organizationId,
            organizationName,
            voicemailId,
            callerName,
            callerPhoneNumber,
            durationMinutes,
            transcriptionPreview,
            priority,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering new voicemail notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger new voicemail notification',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/integrations/voicemail-transcription-completed
 * Trigger voicemail transcription completed notification (system/admin only)
 */
router.post('/integrations/voicemail-transcription-completed', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const {
            organizationId,
            organizationName,
            voicemailId,
            callerName,
            callerPhoneNumber,
            confidencePercentage,
            transcriptionPreview,
            userId
        } = req.body;

        if (!organizationId || !organizationName || !voicemailId || !callerPhoneNumber) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, voicemailId, and callerPhoneNumber are required'
            });
        }

        const result = await VoicemailNotificationService.sendTranscriptionCompletedNotification({
            organizationId,
            organizationName,
            voicemailId,
            callerName,
            callerPhoneNumber,
            confidencePercentage,
            transcriptionPreview,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering transcription completed notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger transcription completed notification',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/integrations/high-priority-voicemail
 * Trigger high priority voicemail notification (system/admin only)
 */
router.post('/integrations/high-priority-voicemail', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const {
            organizationId,
            organizationName,
            voicemailId,
            callerName,
            callerPhoneNumber,
            durationMinutes,
            transcriptionPreview,
            priorityReason,
            userId
        } = req.body;

        if (!organizationId || !organizationName || !voicemailId || !callerPhoneNumber) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, voicemailId, and callerPhoneNumber are required'
            });
        }

        const result = await VoicemailNotificationService.sendHighPriorityVoicemailAlert({
            organizationId,
            organizationName,
            voicemailId,
            callerName,
            callerPhoneNumber,
            durationMinutes,
            transcriptionPreview,
            priorityReason,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering high priority voicemail notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger high priority voicemail notification',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/integrations/daily-voicemail-summary
 * Trigger daily voicemail summary notification (system/admin only)
 */
router.post('/integrations/daily-voicemail-summary', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const {
            organizationId,
            organizationName,
            totalVoicemails,
            newCount,
            transcribedCount,
            highPriorityCount,
            summaryDate,
            userId
        } = req.body;

        if (!organizationId || !organizationName || totalVoicemails === undefined) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, and totalVoicemails are required'
            });
        }

        const result = await VoicemailNotificationService.sendDailyVoicemailSummary({
            organizationId,
            organizationName,
            totalVoicemails,
            newCount,
            transcribedCount,
            highPriorityCount,
            summaryDate,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering daily voicemail summary notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger daily voicemail summary notification',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/integrations/voicemail-system-error
 * Trigger voicemail system error notification (system/admin only)
 */
router.post('/integrations/voicemail-system-error', authenticateToken, requirePermission('notifications:system'), async (req, res) => {
    try {
        const {
            organizationId,
            organizationName,
            errorMessage,
            errorCode,
            timestamp,
            userId
        } = req.body;

        if (!organizationId || !organizationName || !errorMessage) {
            return res.status(400).json({
                success: false,
                error: 'organizationId, organizationName, and errorMessage are required'
            });
        }

        const result = await VoicemailNotificationService.sendVoicemailErrorNotification({
            organizationId,
            organizationName,
            errorMessage,
            errorCode,
            timestamp,
            userId
        });

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error triggering voicemail system error notification:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to trigger voicemail system error notification',
            details: error.message
        });
    }
});

/**
 * GET /api/v1/notifications/integrations/voicemail-cooldown-status/:organizationId/:notificationType
 * Get cooldown status for voicemail notification type (admin only)
 */
router.get('/integrations/voicemail-cooldown-status/:organizationId/:notificationType',
    authenticateToken,
    requirePermission('notifications:manage'),
    async (req, res) => {
        try {
            const { organizationId, notificationType } = req.params;
            const { uniqueKey } = req.query;
            
            const status = VoicemailNotificationService.getCooldownStatus(organizationId, notificationType, uniqueKey);
            res.json({ success: true, status });
        } catch (error) {
            console.error('Error getting voicemail cooldown status:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get voicemail cooldown status',
                details: error.message
            });
        }
    }
);

/**
 * POST /api/v1/notifications/integrations/clear-voicemail-cooldown
 * Clear cooldown for voicemail notification type (admin only)
 */
router.post('/integrations/clear-voicemail-cooldown', authenticateToken, requirePermission('notifications:manage'), async (req, res) => {
    try {
        const { organizationId, notificationType, uniqueKey } = req.body;

        if (!organizationId || !notificationType) {
            return res.status(400).json({
                success: false,
                error: 'organizationId and notificationType are required'
            });
        }

        VoicemailNotificationService.clearCooldown(organizationId, notificationType, uniqueKey);
        res.json({ success: true, message: 'Voicemail cooldown cleared successfully' });
    } catch (error) {
        console.error('Error clearing voicemail cooldown:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to clear voicemail cooldown',
            details: error.message
        });
    }
});

// ============================================================================
// BROADCAST NOTIFICATION ROUTES (Master Admin Only)
// ============================================================================

/**
 * POST /api/v1/notifications/broadcast
 * Broadcast notification to selected organizations (master admin only)
 */
router.post('/broadcast', authenticateToken, requirePermission('notifications:broadcast'), async (req, res) => {
    try {
        const {
            organizationIds,
            title,
            message,
            severity,
            category,
            actionUrl,
            actionLabel,
            autoExpireHours
        } = req.body;

        if (!organizationIds || !Array.isArray(organizationIds) || organizationIds.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'organizationIds array is required and must not be empty'
            });
        }

        if (!title || !message) {
            return res.status(400).json({
                success: false,
                error: 'title and message are required'
            });
        }

        const result = await broadcastService.broadcastToOrganizations({
            organizationIds,
            title,
            message,
            severity: severity || 'info',
            category: category || 'system',
            actionUrl,
            actionLabel,
            autoExpireHours,
            broadcastBy: req.user?.id
        });

        res.json(result);
    } catch (error) {
        console.error('Error broadcasting notifications:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to broadcast notifications',
            details: error.message
        });
    }
});

/**
 * POST /api/v1/notifications/broadcast-all
 * Broadcast notification to ALL organizations (master admin only)
 */
router.post('/broadcast-all', authenticateToken, requirePermission('notifications:broadcast'), async (req, res) => {
    try {
        const {
            title,
            message,
            severity,
            category,
            actionUrl,
            actionLabel,
            autoExpireHours
        } = req.body;

        if (!title || !message) {
            return res.status(400).json({
                success: false,
                error: 'title and message are required'
            });
        }

        const result = await broadcastService.broadcastToAllOrganizations({
            title,
            message,
            severity: severity || 'info',
            category: category || 'system',
            actionUrl,
            actionLabel,
            autoExpireHours,
            broadcastBy: req.user?.id
        });

        res.json(result);
    } catch (error) {
        console.error('Error broadcasting to all organizations:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to broadcast notifications to all organizations',
            details: error.message
        });
    }
});

/**
 * GET /api/v1/notifications/broadcast-history
 * Get broadcast notification history (master admin only)
 */
router.get('/broadcast-history', authenticateToken, requirePermission('notifications:broadcast'), async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 50;
        const offset = parseInt(req.query.offset) || 0;

        const result = await broadcastService.getBroadcastHistory({ limit, offset });
        res.json(result);
    } catch (error) {
        console.error('Error getting broadcast history:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get broadcast history',
            details: error.message
        });
    }
});

/**
 * GET /api/v1/notifications/broadcast-stats/:broadcastId
 * Get statistics for a specific broadcast (master admin only)
 */
router.get('/broadcast-stats/:broadcastId', authenticateToken, requirePermission('notifications:broadcast'), async (req, res) => {
    try {
        const { broadcastId } = req.params;
        const result = await broadcastService.getBroadcastStats(broadcastId);
        res.json(result);
    } catch (error) {
        console.error('Error getting broadcast stats:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get broadcast stats',
            details: error.message
        });
    }
});

export default router;