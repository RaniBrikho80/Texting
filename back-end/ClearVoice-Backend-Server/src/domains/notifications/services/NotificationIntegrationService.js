import { getNotificationServiceInstance } from './NotificationService.js';
import { debugLog, shouldLog, LOG_LEVELS } from '../../../shared/logging-config.js';

/**
 * NotificationIntegrationService - Integration service for critical notifications
 * Handles P0 critical notifications and integrations with other services
 */
class NotificationIntegrationService {
    constructor() {
        // Use lazy getter to avoid initialization issues
        this.getNotificationService = () => getNotificationServiceInstance();
        
        // Cooldown periods for different notification types (in milliseconds)
        this.cooldownPeriods = {
            balance_exhausted: 30 * 60 * 1000,     // 30 minutes
            payment_failed: 60 * 60 * 1000,        // 1 hour
            high_failure_rate: 30 * 60 * 1000,     // 30 minutes
            queue_overflow: 15 * 60 * 1000,        // 15 minutes
            low_balance_warning: 4 * 60 * 60 * 1000 // 4 hours
        };
        
        // Track last notification times to prevent spam
        this.lastNotificationTimes = new Map();
    }

    /**
     * Check if notification should be sent based on cooldown period
     * @param {string} organizationId - Organization ID
     * @param {string} notificationType - Notification type
     * @returns {boolean} Whether notification should be sent
     */
    shouldSendNotification(organizationId, notificationType) {
        const key = `${organizationId}-${notificationType}`;
        const lastSent = this.lastNotificationTimes.get(key);
        const cooldown = this.cooldownPeriods[notificationType] || 60 * 60 * 1000; // Default 1 hour
        
        if (!lastSent) {
            return true;
        }
        
        const timeSinceLastSent = Date.now() - lastSent;
        return timeSinceLastSent >= cooldown;
    }

    /**
     * Mark notification as sent for cooldown tracking
     * @param {string} organizationId - Organization ID
     * @param {string} notificationType - Notification type
     */
    markNotificationSent(organizationId, notificationType) {
        const key = `${organizationId}-${notificationType}`;
        this.lastNotificationTimes.set(key, Date.now());
    }

