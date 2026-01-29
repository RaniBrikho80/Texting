import { createClient } from '@supabase/supabase-js';
import { billingLog } from '../../../shared/logging-config.js';

/**
 * Organization Quota Manager Service
 * Handles organization-level quota management for all AI services (receptionist, outbound, custom agents)
 * Ensures thread-safe operations and billing period management
 */
class OrganizationQuotaManagerService {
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

        // Service-specific plan defaults (from database analysis)
        this.SERVICE_PLAN_DEFAULTS = {
            receptionist: {
                starter: { calls_included: 50, overage_rate_cents: 99, monthly_price_cents: 9900 },
                basic: { calls_included: 200, overage_rate_cents: 99, monthly_price_cents: 29900 },
                pro: { calls_included: 600, overage_rate_cents: 99, monthly_price_cents: 89900 },
                enterprise: { calls_included: -1, overage_rate_cents: 25, monthly_price_cents: 0, is_unlimited: true }
            },
            outbound: {
                starter: { calls_included: 1000, overage_rate_cents: 15, monthly_price_cents: 24900 },
                basic: { calls_included: 3000, overage_rate_cents: 15, monthly_price_cents: 79900 },
                pro: { calls_included: 8000, overage_rate_cents: 15, monthly_price_cents: 159900 },
                enterprise: { calls_included: -1, overage_rate_cents: 10, monthly_price_cents: 0, is_unlimited: true }
            },
            inbound: {
                starter: { calls_included: 50, overage_rate_cents: 50, monthly_price_cents: 15900 },
                basic: { calls_included: 200, overage_rate_cents: 50, monthly_price_cents: 39900 },
                pro: { calls_included: 600, overage_rate_cents: 50, monthly_price_cents: 149900 },
                enterprise: { calls_included: -1, overage_rate_cents: 20, monthly_price_cents: 0, is_unlimited: true }
            }
        };

        // Quota status thresholds
        this.STATUS_THRESHOLDS = {
            warning: 85, // 85% usage
            exceeded: 100 // 100% usage
        };

