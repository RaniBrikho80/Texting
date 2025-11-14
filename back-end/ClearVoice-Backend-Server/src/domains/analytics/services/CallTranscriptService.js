import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import { getUltravoxCallDetails } from '../../telephony/services/ultravox.js';

class CallTranscriptService {
    constructor() {
        try {
            this.supabase = createClient(
                process.env.SUPABASE_URL || 'https://dummy.supabase.co',
                process.env.SUPABASE_SERVICE_ROLE_KEY || 'dummy-key',
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } catch (error) {
            console.warn('CallTranscriptService: Failed to create Supabase client:', error.message);
            this.supabase = null;
        }
    }

    /**
     * Get transcript for a specific call
     * @param {string} callId - Either the database call ID or ultravox_call_id
     * @param {string} organizationId - Organization ID for security
     * @returns {Promise<Object>} - Transcript data
     */
    async getCallTranscript(callId, organizationId) {
        try {
            logDebug('CallTranscriptService', `Getting transcript for call ${callId}`);

            if (!this.supabase) {
                logWarn('CallTranscriptService', 'Supabase client not available - returning mock data for testing');
                return {
                    call_id: callId,
                    ultravox_call_id: 'mock-ultravox-id',
                    transcript: 'Mock transcript for testing purposes',
                    summary: 'Mock call summary',
                    has_transcript: true,
                    transcript_length: 35
                };
            }

            // Get the call record with transcript from database
            // Build query based on callId type (numeric ID vs UUID string)
            const isNumericId = /^\d+$/.test(String(callId));
            let query = this.supabase
                .from('calls')
                .select('id, ultravox_call_id, created_at, duration, to_number, status, organization_id, transcript, call_sid');
            
            if (isNumericId) {
                // Numeric ID: check id field
                query = query
                    .eq('organization_id', organizationId)
                    .eq('id', callId);
            } else {
                // UUID/string ID: check ultravox_call_id and call_sid only (not numeric id field)
                query = query.or(`and(ultravox_call_id.eq.${callId},organization_id.eq.${organizationId}),and(call_sid.eq.${callId},organization_id.eq.${organizationId})`);
            }
            
            const { data: callRecord, error: callError } = await query.single();

            if (callError || !callRecord) {
                logWarn('CallTranscriptService', `Call not found or access denied: ${callId}`);
                return null;
            }

            // Check if transcript is stored in database (primary source)
            if (callRecord.transcript) {
                logDebug('CallTranscriptService', `Found transcript in database for call ${callId}`);
                return {
                    call_id: callRecord.id,
                    ultravox_call_id: callRecord.ultravox_call_id,
                    call_metadata: {
                        created_at: callRecord.created_at,
                        duration: callRecord.duration,
                        to_number: callRecord.to_number,
                        status: callRecord.status,
                        call_sid: callRecord.call_sid
                    },
                    transcript: callRecord.transcript,
                    summary: null, // Summary will be generated from transcript if needed
                    has_transcript: true,
                    transcript_length: callRecord.transcript.length,
                    source: 'database'
                };
            }

            // Fallback: If no transcript in database but we have Ultravox call ID, try API
            if (callRecord.ultravox_call_id) {
                logWarn('CallTranscriptService', `No transcript in database for call ${callId}, attempting Ultravox API fallback`);
                
                try {
                    const ultravoxDetails = await getUltravoxCallDetails(callRecord.ultravox_call_id, organizationId);
                    
                    if (ultravoxDetails && (ultravoxDetails.summary || ultravoxDetails.shortSummary)) {
                        const transcript = ultravoxDetails.summary || ultravoxDetails.shortSummary || null;
                        
                        logInfo('CallTranscriptService', `Retrieved transcript from Ultravox API for call ${callId} as fallback`);
                        
                        return {
                            call_id: callRecord.id,
                            ultravox_call_id: callRecord.ultravox_call_id,
                            call_metadata: {
                                created_at: callRecord.created_at,
                                duration: callRecord.duration,
                                to_number: callRecord.to_number,
                                status: callRecord.status,
                                call_sid: callRecord.call_sid
                            },
                            transcript: transcript,
                            summary: ultravoxDetails.summary || null,
                            has_transcript: !!transcript,
                            transcript_length: transcript ? transcript.length : 0,
                            source: 'ultravox_api_fallback'
                        };
                    }
                } catch (apiError) {
                    logWarn('CallTranscriptService', `Ultravox API fallback failed for call ${callId}:`, apiError);
                }
            }

            // No transcript available from either source
            logWarn('CallTranscriptService', `No transcript available for call ${callId} from database or API`);
            return {
                call_id: callRecord.id,
                ultravox_call_id: callRecord.ultravox_call_id,
                call_metadata: {
                    created_at: callRecord.created_at,
                    duration: callRecord.duration,
                    to_number: callRecord.to_number,
                    status: callRecord.status,
                    call_sid: callRecord.call_sid
                },
                transcript: null,
                summary: null,
                has_transcript: false,
                transcript_length: 0,
                error: 'No transcript available'
            };

        } catch (error) {
            logError('CallTranscriptService', `Error getting transcript for call ${callId}:`, error);
            throw error;
        }
    }

    /**
     * Get transcripts for multiple calls with pagination
     * @param {string} organizationId - Organization ID
     * @param {Object} options - Query options
     * @returns {Promise<Object>} - Paginated transcript data
     */
    async getCallTranscripts(organizationId, options = {}) {
        try {
            const {
                page = 1,
                pageSize = 20,
                startDate,
                endDate,
                agentId,
                campaignId,
                includeTranscriptContent = false
            } = options;

            const offset = (page - 1) * pageSize;

            logDebug('CallTranscriptService', `Getting transcripts for org ${organizationId}`, options);

            if (!this.supabase) {
                logWarn('CallTranscriptService', 'Supabase client not available - returning mock data for testing');
                return {
                    calls: [
                        {
                            call_id: 'mock-call-1',
                            ultravox_call_id: 'mock-ultravox-1',
                            created_at: new Date().toISOString(),
                            duration: 120,
                            to_number: '+15551234567',
                            status: 'completed',
                            has_transcript: true
                        }
                    ],
                    pagination: {
                        page,
                        pageSize,
                        total: 1,
                        totalPages: 1
                    }
                };
            }

            // Build query for calls with transcripts (prioritize database-stored transcripts)
            const selectFields = includeTranscriptContent
                ? `id, ultravox_call_id, created_at, duration, to_number, status, call_sid,
                   answered_by, transfer_status, campaign_id, disposition,
                   campaign_success, campaign_confidence, transcript`
                : `id, ultravox_call_id, created_at, duration, to_number, status, call_sid,
                   answered_by, transfer_status, campaign_id, disposition,
                   campaign_success, campaign_confidence`;

            let query = this.supabase
                .from('calls')
                .select(selectFields, { count: 'exact' })
                .eq('organization_id', organizationId)
                .or('transcript.not.is.null,ultravox_call_id.not.is.null') // Calls with either database transcript or Ultravox ID
                .order('created_at', { ascending: false })
                .range(offset, offset + pageSize - 1);

            // Apply filters
            if (startDate) {
                query = query.gte('created_at', startDate);
            }
            if (endDate) {
                query = query.lte('created_at', endDate);
            }
            if (agentId) {
                // This would need to be implemented based on how agents are linked to calls
                logWarn('CallTranscriptService', 'Agent filtering not yet implemented');
            }
            if (campaignId) {
                query = query.eq('campaign_id', campaignId);
            }

            const { data: calls, error, count } = await query;

            if (error) {
                logError('CallTranscriptService', 'Error fetching calls:', error);
                throw error;
            }

            // If not including transcript content, return just call metadata
            if (!includeTranscriptContent) {
                return {
                    calls: calls.map(call => ({
                        call_id: call.id,
                        ultravox_call_id: call.ultravox_call_id,
                        created_at: call.created_at,
                        duration: call.duration,
                        to_number: call.to_number,
                        status: call.status,
                        answered_by: call.answered_by,
                        transfer_status: call.transfer_status,
                        campaign_id: call.campaign_id,
                        disposition: call.disposition,
                        call_sid: call.call_sid,
                        has_transcript: !!(call.transcript || call.ultravox_call_id),
                        transcript_source: call.transcript ? 'database' : 'api_available'
                    })),
                    pagination: {
                        page,
                        pageSize,
                        total: count,
                        totalPages: Math.ceil(count / pageSize)
                    }
                };
            }

            // Process calls with transcript content
            const callsWithTranscripts = await Promise.all(calls.map(async (call) => {
                try {
                    let transcript = null;
                    let summary = null;
                    let transcriptSource = 'none';

                    // Primary: Use database-stored transcript
                    if (call.transcript) {
                        transcript = call.transcript;
                        transcriptSource = 'database';
                        logDebug('CallTranscriptService', `Using database transcript for call ${call.id}`);
                    }
                    // Fallback: Try to get from Ultravox API if no database transcript
                    else if (call.ultravox_call_id) {
                        try {
                            const transcriptData = await this.getCallTranscript(call.ultravox_call_id, organizationId);
                            if (transcriptData?.transcript) {
                                transcript = transcriptData.transcript;
                                summary = transcriptData.summary;
                                transcriptSource = 'ultravox_api_fallback';
                                logDebug('CallTranscriptService', `Using Ultravox API fallback for call ${call.id}`);
                            }
                        } catch (apiError) {
                            logWarn('CallTranscriptService', `API fallback failed for call ${call.ultravox_call_id}:`, apiError);
                        }
                    }

                    return {
                        call_id: call.id,
                        ultravox_call_id: call.ultravox_call_id,
                        created_at: call.created_at,
                        duration: call.duration,
                        to_number: call.to_number,
                        status: call.status,
                        answered_by: call.answered_by,
                        transfer_status: call.transfer_status,
                        campaign_id: call.campaign_id,
                        disposition: call.disposition,
                        call_sid: call.call_sid,
                        transcript: transcript,
                        summary: summary,
                        has_transcript: !!transcript,
                        transcript_length: transcript ? transcript.length : 0,
                        transcript_source: transcriptSource
                    };
                } catch (error) {
                    logWarn('CallTranscriptService', `Failed to process transcript for call ${call.id}:`, error);
                    return {
                        call_id: call.id,
                        ultravox_call_id: call.ultravox_call_id,
                        created_at: call.created_at,
                        duration: call.duration,
                        to_number: call.to_number,
                        status: call.status,
                        answered_by: call.answered_by,
                        transfer_status: call.transfer_status,
                        campaign_id: call.campaign_id,
                        disposition: call.disposition,
                        call_sid: call.call_sid,
                        transcript: null,
                        summary: null,
                        has_transcript: false,
                        transcript_length: 0,
                        transcript_source: 'error',
                        error: 'Failed to fetch transcript'
                    };
                }
            }));

            return {
                calls: callsWithTranscripts,
                pagination: {
                    page,
                    pageSize,
                    total: count,
                    totalPages: Math.ceil(count / pageSize)
                }
            };

        } catch (error) {
            logError('CallTranscriptService', `Error getting call transcripts:`, error);
            throw error;
        }
    }

    /**
     * Get transcript analytics for an organization
     * @param {string} organizationId - Organization ID
     * @param {Object} dateRange - Date range object with start and end
     * @returns {Promise<Object>} - Transcript analytics data
     */
    async getTranscriptAnalytics(organizationId, dateRange) {
        try {
            logDebug('CallTranscriptService', `Getting transcript analytics for org ${organizationId}`);

            // Get calls with transcripts in date range
            const { data: calls, error } = await this.supabase
                .from('calls')
                .select(`
                    id, ultravox_call_id, created_at, duration, status,
                    answered_by, transfer_status, campaign_id, disposition,
                    campaign_success, campaign_confidence
                `)
                .eq('organization_id', organizationId)
                .not('ultravox_call_id', 'is', null)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end)
                .order('created_at', { ascending: false });

            if (error) {
                throw error;
            }

            const totalCalls = calls.length;
            const callsWithTranscripts = calls.filter(c => c.ultravox_call_id);

            // Calculate basic transcript availability metrics
            const transcriptAvailabilityRate = totalCalls > 0 ? (callsWithTranscripts.length / totalCalls) * 100 : 0;

            // Group by time periods
            const transcriptsByDay = this.groupTranscriptsByDay(callsWithTranscripts);
            const transcriptsByHour = this.groupTranscriptsByHour(callsWithTranscripts);

            // Calculate duration-based metrics
            const avgDuration = callsWithTranscripts.length > 0
                ? callsWithTranscripts.reduce((sum, call) => sum + (call.duration || 0), 0) / callsWithTranscripts.length
                : 0;

            // Campaign transcript metrics
            const campaignTranscripts = callsWithTranscripts.filter(c => c.campaign_id);
            const successfulCampaignTranscripts = campaignTranscripts.filter(c => c.campaign_success === true);

            return {
                summary: {
                    total_calls_with_transcripts: callsWithTranscripts.length,
                    transcript_availability_rate: Math.round(transcriptAvailabilityRate * 10) / 10,
                    avg_call_duration: Math.round(avgDuration),
                    campaign_calls_with_transcripts: campaignTranscripts.length,
                    successful_campaign_transcripts: successfulCampaignTranscripts.length
                },
                distribution: {
                    by_day: transcriptsByDay,
                    by_hour: transcriptsByHour
                },
                campaign_metrics: {
                    total_campaign_transcripts: campaignTranscripts.length,
                    successful_campaign_transcripts: successfulCampaignTranscripts.length,
                    campaign_success_rate: campaignTranscripts.length > 0 
                        ? Math.round((successfulCampaignTranscripts.length / campaignTranscripts.length) * 100 * 10) / 10 
                        : 0
                },
                quality_indicators: {
                    calls_with_analysis: callsWithTranscripts.filter(c => c.campaign_confidence !== null).length,
                    avg_confidence_score: this.calculateAvgConfidence(callsWithTranscripts),
                    disposition_breakdown: this.analyzeDispositions(callsWithTranscripts)
                }
            };

        } catch (error) {
            logError('CallTranscriptService', `Error getting transcript analytics:`, error);
            throw error;
        }
    }