    /**
     * Send balance exhausted notification (P0 Critical)
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {number} params.currentBalance - Current balance
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async onBalanceExhausted(params) {
        try {
            const { organizationId, organizationName, currentBalance = 0, userId = null } = params;

            debugLog('Triggering balance exhausted notification', { organizationId, organizationName, currentBalance });

            // Check cooldown
            if (!this.shouldSendNotification(organizationId, 'balance_exhausted')) {
                debugLog('Balance exhausted notification skipped due to cooldown', { organizationId });
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'balance_exhausted',
                organizationId,
                {
                    organization_name: organizationName,
                    current_balance: currentBalance.toFixed(2)
                },
                userId,
                {
                    actionUrl: '/billing/add-funds',
                    actionLabel: 'Add Funds',
                    metadata: {
                        priority: 'P0',
                        auto_generated: true,
                        balance_at_time: currentBalance,
                        trigger_event: 'balance_exhausted'
                    }
                }
            );

            // Mark as sent for cooldown tracking
            this.markNotificationSent(organizationId, 'balance_exhausted');

            if (shouldLog(LOG_LEVELS.IMPORTANT)) {
                console.log(`[NotificationIntegration] 🚨 Balance exhausted notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send balance exhausted notification:', error);
            throw error;
        }
    }

    /**
     * Send payment failed notification (P0 Critical)
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {number} params.amount - Failed payment amount
     * @param {string} params.failureReason - Reason for failure
     * @param {string} params.paymentMethodId - Payment method ID (optional)
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async onPaymentFailed(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                amount, 
                failureReason, 
                paymentMethodId = null,
                userId = null 
            } = params;

            debugLog('Triggering payment failed notification', { 
                organizationId, 
                organizationName, 
                amount, 
                failureReason 
            });

            // Check cooldown
            if (!this.shouldSendNotification(organizationId, 'payment_failed')) {
                debugLog('Payment failed notification skipped due to cooldown', { organizationId });
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'payment_failed',
                organizationId,
                {
                    organization_name: organizationName,
                    amount: amount.toFixed(2),
                    failure_reason: failureReason
                },
                userId,
                {
                    actionUrl: '/billing/payment-methods',
                    actionLabel: 'Update Payment Method',
                    metadata: {
                        priority: 'P0',
                        auto_generated: true,
                        failed_amount: amount,
                        failure_reason: failureReason,
                        payment_method_id: paymentMethodId,
                        trigger_event: 'payment_failed'
                    }
                }
            );

            // Mark as sent for cooldown tracking
            this.markNotificationSent(organizationId, 'payment_failed');

            if (shouldLog(LOG_LEVELS.IMPORTANT)) {
                console.log(`[NotificationIntegration] 💳 Payment failed notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send payment failed notification:', error);
            throw error;
        }
    }

    /**
     * Send high failure rate notification (P0 Critical)
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {number} params.failureRate - Failure rate percentage
     * @param {string} params.timePeriod - Time period for measurement
     * @param {number} params.totalCalls - Total calls in period
     * @param {number} params.failedCalls - Failed calls in period
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async onHighFailureRate(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                failureRate, 
                timePeriod, 
                totalCalls = 0,
                failedCalls = 0,
                userId = null 
            } = params;

            debugLog('Triggering high failure rate notification', { 
                organizationId, 
                organizationName, 
                failureRate, 
                timePeriod 
            });

            // Check cooldown
            if (!this.shouldSendNotification(organizationId, 'high_failure_rate')) {
                debugLog('High failure rate notification skipped due to cooldown', { organizationId });
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'high_failure_rate',
                organizationId,
                {
                    organization_name: organizationName,
                    failure_rate: failureRate.toFixed(1),
                    time_period: timePeriod
                },
                userId,
                {
                    actionUrl: '/analytics/call-reports',
                    actionLabel: 'View Call Reports',
                    metadata: {
                        priority: 'P0',
                        auto_generated: true,
                        failure_rate: failureRate,
                        time_period: timePeriod,
                        total_calls: totalCalls,
                        failed_calls: failedCalls,
                        trigger_event: 'high_failure_rate'
                    }
                }
            );

            // Mark as sent for cooldown tracking
            this.markNotificationSent(organizationId, 'high_failure_rate');

            if (shouldLog(LOG_LEVELS.IMPORTANT)) {
                console.log(`[NotificationIntegration] 📞 High failure rate notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send high failure rate notification:', error);
            throw error;
        }
    }

    /**
     * Send queue overflow notification (P0 Critical)
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {number} params.queueSize - Current queue size
     * @param {number} params.maxCapacity - Maximum queue capacity
     * @param {string} params.queueType - Type of queue (e.g., 'campaign', 'receptionist')
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async onQueueOverflow(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                queueSize, 
                maxCapacity = 0,
                queueType = 'call',
                userId = null 
            } = params;

            debugLog('Triggering queue overflow notification', { 
                organizationId, 
                organizationName, 
                queueSize, 
                maxCapacity 
            });

            // Check cooldown
            if (!this.shouldSendNotification(organizationId, 'queue_overflow')) {
                debugLog('Queue overflow notification skipped due to cooldown', { organizationId });
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'queue_overflow',
                organizationId,
                {
                    organization_name: organizationName,
                    queue_size: queueSize.toString()
                },
                userId,
                {
                    actionUrl: '/settings/queue-management',
                    actionLabel: 'Manage Queue Settings',
                    metadata: {
                        priority: 'P0',
                        auto_generated: true,
                        queue_size: queueSize,
                        max_capacity: maxCapacity,
                        queue_type: queueType,
                        trigger_event: 'queue_overflow'
                    }
                }
            );

            // Mark as sent for cooldown tracking
            this.markNotificationSent(organizationId, 'queue_overflow');

            if (shouldLog(LOG_LEVELS.IMPORTANT)) {
                console.log(`[NotificationIntegration] 📋 Queue overflow notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send queue overflow notification:', error);
            throw error;
        }
    }

    /**
     * Send low balance warning notification (P1 Important)
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {number} params.currentBalance - Current balance
     * @param {number} params.threshold - Warning threshold
     * @param {number} params.estimatedCallsRemaining - Estimated calls remaining
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async onLowBalanceWarning(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                currentBalance, 
                threshold = 10.00,
                estimatedCallsRemaining = 0,
                userId = null 
            } = params;

            debugLog('Triggering low balance warning notification', { 
                organizationId, 
                organizationName, 
                currentBalance, 
                threshold 
            });

            // Check cooldown (in-memory)
            if (!this.shouldSendNotification(organizationId, 'low_balance_warning')) {
                debugLog('Low balance warning notification skipped due to cooldown', { organizationId });
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            // Database-level deduplication: Check if there's already an active (unread/unarchived) low balance notification
            const notificationService = this.getNotificationService();
            const existingNotification = await notificationService.findActiveNotificationByType(
                organizationId,
                'low_balance_warning'
            );

            if (existingNotification) {
                debugLog('Low balance warning notification already exists and is active', { 
                    organizationId, 
                    existingNotificationId: existingNotification.id 
                });
                // Update the existing notification with current balance instead of creating duplicate
                await notificationService.updateNotificationMessage(
                    existingNotification.id,
                    `Low Balance Alert: Your account balance is $${currentBalance.toFixed(2)}. Please add funds to continue services.`,
                    { 
                        current_balance: currentBalance,
                        last_updated: new Date().toISOString()
                    }
                );
                return { success: true, skipped: true, reason: 'existing_active', notificationId: existingNotification.id };
            }

            // Create notification from template
            const result = await notificationService.createFromTemplate(
                'low_balance_warning',
                organizationId,
                {
                    organization_name: organizationName,
                    current_balance: currentBalance.toFixed(2)
                },
                userId,
                {
                    actionUrl: '/billing/add-funds',
                    actionLabel: 'Add Funds',
                    metadata: {
                        priority: 'P1',
                        auto_generated: true,
                        current_balance: currentBalance,
                        warning_threshold: threshold,
                        estimated_calls_remaining: estimatedCallsRemaining,
                        trigger_event: 'low_balance_warning',
                        is_banner: true,
                        dismissible: false
                    }
                }
            );

            // Mark as sent for cooldown tracking
            this.markNotificationSent(organizationId, 'low_balance_warning');

            if (shouldLog(LOG_LEVELS.INFO)) {
                console.log(`[NotificationIntegration] ⚠️ Low balance warning notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send low balance warning notification:', error);
            throw error;
        }
    }

    /**
     * Send DID allocation failed notification (P1 Important)
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {string} params.areaCode - Requested area code
     * @param {string} params.failureReason - Reason for failure
     * @param {string} params.requestId - Request ID (optional)
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async onDIDAllocationFailed(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                areaCode, 
                failureReason,
                requestId = null,
                userId = null 
            } = params;

            debugLog('Triggering DID allocation failed notification', { 
                organizationId, 
                organizationName, 
                areaCode, 
                failureReason 
            });

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'did_allocation_failed',
                organizationId,
                {
                    organization_name: organizationName,
                    area_code: areaCode,
                    failure_reason: failureReason
                },
                userId,
                {
                    actionUrl: '/phone-numbers/search',
                    actionLabel: 'Search Numbers',
                    metadata: {
                        priority: 'P1',
                        auto_generated: true,
                        area_code: areaCode,
                        failure_reason: failureReason,
                        request_id: requestId,
                        trigger_event: 'did_allocation_failed'
                    }
                }
            );

            if (shouldLog(LOG_LEVELS.INFO)) {
                console.log(`[NotificationIntegration] 📞 DID allocation failed notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send DID allocation failed notification:', error);
            throw error;
        }
    }

    /**
     * Send unusual activity notification (P1 Important)
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {string} params.activityDescription - Description of unusual activity
     * @param {Object} params.activityData - Additional activity data
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async onUnusualActivity(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                activityDescription,
                activityData = {},
                userId = null 
            } = params;

            debugLog('Triggering unusual activity notification', { 
                organizationId, 
                organizationName, 
                activityDescription 
            });

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'unusual_activity',
                organizationId,
                {
                    organization_name: organizationName,
                    activity_description: activityDescription
                },
                userId,
                {
                    actionUrl: '/analytics/activity-logs',
                    actionLabel: 'Review Activity',
                    metadata: {
                        priority: 'P1',
                        auto_generated: true,
                        activity_description: activityDescription,
                        activity_data: activityData,
                        trigger_event: 'unusual_activity'
                    }
                }
            );

            if (shouldLog(LOG_LEVELS.INFO)) {
                console.log(`[NotificationIntegration] 🔍 Unusual activity notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send unusual activity notification:', error);
            throw error;
        }
    }

    /**
     * Clear cooldown for a specific notification type (for testing or manual override)
     * @param {string} organizationId - Organization ID
     * @param {string} notificationType - Notification type
     */
    clearCooldown(organizationId, notificationType) {
        const key = `${organizationId}-${notificationType}`;
        this.lastNotificationTimes.delete(key);
        debugLog('Cleared cooldown for notification type', { organizationId, notificationType });
    }

    /**
     * Get cooldown status for a notification type
     * @param {string} organizationId - Organization ID
     * @param {string} notificationType - Notification type
     * @returns {Object} Cooldown status
     */
    getCooldownStatus(organizationId, notificationType) {
        const key = `${organizationId}-${notificationType}`;
        const lastSent = this.lastNotificationTimes.get(key);
        const cooldown = this.cooldownPeriods[notificationType] || 60 * 60 * 1000;
        
        if (!lastSent) {
            return {
                canSend: true,
                lastSentAt: null,
                nextAllowedAt: null,
                remainingCooldown: 0
            };
        }
        
        const timeSinceLastSent = Date.now() - lastSent;
        const canSend = timeSinceLastSent >= cooldown;
        const remainingCooldown = Math.max(0, cooldown - timeSinceLastSent);
        
        return {
            canSend,
            lastSentAt: new Date(lastSent).toISOString(),
            nextAllowedAt: new Date(lastSent + cooldown).toISOString(),
            remainingCooldown
        };
    }
}

// Export singleton instance
const notificationIntegrationService = new NotificationIntegrationService();
export default notificationIntegrationService;

// Also export the class for testing
export { NotificationIntegrationService };