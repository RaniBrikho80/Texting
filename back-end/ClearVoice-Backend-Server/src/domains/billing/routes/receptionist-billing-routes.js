import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requireAnyPermission } from '../../../shared/middleware/auth.js';
import { validateRequest } from '../../../shared/middleware/validation.js';
import universalCallValidationService from '../services/UniversalCallValidationService.js';
import organizationQuotaManagerService from '../services/OrganizationQuotaManagerService.js';
import { billingLog } from '../../../shared/logging-config.js';

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// Cache for quota status (1 minute cache)
const quotaStatusCache = new Map();
const QUOTA_CACHE_DURATION = 60 * 1000; // 1 minute

/**
 * Cache middleware for quota status
 */
const cacheQuotaStatus = (req, res, next) => {
    const organizationId = req.params.organizationId;
    const cacheKey = `quota_${organizationId}`;
    const cached = quotaStatusCache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < QUOTA_CACHE_DURATION) {
        billingLog('📊 Returning cached quota status', { organizationId });
        return res.json(cached.data);
    }
    
    // Store original send method
    const originalSend = res.json;
    res.json = function(data) {
        // Cache successful responses
        if (data.success) {
            quotaStatusCache.set(cacheKey, {
                data,
                timestamp: Date.now()
            });
        }
        return originalSend.call(this, data);
    };
    
    next();
};

// ============================================================================
// 1. ORGANIZATION USAGE DASHBOARD API
// ============================================================================

/**
 * GET /api/v1/billing/receptionist/usage/{organizationId}
 * Complete usage dashboard data
 */
router.get('/usage/:organizationId', 
    authenticateToken, 
    requireAnyPermission(['billing:read', 'billing:read_own']), 
    async (req, res) => {
        const startTime = Date.now();
        
        try {
            const organizationId = req.params.organizationId;
            
            billingLog('📊 Getting usage dashboard data', { organizationId });

            // Get current quota information
            const quota = await organizationQuotaManagerService.getCurrentQuota(organizationId);
            
            // Get organization details
            const { data: organization, error: orgError } = await supabase
                .from('organizations')
                .select('id, name, organization_type')
                .eq('id', organizationId)
                .single();

            if (orgError || !organization) {
                return res.status(404).json({
                    success: false,
                    error: 'Organization not found'
                });
            }

            // Get current billing period info
            const billingPeriodInfo = await organizationQuotaManagerService.getBillingPeriodInfo(organizationId);
            
            // Calculate overage charges
            const overageCalculation = organizationQuotaManagerService.calculateOverageCharges(quota);
            
            // Get call breakdown from view
            const { data: usageView, error: viewError } = await supabase
                .from('v_organization_call_usage')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            if (viewError) {
                console.warn('Error fetching usage view:', viewError.message);
            }

            // Calculate usage statistics
            const totalCalls = quota.total_calls_processed || 0;
            const legitimateCalls = quota.legitimate_calls_used || 0;
            const illegitimateCalls = totalCalls - legitimateCalls;
            const legitimacyRate = totalCalls > 0 ? Math.round((legitimateCalls / totalCalls) * 100) : 100;

            // Determine quota status
            const usagePercentage = quota.is_unlimited ? 0 : 
                Math.min(100, (legitimateCalls / (quota.calls_included || 1)) * 100);
            
            let quotaStatus = 'normal';
            if (quota.is_unlimited) {
                quotaStatus = 'unlimited';
            } else if (usagePercentage >= 100) {
                quotaStatus = 'exceeded';
            } else if (usagePercentage >= 85) {
                quotaStatus = 'warning';
            }

            // Calculate remaining calls
            const callsRemaining = quota.is_unlimited ? 'unlimited' : 
                Math.max(0, (quota.calls_included || 0) - legitimateCalls);

            // Construct response
            const response = {
                success: true,
                data: {
                    organization: {
                        id: organization.id,
                        name: organization.name,
                        plan_tier: quota.plan_tier || 'starter'
                    },
                    current_period: {
                        start: billingPeriodInfo.current.start,
                        end: billingPeriodInfo.current.end,
                        days_remaining: billingPeriodInfo.current.daysRemaining
                    },
                    quota: {
                        calls_included: quota.calls_included || 0,
                        calls_used: legitimateCalls,
                        calls_remaining: callsRemaining,
                        overage_calls: overageCalculation.overageCalls || 0,
                        usage_percentage: Math.round(usagePercentage),
                        status: quotaStatus
                    },
                    costs: {
                        base_monthly_cost: Math.round((quota.base_cost_cents || 0) / 100 * 100) / 100,
                        overage_cost: Math.round((overageCalculation.overageChargeCents || 0) / 100 * 100) / 100,
                        total_cost: Math.round((overageCalculation.totalUsageChargeCents || 0) / 100 * 100) / 100
                    },
                    call_breakdown: {
                        legitimate_calls: legitimateCalls,
                        illegitimate_calls: illegitimateCalls,
                        legitimacy_rate: legitimacyRate
                    },
                    validation_stats: {
                        ai_success_rate: Math.round((quota.ai_validation_accuracy || 0) * 100),
                        avg_confidence: Math.round((quota.ai_confidence_avg || 0) * 100)
                    }
                },
                processing_time_ms: Date.now() - startTime
            };

            billingLog('✅ Usage dashboard data retrieved', {
                organizationId,
                quotaStatus,
                legitimateCalls,
                processingTimeMs: Date.now() - startTime
            });

            res.json(response);

        } catch (error) {
            console.error('Error getting usage dashboard data:', error);
            billingLog('❌ Usage dashboard data failed', {
                organizationId: req.params.organizationId,
                error: error.message,
                processingTimeMs: Date.now() - startTime
            });
            
            res.status(500).json({
                success: false,
                error: 'Failed to fetch usage dashboard data',
                details: error.message
            });
        }
    }
);

