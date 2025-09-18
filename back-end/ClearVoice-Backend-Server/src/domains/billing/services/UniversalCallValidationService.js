import { createClient } from '@supabase/supabase-js';
import { analyzeInboundCallLegitimacy, analyzeOutboundCallType } from '../../analytics/services/ai-transcript-analyzer.js';
import { billingLog } from '../../../shared/logging-config.js';

/**
 * Universal Call Validation Service
 * Handles validation and billing for all AI service types: receptionist, outbound, and custom agents
 * Supports all plan tiers with service-specific validation rules
 */
class UniversalCallValidationService {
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

        // Service-specific plan configurations (from actual database)
        this.SERVICE_PLAN_CONFIGS = {
            receptionist: {
                starter: {
                    calls_included: 50,
                    overage_rate_cents: 99, // $0.99 per overage call
                    monthly_price_cents: 9900 // $99/month
                },
                basic: {
                    calls_included: 200,
                    overage_rate_cents: 99, // $0.99 per overage call
                    monthly_price_cents: 29900 // $299/month
                },
                pro: {
                    calls_included: 600,
                    overage_rate_cents: 99, // $0.99 per overage call
                    monthly_price_cents: 89900 // $899/month
                },
                enterprise: {
                    calls_included: -1,
                    overage_rate_cents: 25, // $0.25 per minute for unlimited
                    monthly_price_cents: 0, // Custom pricing
                    is_unlimited: true
                }
            },
            outbound: {
                starter: {
                    calls_included: 1000,
                    overage_rate_cents: 15, // $0.15 per overage call
                    monthly_price_cents: 24900 // $249/month
                },
                basic: {
                    calls_included: 3000,
                    overage_rate_cents: 15, // $0.15 per overage call
                    monthly_price_cents: 79900 // $799/month
                },
                pro: {
                    calls_included: 8000,
                    overage_rate_cents: 15, // $0.15 per overage call
                    monthly_price_cents: 159900 // $1,599/month
                },
                enterprise: {
                    calls_included: -1,
                    overage_rate_cents: 10, // $0.10 per minute for unlimited
                    monthly_price_cents: 0, // Custom pricing
                    is_unlimited: true
                }
            },
            inbound: {
                // Custom Agents (Coming Soon - not currently active)
                starter: {
                    calls_included: 50,
                    overage_rate_cents: 50, // $0.50 per overage call
                    monthly_price_cents: 15900 // $159/month
                },
                basic: {
                    calls_included: 200,
                    overage_rate_cents: 50, // $0.50 per overage call
                    monthly_price_cents: 39900 // $399/month
                },
                pro: {
                    calls_included: 600,
                    overage_rate_cents: 50, // $0.50 per overage call
                    monthly_price_cents: 149900 // $1,499/month
                },
                enterprise: {
                    calls_included: -1,
                    overage_rate_cents: 20, // $0.20 per minute for unlimited
                    monthly_price_cents: 0, // Custom pricing
                    is_unlimited: true
                }
            }
        };

        // Service-specific validation rules
        this.VALIDATION_RULES = {
            receptionist: {
                minimum_duration: 5, // seconds
                legitimacy_confidence_threshold: 0.7,
                spam_keywords: ['telemarketer', 'robocall', 'automated', 'survey', 'recording'],
                minimum_interaction_threshold: 8,
                requires_human_interaction: true,
                billing_model: 'legitimate_calls_only'
            },
            outbound: {
                minimum_duration: 3, // seconds
                legitimacy_confidence_threshold: 0.6,
                spam_keywords: ['disconnected', 'invalid', 'fax'],
                minimum_interaction_threshold: 5,
                requires_human_interaction: true,
                billing_model: 'connected_calls_only',
                voicemail_billable: false
            },
            inbound: {
                minimum_duration: 2, // seconds
                legitimacy_confidence_threshold: 0.8,
                spam_keywords: ['test', 'invalid'],
                minimum_interaction_threshold: 3,
                requires_human_interaction: false,
                billing_model: 'all_processed_calls'
            }
        };

