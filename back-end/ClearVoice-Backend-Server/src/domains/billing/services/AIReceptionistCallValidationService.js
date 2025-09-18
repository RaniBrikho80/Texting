import { createClient } from '@supabase/supabase-js';
import { analyzeInboundCallLegitimacy } from '../../analytics/services/ai-transcript-analyzer.js';
import { billingLog } from '../../../shared/logging-config.js';

/**
 * AI Receptionist Call Validation Service
 * Handles validation and billing for AI receptionist calls based on the new database schema
 * Supports all 4 plan tiers: Starter (50), Basic (200), Professional (600), Enterprise (per-minute)
 */
class AIReceptionistCallValidationService {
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

        // Plan tier configuration
        this.PLAN_CONFIGS = {
            starter: { calls_included: 50, overage_rate_cents: 99 },
            basic: { calls_included: 200, overage_rate_cents: 99 },
            pro: { calls_included: 600, overage_rate_cents: 99 },
            enterprise: { calls_included: -1, overage_rate_cents: 25 } // -1 means unlimited, per-minute billing
        };

        // AI validation thresholds
        this.VALIDATION_THRESHOLDS = {
            minimum_duration: 5, // seconds
            legitimacy_confidence_threshold: 0.6,
            spam_keywords: ['telemarketer', 'robocall', 'automated', 'survey'],
            minimum_interaction_threshold: 10 // seconds of interaction
        };

