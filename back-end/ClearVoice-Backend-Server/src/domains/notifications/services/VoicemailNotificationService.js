import { getNotificationServiceInstance } from './NotificationService.js';
import { debugLog, shouldLog, LOG_LEVELS } from '../../../shared/logging-config.js';

/**
 * VoicemailNotificationService - Specialized service for voicemail notifications
 * Handles all voicemail-related notification events and integrations
 */
class VoicemailNotificationService {
    constructor() {
        // Use lazy getter to avoid initialization issues
        this.getNotificationService = () => getNotificationServiceInstance();
        
        // Cooldown periods for different voicemail notification types (in milliseconds)
        this.cooldownPeriods = {
            voicemail_system_error: 30 * 60 * 1000,        // 30 minutes
            new_voicemail_received: 0,                      // No cooldown - each voicemail is unique
            voicemail_transcription_failed: 15 * 60 * 1000, // 15 minutes per voicemail
            high_priority_voicemail: 0,                     // No cooldown - always urgent
            daily_voicemail_summary: 22 * 60 * 60 * 1000,  // 22 hours (once per day)
            voicemail_recording_failed: 5 * 60 * 1000      // 5 minutes
        };
        
        // Track last notification times to prevent spam
        this.lastNotificationTimes = new Map();
    }

    /**
     * Check if notification should be sent based on cooldown period
     * @param {string} organizationId - Organization ID
     * @param {string} notificationType - Notification type
     * @param {string} uniqueKey - Optional unique key for per-item cooldowns
     * @returns {boolean} Whether notification should be sent
     */
    shouldSendNotification(organizationId, notificationType, uniqueKey = '') {
        const key = `${organizationId}-${notificationType}-${uniqueKey}`;
        const lastSent = this.lastNotificationTimes.get(key);
        const cooldown = this.cooldownPeriods[notificationType] || 0;
        
        if (!lastSent || cooldown === 0) {
            return true;
        }
        
        const timeSinceLastSent = Date.now() - lastSent;
        return timeSinceLastSent >= cooldown;
    }

    /**
     * Mark notification as sent for cooldown tracking
     * @param {string} organizationId - Organization ID
     * @param {string} notificationType - Notification type
     * @param {string} uniqueKey - Optional unique key for per-item cooldowns
     */
    markNotificationSent(organizationId, notificationType, uniqueKey = '') {
        const key = `${organizationId}-${notificationType}-${uniqueKey}`;
        this.lastNotificationTimes.set(key, Date.now());
    }

