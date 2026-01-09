import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import CallRecordingService from './CallRecordingService.js';
import CallTranscriptService from '../../analytics/services/CallTranscriptService.js';
import { globalCache } from '../../../utils/cache.js';

class CallHistoryService {
    constructor() {
        this.supabaseUrl = process.env.SUPABASE_URL;
        this.supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!this.supabaseUrl || !this.supabaseServiceKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
        }
        
        this.supabase = createClient(this.supabaseUrl, this.supabaseServiceKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        });
        
        // Initialize supporting services
        this.recordingService = new CallRecordingService();
        this.transcriptService = new CallTranscriptService();
        
        // Cache configuration
        this.cache = globalCache;
        this.CACHE_TTL_SECONDS = 120; // 2 minutes
    }

    /**
     * Get comprehensive call history for an organization
     * @param {string} organizationId - Organization UUID
     * @param {Object} options - Query options
     * @returns {Promise<Object>} - Paginated call history with full details
     */
    async getCallHistory(organizationId, options = {}) {
        try {
            const {
                page = 1,
                pageSize = 50,
                startDate,
                endDate,
                agentId,
                campaignId,
                phoneNumber,
                status,
                disposition,
                hasRecording,
                hasTranscript,
                minDuration,
                maxDuration,
                searchQuery,
                sortBy = 'created_at',
                sortOrder = 'desc'
            } = options;

            const offset = (page - 1) * pageSize;

            logDebug('CallHistoryService', `Getting call history for org ${organizationId}`, {
                page,
                pageSize,
                filters: { status, disposition, hasRecording, hasTranscript }
            });

            // Build comprehensive query for calls table with related data using JOINs
            // This eliminates N+1 query problem by fetching campaigns, leads, and phone book entries in one query
            let query = this.supabase
                .from('calls')
                .select(`
                    id,
                    call_sid,
                    ultravox_call_id,
                    to_number,
                    duration,
                    created_at,
                    ended_at,
                    status,
                    answered_by,
                    lead_id,
                    organization_id,
                    transferred_at,
                    transferred_to,
                    transfer_status,
                    transfer_mode,
                    transfer_number,
                    transfer_notes,
                    campaign_id,
                    campaign_attempt_number,
                    campaign_disposition_id,
                    campaign_success,
                    campaign_confidence,
                    campaign_reasoning,
                    disposition,
                    recording_url,
                    stream_sid,
                    stream_status,
                    machine_detection_duration,
                    phone_book_entry_used,
                    phone_book_search_query,
                    summary,
                    transcript,
                    metadata,
                    analyzed_at,
                    updated_at,
                    campaigns(id, name, status),
                    leads(id, full_name, phone_number, email_address),
                    phone_book_entries:phone_book_entry_used(id, name, phone_number, department)
                `, { count: 'exact' })
                .eq('organization_id', organizationId)
                .order(sortBy, { ascending: sortOrder === 'asc' })
                .range(offset, offset + pageSize - 1);

            // Apply filters
            if (startDate) {
                query = query.gte('created_at', startDate);
            }
            if (endDate) {
                query = query.lte('created_at', endDate);
            }
            if (status) {
                query = query.eq('status', status);
            }
            if (disposition) {
                query = query.eq('disposition', disposition);
            }
            if (phoneNumber) {
                query = query.eq('to_number', phoneNumber);
            }
            if (campaignId) {
                query = query.eq('campaign_id', campaignId);
            }
            if (agentId) {
                // Filter by AI agent ID stored in metadata JSONB column
                query = query.eq('metadata->>ai_agent_id', agentId);
            }
            if (hasRecording === true) {
                query = query.not('recording_url', 'is', null);
            } else if (hasRecording === false) {
                query = query.is('recording_url', null);
            }
            if (hasTranscript === true) {
                query = query.not('transcript', 'is', null);
            } else if (hasTranscript === false) {
                query = query.is('transcript', null);
            }
            if (minDuration) {
                query = query.gte('duration', minDuration);
            }
            if (maxDuration) {
                query = query.lte('duration', maxDuration);
            }
            if (searchQuery) {
                // Search in multiple fields
                query = query.or(`
                    to_number.ilike.%${searchQuery}%,
                    answered_by.ilike.%${searchQuery}%,
                    transfer_notes.ilike.%${searchQuery}%,
                    campaign_reasoning.ilike.%${searchQuery}%,
                    transcript.ilike.%${searchQuery}%
                `);
            }

            const { data: calls, error, count } = await query;

            if (error) {
                logError('CallHistoryService', 'Error fetching call history:', error);
                throw error;
            }

            // Transform calls with joined data (no additional queries needed - data already fetched via JOINs)
            const enhancedCalls = this.transformCallsWithJoinedData(calls);

            return {
                calls: enhancedCalls,
                pagination: {
                    page,
                    pageSize,
                    total: count,
                    totalPages: Math.ceil(count / pageSize)
                },
                filters_applied: {
                    startDate,
                    endDate,
                    status,
                    disposition,
                    hasRecording,
                    hasTranscript,
                    searchQuery
                }
            };

        } catch (error) {
            logError('CallHistoryService', 'Error getting call history:', error);
            throw error;
        }
    }

    /**
     * Get detailed information for a specific call
     * @param {string} callId - Call ID (supports various ID formats)
     * @param {string} organizationId - Organization ID for security
     * @returns {Promise<Object>} - Detailed call information
     */
    async getCallDetails(callId, organizationId) {
        try {
            logDebug('CallHistoryService', `Getting call details for ${callId}`);

            // Support multiple ID formats: database ID, call_sid, ultravox_call_id
            // Build query based on callId type to avoid PostgREST type casting errors
            const isNumericId = /^\d+$/.test(String(callId));
            
            let query = this.supabase
                .from('calls')
                .select(`
                    *,
                    campaigns(id, name, description, status),
                    leads(id, full_name, phone_number, email_address, status)
                `);
            
            if (isNumericId) {
                // Numeric ID: check id field only
                query = query
                    .eq('organization_id', organizationId)
                    .eq('id', callId);
            } else {
                // UUID/string ID: check ultravox_call_id and call_sid only (not numeric id field)
                query = query.or(`and(ultravox_call_id.eq.${callId},organization_id.eq.${organizationId}),and(call_sid.eq.${callId},organization_id.eq.${organizationId})`);
            }
            
            const { data: call, error } = await query.single();

            if (error) {
                if (error.code === 'PGRST116') {
                    return null; // Call not found
                }
                throw error;
            }

            // Enhance with additional details
            const enhancedCall = await this.enhanceCallWithFullDetails(call, organizationId);

            return enhancedCall;

        } catch (error) {
            logError('CallHistoryService', `Error getting call details for ${callId}:`, error);
            throw error;
        }
    }

    /**
     * Fetch ALL records in batches to avoid 1000-row pagination limit
     * @private
     */
    async fetchAllRecordsBatched(query, batchSize = 1000) {
        const allRecords = [];
        let offset = 0;
        let hasMore = true;

        while (hasMore) {
            const { data, error } = await query.range(offset, offset + batchSize - 1);
            
            if (error) throw error;
            
            if (data && data.length > 0) {
                allRecords.push(...data);
                offset += batchSize;
                
                // If we got fewer records than the batch size, we're done
                if (data.length < batchSize) {
                    hasMore = false;
                }
            } else {
                hasMore = false;
            }
        }

        return allRecords;
    }

    /**
     * Get call history statistics for an organization (OPTIMIZED with TRUE database aggregation + caching)
     * Uses SQL aggregation functions (COUNT, AVG, SUM) and batched fetching to avoid 1000-row limits
     * @param {string} organizationId - Organization ID
     * @param {Object} dateRange - Date range for statistics
     * @returns {Promise<Object>} - Call history statistics
     */
    async getCallHistoryStats(organizationId, dateRange = null) {
        try {
            // Generate cache key from parameters
            const cacheKey = this.cache.generateKey(
                'call_stats',
                organizationId,
                dateRange?.start || 'all',
                dateRange?.end || 'all'
            );

            // Check cache first
            const cachedStats = this.cache.get(cacheKey);
            if (cachedStats) {
                logDebug('CallHistoryService', `Returning cached stats for org ${organizationId}`);
                return {
                    ...cachedStats,
                    cached: true,
                    cache_hit: true
                };
            }

            logDebug('CallHistoryService', `Getting call history stats (TRUE DB aggregation) for org ${organizationId}`);

            // Helper function to build base query with proper AND conditions
            const buildBaseQuery = () => {
                let query = this.supabase.from('calls').select('*', { count: 'exact', head: true });
                query = query.eq('organization_id', organizationId);
                if (dateRange?.start) {
                    query = query.gte('created_at', dateRange.start);
                }
                if (dateRange?.end) {
                    query = query.lte('created_at', dateRange.end);
                }
                return query;
            };

            // Execute multiple optimized aggregation queries in parallel
            const [
                totalCount,
                completedCount,
                failedCount,
                transferredCount,
                durationAgg,
                recordingCount,
                transcriptCount,
                campaignSuccessData,
                timeData,
                dispositionData
            ] = await Promise.all([
                // Total calls count
                buildBaseQuery().then(({ count, error }) => {
                    if (error) throw error;
                    return count || 0;
                }),

                // Completed calls count
                buildBaseQuery().eq('status', 'completed').then(({ count, error }) => {
                    if (error) throw error;
                    return count || 0;
                }),

                // Failed calls count (failed, busy, no-answer)
                (async () => {
                    const [failed, busy, noAnswer] = await Promise.all([
                        buildBaseQuery().eq('status', 'failed').then(({ count, error }) => {
                            if (error) throw error;
                            return count || 0;
                        }),
                        buildBaseQuery().eq('status', 'busy').then(({ count, error }) => {
                            if (error) throw error;
                            return count || 0;
                        }),
                        buildBaseQuery().eq('status', 'no-answer').then(({ count, error }) => {
                            if (error) throw error;
                            return count || 0;
                        })
                    ]);
                    return failed + busy + noAnswer;
                })(),

                // Transferred calls count
                buildBaseQuery().eq('transfer_status', 'completed').then(({ count, error }) => {
                    if (error) throw error;
                    return count || 0;
                }),

                // Duration aggregation (for avg and total) - only non-zero durations - BATCHED
                (async () => {
                    let query = this.supabase.from('calls').select('duration');
                    query = query.eq('organization_id', organizationId);
                    if (dateRange?.start) query = query.gte('created_at', dateRange.start);
                    if (dateRange?.end) query = query.lte('created_at', dateRange.end);
                    query = query.gt('duration', 0);
                    
                    const allDurations = await this.fetchAllRecordsBatched(query);
                    
                    const durations = allDurations.map(c => c.duration);
                    const totalDuration = durations.reduce((sum, d) => sum + d, 0);
                    const avgDuration = durations.length > 0 ? totalDuration / durations.length : 0;
                    const medianDuration = this.calculateMedian(durations);
                    
                    return {
                        total: totalDuration,
                        average: avgDuration,
                        median: medianDuration,
                        count: durations.length
                    };
                })(),

                // Calls with recordings count
                buildBaseQuery().not('recording_url', 'is', null).then(({ count, error }) => {
                    if (error) throw error;
                    return count || 0;
                }),

                // Calls with transcripts count
                buildBaseQuery().not('transcript', 'is', null).then(({ count, error }) => {
                    if (error) throw error;
                    return count || 0;
                }),

                // Campaign success data - BATCHED
                (async () => {
                    // Get total count first (no data transfer)
                    let countQuery = this.supabase.from('calls').select('*', { count: 'exact', head: true });
                    countQuery = countQuery.eq('organization_id', organizationId);
                    if (dateRange?.start) countQuery = countQuery.gte('created_at', dateRange.start);
                    if (dateRange?.end) countQuery = countQuery.lte('created_at', dateRange.end);
                    countQuery = countQuery.not('campaign_success', 'is', null);
                    
                    const { count, error: countError } = await countQuery;
                    if (countError) throw countError;
                    
                    // Then fetch all campaign_success values in batches
                    let dataQuery = this.supabase.from('calls').select('campaign_success');
                    dataQuery = dataQuery.eq('organization_id', organizationId);
                    if (dateRange?.start) dataQuery = dataQuery.gte('created_at', dateRange.start);
                    if (dateRange?.end) dataQuery = dataQuery.lte('created_at', dateRange.end);
                    dataQuery = dataQuery.not('campaign_success', 'is', null);
                    
                    const allCampaigns = await this.fetchAllRecordsBatched(dataQuery);
                    const successful = allCampaigns.filter(c => c.campaign_success === true).length;
                    
                    return { total: count || 0, successful };
                })(),

                // Time distribution - BATCHED (fetch all created_at timestamps)
                (async () => {
                    let query = this.supabase.from('calls').select('created_at');
                    query = query.eq('organization_id', organizationId);
                    if (dateRange?.start) query = query.gte('created_at', dateRange.start);
                    if (dateRange?.end) query = query.lte('created_at', dateRange.end);
                    
                    return await this.fetchAllRecordsBatched(query);
                })(),

                // Disposition breakdown - BATCHED
                (async () => {
                    let query = this.supabase.from('calls').select('disposition');
                    query = query.eq('organization_id', organizationId);
                    if (dateRange?.start) query = query.gte('created_at', dateRange.start);
                    if (dateRange?.end) query = query.lte('created_at', dateRange.end);
                    
                    const allDispositions = await this.fetchAllRecordsBatched(query);
                    
                    const dispositions = {};
                    allDispositions.forEach(call => {
                        const disposition = call.disposition || 'unknown';
                        dispositions[disposition] = (dispositions[disposition] || 0) + 1;
                    });
                    
                    return dispositions;
                })()
            ]);

            // Compile stats from aggregated results
            const stats = {
                summary: {
                    total_calls: totalCount,
                    completed_calls: completedCount,
                    failed_calls: failedCount,
                    transferred_calls: transferredCount,
                    completion_rate: totalCount > 0 ? Math.round((completedCount / totalCount) * 100 * 10) / 10 : 0,
                    transfer_rate: completedCount > 0 ? Math.round((transferredCount / completedCount) * 100 * 10) / 10 : 0
                },
                duration_stats: {
                    total_duration_seconds: durationAgg.total,
                    avg_duration_seconds: Math.round(durationAgg.average),
                    median_duration_seconds: Math.round(durationAgg.median),
                    total_duration_formatted: this.formatDuration(durationAgg.total),
                    avg_duration_formatted: this.formatDuration(durationAgg.average)
                },
                data_availability: {
                    calls_with_recordings: recordingCount,
                    calls_with_transcripts: transcriptCount,
                    recording_availability_rate: totalCount > 0 ? Math.round((recordingCount / totalCount) * 100 * 10) / 10 : 0,
                    transcript_availability_rate: totalCount > 0 ? Math.round((transcriptCount / totalCount) * 100 * 10) / 10 : 0
                },
                campaign_stats: {
                    campaign_calls: campaignSuccessData.total,
                    successful_campaign_calls: campaignSuccessData.successful,
                    campaign_success_rate: campaignSuccessData.total > 0 ? Math.round((campaignSuccessData.successful / campaignSuccessData.total) * 100 * 10) / 10 : 0
                },
                time_distribution: {
                    calls_by_day: this.groupCallsByDay(timeData),
                    calls_by_hour: this.groupCallsByHour(timeData)
                },
                dispositions: dispositionData,
                date_range: dateRange,
                generated_at: new Date().toISOString(),
                cached: false,
                cache_hit: false
            };

            // Store in cache with 2-minute TTL
            this.cache.set(cacheKey, stats, this.CACHE_TTL_SECONDS);
            logDebug('CallHistoryService', `Cached stats for org ${organizationId} (TTL: ${this.CACHE_TTL_SECONDS}s)`);

            return stats;

        } catch (error) {
            logError('CallHistoryService', 'Error getting call history stats:', error);
            throw error;
        }
    }

    /**
     * Invalidate call stats cache for an organization
     * Should be called when new calls are created or updated
     * @param {string} organizationId - Organization ID
     */
    invalidateStatsCache(organizationId) {
        const invalidatedCount = this.cache.invalidateByPrefix(`call_stats:${organizationId}`);
        if (invalidatedCount > 0) {
            logDebug('CallHistoryService', `Invalidated ${invalidatedCount} cache entries for org ${organizationId}`);
        }
    }

    /**
     * Get cache statistics (for monitoring)
     * @returns {Object} - Cache statistics
     */
    getCacheStats() {
        return this.cache.getCacheStats();
    }

    /**
     * Search call history with advanced filtering
     * @param {string} organizationId - Organization ID
     * @param {string} searchQuery - Search query
     * @param {Object} options - Search options
     * @returns {Promise<Object>} - Search results
     */
    async searchCallHistory(organizationId, searchQuery, options = {}) {
        try {
            const {
                page = 1,
                pageSize = 25,
                searchFields = ['transcript', 'to_number', 'answered_by', 'transfer_notes', 'campaign_reasoning'],
                startDate,
                endDate,
                exactMatch = false
            } = options;

            logDebug('CallHistoryService', `Searching call history for: "${searchQuery}"`);

            // Build search conditions
            const searchConditions = exactMatch 
                ? searchFields.map(field => `${field}.eq.${searchQuery}`)
                : searchFields.map(field => `${field}.ilike.%${searchQuery}%`);

            let query = this.supabase
                .from('calls')
                .select(`
                    id, call_sid, ultravox_call_id, to_number, duration,
                    created_at, status, answered_by, transfer_status,
                    disposition, recording_url, transcript, transfer_notes,
                    campaign_reasoning, metadata
                `, { count: 'exact' })
                .eq('organization_id', organizationId)
                .or(searchConditions.join(','))
                .order('created_at', { ascending: false });

            if (startDate) {
                query = query.gte('created_at', startDate);
            }
            if (endDate) {
                query = query.lte('created_at', endDate);
            }

            const offset = (page - 1) * pageSize;
            query = query.range(offset, offset + pageSize - 1);

            const { data: calls, error, count } = await query;

            if (error) throw error;

            // Enhance search results with relevance scoring
            const enhancedResults = await Promise.all(
                calls.map(async (call) => {
                    const enhanced = await this.enhanceCallWithSearchDetails(call, searchQuery);
                    return enhanced;
                })
            );

            return {
                results: enhancedResults,
                pagination: {
                    page,
                    pageSize,
                    total: count,
                    totalPages: Math.ceil(count / pageSize)
                },
                search_metadata: {
                    query: searchQuery,
                    fields_searched: searchFields,
                    exact_match: exactMatch,
                    results_found: count
                }
            };

        } catch (error) {
            logError('CallHistoryService', 'Error searching call history:', error);
            throw error;
        }
    }

    /**
     * Get call recording access for a specific call
     * @param {string} callId - Call identifier
     * @param {string} organizationId - Organization ID for security
     * @returns {Promise<Object>} - Recording access information
     */
    async getCallRecording(callId, organizationId) {
        try {
            // Get call details to verify recording exists
            const call = await this.getCallDetails(callId, organizationId);
            
            if (!call) {
                return { success: false, error: 'Call not found' };
            }

            if (!call.recording_url && !call.ultravox_call_id) {
                return { success: false, error: 'No recording available for this call' };
            }

            // Check if this call is from a receptionist with recording access disabled
            const recordingAccessAllowed = await this._checkReceptionistRecordingAccess(call, organizationId);
            if (!recordingAccessAllowed) {
                return { success: false, error: 'Call recording access is disabled for this receptionist' };
            }

            // Use recording service to get signed URL
            const recordingAccess = await this.recordingService.getCallRecording(
                call.ultravox_call_id || call.call_sid,
                organizationId
            );

            if (!recordingAccess) {
                return { success: false, error: 'Recording not accessible' };
            }

            return {
                success: true,
                recording_url: recordingAccess.recordingUrl,
                expires_at: recordingAccess.expiresAt,
                call_details: {
                    id: call.id,
                    call_sid: call.call_sid,
                    duration: call.duration,
                    created_at: call.created_at
                }
            };

        } catch (error) {
            logError('CallHistoryService', `Error getting call recording for ${callId}:`, error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Check if recording access is allowed for a call based on receptionist config
     * @param {Object} call - Call object with metadata
     * @param {string} organizationId - Organization ID
     * @returns {Promise<boolean>} - True if recording access is allowed
     */
    async _checkReceptionistRecordingAccess(call, organizationId) {
        try {
            // Extract agent_id from call metadata (this is the ai_agents.agent_id UUID)
            const agentUuid = call.metadata?.ai_agent_id || call.ai_agent_id;
            
            if (!agentUuid) {
                // No agent associated, allow recording access
                return true;
            }

            // Check if this agent is a receptionist
            // ai_agents table uses 'agent_id' as the UUID column (not 'id' which is serial)
            const { data: agent, error: agentError } = await this.supabase
                .from('ai_agents')
                .select('id, agent_id, agent_type')
                .eq('agent_id', agentUuid)
                .eq('organization_id', organizationId)
                .maybeSingle();

            if (agentError) {
                logWarn('CallHistoryService', `Error looking up agent for recording access check:`, agentError);
                return true;
            }

            if (!agent) {
                // Agent not found, allow access by default
                return true;
            }

            // Only check receptionist configs for receptionist-type agents
            if (agent.agent_type !== 'receptionist') {
                return true;
            }

            // Look up the receptionist config for this agent
            // receptionist_configs.agent_id stores the ai_agents.agent_id (UUID)
            const { data: receptionistConfig, error: configError } = await this.supabase
                .from('receptionist_configs')
                .select('enable_call_recording')
                .eq('agent_id', agent.agent_id)
                .eq('organization_id', organizationId)
                .maybeSingle();

            if (configError) {
                logWarn('CallHistoryService', `Error looking up receptionist config for recording access:`, configError);
                return true;
            }

            if (!receptionistConfig) {
                // Config not found, allow access by default
                return true;
            }

            // Return the enable_call_recording setting (default to true if null)
            return receptionistConfig.enable_call_recording !== false;

        } catch (error) {
            logWarn('CallHistoryService', `Error checking receptionist recording access:`, error);
            // On error, allow access by default
            return true;
        }
    }

    /**
     * Get call transcript for a specific call
     * @param {string} callId - Call identifier
     * @param {string} organizationId - Organization ID for security
     * @returns {Promise<Object>} - Transcript information
     */
    async getCallTranscript(callId, organizationId) {
        try {
            // Get call details first
            const call = await this.getCallDetails(callId, organizationId);
            
            if (!call) {
                return { success: false, error: 'Call not found' };
            }

            // If transcript is stored in database, return it
            if (call.transcript) {
                return {
                    success: true,
                    transcript: call.transcript,
                    source: 'database',
                    call_details: {
                        id: call.id,
                        call_sid: call.call_sid,
                        duration: call.duration,
                        created_at: call.created_at
                    }
                };
            }

            // Fallback to transcript service for Ultravox calls
            if (call.ultravox_call_id) {
                const transcriptData = await this.transcriptService.getCallTranscript(
                    call.ultravox_call_id,
                    organizationId
                );

                if (transcriptData && transcriptData.transcript) {
                    return {
                        success: true,
                        transcript: transcriptData.transcript,
                        summary: transcriptData.summary,
                        source: 'ultravox_api',
                        call_details: {
                            id: call.id,
                            call_sid: call.call_sid,
                            duration: call.duration,
                            created_at: call.created_at
                        }
                    };
                }
            }

            return { success: false, error: 'No transcript available for this call' };

        } catch (error) {
            logError('CallHistoryService', `Error getting call transcript for ${callId}:`, error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get call events/timeline for a specific call
     * @param {string} callId - Call identifier
     * @param {string} organizationId - Organization ID for security
     * @returns {Promise<Object>} - Call events timeline
     */
    async getCallEvents(callId, organizationId) {
        try {
            // Query the call directly without calling getCallDetails to avoid circular dependency
            // (getCallDetails calls enhanceCallWithFullDetails which calls this method)
            const isNumericId = /^\d+$/.test(String(callId));
            let callQuery = this.supabase.from('calls').select('*');
            
            if (isNumericId) {
                callQuery = callQuery.eq('organization_id', organizationId).eq('id', callId);
            } else {
                callQuery = callQuery.or(`and(ultravox_call_id.eq.${callId},organization_id.eq.${organizationId}),and(call_sid.eq.${callId},organization_id.eq.${organizationId})`);
            }
            
            const { data: call, error: callError } = await callQuery.single();
            
            if (callError || !call) {
                return { success: false, error: 'Call not found' };
            }

            // Get call events
            const { data: events, error } = await this.supabase
                .from('call_events')
                .select('*')
                .eq('call_id', call.ultravox_call_id || call.call_sid)
                .order('timestamp', { ascending: true });

            if (error) throw error;

            // Build call timeline from various sources
            const timeline = this.buildCallTimeline(call, events || []);

            return {
                success: true,
                call_id: call.id,
                timeline: timeline,
                total_events: timeline.length
            };

        } catch (error) {
            logError('CallHistoryService', `Error getting call events for ${callId}:`, error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Transform calls with data already fetched via JOINs (optimized, no additional queries)
     * This method replaces enhanceCallsWithDetails for the main getCallHistory endpoint
     * @private
     */
    transformCallsWithJoinedData(calls) {
        return calls.map((call) => {
            // Determine data availability
            const hasRecording = !!(call.recording_url || call.ultravox_call_id);
            const hasTranscript = !!call.transcript;
            const hasPhoneBookUsage = !!call.phone_book_entry_used;
            
            // Extract joined data (already fetched via SQL JOINs)
            const campaignInfo = call.campaigns || null;
            const leadInfo = call.leads || null;
            const phoneBookInfo = call.phone_book_entries || null;

            return {
                // Core call data
                id: call.id,
                call_sid: call.call_sid,
                ultravox_call_id: call.ultravox_call_id,
                to_number: call.to_number,
                duration: call.duration,
                created_at: call.created_at,
                ended_at: call.ended_at,
                status: call.status,
                answered_by: call.answered_by,
                disposition: call.disposition,
                summary: call.summary,
                transcript: call.transcript,
                recording_url: call.recording_url,

                // Transfer information
                transfer_info: {
                    status: call.transfer_status,
                    transferred_at: call.transferred_at,
                    transferred_to: call.transferred_to,
                    transfer_mode: call.transfer_mode,
                    transfer_number: call.transfer_number,
                    transfer_notes: call.transfer_notes
                },

                // Campaign information (from JOIN)
                campaign_info: campaignInfo ? {
                    id: campaignInfo.id,
                    name: campaignInfo.name,
                    status: campaignInfo.status,
                    attempt_number: call.campaign_attempt_number,
                    success: call.campaign_success,
                    confidence: call.campaign_confidence,
                    reasoning: call.campaign_reasoning
                } : null,

                // Lead information (from JOIN)
                lead_info: leadInfo ? {
                    id: leadInfo.id,
                    full_name: leadInfo.full_name,
                    phone_number: leadInfo.phone_number,
                    email_address: leadInfo.email_address
                } : null,

                // Phone book information (from JOIN)
                phone_book_info: phoneBookInfo ? {
                    id: phoneBookInfo.id,
                    name: phoneBookInfo.name,
                    phone_number: phoneBookInfo.phone_number,
                    department: phoneBookInfo.department,
                    search_query: call.phone_book_search_query
                } : null,

                // Data availability flags
                data_availability: {
                    has_recording: hasRecording,
                    has_transcript: hasTranscript,
                    has_phone_book_usage: hasPhoneBookUsage,
                    has_campaign_data: !!call.campaign_id,
                    has_lead_data: !!call.lead_id,
                    has_transfer_data: !!call.transfer_status
                },

                // Formatted metadata
                formatted_duration: this.formatDuration(call.duration),
                call_type: this.determineCallType(call),
                call_outcome: this.determineCallOutcome(call),
                
                // Raw metadata for advanced use
                metadata: call.metadata
            };
        });
    }

    /**
     * Enhance calls with additional details like recording/transcript availability
     * DEPRECATED: Use transformCallsWithJoinedData for better performance
     * This method is kept for backward compatibility with other endpoints
     * @private
     */
    async enhanceCallsWithDetails(calls, organizationId) {
        return Promise.all(calls.map(async (call) => {
            try {
                // Determine data availability
                const hasRecording = !!(call.recording_url || call.ultravox_call_id);
                const hasTranscript = !!call.transcript; // Only true if transcript exists in database
                const hasPhoneBookUsage = !!call.phone_book_entry_used;
                
                // Get related entities info
                let campaignInfo = null;
                let leadInfo = null;
                let phoneBookInfo = null;

                // Get campaign info if present
                if (call.campaign_id) {
                    const { data: campaign } = await this.supabase
                        .from('campaigns')
                        .select('id, name, status')
                        .eq('id', call.campaign_id)
                        .single();
                    campaignInfo = campaign;
                }

                // Get lead info if present
                if (call.lead_id) {
                    const { data: lead } = await this.supabase
                        .from('leads')
                        .select('id, full_name, phone_number, email_address')
                        .eq('id', call.lead_id)
                        .single();
                    leadInfo = lead;
                }

                // Get phone book entry info if used
                if (call.phone_book_entry_used) {
                    const { data: phoneBookEntry } = await this.supabase
                        .from('phone_book_entries')
                        .select('name, phone_number, department')
                        .eq('id', call.phone_book_entry_used)
                        .single();
                    phoneBookInfo = phoneBookEntry;
                }

                return {
                    // Core call data
                    id: call.id,
                    call_sid: call.call_sid,
                    ultravox_call_id: call.ultravox_call_id,
                    to_number: call.to_number,
                    duration: call.duration,
                    created_at: call.created_at,
                    ended_at: call.ended_at,
                    status: call.status,
                    answered_by: call.answered_by,
                    disposition: call.disposition,
                    summary: call.summary,
                    transcript: call.transcript,
                    recording_url: call.recording_url,

                    // Transfer information
                    transfer_info: {
                        status: call.transfer_status,
                        transferred_at: call.transferred_at,
                        transferred_to: call.transferred_to,
                        transfer_mode: call.transfer_mode,
                        transfer_number: call.transfer_number,
                        transfer_notes: call.transfer_notes
                    },

                    // Campaign information
                    campaign_info: campaignInfo ? {
                        id: campaignInfo.id,
                        name: campaignInfo.name,
                        status: campaignInfo.status,
                        attempt_number: call.campaign_attempt_number,
                        success: call.campaign_success,
                        confidence: call.campaign_confidence,
                        reasoning: call.campaign_reasoning
                    } : null,

                    // Lead information
                    lead_info: leadInfo ? {
                        id: leadInfo.id,
                        full_name: leadInfo.full_name,
                        phone_number: leadInfo.phone_number,
                        email_address: leadInfo.email_address
                    } : null,

                    // Phone book information
                    phone_book_info: phoneBookInfo ? {
                        ...phoneBookInfo,
                        search_query: call.phone_book_search_query
                    } : null,

                    // Data availability flags
                    data_availability: {
                        has_recording: hasRecording,
                        has_transcript: hasTranscript,
                        has_phone_book_usage: hasPhoneBookUsage,
                        has_campaign_data: !!call.campaign_id,
                        has_lead_data: !!call.lead_id,
                        has_transfer_data: !!call.transfer_status
                    },

                    // Formatted metadata
                    formatted_duration: this.formatDuration(call.duration),
                    call_type: this.determineCallType(call),
                    call_outcome: this.determineCallOutcome(call),
                    
                    // Raw metadata for advanced use
                    metadata: call.metadata
                };

            } catch (callError) {
                logWarn('CallHistoryService', `Error enhancing call ${call.id}:`, callError);
                // Return basic call data if enhancement fails
                return {
                    ...call,
                    data_availability: {
                        has_recording: !!call.recording_url,
                        has_transcript: !!call.transcript,
                        has_phone_book_usage: !!call.phone_book_entry_used,
                        has_campaign_data: !!call.campaign_id,
                        has_lead_data: !!call.lead_id,
                        has_transfer_data: !!call.transfer_status
                    },
                    formatted_duration: this.formatDuration(call.duration),
                    call_type: this.determineCallType(call),
                    call_outcome: this.determineCallOutcome(call),
                    enhancement_error: 'Partial data only'
                };
            }
        }));
    }

    /**
     * Enhance a single call with full details including recording/transcript access
     * @private
     */
    async enhanceCallWithFullDetails(call, organizationId) {
        const enhanced = (await this.enhanceCallsWithDetails([call], organizationId))[0];

        // Add recording access if available
        if (enhanced.data_availability.has_recording) {
            try {
                const recordingAccess = await this.recordingService.getCallRecording(
                    call.ultravox_call_id || call.call_sid,
                    organizationId
                );
                enhanced.recording_access = recordingAccess || null;
            } catch (recordingError) {
                logWarn('CallHistoryService', `Could not get recording access for call ${call.id}:`, recordingError);
                enhanced.recording_access = null;
            }
        }

        // Add full transcript if available
        if (enhanced.data_availability.has_transcript) {
            if (call.transcript) {
                enhanced.full_transcript = {
                    content: call.transcript,
                    source: 'database',
                    length: call.transcript.length
                };
            } else if (call.ultravox_call_id) {
                try {
                    // Add timeout to prevent hanging on transcript fetch (max 5 seconds)
                    const transcriptPromise = this.transcriptService.getCallTranscript(
                        call.ultravox_call_id,
                        organizationId
                    );
                    const timeoutPromise = new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('Transcript fetch timeout')), 5000)
                    );
                    
                    const transcriptData = await Promise.race([transcriptPromise, timeoutPromise]);
                    if (transcriptData && transcriptData.transcript) {
                        enhanced.full_transcript = {
                            content: transcriptData.transcript,
                            summary: transcriptData.summary,
                            source: 'ultravox_api',
                            length: transcriptData.transcript.length
                        };
                    }
                } catch (transcriptError) {
                    logWarn('CallHistoryService', `Could not get transcript for call ${call.id}:`, transcriptError.message || transcriptError);
                    // Set transcript as unavailable instead of hanging
                    enhanced.full_transcript = null;
                }
            }
        }

        // Add call events timeline
        try {
            const eventsResult = await this.getCallEvents(call.id, organizationId);
            enhanced.timeline = eventsResult.success ? eventsResult.timeline : [];
        } catch (eventsError) {
            logWarn('CallHistoryService', `Could not get events for call ${call.id}:`, eventsError);
            enhanced.timeline = [];
        }

        return enhanced;
    }

    /**
     * Enhance call for search results with relevant snippets
     * @private
     */
    async enhanceCallWithSearchDetails(call, searchQuery) {
        const enhanced = {
            ...call,
            data_availability: {
                has_recording: !!call.recording_url,
                has_transcript: !!call.transcript,
                has_phone_book_usage: !!call.phone_book_entry_used,
                has_campaign_data: !!call.campaign_id,
                has_lead_data: !!call.lead_id,
                has_transfer_data: !!call.transfer_status
            },
            formatted_duration: this.formatDuration(call.duration),
            call_type: this.determineCallType(call),
            call_outcome: this.determineCallOutcome(call)
        };

        // Add search relevance information
        const searchRelevance = this.calculateSearchRelevance(call, searchQuery);
        enhanced.search_relevance = searchRelevance;

        // Add relevant snippets from transcript if available
        if (call.transcript && searchQuery) {
            enhanced.transcript_snippet = this.extractRelevantSnippet(call.transcript, searchQuery);
        }

        return enhanced;
    }

    /**
     * Build call timeline from call data and events
     * @private
     */
    buildCallTimeline(call, events) {
        const timeline = [];

        // Add call start event
        timeline.push({
            timestamp: call.created_at,
            event_type: 'call_started',
            description: `Call initiated to ${call.to_number}`,
            data: {
                to_number: call.to_number,
                call_sid: call.call_sid,
                ultravox_call_id: call.ultravox_call_id
            }
        });

        // Add answer event if call was answered
        if (call.answered_by && call.answered_by !== 'machine') {
            timeline.push({
                timestamp: call.created_at, // Would be better with actual answer timestamp
                event_type: 'call_answered',
                description: `Call answered by ${call.answered_by}`,
                data: { answered_by: call.answered_by }
            });
        }

        // Add phone book usage if applicable
        if (call.phone_book_entry_used) {
            timeline.push({
                timestamp: call.created_at, // Approximate timestamp
                event_type: 'phone_book_used',
                description: `Phone book entry used: ${call.phone_book_search_query || 'Unknown query'}`,
                data: {
                    entry_id: call.phone_book_entry_used,
                    search_query: call.phone_book_search_query
                }
            });
        }

        // Add transfer events
        if (call.transfer_status && call.transferred_at) {
            timeline.push({
                timestamp: call.transferred_at,
                event_type: 'call_transferred',
                description: `Call transferred (${call.transfer_mode || 'unknown mode'})`,
                data: {
                    transfer_status: call.transfer_status,
                    transfer_mode: call.transfer_mode,
                    transfer_number: call.transfer_number,
                    transfer_notes: call.transfer_notes
                }
            });
        }

        // Add campaign analysis if available
        if (call.campaign_success !== null && call.analyzed_at) {
            timeline.push({
                timestamp: call.analyzed_at,
                event_type: 'campaign_analyzed',
                description: `Campaign analysis: ${call.campaign_success ? 'Success' : 'Not successful'}`,
                data: {
                    success: call.campaign_success,
                    confidence: call.campaign_confidence,
                    reasoning: call.campaign_reasoning
                }
            });
        }

        // Add call events from call_events table
        events.forEach(event => {
            timeline.push({
                timestamp: event.timestamp,
                event_type: event.event_type,
                description: this.formatEventDescription(event),
                data: event.event_data
            });
        });

        // Add call end event
        if (call.ended_at) {
            timeline.push({
                timestamp: call.ended_at,
                event_type: 'call_ended',
                description: `Call ended with status: ${call.status}`,
                data: {
                    status: call.status,
                    disposition: call.disposition,
                    duration: call.duration
                }
            });
        }

        // Sort timeline by timestamp
        return timeline.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    }

    /**
     * Calculate comprehensive call history statistics
     * @private
     */
    calculateCallHistoryStats(calls) {
        const totalCalls = calls.length;
        const completedCalls = calls.filter(c => c.status === 'completed');
        const failedCalls = calls.filter(c => c.status === 'failed' || c.status === 'busy' || c.status === 'no-answer');
        const transferredCalls = calls.filter(c => c.transfer_status === 'completed');
        const recordedCalls = calls.filter(c => c.recording_url);
        const transcribedCalls = calls.filter(c => c.transcript);
        const campaignCalls = calls.filter(c => c.campaign_success !== null);
        const successfulCampaignCalls = campaignCalls.filter(c => c.campaign_success);

        // Duration statistics
        const durations = calls.filter(c => c.duration > 0).map(c => c.duration);
        const totalDuration = durations.reduce((sum, d) => sum + d, 0);
        const avgDuration = durations.length > 0 ? totalDuration / durations.length : 0;
        const medianDuration = this.calculateMedian(durations);

        // Time distribution
        const callsByDay = this.groupCallsByDay(calls);
        const callsByHour = this.groupCallsByHour(calls);

        // Disposition analysis
        const dispositions = {};
        calls.forEach(call => {
            const disposition = call.disposition || 'unknown';
            dispositions[disposition] = (dispositions[disposition] || 0) + 1;
        });

        return {
            summary: {
                total_calls: totalCalls,
                completed_calls: completedCalls.length,
                failed_calls: failedCalls.length,
                transferred_calls: transferredCalls.length,
                completion_rate: totalCalls > 0 ? Math.round((completedCalls.length / totalCalls) * 100 * 10) / 10 : 0,
                transfer_rate: completedCalls.length > 0 ? Math.round((transferredCalls.length / completedCalls.length) * 100 * 10) / 10 : 0
            },
            duration_stats: {
                total_duration_seconds: totalDuration,
                avg_duration_seconds: Math.round(avgDuration),
                median_duration_seconds: Math.round(medianDuration),
                total_duration_formatted: this.formatDuration(totalDuration),
                avg_duration_formatted: this.formatDuration(avgDuration)
            },
            data_availability: {
                calls_with_recordings: recordedCalls.length,
                calls_with_transcripts: transcribedCalls.length,
                recording_availability_rate: totalCalls > 0 ? Math.round((recordedCalls.length / totalCalls) * 100 * 10) / 10 : 0,
                transcript_availability_rate: totalCalls > 0 ? Math.round((transcribedCalls.length / totalCalls) * 100 * 10) / 10 : 0
            },
            campaign_stats: {
                campaign_calls: campaignCalls.length,
                successful_campaign_calls: successfulCampaignCalls.length,
                campaign_success_rate: campaignCalls.length > 0 ? Math.round((successfulCampaignCalls.length / campaignCalls.length) * 100 * 10) / 10 : 0
            },
            time_distribution: {
                calls_by_day: callsByDay,
                calls_by_hour: callsByHour,
                peak_hours: this.identifyPeakHours(callsByHour),
                busiest_day: this.findBusiestDay(callsByDay)
            },
            dispositions: dispositions
        };
    }

    /**
     * Calculate search relevance for a call
     * @private
     */
    calculateSearchRelevance(call, searchQuery) {
        const searchTerms = searchQuery.toLowerCase().split(' ');
        let relevanceScore = 0;
        const matchedFields = [];

        // Check each searchable field
        const searchableFields = {
            transcript: call.transcript,
            to_number: call.to_number,
            answered_by: call.answered_by,
            transfer_notes: call.transfer_notes,
            campaign_reasoning: call.campaign_reasoning
        };

        for (const [field, value] of Object.entries(searchableFields)) {
            if (value) {
                const fieldValue = value.toString().toLowerCase();
                for (const term of searchTerms) {
                    if (fieldValue.includes(term)) {
                        relevanceScore += this.getFieldWeight(field);
                        if (!matchedFields.includes(field)) {
                            matchedFields.push(field);
                        }
                    }
                }
            }
        }

        return {
            score: relevanceScore,
            matched_fields: matchedFields,
            total_matches: searchTerms.reduce((count, term) => {
                return count + Object.values(searchableFields).filter(value => 
                    value && value.toString().toLowerCase().includes(term)
                ).length;
            }, 0)
        };
    }

    /**
     * Extract relevant snippet from text for search results
     * @private
     */
    extractRelevantSnippet(text, searchQuery, maxLength = 200) {
        if (!text || !searchQuery) return '';

        const searchTerms = searchQuery.toLowerCase().split(' ');
        const textLower = text.toLowerCase();
        
        // Find first occurrence of any search term
        let earliestIndex = text.length;
        for (const term of searchTerms) {
            const index = textLower.indexOf(term);
            if (index !== -1 && index < earliestIndex) {
                earliestIndex = index;
            }
        }

        if (earliestIndex === text.length) {
            // No match found, return beginning
            return text.substring(0, maxLength) + (text.length > maxLength ? '...' : '');
        }

        // Extract snippet around the match
        const start = Math.max(0, earliestIndex - 50);
        const end = Math.min(text.length, earliestIndex + maxLength - 50);
        const snippet = text.substring(start, end);

        return (start > 0 ? '...' : '') + snippet + (end < text.length ? '...' : '');
    }

    // Utility methods
    formatDuration(seconds) {
        if (!seconds || seconds < 0) return '0:00';
        if (seconds < 60) return `0:${seconds.toString().padStart(2, '0')}`;
        
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        
        if (minutes < 60) {
            return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
        }
        
        const hours = Math.floor(minutes / 60);
        const remainingMinutes = minutes % 60;
        return `${hours}:${remainingMinutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    }

    determineCallType(call) {
        if (call.campaign_id) return 'campaign';
        if (call.ultravox_call_id) return 'ai_agent';
        if (call.transfer_status) return 'transferred';
        return 'standard';
    }

    determineCallOutcome(call) {
        if (call.status === 'completed') {
            if (call.transfer_status === 'completed') return 'transferred';
            if (call.campaign_success) return 'campaign_success';
            if (call.duration > 60) return 'conversation';
            return 'completed';
        }
        if (call.status === 'failed') return 'failed';
        if (call.status === 'busy') return 'busy';
        if (call.status === 'no-answer') return 'no_answer';
        return 'unknown';
    }

    getFieldWeight(field) {
        const weights = {
            transcript: 5,
            campaign_reasoning: 4,
            transfer_notes: 3,
            answered_by: 2,
            to_number: 1
        };
        return weights[field] || 1;
    }

    formatEventDescription(event) {
        const descriptions = {
            'call_started': 'Call initiated',
            'call_answered': 'Call answered',
            'call_ended': 'Call ended',
            'transfer_initiated': 'Transfer initiated',
            'transfer_completed': 'Transfer completed',
            'recording_started': 'Recording started',
            'recording_stopped': 'Recording stopped'
        };
        return descriptions[event.event_type] || `Event: ${event.event_type}`;
    }

    groupCallsByDay(calls) {
        const dayGroups = {};
        calls.forEach(call => {
            const date = new Date(call.created_at).toISOString().split('T')[0];
            if (!dayGroups[date]) {
                dayGroups[date] = { date, total_calls: 0, successful_calls: 0 };
            }
            dayGroups[date].total_calls++;
            if (call.status === 'completed' && call.duration > 30) {
                dayGroups[date].successful_calls++;
            }
        });
        return Object.values(dayGroups).sort((a, b) => new Date(a.date) - new Date(b.date));
    }

    groupCallsByHour(calls) {
        const hourGroups = {};
        calls.forEach(call => {
            const hour = new Date(call.created_at).getHours();
            if (!hourGroups[hour]) {
                hourGroups[hour] = { hour, total_calls: 0, successful_calls: 0 };
            }
            hourGroups[hour].total_calls++;
            if (call.status === 'completed' && call.duration > 30) {
                hourGroups[hour].successful_calls++;
            }
        });
        return Object.values(hourGroups).sort((a, b) => a.hour - b.hour);
    }

    identifyPeakHours(hourlyData) {
        if (hourlyData.length === 0) return [];
        const maxCalls = Math.max(...hourlyData.map(h => h.total_calls));
        return hourlyData.filter(h => h.total_calls === maxCalls).map(h => h.hour);
    }

    findBusiestDay(dailyData) {
        if (dailyData.length === 0) return null;
        return dailyData.reduce((max, day) => 
            day.total_calls > max.total_calls ? day : max
        );
    }

    calculateMedian(values) {
        if (values.length === 0) return 0;
        const sorted = [...values].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }
}

export default CallHistoryService;