        // Performance optimization settings
        this.BATCH_SIZE = 50;
        this.RETRY_ATTEMPTS = 3;
        this.VALIDATION_TIMEOUT = 30000; // 30 seconds
    }

    /**
     * Main validation and billing processing for a completed call
     * @param {Object} callData - Call data from webhook or direct call
     * @returns {Promise<Object>} Validation and billing result
     */
    async validateAndProcessCall(callData) {
        const startTime = Date.now();
        billingLog('🎯 Starting call validation and processing', { 
            callId: callData.call_id || callData.ultravox_call_id,
            organizationId: callData.organization_id 
        });

        try {
            // 1. Validate input data
            const validationResult = await this._validateCallData(callData);
            if (!validationResult.isValid) {
                return this._createErrorResponse('invalid_call_data', validationResult.errors);
            }

            // 2. Check organization quota status
            const quotaStatus = await this.checkOrganizationQuotaStatus(callData.organization_id);
            if (!quotaStatus.canProcessCall) {
                return this._createErrorResponse('quota_exceeded', quotaStatus);
            }

            // 3. Perform AI validation with fallback rules
            const aiValidation = await this._performAIValidation(callData);
            
            // 4. Apply rule-based fallback validation if AI fails
            const finalValidation = aiValidation.success ? 
                aiValidation : 
                await this._performRuleBasedValidation(callData);

            // 5. Process billing based on validation results
            const billingResult = await this.processBillingForCall(finalValidation, quotaStatus);

            // 6. Record call event in database
            const callEvent = await this._recordCallEvent(callData, finalValidation, billingResult);

            const processingTime = Date.now() - startTime;
            billingLog('✅ Call validation and processing completed', {
                callId: callData.call_id || callData.ultravox_call_id,
                processingTimeMs: processingTime,
                isLegitimate: finalValidation.isLegitimate,
                billingStatus: billingResult.status
            });

            return {
                success: true,
                validationResult: finalValidation,
                billingResult,
                callEvent,
                quotaStatus,
                processingTimeMs: processingTime
            };

        } catch (error) {
            const processingTime = Date.now() - startTime;
            console.error('[AIReceptionistCallValidationService] Error processing call:', error);
            billingLog('❌ Call validation failed', {
                callId: callData.call_id || callData.ultravox_call_id,
                error: error.message,
                processingTimeMs: processingTime
            });

            // Record failed validation attempt
            await this._recordFailedValidation(callData, error);

            return this._createErrorResponse('validation_failed', {
                error: error.message,
                processingTimeMs: processingTime
            });
        }
    }

    /**
     * Check organization's quota status and availability
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Quota status and availability
     */
    async checkOrganizationQuotaStatus(organizationId) {
        try {
            billingLog('📊 Checking organization quota status', { organizationId });

            // Get current quota using database function
            const { data: quotaData, error } = await this.supabase
                .rpc('get_current_quota_for_organization', {
                    p_organization_id: organizationId
                });

            if (error) {
                throw new Error(`Failed to get quota: ${error.message}`);
            }

            if (!quotaData || quotaData.length === 0) {
                // No quota record exists, create one for current billing period
                billingLog('⚠️ No quota record found, creating new one', { organizationId });
                const newQuota = await this._createCurrentBillingPeriodQuota(organizationId);
                return {
                    canProcessCall: true,
                    quotaRecord: newQuota,
                    remainingCalls: newQuota.calls_included,
                    usedCalls: 0,
                    quotaStatus: 'normal',
                    isUnlimited: newQuota.is_unlimited
                };
            }

            const quota = quotaData[0];
            const canProcessCall = quota.is_unlimited || quota.calls_remaining > 0;

            billingLog('📈 Quota status retrieved', {
                organizationId,
                canProcessCall,
                remainingCalls: quota.calls_remaining,
                usedCalls: quota.legitimate_calls_used,
                quotaStatus: quota.quota_status,
                isUnlimited: quota.is_unlimited
            });

            return {
                canProcessCall,
                quotaRecord: quota,
                remainingCalls: quota.calls_remaining,
                usedCalls: quota.legitimate_calls_used,
                quotaStatus: quota.quota_status,
                isUnlimited: quota.is_unlimited
            };

        } catch (error) {
            console.error('[AIReceptionistCallValidationService] Error checking quota:', error);
            // In case of error, allow processing but log the issue
            return {
                canProcessCall: true,
                quotaRecord: null,
                remainingCalls: null,
                usedCalls: null,
                quotaStatus: 'error',
                isUnlimited: false,
                error: error.message
            };
        }
    }

    /**
     * Process billing for a validated call
     * @param {Object} validationResult - AI validation results
     * @param {Object} organizationQuota - Organization quota information
     * @returns {Promise<Object>} Billing processing result
     */
    async processBillingForCall(validationResult, organizationQuota) {
        try {
            billingLog('💰 Processing billing for call', {
                isLegitimate: validationResult.isLegitimate,
                planTier: organizationQuota.quotaRecord?.plan_tier
            });

            if (!validationResult.isLegitimate) {
                billingLog('🚫 Call not legitimate - no billing applied');
                return {
                    status: 'excluded',
                    reason: 'illegitimate_call',
                    quotaImpact: 0,
                    overageChargeCents: 0,
                    cost: 0
                };
            }

            const quota = organizationQuota.quotaRecord;
            if (!quota) {
                throw new Error('No quota record available for billing');
            }

            // Handle different plan tiers
            if (quota.is_unlimited) {
                // Enterprise plan - per-minute billing
                const durationMinutes = Math.ceil(validationResult.callDuration / 60);
                const costCents = durationMinutes * quota.overage_rate_cents;

                billingLog('💼 Enterprise plan billing', {
                    durationMinutes,
                    ratePerMinute: quota.overage_rate_cents,
                    totalCostCents: costCents
                });

                // Update quota usage
                await this._updateQuotaUsage(quota.organization_id, true, costCents);

                return {
                    status: 'counted',
                    reason: 'enterprise_per_minute',
                    quotaImpact: 1,
                    overageChargeCents: costCents,
                    cost: costCents / 100,
                    durationMinutes
                };
            } else {
                // Standard plans - call counting with overage
                const remainingCalls = quota.calls_included - quota.legitimate_calls_used;
                
                if (remainingCalls > 0) {
                    // Within quota limits
                    billingLog('✅ Within quota limits', { remainingCalls });
                    await this._updateQuotaUsage(quota.organization_id, true, 0);
                    
                    return {
                        status: 'counted',
                        reason: 'within_quota',
                        quotaImpact: 1,
                        overageChargeCents: 0,
                        cost: 0,
                        remainingAfter: remainingCalls - 1
                    };
                } else {
                    // Overage billing
                    const overageCost = quota.overage_rate_cents;
                    billingLog('⚠️ Overage billing applied', { overageCost });
                    
                    await this._updateQuotaUsage(quota.organization_id, true, overageCost);
                    
                    return {
                        status: 'overage',
                        reason: 'quota_exceeded',
                        quotaImpact: 1,
                        overageChargeCents: overageCost,
                        cost: overageCost / 100,
                        remainingAfter: 0
                    };
                }
            }

        } catch (error) {
            console.error('[AIReceptionistCallValidationService] Error processing billing:', error);
            return {
                status: 'error',
                reason: 'billing_error',
                quotaImpact: 0,
                overageChargeCents: 0,
                cost: 0,
                error: error.message
            };
        }
    }

    /**
     * Perform AI validation with enhanced receptionist-specific rules
     * @param {Object} callData - Call data including transcript
     * @returns {Promise<Object>} AI validation result
     */
    async _performAIValidation(callData) {
        const startTime = Date.now();
        
        try {
            billingLog('🤖 Starting AI validation', {
                hasTranscript: !!callData.transcript,
                duration: callData.call_duration
            });

            // Quick duration check
            if (callData.call_duration < this.VALIDATION_THRESHOLDS.minimum_duration) {
                return {
                    success: true,
                    isLegitimate: false,
                    confidence: 0.95,
                    reasoning: 'Call too short to be legitimate business interaction',
                    category: 'short_call',
                    flags: ['short_duration'],
                    processingTimeMs: Date.now() - startTime,
                    method: 'rule_based_duration'
                };
            }

            // Use existing AI analyzer with timeout
            const analysisPromise = analyzeInboundCallLegitimacy(
                callData.transcript || '',
                callData.call_duration
            );

            const timeoutPromise = new Promise((_, reject) => {
                setTimeout(() => reject(new Error('AI validation timeout')), this.VALIDATION_TIMEOUT);
            });

            const analysis = await Promise.race([analysisPromise, timeoutPromise]);

            const processingTime = Date.now() - startTime;
            billingLog('🎯 AI validation completed', {
                isLegitimate: analysis.isLegitimate,
                confidence: analysis.confidence,
                processingTimeMs: processingTime
            });

            return {
                success: true,
                isLegitimate: analysis.isLegitimate,
                confidence: analysis.confidence,
                reasoning: analysis.reasoning,
                category: analysis.category || 'unknown',
                flags: this._extractValidationFlags(callData, analysis),
                processingTimeMs: processingTime,
                method: 'ai_analysis',
                callDuration: callData.call_duration
            };

        } catch (error) {
            const processingTime = Date.now() - startTime;
            console.warn('[AIReceptionistCallValidationService] AI validation failed:', error.message);
            
            return {
                success: false,
                error: error.message,
                processingTimeMs: processingTime,
                method: 'ai_analysis_failed'
            };
        }
    }

    /**
     * Perform rule-based validation as fallback when AI fails
     * @param {Object} callData - Call data
     * @returns {Promise<Object>} Rule-based validation result
     */
    async _performRuleBasedValidation(callData) {
        const startTime = Date.now();
        
        try {
            billingLog('📋 Performing rule-based validation fallback');

            const flags = [];
            let isLegitimate = true;
            let confidence = 0.7; // Default confidence for rule-based
            let reasoning = 'Rule-based validation - ';

            // Duration rules
            if (callData.call_duration < this.VALIDATION_THRESHOLDS.minimum_duration) {
                isLegitimate = false;
                confidence = 0.9;
                reasoning += 'Call too short';
                flags.push('short_duration');
            } else if (callData.call_duration < this.VALIDATION_THRESHOLDS.minimum_interaction_threshold) {
                confidence = 0.6;
                reasoning += 'Very brief interaction';
                flags.push('brief_interaction');
            }

            // Transcript rules (if available)
            if (callData.transcript) {
                const transcript = callData.transcript.toLowerCase();
                
                // Check for spam keywords
                const spamKeywords = this.VALIDATION_THRESHOLDS.spam_keywords.filter(
                    keyword => transcript.includes(keyword)
                );
                
                if (spamKeywords.length > 0) {
                    isLegitimate = false;
                    confidence = 0.85;
                    reasoning += `Spam indicators: ${spamKeywords.join(', ')}`;
                    flags.push('spam_keywords');
                }

                // Check for minimal content
                if (transcript.length < 50) {
                    confidence = Math.min(confidence, 0.5);
                    reasoning += 'Minimal transcript content';
                    flags.push('minimal_content');
                }
            } else {
                // No transcript available
                confidence = Math.min(confidence, 0.6);
                reasoning += 'No transcript available for analysis';
                flags.push('no_transcript');
            }

            // Time-based rules (business hours, etc.)
            const callTime = new Date(callData.call_start_time || Date.now());
            const hour = callTime.getHours();
            
            if (hour < 8 || hour > 20) {
                confidence = Math.min(confidence, 0.7);
                reasoning += `, Off-hours call (${hour}:00)`;
                flags.push('off_hours');
            }

            const processingTime = Date.now() - startTime;
            
            billingLog('✅ Rule-based validation completed', {
                isLegitimate,
                confidence,
                flags: flags.length,
                processingTimeMs: processingTime
            });

            return {
                success: true,
                isLegitimate,
                confidence,
                reasoning,
                category: isLegitimate ? 'legitimate' : 'suspicious',
                flags,
                processingTimeMs: processingTime,
                method: 'rule_based_fallback',
                callDuration: callData.call_duration
            };

        } catch (error) {
            const processingTime = Date.now() - startTime;
            console.error('[AIReceptionistCallValidationService] Rule-based validation failed:', error);
            
            // Ultimate fallback - assume legitimate with low confidence
            return {
                success: true,
                isLegitimate: true,
                confidence: 0.3,
                reasoning: 'Fallback validation failed - defaulting to legitimate',
                category: 'fallback_default',
                flags: ['validation_error'],
                processingTimeMs: processingTime,
                method: 'ultimate_fallback',
                error: error.message
            };
        }
    }

    /**
     * Record call event in the database
     * @param {Object} callData - Original call data
     * @param {Object} validationResult - Validation results
     * @param {Object} billingResult - Billing results
     * @returns {Promise<Object>} Recorded call event
     */
    async _recordCallEvent(callData, validationResult, billingResult) {
        try {
            billingLog('📝 Recording call event', {
                callId: callData.call_id,
                isLegitimate: validationResult.isLegitimate
            });

            const callEventData = {
                organization_id: callData.organization_id,
                call_id: callData.call_id || null,
                ultravox_call_id: callData.ultravox_call_id || null,
                twilio_call_sid: callData.twilio_call_sid || null,
                call_start_time: callData.call_start_time || new Date().toISOString(),
                call_end_time: callData.call_end_time || new Date().toISOString(),
                call_duration_seconds: callData.call_duration || 0,
                caller_phone_number: callData.caller_phone_number || callData.from || '',
                called_phone_number: callData.called_phone_number || callData.to || '',
                ai_agent_id: callData.ai_agent_id || null,
                
                // Validation results
                validation_status: 'completed',
                is_legitimate_call: validationResult.isLegitimate,
                legitimacy_confidence: validationResult.confidence,
                call_category: validationResult.category,
                validation_reasoning: validationResult.reasoning,
                validation_flags: validationResult.flags || [],
                
                // Billing results
                billing_status: billingResult.status,
                quota_impact: billingResult.quotaImpact || 0,
                overage_charge_cents: billingResult.overageChargeCents || 0,
                billing_notes: billingResult.reason,
                
                // Performance metrics
                validation_processing_time_ms: validationResult.processingTimeMs,
                
                // Metadata
                call_context: callData.metadata || {},
                validation_metadata: {
                    method: validationResult.method,
                    ai_analysis_success: validationResult.method.includes('ai'),
                    flags: validationResult.flags,
                    confidence_threshold_met: validationResult.confidence >= this.VALIDATION_THRESHOLDS.legitimacy_confidence_threshold
                },
                
                processed_at: new Date().toISOString(),
                processed_by: 'ai_validation_service'
            };

            const { data: callEvent, error } = await this.supabase
                .from('receptionist_call_events')
                .insert(callEventData)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to record call event: ${error.message}`);
            }

            billingLog('✅ Call event recorded successfully', {
                eventId: callEvent.id,
                organizationId: callEvent.organization_id
            });

            return callEvent;

        } catch (error) {
            console.error('[AIReceptionistCallValidationService] Failed to record call event:', error);
            // Don't throw - validation should succeed even if recording fails
            return {
                error: error.message,
                timestamp: new Date().toISOString()
            };
        }
    }

    /**
     * Update quota usage atomically
     * @param {string} organizationId - Organization ID
     * @param {boolean} isLegitimate - Whether call is legitimate
     * @param {number} overageChargeCents - Overage charge in cents
     * @returns {Promise<boolean>} Success status
     */
    async _updateQuotaUsage(organizationId, isLegitimate, overageChargeCents = 0) {
        try {
            const { data, error } = await this.supabase
                .rpc('update_quota_usage', {
                    p_organization_id: organizationId,
                    p_is_legitimate: isLegitimate,
                    p_overage_charge_cents: overageChargeCents
                });

            if (error) {
                throw new Error(`Failed to update quota: ${error.message}`);
            }

            return data;
        } catch (error) {
            console.error('[AIReceptionistCallValidationService] Error updating quota usage:', error);
            throw error;
        }
    }

    /**
     * Create quota record for current billing period
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Created quota record
     */
    async _createCurrentBillingPeriodQuota(organizationId) {
        try {
            const now = new Date();
            const billingStart = new Date(now.getFullYear(), now.getMonth(), 1);
            const billingEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

            const { data, error } = await this.supabase
                .rpc('create_billing_period_quota', {
                    p_organization_id: organizationId,
                    p_billing_start: billingStart.toISOString().split('T')[0],
                    p_billing_end: billingEnd.toISOString().split('T')[0],
                    p_subscription_plan_id: null
                });

            if (error) {
                throw new Error(`Failed to create quota: ${error.message}`);
            }

            return data;
        } catch (error) {
            console.error('[AIReceptionistCallValidationService] Error creating quota:', error);
            throw error;
        }
    }

    /**
     * Validate input call data
     * @param {Object} callData - Call data to validate
     * @returns {Object} Validation result
     */
    _validateCallData(callData) {
        const errors = [];

        if (!callData.organization_id) {
            errors.push('Missing organization_id');
        }

        if (!callData.call_duration && callData.call_duration !== 0) {
            errors.push('Missing call_duration');
        }

        if (!callData.caller_phone_number && !callData.from) {
            errors.push('Missing caller phone number');
        }

        if (!callData.called_phone_number && !callData.to) {
            errors.push('Missing called phone number');
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }

    /**
     * Extract validation flags from call data and analysis
     * @param {Object} callData - Call data
     * @param {Object} analysis - AI analysis result
     * @returns {Array} Validation flags
     */
    _extractValidationFlags(callData, analysis) {
        const flags = [];

        if (callData.call_duration < this.VALIDATION_THRESHOLDS.minimum_duration) {
            flags.push('short_duration');
        }

        if (callData.call_duration < this.VALIDATION_THRESHOLDS.minimum_interaction_threshold) {
            flags.push('brief_interaction');
        }

        if (!callData.transcript || callData.transcript.length < 50) {
            flags.push('minimal_transcript');
        }

        if (analysis.confidence < this.VALIDATION_THRESHOLDS.legitimacy_confidence_threshold) {
            flags.push('low_confidence');
        }

        return flags;
    }

    /**
     * Record failed validation attempt
     * @param {Object} callData - Call data
     * @param {Error} error - Error that occurred
     * @returns {Promise<void>}
     */
    async _recordFailedValidation(callData, error) {
        try {
            await this.supabase
                .from('receptionist_call_events')
                .insert({
                    organization_id: callData.organization_id,
                    call_id: callData.call_id || null,
                    ultravox_call_id: callData.ultravox_call_id || null,
                    validation_status: 'failed',
                    validation_reasoning: `Validation failed: ${error.message}`,
                    validation_flags: ['validation_error'],
                    billing_status: 'error',
                    processed_at: new Date().toISOString(),
                    processed_by: 'ai_validation_service'
                });
        } catch (recordError) {
            console.error('[AIReceptionistCallValidationService] Failed to record error:', recordError);
        }
    }

    /**
     * Create standardized error response
     * @param {string} reason - Error reason
     * @param {Object} details - Error details
     * @returns {Object} Error response
     */
    _createErrorResponse(reason, details) {
        return {
            success: false,
            error: reason,
            details,
            timestamp: new Date().toISOString()
        };
    }
}

// Export singleton instance
const aiReceptionistCallValidationService = new AIReceptionistCallValidationService();
export default aiReceptionistCallValidationService;

// Also export the class for testing
export { AIReceptionistCallValidationService };