/**
 * GET /api/v1/billing/receptionist/quota-status/{organizationId}
 * Real-time quota status with caching
 */
router.get('/quota-status/:organizationId', 
    authenticateToken, 
    requireAnyPermission(['billing:read', 'billing:read_own']),
    cacheQuotaStatus,
    async (req, res) => {
        const startTime = Date.now();
        
        try {
            const organizationId = req.params.organizationId;
            
            billingLog('⚡ Getting real-time quota status', { organizationId });

            // Get current quota information
            const quota = await organizationQuotaManagerService.getCurrentQuota(organizationId);
            
            // Calculate current usage
            const legitimateCalls = quota.legitimate_calls_used || 0;
            const callsIncluded = quota.calls_included || 0;
            
            // Determine quota status and usage
            let canAcceptCalls = true;
            let quotaStatus = 'normal';
            let usagePercentage = 0;
            let callsRemaining = 0;
            let estimatedOverageCost = 0;
            let warningThresholdReached = false;

            if (quota.is_unlimited) {
                quotaStatus = 'unlimited';
                callsRemaining = 'unlimited';
                usagePercentage = 0;
            } else {
                usagePercentage = Math.min(100, (legitimateCalls / Math.max(1, callsIncluded)) * 100);
                callsRemaining = Math.max(0, callsIncluded - legitimateCalls);
                
                if (usagePercentage >= 100) {
                    quotaStatus = 'exceeded';
                    // For exceeded quota, calculate potential overage cost
                    estimatedOverageCost = quota.overage_rate_cents || 99; // cents
                } else if (usagePercentage >= 85) {
                    quotaStatus = 'warning';
                    warningThresholdReached = true;
                    // Calculate potential overage if they continue at current rate
                    const dailyAvgUsage = legitimateCalls / Math.max(1, 30 - (quota.days_remaining || 0));
                    const projectedUsage = legitimateCalls + (dailyAvgUsage * (quota.days_remaining || 0));
                    const projectedOverage = Math.max(0, projectedUsage - callsIncluded);
                    estimatedOverageCost = projectedOverage * (quota.overage_rate_cents || 99);
                }
                
                // Organization can still accept calls even if quota exceeded (will be charged overage)
                canAcceptCalls = true;
            }

            // Get next reset date (end of current billing period)
            const billingPeriodInfo = await organizationQuotaManagerService.getBillingPeriodInfo(organizationId);
            const nextResetDate = billingPeriodInfo.current.end;

            const response = {
                success: true,
                data: {
                    can_accept_calls: canAcceptCalls,
                    quota_status: quotaStatus,
                    calls_remaining: callsRemaining,
                    usage_percentage: Math.round(usagePercentage),
                    estimated_overage_cost: Math.round(estimatedOverageCost / 100 * 100) / 100, // dollars
                    next_reset_date: nextResetDate,
                    warning_threshold_reached: warningThresholdReached
                },
                cached: false, // Will be set to true by cache middleware if served from cache
                processing_time_ms: Date.now() - startTime
            };

            billingLog('✅ Quota status retrieved', {
                organizationId,
                quotaStatus,
                usagePercentage: Math.round(usagePercentage),
                processingTimeMs: Date.now() - startTime
            });

            res.json(response);

        } catch (error) {
            console.error('Error getting quota status:', error);
            billingLog('❌ Quota status failed', {
                organizationId: req.params.organizationId,
                error: error.message,
                processingTimeMs: Date.now() - startTime
            });
            
            res.status(500).json({
                success: false,
                error: 'Failed to fetch quota status',
                details: error.message
            });
        }
    }
);

