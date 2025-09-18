import { createClient } from '@supabase/supabase-js';
import { billingLog } from '../../../shared/logging-config.js';

/**
 * Call Validation Error Handler
 * Comprehensive error handling and logging for the AI call validation system
 * Includes retry logic, error categorization, and monitoring capabilities
 */
class CallValidationErrorHandler {
    constructor() {
        // Initialize Supabase client
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
        }
        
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

        // Error categories for classification
        this.ERROR_CATEGORIES = {
            VALIDATION_ERROR: 'validation_error',
            AI_ANALYSIS_ERROR: 'ai_analysis_error',
            DATABASE_ERROR: 'database_error',
            QUOTA_ERROR: 'quota_error',
            BILLING_ERROR: 'billing_error',
            TIMEOUT_ERROR: 'timeout_error',
            CONFIGURATION_ERROR: 'configuration_error',
            NETWORK_ERROR: 'network_error',
            UNKNOWN_ERROR: 'unknown_error'
        };

        // Error severity levels
        this.SEVERITY_LEVELS = {
            LOW: 'low',
            MEDIUM: 'medium',
            HIGH: 'high',
            CRITICAL: 'critical'
        };

        // Retry configuration
        this.RETRY_CONFIGS = {
            database: { maxAttempts: 3, baseDelay: 100, maxDelay: 1000 },
            ai_analysis: { maxAttempts: 2, baseDelay: 500, maxDelay: 2000 },
            quota_update: { maxAttempts: 3, baseDelay: 100, maxDelay: 1000 },
            billing: { maxAttempts: 2, baseDelay: 200, maxDelay: 1000 }
        };

