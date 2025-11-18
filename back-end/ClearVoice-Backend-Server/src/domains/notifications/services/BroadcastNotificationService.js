import { getNotificationServiceInstance } from './NotificationService.js';
import { createClient } from '@supabase/supabase-js';
import { debugLog } from '../../../shared/logging-config.js';

/**
 * BroadcastNotificationService - Manual notification broadcasting for admins
 */
class BroadcastNotificationService {
    constructor() {
        this.getNotificationService = () => getNotificationServiceInstance();
        this.supabase = null;
    }

    _getSupabaseClient() {
        if (!this.supabase) {
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
            }
            
            this.supabase = createClient(supabaseUrl, serviceRoleKey, {
                auth: { autoRefreshToken: false, persistSession: false }
            });
        }
        
        return this.supabase;
    }

    /**
     * Broadcast notification to specific organizations
     * @param {Object} params
     * @param {Array<string>} params.organizationIds - Array of organization IDs
     * @param {string} params.title - Notification title
     * @param {string} params.message - Notification message
     * @param {string} params.severity - Severity level (critical, warning, info, success)
     * @param {string} params.category - Category (product_update, feature_discovery, system, etc.)
     * @param {string} params.actionUrl - Optional action URL
     * @param {string} params.actionLabel - Optional action label
     * @param {number} params.autoExpireHours - Optional auto-expire hours
     * @param {string} params.broadcastBy - User ID who initiated broadcast
     */
    async broadcastToOrganizations({
        organizationIds,
        title,
        message,
        severity = 'info',
        category = 'system',
        actionUrl = null,
        actionLabel = null,
        autoExpireHours = null,
        broadcastBy
    }) {
        try {
            debugLog('Broadcasting notification to organizations', { 
                organizationCount: organizationIds.length,
                severity,
                category
            });

            const results = {
                success: [],
                failed: [],
                total: organizationIds.length
            };

            // Get notification type ID for the category (use appropriate template)
            const templateName = this._getTemplateForCategory(category);
            const { data: notificationType } = await this._getSupabaseClient()
                .from('notification_types')
                .select('id')
                .eq('name', templateName)
                .single();

            if (!notificationType) {
                throw new Error(`Notification type for category '${category}' not found`);
            }

            const expiresAt = autoExpireHours 
                ? new Date(Date.now() + autoExpireHours * 60 * 60 * 1000).toISOString()
                : null;

            // Create notification for each organization
            for (const orgId of organizationIds) {
                try {
                    const { data: org } = await this._getSupabaseClient()
                        .from('organizations')
                        .select('organization_name')
                        .eq('id', orgId)
                        .single();

                    const { data, error } = await this._getSupabaseClient()
                        .from('notifications')
                        .insert({
                            organization_id: orgId,
                            user_id: null, // Organization-wide
                            type_id: notificationType.id,
                            severity,
                            title,
                            message,
                            action_url: actionUrl,
                            action_label: actionLabel,
                            expires_at: expiresAt,
                            metadata: {
                                broadcast_type: 'manual',
                                broadcast_by: broadcastBy,
                                broadcast_at: new Date().toISOString(),
                                category
                            }
                        })
                        .select()
                        .single();

                    if (error) {
                        results.failed.push({
                            organizationId: orgId,
                            organizationName: org?.organization_name || 'Unknown',
                            error: error.message
                        });
                    } else {
                        results.success.push({
                            organizationId: orgId,
                            organizationName: org?.organization_name || 'Unknown',
                            notificationId: data.id
                        });
                    }
                } catch (error) {
                    results.failed.push({
                        organizationId: orgId,
                        error: error.message
                    });
                }
            }

            console.log(`[BroadcastNotification] 📢 Broadcast complete: ${results.success.length} successful, ${results.failed.length} failed`);
            return {
                success: true,
                results
            };
        } catch (error) {
            console.error('Failed to broadcast notifications:', error);
            throw error;
        }
    }

    /**
     * Broadcast to ALL organizations
     */
    async broadcastToAllOrganizations(params) {
        try {
            // Get all active organizations
            const { data: organizations } = await this._getSupabaseClient()
                .from('organizations')
                .select('id')
                .is('deleted_at', null);

            if (!organizations || organizations.length === 0) {
                return {
                    success: true,
                    results: {
                        success: [],
                        failed: [],
                        total: 0
                    }
                };
            }

            const organizationIds = organizations.map(org => org.id);
            return await this.broadcastToOrganizations({
                ...params,
                organizationIds
            });
        } catch (error) {
            console.error('Failed to broadcast to all organizations:', error);
            throw error;
        }
    }

    /**
     * Get broadcast history
     */
    async getBroadcastHistory({ limit = 50, offset = 0 }) {
        try {
            debugLog('Fetching broadcast history', { limit, offset });

            const { data, error, count } = await this._getSupabaseClient()
                .from('notifications')
                .select(`
                    id,
                    organization_id,
                    title,
                    message,
                    severity,
                    action_url,
                    action_label,
                    status,
                    created_at,
                    expires_at,
                    metadata,
                    organizations (
                        organization_name
                    )
                `, { count: 'exact' })
                .eq('metadata->>broadcast_type', 'manual')
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1);

            if (error) {
                throw new Error(`Failed to fetch broadcast history: ${error.message}`);
            }

            // Group by broadcast time to show broadcast campaigns
            const broadcasts = this._groupBroadcastsByTime(data || []);

            return {
                success: true,
                broadcasts,
                total: count || 0,
                limit,
                offset
            };
        } catch (error) {
            console.error('Failed to get broadcast history:', error);
            throw error;
        }
    }

    /**
     * Get statistics for a specific broadcast
     */
    async getBroadcastStats(broadcastId) {
        try {
            const { data: notifications, count } = await this._getSupabaseClient()
                .from('notifications')
                .select('status, organization_id, organizations(organization_name)', { count: 'exact' })
                .eq('metadata->>broadcast_id', broadcastId);

            const stats = {
                total: count || 0,
                read: 0,
                unread: 0,
                archived: 0,
                organizations: []
            };

            if (notifications) {
                notifications.forEach(notif => {
                    stats[notif.status]++;
                    stats.organizations.push({
                        id: notif.organization_id,
                        name: notif.organizations?.organization_name || 'Unknown',
                        status: notif.status
                    });
                });
            }

            return {
                success: true,
                stats
            };
        } catch (error) {
            console.error('Failed to get broadcast stats:', error);
            throw error;
        }
    }

    /**
     * Helper: Get appropriate template name for category
     */
    _getTemplateForCategory(category) {
        const templateMap = {
            product_update: 'product_update_new_feature',
            feature_discovery: 'feature_discovery_texting',
            maintenance: 'product_update_maintenance',
            improvement: 'product_update_improvement',
            system: 'onboarding_welcome' // Generic fallback
        };

        return templateMap[category] || 'onboarding_welcome';
    }

    /**
     * Helper: Group notifications by broadcast time
     */
    _groupBroadcastsByTime(notifications) {
        const groups = new Map();

        notifications.forEach(notif => {
            const broadcastAt = notif.metadata?.broadcast_at;
            if (!broadcastAt) return;

            // Round to nearest minute for grouping
            const key = new Date(broadcastAt).toISOString().slice(0, 16);

            if (!groups.has(key)) {
                groups.set(key, {
                    broadcast_at: broadcastAt,
                    broadcast_by: notif.metadata?.broadcast_by,
                    title: notif.title,
                    message: notif.message,
                    severity: notif.severity,
                    category: notif.metadata?.category,
                    total_recipients: 0,
                    notifications: []
                });
            }

            const group = groups.get(key);
            group.total_recipients++;
            group.notifications.push({
                id: notif.id,
                organization_id: notif.organization_id,
                organization_name: notif.organizations?.organization_name,
                status: notif.status,
                created_at: notif.created_at
            });
        });

        return Array.from(groups.values()).sort((a, b) => 
            new Date(b.broadcast_at) - new Date(a.broadcast_at)
        );
    }
}

// Export singleton instance
let instance = null;
export function getBroadcastNotificationServiceInstance() {
    if (!instance) {
        instance = new BroadcastNotificationService();
    }
    return instance;
}

export default BroadcastNotificationService;
