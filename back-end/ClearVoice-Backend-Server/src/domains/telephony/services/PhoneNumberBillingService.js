import { createClient } from '@supabase/supabase-js';
import { BillingService } from '../../billing/services/BillingService.js';
import { StripeService } from '../../billing/services/StripeService.js';
import NotificationService from '../../organizations/services/NotificationService.js';
import AuditService from '../../organizations/services/AuditService.js';
import { getTwilioClientForOrganization } from './dids.js';

/**
 * PhoneNumberBillingService - Handles monthly DID billing, renewals, and grace periods
 */
class PhoneNumberBillingService {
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
        this.stripeService = new StripeService();
        this.notificationService = NotificationService;
        this.auditService = new AuditService();
        
        // Constants
        this.MONTHLY_COST_CENTS = 150; // $1.50
        this.GRACE_PERIOD_DAYS = 7;
        this.MAX_RETRY_ATTEMPTS = 7; // One per day during grace period
    }

    /**
     * Process all phone numbers due for billing (within next 24 hours)
     * This is the main entry point called by the daily billing job
     */
    async processDailyBilling() {
        try {
            console.log('[PhoneNumberBilling] 🔍 Starting daily billing check');
            
            // Find all phone numbers due for billing in next 24 hours
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            
            const { data: phoneNumbers, error } = await this.supabase
                .from('phone_numbers')
                .select('*, organizations!inner(id, name)')
                .eq('billing_status', 'active')
                .lte('next_billing_date', tomorrow.toISOString())
                .eq('is_active', true);
            
            if (error) {
                console.error('[PhoneNumberBilling] Error fetching active phone numbers:', error);
                return;
            }
            
            // Also find phone numbers in grace period that need retry attempts
            const { data: gracePeriodNumbers, error: graceError } = await this.supabase
                .from('phone_numbers')
                .select('*, organizations!inner(id, name)')
                .eq('billing_status', 'grace_period')
                .lt('billing_failure_count', this.MAX_RETRY_ATTEMPTS)
                .eq('is_active', true);
            
            if (graceError) {
                console.error('[PhoneNumberBilling] Error fetching grace period phone numbers:', graceError);
            }
            
            // Combine both active renewals and grace period retries
            const allNumbers = [...(phoneNumbers || []), ...(gracePeriodNumbers || [])];
            
            if (allNumbers.length === 0) {
                console.log('[PhoneNumberBilling] No phone numbers due for billing or retries');
                return;
            }
            
            console.log(`[PhoneNumberBilling] Found ${phoneNumbers?.length || 0} active renewals and ${gracePeriodNumbers?.length || 0} grace period retries`);
            
            // Group by organization for batch processing
            const byOrganization = allNumbers.reduce((acc, pn) => {
                const orgId = pn.organization_id;
                if (!acc[orgId]) {
                    acc[orgId] = [];
                }
                acc[orgId].push(pn);
                return acc;
            }, {});
            
            // Process each organization
            for (const [orgId, numbers] of Object.entries(byOrganization)) {
                await this.processOrganizationBilling(orgId, numbers);
            }
            
            // Also process grace period expirations (max retries reached)
            await this.processGracePeriodExpirations();
            
            console.log('[PhoneNumberBilling] ✅ Daily billing check complete');
            
        } catch (error) {
            console.error('[PhoneNumberBilling] Error in daily billing:', error);
        }
    }

    /**
     * Process billing for all phone numbers in an organization
     */
    async processOrganizationBilling(organizationId, phoneNumbers) {
        try {
            const totalCost = (phoneNumbers.length * this.MONTHLY_COST_CENTS) / 100;
            
            console.log(`[PhoneNumberBilling] Processing ${phoneNumbers.length} numbers for org ${organizationId} ($${totalCost.toFixed(2)})`);
            
            // Check organization balance
            const balanceResult = await this.billingService.getOrganizationBalance(organizationId);
            const currentBalance = balanceResult?.balance || 0;
            
            // If insufficient balance, attempt auto-refill
            if (currentBalance < totalCost) {
                console.log(`[PhoneNumberBilling] Insufficient balance ($${currentBalance.toFixed(2)} < $${totalCost.toFixed(2)}), attempting auto-refill`);
                
                const refillResult = await this.billingService.attemptAutoRefill(organizationId, totalCost);
                
                if (!refillResult.success) {
                    console.log(`[PhoneNumberBilling] ❌ Auto-refill failed, processing grace period logic for ${phoneNumbers.length} numbers`);
                    
                    // Handle grace period - either start or increment retry count
                    for (const phoneNumber of phoneNumbers) {
                        if (phoneNumber.billing_status === 'grace_period') {
                            // Already in grace period, increment retry count
                            await this.incrementGracePeriodRetry(phoneNumber, refillResult.error);
                        } else {
                            // First failure, start grace period
                            await this.startGracePeriod(organizationId, [phoneNumber], refillResult.error);
                        }
                    }
                    return;
                }
                
                console.log(`[PhoneNumberBilling] ✅ Auto-refill successful, new balance: $${refillResult.newBalance}`);
            }
            
            // Charge for each phone number
            for (const phoneNumber of phoneNumbers) {
                await this.chargePhoneNumber(phoneNumber);
            }
            
            console.log(`[PhoneNumberBilling] ✅ Successfully billed ${phoneNumbers.length} numbers for org ${organizationId}`);
            
        } catch (error) {
            console.error(`[PhoneNumberBilling] Error processing organization ${organizationId}:`, error);
        }
    }

    /**
     * Charge monthly fee for a single phone number
     */
    async chargePhoneNumber(phoneNumber) {
        try {
            const costDollars = this.MONTHLY_COST_CENTS / 100;
            const wasInGracePeriod = phoneNumber.billing_status === 'grace_period';
            
            // Deduct from organization balance
            // NOTE: Use 'fee' which is allowed by database check constraint
            // Pass allowNegativeBalance=true to ensure phone numbers aren't released due to temporary balance issues
            const deductResult = await this.billingService.debitBalance(
                phoneNumber.organization_id,
                costDollars,
                `Monthly fee for ${phoneNumber.phone_number}`,
                'fee',
                phoneNumber.id,
                {
                    phone_number: phoneNumber.phone_number,
                    phone_number_id: phoneNumber.id,
                    was_in_grace_period: wasInGracePeriod
                },
                { allowNegativeBalance: true }
            );
            
            if (!deductResult.success) {
                throw new Error(`Failed to deduct balance: ${deductResult.error}`);
            }
            
            // Update next billing date (30 days from now)
            const nextBillingDate = new Date();
            nextBillingDate.setDate(nextBillingDate.getDate() + 30);
            
            await this.supabase
                .from('phone_numbers')
                .update({
                    billing_status: 'active',
                    last_billing_date: new Date().toISOString(),
                    next_billing_date: nextBillingDate.toISOString(),
                    billing_failure_count: 0,
                    grace_period_ends_at: null
                })
                .eq('id', phoneNumber.id);
            
            // Create usage_record so DID charges appear in billing summaries
            await this.createDIDUsageRecord(phoneNumber, deductResult.transactionId, wasInGracePeriod);
            
            // Log billing event
            await this.logBillingEvent({
                phone_number_id: phoneNumber.id,
                organization_id: phoneNumber.organization_id,
                event_type: wasInGracePeriod ? 'grace_recovered' : 'renewal',
                amount_cents: this.MONTHLY_COST_CENTS,
                status: 'success',
                balance_before: deductResult.previousBalance,
                balance_after: deductResult.newBalance,
                metadata: {
                    phone_number: phoneNumber.phone_number,
                    next_billing_date: nextBillingDate.toISOString(),
                    was_in_grace_period: wasInGracePeriod
                }
            });
            
            if (wasInGracePeriod) {
                console.log(`[PhoneNumberBilling] ✅ Recovered from grace period and charged $${costDollars} for ${phoneNumber.phone_number}`);
                
                // Send recovery notification
                await this.notificationService.sendNotification(phoneNumber.organization_id, {
                    type: 'payment_recovered',
                    title: 'Phone Number Billing Recovered',
                    message: `Payment successful for ${phoneNumber.phone_number}. Service fully restored.`,
                    priority: 'medium'
                });
            } else {
                console.log(`[PhoneNumberBilling] ✅ Charged $${costDollars} for ${phoneNumber.phone_number}`);
            }
            
        } catch (error) {
            console.error(`[PhoneNumberBilling] Error charging ${phoneNumber.phone_number}:`, error);
            throw error;
        }
    }
    
    /**
     * Create a usage_record for DID billing so it appears in billing summaries
     */
    async createDIDUsageRecord(phoneNumber, transactionId, wasInGracePeriod) {
        try {
            const costDollars = this.MONTHLY_COST_CENTS / 100;
            const now = new Date();
            const periodStart = new Date(now);
            const periodEnd = new Date(now);
            periodEnd.setDate(periodEnd.getDate() + 30);
            
            const usageRecordData = {
                organization_id: phoneNumber.organization_id,
                usage_type: 'did_monthly_fee',
                cost_cents: this.MONTHLY_COST_CENTS,
                cost_dollars: costDollars,
                description: `Monthly fee for ${phoneNumber.phone_number}`,
                payment_status: 'paid',
                metadata: {
                    phone_number: phoneNumber.phone_number,
                    phone_number_id: phoneNumber.id,
                    period_start: periodStart.toISOString(),
                    period_end: periodEnd.toISOString(),
                    was_in_grace_period: wasInGracePeriod,
                    billing_type: 'did_renewal',
                    balance_transaction_id: transactionId
                }
            };
            
            const { data, error } = await this.supabase
                .from('usage_records')
                .insert(usageRecordData)
                .select()
                .single();
            
            if (error) {
                console.error(`[PhoneNumberBilling] Error creating usage_record for ${phoneNumber.phone_number}:`, error);
            } else {
                console.log(`[PhoneNumberBilling] Created usage_record ${data.id} for DID ${phoneNumber.phone_number}`);
            }
            
            return data;
        } catch (error) {
            console.error(`[PhoneNumberBilling] Error in createDIDUsageRecord:`, error);
        }
    }

    /**
     * Increment grace period retry count for a phone number
     */
    async incrementGracePeriodRetry(phoneNumber, errorMessage) {
        try {
            const newRetryCount = (phoneNumber.billing_failure_count || 0) + 1;
            
            console.log(`[PhoneNumberBilling] Grace period retry ${newRetryCount}/${this.MAX_RETRY_ATTEMPTS} for ${phoneNumber.phone_number}`);
            
            await this.supabase
                .from('phone_numbers')
                .update({
                    billing_failure_count: newRetryCount
                })
                .eq('id', phoneNumber.id);
            
            // Log billing event
            await this.logBillingEvent({
                phone_number_id: phoneNumber.id,
                organization_id: phoneNumber.organization_id,
                event_type: 'payment_failed',
                amount_cents: this.MONTHLY_COST_CENTS,
                status: 'failed',
                error_message: errorMessage,
                metadata: {
                    phone_number: phoneNumber.phone_number,
                    retry_attempt: newRetryCount,
                    max_retries: this.MAX_RETRY_ATTEMPTS,
                    days_remaining: this.MAX_RETRY_ATTEMPTS - newRetryCount
                }
            });
            
            // Send notification on specific retry milestones
            if (newRetryCount === 3 || newRetryCount === 6) {
                const daysRemaining = this.MAX_RETRY_ATTEMPTS - newRetryCount;
                await this.notificationService.sendNotification(phoneNumber.organization_id, {
                    type: 'payment_retry_warning',
                    title: 'Phone Number Payment Retry',
                    message: `Payment retry ${newRetryCount}/${this.MAX_RETRY_ATTEMPTS} failed for ${phoneNumber.phone_number}. ${daysRemaining} day${daysRemaining !== 1 ? 's' : ''} remaining before service interruption.`,
                    priority: newRetryCount >= 6 ? 'high' : 'medium'
                });
            }
            
        } catch (error) {
            console.error(`[PhoneNumberBilling] Error incrementing retry for ${phoneNumber.phone_number}:`, error);
        }
    }

    /**
     * Start grace period for phone numbers when payment fails
     */
    async startGracePeriod(organizationId, phoneNumbers, errorMessage) {
        try {
            const graceExpiresAt = new Date();
            graceExpiresAt.setDate(graceExpiresAt.getDate() + this.GRACE_PERIOD_DAYS);
            
            // Update all phone numbers to grace_period status
            const phoneNumberIds = phoneNumbers.map(pn => pn.id);
            
            await this.supabase
                .from('phone_numbers')
                .update({
                    billing_status: 'grace_period',
                    grace_period_ends_at: graceExpiresAt.toISOString(),
                    billing_failure_count: 1
                })
                .in('id', phoneNumberIds);
            
            // Log billing events
            for (const phoneNumber of phoneNumbers) {
                await this.logBillingEvent({
                    phone_number_id: phoneNumber.id,
                    organization_id: organizationId,
                    event_type: 'grace_started',
                    amount_cents: this.MONTHLY_COST_CENTS,
                    status: 'failed',
                    error_message: errorMessage,
                    metadata: {
                        phone_number: phoneNumber.phone_number,
                        grace_expires_at: graceExpiresAt.toISOString()
                    }
                });
            }
            
            // Send notification
            await this.notificationService.sendNotification(organizationId, {
                type: 'payment_failed',
                title: 'Phone Number Billing Failed',
                message: `Unable to charge for ${phoneNumbers.length} phone number(s). Grace period of ${this.GRACE_PERIOD_DAYS} days started. Please add funds to avoid service interruption.`,
                priority: 'high'
            });
            
            console.log(`[PhoneNumberBilling] 🕐 Grace period started for ${phoneNumbers.length} numbers (expires: ${graceExpiresAt.toISOString()})`);
            
        } catch (error) {
            console.error('[PhoneNumberBilling] Error starting grace period:', error);
        }
    }

    /**
     * Process phone numbers with expired grace periods (deprovision them)
     */
    async processGracePeriodExpirations() {
        try {
            const now = new Date();
            
            // Find phone numbers with expired grace periods
            const { data: expiredNumbers, error } = await this.supabase
                .from('phone_numbers')
                .select('*, organizations!inner(id, name)')
                .eq('billing_status', 'grace_period')
                .lte('grace_period_ends_at', now.toISOString());
            
            if (error || !expiredNumbers || expiredNumbers.length === 0) {
                return;
            }
            
            console.log(`[PhoneNumberBilling] 🚨 Found ${expiredNumbers.length} phone numbers with expired grace periods`);
            
            for (const phoneNumber of expiredNumbers) {
                await this.deprovisionPhoneNumber(phoneNumber);
            }
            
        } catch (error) {
            console.error('[PhoneNumberBilling] Error processing grace period expirations:', error);
        }
    }

    /**
     * Deprovision a phone number (release it back to Twilio)
     */
    async deprovisionPhoneNumber(phoneNumber) {
        try {
            console.log(`[PhoneNumberBilling] 📞 Deprovisioning ${phoneNumber.phone_number}`);
            
            // Release the number from Twilio
            try {
                const twilioClient = await getTwilioClientForOrganization(phoneNumber.organization_id);
                
                if (phoneNumber.twilio_sid) {
                    await twilioClient.incomingPhoneNumbers(phoneNumber.twilio_sid).remove();
                    console.log(`[PhoneNumberBilling] ✅ Released ${phoneNumber.phone_number} from Twilio`);
                }
            } catch (twilioError) {
                console.error(`[PhoneNumberBilling] Failed to release Twilio number:`, twilioError);
                // Continue with database update even if Twilio release fails
            }
            
            // Update database
            await this.supabase
                .from('phone_numbers')
                .update({
                    billing_status: 'suspended',
                    is_active: false,
                    released_at: new Date().toISOString()
                })
                .eq('id', phoneNumber.id);
            
            // Log billing event
            await this.logBillingEvent({
                phone_number_id: phoneNumber.id,
                organization_id: phoneNumber.organization_id,
                event_type: 'deprovisioned',
                amount_cents: this.MONTHLY_COST_CENTS,
                status: 'failed',
                error_message: 'Grace period expired - payment not received',
                metadata: {
                    phone_number: phoneNumber.phone_number,
                    grace_period_ended: phoneNumber.grace_period_ends_at
                }
            });
            
            // Send notification
            await this.notificationService.sendNotification(phoneNumber.organization_id, {
                type: 'phone_deprovisioned',
                title: 'Phone Number Deprovisioned',
                message: `Phone number ${phoneNumber.phone_number} has been released due to non-payment. Please add funds to maintain your phone numbers.`,
                priority: 'critical'
            });
            
            // Log audit event
            await this.auditService.logAction({
                organization_id: phoneNumber.organization_id,
                user_id: null,
                action: 'phone_number_deprovisioned',
                resource_type: 'phone_number',
                resource_id: phoneNumber.id,
                details: {
                    phone_number: phoneNumber.phone_number,
                    reason: 'grace_period_expired',
                    grace_expires_at: phoneNumber.grace_period_ends_at
                }
            });
            
            console.log(`[PhoneNumberBilling] ❌ Deprovisioned ${phoneNumber.phone_number}`);
            
        } catch (error) {
            console.error(`[PhoneNumberBilling] Error deprovisioning ${phoneNumber.phone_number}:`, error);
        }
    }

    /**
     * Log a billing event to the audit table
     */
    async logBillingEvent(event) {
        try {
            await this.supabase
                .from('phone_number_billing_events')
                .insert(event);
        } catch (error) {
            console.error('[PhoneNumberBilling] Failed to log billing event:', error);
            // Don't throw - logging failure shouldn't break billing
        }
    }

    /**
     * Get billing history for a phone number
     */
    async getBillingHistory(phoneNumberId, limit = 50) {
        try {
            const { data, error } = await this.supabase
                .from('phone_number_billing_events')
                .select('*')
                .eq('phone_number_id', phoneNumberId)
                .order('created_at', { ascending: false })
                .limit(limit);
            
            if (error) throw error;
            
            return data;
        } catch (error) {
            console.error('[PhoneNumberBilling] Error fetching billing history:', error);
            throw error;
        }
    }

    /**
     * Get upcoming charges for an organization
     */
    async getUpcomingCharges(organizationId) {
        try {
            const thirtyDaysFromNow = new Date();
            thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
            
            const { data, error } = await this.supabase
                .from('phone_numbers')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .in('billing_status', ['active', 'payment_pending'])
                .lte('next_billing_date', thirtyDaysFromNow.toISOString())
                .order('next_billing_date', { ascending: true });
            
            if (error) throw error;
            
            return {
                phone_numbers: data,
                total_count: data.length,
                total_amount: (data.length * this.MONTHLY_COST_CENTS) / 100
            };
        } catch (error) {
            console.error('[PhoneNumberBilling] Error fetching upcoming charges:', error);
            throw error;
        }
    }
}

// Export as default for BillingMonitor
export default PhoneNumberBillingService;
export { PhoneNumberBillingService };