    /**
     * Search transcripts by content
     * @param {string} organizationId - Organization ID
     * @param {string} searchQuery - Search query
     * @param {Object} options - Search options
     * @returns {Promise<Object>} - Search results
     */
    async searchTranscripts(organizationId, searchQuery, options = {}) {
        try {
            const {
                page = 1,
                pageSize = 20,
                startDate,
                endDate,
                minDuration = 30 // Minimum call duration for meaningful transcripts
            } = options;

            const searchStartTime = Date.now();
            logDebug('CallTranscriptService', `Searching transcripts for: "${searchQuery}"`);

            if (!this.supabase) {
                return { results: [], pagination: { page, pageSize, total: 0, totalPages: 0 }, search_metadata: {} };
            }

            // Use PostgreSQL full-text search for better performance
            // Search both database-stored transcripts and fall back to API calls if needed
            let query = this.supabase
                .from('calls')
                .select(`
                    id, ultravox_call_id, created_at, duration, to_number, status, call_sid,
                    answered_by, transfer_status, campaign_id, disposition, transcript
                `, { count: 'exact' })
                .eq('organization_id', organizationId)
                .gte('duration', minDuration)
                .order('created_at', { ascending: false });

            // Use full-text search on database transcripts where available
            if (searchQuery.trim()) {
                // Use to_tsvector and plainto_tsquery for full-text search on transcript column
                query = query.or(`transcript.fts.${searchQuery},transcript.ilike.%${searchQuery}%`);
            }

            // Apply date filters
            if (startDate) {
                query = query.gte('created_at', startDate);
            }
            if (endDate) {
                query = query.lte('created_at', endDate);
            }

            const { data: calls, error, count } = await query;

            if (error) {
                logError('CallTranscriptService', 'Error searching call transcripts:', error);
                throw error;
            }

            // Process results
            const matchingCalls = [];

            for (const call of calls) {
                try {
                    let transcript = null;
                    let transcriptSource = 'none';

                    // Primary: Use database transcript if available
                    if (call.transcript) {
                        transcript = call.transcript;
                        transcriptSource = 'database';
                    }
                    // Fallback: Try Ultravox API for calls without database transcript
                    else if (call.ultravox_call_id) {
                        try {
                            const transcriptData = await this.getCallTranscript(call.ultravox_call_id, organizationId);
                            if (transcriptData?.transcript) {
                                transcript = transcriptData.transcript;
                                transcriptSource = 'ultravox_api_fallback';
                            }
                        } catch (apiError) {
                            logWarn('CallTranscriptService', `API fallback failed for search in call ${call.ultravox_call_id}:`, apiError);
                        }
                    }

                    // Check if transcript matches search query (for API fallback results)
                    if (transcript) {
                        const transcriptLower = transcript.toLowerCase();
                        const queryLower = searchQuery.toLowerCase();
                        
                        // For database results, they're already filtered by the query
                        // For API fallback results, we need to check manually
                        const hasMatch = transcriptSource === 'database' ||
                                       transcriptLower.includes(queryLower) ||
                                       searchQuery.split(' ').some(term => transcriptLower.includes(term.toLowerCase()));

                        if (hasMatch) {
                            // Extract relevant snippet
                            const snippet = this.extractTranscriptSnippet(transcript, searchQuery);
                            
                            matchingCalls.push({
                                call_id: call.id,
                                ultravox_call_id: call.ultravox_call_id,
                                created_at: call.created_at,
                                duration: call.duration,
                                to_number: call.to_number,
                                status: call.status,
                                answered_by: call.answered_by,
                                call_sid: call.call_sid,
                                transcript_snippet: snippet,
                                transcript_source: transcriptSource,
                                relevance_score: this.calculateRelevanceScore(transcript, searchQuery),
                                has_full_transcript: true
                            });
                        }
                    }
                } catch (transcriptError) {
                    logWarn('CallTranscriptService', `Failed to process transcript for search in call ${call.id}:`, transcriptError);
                    // Continue with other calls
                }
            }

            // Sort by relevance score and created_at
            matchingCalls.sort((a, b) => {
                // First sort by relevance score
                if (b.relevance_score !== a.relevance_score) {
                    return b.relevance_score - a.relevance_score;
                }
                // Then by date (newest first)
                return new Date(b.created_at) - new Date(a.created_at);
            });

            // Apply pagination to results
            const offset = (page - 1) * pageSize;
            const paginatedResults = matchingCalls.slice(offset, offset + pageSize);

            return {
                results: paginatedResults,
                pagination: {
                    page,
                    pageSize,
                    total: matchingCalls.length,
                    totalPages: Math.ceil(matchingCalls.length / pageSize)
                },
                search_metadata: {
                    query: searchQuery,
                    calls_searched: calls.length,
                    matches_found: matchingCalls.length,
                    search_duration_ms: Date.now() - searchStartTime,
                    database_matches: matchingCalls.filter(c => c.transcript_source === 'database').length,
                    api_fallback_matches: matchingCalls.filter(c => c.transcript_source === 'ultravox_api_fallback').length
                }
            };

        } catch (error) {
            logError('CallTranscriptService', `Error searching transcripts:`, error);
            throw error;
        }
    }