/**
 * GET /api/v1/billing/receptionist/call-history/{organizationId}
 * Detailed call events with pagination
 */
router.get('/call-history/:organizationId', 
    authenticateToken, 
    requireAnyPermission(['billing:read', 'billing:read_own']), 
    async (req, res) => {
        const startTime = Date.now();
        
        try {
            const organizationId = req.params.organizationId;
            const page = parseInt(req.query.page) || 1;
            const limit = Math.min(parseInt(req.query.limit) || 50, 100);
            const offset = (page - 1) * limit;
            
            // Optional filters
            const filters = {};
            if (req.query.start_date) filters.start_date = req.query.start_date;
            if (req.query.end_date) filters.end_date = req.query.end_date;
            if (req.query.is_legitimate !== undefined) filters.is_legitimate = req.query.is_legitimate === 'true';
            if (req.query.validation_status) filters.validation_status = req.query.validation_status;
            if (req.query.billing_status) filters.billing_status = req.query.billing_status;

            billingLog('📞 Getting call history', { 
                organizationId, 
                page, 
                limit, 
                filters 
            });

            // Build query
            let query = supabase
                .from('receptionist_call_events')
                .select(`
                    id,
                    call_start_time,
                    call_end_time,
                    call_duration_seconds,
                    caller_phone_number,
                    called_phone_number,
                    is_legitimate_call,
                    legitimacy_confidence,
                    call_category,
                    validation_reasoning,
                    validation_flags,
                    billing_status,
                    quota_impact,
                    overage_charge_cents,
                    validation_processing_time_ms,
                    processed_at
                `)
                .eq('organization_id', organizationId)
                .order('call_start_time', { ascending: false });

            // Apply filters
            if (filters.start_date) {
                query = query.gte('call_start_time', filters.start_date);
            }
            if (filters.end_date) {
                query = query.lte('call_start_time', filters.end_date);
            }
            if (filters.is_legitimate !== undefined) {
                query = query.eq('is_legitimate_call', filters.is_legitimate);
            }
            if (filters.validation_status) {
                query = query.eq('validation_status', filters.validation_status);
            }
            if (filters.billing_status) {
                query = query.eq('billing_status', filters.billing_status);
            }

            // Get total count
            const { count: totalCount, error: countError } = await supabase
                .from('receptionist_call_events')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId);

            if (countError) {
                throw new Error(`Count query failed: ${countError.message}`);
            }

            // Get paginated results
            const { data: callEvents, error: eventsError } = await query
                .range(offset, offset + limit - 1);

            if (eventsError) {
                throw new Error(`Events query failed: ${eventsError.message}`);
            }

            // Process call events for frontend consumption
            const processedEvents = (callEvents || []).map(event => ({
                id: event.id,
                timestamp: event.call_start_time,
                duration: event.call_duration_seconds,
                caller: event.caller_phone_number,
                called: event.called_phone_number,
                is_legitimate: event.is_legitimate_call,
                confidence: Math.round((event.legitimacy_confidence || 0) * 100),
                category: event.call_category || 'unknown',
                reasoning: event.validation_reasoning,
                flags: event.validation_flags || [],
                billing_status: event.billing_status,
                quota_impact: event.quota_impact || 0,
                overage_cost: Math.round((event.overage_charge_cents || 0) / 100 * 100) / 100,
                processing_time_ms: event.validation_processing_time_ms,
                processed_at: event.processed_at
            }));

            const totalPages = Math.ceil(totalCount / limit);

            const response = {
                success: true,
                data: {
                    events: processedEvents,
                    pagination: {
                        current_page: page,
                        per_page: limit,
                        total_count: totalCount,
                        total_pages: totalPages,
                        has_more: page < totalPages
                    },
                    filters_applied: filters
                },
                processing_time_ms: Date.now() - startTime
            };

            billingLog('✅ Call history retrieved', {
                organizationId,
                eventCount: processedEvents.length,
                totalCount,
                page,
                processingTimeMs: Date.now() - startTime
            });

            res.json(response);

        } catch (error) {
            console.error('Error getting call history:', error);
            billingLog('❌ Call history failed', {
                organizationId: req.params.organizationId,
                error: error.message,
                processingTimeMs: Date.now() - startTime
            });
            
            res.status(500).json({
                success: false,
                error: 'Failed to fetch call history',
                details: error.message
            });
        }
    }
);

