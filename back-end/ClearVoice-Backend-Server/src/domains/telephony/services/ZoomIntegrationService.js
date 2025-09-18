import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import ZoomCredentialsService from './ZoomCredentialsService.js';
import CallTranscriptService from '../../analytics/services/CallTranscriptService.js';
import OpenRouterService from '../../../../chatbot/services/OpenRouterService.js';
import axios from 'axios';

/**
 * ZoomIntegrationService - Comprehensive Zoom API integration service
 * 
 * This service provides:
 * - Organization-aware API access using credentials from ZoomCredentialsService
 * - Server-to-Server OAuth authentication following Zoom's Account Credentials Grant flow
 * - Token management with automatic refresh and caching per organization
 * - Rate limiting integration using the zoom_rate_limits table and check_zoom_rate_limit() function
 * - Error handling with fallback mechanisms and comprehensive logging
 * - Analytics logging using the zoom_api_analytics table
 * 
 * Key methods:
 * - getAccessToken(organizationId) - Get valid access token for organization
 * - sendTeamChatMessage(organizationId, recipientEmail, message) - Send context via Zoom Chat
 * - createPhoneCallLog(organizationId, callData) - Log call in Zoom Phone system
 * - getChannelAvailability(organizationId, channelName) - Check if Zoom channel is available
 * - isRateLimited(organizationId, apiEndpoint) - Check rate limit status
 * - logApiCall(organizationId, endpoint, success, responseTime) - Track API usage analytics
 * 
 * @class ZoomIntegrationService
 */
class ZoomIntegrationService {
    constructor() {
        // Initialize Supabase client with fallback for testing
        const supabaseUrl = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTczOTMwNTUyMSwiZXhwIjoyMDU0ODgxNTIxfQ.9uVyS_l0h4NIWRQlhRDQuggOtHBGtZPc8boInaTTKMw';

        try {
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
        } catch (error) {
            logWarn('ZoomIntegrationService', 'Failed to initialize Supabase client', error);
            this.supabase = null;
        }
        
        this.credentialsService = ZoomCredentialsService;
        this.callTranscriptService = new CallTranscriptService();
        
        // Zoom API configuration
        this.zoomApiBase = 'https://api.zoom.us/v2';
        this.defaultTimeout = parseInt(process.env.ZOOM_DEFAULT_TIMEOUT || '30000');
        this.maxRetries = parseInt(process.env.ZOOM_MAX_RETRIES || '3');
        
        // Rate limiting configuration
        this.rateLimitDefaults = {
            teamChatMessages: { limit: 100, window: 3600 }, // 100 per hour
            phoneApi: { limit: 50, window: 3600 }, // 50 per hour
            userInfo: { limit: 200, window: 3600 } // 200 per hour
        };
        
        logInfo('ZoomIntegrationService', 'Service initialized');
    }

    /**
     * Get valid access token for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<string|null>} Valid access token or null if unavailable
     */
    async getAccessToken(organizationId) {
        try {
            logDebug('ZoomIntegrationService', `Getting access token for organization ${organizationId}`);

            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            const accessToken = await this.credentialsService.getValidAccessToken(organizationId);
            
            if (!accessToken) {
                logWarn('ZoomIntegrationService', `No valid access token available for organization ${organizationId}`);
                return null;
            }

            logDebug('ZoomIntegrationService', `Access token retrieved for organization ${organizationId}`);
            return accessToken;

        } catch (error) {
            logError('ZoomIntegrationService', 'getAccessToken failed', error);
            return null;
        }
    }