    /**
     * Send new voicemail received notification
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {string} params.voicemailId - Voicemail ID
     * @param {string} params.callerName - Caller's name
     * @param {string} params.callerPhoneNumber - Caller's phone number
     * @param {number} params.durationMinutes - Voicemail duration in minutes
     * @param {string} params.transcriptionPreview - Transcription preview (first 100 chars)
     * @param {string} params.priority - Voicemail priority (normal, high, urgent)
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async sendNewVoicemailNotification(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                voicemailId,
                callerName, 
                callerPhoneNumber, 
                durationMinutes = 0,
                transcriptionPreview = '',
                priority = 'normal',
                userId = null 
            } = params;

            debugLog('Triggering new voicemail notification', { 
                organizationId, 
                voicemailId, 
                callerPhoneNumber,
                priority
            });

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'new_voicemail_received',
                organizationId,
                {
                    organization_name: organizationName,
                    caller_name: callerName || 'Unknown Caller',
                    caller_phone_number: callerPhoneNumber,
                    duration_minutes: durationMinutes.toFixed(1),
                    transcription_preview: transcriptionPreview ? `Transcription: "${transcriptionPreview}..."` : 'Transcription pending...',
                    voicemail_id: voicemailId,
                    priority: priority
                },
                userId,
                {
                    actionUrl: `/voicemails/${voicemailId}`,
                    actionLabel: 'Listen to Voicemail',
                    metadata: {
                        voicemail_id: voicemailId,
                        caller_phone_number: callerPhoneNumber,
                        duration_minutes: durationMinutes,
                        priority: priority,
                        trigger_event: 'new_voicemail_received',
                        notification_category: 'voicemail'
                    }
                }
            );

            if (shouldLog(LOG_LEVELS.INFO)) {
                console.log(`[VoicemailNotification] 📧 New voicemail notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send new voicemail notification:', error);
            throw error;
        }
    }

    /**
     * Send voicemail transcription completed notification
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {string} params.voicemailId - Voicemail ID
     * @param {string} params.callerName - Caller's name
     * @param {string} params.callerPhoneNumber - Caller's phone number
     * @param {number} params.confidencePercentage - Transcription confidence percentage
     * @param {string} params.transcriptionPreview - Transcription preview
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async sendTranscriptionCompletedNotification(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                voicemailId,
                callerName, 
                callerPhoneNumber, 
                confidencePercentage = 0,
                transcriptionPreview = '',
                userId = null 
            } = params;

            debugLog('Triggering transcription completed notification', { 
                organizationId, 
                voicemailId, 
                confidencePercentage
            });

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'voicemail_transcription_completed',
                organizationId,
                {
                    organization_name: organizationName,
                    caller_name: callerName || 'Unknown Caller',
                    caller_phone_number: callerPhoneNumber,
                    confidence_percentage: confidencePercentage.toFixed(0),
                    transcription_preview: transcriptionPreview ? `"${transcriptionPreview.substring(0, 100)}..."` : 'Transcription available',
                    voicemail_id: voicemailId
                },
                userId,
                {
                    actionUrl: `/voicemails/${voicemailId}`,
                    actionLabel: 'View Transcription',
                    metadata: {
                        voicemail_id: voicemailId,
                        caller_phone_number: callerPhoneNumber,
                        confidence_percentage: confidencePercentage,
                        trigger_event: 'transcription_completed',
                        notification_category: 'voicemail'
                    }
                }
            );

            if (shouldLog(LOG_LEVELS.INFO)) {
                console.log(`[VoicemailNotification] 📝 Transcription completed notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send transcription completed notification:', error);
            throw error;
        }
    }

    /**
     * Send voicemail transcription failed notification
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {string} params.voicemailId - Voicemail ID
     * @param {string} params.callerName - Caller's name
     * @param {string} params.callerPhoneNumber - Caller's phone number
     * @param {string} params.failureReason - Reason for transcription failure
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async sendTranscriptionFailedNotification(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                voicemailId,
                callerName, 
                callerPhoneNumber, 
                failureReason = 'Unknown error',
                userId = null 
            } = params;

            debugLog('Triggering transcription failed notification', { 
                organizationId, 
                voicemailId, 
                failureReason
            });

            // Check cooldown per voicemail
            if (!this.shouldSendNotification(organizationId, 'voicemail_transcription_failed', voicemailId)) {
                debugLog('Transcription failed notification skipped due to cooldown', { organizationId, voicemailId });
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'voicemail_transcription_failed',
                organizationId,
                {
                    organization_name: organizationName,
                    caller_name: callerName || 'Unknown Caller',
                    caller_phone_number: callerPhoneNumber,
                    failure_reason: failureReason,
                    voicemail_id: voicemailId
                },
                userId,
                {
                    actionUrl: `/voicemails/${voicemailId}`,
                    actionLabel: 'View Voicemail',
                    metadata: {
                        voicemail_id: voicemailId,
                        caller_phone_number: callerPhoneNumber,
                        failure_reason: failureReason,
                        trigger_event: 'transcription_failed',
                        notification_category: 'voicemail'
                    }
                }
            );

            // Mark as sent for cooldown tracking
            this.markNotificationSent(organizationId, 'voicemail_transcription_failed', voicemailId);

            if (shouldLog(LOG_LEVELS.INFO)) {
                console.log(`[VoicemailNotification] ⚠️ Transcription failed notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send transcription failed notification:', error);
            throw error;
        }
    }

    /**
     * Send high priority voicemail notification
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {string} params.voicemailId - Voicemail ID
     * @param {string} params.callerName - Caller's name
     * @param {string} params.callerPhoneNumber - Caller's phone number
     * @param {number} params.durationMinutes - Voicemail duration in minutes
     * @param {string} params.transcriptionPreview - Transcription preview
     * @param {string} params.priorityReason - Reason for high priority
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async sendHighPriorityVoicemailAlert(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                voicemailId,
                callerName, 
                callerPhoneNumber, 
                durationMinutes = 0,
                transcriptionPreview = '',
                priorityReason = 'High priority caller',
                userId = null 
            } = params;

            debugLog('Triggering high priority voicemail notification', { 
                organizationId, 
                voicemailId, 
                priorityReason
            });

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'high_priority_voicemail',
                organizationId,
                {
                    organization_name: organizationName,
                    caller_name: callerName || 'Unknown Caller',
                    caller_phone_number: callerPhoneNumber,
                    duration_minutes: durationMinutes.toFixed(1),
                    transcription_preview: transcriptionPreview ? `"${transcriptionPreview.substring(0, 100)}..."` : 'Transcription pending...',
                    voicemail_id: voicemailId,
                    priority_reason: priorityReason
                },
                userId,
                {
                    actionUrl: `/voicemails/${voicemailId}`,
                    actionLabel: 'Listen Immediately',
                    metadata: {
                        voicemail_id: voicemailId,
                        caller_phone_number: callerPhoneNumber,
                        duration_minutes: durationMinutes,
                        priority_reason: priorityReason,
                        trigger_event: 'high_priority_voicemail',
                        notification_category: 'voicemail'
                    }
                }
            );

            if (shouldLog(LOG_LEVELS.IMPORTANT)) {
                console.log(`[VoicemailNotification] 🚨 High priority voicemail notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send high priority voicemail notification:', error);
            throw error;
        }
    }

    /**
     * Send daily voicemail summary notification
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {number} params.totalVoicemails - Total voicemails received today
     * @param {number} params.newCount - Unread voicemails count
     * @param {number} params.transcribedCount - Transcribed voicemails count
     * @param {number} params.highPriorityCount - High priority voicemails count
     * @param {string} params.summaryDate - Date for the summary
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async sendDailyVoicemailSummary(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                totalVoicemails = 0,
                newCount = 0,
                transcribedCount = 0,
                highPriorityCount = 0,
                summaryDate = new Date().toISOString().split('T')[0],
                userId = null 
            } = params;

            debugLog('Triggering daily voicemail summary notification', { 
                organizationId, 
                totalVoicemails,
                newCount,
                highPriorityCount
            });

            // Check cooldown for daily summary
            if (!this.shouldSendNotification(organizationId, 'daily_voicemail_summary')) {
                debugLog('Daily voicemail summary skipped due to cooldown', { organizationId });
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            // Skip if no voicemails to report
            if (totalVoicemails === 0) {
                debugLog('Daily voicemail summary skipped - no voicemails', { organizationId });
                return { success: true, skipped: true, reason: 'no_voicemails' };
            }

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'daily_voicemail_summary',
                organizationId,
                {
                    organization_name: organizationName,
                    total_voicemails: totalVoicemails.toString(),
                    new_count: newCount.toString(),
                    transcribed_count: transcribedCount.toString(),
                    high_priority_count: highPriorityCount.toString(),
                    summary_date: summaryDate
                },
                userId,
                {
                    actionUrl: '/voicemails',
                    actionLabel: 'View All Voicemails',
                    metadata: {
                        total_voicemails: totalVoicemails,
                        new_count: newCount,
                        transcribed_count: transcribedCount,
                        high_priority_count: highPriorityCount,
                        summary_date: summaryDate,
                        trigger_event: 'daily_voicemail_summary',
                        notification_category: 'voicemail'
                    }
                }
            );

            // Mark as sent for cooldown tracking
            this.markNotificationSent(organizationId, 'daily_voicemail_summary');

            if (shouldLog(LOG_LEVELS.INFO)) {
                console.log(`[VoicemailNotification] 📊 Daily voicemail summary sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send daily voicemail summary:', error);
            throw error;
        }
    }

    /**
     * Send voicemail system error notification
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {string} params.errorMessage - Error message
     * @param {string} params.errorCode - Error code
     * @param {string} params.timestamp - Error timestamp
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async sendVoicemailErrorNotification(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                errorMessage,
                errorCode = 'UNKNOWN',
                timestamp = new Date().toISOString(),
                userId = null 
            } = params;

            debugLog('Triggering voicemail system error notification', { 
                organizationId, 
                errorMessage,
                errorCode
            });

            // Check cooldown for system errors
            if (!this.shouldSendNotification(organizationId, 'voicemail_system_error')) {
                debugLog('Voicemail system error notification skipped due to cooldown', { organizationId });
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'voicemail_system_error',
                organizationId,
                {
                    organization_name: organizationName,
                    error_message: errorMessage,
                    error_code: errorCode,
                    timestamp: new Date(timestamp).toLocaleString()
                },
                userId,
                {
                    actionUrl: '/settings/voicemail',
                    actionLabel: 'Check Settings',
                    metadata: {
                        error_message: errorMessage,
                        error_code: errorCode,
                        timestamp: timestamp,
                        trigger_event: 'voicemail_system_error',
                        notification_category: 'voicemail'
                    }
                }
            );

            // Mark as sent for cooldown tracking
            this.markNotificationSent(organizationId, 'voicemail_system_error');

            if (shouldLog(LOG_LEVELS.IMPORTANT)) {
                console.log(`[VoicemailNotification] 🚨 Voicemail system error notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send voicemail system error notification:', error);
            throw error;
        }
    }

    /**
     * Send voicemail recording failed notification
     * @param {Object} params - Notification parameters
     * @param {string} params.organizationId - Organization ID
     * @param {string} params.organizationName - Organization name
     * @param {string} params.callerPhoneNumber - Caller's phone number
     * @param {string} params.errorMessage - Error message
     * @param {string} params.errorCode - Error code
     * @param {string} params.callSid - Twilio call SID
     * @param {string} params.userId - User ID (optional)
     * @returns {Promise<Object>} Notification result
     */
    async sendRecordingFailedNotification(params) {
        try {
            const { 
                organizationId, 
                organizationName, 
                callerPhoneNumber,
                errorMessage,
                errorCode = 'UNKNOWN',
                callSid = '',
                userId = null 
            } = params;

            debugLog('Triggering voicemail recording failed notification', { 
                organizationId, 
                callerPhoneNumber,
                errorMessage
            });

            // Check cooldown for recording failures
            if (!this.shouldSendNotification(organizationId, 'voicemail_recording_failed', callSid)) {
                debugLog('Recording failed notification skipped due to cooldown', { organizationId, callSid });
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            // Create notification from template
            const result = await this.getNotificationService().createFromTemplate(
                'voicemail_recording_failed',
                organizationId,
                {
                    organization_name: organizationName,
                    caller_phone_number: callerPhoneNumber,
                    error_message: errorMessage,
                    error_code: errorCode,
                    call_sid: callSid
                },
                userId,
                {
                    actionUrl: '/settings/voicemail',
                    actionLabel: 'Check Settings',
                    metadata: {
                        caller_phone_number: callerPhoneNumber,
                        error_message: errorMessage,
                        error_code: errorCode,
                        call_sid: callSid,
                        trigger_event: 'voicemail_recording_failed',
                        notification_category: 'voicemail'
                    }
                }
            );

            // Mark as sent for cooldown tracking
            this.markNotificationSent(organizationId, 'voicemail_recording_failed', callSid);

            if (shouldLog(LOG_LEVELS.INFO)) {
                console.log(`[VoicemailNotification] ⚠️ Voicemail recording failed notification sent for org ${organizationId}`);
            }

            return result;
        } catch (error) {
            console.error('Failed to send voicemail recording failed notification:', error);
            throw error;
        }
    }

    /**
     * Clear cooldown for a specific notification type (for testing or manual override)
     * @param {string} organizationId - Organization ID
     * @param {string} notificationType - Notification type
     * @param {string} uniqueKey - Optional unique key
     */
    clearCooldown(organizationId, notificationType, uniqueKey = '') {
        const key = `${organizationId}-${notificationType}-${uniqueKey}`;
        this.lastNotificationTimes.delete(key);
        debugLog('Cleared cooldown for voicemail notification type', { organizationId, notificationType, uniqueKey });
    }

    /**
     * Get cooldown status for a notification type
     * @param {string} organizationId - Organization ID
     * @param {string} notificationType - Notification type
     * @param {string} uniqueKey - Optional unique key
     * @returns {Object} Cooldown status
     */
    getCooldownStatus(organizationId, notificationType, uniqueKey = '') {
        const key = `${organizationId}-${notificationType}-${uniqueKey}`;
        const lastSent = this.lastNotificationTimes.get(key);
        const cooldown = this.cooldownPeriods[notificationType] || 0;
        
        if (!lastSent || cooldown === 0) {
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
const voicemailNotificationService = new VoicemailNotificationService();
export default voicemailNotificationService;

// Also export the class for testing
export { VoicemailNotificationService };