// ============================================================================
// 2. PLAN INFORMATION API
// ============================================================================

/**
 * GET /api/v1/billing/receptionist/plan-info/{organizationId}
 * Current plan details and features
 */
router.get('/plan-info/:organizationId', 
    authenticateToken, 
    requireAnyPermission(['billing:read', 'billing:read_own']), 
    async (req, res) => {
        const startTime = Date.now();
        
        try {
            const organizationId = req.params.organizationId;
            
            billingLog('📋 Getting plan information', { organizationId });

            // Get current quota and subscription info
            const quota = await organizationQuotaManagerService.getCurrentQuota(organizationId);
            
            // Get subscription plan details - include both active and trialing subscriptions
            const { data: subscription, error: subError } = await supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    user_subscriptions!inner (
                        id,
                        status,
                        current_period_start,
                        current_period_end,
                        trial_start,
                        trial_end,
                        stripe_subscription_id,
                        subscription_plans!inner (
                            id,
                            name,
                            service_type,
                            plan_tier,
                            monthly_price_cents,
                            monthly_calls_included,
                            metadata,
                            features
                        )
                    )
                `)
                .eq('organization_id', organizationId)
                .in('user_subscriptions.status', ['active', 'trialing'])
                .eq('user_subscriptions.subscription_plans.service_type', 'receptionist')
                .single();

            let planInfo;
            if (subError || !subscription) {
                // No active/trial subscription, return default trial plan info
                // Calculate a proper billing period (30 days from now for new trials)
                const now = new Date();
                const trialEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
                
                planInfo = {
                    plan_id: null,
                    plan_name: 'Trial',
                    plan_tier: 'starter',
                    service_type: 'receptionist',
                    status: 'trial',
                    monthly_price: 0,
                    calls_included: 50,
                    overage_rate: 0.99,
                    is_unlimited: false,
                    features: [],
                    billing_period: {
                        start: now.toISOString(),
                        end: trialEnd.toISOString()
                    },
                    next_billing_date: trialEnd.toISOString()
                };
            } else {
                const plan = subscription.user_subscriptions.subscription_plans;
                const userSub = subscription.user_subscriptions;
                const isTrialing = userSub.status === 'trialing';
                
                // For trialing subscriptions, use trial_start/trial_end if available
                let billingStart = userSub.current_period_start;
                let billingEnd = userSub.current_period_end;
                
                if (isTrialing && userSub.trial_end) {
                    billingStart = userSub.trial_start || userSub.current_period_start;
                    billingEnd = userSub.trial_end;
                }
                
                // Validate dates - if null or invalid, calculate defaults
                if (!billingEnd || new Date(billingEnd).getFullYear() < 2020) {
                    const now = new Date();
                    billingStart = billingStart || now.toISOString();
                    billingEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
                }
                
                planInfo = {
                    plan_id: plan.id,
                    plan_name: plan.name,
                    plan_tier: plan.plan_tier,
                    service_type: plan.service_type,
                    status: userSub.status,
                    monthly_price: Math.round((plan.monthly_price_cents || 0) / 100 * 100) / 100,
                    calls_included: plan.monthly_calls_included || 0,
                    overage_rate: Math.round((quota.overage_rate_cents || 99) / 100 * 100) / 100,
                    is_unlimited: quota.is_unlimited || false,
                    features: plan.features || [],
                    billing_period: {
                        start: billingStart,
                        end: billingEnd
                    },
                    next_billing_date: billingEnd,
                    stripe_subscription_id: userSub.stripe_subscription_id
                };
            }

            // Add plan tier descriptions
            const tierDescriptions = {
                starter: 'Perfect for small businesses getting started with AI receptionist services',
                basic: 'Ideal for growing businesses with moderate call volumes',
                pro: 'Advanced features for high-volume businesses',
                enterprise: 'Unlimited calls with premium support and custom features'
            };

            planInfo.description = tierDescriptions[planInfo.plan_tier] || 'Custom plan';

            // Add usage efficiency metrics
            const usageMetrics = {
                current_usage: quota.legitimate_calls_used || 0,
                usage_efficiency: quota.legitimate_calls_used > 0 ? 
                    Math.round(((quota.legitimate_calls_used / (quota.total_calls_processed || 1)) * 100)) : 100,
                spam_filter_rate: quota.total_calls_processed > 0 ? 
                    Math.round(((quota.invalid_calls_filtered || 0) / quota.total_calls_processed) * 100) : 0
            };

            const response = {
                success: true,
                data: {
                    plan: planInfo,
                    usage_metrics: usageMetrics,
                    quota_info: {
                        calls_included: quota.calls_included || 0,
                        calls_used: quota.legitimate_calls_used || 0,
                        calls_remaining: quota.is_unlimited ? 'unlimited' : 
                            Math.max(0, (quota.calls_included || 0) - (quota.legitimate_calls_used || 0))
                    }
                },
                processing_time_ms: Date.now() - startTime
            };

            billingLog('✅ Plan information retrieved', {
                organizationId,
                planTier: planInfo.plan_tier,
                status: planInfo.status,
                processingTimeMs: Date.now() - startTime
            });

            res.json(response);

        } catch (error) {
            console.error('Error getting plan information:', error);
            billingLog('❌ Plan information failed', {
                organizationId: req.params.organizationId,
                error: error.message,
                processingTimeMs: Date.now() - startTime
            });
            
            res.status(500).json({
                success: false,
                error: 'Failed to fetch plan information',
                details: error.message
            });
        }
    }
);

/**
 * GET /api/v1/billing/receptionist/available-plans
 * All available receptionist plans
 */
router.get('/available-plans', 
    authenticateToken, 
    async (req, res) => {
        const startTime = Date.now();
        
        try {
            billingLog('📋 Getting available plans');

            // Get all active receptionist plans
            const { data: plans, error: plansError } = await supabase
                .from('subscription_plans')
                .select('*')
                .eq('service_type', 'receptionist')
                .eq('is_active', true)
                .order('monthly_price_cents', { ascending: true });

            if (plansError) {
                throw new Error(`Plans query failed: ${plansError.message}`);
            }

            // Get service plan configurations from UniversalCallValidationService
            const serviceConfigs = universalCallValidationService.SERVICE_PLAN_CONFIGS.receptionist;

            // Process plans for frontend consumption
            const processedPlans = (plans || []).map(plan => {
                const config = serviceConfigs[plan.plan_tier] || serviceConfigs.starter;
                
                return {
                    id: plan.id,
                    name: plan.name,
                    plan_tier: plan.plan_tier,
                    monthly_price: Math.round((plan.monthly_price_cents || 0) / 100 * 100) / 100,
                    calls_included: config.calls_included,
                    overage_rate: Math.round((config.overage_rate_cents || 99) / 100 * 100) / 100,
                    is_unlimited: config.is_unlimited || false,
                    features: plan.features || [],
                    metadata: plan.metadata || {},
                    recommended: plan.plan_tier === 'basic' // Mark basic as recommended
                };
            });

            // Add tier descriptions and benefits
            const tierBenefits = {
                starter: [
                    '50 legitimate calls per month',
                    'Basic AI receptionist',
                    'Call validation & spam filtering',
                    'Monthly usage reports',
                    'Email support'
                ],
                basic: [
                    '200 legitimate calls per month',
                    'Advanced AI receptionist',
                    'Enhanced call validation',
                    'Real-time analytics',
                    'Priority email support',
                    'Custom greeting messages'
                ],
                pro: [
                    '600 legitimate calls per month',
                    'Premium AI receptionist',
                    'Advanced analytics & reporting',
                    'Call recording & transcription',
                    'Phone support',
                    'Custom integrations',
                    'Multi-number support'
                ],
                enterprise: [
                    'Unlimited calls',
                    'Enterprise AI receptionist',
                    'Custom AI training',
                    'Advanced integrations',
                    'Dedicated account manager',
                    'SLA guarantees',
                    'Custom features'
                ]
            };

            // Add benefits to each plan
            processedPlans.forEach(plan => {
                plan.benefits = tierBenefits[plan.plan_tier] || [];
                
                // Add cost per call estimate
                if (plan.is_unlimited) {
                    plan.cost_per_call_estimate = plan.overage_rate;
                } else {
                    plan.cost_per_call_estimate = plan.calls_included > 0 ? 
                        Math.round((plan.monthly_price / plan.calls_included) * 100) / 100 : 0;
                }
            });

            const response = {
                success: true,
                data: {
                    plans: processedPlans,
                    currency: 'USD',
                    overage_policy: 'Overage calls are billed at the specified rate per call',
                    billing_frequency: 'monthly'
                },
                processing_time_ms: Date.now() - startTime
            };

            billingLog('✅ Available plans retrieved', {
                planCount: processedPlans.length,
                processingTimeMs: Date.now() - startTime
            });

            res.json(response);

        } catch (error) {
            console.error('Error getting available plans:', error);
            billingLog('❌ Available plans failed', {
                error: error.message,
                processingTimeMs: Date.now() - startTime
            });
            
            res.status(500).json({
                success: false,
                error: 'Failed to fetch available plans',
                details: error.message
            });
        }
    }
);

// ============================================================================
// 3. USAGE ANALYTICS API
// ============================================================================

/**
 * GET /api/v1/billing/receptionist/usage-analytics/{organizationId}
 * Call analytics and trends
 */
router.get('/usage-analytics/:organizationId', 
    authenticateToken, 
    requireAnyPermission(['billing:read', 'billing:read_own']), 
    async (req, res) => {
        const startTime = Date.now();
        
        try {
            const organizationId = req.params.organizationId;
            const months = Math.min(parseInt(req.query.months) || 3, 12); // Max 12 months
            
            billingLog('📈 Getting usage analytics', { organizationId, months });

            // Get quota analytics from service
            const analytics = await organizationQuotaManagerService.getQuotaAnalytics(organizationId, months);
            
            // Get daily call volume trends (last 30 days)
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            
            const { data: dailyTrends, error: trendsError } = await supabase
                .from('receptionist_call_events')
                .select(`
                    call_start_time,
                    is_legitimate_call,
                    billing_status
                `)
                .eq('organization_id', organizationId)
                .gte('call_start_time', thirtyDaysAgo.toISOString())
                .order('call_start_time', { ascending: true });

            if (trendsError) {
                console.warn('Error fetching daily trends:', trendsError.message);
            }

            // Process daily trends
            const dailyStats = {};
            (dailyTrends || []).forEach(call => {
                const date = call.call_start_time.split('T')[0]; // YYYY-MM-DD
                
                if (!dailyStats[date]) {
                    dailyStats[date] = {
                        date,
                        total_calls: 0,
                        legitimate_calls: 0,
                        illegitimate_calls: 0,
                        billable_calls: 0
                    };
                }
                
                dailyStats[date].total_calls++;
                
                if (call.is_legitimate_call) {
                    dailyStats[date].legitimate_calls++;
                }else {
                    dailyStats[date].illegitimate_calls++;
                }
                
                if (call.billing_status === 'counted' || call.billing_status === 'overage') {
                    dailyStats[date].billable_calls++;
                }
            });

            // Convert to array and sort by date
            const trendData = Object.values(dailyStats)
                .sort((a, b) => a.date.localeCompare(b.date));

            // Calculate growth metrics
            const currentPeriodCalls = analytics.totalLegitimateCallsUsed || 0;
            const previousPeriodCalls = analytics.periods.length > 1 ? 
                analytics.periods[analytics.periods.length - 2].callsUsed : 0;
            
            const callVolumeGrowth = previousPeriodCalls > 0 ? 
                Math.round(((currentPeriodCalls - previousPeriodCalls) / previousPeriodCalls) * 100) : 0;

            // Calculate peak usage patterns
            const hourlyDistribution = {};
            (dailyTrends || []).forEach(call => {
                const hour = new Date(call.call_start_time).getHours();
                hourlyDistribution[hour] = (hourlyDistribution[hour] || 0) + 1;
            });

            const peakHours = Object.entries(hourlyDistribution)
                .sort(([,a], [,b]) => b - a)
                .slice(0, 3)
                .map(([hour, count]) => ({ hour: parseInt(hour), calls: count }));

            const response = {
                success: true,
                data: {
                    summary: {
                        periods_analyzed: analytics.periodsAnalyzed,
                        total_calls_processed: analytics.totalCallsProcessed,
                        total_legitimate_calls: analytics.totalLegitimateCallsUsed,
                        total_cost: Math.round(analytics.totalCostDollars * 100) / 100,
                        average_usage_percentage: Math.round(analytics.averageUsagePercentage),
                        spam_filter_effectiveness: Math.round(analytics.averageSpamFilterRate),
                        ai_validation_accuracy: Math.round(analytics.aiValidationAccuracy * 100)
                    },
                    trends: {
                        daily_call_volume: trendData,
                        call_volume_growth: callVolumeGrowth,
                        peak_usage_hours: peakHours
                    },
                    historical_periods: analytics.periods.map(period => ({
                        period: period.billingPeriod,
                        plan_tier: period.planTier,
                        calls_used: period.callsUsed,
                        calls_included: period.callsIncluded,
                        usage_percentage: Math.round(period.usagePercentage),
                        cost: Math.round(period.costDollars * 100) / 100,
                        spam_filtered: period.invalidCallsFiltered,
                        efficiency: period.callsProcessed > 0 ? 
                            Math.round((period.callsUsed / period.callsProcessed) * 100) : 100
                    })),
                    efficiency_metrics: {
                        legitimate_call_rate: Math.round(analytics.averageLegitimateCallRate),
                        cost_per_legitimate_call: analytics.totalLegitimateCallsUsed > 0 ? 
                            Math.round((analytics.totalCostDollars / analytics.totalLegitimateCallsUsed) * 100) / 100 : 0,
                        spam_prevention_savings: analytics.totalInvalidCallsFiltered * 0.99 // Estimated savings
                    }
                },
                processing_time_ms: Date.now() - startTime
            };

            billingLog('✅ Usage analytics retrieved', {
                organizationId,
                periodsAnalyzed: analytics.periodsAnalyzed,
                trendDataPoints: trendData.length,
                processingTimeMs: Date.now() - startTime
            });

            res.json(response);

        } catch (error) {
            console.error('Error getting usage analytics:', error);
            billingLog('❌ Usage analytics failed', {
                organizationId: req.params.organizationId,
                error: error.message,
                processingTimeMs: Date.now() - startTime
            });
            
            res.status(500).json({
                success: false,
                error: 'Failed to fetch usage analytics',
                details: error.message
            });
        }
    }
);

/**
 * GET /api/v1/billing/receptionist/validation-stats/{organizationId}
 * AI validation performance statistics
 */
router.get('/validation-stats/:organizationId', 
    authenticateToken, 
    requireAnyPermission(['billing:read', 'billing:read_own']), 
    async (req, res) => {
        const startTime = Date.now();
        
        try {
            const organizationId = req.params.organizationId;
            const days = Math.min(parseInt(req.query.days) || 30, 90); // Max 90 days
            
            billingLog('🤖 Getting AI validation statistics', { organizationId, days });

            // Calculate date range
            const endDate = new Date();
            const startDate = new Date();
            startDate.setDate(startDate.getDate() - days);

            // Get validation statistics
            const { data: validationStats, error: statsError } = await supabase
                .from('receptionist_call_events')
                .select(`
                    is_legitimate_call,
                    legitimacy_confidence,
                    call_category,
                    validation_flags,
                    validation_processing_time_ms,
                    billing_status,
                    call_duration_seconds,
                    processed_at
                `)
                .eq('organization_id', organizationId)
                .gte('call_start_time', startDate.toISOString())
                .lte('call_start_time', endDate.toISOString())
                .eq('validation_status', 'completed');

            if (statsError) {
                throw new Error(`Validation stats query failed: ${statsError.message}`);
            }

            const events = validationStats || [];
            const totalEvents = events.length;

            if (totalEvents === 0) {
                return res.json({
                    success: true,
                    data: {
                        summary: {
                            total_calls_analyzed: 0,
                            ai_accuracy_rate: 0,
                            average_confidence: 0,
                            average_processing_time: 0
                        },
                        category_breakdown: {},
                        confidence_distribution: {},
                        performance_metrics: {
                            high_confidence_rate: 0,
                            low_confidence_rate: 0,
                            spam_detection_rate: 0
                        }
                    },
                    processing_time_ms: Date.now() - startTime
                });
            }

            // Calculate summary statistics
            const legitimateCount = events.filter(e => e.is_legitimate_call).length;
            const totalConfidence = events.reduce((sum, e) => sum + (e.legitimacy_confidence || 0), 0);
            const totalProcessingTime = events.reduce((sum, e) => sum + (e.validation_processing_time_ms || 0), 0);

            // Category breakdown
            const categoryBreakdown = {};
            events.forEach(event => {
                const category = event.call_category || 'unknown';
                if (!categoryBreakdown[category]) {
                    categoryBreakdown[category] = {
                        count: 0,
                        legitimate: 0,
                        average_confidence: 0,
                        total_confidence: 0
                    };
                }
                categoryBreakdown[category].count++;
                categoryBreakdown[category].total_confidence += event.legitimacy_confidence || 0;
                if (event.is_legitimate_call) {
                    categoryBreakdown[category].legitimate++;
                }
            });

            // Calculate averages for categories
            Object.values(categoryBreakdown).forEach(category => {
                category.average_confidence = Math.round((category.total_confidence / category.count) * 100);
                category.legitimacy_rate = Math.round((category.legitimate / category.count) * 100);
                delete category.total_confidence; // Remove temp field
            });

            // Confidence distribution
            const confidenceRanges = {
                'very_high': 0, // 90-100%
                'high': 0,      // 75-90%
                'medium': 0,    // 50-75%
                'low': 0,       // 25-50%
                'very_low': 0   // 0-25%
            };

            events.forEach(event => {
                const confidence = (event.legitimacy_confidence || 0) * 100;
                if (confidence >= 90) confidenceRanges.very_high++;
                else if (confidence >= 75) confidenceRanges.high++;
                else if (confidence >= 50) confidenceRanges.medium++;
                else if (confidence >= 25) confidenceRanges.low++;
                else confidenceRanges.very_low++;
            });

            // Performance metrics
            const highConfidenceCount = events.filter(e => (e.legitimacy_confidence || 0) >= 0.8).length;
            const lowConfidenceCount = events.filter(e => (e.legitimacy_confidence || 0) < 0.5).length;
            const spamDetectedCount = events.filter(e => !e.is_legitimate_call).length;

            // Flag analysis
            const flagAnalysis = {};
            events.forEach(event => {
                (event.validation_flags || []).forEach(flag => {
                    if (!flagAnalysis[flag]) {
                        flagAnalysis[flag] = {
                            count: 0,
                            legitimate_rate: 0,
                            legitimate_count: 0
                        };
                    }
                    flagAnalysis[flag].count++;
                    if (event.is_legitimate_call) {
                        flagAnalysis[flag].legitimate_count++;
                    }
                });
            });

            // Calculate flag legitimacy rates
            Object.values(flagAnalysis).forEach(flag => {
                flag.legitimate_rate = Math.round((flag.legitimate_count / flag.count) * 100);
                delete flag.legitimate_count; // Remove temp field
            });

            const response = {
                success: true,
                data: {
                    summary: {
                        total_calls_analyzed: totalEvents,
                        ai_accuracy_rate: Math.round((legitimateCount / totalEvents) * 100),
                        average_confidence: Math.round((totalConfidence / totalEvents) * 100),
                        average_processing_time: Math.round(totalProcessingTime / totalEvents)
                    },
                    category_breakdown: categoryBreakdown,
                    confidence_distribution: confidenceRanges,
                    performance_metrics: {
                        high_confidence_rate: Math.round((highConfidenceCount / totalEvents) * 100),
                        low_confidence_rate: Math.round((lowConfidenceCount / totalEvents) * 100),
                        spam_detection_rate: Math.round((spamDetectedCount / totalEvents) * 100)
                    },
                    validation_flags: flagAnalysis,
                    date_range: {
                        start: startDate.toISOString().split('T')[0],
                        end: endDate.toISOString().split('T')[0],
                        days_analyzed: days
                    }
                },
                processing_time_ms: Date.now() - startTime
            };

            billingLog('✅ Validation statistics retrieved', {
                organizationId,
                totalEvents,
                accuracyRate: Math.round((legitimateCount / totalEvents) * 100),
                processingTimeMs: Date.now() - startTime
            });

            res.json(response);

        } catch (error) {
            console.error('Error getting validation statistics:', error);
            billingLog('❌ Validation statistics failed', {
                organizationId: req.params.organizationId,
                error: error.message,
                processingTimeMs: Date.now() - startTime
            });
            
            res.status(500).json({
                success: false,
                error: 'Failed to fetch validation statistics',
                details: error.message
            });
        }
    }
);

// ============================================================================
// ERROR HANDLING
// ============================================================================

// Global error handler for this router
router.use((error, req, res, next) => {
    console.error('Receptionist billing routes error:', error);
    
    if (res.headersSent) {
        return next(error);
    }
    
    res.status(500).json({
        success: false,
        error: 'Internal server error in billing system',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
});

export default router;