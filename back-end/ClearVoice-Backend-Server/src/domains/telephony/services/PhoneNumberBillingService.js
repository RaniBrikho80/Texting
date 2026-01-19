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
        this.GRACE_PERIOD_DAYS = 30; // 30 days grace period for subscription orgs
        this.MAX_RETRY_ATTEMPTS = 30; // One per day during grace period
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
     * IMPORTANT: Always charges even when auto-refill fails - this creates negative balances
     * to ensure billing isn't silently waived. Grace period only affects warnings/release, not charges.
     */
    async processOrganizationBilling(organizationId, phoneNumbers) {
        try {
            const totalCost = (phoneNumbers.length * this.MONTHLY_COST_CENTS) / 100;
            
            console.log(`[PhoneNumberBilling] Processing ${phoneNumbers.length} numbers for org ${organizationId} ($${totalCost.toFixed(2)})`);
            
            // Check organization balance
            const balanceResult = await this.billingService.getOrganizationBalance(organizationId);
            const currentBalance = balanceResult?.balance || 0;
            
            let autoRefillAttempted = false;
            let autoRefillFailed = false;
            let autoRefillError = null;
            
            // If insufficient balance, attempt auto-refill
            if (currentBalance < totalCost) {
                console.log(`[PhoneNumberBilling] Insufficient balance ($${currentBalance.toFixed(2)} < $${totalCost.toFixed(2)}), attempting auto-refill`);
                autoRefillAttempted = true;
                
                const refillResult = await this.billingService.attemptAutoRefill(organizationId, totalCost);
                
                if (!refillResult.success) {
                    console.log(`[PhoneNumberBilling] ⚠️ Auto-refill failed, will charge anyway (creating negative balance)`);
                    autoRefillFailed = true;
                    autoRefillError = refillResult.error;
                } else {
                    console.log(`[PhoneNumberBilling] ✅ Auto-refill successful, new balance: $${refillResult.newBalance}`);
                }
            }
            
            // ALWAYS charge for each phone number - this ensures billing is never silently waived
            // chargePhoneNumber uses allowNegativeBalance: true, so it will create negative balances if needed
            for (const phoneNumber of phoneNumbers) {
                try {
                    await this.chargePhoneNumber(phoneNumber);
                    
                    // If auto-refill failed but charge succeeded, track it but don't enter grace period
                    // The charge was recorded as a negative balance
                    if (autoRefillFailed) {
                        console.log(`[PhoneNumberBilling] 💳 Charged ${phoneNumber.phone_number} with negative balance (debt recorded)`);
                    }
                } catch (chargeError) {
                    console.error(`[PhoneNumberBilling] ❌ Failed to charge ${phoneNumber.phone_number}:`, chargeError);
                    
                    // Only enter grace period if the charge itself failed (not just insufficient balance)
                    if (phoneNumber.billing_status === 'grace_period') {
                        await this.incrementGracePeriodRetry(phoneNumber, chargeError.message);
                    } else {
                        await this.startGracePeriod(organizationId, [phoneNumber], chargeError.message);
                    }
                }
            }
            
            console.log(`[PhoneNumberBilling] ✅ Billing complete for ${phoneNumbers.length} numbers for org ${organizationId}`);
            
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
            
            // Use correct column names matching usage_records table schema
            const usageRecordData = {
                organization_id: phoneNumber.organization_id,
                usage_type: 'did_monthly_fee',
                total_cost_cents: this.MONTHLY_COST_CENTS,  // Correct column name
                description: `Monthly fee for ${phoneNumber.phone_number}`,
                payment_status: 'paid',
                balance_transaction_id: transactionId,
                metadata: {
                    phone_number: phoneNumber.phone_number,
                    phone_number_id: phoneNumber.id,
                    period_start: periodStart.toISOString(),
                    period_end: periodEnd.toISOString(),
                    was_in_grace_period: wasInGracePeriod,
                    billing_type: 'did_renewal',
                    cost_dollars: costDollars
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
            
            // Log warning on specific retry milestones
            if (newRetryCount === 3 || newRetryCount === 6) {
                const daysRemaining = this.MAX_RETRY_ATTEMPTS - newRetryCount;
                console.warn(`[PhoneNumberBilling] ⚠️ Payment retry ${newRetryCount}/${this.MAX_RETRY_ATTEMPTS} failed for ${phoneNumber.phone_number}. ${daysRemaining} day(s) remaining before service interruption.`);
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
            
            console.log(`[PhoneNumberBilling] 🕐 Grace period started for ${phoneNumbers.length} numbers (expires: ${graceExpiresAt.toISOString()})`);
            console.warn(`[PhoneNumberBilling] ⚠️ Payment failed for org ${organizationId}: Unable to charge for ${phoneNumbers.length} phone number(s).`);
            
            // Send notification to org admins
            try {
                const adminEmails = await this.getOrgAdminEmails(organizationId);
                if (adminEmails.length > 0) {
                    await this.notificationService.sendPaymentFailedAlert({
                        organizationId,
                        to: adminEmails,
                        billingInfo: {
                            phoneCount: phoneNumbers.length,
                            gracePeriodDays: this.GRACE_PERIOD_DAYS,
                            graceExpiresAt: graceExpiresAt.toISOString(),
                            phoneNumbers: phoneNumbers.map(pn => pn.phone_number),
                            failureReason: errorMessage,
                            totalAmountDue: (phoneNumbers.length * this.MONTHLY_COST_CENTS) / 100
                        }
                    });
                    console.log(`[PhoneNumberBilling] 📧 Payment failed notification sent to ${adminEmails.length} admin(s)`);
                } else {
                    console.warn(`[PhoneNumberBilling] ⚠️ No admin emails found for org ${organizationId} - unable to send payment failure notification`);
                }
            } catch (notifyError) {
                console.error('[PhoneNumberBilling] Failed to send payment failure notification:', notifyError.message);
            }
            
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
            
            console.error(`[PhoneNumberBilling] 🚨 CRITICAL: Phone number ${phoneNumber.phone_number} deprovisioned due to non-payment for org ${phoneNumber.organization_id}`);
            
            // Send notification to org admins
            try {
                const adminEmails = await this.getOrgAdminEmails(phoneNumber.organization_id);
                if (adminEmails.length > 0) {
                    await this.notificationService.sendPhoneDeprovisionedAlert({
                        organizationId: phoneNumber.organization_id,
                        to: adminEmails,
                        phoneInfo: {
                            phoneNumber: phoneNumber.phone_number
                        }
                    });
                    console.log(`[PhoneNumberBilling] 📧 Deprovision notification sent to ${adminEmails.length} admin(s)`);
                }
            } catch (notifyError) {
                console.error('[PhoneNumberBilling] Failed to send deprovision notification:', notifyError.message);
            }
            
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

    /**
     * Get admin email addresses for an organization with fallback to owner
     */
    async getOrgAdminEmails(organizationId) {
        try {
            // First try to get admins from organization_members
            const { data: members, error } = await this.supabase
                .from('organization_members')
                .select('users!inner(email, is_active)')
                .eq('organization_id', organizationId)
                .eq('role', 'admin');
            
            let emails = [];
            
            if (!error && members) {
                emails = members
                    .filter(m => m.users?.is_active !== false)
                    .map(m => m.users?.email)
                    .filter(email => email);
            }
            
            // If no admins found, fallback to organization owner
            if (emails.length === 0) {
                console.log(`[PhoneNumberBilling] No admin emails found, trying owner fallback for org ${organizationId}`);
                
                // Get the organization to find owner_user_id
                const { data: org, error: orgError } = await this.supabase
                    .from('organizations')
                    .select('owner_user_id')
                    .eq('id', organizationId)
                    .single();
                
                if (orgError) {
                    console.error(`[PhoneNumberBilling] Error fetching org for owner fallback:`, orgError.message);
                } else if (org?.owner_user_id) {
                    // Look up the owner's email from users table
                    const { data: owner, error: userError } = await this.supabase
                        .from('users')
                        .select('email')
                        .eq('id', org.owner_user_id)
                        .single();
                    
                    if (userError) {
                        console.error(`[PhoneNumberBilling] Error fetching owner email:`, userError.message);
                    } else if (owner?.email) {
                        emails.push(owner.email);
                        console.log(`[PhoneNumberBilling] Using owner email as fallback for org ${organizationId}`);
                    }
                }
            }
            
            if (emails.length === 0) {
                console.warn(`[PhoneNumberBilling] ⚠️ No email recipients found for org ${organizationId} - billing notifications will not be sent`);
            }
            
            return emails;
        } catch (error) {
            console.error('[PhoneNumberBilling] Error fetching org admin emails:', error);
            return [];
        }
    }
}

// Export as default for BillingMonitor
export default PhoneNumberBillingService;
export { PhoneNumberBillingService };