    /**
     * Get transcript analytics for a specific agent
     * @param {string} organizationId - Organization ID
     * @param {string} agentId - Agent ID
     * @param {Object} dateRange - Date range
     * @returns {Promise<Object>} - Agent transcript analytics
     */
    async getAgentTranscriptAnalytics(organizationId, agentId, dateRange) {
        try {
            // Get agent details to find associated phone number
            const { data: agent, error: agentError } = await this.supabase
                .from('legacy_ai_agents')
                .select('agent_id, agent_name, phone_number')
                .eq('agent_id', agentId)
                .eq('organization_id', organizationId)
                .single();

            if (agentError || !agent) {
                throw new Error('Agent not found');
            }

            // Get calls for this agent's phone number
            const { data: calls, error: callError } = await this.supabase
                .from('calls')
                .select(`
                    id, ultravox_call_id, created_at, duration, status,
                    answered_by, transfer_status, campaign_id, disposition
                `)
                .eq('organization_id', organizationId)
                .eq('to_number', agent.phone_number)
                .not('ultravox_call_id', 'is', null)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end);

            if (callError) {
                throw callError;
            }

            const totalCalls = calls.length;
            const avgDuration = totalCalls > 0
                ? calls.reduce((sum, call) => sum + (call.duration || 0), 0) / totalCalls
                : 0;

            return {
                agent_details: {
                    agent_id: agent.agent_id,
                    agent_name: agent.agent_name,
                    phone_number: agent.phone_number
                },
                transcript_metrics: {
                    total_calls_with_transcripts: totalCalls,
                    avg_call_duration: Math.round(avgDuration),
                    successful_calls: calls.filter(c => c.status === 'completed').length,
                    transferred_calls: calls.filter(c => c.transfer_status === 'completed').length
                },
                call_distribution: {
                    by_day: this.groupTranscriptsByDay(calls),
                    by_hour: this.groupTranscriptsByHour(calls)
                }
            };

        } catch (error) {
            logError('CallTranscriptService', `Error getting agent transcript analytics:`, error);
            throw error;
        }
    }

    // Helper methods
    groupTranscriptsByDay(calls) {
        const dayGroups = {};
        calls.forEach(call => {
            const date = new Date(call.created_at).toISOString().split('T')[0];
            if (!dayGroups[date]) {
                dayGroups[date] = { date, transcript_count: 0, total_duration: 0 };
            }
            dayGroups[date].transcript_count++;
            dayGroups[date].total_duration += call.duration || 0;
        });
        return Object.values(dayGroups).sort((a, b) => new Date(a.date) - new Date(b.date));
    }

    groupTranscriptsByHour(calls) {
        const hourGroups = {};
        calls.forEach(call => {
            const hour = new Date(call.created_at).getHours();
            if (!hourGroups[hour]) {
                hourGroups[hour] = { hour, transcript_count: 0, avg_duration: 0 };
            }
            hourGroups[hour].transcript_count++;
        });

        // Calculate average durations
        Object.values(hourGroups).forEach(group => {
            const hourCalls = calls.filter(c => new Date(c.created_at).getHours() === group.hour);
            group.avg_duration = hourCalls.length > 0
                ? Math.round(hourCalls.reduce((sum, c) => sum + (c.duration || 0), 0) / hourCalls.length)
                : 0;
        });

        return Object.values(hourGroups).sort((a, b) => a.hour - b.hour);
    }

    calculateAvgConfidence(calls) {
        const callsWithConfidence = calls.filter(c => c.campaign_confidence !== null);
        if (callsWithConfidence.length === 0) return 0;
        return Math.round(
            callsWithConfidence.reduce((sum, c) => sum + c.campaign_confidence, 0) / callsWithConfidence.length
        );
    }

    analyzeDispositions(calls) {
        const dispositions = {};
        calls.forEach(call => {
            const disposition = call.disposition || 'unknown';
            dispositions[disposition] = (dispositions[disposition] || 0) + 1;
        });
        return dispositions;
    }

    extractTranscriptSnippet(transcript, searchQuery) {
        const searchTerms = searchQuery.toLowerCase().split(' ');
        const transcriptLower = transcript.toLowerCase();
        
        // Find the first occurrence of any search term
        let earliestIndex = transcript.length;
        for (const term of searchTerms) {
            const index = transcriptLower.indexOf(term);
            if (index !== -1 && index < earliestIndex) {
                earliestIndex = index;
            }
        }

        if (earliestIndex === transcript.length) {
            // No match found, return beginning
            return transcript.substring(0, 200) + (transcript.length > 200 ? '...' : '');
        }

        // Extract snippet around the match
        const start = Math.max(0, earliestIndex - 100);
        const end = Math.min(transcript.length, earliestIndex + 200);
        const snippet = transcript.substring(start, end);

        return (start > 0 ? '...' : '') + snippet + (end < transcript.length ? '...' : '');
    }

    calculateRelevanceScore(transcript, searchQuery) {
        const searchTerms = searchQuery.toLowerCase().split(' ');
        const transcriptLower = transcript.toLowerCase();
        
        let score = 0;
        for (const term of searchTerms) {
            const matches = (transcriptLower.match(new RegExp(term, 'g')) || []).length;
            score += matches;
        }

        // Normalize by transcript length (longer transcripts shouldn't automatically score higher)
        return transcript.length > 0 ? (score / transcript.length) * 1000 : 0;
    }

    /**
     * Get summary statistics for transcripts
     * @param {string} organizationId - Organization ID
     * @param {Object} dateRange - Date range
     * @returns {Promise<Object>} - Summary statistics
     */
    async getTranscriptSummaryStats(organizationId, dateRange) {
        try {
            if (!this.supabase) {
                logWarn('CallTranscriptService', 'Supabase client not available - returning mock stats for testing');
                return {
                    total_calls: 10,
                    calls_with_potential_transcripts: 8,
                    completed_calls: 7,
                    campaign_calls: 5,
                    transcript_coverage_rate: 80.0,
                    avg_duration_seconds: 95
                };
            }

            const { data: calls, error } = await this.supabase
                .from('calls')
                .select('id, ultravox_call_id, duration, status, campaign_id, transcript')
                .eq('organization_id', organizationId)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end);

            if (error) throw error;

            const totalCalls = calls.length;
            const callsWithStoredTranscripts = calls.filter(c => c.transcript && c.transcript.length > 0);
            const callsWithPotentialTranscripts = calls.filter(c => c.transcript || c.ultravox_call_id);
            const completedCalls = calls.filter(c => c.status === 'completed');
            const campaignCalls = calls.filter(c => c.campaign_id);

            return {
                total_calls: totalCalls,
                calls_with_stored_transcripts: callsWithStoredTranscripts.length,
                calls_with_potential_transcripts: callsWithPotentialTranscripts.length,
                completed_calls: completedCalls.length,
                campaign_calls: campaignCalls.length,
                transcript_coverage_rate: totalCalls > 0 ?
                    Math.round((callsWithPotentialTranscripts.length / totalCalls) * 100 * 10) / 10 : 0,
                database_transcript_rate: totalCalls > 0 ?
                    Math.round((callsWithStoredTranscripts.length / totalCalls) * 100 * 10) / 10 : 0,
                avg_duration_seconds: totalCalls > 0 ?
                    Math.round(calls.reduce((sum, c) => sum + (c.duration || 0), 0) / totalCalls) : 0
            };

        } catch (error) {
            logError('CallTranscriptService', `Error getting transcript summary stats:`, error);
            throw error;
        }
    }
}

export default CallTranscriptService;