    /**
     * Send team chat message to Zoom channel or user
     * @param {string} organizationId - Organization ID
     * @param {string} recipient - Recipient (channel ID or email)
     * @param {string} message - Message content
     * @param {string} [recipientType='channel'] - Recipient type ('channel' or 'user')
     * @returns {Promise<Object>} Result object with success status and message details
     */
    async sendTeamChatMessage(organizationId, recipient, message, recipientType = 'channel') {
        const startTime = Date.now();
        const apiEndpoint = `/chat/users/me/messages`;
        
        try {
            logInfo('ZoomIntegrationService', `Sending team chat message for organization ${organizationId}`, {
                recipient,
                recipientType,
                messageLength: message.length
            });

            // Input validation
            if (!organizationId || !recipient || !message) {
                throw new Error('Organization ID, recipient, and message are required');
            }

            // Check rate limits
            const rateLimitCheck = await this.isRateLimited(organizationId, apiEndpoint);
            if (!rateLimitCheck.canProceed) {
                const error = `Rate limit exceeded. Reset at: ${rateLimitCheck.resetAt}`;
                await this.logApiCall(organizationId, apiEndpoint, false, Date.now() - startTime, 429, error);
                return {
                    success: false,
                    error,
                    rateLimited: true,
                    resetAt: rateLimitCheck.resetAt
                };
            }

            // Get access token
            const accessToken = await this.getAccessToken(organizationId);
            if (!accessToken) {
                const error = 'No valid access token available';
                await this.logApiCall(organizationId, apiEndpoint, false, Date.now() - startTime, 401, error);
                return { success: false, error };
            }

            // Prepare message payload
            const messagePayload = {
                message: message,
                ...(recipientType === 'channel' 
                    ? { to_channel: recipient }
                    : { to_contact: recipient }
                )
            };

            // Send message via Zoom API
            const response = await axios.post(
                `${this.zoomApiBase}${apiEndpoint}`,
                messagePayload,
                {
                    headers: {
                        'Authorization': `Bearer ${accessToken}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: this.defaultTimeout
                }
            );

            const responseTime = Date.now() - startTime;
            
            // Log successful API call
            await this.logApiCall(organizationId, apiEndpoint, true, responseTime, response.status);

            logInfo('ZoomIntegrationService', `Team chat message sent successfully for organization ${organizationId}`, {
                messageId: response.data.id,
                recipient,
                responseTime
            });

            return {
                success: true,
                messageId: response.data.id,
                recipient,
                recipientType,
                responseTime
            };

        } catch (error) {
            const responseTime = Date.now() - startTime;
            const statusCode = error.response?.status || 0;
            const errorMessage = this._extractZoomErrorMessage(error);
            
            // Log failed API call
            await this.logApiCall(organizationId, apiEndpoint, false, responseTime, statusCode, errorMessage);

            logError('ZoomIntegrationService', 'sendTeamChatMessage failed', {
                organizationId,
                recipient,
                error: errorMessage,
                statusCode,
                responseTime
            });

            return {
                success: false,
                error: errorMessage,
                statusCode,
                responseTime
            };
        }
    }

    /**
     * Create phone call log in Zoom Phone system
     * @param {string} organizationId - Organization ID
     * @param {Object} callData - Call data to log
     * @param {string} callData.call_id - External call ID
     * @param {string} callData.from_number - Caller number
     * @param {string} callData.to_number - Called number
     * @param {number} callData.duration - Call duration in seconds
     * @param {string} [callData.direction='inbound'] - Call direction
     * @param {string} [callData.disposition] - Call disposition
     * @returns {Promise<Object>} Result object with success status and call log details
     */
    async createPhoneCallLog(organizationId, callData) {
        const startTime = Date.now();
        const apiEndpoint = `/phone/call_logs`;
        
        try {
            logInfo('ZoomIntegrationService', `Creating phone call log for organization ${organizationId}`, {
                callId: callData.call_id,
                fromNumber: callData.from_number,
                duration: callData.duration
            });

            // Input validation
            if (!organizationId || !callData.call_id || !callData.from_number || !callData.to_number) {
                throw new Error('Organization ID, call_id, from_number, and to_number are required');
            }

            // Check rate limits
            const rateLimitCheck = await this.isRateLimited(organizationId, apiEndpoint);
            if (!rateLimitCheck.canProceed) {
                const error = `Rate limit exceeded. Reset at: ${rateLimitCheck.resetAt}`;
                await this.logApiCall(organizationId, apiEndpoint, false, Date.now() - startTime, 429, error);
                return {
                    success: false,
                    error,
                    rateLimited: true,
                    resetAt: rateLimitCheck.resetAt
                };
            }

            // Get access token
            const accessToken = await this.getAccessToken(organizationId);
            if (!accessToken) {
                const error = 'No valid access token available';
                await this.logApiCall(organizationId, apiEndpoint, false, Date.now() - startTime, 401, error);
                return { success: false, error };
            }

            // Prepare call log payload
            const callLogPayload = {
                id: callData.call_id,
                caller_number: callData.from_number,
                callee_number: callData.to_number,
                direction: callData.direction || 'inbound',
                duration: callData.duration || 0,
                result: callData.disposition || 'completed',
                date_time: callData.start_time || new Date().toISOString()
            };

            // Create call log via Zoom API
            const response = await axios.post(
                `${this.zoomApiBase}${apiEndpoint}`,
                callLogPayload,
                {
                    headers: {
                        'Authorization': `Bearer ${accessToken}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: this.defaultTimeout
                }
            );

            const responseTime = Date.now() - startTime;
            
            // Log successful API call
            await this.logApiCall(organizationId, apiEndpoint, true, responseTime, response.status);

            logInfo('ZoomIntegrationService', `Phone call log created successfully for organization ${organizationId}`, {
                callId: callData.call_id,
                zoomCallId: response.data.id,
                responseTime
            });

            return {
                success: true,
                zoomCallId: response.data.id,
                callId: callData.call_id,
                responseTime
            };

        } catch (error) {
            const responseTime = Date.now() - startTime;
            const statusCode = error.response?.status || 0;
            const errorMessage = this._extractZoomErrorMessage(error);
            
            // Log failed API call
            await this.logApiCall(organizationId, apiEndpoint, false, responseTime, statusCode, errorMessage);

            logError('ZoomIntegrationService', 'createPhoneCallLog failed', {
                organizationId,
                callId: callData.call_id,
                error: errorMessage,
                statusCode,
                responseTime
            });

            return {
                success: false,
                error: errorMessage,
                statusCode,
                responseTime
            };
        }
    }

    /**
     * Get channel availability for organization
     * @param {string} organizationId - Organization ID
     * @param {string} channelName - Channel name to check
     * @returns {Promise<Object>} Channel availability information
     */
    async getChannelAvailability(organizationId, channelName) {
        const startTime = Date.now();
        const apiEndpoint = `/chat/channels`;
        
        try {
            logDebug('ZoomIntegrationService', `Checking channel availability for organization ${organizationId}`, {
                channelName
            });

            if (!organizationId || !channelName) {
                throw new Error('Organization ID and channel name are required');
            }

            // First check database for configured channels
            const { data: dbChannel, error: dbError } = await this.supabase
                .from('zoom_channels')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('channel_name', channelName)
                .eq('is_active', true)
                .single();

            if (dbError && dbError.code !== 'PGRST116') {
                logError('ZoomIntegrationService', 'Error checking database for channel', dbError);
            }

            // If channel is configured in database, check its Zoom availability
            if (dbChannel && dbChannel.zoom_channel_id) {
                // Check rate limits
                const rateLimitCheck = await this.isRateLimited(organizationId, apiEndpoint);
                if (!rateLimitCheck.canProceed) {
                    return {
                        success: false,
                        error: 'Rate limit exceeded',
                        rateLimited: true,
                        resetAt: rateLimitCheck.resetAt
                    };
                }

                // Get access token
                const accessToken = await this.getAccessToken(organizationId);
                if (!accessToken) {
                    return { 
                        success: false, 
                        error: 'No valid access token available' 
                    };
                }

                try {
                    // Check if channel exists and is accessible in Zoom
                    const response = await axios.get(
                        `${this.zoomApiBase}/chat/channels/${dbChannel.zoom_channel_id}`,
                        {
                            headers: {
                                'Authorization': `Bearer ${accessToken}`,
                                'Content-Type': 'application/json'
                            },
                            timeout: this.defaultTimeout
                        }
                    );

                    const responseTime = Date.now() - startTime;
                    await this.logApiCall(organizationId, apiEndpoint, true, responseTime, response.status);

                    const channelInfo = response.data;
                    
                    return {
                        success: true,
                        channelName,
                        channelId: dbChannel.id,
                        zoomChannelId: dbChannel.zoom_channel_id,
                        isAvailable: true,
                        memberCount: channelInfo.member_count || 0,
                        channelType: channelInfo.type || 'private',
                        lastActivity: channelInfo.last_modified_time,
                        responseTime
                    };

                } catch (zoomError) {
                    const responseTime = Date.now() - startTime;
                    const statusCode = zoomError.response?.status || 0;
                    const errorMessage = this._extractZoomErrorMessage(zoomError);
                    
                    await this.logApiCall(organizationId, apiEndpoint, false, responseTime, statusCode, errorMessage);

                    if (statusCode === 404) {
                        return {
                            success: false,
                            error: 'Channel not found in Zoom',
                            channelName,
                            isAvailable: false,
                            responseTime
                        };
                    }

                    return {
                        success: false,
                        error: errorMessage,
                        channelName,
                        isAvailable: false,
                        responseTime
                    };
                }
            }

            // Channel not configured in database
            return {
                success: false,
                error: 'Channel not configured for this organization',
                channelName,
                isConfigured: false
            };

        } catch (error) {
            logError('ZoomIntegrationService', 'getChannelAvailability failed', error);
            return {
                success: false,
                error: error.message,
                channelName
            };
        }
    }

    /**
     * Check if organization is rate limited for specific API endpoint
     * @param {string} organizationId - Organization ID
     * @param {string} apiEndpoint - API endpoint pattern
     * @returns {Promise<Object>} Rate limit status
     */
    async isRateLimited(organizationId, apiEndpoint) {
        try {
            logDebug('ZoomIntegrationService', `Checking rate limit for organization ${organizationId}`, {
                apiEndpoint
            });

            if (!organizationId || !apiEndpoint) {
                throw new Error('Organization ID and API endpoint are required');
            }

            // Use the database function to check rate limits
            const { data, error } = await this.supabase
                .rpc('check_zoom_rate_limit', {
                    p_organization_id: organizationId,
                    p_api_endpoint: apiEndpoint
                });

            if (error) {
                logError('ZoomIntegrationService', 'Error checking rate limit', error);
                // In case of error, allow the request to proceed but log the issue
                return {
                    canProceed: true,
                    requestsRemaining: null,
                    resetAt: null,
                    error: error.message
                };
            }

            const rateLimitInfo = data[0];
            const canProceed = rateLimitInfo.can_proceed;
            
            logDebug('ZoomIntegrationService', `Rate limit check result for organization ${organizationId}`, {
                apiEndpoint,
                canProceed,
                requestsRemaining: rateLimitInfo.requests_remaining,
                resetAt: rateLimitInfo.reset_at
            });

            return {
                canProceed,
                requestsRemaining: rateLimitInfo.requests_remaining,
                resetAt: rateLimitInfo.reset_at,
                backoffUntil: rateLimitInfo.backoff_until
            };

        } catch (error) {
            logError('ZoomIntegrationService', 'isRateLimited failed', error);
            // On error, allow request to proceed but log the issue
            return {
                canProceed: true,
                requestsRemaining: null,
                resetAt: null,
                error: error.message
            };
        }
    }

    /**
     * Log API call analytics
     * @param {string} organizationId - Organization ID
     * @param {string} endpoint - API endpoint
     * @param {boolean} success - Whether the call was successful
     * @param {number} responseTime - Response time in milliseconds
     * @param {number} [statusCode] - HTTP status code
     * @param {string} [errorMessage] - Error message if failed
     * @param {Object} [additionalData] - Additional analytics data
     * @returns {Promise<void>}
     */
    async logApiCall(organizationId, endpoint, success, responseTime, statusCode = null, errorMessage = null, additionalData = {}) {
        try {
            // Determine performance category
            let performanceCategory = 'normal';
            if (responseTime < 500) {
                performanceCategory = 'fast';
            } else if (responseTime > 5000) {
                performanceCategory = 'slow';
            } else if (responseTime > 30000) {
                performanceCategory = 'timeout';
            }

            const analyticsData = {
                organization_id: organizationId,
                api_endpoint: endpoint,
                http_method: additionalData.method || 'POST',
                request_timestamp: new Date().toISOString(),
                response_status_code: statusCode,
                response_time_ms: Math.round(responseTime),
                request_size_bytes: additionalData.requestSize || null,
                response_size_bytes: additionalData.responseSize || null,
                rate_limit_remaining: additionalData.rateLimitRemaining || null,
                rate_limit_reset_time: additionalData.rateLimitReset || null,
                daily_quota_used: additionalData.dailyQuotaUsed || null,
                error_code: success ? null : (additionalData.errorCode || statusCode?.toString()),
                error_message: success ? null : errorMessage,
                is_retry_attempt: additionalData.isRetry || false,
                original_request_id: additionalData.originalRequestId || null,
                performance_category: performanceCategory,
                user_agent: additionalData.userAgent || 'ClearVoice-Backend',
                client_ip: additionalData.clientIp || null,
                metadata: {
                    success,
                    ...additionalData.metadata
                }
            };

            const { error } = await this.supabase
                .from('zoom_api_analytics')
                .insert(analyticsData);

            if (error) {
                logError('ZoomIntegrationService', 'Failed to log API analytics', error);
                // Don't throw - logging failure shouldn't break the main operation
            } else {
                logDebug('ZoomIntegrationService', `API call logged for organization ${organizationId}`, {
                    endpoint,
                    success,
                    responseTime,
                    performanceCategory
                });
            }

        } catch (error) {
            logError('ZoomIntegrationService', 'logApiCall failed', error);
            // Don't throw - logging failure shouldn't break the main operation
        }
    }

    /**
     * Send rich call context to Zoom channel
     * @param {string} organizationId - Organization ID
     * @param {string} channelName - Channel name
     * @param {Object} callContext - Rich call context data
     * @returns {Promise<Object>} Result object with success status
     */
    async sendCallContext(organizationId, channelName, callContext) {
        try {
            logInfo('ZoomIntegrationService', `Sending call context to channel for organization ${organizationId}`, {
                channelName,
                callerNumber: callContext.caller_info?.phone_number,
                urgency: callContext.conversation_analysis?.urgency_level
            });

            // Format the call context as a rich message
            const message = this._formatCallContextMessage(callContext);
            
            // Get channel configuration
            const { data: channel, error: channelError } = await this.supabase
                .from('zoom_channels')
                .select('zoom_channel_id, zoom_channel_type')
                .eq('organization_id', organizationId)
                .eq('channel_name', channelName)
                .eq('is_active', true)
                .single();

            if (channelError || !channel) {
                return {
                    success: false,
                    error: `Channel '${channelName}' not configured for this organization`
                };
            }

            // Send the formatted message
            const result = await this.sendTeamChatMessage(
                organizationId,
                channel.zoom_channel_id,
                message,
                'channel'
            );

            if (result.success) {
                logInfo('ZoomIntegrationService', `Call context sent successfully to channel ${channelName} for organization ${organizationId}`, {
                    messageId: result.messageId,
                    channelName
                });
            }

            return result;

        } catch (error) {
            logError('ZoomIntegrationService', 'sendCallContext failed', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get Zoom integration status for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Integration status
     */
    async getIntegrationStatus(organizationId) {
        try {
            logDebug('ZoomIntegrationService', `Getting integration status for organization ${organizationId}`);

            // Get credential status
            const credentialStatus = await this.credentialsService.getCredentialStatus(organizationId);
            if (!credentialStatus.success) {
                return {
                    success: false,
                    error: credentialStatus.error
                };
            }

            // Get configured channels
            const { data: channels, error: channelError } = await this.supabase
                .rpc('get_active_zoom_channels', {
                    p_organization_id: organizationId
                });

            const channelCount = channels?.length || 0;

            // Get recent API usage
            const { data: recentAnalytics, error: analyticsError } = await this.supabase
                .from('zoom_api_analytics')
                .select('response_status_code, response_time_ms, request_timestamp')
                .eq('organization_id', organizationId)
                .gte('request_timestamp', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()) // Last 24 hours
                .order('request_timestamp', { ascending: false })
                .limit(100);

            // Calculate API health metrics
            const apiHealth = this._calculateApiHealth(recentAnalytics || []);

            const integrationStatus = {
                isConfigured: credentialStatus.data.hasCredentials,
                isVerified: credentialStatus.data.verificationStatus === 'verified',
                isEnabled: credentialStatus.data.apiEnabled,
                credentials: credentialStatus.data,
                channels: {
                    count: channelCount,
                    configured: channelCount > 0
                },
                apiHealth,
                lastChecked: new Date().toISOString()
            };

            return {
                success: true,
                data: integrationStatus
            };

        } catch (error) {
            logError('ZoomIntegrationService', 'getIntegrationStatus failed', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Build enriched call context using AI analysis
     * @param {string} callId - Call ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Enriched call context
     */
    async buildEnrichedCallContext(callId, organizationId) {
        try {
            logDebug('ZoomIntegrationService', `Building enriched call context for call ${callId}`);

            // Get call details from database
            const { data: call, error: callError } = await this.supabase
                .from('calls')
                .select('*')
                .eq('organization_id', organizationId)
                .or(`id.eq.${callId},call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
                .single();

            if (callError || !call) {
                throw new Error(`Call not found: ${callId}`);
            }

            // Get transcript if available
            let transcript = null;
            let transcriptAnalysis = null;
            
            try {
                const transcriptData = await this.callTranscriptService.getCallTranscript(callId, organizationId);
                if (transcriptData?.transcript) {
                    transcript = transcriptData.transcript;
                    transcriptAnalysis = await this._analyzeCallForZoom(transcript, call);
                }
            } catch (transcriptError) {
                logWarn('ZoomIntegrationService', 'No transcript available for call context', transcriptError);
            }

            // Build comprehensive call context
            const callContext = {
                caller_info: {
                    phone_number: call.to_number || call.from_number,
                    caller_name: call.metadata?.leadData?.full_name || 'Unknown Caller',
                    caller_id_name: call.caller_id_name || null,
                    is_known_contact: !!(call.metadata?.leadData),
                    contact_history_count: 0, // Could be enhanced with lookup
                    last_contact_date: null
                },
                conversation_analysis: transcriptAnalysis || {
                    summary: 'Call context not available',
                    urgency_level: 'medium',
                    estimated_value: 0,
                    confidence_score: 0,
                    key_topics: [],
                    sentiment: 'neutral',
                    language: 'en',
                    call_duration_seconds: call.duration || 0
                },
                ai_generated_notes: transcriptAnalysis?.notes || {
                    caller_intent: 'Unable to determine from available data',
                    relevant_details: [],
                    recommended_action: 'Standard intake processing',
                    suggested_department: 'general',
                    follow_up_required: false,
                    next_steps: 'Process according to standard procedures'
                },
                technical_metadata: {
                    call_id: call.id,
                    call_sid: call.call_sid,
                    ultravox_call_id: call.ultravox_call_id,
                    call_start_time: call.created_at,
                    call_source: call.direction || 'inbound',
                    call_classification: call.answered_by || 'unknown',
                    organization_id: organizationId,
                    has_transcript: !!transcript,
                    transcript_source: transcriptData?.source || 'none'
                }
            };

            logDebug('ZoomIntegrationService', `Call context enriched for call ${callId}`, {
                hasTranscript: !!transcript,
                urgency: callContext.conversation_analysis.urgency_level,
                estimatedValue: callContext.conversation_analysis.estimated_value
            });

            return callContext;

        } catch (error) {
            logError('ZoomIntegrationService', 'buildEnrichedCallContext failed', error);
            throw error;
        }
    }

    // ====================================
    // PRIVATE HELPER METHODS
    // ====================================

    /**
     * Analyze call transcript for Zoom context using AI
     * @private
     * @param {string} transcript - Call transcript
     * @param {Object} callData - Call metadata
     * @returns {Promise<Object>} AI analysis result
     */
    async _analyzeCallForZoom(transcript, callData) {
        try {
            logDebug('ZoomIntegrationService', 'Analyzing call transcript for Zoom context');

            const messages = [
                {
                    role: 'system',
                    content: `Analyze this call transcript and provide structured analysis for Zoom transfer routing.

ANALYSIS REQUIREMENTS:
1. Urgency level (low/medium/high/critical)
2. Estimated monetary value (if applicable, based on context clues)
3. Key topics and caller intent
4. Recommended department/team for routing
5. Brief summary for transfer context (max 100 words)
6. Caller sentiment analysis
7. Actionable next steps

RESPOND WITH JSON ONLY:
{
    "urgency_level": "high",
    "estimated_value": 25000,
    "key_topics": ["auto accident", "injury claim", "legal consultation"],
    "summary": "Brief transfer summary here",
    "recommended_department": "intake",
    "sentiment": "concerned",
    "confidence_score": 0.87,
    "notes": {
        "caller_intent": "Main reason for calling",
        "relevant_details": ["key detail 1", "key detail 2"],
        "recommended_action": "Priority intake routing - potential high-value case",
        "suggested_department": "intake",
        "follow_up_required": true,
        "next_steps": "Schedule intake appointment within 24 hours"
    }
}`
                },
                {
                    role: 'user',
                    content: `Call Duration: ${callData.duration || 0} seconds
Caller Number: ${callData.to_number || callData.from_number || 'Unknown'}
Call Status: ${callData.status || 'Unknown'}
Transcript: ${transcript}`
                }
            ];

            const aiResponse = await OpenRouterService.createChatCompletion(messages, {
                model: 'anthropic/claude-3.5-sonnet',
                temperature: 0.1,
                maxTokens: 800
            });

            if (!aiResponse?.choices?.[0]?.message?.content) {
                throw new Error('Invalid AI response format');
            }

            const content = aiResponse.choices[0].message.content.trim();
            
            // Extract JSON from response
            let analysisResult;
            try {
                const jsonMatch = content.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    analysisResult = JSON.parse(jsonMatch[0]);
                } else {
                    analysisResult = JSON.parse(content);
                }
            } catch (parseError) {
                logWarn('ZoomIntegrationService', 'Failed to parse AI analysis, using fallback', parseError);
                return this._generateBasicAnalysis(callData);
            }

            logDebug('ZoomIntegrationService', 'AI analysis completed', {
                urgency: analysisResult.urgency_level,
                estimatedValue: analysisResult.estimated_value,
                confidence: analysisResult.confidence_score
            });

            return analysisResult;

        } catch (error) {
            logWarn('ZoomIntegrationService', 'AI analysis failed, using fallback', error);
            return this._generateBasicAnalysis(callData);
        }
    }

    /**
     * Generate basic analysis when AI analysis fails
     * @private
     * @param {Object} callData - Call data
     * @returns {Object} Basic analysis
     */
    _generateBasicAnalysis(callData) {
        return {
            urgency_level: 'medium',
            estimated_value: 0,
            key_topics: ['general inquiry'],
            summary: `Incoming call from ${callData.to_number || 'unknown number'}`,
            recommended_department: 'general',
            sentiment: 'neutral',
            confidence_score: 0.5,
            notes: {
                caller_intent: 'Standard incoming call',
                relevant_details: [`Call duration: ${callData.duration || 0} seconds`],
                recommended_action: 'Standard processing',
                suggested_department: 'general',
                follow_up_required: false,
                next_steps: 'Process according to standard procedures'
            }
        };
    }

    /**
     * Format call context as rich Zoom message
     * @private
     * @param {Object} callContext - Call context data
     * @returns {string} Formatted message
     */
    _formatCallContextMessage(callContext) {
        const caller = callContext.caller_info;
        const analysis = callContext.conversation_analysis;
        const notes = callContext.ai_generated_notes;
        const metadata = callContext.technical_metadata;

        const urgencyEmoji = {
            'low': '🟢',
            'medium': '🟡',
            'high': '🟠',
            'critical': '🔴'
        };

        const sentimentEmoji = {
            'positive': '😊',
            'neutral': '😐',
            'concerned': '😟',
            'frustrated': '😤',
            'angry': '😠'
        };

        return `🔄 **INCOMING CALL TRANSFER**

**Caller Information**
📞 **Phone**: ${caller.phone_number || 'Unknown'}
👤 **Name**: ${caller.caller_name || 'Unknown Caller'}
🕐 **Duration**: ${this._formatDuration(analysis.call_duration_seconds || 0)}

**Call Analysis**
🎯 **Intent**: ${notes.caller_intent || 'Unknown'}
${urgencyEmoji[analysis.urgency_level] || '🟡'} **Urgency**: ${analysis.urgency_level?.toUpperCase() || 'MEDIUM'}
💰 **Est. Value**: ${analysis.estimated_value ? `$${analysis.estimated_value.toLocaleString()}` : 'N/A'}
🤖 **AI Confidence**: ${Math.round((analysis.confidence_score || 0) * 100)}%
${sentimentEmoji[analysis.sentiment] || '😐'} **Sentiment**: ${analysis.sentiment || 'neutral'}

**Call Summary**
${analysis.summary || 'No summary available'}

${notes.relevant_details && notes.relevant_details.length > 0 ? `**Key Details**
${notes.relevant_details.map(detail => `• ${detail}`).join('\n')}

` : ''}**AI Recommendation**
📝 **Action**: ${notes.recommended_action || 'Standard processing'}
🎯 **Department**: ${notes.suggested_department || 'general'}
📊 **Next Steps**: ${notes.next_steps || 'Follow standard procedures'}

**Technical Info**
🆔 **Call ID**: ${metadata.call_id || 'Unknown'}
⏱️ **Started**: ${metadata.call_start_time ? new Date(metadata.call_start_time).toLocaleTimeString() : 'Unknown'}
📋 **Source**: ${metadata.call_source || 'inbound'}

---
*Generated by ClearVoice AI Transfer System*`;
    }

    /**
     * Extract error message from Zoom API error response
     * @private
     * @param {Error} error - Error object
     * @returns {string} Formatted error message
     */
    _extractZoomErrorMessage(error) {
        if (error.response) {
            const status = error.response.status;
            const data = error.response.data;
            
            if (status === 401) {
                return 'Invalid or expired Zoom credentials';
            } else if (status === 403) {
                return 'Insufficient permissions for Zoom API operation';
            } else if (status === 404) {
                return 'Zoom resource not found';
            } else if (status === 429) {
                return 'Zoom API rate limit exceeded';
            } else if (data?.message) {
                return `Zoom API error: ${data.message}`;
            } else {
                return `Zoom API error: ${status} - ${error.response.statusText}`;
            }
        } else if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
            return 'Unable to connect to Zoom API';
        } else if (error.code === 'ECONNABORTED') {
            return 'Zoom API request timeout';
        } else {
            return error.message || 'Unknown Zoom API error';
        }
    }

    /**
     * Calculate API health metrics from recent analytics
     * @private
     * @param {Array} analytics - Recent API analytics
     * @returns {Object} API health metrics
     */
    _calculateApiHealth(analytics) {
        if (!analytics || analytics.length === 0) {
            return {
                status: 'unknown',
                successRate: 0,
                avgResponseTime: 0,
                totalRequests: 0,
                recentErrors: 0
            };
        }

        const totalRequests = analytics.length;
        const successfulRequests = analytics.filter(a => a.response_status_code >= 200 && a.response_status_code < 400).length;
        const successRate = (successfulRequests / totalRequests) * 100;
        
        const avgResponseTime = analytics.reduce((sum, a) => sum + (a.response_time_ms || 0), 0) / totalRequests;
        const recentErrors = analytics.filter(a => a.response_status_code >= 400).length;

        let status = 'healthy';
        if (successRate < 90) {
            status = 'degraded';
        }
        if (successRate < 50) {
            status = 'unhealthy';
        }

        return {
            status,
            successRate: Math.round(successRate * 10) / 10,
            avgResponseTime: Math.round(avgResponseTime),
            totalRequests,
            recentErrors
        };
    }

    /**
     * Format duration in human-readable format
     * @private
     * @param {number} seconds - Duration in seconds
     * @returns {string} Formatted duration
     */
    _formatDuration(seconds) {
        if (seconds < 60) {
            return `${seconds}s`;
        } else if (seconds < 3600) {
            const minutes = Math.floor(seconds / 60);
            const remainingSeconds = seconds % 60;
            return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
        } else {
            const hours = Math.floor(seconds / 3600);
            const minutes = Math.floor((seconds % 3600) / 60);
            return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
        }
    }

    /**
     * Update rate limit tracking after API call
     * @private
     * @param {string} organizationId - Organization ID
     * @param {string} apiEndpoint - API endpoint
     * @param {Object} [rateLimitHeaders] - Rate limit headers from response
     * @returns {Promise<void>}
     */
    async _updateRateLimitTracking(organizationId, apiEndpoint, rateLimitHeaders = {}) {
        try {
            const currentWindow = new Date();
            currentWindow.setMinutes(0, 0, 0); // Top of the hour

            const updateData = {
                organization_id: organizationId,
                api_endpoint_pattern: apiEndpoint,
                window_start: currentWindow.toISOString(),
                window_end: new Date(currentWindow.getTime() + 3600000).toISOString(), // +1 hour
                last_request_at: new Date().toISOString(),
                requests_made: 1, // Will be incremented by database
                requests_limit: this._getEndpointRateLimit(apiEndpoint),
                limit_type: 'per_hour'
            };

            if (rateLimitHeaders.remaining) {
                updateData.requests_remaining = parseInt(rateLimitHeaders.remaining);
            }
            if (rateLimitHeaders.reset) {
                updateData.reset_at = new Date(parseInt(rateLimitHeaders.reset) * 1000).toISOString();
            }

            // Use upsert to increment existing or create new record
            await this.supabase
                .from('zoom_rate_limits')
                .upsert(updateData, { 
                    onConflict: 'organization_id,api_endpoint_pattern,window_start',
                    ignoreDuplicates: false 
                });

            logDebug('ZoomIntegrationService', `Rate limit tracking updated for ${apiEndpoint}`, {
                organizationId,
                window: currentWindow.toISOString()
            });

        } catch (error) {
            logError('ZoomIntegrationService', 'Failed to update rate limit tracking', error);
            // Don't throw - rate limit tracking failure shouldn't break the main operation
        }
    }

    /**
     * Get rate limit for specific endpoint
     * @private
     * @param {string} endpoint - API endpoint
     * @returns {number} Rate limit
     */
    _getEndpointRateLimit(endpoint) {
        if (endpoint.includes('/chat/')) {
            return this.rateLimitDefaults.teamChatMessages.limit;
        } else if (endpoint.includes('/phone/')) {
            return this.rateLimitDefaults.phoneApi.limit;
        } else {
            return this.rateLimitDefaults.userInfo.limit;
        }
    }
}

// Export the class and a singleton getter
export { ZoomIntegrationService };

// Lazy singleton instance
let _instance = null;

export default {
    // Get singleton instance (created on first access)
    get instance() {
        if (!_instance) {
            _instance = new ZoomIntegrationService();
        }
        return _instance;
    },
    
    // Delegate methods to singleton instance
    async getAccessToken(organizationId) {
        return this.instance.getAccessToken(organizationId);
    },
    
    async sendTeamChatMessage(organizationId, recipient, message, recipientType) {
        return this.instance.sendTeamChatMessage(organizationId, recipient, message, recipientType);
    },
    
    async createPhoneCallLog(organizationId, callData) {
        return this.instance.createPhoneCallLog(organizationId, callData);
    },
    
    async getChannelAvailability(organizationId, channelName) {
        return this.instance.getChannelAvailability(organizationId, channelName);
    },
    
    async isRateLimited(organizationId, apiEndpoint) {
        return this.instance.isRateLimited(organizationId, apiEndpoint);
    },
    
    async logApiCall(organizationId, endpoint, success, responseTime, statusCode, errorMessage, additionalData) {
        return this.instance.logApiCall(organizationId, endpoint, success, responseTime, statusCode, errorMessage, additionalData);
    },
    
    async sendCallContext(organizationId, channelName, callContext) {
        return this.instance.sendCallContext(organizationId, channelName, callContext);
    },
    
    async getIntegrationStatus(organizationId) {
        return this.instance.getIntegrationStatus(organizationId);
    },
    
    async buildEnrichedCallContext(callId, organizationId) {
        return this.instance.buildEnrichedCallContext(callId, organizationId);
    }
};