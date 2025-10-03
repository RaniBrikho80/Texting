import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

/**
 * TransferEventLogsService - Service for logging and querying transfer events
 * 
 * This service provides comprehensive transfer event logging with performance
 * tracking, phone book match analysis, and error debugging capabilities.
 */
class TransferEventLogsService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        logInfo('TransferEventLogsService', 'Service initialized');
    }

    /**
     * Log a transfer event with comprehensive details
     * 
     * @param {Object} eventData - Transfer event data
     * @returns {Promise<Object>} Result with event ID
     */
    async logTransferEvent(eventData) {
        try {
            const {
                organizationId,
                callSid,
                ultravoxCallId,
                aiAgentId,
                receptionistConfigId,
                transferReason,
                transferTarget,
                transferNotes,
                phoneBookQuery,
                phoneBookMatch,
                transferMode,
                transferNumber,
                transferUserId,
                zoomChannelName,
                status = 'initiated',
                timings = {},
                error = null,
                requestIp,
                userAgent,
                metadata = {}
            } = eventData;

            // Extract phone book match details
            const matchMetadata = phoneBookMatch?._matchMetadata || {};
            const phoneBookMatchFound = !!phoneBookMatch;
            
            const insertData = {
                organization_id: organizationId,
                call_sid: callSid || null,
                ultravox_call_id: ultravoxCallId || null,
                ai_agent_id: aiAgentId || null,
                receptionist_config_id: receptionistConfigId || null,
                
                // Transfer request details
                transfer_reason: transferReason || null,
                transfer_target: transferTarget || null,
                transfer_notes: transferNotes || null,
                
                // Phone book matching
                phone_book_query: phoneBookQuery || null,
                phone_book_match_found: phoneBookMatchFound,
                matched_contact_id: matchMetadata.matchedContactId || null,
                matched_contact_name: matchMetadata.matchedContactName || null,
                matched_phone_number: phoneBookMatch?.phoneNumber || null,
                match_confidence_score: matchMetadata.confidence || null,
                match_type: matchMetadata.matchType || 'none',
                all_candidate_matches: matchMetadata.allCandidates || [],
                ambiguous_matches_count: matchMetadata.ambiguousMatchesCount || 0,
                
                // Transfer execution
                transfer_mode: transferMode || null,
                transfer_number: transferNumber || null,
                transfer_user_id: transferUserId || null,
                zoom_channel_name: zoomChannelName || null,
                
                // Status
                status,
                
                // Performance metrics (all in ms)
                total_duration_ms: timings.total || null,
                call_record_lookup_duration_ms: timings.callRecordLookup || null,
                ai_agent_lookup_duration_ms: timings.aiAgentLookup || null,
                receptionist_lookup_duration_ms: timings.receptionistLookup || null,
                phone_book_lookup_duration_ms: matchMetadata.timings?.totalDuration || timings.phoneBookLookup || null,
                phone_book_ai_match_duration_ms: matchMetadata.timings?.aiMatch || null,
                transfer_execution_duration_ms: timings.transferExecution || null,
                
                // Error tracking
                error_occurred: !!error,
                error_message: error?.message || null,
                error_code: error?.code || null,
                error_stack_trace: error?.stack || null,
                retry_count: timings.retryCount || 0,
                
                // Request metadata
                request_ip_address: requestIp || null,
                user_agent: userAgent || null,
                
                // Additional context
                metadata: {
                    ...metadata,
                    phoneBookTimings: matchMetadata.timings || {},
                    reasoning: matchMetadata.reasoning || null
                }
            };

            const { data, error: insertError } = await this.supabase
                .from('call_transfer_events')
                .insert(insertData)
                .select('id')
                .single();

            if (insertError) {
                logError('TransferEventLogsService', 'Failed to log transfer event', insertError);
                return { success: false, error: insertError.message };
            }

            logDebug('TransferEventLogsService', 'Transfer event logged', { eventId: data.id });
            return { success: true, eventId: data.id };

        } catch (error) {
            logError('TransferEventLogsService', 'logTransferEvent failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Update an existing transfer event
     * 
     * @param {string} eventId - Event ID
     * @param {Object} updateData - Data to update
     * @returns {Promise<Object>} Result
     */
    async updateTransferEvent(eventId, updateData) {
        try {
            const updates = {
                updated_at: new Date().toISOString()
            };

            if (updateData.status) updates.status = updateData.status;
            if (updateData.transferExecutionDuration) updates.transfer_execution_duration_ms = updateData.transferExecutionDuration;
            if (updateData.totalDuration) updates.total_duration_ms = updateData.totalDuration;
            if (updateData.error) {
                updates.error_occurred = true;
                updates.error_message = updateData.error.message;
                updates.error_code = updateData.error.code || null;
                updates.error_stack_trace = updateData.error.stack || null;
            }
            if (updateData.metadata) {
                updates.metadata = updateData.metadata;
            }

            const { error } = await this.supabase
                .from('call_transfer_events')
                .update(updates)
                .eq('id', eventId);

            if (error) {
                logError('TransferEventLogsService', 'Failed to update transfer event', error);
                return { success: false, error: error.message };
            }

            return { success: true };

        } catch (error) {
            logError('TransferEventLogsService', 'updateTransferEvent failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Query transfer events with filtering
     * 
     * @param {Object} filters - Query filters
     * @returns {Promise<Object>} Result with events
     */
    async queryTransferEvents(filters = {}) {
        try {
            const {
                organizationId,
                status,
                errorOnly,
                phoneBookMatchOnly,
                slowTransfersOnly,
                startDate,
                endDate,
                callSid,
                ultravoxCallId,
                receptionistConfigId,
                limit = 50,
                offset = 0,
                sortBy = 'created_at',
                sortOrder = 'desc'
            } = filters;

            let query = this.supabase
                .from('call_transfer_events')
                .select('*', { count: 'exact' });

            // Apply filters
            if (organizationId) {
                query = query.eq('organization_id', organizationId);
            }

            if (status) {
                query = query.eq('status', status);
            }

            if (errorOnly) {
                query = query.eq('error_occurred', true);
            }

            if (phoneBookMatchOnly !== undefined) {
                query = query.eq('phone_book_match_found', phoneBookMatchOnly);
            }

            if (slowTransfersOnly) {
                query = query.gt('total_duration_ms', 2000);
            }

            if (startDate) {
                query = query.gte('created_at', startDate);
            }

            if (endDate) {
                query = query.lte('created_at', endDate);
            }

            if (callSid) {
                query = query.eq('call_sid', callSid);
            }

            if (ultravoxCallId) {
                query = query.eq('ultravox_call_id', ultravoxCallId);
            }

            if (receptionistConfigId) {
                query = query.eq('receptionist_config_id', receptionistConfigId);
            }

            // Sorting
            query = query.order(sortBy, { ascending: sortOrder === 'asc' });

            // Pagination
            query = query.range(offset, offset + limit - 1);

            const { data, error, count } = await query;

            if (error) {
                logError('TransferEventLogsService', 'Query failed', error);
                return { success: false, error: error.message };
            }

            return {
                success: true,
                data: data || [],
                pagination: {
                    total: count || 0,
                    limit,
                    offset,
                    hasMore: count > offset + limit
                }
            };

        } catch (error) {
            logError('TransferEventLogsService', 'queryTransferEvents failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get transfer event statistics
     * 
     * @param {string} organizationId - Organization ID
     * @param {Object} timeRange - Time range for stats
     * @returns {Promise<Object>} Statistics
     */
    async getTransferStats(organizationId, timeRange = {}) {
        try {
            const { startDate, endDate } = timeRange;

            let query = this.supabase
                .from('call_transfer_events')
                .select('*');

            // Only filter by organization if provided (null means all organizations for master admin)
            if (organizationId) {
                query = query.eq('organization_id', organizationId);
            }

            if (startDate) {
                query = query.gte('created_at', startDate);
            }

            if (endDate) {
                query = query.lte('created_at', endDate);
            }

            const { data, error } = await query;

            if (error) {
                throw error;
            }

            // Calculate statistics
            const stats = {
                total: data.length,
                successful: data.filter(e => e.status === 'executed').length,
                failed: data.filter(e => e.error_occurred).length,
                phoneBookMatches: data.filter(e => e.phone_book_match_found).length,
                averageDuration: data.length > 0
                    ? Math.round(data.reduce((sum, e) => sum + (e.total_duration_ms || 0), 0) / data.length)
                    : 0,
                slowTransfers: data.filter(e => e.total_duration_ms > 2000).length,
                matchTypeBreakdown: {},
                statusBreakdown: {}
            };

            // Match type breakdown
            data.forEach(event => {
                const matchType = event.match_type || 'none';
                stats.matchTypeBreakdown[matchType] = (stats.matchTypeBreakdown[matchType] || 0) + 1;
            });

            // Status breakdown
            data.forEach(event => {
                const status = event.status || 'unknown';
                stats.statusBreakdown[status] = (stats.statusBreakdown[status] || 0) + 1;
            });

            return { success: true, data: stats };

        } catch (error) {
            logError('TransferEventLogsService', 'getTransferStats failed', error);
            return { success: false, error: error.message };
        }
    }
}

// Export singleton instance
export default new TransferEventLogsService();