        // Error monitoring thresholds
        this.MONITORING_THRESHOLDS = {
            error_rate_per_hour: 100,
            critical_errors_per_hour: 10,
            timeout_rate_threshold: 0.1 // 10%
        };
    }

    /**
     * Handle and categorize errors with retry logic
     * @param {Error} error - The error to handle
     * @param {string} context - Context where error occurred
     * @param {Object} metadata - Additional error metadata
     * @param {string} retryType - Type of retry logic to apply
     * @returns {Object} Error handling result
     */
    async handleError(error, context, metadata = {}, retryType = null) {
        const errorInfo = this._categorizeError(error, context, metadata);
        
        try {
            // Log the error
            await this._logError(errorInfo);
            
            // Check if this error should trigger monitoring alerts
            await this._checkErrorMonitoring(errorInfo);
            
            // Determine if retry is appropriate
            const shouldRetry = retryType && this._shouldRetryError(errorInfo, retryType);
            
            billingLog('🚨 Error handled', {
                category: errorInfo.category,
                severity: errorInfo.severity,
                context: errorInfo.context,
                shouldRetry
            });

            return {
                category: errorInfo.category,
                severity: errorInfo.severity,
                shouldRetry,
                retryConfig: shouldRetry ? this.RETRY_CONFIGS[retryType] : null,
                errorId: errorInfo.id,
                timestamp: errorInfo.timestamp
            };

        } catch (handlingError) {
            console.error('[CallValidationErrorHandler] Failed to handle error:', handlingError);
            // Return basic error info if handling fails
            return {
                category: this.ERROR_CATEGORIES.UNKNOWN_ERROR,
                severity: this.SEVERITY_LEVELS.HIGH,
                shouldRetry: false,
                error: 'Error handling failed'
            };
        }
    }

    /**
     * Execute operation with retry logic and error handling
     * @param {Function} operation - Operation to execute
     * @param {string} operationType - Type of operation (for retry config)
     * @param {Object} context - Operation context
     * @returns {Promise<Object>} Operation result
     */
    async executeWithRetry(operation, operationType, context = {}) {
        const retryConfig = this.RETRY_CONFIGS[operationType] || this.RETRY_CONFIGS.database;
        let lastError;

        for (let attempt = 1; attempt <= retryConfig.maxAttempts; attempt++) {
            try {
                billingLog('🔄 Executing operation with retry', {
                    operationType,
                    attempt,
                    maxAttempts: retryConfig.maxAttempts,
                    context
                });

                const result = await operation();
                
                if (attempt > 1) {
                    billingLog('✅ Operation succeeded after retry', {
                        operationType,
                        attempt,
                        context
                    });
                }

                return {
                    success: true,
                    result,
                    attempts: attempt,
                    operationType
                };

            } catch (error) {
                lastError = error;
                
                const errorInfo = await this.handleError(error, `${operationType}_attempt_${attempt}`, {
                    ...context,
                    attempt,
                    maxAttempts: retryConfig.maxAttempts
                });

                // Only continue retrying if we haven't reached max attempts AND error should be retried
                if (attempt < retryConfig.maxAttempts && errorInfo.shouldRetry) {
                    const delay = Math.min(
                        retryConfig.baseDelay * Math.pow(2, attempt - 1),
                        retryConfig.maxDelay
                    );
                    
                    billingLog(`⏳ Retrying ${operationType} in ${delay}ms`, {
                        attempt,
                        nextAttempt: attempt + 1,
                        delay,
                        errorCategory: errorInfo.category
                    });
                    
                    await new Promise(resolve => setTimeout(resolve, delay));
                    // Continue to next iteration
                } else {
                    // No more retries or error shouldn't be retried
                    billingLog('❌ Operation failed after all attempts', {
                        operationType,
                        attempts: attempt,
                        finalError: error.message,
                        shouldRetry: errorInfo.shouldRetry
                    });
                    break;
                }
            }
        }

        // All attempts failed
        throw new Error(`${operationType} failed after ${retryConfig.maxAttempts} attempts. Last error: ${lastError.message}`);
    }

    /**
     * Categorize error for proper handling
     * @param {Error} error - The error to categorize
     * @param {string} context - Context where error occurred
     * @param {Object} metadata - Additional metadata
     * @returns {Object} Categorized error information
     */
    _categorizeError(error, context, metadata) {
        const errorInfo = {
            id: `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            message: error.message,
            stack: error.stack,
            context,
            metadata,
            timestamp: new Date().toISOString(),
            category: this.ERROR_CATEGORIES.UNKNOWN_ERROR,
            severity: this.SEVERITY_LEVELS.MEDIUM
        };

        // Categorize based on error message and type
        if (error.message.includes('timeout') || error.name === 'TimeoutError') {
            errorInfo.category = this.ERROR_CATEGORIES.TIMEOUT_ERROR;
            errorInfo.severity = this.SEVERITY_LEVELS.MEDIUM;
        } else if (error.message.includes('quota') || error.message.includes('allowance')) {
            errorInfo.category = this.ERROR_CATEGORIES.QUOTA_ERROR;
            errorInfo.severity = this.SEVERITY_LEVELS.HIGH;
        } else if (error.message.includes('database') || error.message.includes('PGRST') || error.code?.startsWith('PG')) {
            errorInfo.category = this.ERROR_CATEGORIES.DATABASE_ERROR;
            errorInfo.severity = this.SEVERITY_LEVELS.HIGH;
        } else if (error.message.includes('OpenRouter') || error.message.includes('AI analysis')) {
            errorInfo.category = this.ERROR_CATEGORIES.AI_ANALYSIS_ERROR;
            errorInfo.severity = this.SEVERITY_LEVELS.MEDIUM;
        } else if (error.message.includes('billing') || error.message.includes('balance')) {
            errorInfo.category = this.ERROR_CATEGORIES.BILLING_ERROR;
            errorInfo.severity = this.SEVERITY_LEVELS.HIGH;
        } else if (error.message.includes('validation') || error.message.includes('invalid')) {
            errorInfo.category = this.ERROR_CATEGORIES.VALIDATION_ERROR;
            errorInfo.severity = this.SEVERITY_LEVELS.MEDIUM;
        } else if (error.message.includes('config') || error.message.includes('environment')) {
            errorInfo.category = this.ERROR_CATEGORIES.CONFIGURATION_ERROR;
            errorInfo.severity = this.SEVERITY_LEVELS.CRITICAL;
        } else if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND' || error.code === 'ECONNRESET') {
            errorInfo.category = this.ERROR_CATEGORIES.NETWORK_ERROR;
            errorInfo.severity = this.SEVERITY_LEVELS.MEDIUM;
        }

        // Adjust severity based on context
        if (context.includes('critical') || context.includes('webhook')) {
            errorInfo.severity = this._increaseSeverity(errorInfo.severity);
        }

        return errorInfo;
    }

    /**
     * Log error to appropriate channels
     * @param {Object} errorInfo - Categorized error information
     * @returns {Promise<void>}
     */
    async _logError(errorInfo) {
        try {
            // Log to console with appropriate level
            const logMethod = this._getLogMethod(errorInfo.severity);
            logMethod(`[CallValidationErrorHandler] ${errorInfo.category}:`, {
                id: errorInfo.id,
                message: errorInfo.message,
                context: errorInfo.context,
                metadata: errorInfo.metadata
            });

            // Log to billing log
            billingLog(`🚨 ${errorInfo.category.toUpperCase()}`, {
                errorId: errorInfo.id,
                severity: errorInfo.severity,
                context: errorInfo.context,
                message: errorInfo.message,
                metadata: errorInfo.metadata
            });

            // Log to database for monitoring (if not database error)
            if (errorInfo.category !== this.ERROR_CATEGORIES.DATABASE_ERROR) {
                await this._logErrorToDatabase(errorInfo);
            }

        } catch (loggingError) {
            console.error('[CallValidationErrorHandler] Failed to log error:', loggingError);
        }
    }

    /**
     * Log error to database for monitoring and analysis
     * @param {Object} errorInfo - Error information
     * @returns {Promise<void>}
     */
    async _logErrorToDatabase(errorInfo) {
        try {
            await this.supabase
                .from('receptionist_call_events')
                .insert({
                    organization_id: errorInfo.metadata.organizationId || null,
                    validation_status: 'failed',
                    validation_reasoning: `Error: ${errorInfo.message}`,
                    validation_flags: [errorInfo.category],
                    billing_status: 'error',
                    call_context: {
                        error_category: errorInfo.category,
                        error_severity: errorInfo.severity,
                        error_context: errorInfo.context,
                        error_id: errorInfo.id
                    },
                    validation_metadata: {
                        error_details: {
                            category: errorInfo.category,
                            severity: errorInfo.severity,
                            stack: errorInfo.stack?.substring(0, 1000), // Truncate stack trace
                            metadata: errorInfo.metadata
                        }
                    },
                    processed_at: errorInfo.timestamp,
                    processed_by: 'error_handler'
                });
        } catch (dbError) {
            console.error('[CallValidationErrorHandler] Failed to log error to database:', dbError);
        }
    }

    /**
     * Check if error monitoring thresholds are exceeded
     * @param {Object} errorInfo - Error information
     * @returns {Promise<void>}
     */
    async _checkErrorMonitoring(errorInfo) {
        try {
            const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

            // Count recent errors of same category
            const { data: recentErrors, error } = await this.supabase
                .from('receptionist_call_events')
                .select('id, validation_flags, call_context')
                .eq('validation_status', 'failed')
                .gte('processed_at', oneHourAgo)
                .contains('validation_flags', [errorInfo.category]);

            if (error) {
                console.warn('[CallValidationErrorHandler] Failed to check error monitoring:', error);
                return;
            }

            const errorCount = recentErrors?.length || 0;
            const criticalErrors = recentErrors?.filter(e => 
                e.call_context?.error_severity === this.SEVERITY_LEVELS.CRITICAL
            ).length || 0;

            // Check thresholds
            if (errorCount >= this.MONITORING_THRESHOLDS.error_rate_per_hour) {
                await this._sendErrorAlert('high_error_rate', {
                    category: errorInfo.category,
                    count: errorCount,
                    threshold: this.MONITORING_THRESHOLDS.error_rate_per_hour,
                    timeframe: '1 hour'
                });
            }

            if (criticalErrors >= this.MONITORING_THRESHOLDS.critical_errors_per_hour) {
                await this._sendErrorAlert('critical_error_threshold', {
                    category: errorInfo.category,
                    criticalCount: criticalErrors,
                    threshold: this.MONITORING_THRESHOLDS.critical_errors_per_hour,
                    timeframe: '1 hour'
                });
            }

        } catch (monitoringError) {
            console.error('[CallValidationErrorHandler] Error monitoring check failed:', monitoringError);
        }
    }

    /**
     * Send error monitoring alert
     * @param {string} alertType - Type of alert
     * @param {Object} alertData - Alert data
     * @returns {Promise<void>}
     */
    async _sendErrorAlert(alertType, alertData) {
        try {
            billingLog('🚨 Sending error monitoring alert', {
                alertType,
                alertData
            });

            // This could integrate with your notification system
            console.error(`[CallValidationErrorHandler] ALERT - ${alertType}:`, alertData);
            
            // You could extend this to send actual notifications/alerts
            // await notificationService.sendSystemAlert(alertType, alertData);

        } catch (alertError) {
            console.error('[CallValidationErrorHandler] Failed to send error alert:', alertError);
        }
    }

    /**
     * Determine if error should be retried
     * @param {Object} errorInfo - Error information
     * @param {string} retryType - Type of retry
     * @returns {boolean} Whether to retry
     */
    _shouldRetryError(errorInfo, retryType) {
        // Don't retry configuration errors
        if (errorInfo.category === this.ERROR_CATEGORIES.CONFIGURATION_ERROR) {
            return false;
        }

        // Don't retry validation errors (bad data)
        if (errorInfo.category === this.ERROR_CATEGORIES.VALIDATION_ERROR) {
            return false;
        }

        // Always retry database errors
        if (errorInfo.category === this.ERROR_CATEGORIES.DATABASE_ERROR) {
            return true;
        }

        // Retry network errors
        if (errorInfo.category === this.ERROR_CATEGORIES.NETWORK_ERROR) {
            return true;
        }

        // Retry timeout errors for AI analysis
        if (errorInfo.category === this.ERROR_CATEGORIES.TIMEOUT_ERROR && retryType === 'ai_analysis') {
            return true;
        }

        // Don't retry other errors by default
        return false;
    }

    /**
     * Get appropriate log method based on severity
     * @param {string} severity - Error severity
     * @returns {Function} Log method
     */
    _getLogMethod(severity) {
        switch (severity) {
            case this.SEVERITY_LEVELS.CRITICAL:
                return console.error;
            case this.SEVERITY_LEVELS.HIGH:
                return console.error;
            case this.SEVERITY_LEVELS.MEDIUM:
                return console.warn;
            case this.SEVERITY_LEVELS.LOW:
                return console.log;
            default:
                return console.warn;
        }
    }

    /**
     * Increase severity level
     * @param {string} currentSeverity - Current severity
     * @returns {string} Increased severity
     */
    _increaseSeverity(currentSeverity) {
        const severityOrder = [
            this.SEVERITY_LEVELS.LOW,
            this.SEVERITY_LEVELS.MEDIUM,
            this.SEVERITY_LEVELS.HIGH,
            this.SEVERITY_LEVELS.CRITICAL
        ];

        const currentIndex = severityOrder.indexOf(currentSeverity);
        const nextIndex = Math.min(currentIndex + 1, severityOrder.length - 1);
        return severityOrder[nextIndex];
    }

    /**
     * Create circuit breaker for error-prone operations
     * @param {string} operationName - Name of operation
     * @param {number} failureThreshold - Number of failures before opening circuit
     * @param {number} timeout - Timeout before attempting to close circuit
     * @returns {Object} Circuit breaker instance
     */
    createCircuitBreaker(operationName, failureThreshold = 5, timeout = 60000) {
        return {
            operationName,
            failureCount: 0,
            failureThreshold,
            timeout,
            state: 'CLOSED', // CLOSED, OPEN, HALF_OPEN
            lastFailureTime: null,

            async execute(operation) {
                if (this.state === 'OPEN') {
                    if (Date.now() - this.lastFailureTime > this.timeout) {
                        this.state = 'HALF_OPEN';
                        billingLog('🔄 Circuit breaker transitioning to HALF_OPEN', {
                            operationName: this.operationName
                        });
                    } else {
                        throw new Error(`Circuit breaker is OPEN for ${this.operationName}`);
                    }
                }

                try {
                    const result = await operation();
                    
                    if (this.state === 'HALF_OPEN') {
                        this.state = 'CLOSED';
                        this.failureCount = 0;
                        billingLog('✅ Circuit breaker reset to CLOSED', {
                            operationName: this.operationName
                        });
                    }

                    return result;
                } catch (error) {
                    this.failureCount++;
                    this.lastFailureTime = Date.now();

                    if (this.failureCount >= this.failureThreshold) {
                        this.state = 'OPEN';
                        billingLog('🚨 Circuit breaker OPENED', {
                            operationName: this.operationName,
                            failureCount: this.failureCount,
                            threshold: this.failureThreshold
                        });
                    }

                    throw error;
                }
            }
        };
    }

    /**
     * Get error statistics for monitoring dashboard
     * @param {string} organizationId - Organization ID (optional)
     * @param {number} hours - Hours to look back (default: 24)
     * @returns {Promise<Object>} Error statistics
     */
    async getErrorStatistics(organizationId = null, hours = 24) {
        try {
            const startTime = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

            let query = this.supabase
                .from('receptionist_call_events')
                .select('validation_status, validation_flags, call_context, processed_at')
                .eq('validation_status', 'failed')
                .gte('processed_at', startTime);

            if (organizationId) {
                query = query.eq('organization_id', organizationId);
            }

            const { data: errorEvents, error } = await query;

            if (error) {
                throw new Error(`Failed to get error statistics: ${error.message}`);
            }

            const stats = this._calculateErrorStatistics(errorEvents || []);

            return {
                organizationId,
                timeframe: `${hours} hours`,
                startTime,
                endTime: new Date().toISOString(),
                ...stats
            };

        } catch (error) {
            console.error('[CallValidationErrorHandler] Error getting error statistics:', error);
            throw error;
        }
    }

    /**
     * Calculate error statistics from error events
     * @param {Array} errorEvents - Array of error events
     * @returns {Object} Calculated statistics
     */
    _calculateErrorStatistics(errorEvents) {
        const stats = {
            totalErrors: errorEvents.length,
            errorsByCategory: {},
            errorsBySeverity: {},
            errorTrends: [],
            mostCommonErrors: {},
            errorRate: 0
        };

        errorEvents.forEach(event => {
            // Category breakdown
            const category = event.call_context?.error_category || 'unknown';
            stats.errorsByCategory[category] = (stats.errorsByCategory[category] || 0) + 1;

            // Severity breakdown
            const severity = event.call_context?.error_severity || 'unknown';
            stats.errorsBySeverity[severity] = (stats.errorsBySeverity[severity] || 0) + 1;

            // Track validation flags as error types
            if (event.validation_flags) {
                event.validation_flags.forEach(flag => {
                    stats.mostCommonErrors[flag] = (stats.mostCommonErrors[flag] || 0) + 1;
                });
            }
        });

        return stats;
    }
}

// Export singleton instance
const callValidationErrorHandler = new CallValidationErrorHandler();
export default callValidationErrorHandler;

// Also export the class for testing
export { CallValidationErrorHandler };