import { createClient } from '@supabase/supabase-js';

/**
 * Audit Service - Manages comprehensive audit logging for DID operations
 * Provides audit trail functionality and compliance reporting
 */
class AuditService {
    constructor() {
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

    /**
     * Create an audit log entry
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID (optional for system actions)
     * @param {string} action - Action performed
     * @param {string} resourceType - Type of resource affected
     * @param {string} resourceId - ID of affected resource (optional)
     * @param {Object} details - Action details and metadata
     * @param {Object} requestInfo - Request information (IP, user agent, etc.)
     * @param {string} status - Action status (success, failed, pending)
     * @param {string} errorMessage - Error message if action failed
     * @returns {Promise<string>} Audit log entry ID
     */
    async createAuditLog(organizationId, userId = null, action, resourceType, resourceId = null, details = {}, requestInfo = {}, status = 'success', errorMessage = null) {
        try {
            // Use the database function to create audit log
            const { data, error } = await this.supabase.rpc('create_audit_log', {
                p_organization_id: organizationId,
                p_user_id: userId,
                p_action: action,
                p_resource_type: resourceType,
                p_resource_id: resourceId,
                p_details: details,
                p_ip_address: requestInfo.ipAddress || null,
                p_user_agent: requestInfo.userAgent || null,
                p_api_endpoint: requestInfo.apiEndpoint || null,
                p_carrier_id: details.carrierId || null,
                p_status: status,
                p_error_message: errorMessage
            });

            if (error) {
                console.error('Failed to create audit log:', error);
                throw new Error(`Failed to create audit log: ${error.message}`);
            }

            return data;
        } catch (error) {
            console.error('Audit log creation failed:', error);
            // Don't throw here to avoid breaking the main operation
            return null;
        }
    }

    /**
     * Log DID search operation
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {Object} searchFilters - Search filters used
     * @param {number} resultsCount - Number of results returned
     * @param {string} carrier - Carrier used for search
     * @param {Object} requestInfo - Request information
     * @param {string} status - Operation status
     * @param {string} errorMessage - Error message if failed
     * @returns {Promise<string>} Audit log entry ID
     */
    async logDIDSearch(organizationId, userId, searchFilters, resultsCount, carrier, requestInfo = {}, status = 'success', errorMessage = null) {
        return this.createAuditLog(
            organizationId,
            userId,
            'search',
            'did',
            null,
            {
                searchFilters,
                resultsCount,
                carrier,
                searchTimestamp: new Date().toISOString()
            },
            requestInfo,
            status,
            errorMessage
        );
    }

    /**
     * Log DID purchase operation
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {string} phoneNumber - Phone number purchased
     * @param {string} phoneNumberId - Phone number ID in database
     * @param {string} carrier - Carrier used
     * @param {Object} costs - Cost information
     * @param {Object} requestInfo - Request information
     * @param {string} status - Operation status
     * @param {string} errorMessage - Error message if failed
     * @returns {Promise<string>} Audit log entry ID
     */
    async logDIDPurchase(organizationId, userId, phoneNumber, phoneNumberId, carrier, costs, requestInfo = {}, status = 'success', errorMessage = null) {
        return this.createAuditLog(
            organizationId,
            userId,
            'purchase',
            'did',
            phoneNumberId,
            {
                phoneNumber,
                carrier,
                costs,
                purchaseTimestamp: new Date().toISOString()
            },
            requestInfo,
            status,
            errorMessage
        );
    }

    /**
     * Log DID release operation
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {string} phoneNumber - Phone number released
     * @param {string} phoneNumberId - Phone number ID in database
     * @param {string} carrier - Carrier used
     * @param {Object} requestInfo - Request information
     * @param {string} status - Operation status
     * @param {string} errorMessage - Error message if failed
     * @returns {Promise<string>} Audit log entry ID
     */
    async logDIDRelease(organizationId, userId, phoneNumber, phoneNumberId, carrier, requestInfo = {}, status = 'success', errorMessage = null) {
        return this.createAuditLog(
            organizationId,
            userId,
            'release',
            'did',
            phoneNumberId,
            {
                phoneNumber,
                carrier,
                releaseTimestamp: new Date().toISOString()
            },
            requestInfo,
            status,
            errorMessage
        );
    }

    /**
     * Log DID configuration operation
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {string} phoneNumber - Phone number configured
     * @param {string} phoneNumberId - Phone number ID in database
     * @param {Object} oldConfig - Previous configuration
     * @param {Object} newConfig - New configuration
     * @param {string} carrier - Carrier used
     * @param {Object} requestInfo - Request information
     * @param {string} status - Operation status
     * @param {string} errorMessage - Error message if failed
     * @returns {Promise<string>} Audit log entry ID
     */
    async logDIDConfiguration(organizationId, userId, phoneNumber, phoneNumberId, oldConfig, newConfig, carrier, requestInfo = {}, status = 'success', errorMessage = null) {
        return this.createAuditLog(
            organizationId,
            userId,
            'configure',
            'did',
            phoneNumberId,
            {
                phoneNumber,
                carrier,
                oldConfiguration: oldConfig,
                newConfiguration: newConfig,
                configurationTimestamp: new Date().toISOString()
            },
            requestInfo,
            status,
            errorMessage
        );
    }

    /**
     * Log balance operation
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID (optional for system operations)
     * @param {string} operation - Operation type (credit, debit)
     * @param {number} amount - Transaction amount
     * @param {number} balanceBefore - Balance before transaction
     * @param {number} balanceAfter - Balance after transaction
     * @param {string} description - Transaction description
     * @param {Object} requestInfo - Request information
     * @param {string} status - Operation status
     * @param {string} errorMessage - Error message if failed
     * @returns {Promise<string>} Audit log entry ID
     */
    async logBalanceOperation(organizationId, userId, operation, amount, balanceBefore, balanceAfter, description, requestInfo = {}, status = 'success', errorMessage = null) {
        return this.createAuditLog(
            organizationId,
            userId,
            'balance_updated',
            'balance',
            null,
            {
                operation,
                amount,
                balanceBefore,
                balanceAfter,
                description,
                transactionTimestamp: new Date().toISOString()
            },
            requestInfo,
            status,
            errorMessage
        );
    }

    /**
     * Log permission operation
     * @param {string} organizationId - Organization ID
     * @param {string} granterId - User granting/revoking permission
     * @param {string} targetUserId - User receiving/losing permission
     * @param {string} permissionType - Type of permission
     * @param {string} operation - Operation (granted, revoked)
     * @param {Object} requestInfo - Request information
     * @param {string} status - Operation status
     * @param {string} errorMessage - Error message if failed
     * @returns {Promise<string>} Audit log entry ID
     */
    async logPermissionOperation(organizationId, granterId, targetUserId, permissionType, operation, requestInfo = {}, status = 'success', errorMessage = null) {
        return this.createAuditLog(
            organizationId,
            granterId,
            `permission_${operation}`,
            'permission',
            targetUserId,
            {
                targetUserId,
                permissionType,
                operation,
                permissionTimestamp: new Date().toISOString()
            },
            requestInfo,
            status,
            errorMessage
        );
    }

    /**
     * Log webhook event processing
     * @param {string} organizationId - Organization ID (optional)
     * @param {string} carrier - Carrier name
     * @param {string} eventType - Webhook event type
     * @param {string} eventId - Carrier event ID
     * @param {Object} payload - Webhook payload
     * @param {string} status - Processing status
     * @param {string} errorMessage - Error message if failed
     * @returns {Promise<string>} Audit log entry ID
     */
    async logWebhookEvent(organizationId, carrier, eventType, eventId, payload, status = 'success', errorMessage = null) {
        return this.createAuditLog(
            organizationId,
            null, // System operation
            'webhook_received',
            'webhook',
            eventId,
            {
                carrier,
                eventType,
                eventId,
                payload,
                webhookTimestamp: new Date().toISOString()
            },
            {},
            status,
            errorMessage
        );
    }

    /**
     * Get audit logs for organization
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @param {number} limit - Number of records to return
     * @param {number} offset - Offset for pagination
     * @returns {Promise<Array>} Audit log entries
     */
    async getAuditLogs(organizationId, filters = {}, limit = 50, offset = 0) {
        try {
            // Use the database function to get audit logs
            const { data, error } = await this.supabase.rpc('get_audit_logs', {
                p_organization_id: organizationId,
                p_user_id: filters.userId || null,
                p_action: filters.action || null,
                p_resource_type: filters.resourceType || null,
                p_start_date: filters.startDate || null,
                p_end_date: filters.endDate || null,
                p_limit: limit,
                p_offset: offset
            });

            if (error) {
                throw new Error(`Failed to get audit logs: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            console.error(`Failed to get audit logs for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get audit log statistics for organization
     * @param {string} organizationId - Organization ID
     * @param {string} startDate - Start date for statistics
     * @param {string} endDate - End date for statistics
     * @returns {Promise<Object>} Audit statistics
     */
    async getAuditStatistics(organizationId, startDate, endDate) {
        try {
            const { data, error } = await this.supabase
                .from('did_audit_logs')
                .select('action, status, created_at')
                .eq('organization_id', organizationId)
                .gte('created_at', startDate)
                .lte('created_at', endDate);

            if (error) {
                throw new Error(`Failed to get audit statistics: ${error.message}`);
            }

            const stats = {
                totalOperations: data.length,
                successfulOperations: 0,
                failedOperations: 0,
                operationsByAction: {},
                operationsByDay: {},
                successRate: 0
            };

            data.forEach(log => {
                // Count by status
                if (log.status === 'success') {
                    stats.successfulOperations++;
                } else if (log.status === 'failed') {
                    stats.failedOperations++;
                }

                // Count by action
                if (!stats.operationsByAction[log.action]) {
                    stats.operationsByAction[log.action] = 0;
                }
                stats.operationsByAction[log.action]++;

                // Count by day
                const day = log.created_at.split('T')[0];
                if (!stats.operationsByDay[day]) {
                    stats.operationsByDay[day] = 0;
                }
                stats.operationsByDay[day]++;
            });

            // Calculate success rate
            if (stats.totalOperations > 0) {
                stats.successRate = (stats.successfulOperations / stats.totalOperations) * 100;
            }

            return stats;
        } catch (error) {
            console.error(`Failed to get audit statistics for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Export audit logs for compliance
     * @param {string} organizationId - Organization ID
     * @param {string} startDate - Start date for export
     * @param {string} endDate - End date for export
     * @param {string} format - Export format (json, csv)
     * @returns {Promise<Object>} Export data
     */
    async exportAuditLogs(organizationId, startDate, endDate, format = 'json') {
        try {
            const logs = await this.getAuditLogs(organizationId, {
                startDate,
                endDate
            }, 10000, 0); // Get up to 10,000 records

            const exportData = {
                organizationId,
                exportDate: new Date().toISOString(),
                period: { startDate, endDate },
                totalRecords: logs.length,
                format,
                data: logs
            };

            if (format === 'csv') {
                // Convert to CSV format
                const csvHeaders = [
                    'timestamp',
                    'user_id',
                    'action',
                    'resource_type',
                    'resource_id',
                    'status',
                    'ip_address',
                    'details'
                ];

                const csvRows = logs.map(log => [
                    log.created_at,
                    log.user_id || '',
                    log.action,
                    log.resource_type,
                    log.resource_id || '',
                    log.status,
                    log.ip_address || '',
                    JSON.stringify(log.details)
                ]);

                exportData.csv = [csvHeaders, ...csvRows];
            }

            return exportData;
        } catch (error) {
            console.error(`Failed to export audit logs for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Clean up old audit logs based on retention policy
     * @param {number} retentionDays - Number of days to retain logs
     * @returns {Promise<number>} Number of deleted records
     */
    async cleanupOldLogs(retentionDays = 365) {
        try {
            // Use the database function to clean up old logs
            const { data, error } = await this.supabase.rpc('cleanup_old_audit_logs', {
                p_retention_days: retentionDays
            });

            if (error) {
                throw new Error(`Failed to cleanup old audit logs: ${error.message}`);
            }

            console.log(`Cleaned up ${data} old audit log entries`);
            return data;
        } catch (error) {
            console.error('Failed to cleanup old audit logs:', error);
            throw error;
        }
    }

    /**
     * Get user activity summary
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {string} startDate - Start date
     * @param {string} endDate - End date
     * @returns {Promise<Object>} User activity summary
     */
    async getUserActivitySummary(organizationId, userId, startDate, endDate) {
        try {
            const logs = await this.getAuditLogs(organizationId, {
                userId,
                startDate,
                endDate
            }, 1000, 0);

            const summary = {
                userId,
                period: { startDate, endDate },
                totalActions: logs.length,
                actionBreakdown: {},
                resourceBreakdown: {},
                successRate: 0,
                lastActivity: null
            };

            let successCount = 0;

            logs.forEach(log => {
                // Count by action
                if (!summary.actionBreakdown[log.action]) {
                    summary.actionBreakdown[log.action] = 0;
                }
                summary.actionBreakdown[log.action]++;

                // Count by resource type
                if (!summary.resourceBreakdown[log.resource_type]) {
                    summary.resourceBreakdown[log.resource_type] = 0;
                }
                summary.resourceBreakdown[log.resource_type]++;

                // Count successes
                if (log.status === 'success') {
                    successCount++;
                }

                // Track last activity
                if (!summary.lastActivity || log.created_at > summary.lastActivity) {
                    summary.lastActivity = log.created_at;
                }
            });

            // Calculate success rate
            if (summary.totalActions > 0) {
                summary.successRate = (successCount / summary.totalActions) * 100;
            }

            return summary;
        } catch (error) {
            console.error(`Failed to get user activity summary for user ${userId}:`, error);
            throw error;
        }
    }
}

export default AuditService;