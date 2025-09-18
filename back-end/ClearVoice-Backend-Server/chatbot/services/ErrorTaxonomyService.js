// Error Taxonomy Service - Provides structured error handling and rate limit feedback
import { logInfo, logError, logWarn, logDebug } from '../../logger.js';
import { createClient } from '@supabase/supabase-js';

// Use logger functions directly
const logger = {
    info: logInfo,
    error: logError,
    warn: logWarn,
    debug: logDebug
};

class ErrorTaxonomyService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );

        // Define error taxonomy
        this.errorTaxonomy = {
            // Network & Infrastructure Errors
            network_error: {
                connection_failed: {
                    message: 'Unable to connect to the AI service',
                    userMessage: 'Connection failed. Please check your internet connection and try again.',
                    severity: 'error',
                    retryable: true,
                    suggestedActions: ['Check internet connection', 'Retry request', 'Contact support if persists']
                },
                timeout: {
                    message: 'Request timed out',
                    userMessage: 'The request took too long to complete. Please try again.',
                    severity: 'warning',
                    retryable: true,
                    suggestedActions: ['Try a simpler request', 'Retry', 'Check service status']
                },
                server_error: {
                    message: 'Server error occurred',
                    userMessage: 'An error occurred on our servers. We\'re working to fix it.',
                    severity: 'error',
                    retryable: true,
                    suggestedActions: ['Wait a moment and retry', 'Contact support if urgent']
                },
                request_aborted: {
                    message: 'Request was aborted',
                    userMessage: 'The request was cancelled.',
                    severity: 'info',
                    retryable: true,
                    suggestedActions: ['Start a new request if needed']
                }
            },

            // Model & API Errors
            model_error: {
                invalid_request: {
                    message: 'Invalid request format',
                    userMessage: 'Your request couldn\'t be processed. Please check the format.',
                    severity: 'error',
                    retryable: false,
                    suggestedActions: ['Review request format', 'Check API documentation']
                },
                model_not_found: {
                    message: 'Requested model not found',
                    userMessage: 'The AI model you requested is not available.',
                    severity: 'error',
                    retryable: false,
                    suggestedActions: ['Use a different model', 'Check available models']
                },
                context_too_long: {
                    message: 'Context exceeds maximum length',
                    userMessage: 'Your conversation is too long. Please start a new session or reduce the context.',
                    severity: 'warning',
                    retryable: false,
                    suggestedActions: ['Start new conversation', 'Summarize previous context', 'Use a model with larger context window']
                },
                authentication_failed: {
                    message: 'Authentication failed',
                    userMessage: 'Unable to authenticate your request.',
                    severity: 'error',
                    retryable: false,
                    suggestedActions: ['Check API credentials', 'Contact administrator']
                }
            },

            // Rate Limiting
            rate_limited: {
                daily_limit_exceeded: {
                    message: 'Daily token limit exceeded',
                    userMessage: 'You\'ve reached your daily usage limit.',
                    severity: 'warning',
                    retryable: false,
                    suggestedActions: ['Wait until tomorrow', 'Upgrade your plan', 'Contact sales for higher limits']
                },
                rate_limit_exceeded: {
                    message: 'Too many requests',
                    userMessage: 'You\'re sending requests too quickly. Please slow down.',
                    severity: 'warning',
                    retryable: true,
                    suggestedActions: ['Wait before retrying', 'Reduce request frequency', 'Implement request queuing']
                },
                concurrent_limit_exceeded: {
                    message: 'Too many concurrent requests',
                    userMessage: 'You have too many active requests. Please wait for some to complete.',
                    severity: 'warning',
                    retryable: true,
                    suggestedActions: ['Wait for current requests to complete', 'Implement request queuing']
                }
            },

            // Policy & Content Errors
            policy_error: {
                content_violation: {
                    message: 'Content policy violation detected',
                    userMessage: 'Your request contains content that violates our usage policies.',
                    severity: 'error',
                    retryable: false,
                    suggestedActions: ['Review content policies', 'Modify your request', 'Contact support for clarification']
                },
                forbidden: {
                    message: 'Access forbidden',
                    userMessage: 'You don\'t have permission to access this resource.',
                    severity: 'error',
                    retryable: false,
                    suggestedActions: ['Check your permissions', 'Contact administrator']
                },
                region_blocked: {
                    message: 'Service not available in your region',
                    userMessage: 'This service is not available in your location.',
                    severity: 'error',
                    retryable: false,
                    suggestedActions: ['Use VPN if allowed', 'Contact support for alternatives']
                }
            },

            // Application Errors
            application_error: {
                session_not_found: {
                    message: 'Chat session not found',
                    userMessage: 'The chat session could not be found. It may have expired.',
                    severity: 'error',
                    retryable: false,
                    suggestedActions: ['Start a new session', 'Check session ID']
                },
                tool_execution_failed: {
                    message: 'Tool execution failed',
                    userMessage: 'The requested action could not be completed.',
                    severity: 'error',
                    retryable: true,
                    suggestedActions: ['Try again', 'Use a different approach', 'Report the issue']
                },
                memory_error: {
                    message: 'Memory operation failed',
                    userMessage: 'Unable to access or store conversation memory.',
                    severity: 'warning',
                    retryable: true,
                    suggestedActions: ['Continue without memory', 'Try again later']
                }
            }
        };

        // Rate limit configuration
        this.rateLimits = {
            global: {
                requestsPerMinute: 60,
                requestsPerHour: 1000,
                tokensPerDay: 1000000
            },
            byPlan: {
                free: {
                    requestsPerMinute: 10,
                    requestsPerHour: 100,
                    tokensPerDay: 50000,
                    concurrentRequests: 1
                },
                starter: {
                    requestsPerMinute: 30,
                    requestsPerHour: 500,
                    tokensPerDay: 500000,
                    concurrentRequests: 3
                },
                professional: {
                    requestsPerMinute: 60,
                    requestsPerHour: 1000,
                    tokensPerDay: 2000000,
                    concurrentRequests: 5
                },
                enterprise: {
                    requestsPerMinute: 120,
                    requestsPerHour: 5000,
                    tokensPerDay: 10000000,
                    concurrentRequests: 20
                }
            }
        };
    }

    /**
     * Create structured error response
     * @param {String} errorType - Error type from taxonomy
     * @param {String} errorCode - Specific error code
     * @param {Object} context - Additional context
     * @returns {Object} Structured error response
     */
    createErrorResponse(errorType, errorCode, context = {}) {
        const errorDef = this.errorTaxonomy[errorType]?.[errorCode];
        
        if (!errorDef) {
            // Fallback for unknown errors
            return {
                error: {
                    type: 'unknown_error',
                    code: 'unknown',
                    message: context.message || 'An unknown error occurred',
                    userMessage: 'Something went wrong. Please try again.',
                    severity: 'error',
                    retryable: true,
                    timestamp: new Date().toISOString(),
                    requestId: context.requestId,
                    details: context
                }
            };
        }

        const errorResponse = {
            error: {
                type: errorType,
                code: errorCode,
                message: errorDef.message,
                userMessage: errorDef.userMessage,
                severity: errorDef.severity,
                retryable: errorDef.retryable,
                suggestedActions: errorDef.suggestedActions,
                timestamp: new Date().toISOString(),
                requestId: context.requestId
            }
        };

        // Add rate limit info if applicable
        if (errorType === 'rate_limited') {
            errorResponse.error.rateLimitInfo = {
                limit: context.limit,
                remaining: context.remaining,
                reset: context.reset,
                retryAfter: context.retryAfter
            };
        }

        // Add additional details if provided
        if (context.details) {
            errorResponse.error.details = context.details;
        }

        // Log the error
        this.logError(errorResponse.error);

        return errorResponse;
    }

    /**
     * Check rate limits for a user
     * @param {String} userId - User ID
     * @param {String} operation - Operation type
     * @returns {Object} Rate limit status
     */
    async checkRateLimit(userId, operation = 'request') {
        try {
            // Get user's plan
            const { data: user } = await this.supabase
                .from('users')
                .select('subscription_plan')
                .eq('id', userId)
                .single();

            const plan = user?.subscription_plan || 'free';
            const limits = this.rateLimits.byPlan[plan] || this.rateLimits.byPlan.free;

            // Get current usage
            const now = new Date();
            const minuteAgo = new Date(now - 60 * 1000);
            const hourAgo = new Date(now - 60 * 60 * 1000);
            const dayAgo = new Date(now - 24 * 60 * 60 * 1000);

            // Count requests
            const { data: recentRequests } = await this.supabase
                .from('api_requests')
                .select('created_at, tokens_used')
                .eq('user_id', userId)
                .gte('created_at', dayAgo.toISOString())
                .order('created_at', { ascending: false });

            const requests = recentRequests || [];
            
            // Calculate usage
            const requestsLastMinute = requests.filter(r => 
                new Date(r.created_at) > minuteAgo
            ).length;
            
            const requestsLastHour = requests.filter(r => 
                new Date(r.created_at) > hourAgo
            ).length;
            
            const tokensToday = requests.reduce((sum, r) => 
                sum + (r.tokens_used || 0), 0
            );

            // Check concurrent requests
            const { data: activeRequests } = await this.supabase
                .from('active_requests')
                .select('id')
                .eq('user_id', userId)
                .eq('status', 'active');

            const concurrentRequests = (activeRequests || []).length;

            // Determine if rate limited
            const rateLimited = 
                requestsLastMinute >= limits.requestsPerMinute ||
                requestsLastHour >= limits.requestsPerHour ||
                tokensToday >= limits.tokensPerDay ||
                concurrentRequests >= limits.concurrentRequests;

            const status = {
                allowed: !rateLimited,
                limits: {
                    requestsPerMinute: limits.requestsPerMinute,
                    requestsPerHour: limits.requestsPerHour,
                    tokensPerDay: limits.tokensPerDay,
                    concurrentRequests: limits.concurrentRequests
                },
                usage: {
                    requestsLastMinute,
                    requestsLastHour,
                    tokensToday,
                    concurrentRequests
                },
                remaining: {
                    requestsThisMinute: Math.max(0, limits.requestsPerMinute - requestsLastMinute),
                    requestsThisHour: Math.max(0, limits.requestsPerHour - requestsLastHour),
                    tokensToday: Math.max(0, limits.tokensPerDay - tokensToday),
                    concurrentSlots: Math.max(0, limits.concurrentRequests - concurrentRequests)
                }
            };

            // Calculate retry after if rate limited
            if (rateLimited) {
                if (requestsLastMinute >= limits.requestsPerMinute) {
                    status.retryAfter = 60; // Wait 1 minute
                    status.limitType = 'requests_per_minute';
                } else if (requestsLastHour >= limits.requestsPerHour) {
                    status.retryAfter = 3600; // Wait 1 hour
                    status.limitType = 'requests_per_hour';
                } else if (tokensToday >= limits.tokensPerDay) {
                    const tomorrow = new Date();
                    tomorrow.setDate(tomorrow.getDate() + 1);
                    tomorrow.setHours(0, 0, 0, 0);
                    status.retryAfter = Math.ceil((tomorrow - now) / 1000);
                    status.limitType = 'daily_token_limit';
                } else if (concurrentRequests >= limits.concurrentRequests) {
                    status.retryAfter = 5; // Check again in 5 seconds
                    status.limitType = 'concurrent_requests';
                }
            }

            return status;

        } catch (error) {
            logger.error('[ErrorTaxonomy] Error checking rate limit', {
                userId,
                error: error.message
            });
            
            // Default to allowing the request on error
            return {
                allowed: true,
                error: 'Failed to check rate limit'
            };
        }
    }

    /**
     * Track API request for rate limiting
     * @param {String} userId - User ID
     * @param {Object} requestData - Request details
     */
    async trackRequest(userId, requestData) {
        try {
            // Record the request
            await this.supabase
                .from('api_requests')
                .insert({
                    user_id: userId,
                    request_id: requestData.requestId,
                    endpoint: requestData.endpoint,
                    method: requestData.method,
                    tokens_used: requestData.tokensUsed || 0,
                    response_time_ms: requestData.responseTime,
                    status_code: requestData.statusCode,
                    error_type: requestData.errorType,
                    created_at: new Date().toISOString()
                });

            // Track active request if starting
            if (requestData.status === 'start') {
                await this.supabase
                    .from('active_requests')
                    .insert({
                        request_id: requestData.requestId,
                        user_id: userId,
                        status: 'active',
                        started_at: new Date().toISOString()
                    });
            }

            // Update active request if completing
            if (requestData.status === 'complete' || requestData.status === 'error') {
                await this.supabase
                    .from('active_requests')
                    .update({
                        status: requestData.status,
                        completed_at: new Date().toISOString()
                    })
                    .eq('request_id', requestData.requestId);
            }

        } catch (error) {
            logger.error('[ErrorTaxonomy] Error tracking request', {
                userId,
                requestId: requestData.requestId,
                error: error.message
            });
        }
    }

    /**
     * Get user-friendly rate limit message
     * @param {Object} rateLimitStatus - Rate limit status
     * @returns {Object} User-friendly message and details
     */
    getRateLimitMessage(rateLimitStatus) {
        if (rateLimitStatus.allowed) {
            return null;
        }

        const messages = {
            requests_per_minute: {
                title: 'Slow down!',
                message: 'You\'re sending requests too quickly. Please wait a moment.',
                detail: `You can send ${rateLimitStatus.limits.requestsPerMinute} requests per minute.`,
                suggestion: 'Take a short break and try again in a minute.'
            },
            requests_per_hour: {
                title: 'Hourly limit reached',
                message: 'You\'ve used up your hourly request allowance.',
                detail: `You can send ${rateLimitStatus.limits.requestsPerHour} requests per hour.`,
                suggestion: 'Come back in an hour or upgrade your plan for higher limits.'
            },
            daily_token_limit: {
                title: 'Daily limit reached',
                message: 'You\'ve reached your daily usage limit.',
                detail: `Your plan includes ${rateLimitStatus.limits.tokensPerDay.toLocaleString()} tokens per day.`,
                suggestion: 'Your limit will reset tomorrow, or you can upgrade for more tokens.'
            },
            concurrent_requests: {
                title: 'Too many active requests',
                message: 'You have too many requests in progress.',
                detail: `Your plan allows ${rateLimitStatus.limits.concurrentRequests} concurrent requests.`,
                suggestion: 'Wait for your current requests to complete before starting new ones.'
            }
        };

        const limitMessage = messages[rateLimitStatus.limitType] || {
            title: 'Rate limit exceeded',
            message: 'You\'ve exceeded your usage limits.',
            detail: 'Please wait before trying again.',
            suggestion: 'Contact support if you need assistance.'
        };

        return {
            ...limitMessage,
            retryAfter: rateLimitStatus.retryAfter,
            retryAt: new Date(Date.now() + rateLimitStatus.retryAfter * 1000).toISOString(),
            usage: rateLimitStatus.usage,
            limits: rateLimitStatus.limits
        };
    }

    /**
     * Log error for analytics
     * @param {Object} error - Error object
     */
    async logError(error) {
        try {
            await this.supabase
                .from('error_logs')
                .insert({
                    error_type: error.type,
                    error_code: error.code,
                    severity: error.severity,
                    message: error.message,
                    request_id: error.requestId,
                    timestamp: error.timestamp,
                    details: error.details || {}
                });
        } catch (logError) {
            logger.error('[ErrorTaxonomy] Failed to log error', {
                originalError: error,
                logError: logError.message
            });
        }
    }

    /**
     * Get error statistics for monitoring
     * @param {Object} filters - Query filters
     * @returns {Object} Error statistics
     */
    async getErrorStatistics(filters = {}) {
        try {
            const { timeRange = '24h', errorType, severity } = filters;
            
            const since = new Date();
            if (timeRange === '24h') since.setHours(since.getHours() - 24);
            else if (timeRange === '7d') since.setDate(since.getDate() - 7);
            else if (timeRange === '30d') since.setDate(since.getDate() - 30);

            let query = this.supabase
                .from('error_logs')
                .select('error_type, error_code, severity, created_at')
                .gte('created_at', since.toISOString());

            if (errorType) query = query.eq('error_type', errorType);
            if (severity) query = query.eq('severity', severity);

            const { data: errors } = await query;

            // Aggregate statistics
            const stats = {
                total: errors.length,
                byType: {},
                bySeverity: {},
                byHour: {},
                topErrors: []
            };

            // Count by type and code
            const errorCounts = {};
            errors.forEach(error => {
                stats.byType[error.error_type] = (stats.byType[error.error_type] || 0) + 1;
                stats.bySeverity[error.severity] = (stats.bySeverity[error.severity] || 0) + 1;
                
                const hour = new Date(error.created_at).getHours();
                stats.byHour[hour] = (stats.byHour[hour] || 0) + 1;
                
                const key = `${error.error_type}:${error.error_code}`;
                errorCounts[key] = (errorCounts[key] || 0) + 1;
            });

            // Get top errors
            stats.topErrors = Object.entries(errorCounts)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 10)
                .map(([key, count]) => {
                    const [type, code] = key.split(':');
                    return { type, code, count };
                });

            return stats;

        } catch (error) {
            logger.error('[ErrorTaxonomy] Error getting statistics', {
                error: error.message
            });
            throw error;
        }
    }
}

// Export singleton instance
export default new ErrorTaxonomyService();