        // Retry configuration for atomic operations
        this.RETRY_CONFIG = {
            maxAttempts: 3,
            baseDelay: 100, // milliseconds
            maxDelay: 1000
        };
    }

    /**
     * Get or create current billing period quota for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Current quota record
     */
    async getCurrentQuota(organizationId) {
        try {
            billingLog('📊 Getting current quota for organization', { organizationId });

            // Use database function to get current quota
            const { data: quotaData, error } = await this.supabase
                .rpc('get_current_quota_for_organization', {
                    p_organization_id: organizationId
                });

            if (error) {
                throw new Error(`Failed to get current quota: ${error.message}`);
            }

            if (!quotaData || quotaData.length === 0) {
                // No quota record exists, create one for current billing period
                billingLog('🆕 No quota record found, creating new one', { organizationId });
                return await this._createCurrentBillingPeriodQuota(organizationId);
            }

            const quota = quotaData[0];
            billingLog('✅ Current quota retrieved', {
                organizationId,
                quotaId: quota.quota_record_id,
                callsRemaining: quota.calls_remaining,
                quotaStatus: quota.quota_status
            });

            return quota;

        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error getting current quota:', error);
            throw error;
        }
    }

    /**
     * Update quota usage with atomic operations to prevent race conditions
     * @param {string} organizationId - Organization ID
     * @param {Object} usageData - Usage data to update
     * @returns {Promise<Object>} Updated quota information
     */
    async updateQuotaUsage(organizationId, usageData) {
        let lastError;
        
        for (let attempt = 1; attempt <= this.RETRY_CONFIG.maxAttempts; attempt++) {
            try {
                billingLog('🔄 Updating quota usage', {
                    organizationId,
                    attempt,
                    usageData
                });

                // Use database function for atomic update
                const { data: updateResult, error } = await this.supabase
                    .rpc('update_quota_usage', {
                        p_organization_id: organizationId,
                        p_is_legitimate: usageData.isLegitimate,
                        p_overage_charge_cents: usageData.overageChargeCents || 0
                    });

                if (error) {
                    throw new Error(`Failed to update quota usage: ${error.message}`);
                }

                if (!updateResult) {
                    throw new Error('No quota record found or update failed');
                }

                // Get updated quota information
                const updatedQuota = await this.getCurrentQuota(organizationId);

                billingLog('✅ Quota usage updated successfully', {
                    organizationId,
                    attempt,
                    newUsage: updatedQuota.legitimate_calls_used,
                    newStatus: updatedQuota.quota_status
                });

                return {
                    success: true,
                    attempt,
                    quota: updatedQuota,
                    usageData
                };

            } catch (error) {
                lastError = error;
                console.warn(`[OrganizationQuotaManagerService] Attempt ${attempt}/${this.RETRY_CONFIG.maxAttempts} failed:`, error.message);

                if (attempt < this.RETRY_CONFIG.maxAttempts) {
                    const delay = Math.min(
                        this.RETRY_CONFIG.baseDelay * Math.pow(2, attempt - 1),
                        this.RETRY_CONFIG.maxDelay
                    );
                    
                    billingLog(`⏳ Retrying quota update in ${delay}ms`, {
                        organizationId,
                        attempt,
                        nextAttempt: attempt + 1
                    });
                    
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            }
        }

        // All attempts failed
        console.error(`[OrganizationQuotaManagerService] All ${this.RETRY_CONFIG.maxAttempts} attempts failed for organization ${organizationId}`);
        throw new Error(`Failed to update quota usage after ${this.RETRY_CONFIG.maxAttempts} attempts. Last error: ${lastError.message}`);
    }

    /**
     * Calculate overage charges for current quota usage
     * @param {Object} quota - Quota record
     * @returns {Object} Overage calculation result
     */
    calculateOverageCharges(quota) {
        try {
            billingLog('💰 Calculating overage charges', {
                organizationId: quota.organization_id,
                callsUsed: quota.legitimate_calls_used,
                callsIncluded: quota.calls_included,
                isUnlimited: quota.is_unlimited
            });

            if (quota.is_unlimited) {
                // Enterprise plan - all calls are charged
                const totalCharges = quota.legitimate_calls_used * (quota.overage_rate_cents / 100);
                return {
                    hasOverage: false,
                    overageCalls: 0,
                    overageChargeCents: 0,
                    totalUsageChargeCents: quota.legitimate_calls_used * quota.overage_rate_cents,
                    totalUsageChargeDollars: totalCharges,
                    plan: 'enterprise'
                };
            }

            const overageCalls = Math.max(0, quota.legitimate_calls_used - quota.calls_included);
            const overageChargeCents = overageCalls * quota.overage_rate_cents;
            
            const result = {
                hasOverage: overageCalls > 0,
                overageCalls,
                overageChargeCents,
                totalUsageChargeCents: overageChargeCents,
                totalUsageChargeDollars: overageChargeCents / 100,
                plan: 'standard',
                callsIncluded: quota.calls_included,
                callsUsed: quota.legitimate_calls_used,
                callsRemaining: Math.max(0, quota.calls_included - quota.legitimate_calls_used)
            };

            billingLog('📊 Overage calculation completed', {
                organizationId: quota.organization_id,
                ...result
            });

            return result;

        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error calculating overage charges:', error);
            throw error;
        }
    }

    /**
     * Get billing period management information
     * Uses subscription-based billing periods (trial or active) instead of calendar months
     * @param {string} organizationId - Organization ID
     * @param {Date} referenceDate - Reference date for billing period (default: now)
     * @returns {Promise<Object>} Billing period information
     */
    async getBillingPeriodInfo(organizationId, referenceDate = new Date()) {
        try {
            billingLog('📅 Getting billing period info', {
                organizationId,
                referenceDate: referenceDate.toISOString()
            });

            let currentPeriodStart;
            let currentPeriodEnd;
            let isSubscriptionBased = false;

            // Try to get subscription-based billing period first
            // Use the same query pattern as receptionist-billing-routes plan-info endpoint for consistency
            let subscriptionInterval = 30; // Default interval in days
            
            try {
                // Query using same join pattern as plan-info endpoint to ensure consistency
                const { data: subscription, error: subError } = await this.supabase
                    .from('organization_subscriptions')
                    .select(`
                        *,
                        user_subscriptions!inner (
                            id,
                            status,
                            current_period_start,
                            current_period_end,
                            trial_start,
                            trial_end
                        )
                    `)
                    .eq('organization_id', organizationId)
                    .in('user_subscriptions.status', ['active', 'trialing'])
                    .limit(1)
                    .maybeSingle();

                if (!subError && subscription?.user_subscriptions) {
                    const userSub = subscription.user_subscriptions;
                    const isTrialing = userSub.status === 'trialing';
                    
                    // For trialing subscriptions, use trial dates; otherwise use current_period dates
                    // This matches the logic in receptionist-billing-routes plan-info endpoint
                    let billingStart = userSub.current_period_start;
                    let billingEnd = userSub.current_period_end;
                    
                    if (isTrialing && userSub.trial_end) {
                        billingStart = userSub.trial_start || userSub.current_period_start;
                        billingEnd = userSub.trial_end;
                    }
                    
                    if (billingStart && billingEnd) {
                        const startDate = new Date(billingStart);
                        const endDate = new Date(billingEnd);
                        
                        // Validate both dates are valid
                        const startValid = !isNaN(startDate.getTime()) && startDate.getFullYear() >= 2020;
                        const endValid = !isNaN(endDate.getTime()) && endDate.getFullYear() >= 2020;
                        
                        if (startValid && endValid && endDate > startDate) {
                            currentPeriodStart = startDate;
                            currentPeriodEnd = endDate;
                            isSubscriptionBased = true;
                            
                            // Calculate actual interval from subscription dates
                            subscriptionInterval = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
                            
                            billingLog('📅 Using subscription-based billing period', {
                                organizationId,
                                status: userSub.status,
                                isTrialing,
                                start: currentPeriodStart.toISOString(),
                                end: currentPeriodEnd.toISOString(),
                                intervalDays: subscriptionInterval
                            });
                        } else {
                            billingLog('⚠️ Subscription dates invalid, falling back to calendar month', {
                                organizationId,
                                status: userSub.status,
                                startValid,
                                endValid,
                                billingStart,
                                billingEnd
                            });
                        }
                    }
                }
            } catch (queryError) {
                billingLog('⚠️ Error querying subscription, falling back to calendar month', {
                    organizationId,
                    error: queryError.message
                });
            }

            // Fallback to calendar month if no valid subscription billing period
            if (!isSubscriptionBased || !currentPeriodEnd || isNaN(currentPeriodEnd.getTime())) {
                const year = referenceDate.getFullYear();
                const month = referenceDate.getMonth();
                currentPeriodStart = new Date(year, month, 1);
                currentPeriodEnd = new Date(year, month + 1, 0, 23, 59, 59, 999);
                
                billingLog('📅 Using calendar-month billing period (fallback)', {
                    organizationId,
                    start: currentPeriodStart.toISOString(),
                    end: currentPeriodEnd.toISOString()
                });
            }

            // Days remaining in current period
            const daysRemaining = Math.max(0, Math.ceil((currentPeriodEnd - referenceDate) / (1000 * 60 * 60 * 24)));
            
            // Progress through current period
            const totalDaysInPeriod = Math.max(1, Math.ceil((currentPeriodEnd - currentPeriodStart) / (1000 * 60 * 60 * 24)));
            const daysElapsed = Math.max(0, totalDaysInPeriod - daysRemaining);
            const periodProgress = (daysElapsed / totalDaysInPeriod) * 100;

            // Calculate next billing period using actual subscription interval
            const intervalMs = subscriptionInterval * 24 * 60 * 60 * 1000;
            const nextPeriodStart = new Date(currentPeriodEnd.getTime() + 1);
            const nextPeriodEnd = new Date(nextPeriodStart.getTime() + intervalMs);
            
            // Calculate previous billing period using actual interval
            const prevPeriodEnd = new Date(currentPeriodStart.getTime() - 1);
            const prevPeriodStart = new Date(prevPeriodEnd.getTime() - intervalMs);

            const billingPeriodInfo = {
                current: {
                    start: currentPeriodStart.toISOString().split('T')[0],
                    end: currentPeriodEnd.toISOString().split('T')[0],
                    daysRemaining,
                    daysElapsed,
                    totalDays: totalDaysInPeriod,
                    progressPercentage: Math.round(periodProgress)
                },
                next: {
                    start: nextPeriodStart.toISOString().split('T')[0],
                    end: nextPeriodEnd.toISOString().split('T')[0]
                },
                previous: {
                    start: prevPeriodStart.toISOString().split('T')[0],
                    end: prevPeriodEnd.toISOString().split('T')[0]
                },
                isSubscriptionBased
            };

            billingLog('✅ Billing period info calculated', {
                organizationId,
                currentPeriod: billingPeriodInfo.current,
                daysRemaining,
                progressPercentage: billingPeriodInfo.current.progressPercentage,
                isSubscriptionBased
            });

            return billingPeriodInfo;

        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error getting billing period info:', error);
            throw error;
        }
    }

    /**
     * Check if quota needs to be rolled over to new billing period
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Rollover check result
     */
    async checkQuotaRollover(organizationId) {
        try {
            billingLog('🔄 Checking quota rollover', { organizationId });

            const currentQuota = await this.getCurrentQuota(organizationId);
            const now = new Date();
            const billingPeriodEnd = new Date(currentQuota.billing_period_end);

            const needsRollover = now > billingPeriodEnd;

            if (needsRollover) {
                billingLog('📅 Quota rollover needed', {
                    organizationId,
                    currentPeriodEnd: currentQuota.billing_period_end,
                    now: now.toISOString()
                });

                // Create new billing period quota
                const newQuota = await this._createNextBillingPeriodQuota(organizationId, currentQuota);
                
                return {
                    needsRollover: true,
                    previousQuota: currentQuota,
                    newQuota,
                    rolloverDate: now.toISOString()
                };
            }

            billingLog('✅ No quota rollover needed', {
                organizationId,
                currentPeriodEnd: currentQuota.billing_period_end,
                daysRemaining: Math.ceil((billingPeriodEnd - now) / (1000 * 60 * 60 * 24))
            });

            return {
                needsRollover: false,
                currentQuota,
                daysRemaining: Math.ceil((billingPeriodEnd - now) / (1000 * 60 * 60 * 24))
            };

        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error checking quota rollover:', error);
            throw error;
        }
    }

    /**
     * Get quota analytics and insights
     * @param {string} organizationId - Organization ID
     * @param {number} months - Number of months to analyze (default: 3)
     * @returns {Promise<Object>} Quota analytics
     */
    async getQuotaAnalytics(organizationId, months = 3) {
        try {
            billingLog('📈 Getting quota analytics', { organizationId, months });

            // Calculate date range
            const endDate = new Date();
            const startDate = new Date();
            startDate.setMonth(startDate.getMonth() - months);

            // Get historical quota data
            const { data: historicalData, error } = await this.supabase
                .from('organization_receptionist_quotas')
                .select('*')
                .eq('organization_id', organizationId)
                .gte('billing_period_start', startDate.toISOString().split('T')[0])
                .lte('billing_period_end', endDate.toISOString().split('T')[0])
                .order('billing_period_start', { ascending: true });

            if (error) {
                throw new Error(`Failed to get historical quota data: ${error.message}`);
            }

            // Calculate analytics
            const analytics = this._calculateQuotaAnalytics(historicalData || []);

            billingLog('✅ Quota analytics calculated', {
                organizationId,
                periodsAnalyzed: analytics.periodsAnalyzed,
                averageUsage: analytics.averageUsagePercentage,
                totalCost: analytics.totalCostDollars
            });

            return {
                organizationId,
                analysisMonths: months,
                dateRange: {
                    start: startDate.toISOString().split('T')[0],
                    end: endDate.toISOString().split('T')[0]
                },
                ...analytics
            };

        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error getting quota analytics:', error);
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
            billingLog('🆕 Creating current billing period quota', { organizationId });

            const now = new Date();
            const billingStart = new Date(now.getFullYear(), now.getMonth(), 1);
            const billingEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

            // Get organization subscription plan info (with fallback to defaults)
            let planInfo;
            try {
                planInfo = await this._getOrganizationPlan(organizationId);
            } catch (planError) {
                billingLog('⚠️ Error getting plan info, using defaults', {
                    organizationId,
                    error: planError.message
                });
                planInfo = {
                    subscription_plan_id: null,
                    plan_tier: 'starter',
                    service_type: 'receptionist',
                    monthly_calls_included: 50,
                    monthly_price_cents: 9900
                };
            }

            const planDefaults = this.SERVICE_PLAN_DEFAULTS.receptionist[planInfo.plan_tier] ||
                                this.SERVICE_PLAN_DEFAULTS.receptionist.starter;

            // Create quota record directly in database - only include required fields and let defaults handle the rest
            const quotaData = {
                organization_id: organizationId,
                billing_period_start: billingStart.toISOString().split('T')[0],
                billing_period_end: billingEnd.toISOString().split('T')[0],
                subscription_plan_id: planInfo.subscription_plan_id,
                plan_tier: planInfo.plan_tier,
                calls_included: planDefaults.calls_included,
                is_unlimited: planDefaults.is_unlimited || false,
                overage_rate_cents: planDefaults.overage_rate_cents
                // Let database defaults handle: legitimate_calls_used, total_calls_processed, etc.
            };

            const { data: createdQuota, error } = await this.supabase
                .from('organization_receptionist_quotas')
                .insert(quotaData)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to create billing period quota: ${error.message}`);
            }

            billingLog('✅ Current billing period quota created', {
                organizationId,
                quotaId: createdQuota.id,
                billingPeriod: `${billingStart.toISOString().split('T')[0]} to ${billingEnd.toISOString().split('T')[0]}`,
                planTier: planInfo.plan_tier
            });

            // Format the response to match expected structure
            return {
                quota_record_id: createdQuota.id,
                organization_id: organizationId,
                billing_period_start: createdQuota.billing_period_start,
                billing_period_end: createdQuota.billing_period_end,
                plan_tier: createdQuota.plan_tier,
                calls_included: createdQuota.calls_included,
                legitimate_calls_used: 0,
                calls_remaining: createdQuota.calls_included,
                quota_status: 'normal',
                is_unlimited: createdQuota.is_unlimited,
                overage_rate_cents: createdQuota.overage_rate_cents
            };

        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error creating current billing period quota:', error);
            throw error;
        }
    }

    /**
     * Create quota record for next billing period
     * @param {string} organizationId - Organization ID
     * @param {Object} currentQuota - Current quota record
     * @returns {Promise<Object>} Created next period quota
     */
    async _createNextBillingPeriodQuota(organizationId, currentQuota) {
        try {
            billingLog('📅 Creating next billing period quota', { organizationId });

            const currentEnd = new Date(currentQuota.billing_period_end);
            const nextStart = new Date(currentEnd);
            nextStart.setDate(nextStart.getDate() + 1);
            const nextEnd = new Date(nextStart.getFullYear(), nextStart.getMonth() + 1, 0);

            const { data: quotaId, error } = await this.supabase
                .rpc('create_billing_period_quota', {
                    p_organization_id: organizationId,
                    p_billing_start: nextStart.toISOString().split('T')[0],
                    p_billing_end: nextEnd.toISOString().split('T')[0],
                    p_subscription_plan_id: currentQuota.subscription_plan_id
                });

            if (error) {
                throw new Error(`Failed to create next billing period quota: ${error.message}`);
            }

            return await this.getCurrentQuota(organizationId);
        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error creating next billing period quota:', error);
            throw error;
        }
    }

    /**
     * Get organization's subscription plan information
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Plan information
     */
    async _getOrganizationPlan(organizationId) {
        try {
            // Now querying organization_subscriptions directly (no longer going through user_subscriptions)
            const { data: orgSub, error } = await this.supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plan:subscription_plans!inner (*)
                `)
                .eq('organization_id', organizationId)
                .eq('status', 'active')
                .single();

            if (error || !orgSub) {
                // Return default plan if no subscription found
                return {
                    subscription_plan_id: null,
                    plan_tier: 'starter',
                    service_type: 'receptionist',
                    monthly_calls_included: 50,
                    monthly_price_cents: 9900
                };
            }

            const plan = orgSub.subscription_plan;
            return {
                subscription_plan_id: plan.id,
                plan_tier: plan.plan_tier,
                service_type: plan.service_type,
                monthly_calls_included: plan.monthly_calls_included,
                monthly_price_cents: plan.monthly_price_cents
            };
        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error getting organization plan:', error);
            throw error;
        }
    }

    /**
     * Calculate quota analytics from historical data
     * @param {Array} historicalData - Historical quota records
     * @returns {Object} Analytics calculation result
     */
    _calculateQuotaAnalytics(historicalData) {
        const analytics = {
            periodsAnalyzed: historicalData.length,
            totalCallsProcessed: 0,
            totalLegitimateCallsUsed: 0,
            totalInvalidCallsFiltered: 0,
            totalOverageCalls: 0,
            totalCostCents: 0,
            totalCostDollars: 0,
            totalOverageCostCents: 0,
            totalOverageCostDollars: 0,
            averageUsagePercentage: 0,
            averageSpamFilterRate: 0,
            averageLegitimateCallRate: 0,
            aiValidationAccuracy: 0,
            periods: []
        };

        if (historicalData.length === 0) {
            return analytics;
        }

        let totalUsagePercentage = 0;
        let totalSpamFilterRate = 0;
        let totalLegitimateCallRate = 0;
        let totalAiAccuracy = 0;

        historicalData.forEach(quota => {
            const period = {
                billingPeriod: `${quota.billing_period_start} to ${quota.billing_period_end}`,
                planTier: quota.plan_tier,
                callsIncluded: quota.calls_included,
                callsUsed: quota.legitimate_calls_used,
                callsProcessed: quota.total_calls_processed,
                invalidCallsFiltered: quota.invalid_calls_filtered,
                overageCalls: quota.overage_calls,
                usagePercentage: quota.quota_percentage_used || 0,
                costCents: quota.total_cost_cents || 0,
                costDollars: (quota.total_cost_cents || 0) / 100,
                overageCostCents: quota.overage_cost_cents || 0,
                overageCostDollars: (quota.overage_cost_cents || 0) / 100,
                quotaStatus: quota.quota_status
            };

            analytics.periods.push(period);
            analytics.totalCallsProcessed += quota.total_calls_processed || 0;
            analytics.totalLegitimateCallsUsed += quota.legitimate_calls_used || 0;
            analytics.totalInvalidCallsFiltered += quota.invalid_calls_filtered || 0;
            analytics.totalOverageCalls += quota.overage_calls || 0;
            analytics.totalCostCents += quota.total_cost_cents || 0;
            analytics.totalOverageCostCents += quota.overage_cost_cents || 0;

            totalUsagePercentage += quota.quota_percentage_used || 0;
            
            // Calculate spam filter rate
            const spamFilterRate = quota.total_calls_processed > 0 ? 
                (quota.invalid_calls_filtered / quota.total_calls_processed) * 100 : 0;
            totalSpamFilterRate += spamFilterRate;

            // Calculate legitimate call rate
            const legitimateCallRate = quota.total_calls_processed > 0 ? 
                (quota.legitimate_calls_used / quota.total_calls_processed) * 100 : 0;
            totalLegitimateCallRate += legitimateCallRate;

            totalAiAccuracy += quota.ai_validation_accuracy || 0;
        });

        // Calculate averages
        analytics.averageUsagePercentage = totalUsagePercentage / historicalData.length;
        analytics.averageSpamFilterRate = totalSpamFilterRate / historicalData.length;
        analytics.averageLegitimateCallRate = totalLegitimateCallRate / historicalData.length;
        analytics.aiValidationAccuracy = totalAiAccuracy / historicalData.length;
        analytics.totalCostDollars = analytics.totalCostCents / 100;
        analytics.totalOverageCostDollars = analytics.totalOverageCostCents / 100;

        return analytics;
    }

    /**
     * Check if organization needs quota notifications
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Notification check result
     */
    async checkQuotaNotifications(organizationId) {
        try {
            const quota = await this.getCurrentQuota(organizationId);
            const notifications = [];

            if (quota.quota_status === 'exceeded') {
                notifications.push({
                    type: 'quota_exceeded',
                    urgency: 'high',
                    message: 'Organization has exceeded their call quota',
                    data: {
                        callsUsed: quota.legitimate_calls_used,
                        callsIncluded: quota.calls_included,
                        overageCalls: quota.legitimate_calls_used - quota.calls_included
                    }
                });
            } else if (quota.quota_status === 'warning') {
                notifications.push({
                    type: 'quota_warning',
                    urgency: 'medium',
                    message: 'Organization is approaching their call quota limit',
                    data: {
                        callsUsed: quota.legitimate_calls_used,
                        callsIncluded: quota.calls_included,
                        usagePercentage: quota.quota_percentage_used
                    }
                });
            }

            return {
                organizationId,
                quota,
                notifications,
                requiresAttention: notifications.length > 0
            };
        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error checking quota notifications:', error);
            throw error;
        }
    }

    /**
     * Get quota summary for multiple organizations (admin view)
     * @param {Array} organizationIds - Array of organization IDs
     * @returns {Promise<Object>} Multi-organization quota summary
     */
    async getMultiOrganizationQuotaSummary(organizationIds) {
        try {
            billingLog('📊 Getting multi-organization quota summary', { 
                organizationCount: organizationIds.length 
            });

            const summaries = [];
            const errors = [];

            for (const orgId of organizationIds) {
                try {
                    const quota = await this.getCurrentQuota(orgId);
                    const overageCalc = this.calculateOverageCharges(quota);
                    
                    summaries.push({
                        organizationId: orgId,
                        quota,
                        overageCalculation: overageCalc,
                        timestamp: new Date().toISOString()
                    });
                } catch (error) {
                    errors.push({
                        organizationId: orgId,
                        error: error.message
                    });
                }
            }

            const totalStats = this._calculateMultiOrgStats(summaries);

            return {
                timestamp: new Date().toISOString(),
                organizationsAnalyzed: summaries.length,
                errors: errors.length,
                totalStats,
                organizationSummaries: summaries,
                errorDetails: errors
            };
        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error getting multi-org summary:', error);
            throw error;
        }
    }

    /**
     * Calculate statistics across multiple organizations
     * @param {Array} summaries - Organization summaries
     * @returns {Object} Aggregated statistics
     */
    _calculateMultiOrgStats(summaries) {
        const stats = {
            totalOrganizations: summaries.length,
            totalCallsUsed: 0,
            totalCallsIncluded: 0,
            totalOverageCalls: 0,
            totalRevenueCents: 0,
            totalRevenueDollars: 0,
            quotaStatusDistribution: {
                normal: 0,
                warning: 0,
                exceeded: 0,
                unlimited: 0
            },
            planTierDistribution: {},
            averageUsagePercentage: 0
        };

        let totalUsagePercentage = 0;

        summaries.forEach(summary => {
            const quota = summary.quota;
            const overage = summary.overageCalculation;

            stats.totalCallsUsed += quota.legitimate_calls_used || 0;
            stats.totalCallsIncluded += quota.is_unlimited ? 0 : (quota.calls_included || 0);
            stats.totalOverageCalls += overage.overageCalls || 0;
            stats.totalRevenueCents += overage.totalUsageChargeCents || 0;

            // Count quota status distribution
            stats.quotaStatusDistribution[quota.quota_status] = 
                (stats.quotaStatusDistribution[quota.quota_status] || 0) + 1;

            // Count plan tier distribution
            stats.planTierDistribution[quota.plan_tier] = 
                (stats.planTierDistribution[quota.plan_tier] || 0) + 1;

            // Add to usage percentage total
            if (!quota.is_unlimited && quota.calls_included > 0) {
                totalUsagePercentage += (quota.legitimate_calls_used / quota.calls_included) * 100;
            }
        });

        stats.totalRevenueDollars = stats.totalRevenueCents / 100;
        stats.averageUsagePercentage = summaries.length > 0 ? 
            totalUsagePercentage / summaries.length : 0;

        return stats;
    }

    /**
     * Reset quota for a new billing period when subscription renews
     * Called from Stripe invoice.paid webhook to synchronize quota with billing cycle
     * @param {string} organizationId - Organization ID
     * @param {Date} periodStart - New billing period start date
     * @param {Date} periodEnd - New billing period end date
     * @returns {Promise<Object>} Reset result
     */
    async resetQuotaForNewBillingPeriod(organizationId, periodStart, periodEnd) {
        try {
            billingLog('🔄 Resetting quota for new billing period', {
                organizationId,
                periodStart: periodStart.toISOString(),
                periodEnd: periodEnd.toISOString()
            });

            // Get current quota to check if we need a new record or can update existing
            const currentQuota = await this.getCurrentQuota(organizationId);
            
            // Check if we're starting a new billing period
            const newPeriodStartStr = periodStart.toISOString().split('T')[0];
            const newPeriodEndStr = periodEnd.toISOString().split('T')[0];
            const currentPeriodEndStr = currentQuota.billing_period_end;
            
            // If the new period starts after the current period, create a new quota record
            if (new Date(newPeriodStartStr) > new Date(currentPeriodEndStr)) {
                billingLog('📅 Creating new quota record for billing period', {
                    organizationId,
                    newPeriod: `${newPeriodStartStr} to ${newPeriodEndStr}`
                });
                
                // Get plan info for new quota
                let planInfo;
                try {
                    planInfo = await this._getOrganizationPlan(organizationId);
                } catch (planError) {
                    billingLog('⚠️ Error getting plan info for reset, using current quota values', {
                        organizationId,
                        error: planError.message
                    });
                    planInfo = {
                        subscription_plan_id: currentQuota.subscription_plan_id,
                        plan_tier: currentQuota.plan_tier,
                        monthly_calls_included: currentQuota.calls_included,
                        monthly_price_cents: 9900
                    };
                }

                const planDefaults = this.SERVICE_PLAN_DEFAULTS.receptionist[planInfo.plan_tier] ||
                                    this.SERVICE_PLAN_DEFAULTS.receptionist.starter;

                // Insert new quota record for new billing period
                const quotaData = {
                    organization_id: organizationId,
                    billing_period_start: newPeriodStartStr,
                    billing_period_end: newPeriodEndStr,
                    subscription_plan_id: planInfo.subscription_plan_id,
                    plan_tier: planInfo.plan_tier,
                    calls_included: planDefaults.calls_included,
                    legitimate_calls_used: 0,
                    total_calls_processed: 0,
                    is_unlimited: planDefaults.is_unlimited || false,
                    overage_rate_cents: planDefaults.overage_rate_cents,
                    quota_status: 'normal',
                    overage_charges_cents: 0
                };

                const { data: newQuota, error } = await this.supabase
                    .from('organization_receptionist_quotas')
                    .insert(quotaData)
                    .select()
                    .single();

                if (error) {
                    throw new Error(`Failed to create new billing period quota: ${error.message}`);
                }

                billingLog('✅ New billing period quota created', {
                    organizationId,
                    quotaId: newQuota.id,
                    callsIncluded: newQuota.calls_included,
                    billingPeriod: `${newPeriodStartStr} to ${newPeriodEndStr}`
                });

                return {
                    success: true,
                    action: 'created_new_period',
                    quota: newQuota
                };

            } else {
                // Update existing quota record - reset usage counters
                billingLog('🔄 Updating existing quota record for period reset', {
                    organizationId,
                    quotaId: currentQuota.quota_record_id
                });

                const { data: updatedQuota, error } = await this.supabase
                    .from('organization_receptionist_quotas')
                    .update({
                        billing_period_start: newPeriodStartStr,
                        billing_period_end: newPeriodEndStr,
                        legitimate_calls_used: 0,
                        total_calls_processed: 0,
                        quota_status: 'normal',
                        overage_charges_cents: 0,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', currentQuota.quota_record_id)
                    .select()
                    .single();

                if (error) {
                    throw new Error(`Failed to reset quota for billing period: ${error.message}`);
                }

                billingLog('✅ Existing quota record reset for new billing period', {
                    organizationId,
                    quotaId: updatedQuota.id,
                    billingPeriod: `${newPeriodStartStr} to ${newPeriodEndStr}`
                });

                return {
                    success: true,
                    action: 'reset_existing',
                    quota: updatedQuota
                };
            }

        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error resetting quota for new billing period:', error);
            throw error;
        }
    }

    /**
     * Provision initial quota for a new subscription
     * Called when a subscription is first created
     * @param {string} organizationId - Organization ID
     * @param {string} planId - Subscription plan ID
     * @param {Date} periodStart - Billing period start date
     * @param {Date} periodEnd - Billing period end date
     * @returns {Promise<Object>} Created quota record
     */
    async provisionInitialQuota(organizationId, planId, periodStart, periodEnd) {
        try {
            billingLog('📦 Provisioning initial quota for new subscription', {
                organizationId,
                planId,
                periodStart: periodStart.toISOString(),
                periodEnd: periodEnd.toISOString()
            });

            // Get the plan details
            const { data: plan, error: planError } = await this.supabase
                .from('subscription_plans')
                .select('*')
                .eq('id', planId)
                .single();

            if (planError || !plan) {
                throw new Error(`Plan not found: ${planId}`);
            }

            // Get plan defaults based on tier
            const planDefaults = this.SERVICE_PLAN_DEFAULTS[plan.service_type]?.[plan.plan_tier] || 
                                this.SERVICE_PLAN_DEFAULTS.receptionist.starter;

            const periodStartStr = periodStart.toISOString().split('T')[0];
            const periodEndStr = periodEnd.toISOString().split('T')[0];

            // Check if quota already exists for this exact period or any overlapping period
            // Overlap detection: existing.end >= new.start AND existing.start <= new.end
            const { data: existingQuota, error: checkError } = await this.supabase
                .from('organization_receptionist_quotas')
                .select('id, billing_period_start, billing_period_end')
                .eq('organization_id', organizationId)
                .or(`billing_period_start.eq.${periodStartStr},and(billing_period_start.lte.${periodEndStr},billing_period_end.gte.${periodStartStr})`)
                .limit(1)
                .maybeSingle();

            if (existingQuota) {
                billingLog('⚠️ Quota already exists for this period, returning existing', {
                    organizationId,
                    existingQuotaId: existingQuota.id
                });
                return existingQuota;
            }

            // Create the initial quota record
            const quotaData = {
                organization_id: organizationId,
                subscription_plan_id: planId,
                billing_period_start: periodStartStr,
                billing_period_end: periodEndStr,
                plan_tier: plan.plan_tier,
                calls_included: plan.monthly_calls_included || planDefaults.calls_included,
                is_unlimited: plan.plan_tier === 'enterprise' || planDefaults.is_unlimited || false,
                overage_rate_cents: planDefaults.overage_rate_cents || 99,
                base_cost_cents: plan.monthly_price_cents || planDefaults.monthly_price_cents,
                legitimate_calls_used: 0,
                total_calls_processed: 0,
                invalid_calls_filtered: 0,
                overage_calls: 0,
                overage_cost_cents: 0,
                quota_status: 'normal'
            };

            const { data: createdQuota, error: createError } = await this.supabase
                .from('organization_receptionist_quotas')
                .insert(quotaData)
                .select()
                .single();

            if (createError) {
                throw new Error(`Failed to create initial quota: ${createError.message}`);
            }

            billingLog('✅ Initial quota provisioned successfully', {
                organizationId,
                quotaId: createdQuota.id,
                callsIncluded: createdQuota.calls_included,
                planTier: createdQuota.plan_tier,
                billingPeriod: `${periodStartStr} to ${periodEndStr}`
            });

            return createdQuota;

        } catch (error) {
            console.error('[OrganizationQuotaManagerService] Error provisioning initial quota:', error);
            throw error;
        }
    }
}

// Export singleton instance
const organizationQuotaManagerService = new OrganizationQuotaManagerService();
export default organizationQuotaManagerService;

// Also export the class for testing
export { OrganizationQuotaManagerService };