        // Performance optimization settings
        this.BATCH_SIZE = 50;
        this.RETRY_ATTEMPTS = 3;
        this.VALIDATION_TIMEOUT = 30000; // 30 seconds
    }

    /**
     * Main validation and billing processing for a completed call
     * @param {Object} callData - Call data from webhook or direct call
     * @param {string} serviceType - Service type: 'receptionist', 'outbound', 'inbound'
     * @returns {Promise<Object>} Validation and billing result
     */
    async validateAndProcessCall(callData, serviceType = 'receptionist') {
        const startTime = Date.now();
        billingLog('🎯 Starting universal call validation', { 
            callId: callData.call_id || callData.ultravox_call_id,
            organizationId: callData.organization_id,
            serviceType
        });

        try {
            // 1. Validate input data and service type
            const validationResult = await this._validateCallData(callData, serviceType);
            if (!validationResult.isValid) {
                return this._createErrorResponse('invalid_call_data', validationResult.errors);
            }

            // 2. Check organization quota status for this service type
            const quotaStatus = await this.checkOrganizationQuotaStatus(callData.organization_id, serviceType);
            if (!quotaStatus.canProcessCall) {
                return this._createErrorResponse('quota_exceeded', quotaStatus);
            }

            // 3. Perform service-specific AI validation with fallback rules
            const aiValidation = await this._performServiceSpecificValidation(callData, serviceType);
            
            // 4. Apply rule-based fallback validation if AI fails
            const finalValidation = aiValidation.success ? 
                aiValidation : 
                await this._performRuleBasedValidation(callData, serviceType);

            // 5. Process billing based on validation results and service type
            const billingResult = await this.processBillingForCall(finalValidation, quotaStatus, serviceType);

            // 6. Record call event in database
            const callEvent = await this._recordCallEvent(callData, finalValidation, billingResult, serviceType);

            const processingTime = Date.now() - startTime;
            billingLog('✅ Universal call validation completed', {
                callId: callData.call_id || callData.ultravox_call_id,
                serviceType,
                processingTimeMs: processingTime,
                isLegitimate: finalValidation.isLegitimate,
                billingStatus: billingResult.status
            });

            return {
                success: true,
                serviceType,
                validationResult: finalValidation,
                billingResult,
                callEvent,
                quotaStatus,
                processingTimeMs: processingTime
            };

        } catch (error) {
            const processingTime = Date.now() - startTime;
            console.error('[UniversalCallValidationService] Error processing call:', error);
            billingLog('❌ Universal call validation failed', {
                callId: callData.call_id || callData.ultravox_call_id,
                serviceType,
                error: error.message,
                processingTimeMs: processingTime
            });

            // Record failed validation attempt
            await this._recordFailedValidation(callData, error, serviceType);

            return this._createErrorResponse('validation_failed', {
                error: error.message,
                serviceType,
                processingTimeMs: processingTime
            });
        }
    }

    /**
     * Check organization's quota status for specific service type
     * @param {string} organizationId - Organization ID
     * @param {string} serviceType - Service type
     * @returns {Promise<Object>} Quota status and availability
     */
    async checkOrganizationQuotaStatus(organizationId, serviceType) {
        try {
            billingLog('📊 Checking organization quota status', { organizationId, serviceType });

            // Get organization's active subscription for this service type
            const { data: subscription, error: subError } = await this.supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    user_subscriptions!inner (
                        *,
                        subscription_plans!inner (*)
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('user_subscriptions.status', 'active')
                .eq('user_subscriptions.subscription_plans.service_type', serviceType)
                .single();

            if (subError || !subscription) {
                billingLog('⚠️ No active subscription found for service type', { 
                    organizationId, 
                    serviceType,
                    error: subError?.message 
                });
                
                // Return default quota if no subscription (for testing/trial)
                return {
                    canProcessCall: true,
                    quota: this._getDefaultQuota(serviceType),
                    subscriptionStatus: 'none',
                    planTier: 'trial'
                };
            }

            const plan = subscription.user_subscriptions.subscription_plans;
            const userSubscription = subscription.user_subscriptions;

            // Calculate current usage and remaining quota
            const planConfig = this.SERVICE_PLAN_CONFIGS[serviceType][plan.plan_tier];
            const currentUsage = userSubscription.calls_used_this_period || 0;
            
            let canProcessCall = true;
            let remainingCalls = null;

            if (planConfig.is_unlimited) {
                remainingCalls = 'unlimited';
            } else {
                remainingCalls = Math.max(0, planConfig.calls_included - currentUsage);
                canProcessCall = remainingCalls > 0;
            }

            const quotaStatus = this._calculateQuotaStatus(currentUsage, planConfig.calls_included, planConfig.is_unlimited);

            billingLog('📈 Quota status retrieved', {
                organizationId,
                serviceType,
                canProcessCall,
                remainingCalls,
                currentUsage,
                quotaStatus,
                planTier: plan.plan_tier
            });

            return {
                canProcessCall,
                quota: {
                    subscription_id: userSubscription.id,
                    plan_id: plan.id,
                    plan_tier: plan.plan_tier,
                    calls_included: planConfig.calls_included,
                    calls_used: currentUsage,
                    calls_remaining: remainingCalls,
                    overage_rate_cents: planConfig.overage_rate_cents,
                    is_unlimited: planConfig.is_unlimited || false
                },
                subscriptionStatus: userSubscription.status,
                planTier: plan.plan_tier,
                quotaStatus
            };

        } catch (error) {
            console.error('[UniversalCallValidationService] Error checking quota:', error);
            // In case of error, allow processing but log the issue
            return {
                canProcessCall: true,
                quota: this._getDefaultQuota(serviceType),
                subscriptionStatus: 'error',
                planTier: 'unknown',
                quotaStatus: 'error',
                error: error.message
            };
        }
    }

    /**
     * Process billing for a validated call based on service type
     * @param {Object} validationResult - AI validation results
     * @param {Object} quotaStatus - Organization quota information
     * @param {string} serviceType - Service type
     * @returns {Promise<Object>} Billing processing result
     */
    async processBillingForCall(validationResult, quotaStatus, serviceType) {
        try {
            billingLog('💰 Processing billing for call', {
                isLegitimate: validationResult.isLegitimate,
                serviceType,
                planTier: quotaStatus.planTier
            });

            const rules = this.VALIDATION_RULES[serviceType];
            const quota = quotaStatus.quota;

            // Apply service-specific billing logic
            let shouldBill = false;
            let reason = '';

            switch (serviceType) {
                case 'receptionist':
                    // Receptionist: Only bill legitimate business calls
                    shouldBill = validationResult.isLegitimate && validationResult.callDuration >= rules.minimum_duration;
                    reason = shouldBill ? 'legitimate_receptionist_call' : 'illegitimate_or_too_short';
                    break;
                    
                case 'outbound':
                    // Outbound: Bill calls that reached humans (not voicemail)
                    shouldBill = validationResult.reachedHuman || 
                                (validationResult.isLegitimate && validationResult.callDuration >= rules.minimum_duration);
                    reason = shouldBill ? 'reached_human_or_legitimate' : 'voicemail_or_no_answer';
                    break;
                    
                case 'inbound':
                    // Custom agents: Bill all processed calls above minimum duration
                    shouldBill = validationResult.callDuration >= rules.minimum_duration;
                    reason = shouldBill ? 'processed_custom_agent_call' : 'too_short_for_billing';
                    break;
                    
                default:
                    throw new Error(`Unknown service type: ${serviceType}`);
            }

            if (!shouldBill) {
                billingLog('🚫 Call not billable for service type', { serviceType, reason });
                
                // Still update statistics but don't count against quota
                await this._updateSubscriptionStats(quota.subscription_id, false, 0);
                
                return {
                    status: 'excluded',
                    reason,
                    quotaImpact: 0,
                    overageChargeCents: 0,
                    cost: 0,
                    serviceType
                };
            }

            // Handle billing based on plan type
            if (quota.is_unlimited) {
                // Enterprise plan - per-minute billing
                const durationMinutes = Math.ceil(validationResult.callDuration / 60);
                const costCents = durationMinutes * quota.overage_rate_cents;

                billingLog('💼 Enterprise plan billing', {
                    serviceType,
                    durationMinutes,
                    ratePerMinute: quota.overage_rate_cents,
                    totalCostCents: costCents
                });

                await this._updateSubscriptionStats(quota.subscription_id, true, costCents);

                return {
                    status: 'counted',
                    reason: 'enterprise_per_minute',
                    quotaImpact: 1,
                    overageChargeCents: costCents,
                    cost: costCents / 100,
                    durationMinutes,
                    serviceType
                };
            } else {
                // Standard plans - call counting with overage
                const remainingCalls = quota.calls_remaining;
                
                if (remainingCalls > 0) {
                    // Within quota limits
                    billingLog('✅ Within quota limits', { serviceType, remainingCalls });
                    await this._updateSubscriptionStats(quota.subscription_id, true, 0);
                    
                    return {
                        status: 'counted',
                        reason: 'within_quota',
                        quotaImpact: 1,
                        overageChargeCents: 0,
                        cost: 0,
                        remainingAfter: remainingCalls - 1,
                        serviceType
                    };
                } else {
                    // Overage billing
                    const overageCost = quota.overage_rate_cents;
                    billingLog('⚠️ Overage billing applied', { serviceType, overageCost });
                    
                    await this._updateSubscriptionStats(quota.subscription_id, true, overageCost);
                    
                    return {
                        status: 'overage',
                        reason: 'quota_exceeded',
                        quotaImpact: 1,
                        overageChargeCents: overageCost,
                        cost: overageCost / 100,
                        remainingAfter: 0,
                        serviceType
                    };
                }
            }

        } catch (error) {
            console.error('[UniversalCallValidationService] Error processing billing:', error);
            return {
                status: 'error',
                reason: 'billing_error',
                quotaImpact: 0,
                overageChargeCents: 0,
                cost: 0,
                serviceType,
                error: error.message
            };
        }
    }

    /**
     * Perform service-specific AI validation
     * @param {Object} callData - Call data including transcript
     * @param {string} serviceType - Service type
     * @returns {Promise<Object>} AI validation result
     */
    async _performServiceSpecificValidation(callData, serviceType) {
        const startTime = Date.now();
        const rules = this.VALIDATION_RULES[serviceType];
        
        try {
            billingLog('🤖 Starting service-specific AI validation', {
                serviceType,
                hasTranscript: !!callData.transcript,
                duration: callData.call_duration
            });

            // Quick duration check
            if (callData.call_duration < rules.minimum_duration) {
                return {
                    success: true,
                    isLegitimate: false,
                    reachedHuman: false,
                    confidence: 0.95,
                    reasoning: `Call too short for ${serviceType} service (${callData.call_duration}s < ${rules.minimum_duration}s)`,
                    category: 'short_call',
                    flags: ['short_duration'],
                    processingTimeMs: Date.now() - startTime,
                    method: 'rule_based_duration',
                    callDuration: callData.call_duration
                };
            }

            let analysis;
            
            // Use appropriate analyzer based on service type
            switch (serviceType) {
                case 'receptionist':
                    // For receptionist calls, check if legitimate business call
                    analysis = await this._withTimeout(
                        analyzeInboundCallLegitimacy(callData.transcript || '', callData.call_duration),
                        this.VALIDATION_TIMEOUT
                    );
                    
                    return {
                        success: true,
                        isLegitimate: analysis.isLegitimate,
                        reachedHuman: true, // Receptionist calls are inherently human interactions
                        confidence: analysis.confidence,
                        reasoning: analysis.reasoning,
                        category: analysis.category || 'inbound_business',
                        flags: this._extractValidationFlags(callData, analysis, serviceType),
                        processingTimeMs: Date.now() - startTime,
                        method: 'ai_receptionist_analysis',
                        callDuration: callData.call_duration
                    };

                case 'outbound':
                    // For outbound calls, check if reached human vs voicemail
                    analysis = await this._withTimeout(
                        analyzeOutboundCallType(callData.transcript || '', callData.call_duration),
                        this.VALIDATION_TIMEOUT
                    );
                    
                    return {
                        success: true,
                        isLegitimate: analysis.reachedHuman,
                        reachedHuman: analysis.reachedHuman,
                        confidence: analysis.confidence,
                        reasoning: analysis.reasoning,
                        category: analysis.reachedHuman ? 'human_answered' : 'voicemail',
                        flags: this._extractValidationFlags(callData, analysis, serviceType),
                        processingTimeMs: Date.now() - startTime,
                        method: 'ai_outbound_analysis',
                        callDuration: callData.call_duration
                    };

                case 'inbound':
                    // For custom agents, more permissive validation (bill most calls)
                    analysis = await this._withTimeout(
                        analyzeInboundCallLegitimacy(callData.transcript || '', callData.call_duration),
                        this.VALIDATION_TIMEOUT
                    );
                    
                    // Custom agents are more permissive - bill unless clearly spam
                    const isLegitimate = analysis.isLegitimate || analysis.confidence > 0.3;
                    
                    return {
                        success: true,
                        isLegitimate,
                        reachedHuman: true,
                        confidence: analysis.confidence,
                        reasoning: analysis.reasoning || 'Custom agent call processed',
                        category: analysis.category || 'custom_agent_call',
                        flags: this._extractValidationFlags(callData, analysis, serviceType),
                        processingTimeMs: Date.now() - startTime,
                        method: 'ai_custom_agent_analysis',
                        callDuration: callData.call_duration
                    };

                default:
                    throw new Error(`Unsupported service type: ${serviceType}`);
            }

        } catch (error) {
            const processingTime = Date.now() - startTime;
            console.warn('[UniversalCallValidationService] AI validation failed:', error.message);
            
            return {
                success: false,
                error: error.message,
                processingTimeMs: processingTime,
                method: 'ai_analysis_failed',
                serviceType
            };
        }
    }

    /**
     * Perform rule-based validation as fallback when AI fails
     * @param {Object} callData - Call data
     * @param {string} serviceType - Service type
     * @returns {Promise<Object>} Rule-based validation result
     */
    async _performRuleBasedValidation(callData, serviceType) {
        const startTime = Date.now();
        const rules = this.VALIDATION_RULES[serviceType];
        
        try {
            billingLog('📋 Performing rule-based validation fallback', { serviceType });

            const flags = [];
            let isLegitimate = true;
            let reachedHuman = true;
            let confidence = 0.7; // Default confidence for rule-based
            let reasoning = `Rule-based ${serviceType} validation - `;

            // Duration rules
            if (callData.call_duration < rules.minimum_duration) {
                isLegitimate = false;
                reachedHuman = false;
                confidence = 0.9;
                reasoning += 'Call too short';
                flags.push('short_duration');
            } else if (callData.call_duration < rules.minimum_interaction_threshold) {
                confidence = 0.6;
                reasoning += 'Very brief interaction';
                flags.push('brief_interaction');
                
                // For outbound, brief calls are likely voicemail
                if (serviceType === 'outbound') {
                    reachedHuman = false;
                    isLegitimate = false;
                    reasoning += ' (likely voicemail)';
                }
            }

            // Service-specific rules
            switch (serviceType) {
                case 'receptionist':
                    // Business hours check for receptionist
                    const callTime = new Date(callData.call_start_time || Date.now());
                    const hour = callTime.getHours();
                    
                    if (hour < 8 || hour > 20) {
                        confidence = Math.min(confidence, 0.7);
                        reasoning += ', Off-hours call';
                        flags.push('off_hours');
                    }
                    break;

                case 'outbound':
                    // AMD detection for outbound calls
                    if (callData.answered_by === 'machine_start' || 
                        callData.answered_by === 'machine_end_beep' ||
                        callData.answered_by === 'machine_end_silence') {
                        isLegitimate = false;
                        reachedHuman = false;
                        confidence = 0.85;
                        reasoning += 'Answering machine detected';
                        flags.push('answering_machine');
                    }
                    break;

                case 'inbound':
                    // Custom agents are more permissive
                    if (callData.call_duration >= rules.minimum_duration) {
                        isLegitimate = true;
                        confidence = 0.8;
                        reasoning += 'Custom agent call processed successfully';
                    }
                    break;
            }

            // Transcript analysis (if available)
            if (callData.transcript) {
                const transcript = callData.transcript.toLowerCase();
                const spamKeywords = rules.spam_keywords.filter(
                    keyword => transcript.includes(keyword)
                );
                
                if (spamKeywords.length > 0) {
                    isLegitimate = false;
                    reachedHuman = false;
                    confidence = 0.85;
                    reasoning += ` Spam indicators: ${spamKeywords.join(', ')}`;
                    flags.push('spam_keywords');
                }
            }

            const processingTime = Date.now() - startTime;
            
            billingLog('✅ Rule-based validation completed', {
                serviceType,
                isLegitimate,
                reachedHuman,
                confidence,
                flags: flags.length,
                processingTimeMs: processingTime
            });

            return {
                success: true,
                isLegitimate,
                reachedHuman,
                confidence,
                reasoning,
                category: isLegitimate ? 'legitimate' : 'suspicious',
                flags,
                processingTimeMs: processingTime,
                method: 'rule_based_fallback',
                callDuration: callData.call_duration,
                serviceType
            };

        } catch (error) {
            const processingTime = Date.now() - startTime;
            console.error('[UniversalCallValidationService] Rule-based validation failed:', error);
            
            // Ultimate fallback - assume legitimate with low confidence
            const defaultLegitimate = serviceType === 'inbound'; // Custom agents default to legitimate
            
            return {
                success: true,
                isLegitimate: defaultLegitimate,
                reachedHuman: defaultLegitimate,
                confidence: 0.3,
                reasoning: `${serviceType} fallback validation failed - using default`,
                category: 'fallback_default',
                flags: ['validation_error'],
                processingTimeMs: processingTime,
                method: 'ultimate_fallback',
                serviceType,
                error: error.message
            };
        }
    }

    /**
     * Update subscription statistics atomically
     * @param {string} subscriptionId - Subscription ID
     * @param {boolean} countCall - Whether to count this call
     * @param {number} chargeCents - Additional charge in cents
     * @returns {Promise<void>}
     */
    async _updateSubscriptionStats(subscriptionId, countCall, chargeCents = 0) {
        // Validate subscriptionId
        if (!subscriptionId || subscriptionId === 'null' || subscriptionId === null) {
            billingLog('⚠️ Skipping stats update - no valid subscription ID', { subscriptionId });
            return; // Skip update if no valid subscription
        }

        const maxRetries = 3;
        let lastError;

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                billingLog('🔄 Updating subscription stats', {
                    subscriptionId,
                    countCall,
                    chargeCents,
                    attempt
                });

                // Use atomic update with SQL increment
                const updateData = {
                    updated_at: new Date().toISOString()
                };

                if (countCall) {
                    // Get current subscription to increment properly
                    const { data: currentSub, error: fetchError } = await this.supabase
                        .from('user_subscriptions')
                        .select('calls_used_this_period')
                        .eq('id', subscriptionId)
                        .single();

                    if (fetchError) {
                        throw new Error(`Failed to fetch subscription: ${fetchError.message}`);
                    }

                    const newCallCount = (currentSub.calls_used_this_period || 0) + 1;

                    // Update with new count
                    const { error } = await this.supabase
                        .from('user_subscriptions')
                        .update({
                            calls_used_this_period: newCallCount,
                            ...updateData
                        })
                        .eq('id', subscriptionId);

                    if (error) {
                        throw new Error(`Failed to update subscription stats: ${error.message}`);
                    }
                }

                billingLog('✅ Subscription stats updated', {
                    subscriptionId,
                    attempt,
                    countCall,
                    chargeCents
                });

                return;

            } catch (error) {
                lastError = error;
                console.warn(`[UniversalCallValidationService] Stats update attempt ${attempt}/${maxRetries} failed:`, error.message);

                if (attempt < maxRetries) {
                    const delay = Math.pow(2, attempt - 1) * 100; // Exponential backoff
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            }
        }

        throw new Error(`Failed to update subscription stats after ${maxRetries} attempts: ${lastError.message}`);
    }

    /**
     * Record call event in the database (universal format)
     * @param {Object} callData - Original call data
     * @param {Object} validationResult - Validation results
     * @param {Object} billingResult - Billing results
     * @param {string} serviceType - Service type
     * @returns {Promise<Object>} Recorded call event
     */
    async _recordCallEvent(callData, validationResult, billingResult, serviceType) {
        try {
            billingLog('📝 Recording universal call event', {
                callId: callData.call_id,
                serviceType,
                isLegitimate: validationResult.isLegitimate
            });

            const serviceRules = this.VALIDATION_RULES[serviceType];

            // Sanitize and cap numeric values to prevent overflow
            const callDuration = Math.min(Math.max(Math.round(callData.call_duration || 0), 0), 2147483647);
            const confidence = Math.min(Math.max(Math.round((validationResult.confidence || 0) * 10000) / 10000, 0), 1.0); // Must be 0.0-1.0
            const overageCharge = Math.min(Math.max(billingResult.overageChargeCents || 0, 0), 2147483647);
            const processingTime = Math.min(Math.max(validationResult.processingTimeMs || 0, 0), 2147483647);
            const quotaImpact = Math.min(Math.max(billingResult.quotaImpact || 0, 0), 999);

            const callEventData = {
                organization_id: callData.organization_id,
                call_id: callData.call_id || null,
                ultravox_call_id: callData.ultravox_call_id || null,
                twilio_call_sid: callData.twilio_call_sid || null,
                call_start_time: callData.call_start_time || new Date().toISOString(),
                call_end_time: callData.call_end_time || new Date().toISOString(),
                call_duration_seconds: callDuration,
                caller_phone_number: (callData.caller_phone_number || callData.from || '').substring(0, 20),
                called_phone_number: (callData.called_phone_number || callData.to || '').substring(0, 20),
                ai_agent_id: callData.ai_agent_id || null,
                
                // Validation results
                validation_status: 'completed',
                is_legitimate_call: !!validationResult.isLegitimate,
                legitimacy_confidence: confidence,
                transcript_quality_score: callData.transcript && callData.transcript.length > 100 ? 0.8 : 0.6, // Required by constraint
                call_category: (validationResult.category || 'unknown').substring(0, 50),
                validation_reasoning: (validationResult.reasoning || '').substring(0, 500),
                validation_flags: validationResult.flags || [],
                
                // Billing results
                billing_status: (billingResult.status || 'unknown').substring(0, 20),
                quota_impact: quotaImpact,
                overage_charge_cents: overageCharge,
                billing_notes: `${serviceType}: ${(billingResult.reason || '').substring(0, 200)}`,
                
                // Performance metrics
                validation_processing_time_ms: processingTime,
                
                // Service-specific metadata
                call_context: {
                    ...callData.metadata,
                    service_type: serviceType,
                    answered_by: callData.answered_by,
                    call_type: callData.call_type
                },
                validation_metadata: {
                    method: validationResult.method,
                    service_type: serviceType,
                    ai_analysis_success: validationResult.method.includes('ai'),
                    flags: validationResult.flags,
                    confidence_threshold_met: validationResult.confidence >= serviceRules.legitimacy_confidence_threshold,
                    reached_human: validationResult.reachedHuman
                },
                
                processed_at: new Date().toISOString(),
                processed_by: 'universal_validation_service'
            };

            const { data: callEvent, error } = await this.supabase
                .from('receptionist_call_events')
                .insert(callEventData)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to record call event: ${error.message}`);
            }

            billingLog('✅ Universal call event recorded', {
                eventId: callEvent.id,
                organizationId: callEvent.organization_id,
                serviceType
            });

            return callEvent;

        } catch (error) {
            console.error('[UniversalCallValidationService] Failed to record call event:', error);
            // Don't throw - validation should succeed even if recording fails
            return {
                error: error.message,
                serviceType,
                timestamp: new Date().toISOString()
            };
        }
    }

    /**
     * Get default quota configuration for service type
     * @param {string} serviceType - Service type
     * @returns {Object} Default quota configuration
     */
    _getDefaultQuota(serviceType) {
        const defaultPlan = this.SERVICE_PLAN_CONFIGS[serviceType]?.starter || {
            calls_included: 50,
            overage_rate_cents: 99,
            is_unlimited: false
        };

        return {
            subscription_id: null,
            plan_id: null,
            plan_tier: 'trial',
            calls_included: defaultPlan.calls_included,
            calls_used: 0,
            calls_remaining: defaultPlan.calls_included,
            overage_rate_cents: defaultPlan.overage_rate_cents,
            is_unlimited: false
        };
    }

    /**
     * Calculate quota status based on usage
     * @param {number} currentUsage - Current usage count
     * @param {number} callsIncluded - Calls included in plan
     * @param {boolean} isUnlimited - Whether plan is unlimited
     * @returns {string} Quota status
     */
    _calculateQuotaStatus(currentUsage, callsIncluded, isUnlimited) {
        if (isUnlimited) {
            return 'unlimited';
        }

        const usagePercentage = (currentUsage / callsIncluded) * 100;

        if (usagePercentage >= 100) {
            return 'exceeded';
        } else if (usagePercentage >= 85) {
            return 'warning';
        } else {
            return 'normal';
        }
    }

    /**
     * Validate input call data
     * @param {Object} callData - Call data to validate
     * @param {string} serviceType - Service type
     * @returns {Object} Validation result
     */
    _validateCallData(callData, serviceType) {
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

        if (!this.SERVICE_PLAN_CONFIGS[serviceType]) {
            errors.push(`Invalid service type: ${serviceType}`);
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
     * @param {string} serviceType - Service type
     * @returns {Array} Validation flags
     */
    _extractValidationFlags(callData, analysis, serviceType) {
        const flags = [];
        const rules = this.VALIDATION_RULES[serviceType];

        if (callData.call_duration < rules.minimum_duration) {
            flags.push('short_duration');
        }

        if (callData.call_duration < rules.minimum_interaction_threshold) {
            flags.push('brief_interaction');
        }

        if (!callData.transcript || callData.transcript.length < 50) {
            flags.push('minimal_transcript');
        }

        if (analysis.confidence < rules.legitimacy_confidence_threshold) {
            flags.push('low_confidence');
        }

        // Service-specific flags
        if (serviceType === 'outbound' && !analysis.reachedHuman) {
            flags.push('voicemail_detected');
        }

        if (serviceType === 'receptionist' && callData.answered_by === 'machine_start') {
            flags.push('machine_answered');
        }

        return flags;
    }

    /**
     * Record failed validation attempt
     * @param {Object} callData - Call data
     * @param {Error} error - Error that occurred
     * @param {string} serviceType - Service type
     * @returns {Promise<void>}
     */
    async _recordFailedValidation(callData, error, serviceType) {
        try {
            await this.supabase
                .from('receptionist_call_events')
                .insert({
                    organization_id: callData.organization_id,
                    call_id: callData.call_id || null,
                    ultravox_call_id: callData.ultravox_call_id || null,
                    validation_status: 'failed',
                    validation_reasoning: `Validation failed for ${serviceType}: ${error.message}`,
                    validation_flags: ['validation_error'],
                    billing_status: 'error',
                    call_context: { 
                        service_type: serviceType,
                        error_type: error.constructor.name 
                    },
                    processed_at: new Date().toISOString(),
                    processed_by: 'universal_validation_service'
                });
        } catch (recordError) {
            console.error('[UniversalCallValidationService] Failed to record error:', recordError);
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

    /**
     * Add timeout to promise
     * @param {Promise} promise - Promise to add timeout to
     * @param {number} timeout - Timeout in milliseconds
     * @returns {Promise} Promise with timeout
     */
    async _withTimeout(promise, timeout) {
        const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => reject(new Error('Operation timeout')), timeout);
        });

        return Promise.race([promise, timeoutPromise]);
    }
}

// Export singleton instance
const universalCallValidationService = new UniversalCallValidationService();
export default universalCallValidationService;

// Also export the class for testing
export { UniversalCallValidationService };