import { createClient } from '@supabase/supabase-js';
import { BillingService } from './BillingService.js';
import PhoneNumberBillingService from '../../telephony/services/PhoneNumberBillingService.js';
import CPSBillingService from './CPSBillingService.js';
import { billingLog } from '../../../shared/logging-config.js';
import { smsDeliveryService } from '../../notifications/services/SMSDeliveryService.js';
import { organizationAlertService } from '../../notifications/services/OrganizationAlertService.js';

/**
 * BillingMonitor - Background service for automatic billing
 * Monitors organization balances and triggers charges when thresholds are reached
 * Runs every 5 minutes to ensure timely billing
 */
class BillingMonitor {
    constructor() {
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
        }
        
        this.supabase = createClient(supabaseUrl, serviceRoleKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        });
        
        this.billingService = new BillingService();
        this.phoneNumberBillingService = new PhoneNumberBillingService();
        this.cpsBillingService = new CPSBillingService();
        this.isRunning = false;
        this.monitorInterval = null;
        this.phoneNumberBillingInterval = null;
        this.cpsBillingInterval = null;
        this.CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
        this.PHONE_BILLING_CHECK_MS = 24 * 60 * 60 * 1000; // 24 hours
        this.lastPhoneBillingCheck = null;
        this.lastCpsBillingCheck = null;
        
        // Per-org cooldown tracking to prevent spam logging
        this.orgCheckCooldowns = new Map(); // organizationId -> lastLoggedAt timestamp
        this.ORG_LOG_COOLDOWN_MS = 15 * 60 * 1000; // 15-minute cooldown per org for logging
    }

    /**
     * Start the billing monitor
     */
    async start() {
        if (this.isRunning) {
            console.log('[BillingMonitor] Already running');
            return;
        }

        this.isRunning = true;
        console.log('[BillingMonitor] 🚀 Starting billing monitor (balance checks every 5 minutes, DID billing daily)');

        // Run initial checks immediately
        await this.checkAllOrganizations();
        await this.checkPhoneNumberBilling();
        await this.checkCpsBilling();

        // Schedule recurring balance checks (every 5 minutes)
        this.monitorInterval = setInterval(async () => {
            await this.checkAllOrganizations();
        }, this.CHECK_INTERVAL_MS);

        // Schedule phone number billing checks (daily at 2 AM)
        this.schedulePhoneNumberBilling();
        
        // Schedule CPS billing checks (monthly on the 1st at 3 AM)
        this.scheduleCpsBilling();

        console.log('[BillingMonitor] ✅ Billing monitor started successfully');
    }

    /**
     * Schedule daily phone number billing checks
     * Runs at 2 AM server time every day
     */
    schedulePhoneNumberBilling() {
        const scheduleNextCheck = () => {
            const now = new Date();
            const next2AM = new Date(now);
            
            // Set to 2 AM
            next2AM.setHours(2, 0, 0, 0);
            
            // If 2 AM has passed today, schedule for tomorrow
            if (next2AM <= now) {
                next2AM.setDate(next2AM.getDate() + 1);
            }
            
            const msUntilNext = next2AM.getTime() - now.getTime();
            
            console.log(`[BillingMonitor] 📅 Next phone number billing check scheduled for ${next2AM.toISOString()}`);
            
            this.phoneNumberBillingInterval = setTimeout(async () => {
                await this.checkPhoneNumberBilling();
                scheduleNextCheck(); // Schedule the next check after this one completes
            }, msUntilNext);
        };
        
        scheduleNextCheck();
    }

    /**
     * Check and process phone number billing
     */
    async checkPhoneNumberBilling() {
        try {
            console.log('[BillingMonitor] 📞 Starting phone number billing check');
            this.lastPhoneBillingCheck = new Date();
            
            await this.phoneNumberBillingService.processDailyBilling();
            
            console.log('[BillingMonitor] ✅ Phone number billing check complete');
        } catch (error) {
            console.error('[BillingMonitor] ❌ Error in phone number billing check:', error);
        }
    }

    /**
     * Schedule monthly CPS billing checks
     * Runs on the 1st of each month at 3 AM server time
     */
    scheduleCpsBilling() {
        const scheduleNextCheck = () => {
            const now = new Date();
            const next1stAt3AM = new Date(now);
            
            // Set to 3 AM on the 1st of month
            next1stAt3AM.setDate(1);
            next1stAt3AM.setHours(3, 0, 0, 0);
            
            // If we're past the 1st at 3 AM this month, schedule for next month
            if (next1stAt3AM <= now) {
                next1stAt3AM.setMonth(next1stAt3AM.getMonth() + 1);
            }
            
            const msUntilNext = next1stAt3AM.getTime() - now.getTime();
            
            console.log(`[BillingMonitor] 📅 Next CPS billing check scheduled for ${next1stAt3AM.toISOString()}`);
            
            this.cpsBillingInterval = setTimeout(async () => {
                await this.processCpsBilling();
                scheduleNextCheck(); // Schedule the next check after this one completes
            }, msUntilNext);
        };
        
        scheduleNextCheck();
    }

    /**
     * Check if CPS billing should run (only on the 1st of each month)
     * Called on startup to process any missed billing
     */
    async checkCpsBilling() {
        try {
            const today = new Date();
            
            // Only run if it's the 1st of the month
            if (today.getDate() !== 1) {
                console.log('[BillingMonitor] ⏸️ CPS billing skipped - not the 1st of month');
                return;
            }
            
            await this.processCpsBilling();
        } catch (error) {
            console.error('[BillingMonitor] ❌ Error in CPS billing check:', error);
        }
    }

    /**
     * Process monthly CPS billing for all organizations
     */
    async processCpsBilling() {
        try {
            console.log('[BillingMonitor] ⚡ Starting monthly CPS billing');
            this.lastCpsBillingCheck = new Date();
            
            await this.cpsBillingService.processMonthlyBilling();
            
            console.log('[BillingMonitor] ✅ Monthly CPS billing complete');
        } catch (error) {
            console.error('[BillingMonitor] ❌ Error in CPS billing:', error);
        }
    }

    /**
     * Stop the billing monitor
     */
    stop() {
        if (!this.isRunning) {
            console.log('[BillingMonitor] Not running');
            return;
        }

        console.log('[BillingMonitor] 🛑 Stopping billing monitor');
        
        if (this.monitorInterval) {
            clearInterval(this.monitorInterval);
            this.monitorInterval = null;
        }

        if (this.phoneNumberBillingInterval) {
            clearTimeout(this.phoneNumberBillingInterval);
            this.phoneNumberBillingInterval = null;
        }

        if (this.cpsBillingInterval) {
            clearTimeout(this.cpsBillingInterval);
            this.cpsBillingInterval = null;
        }

        this.isRunning = false;
        console.log('[BillingMonitor] ✅ Billing monitor stopped');
    }

    /**
     * Check all organizations for billing threshold violations
     */
    async checkAllOrganizations() {
        try {
            billingLog('🔍 BillingMonitor: Starting organization balance check');

            // Query organizations with their balances from organization_balances table
            // Note: auto_billing fields may not exist in current schema - this will fetch all orgs for now
            const { data: orgBalances, error } = await this.supabase
                .from('organization_balances')
                .select(`
                    organization_id,
                    balance,
                    auto_recharge_enabled,
                    auto_recharge_threshold,
                    organizations!inner(id, name)
                `)
                .order('balance', { ascending: true });

            if (error) {
                console.error('[BillingMonitor] ❌ Error fetching organizations:', error);
                return;
            }

            // Transform to expected format
            const organizations = orgBalances?.map(ob => ({
                id: ob.organization_id,
                name: ob.organizations.name,
                balance: ob.balance,
                auto_billing_enabled: ob.auto_recharge_enabled || false,
                billing_threshold: ob.auto_recharge_threshold || 10,
                payment_retry_count: 0,
                campaigns_suspended: false
            })) || [];

            if (!organizations || organizations.length === 0) {
                billingLog('BillingMonitor: No organizations with auto-billing enabled');
                return;
            }

            // Filter organizations with auto_recharge enabled and below threshold
            const organizationsBelowThreshold = organizations.filter(org => {
                const balanceDollars = org.balance || 0;
                const thresholdDollars = org.billing_threshold || 10; // Default $10
                return org.auto_billing_enabled && balanceDollars <= thresholdDollars;
            });

            billingLog('📊 BillingMonitor: Organization status', {
                total: organizations.length,
                belowThreshold: organizationsBelowThreshold.length,
                healthy: organizations.length - organizationsBelowThreshold.length
            });

            // Check all organizations for low balance alerts (independent of auto-billing)
            for (const org of organizations) {
                try {
                    await organizationAlertService.checkLowBalanceAlert(org.id, org.balance || 0);
                } catch (alertError) {
                    console.warn('[BillingMonitor] Failed to check low balance alert:', alertError.message);
                }
            }

            if (organizationsBelowThreshold.length === 0) {
                billingLog('✅ BillingMonitor: All organizations have healthy balances');
                return;
            }

            // Process each organization below threshold
            for (const org of organizationsBelowThreshold) {
                await this.processOrganization(org);
            }

            billingLog('✅ BillingMonitor: Completed balance check cycle');

        } catch (error) {
            console.error('[BillingMonitor] ❌ Error in checkAllOrganizations:', error);
        }
    }

    /**
     * Check if we should log for this org (cooldown-based spam prevention)
     */
    _shouldLogForOrg(orgId) {
        const lastLogged = this.orgCheckCooldowns.get(orgId);
        const now = Date.now();
        if (!lastLogged || (now - lastLogged) >= this.ORG_LOG_COOLDOWN_MS) {
            this.orgCheckCooldowns.set(orgId, now);
            return true;
        }
        return false;
    }

    /**
     * Process a single organization for billing
     */
    async processOrganization(org) {
        try {
            const balanceDollars = org.balance || 0;
            const thresholdDollars = org.billing_threshold || 10;
            const shouldLog = this._shouldLogForOrg(org.id);

            if (shouldLog) {
                billingLog('💳 Processing organization for auto-billing', {
                    organizationId: org.id,
                    organizationName: org.name,
                    currentBalance: balanceDollars,
                    threshold: thresholdDollars,
                    retryCount: org.payment_retry_count || 0
                });
            }

            // Check if there's a pending retry scheduled
            const { data: pendingAttempt } = await this.supabase
                .from('auto_billing_attempts')
                .select('*')
                .eq('organization_id', org.id)
                .eq('status', 'pending')
                .not('next_retry_at', 'is', null)
                .gt('next_retry_at', new Date().toISOString())
                .order('next_retry_at', { ascending: true })
                .limit(1)
                .single();

            if (pendingAttempt) {
                if (shouldLog) {
                    billingLog('⏳ Retry scheduled for later', {
                        organizationId: org.id,
                        nextRetryAt: pendingAttempt.next_retry_at,
                        attemptNumber: pendingAttempt.attempt_number
                    });
                }
                return;
            }

            // Attempt to charge
            const chargeResult = await this.billingService.chargeThresholdAmount(org.id);

            if (chargeResult.success) {
                billingLog('✅ Successfully charged organization', {
                    organizationId: org.id,
                    amount: chargeResult.chargeAmount,
                    newBalance: chargeResult.newBalance
                });

                // Record successful attempt
                await this.recordBillingAttempt(org.id, chargeResult.chargeAmount * 100, 1, 'succeeded', {
                    payment_intent_id: chargeResult.paymentIntentId,
                    previous_balance: chargeResult.previousBalance,
                    new_balance: chargeResult.newBalance
                });

                // Send SMS notification for successful auto-recharge
                try {
                    await smsDeliveryService.notifyBalanceAlert({
                        alertType: 'auto_recharge',
                        organizationId: org.id,
                        amount: chargeResult.chargeAmount,
                        balance: chargeResult.newBalance
                    });
                } catch (smsError) {
                    console.warn('[BillingMonitor] Failed to send SMS notification:', smsError.message);
                }

            } else {
                billingLog('❌ Failed to charge organization', {
                    organizationId: org.id,
                    error: chargeResult.error,
                    retryCount: org.payment_retry_count || 0
                });

                // Send SMS notification for payment failure
                try {
                    await smsDeliveryService.notifyBalanceAlert({
                        alertType: 'payment_failed',
                        organizationId: org.id,
                        amount: 0,
                        balance: balanceDollars
                    });
                } catch (smsError) {
                    console.warn('[BillingMonitor] Failed to send SMS notification:', smsError.message);
                }

                // Send organization alert for card charge failure
                try {
                    // Check if the error is due to missing payment method
                    const isMissingPaymentMethod = chargeResult.error?.toLowerCase().includes('no default payment method') ||
                        chargeResult.error?.toLowerCase().includes('no payment method');
                    
                    if (isMissingPaymentMethod) {
                        await organizationAlertService.sendAlert(org.id, 'card_data_missing', {
                            message: 'No valid payment method on file. Please update your billing information to continue using our services.'
                        });
                    } else {
                        await organizationAlertService.sendAlert(org.id, 'card_charge_failed', {
                            amount: chargeResult.attemptedAmount || 0,
                            reason: chargeResult.error || 'Payment declined',
                            errorCode: chargeResult.errorCode
                        });
                    }
                } catch (alertError) {
                    console.warn('[BillingMonitor] Failed to send billing alert:', alertError.message);
                }

                // Handle retry logic
                await this.handlePaymentFailure(org, chargeResult);
            }

        } catch (error) {
            console.error(`[BillingMonitor] Error processing organization ${org.id}:`, error);
        }
    }

    /**
     * Handle payment failure with retry logic
     */
    async handlePaymentFailure(org, chargeResult) {
        try {
            const retryCount = (org.payment_retry_count || 0) + 1;
            const maxRetries = 4; // Initial attempt + 3 retries
            const balanceDollars = org.balance || 0;

            billingLog('⚠️ Handling payment failure', {
                organizationId: org.id,
                retryCount,
                maxRetries,
                error: chargeResult.error
            });

            // Calculate next retry time with exponential backoff
            let nextRetryAt = null;
            if (retryCount < maxRetries) {
                const retryDelays = {
                    1: 60 * 60 * 1000,        // +1 hour
                    2: 6 * 60 * 60 * 1000,    // +6 hours
                    3: 24 * 60 * 60 * 1000    // +24 hours
                };
                const delayMs = retryDelays[retryCount] || 0;
                nextRetryAt = new Date(Date.now() + delayMs);
            }

            // Record failed attempt
            const attemptedAmountCents = Math.round((Math.abs(balanceDollars) + 100) * 100); // Convert dollars to cents
            await this.recordBillingAttempt(
                org.id,
                attemptedAmountCents,
                retryCount,
                nextRetryAt ? 'pending' : 'failed',
                {
                    error_message: chargeResult.error,
                    error_code: chargeResult.errorCode,
                    next_retry_at: nextRetryAt?.toISOString()
                }
            );

            // If max retries exceeded, suspend campaigns
            if (retryCount >= maxRetries) {
                billingLog('🚫 Max retries exceeded - suspending campaigns', {
                    organizationId: org.id
                });
                
                // Import CampaignService dynamically to avoid circular dependencies
                const { default: CampaignService } = await import('../../campaigns/services/CampaignService.js');
                const campaignService = new CampaignService();
                await campaignService.suspendAllCampaigns(org.id);

                billingLog('📧 Sending critical payment failure notification', {
                    organizationId: org.id
                });
            }

        } catch (error) {
            console.error('[BillingMonitor] Error handling payment failure:', error);
        }
    }

    /**
     * Record a billing attempt in the database
     */
    async recordBillingAttempt(organizationId, amountCents, attemptNumber, status, metadata = {}) {
        try {
            const attemptData = {
                organization_id: organizationId,
                amount_cents: amountCents,
                attempt_number: attemptNumber,
                status: status,
                stripe_payment_intent_id: metadata.payment_intent_id || null,
                error_message: metadata.error_message || null,
                error_code: metadata.error_code || null,
                next_retry_at: metadata.next_retry_at || null,
                completed_at: ['succeeded', 'failed'].includes(status) ? new Date().toISOString() : null
            };

            const { error } = await this.supabase
                .from('auto_billing_attempts')
                .insert(attemptData);

            if (error) {
                console.error('[BillingMonitor] Error recording billing attempt:', error);
            } else {
                billingLog('📝 Recorded billing attempt', {
                    organizationId,
                    attemptNumber,
                    status
                });
            }

        } catch (error) {
            console.error('[BillingMonitor] Error in recordBillingAttempt:', error);
        }
    }

    /**
     * Get monitor status
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            checkIntervalMs: this.CHECK_INTERVAL_MS,
            checkIntervalMinutes: this.CHECK_INTERVAL_MS / (60 * 1000)
        };
    }
}

// Create singleton instance
const billingMonitor = new BillingMonitor();

export default billingMonitor;
