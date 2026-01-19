import { createClient } from '@supabase/supabase-js';
import { debugLog, shouldLog, LOG_LEVELS } from '../../../shared/logging-config.js';

/**
 * NotificationService - Core notification management service
 * Handles creation, retrieval, and management of notifications
 */
class NotificationService {
    constructor() {
        this.supabase = null;
    }

    /**
     * Initialize Supabase client lazily
     * @private
     */
    _getSupabaseClient() {
        if (!this.supabase) {
            // Validate required environment variables
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
            }
            
            // Initialize Supabase client with service role key for backend operations
            this.supabase = createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        }
        
        return this.supabase;
    }

    /**
     * Create a new notification
     * @param {Object} notificationData - Notification data
     * @param {string} notificationData.organizationId - Organization ID
     * @param {string} notificationData.userId - User ID (optional)
     * @param {string} notificationData.typeId - Notification type ID
     * @param {string} notificationData.severity - Severity level
     * @param {string} notificationData.title - Notification title
     * @param {string} notificationData.message - Notification message
     * @param {string} notificationData.actionUrl - Action URL (optional)
     * @param {string} notificationData.actionLabel - Action label (optional)
     * @param {Object} notificationData.metadata - Additional metadata (optional)
     * @param {string} notificationData.expiresAt - Expiration date (optional)
     * @returns {Promise<Object>} Created notification
     */
    async createNotification(notificationData) {
        try {
            debugLog('Creating notification', { 
                organizationId: notificationData.organizationId,
                typeId: notificationData.typeId,
                severity: notificationData.severity 
            });

            const { data, error } = await this._getSupabaseClient()
                .from('notifications')
                .insert({
                    organization_id: notificationData.organizationId,
                    user_id: notificationData.userId || null,
                    type_id: notificationData.typeId,
                    severity: notificationData.severity,
                    title: notificationData.title,
                    message: notificationData.message,
                    action_url: notificationData.actionUrl || null,
                    action_label: notificationData.actionLabel || null,
                    metadata: notificationData.metadata || {},
                    expires_at: notificationData.expiresAt || null
                })
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to create notification: ${error.message}`);
            }

            debugLog('Notification created successfully', { notificationId: data.id });
            return {
                success: true,
                notification: data
            };
        } catch (error) {
            console.error('Failed to create notification:', error);
            throw error;
        }
    }

    /**
     * Get a notification by ID
     * @param {string} notificationId - Notification ID
     * @returns {Promise<Object|null>} Notification or null
     */
    async getNotificationById(notificationId) {
        try {
            const { data, error } = await this._getSupabaseClient()
                .from('notifications')
                .select('*')
                .eq('id', notificationId)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    return null; // Not found
                }
                console.error('Error fetching notification by ID:', error);
                return null;
            }

            return data;
        } catch (error) {
            console.error('Failed to get notification by ID:', error);
            return null;
        }
    }

    /**
     * Find an active (unarchived) notification by type for an organization
     * Used for deduplication to prevent creating multiple of the same type
     * @param {string} organizationId - Organization ID
     * @param {string} typeId - Notification type ID
     * @returns {Promise<Object|null>} Existing notification or null
     */
    async findActiveNotificationByType(organizationId, typeId) {
        try {
            debugLog('Finding active notification by type', { organizationId, typeId });

            const { data, error } = await this._getSupabaseClient()
                .from('notifications')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('type_id', typeId)
                .neq('status', 'archived')
                .order('created_at', { ascending: false })
                .limit(1);

            if (error) {
                console.error('Error finding active notification:', error);
                return null;
            }

            return data && data.length > 0 ? data[0] : null;
        } catch (error) {
            console.error('Failed to find active notification by type:', error);
            return null;
        }
    }

    /**
     * Update notification message and metadata
     * Used for updating existing notifications (e.g., updating balance amount)
     * @param {string} notificationId - Notification ID
     * @param {string} message - New message
     * @param {Object} metadataUpdates - Metadata updates to merge
     * @returns {Promise<Object>} Update result
     */
    async updateNotificationMessage(notificationId, message, metadataUpdates = {}) {
        try {
            debugLog('Updating notification message', { notificationId });

            // First get current metadata
            const { data: existing, error: fetchError } = await this._getSupabaseClient()
                .from('notifications')
                .select('metadata')
                .eq('id', notificationId)
                .single();

            if (fetchError) {
                throw new Error(`Failed to fetch notification: ${fetchError.message}`);
            }

            const updatedMetadata = {
                ...(existing?.metadata || {}),
                ...metadataUpdates
            };

            const { data, error } = await this._getSupabaseClient()
                .from('notifications')
                .update({
                    message,
                    metadata: updatedMetadata,
                    updated_at: new Date().toISOString()
                })
                .eq('id', notificationId)
                .select();

            if (error) {
                throw new Error(`Failed to update notification: ${error.message}`);
            }

            debugLog('Notification updated successfully', { notificationId });
            return {
                success: true,
                notification: data?.[0]
            };
        } catch (error) {
            console.error('Failed to update notification message:', error);
            throw error;
        }
    }

    /**
     * Get notifications for a user or organization
     * @param {Object} filters - Filter criteria
     * @param {string} filters.organizationId - Organization ID (required)
     * @param {string} filters.userId - User ID (optional)
     * @param {string} filters.status - Status filter (optional)
     * @param {string} filters.severity - Severity filter (optional)
     * @param {number} filters.limit - Limit results (default: 50)
     * @param {number} filters.offset - Offset for pagination (default: 0)
     * @returns {Promise<Array>} Array of notifications
     */
    async getNotifications(filters = {}) {
        try {
            const {
                organizationId,
                userId,
                status,
                severity,
                limit = 50,
                offset = 0
            } = filters;

            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            debugLog('Fetching notifications', { organizationId, userId, status, severity });

            let query = this._getSupabaseClient()
                .from('notifications')
                .select(`
                    *,
                    notification_types (
                        name,
                        display_name,
                        description,
                        severity
                    )
                `)
                .eq('organization_id', organizationId);

            // Apply filters
            if (userId) {
                query = query.or(`user_id.eq.${userId},user_id.is.null`);
            }

            if (status) {
                query = query.eq('status', status);
            } else {
                // By default, exclude archived notifications unless explicitly requested
                query = query.neq('status', 'archived');
            }

            if (severity) {
                query = query.eq('severity', severity);
            }

            // Filter out expired notifications
            query = query.or('expires_at.is.null,expires_at.gt.' + new Date().toISOString());

            const { data, error } = await query
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1);

            if (error) {
                throw new Error(`Failed to get notifications: ${error.message}`);
            }

            debugLog('Notifications fetched successfully', { count: data?.length || 0 });
            return data || [];
        } catch (error) {
            console.error('Failed to get notifications:', error);
            throw error;
        }
    }

    /**
     * Mark notification as read
     * @param {string} notificationId - Notification ID
     * @param {string} userId - User ID (for verification)
     * @returns {Promise<Object>} Update result
     */
    async markAsRead(notificationId, userId) {
        try {
            debugLog('Marking notification as read', { notificationId, userId });

            // First update the notification by ID only
            const { data, error } = await this._getSupabaseClient()
                .from('notifications')
                .update({
                    status: 'read',
                    read_at: new Date().toISOString()
                })
                .eq('id', notificationId)
                .select();

            if (error) {
                throw new Error(`Failed to mark notification as read: ${error.message}`);
            }

            if (!data || data.length === 0) {
                throw new Error('Notification not found');
            }

            const notification = data[0];
            debugLog('Notification marked as read successfully', { notificationId });
            return {
                success: true,
                notification: notification
            };
        } catch (error) {
            console.error('Failed to mark notification as read:', error);
            throw error;
        }
    }

    /**
     * Mark notification as archived
     * @param {string} notificationId - Notification ID
     * @param {string} userId - User ID (for verification)
     * @returns {Promise<Object>} Update result
     */
    async markAsArchived(notificationId, userId) {
        try {
            debugLog('Marking notification as archived', { notificationId, userId });

            const { data, error } = await this._getSupabaseClient()
                .from('notifications')
                .update({
                    status: 'archived',
                    archived_at: new Date().toISOString()
                })
                .eq('id', notificationId)
                .select();

            if (error) {
                throw new Error(`Failed to mark notification as archived: ${error.message}`);
            }

            if (!data || data.length === 0) {
                throw new Error('Notification not found');
            }

            const notification = data[0];
            debugLog('Notification marked as archived successfully', { notificationId });
            return {
                success: true,
                notification: notification
            };
        } catch (error) {
            console.error('Failed to mark notification as archived:', error);
            throw error;
        }
    }

    /**
     * Archive all dismissible notifications for an organization
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID (for audit trail)
     * @returns {Promise<Object>} Update result with count
     */
    async archiveAllDismissible(organizationId, userId) {
        try {
            debugLog('Archiving all dismissible notifications', { organizationId, userId });

            // Non-dismissible notification types that should never be archived
            const nonDismissibleTypes = ['low_balance_warning', 'balance_exhausted', 'critical_balance'];

            // First, get all notifications that could be archived to check metadata
            const { data: notifications, error: fetchError } = await this._getSupabaseClient()
                .from('notifications')
                .select('id, type_id, metadata')
                .eq('organization_id', organizationId)
                .neq('status', 'archived');

            if (fetchError) {
                throw new Error(`Failed to fetch notifications: ${fetchError.message}`);
            }

            // Filter out non-dismissible notifications
            const dismissibleIds = notifications
                .filter(n => {
                    // Skip non-dismissible types
                    if (nonDismissibleTypes.includes(n.type_id)) return false;
                    // Skip if metadata explicitly marks as non-dismissible
                    if (n.metadata?.dismissible === false) return false;
                    return true;
                })
                .map(n => n.id);

            if (dismissibleIds.length === 0) {
                return {
                    success: true,
                    archivedCount: 0,
                    message: 'No notifications to archive'
                };
            }

            // Archive all dismissible notifications
            const { error: updateError } = await this._getSupabaseClient()
                .from('notifications')
                .update({
                    status: 'archived',
                    archived_at: new Date().toISOString()
                })
                .in('id', dismissibleIds);

            if (updateError) {
                throw new Error(`Failed to archive notifications: ${updateError.message}`);
            }

            debugLog('Archived all dismissible notifications', { 
                organizationId, 
                archivedCount: dismissibleIds.length 
            });

            return {
                success: true,
                archivedCount: dismissibleIds.length,
                message: `Archived ${dismissibleIds.length} notifications`
            };
        } catch (error) {
            console.error('Failed to archive all dismissible notifications:', error);
            throw error;
        }
    }

    /**
     * Mark all notifications as read for a user/organization
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {Object} filters - Optional filters (type, severity)
     * @returns {Promise<Object>} Update result with count
     */
    async markAllAsRead(organizationId, userId, filters = {}) {
        try {
            debugLog('Marking all notifications as read', { organizationId, userId, filters });

            // Non-dismissible notification types that should not be marked as read
            const nonDismissibleTypes = ['low_balance_warning', 'balance_exhausted', 'critical_balance'];

            let query = this._getSupabaseClient()
                .from('notifications')
                .update({
                    status: 'read',
                    read_at: new Date().toISOString()
                })
                .eq('organization_id', organizationId)
                .eq('status', 'unread');

            // Exclude non-dismissible notification types - they must stay visible until resolved
            nonDismissibleTypes.forEach(type => {
                query = query.neq('type_id', type);
            });

            // Apply user filter - either specific user or null (org-wide)
            if (userId) {
                query = query.or(`user_id.eq.${userId},user_id.is.null`);
            }

            // Apply optional filters
            if (filters.type) {
                query = query.eq('type_id', filters.type);
            }
            if (filters.severity) {
                query = query.eq('severity', filters.severity);
            }

            const { data, error, count } = await query.select();

            if (error) {
                throw new Error(`Failed to mark all notifications as read: ${error.message}`);
            }

            const updatedCount = data?.length || 0;
            debugLog('Marked all notifications as read successfully', { updatedCount });
            
            return {
                success: true,
                count: updatedCount
            };
        } catch (error) {
            console.error('Failed to mark all notifications as read:', error);
            throw error;
        }
    }

    /**
     * Get notification summary for user/organization
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID (optional)
     * @returns {Promise<Object>} Notification summary
     */
    async getNotificationSummary(organizationId, userId = null) {
        try {
            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            debugLog('Getting notification summary', { organizationId, userId });

            let query = this._getSupabaseClient()
                .from('notifications')
                .select('status, severity')
                .eq('organization_id', organizationId);

            if (userId) {
                query = query.or(`user_id.eq.${userId},user_id.is.null`);
            }

            // Filter out expired notifications
            query = query.or('expires_at.is.null,expires_at.gt.' + new Date().toISOString());

            const { data, error } = await query;

            if (error) {
                throw new Error(`Failed to get notification summary: ${error.message}`);
            }

            // Calculate summary
            const summary = {
                total: data.length,
                unread: 0,
                read: 0,
                archived: 0,
                bySeverity: {
                    critical: 0,
                    warning: 0,
                    info: 0,
                    success: 0
                }
            };

            data.forEach(notification => {
                // Count by status
                summary[notification.status]++;

                // Count by severity
                summary.bySeverity[notification.severity]++;
            });

            debugLog('Notification summary calculated', summary);
            return summary;
        } catch (error) {
            console.error('Failed to get notification summary:', error);
            throw error;
        }
    }

    /**
     * Delete a notification
     * @param {string} notificationId - Notification ID
     * @param {string} organizationId - Organization ID (for verification)
     * @returns {Promise<Object>} Delete result
     */
    async deleteNotification(notificationId, organizationId) {
        try {
            debugLog('Deleting notification', { notificationId, organizationId });

            const { error } = await this._getSupabaseClient()
                .from('notifications')
                .delete()
                .eq('id', notificationId)
                .eq('organization_id', organizationId);

            if (error) {
                throw new Error(`Failed to delete notification: ${error.message}`);
            }

            debugLog('Notification deleted successfully', { notificationId });
            return {
                success: true,
                notificationId
            };
        } catch (error) {
            console.error('Failed to delete notification:', error);
            throw error;
        }
    }

    /**
     * Get all notification types
     * @param {boolean} activeOnly - Return only active types (default: true)
     * @returns {Promise<Array>} Array of notification types
     */
    async getNotificationTypes(activeOnly = true) {
        try {
            debugLog('Fetching notification types', { activeOnly });

            let query = this._getSupabaseClient()
                .from('notification_types')
                .select('*')
                .order('display_name');

            if (activeOnly) {
                query = query.eq('is_active', true);
            }

            const { data, error } = await query;

            if (error) {
                throw new Error(`Failed to get notification types: ${error.message}`);
            }

            debugLog('Notification types fetched successfully', { count: data?.length || 0 });
            return data || [];
        } catch (error) {
            console.error('Failed to get notification types:', error);
            throw error;
        }
    }

    /**
     * Get notification type by name
     * @param {string} typeName - Type name
     * @returns {Promise<Object|null>} Notification type or null
     */
    async getNotificationTypeByName(typeName) {
        try {
            debugLog('Fetching notification type by name', { typeName });

            const { data, error } = await this._getSupabaseClient()
                .from('notification_types')
                .select('*')
                .eq('name', typeName)
                .eq('is_active', true)
                .single();

            if (error && error.code !== 'PGRST116') { // Not found
                throw new Error(`Failed to get notification type: ${error.message}`);
            }

            debugLog('Notification type fetched', { typeName, found: !!data });
            return data || null;
        } catch (error) {
            console.error('Failed to get notification type by name:', error);
            throw error;
        }
    }

    /**
     * Create notification from template
     * @param {string} typeName - Notification type name
     * @param {string} organizationId - Organization ID
     * @param {Object} variables - Template variables
     * @param {string} userId - User ID (optional)
     * @param {Object} options - Additional options
     * @returns {Promise<Object>} Created notification
     */
    async createFromTemplate(typeName, organizationId, variables = {}, userId = null, options = {}) {
        try {
            debugLog('Creating notification from template', { typeName, organizationId, userId });

            // Get notification type
            const notificationType = await this.getNotificationTypeByName(typeName);
            if (!notificationType) {
                throw new Error(`Notification type '${typeName}' not found`);
            }

            // Replace template variables in subject and body
            let title = notificationType.template_subject;
            let message = notificationType.template_body;

            // Simple template variable replacement
            Object.entries(variables).forEach(([key, value]) => {
                const placeholder = `{{${key}}}`;
                title = title.replace(new RegExp(placeholder, 'g'), value);
                message = message.replace(new RegExp(placeholder, 'g'), value);
            });

            // Create notification
            const notificationData = {
                organizationId,
                userId,
                typeId: notificationType.id,
                severity: notificationType.severity,
                title,
                message,
                actionUrl: options.actionUrl || null,
                actionLabel: options.actionLabel || null,
                metadata: {
                    template_name: typeName,
                    template_variables: variables,
                    ...options.metadata
                },
                expiresAt: options.expiresAt || null
            };

            return await this.createNotification(notificationData);
        } catch (error) {
            console.error('Failed to create notification from template:', error);
            throw error;
        }
    }

    /**
     * Clean up expired notifications
     * @param {number} batchSize - Number of notifications to delete per batch (default: 100)
     * @returns {Promise<Object>} Cleanup result
     */
    async cleanupExpiredNotifications(batchSize = 100) {
        try {
            debugLog('Starting cleanup of expired notifications', { batchSize });

            const now = new Date().toISOString();
            let totalDeleted = 0;
            let hasMore = true;

            while (hasMore) {
                // Get batch of expired notifications
                const { data: expiredNotifications, error: fetchError } = await this._getSupabaseClient()
                    .from('notifications')
                    .select('id')
                    .lt('expires_at', now)
                    .limit(batchSize);

                if (fetchError) {
                    throw new Error(`Failed to fetch expired notifications: ${fetchError.message}`);
                }

                if (!expiredNotifications || expiredNotifications.length === 0) {
                    hasMore = false;
                    break;
                }

                // Delete this batch
                const ids = expiredNotifications.map(n => n.id);
                const { error: deleteError } = await this._getSupabaseClient()
                    .from('notifications')
                    .delete()
                    .in('id', ids);

                if (deleteError) {
                    throw new Error(`Failed to delete expired notifications: ${deleteError.message}`);
                }

                totalDeleted += expiredNotifications.length;
                debugLog(`Deleted batch of expired notifications`, { batchSize: expiredNotifications.length, totalDeleted });

                // If we got fewer than the batch size, we're done
                if (expiredNotifications.length < batchSize) {
                    hasMore = false;
                }
            }

            const result = {
                success: true,
                deletedCount: totalDeleted,
                cleanupTime: new Date().toISOString()
            };

            if (shouldLog(LOG_LEVELS.INFO)) {
                console.log(`[NotificationService] Cleanup completed: ${totalDeleted} expired notifications deleted`);
            }

            return result;
        } catch (error) {
            console.error('Failed to cleanup expired notifications:', error);
            throw error;
        }
    }

    /**
     * Get notification delivery preferences for user
     * @param {string} userId - User ID
     * @param {string} typeId - Notification type ID (optional)
     * @returns {Promise<Array>} User preferences
     */
    async getUserNotificationPreferences(userId, typeId = null) {
        try {
            debugLog('Getting user notification preferences', { userId, typeId });

            let query = this._getSupabaseClient()
                .from('notification_preferences')
                .select(`
                    *,
                    notification_types (
                        name,
                        display_name,
                        severity
                    )
                `)
                .eq('user_id', userId);

            if (typeId) {
                query = query.eq('type_id', typeId);
            }

            const { data, error } = await query;

            if (error) {
                throw new Error(`Failed to get user notification preferences: ${error.message}`);
            }

            debugLog('User notification preferences fetched', { count: data?.length || 0 });
            return data || [];
        } catch (error) {
            console.error('Failed to get user notification preferences:', error);
            throw error;
        }
    }

    /**
     * Update user notification preferences
     * @param {string} userId - User ID
     * @param {string} typeId - Notification type ID
     * @param {Object} preferences - Preference settings
     * @returns {Promise<Object>} Updated preferences
     */
    async updateUserNotificationPreferences(userId, typeId, preferences) {
        try {
            debugLog('Updating user notification preferences', { userId, typeId, preferences });

            const { data, error } = await this._getSupabaseClient()
                .from('notification_preferences')
                .upsert({
                    user_id: userId,
                    type_id: typeId,
                    channels: preferences.channels || ['in_app'],
                    is_enabled: preferences.isEnabled !== undefined ? preferences.isEnabled : true,
                    quiet_hours_start: preferences.quietHoursStart || null,
                    quiet_hours_end: preferences.quietHoursEnd || null,
                    timezone: preferences.timezone || 'UTC'
                })
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to update notification preferences: ${error.message}`);
            }

            debugLog('User notification preferences updated successfully', { userId, typeId });
            return {
                success: true,
                preferences: data
            };
        } catch (error) {
            console.error('Failed to update user notification preferences:', error);
            throw error;
        }
    }
}

// Export the class as default for flexible usage
export default NotificationService;

// Also export the class explicitly
export { NotificationService };

// Export a lazy singleton getter for convenience
let _instance = null;
export function getNotificationServiceInstance() {
    if (!_instance) {
        _instance = new NotificationService();
    }
    return _instance;
}