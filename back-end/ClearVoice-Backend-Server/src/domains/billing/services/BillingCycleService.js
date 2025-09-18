import { createClient } from '@supabase/supabase-js';
import { BillingService } from './BillingService.js';
import AllocationService from './AllocationService.js';

/**
 * Billing Cycle Service - Manages billing cycle operations and automation
 * Handles period creation, billing processing, and cycle management
 */
class BillingCycleService {
    constructor(supabase = null) {
        // Initialize Supabase client if not provided
        if (!supabase) {
            // Validate required environment variables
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
        } else {
            this.supabase = supabase;
        }
        
        this.billingService = new BillingService(this.supabase);
        this.allocationService = new AllocationService(this.supabase);
    }

    /**
     * Process billing for all organizations due for billing
     * @returns {Promise<Object>} Processing results
     */
    async processDueBilling() {
        try {
            // Get all subscriptions due for billing
            const { data: dueSubscriptions, error } = await this.supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plan:subscription_plans(*),
                    organization:organizations(id, name)
                `)
                .eq('status', 'active')
                .lte('next_billing_date', new Date().toISOString());

            if (error) {
                throw new Error(`Failed to get due subscriptions: ${error.message}`);
            }

            const results = {
                processed: 0,
                failed: 0,
                errors: []
            };

            for (const subscription of dueSubscriptions) {
                try {
                    if (subscription.billing_cycle === 'monthly') {
                        await this.processMonthlyBilling(subscription.organization_id);
                    } else {
                        await this.processAnnualBilling(subscription.organization_id);
                    }
                    results.processed++;
                    console.log(`Billing processed for organization ${subscription.organization_id}`);
                } catch (error) {
                    results.failed++;
                    results.errors.push({
                        organization_id: subscription.organization_id,
                        error: error.message
                    });
                    console.error(`Failed to process billing for organization ${subscription.organization_id}:`, error);
                }
            }

            console.log(`Billing processing complete: ${results.processed} processed, ${results.failed} failed`);
            return results;
        } catch (error) {
            console.error('Error processing due billing:', error);
            throw error;
        }
    }

    /**
     * Process monthly billing for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Billing result
     */
    async processMonthlyBilling(organizationId) {
        try {
            const subscription = await this._getCurrentSubscription(organizationId);
            const currentPeriod = await this._getCurrentPeriod(subscription.id);

            // Calculate additional charges for the period
            const additionalCharges = await this.calculateAdditionalCharges(currentPeriod.id);

            // Total amount to charge
            const totalAmount = parseFloat(subscription.monthly_price) + additionalCharges;

            // Process payment
            if (totalAmount > 0) {
                await this.billingService.processSubscriptionPayment(
                    organizationId,
                    totalAmount,
                    `Monthly subscription billing - ${subscription.subscription_plan.name}`,
                    { 
                        subscriptionPeriodId: currentPeriod.id,
                        baseAmount: subscription.monthly_price,
                        additionalCharges: additionalCharges
                    }
                );
            }

            // Mark usage records as billed
            const { data: billedCount, error: billingError } = await this.supabase
                .rpc('mark_usage_records_billed', {
                    p_subscription_period_id: currentPeriod.id
                });

            if (billingError) {
                throw new Error(`Failed to mark usage as billed: ${billingError.message}`);
            }

            // Update current period as paid and completed
            await this._completePeriod(currentPeriod.id, totalAmount);

            // Create new billing period
            const { data: nextPeriodId, error: nextPeriodError } = await this.supabase
                .rpc('create_next_billing_period', {
                    p_subscription_id: subscription.id
                });

            if (nextPeriodError) {
                throw new Error(`Failed to create next period: ${nextPeriodError.message}`);
            }

            console.log(`Monthly billing processed for organization ${organizationId}: $${totalAmount}`);
            return {
                success: true,
                organization_id: organizationId,
                billing_cycle: 'monthly',
                amount_charged: totalAmount,
                base_amount: subscription.monthly_price,
                additional_charges: additionalCharges,
                completed_period_id: currentPeriod.id,
                next_period_id: nextPeriodId,
                billed_records: billedCount
            };
        } catch (error) {
            console.error('Error processing monthly billing:', error);
            throw error;
        }
    }

    /**
     * Process annual billing for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Billing result
     */
    async processAnnualBilling(organizationId) {
        try {
            const subscription = await this._getCurrentSubscription(organizationId);

            // For annual plans, we bill the annual amount once per year
            // but create monthly periods with rollover logic
            const isAnnualRenewal = await this._isAnnualRenewal(subscription.id);

            let totalAmount = 0;
            let billingDescription = '';

            if (isAnnualRenewal) {
                // Annual renewal - charge full annual amount
                totalAmount = parseFloat(subscription.annual_price);
                billingDescription = `Annual subscription renewal - ${subscription.subscription_plan.name}`;
            } else {
                // Monthly period within annual plan - only charge additional usage
                const currentPeriod = await this._getCurrentPeriod(subscription.id);
                totalAmount = await this.calculateAdditionalCharges(currentPeriod.id);
                billingDescription = `Monthly additional charges - ${subscription.subscription_plan.name}`;
            }

            // Process payment if there's an amount to charge
            if (totalAmount > 0) {
                await this.billingService.processSubscriptionPayment(
                    organizationId,
                    totalAmount,
                    billingDescription,
                    { 
                        subscriptionId: subscription.id,
                        isAnnualRenewal: isAnnualRenewal
                    }
                );
            }

            // Handle period completion and rollover
            const result = await this._processAnnualPeriodTransition(subscription.id, isAnnualRenewal);

            console.log(`Annual billing processed for organization ${organizationId}: $${totalAmount}`);
            return {
                success: true,
                organization_id: organizationId,
                billing_cycle: 'annual',
                amount_charged: totalAmount,
                is_annual_renewal: isAnnualRenewal,
                ...result
            };
        } catch (error) {
            console.error('Error processing annual billing:', error);
            throw error;
        }
    }

    /**
     * Calculate additional charges for a billing period
     * @param {string} subscriptionPeriodId - Subscription period ID
     * @returns {Promise<number>} Additional charges amount
     */
    async calculateAdditionalCharges(subscriptionPeriodId) {
        try {
            // Get all unbilled usage records for the period
            const { data: usageRecords, error } = await this.supabase
                .from('subscription_usage_records')
                .select('total_cost')
                .eq('subscription_period_id', subscriptionPeriodId)
                .eq('billed', false);

            if (error) {
                throw new Error(`Failed to get usage records: ${error.message}`);
            }

            const additionalCharges = usageRecords.reduce((total, record) => {
                return total + parseFloat(record.total_cost || 0);
            }, 0);

            return additionalCharges;
        } catch (error) {
            console.error('Error calculating additional charges:', error);
            throw error;
        }
    }

    /**
     * Create a new billing period
     * @param {string} organizationSubscriptionId - Organization subscription ID
     * @param {Object} rolloverData - Rollover data for annual plans
     * @returns {Promise<Object>} Created period
     */
    async createNewBillingPeriod(organizationSubscriptionId, rolloverData = {}) {
        try {
            const { data: periodId, error } = await this.supabase
                .rpc('create_next_billing_period', {
                    p_subscription_id: organizationSubscriptionId
                });

            if (error) {
                throw new Error(`Failed to create billing period: ${error.message}`);
            }

            // Get the created period
            const { data: period, error: fetchError } = await this.supabase
                .from('subscription_periods')
                .select('*')
                .eq('id', periodId)
                .single();

            if (fetchError) {
                throw new Error(`Failed to fetch created period: ${fetchError.message}`);
            }

            console.log(`New billing period created: ${periodId}`);
            return period;
        } catch (error) {
            console.error('Error creating new billing period:', error);
            throw error;
        }
    }

    /**
     * Process end of period operations
     * @param {string} subscriptionPeriodId - Subscription period ID
     * @returns {Promise<Object>} Processing result
     */
    async processEndOfPeriod(subscriptionPeriodId) {
        try {
            // Get period details
            const { data: period, error: periodError } = await this.supabase
                .from('subscription_periods')
                .select(`
                    *,
                    organization_subscription:organization_subscriptions(*)
                `)
                .eq('id', subscriptionPeriodId)
                .single();

            if (periodError) {
                throw new Error(`Failed to get period: ${periodError.message}`);
            }

            // Calculate final charges
            const additionalCharges = await this.calculateAdditionalCharges(subscriptionPeriodId);
            const totalAmount = parseFloat(period.base_amount) + additionalCharges;

            // Mark period as completed
            await this._completePeriod(subscriptionPeriodId, totalAmount);

            // Process rollover for annual plans
            let rolloverData = {};
            if (period.organization_subscription.billing_cycle === 'annual') {
                rolloverData = await this.allocationService.rolloverUnusedAllocations(subscriptionPeriodId);
            }

            console.log(`End of period processed for period ${subscriptionPeriodId}`);
            return {
                period_id: subscriptionPeriodId,
                total_amount: totalAmount,
                additional_charges: additionalCharges,
                rollover_data: rolloverData
            };
        } catch (error) {
            console.error('Error processing end of period:', error);
            throw error;
        }
    }

    /**
     * Get upcoming billing dates for all active subscriptions
     * @param {number} daysAhead - Number of days to look ahead
     * @returns {Promise<Array>} Upcoming billing dates
     */
    async getUpcomingBilling(daysAhead = 7) {
        try {
            const futureDate = new Date();
            futureDate.setDate(futureDate.getDate() + daysAhead);

            const { data, error } = await this.supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plan:subscription_plans(name),
                    organization:organizations(name)
                `)
                .eq('status', 'active')
                .gte('next_billing_date', new Date().toISOString())
                .lte('next_billing_date', futureDate.toISOString())
                .order('next_billing_date', { ascending: true });

            if (error) {
                throw new Error(`Failed to get upcoming billing: ${error.message}`);
            }

            return data;
        } catch (error) {
            console.error('Error getting upcoming billing:', error);
            throw error;
        }
    }

    /**
     * Generate invoice for a billing period
     * @param {string} organizationId - Organization ID
     * @param {string} periodId - Period ID
     * @returns {Promise<Object>} Invoice data
     */
    async generateInvoice(organizationId, periodId) {
        try {
            // Get period with subscription and plan details
            const { data: period, error: periodError } = await this.supabase
                .from('subscription_periods')
                .select(`
                    *,
                    organization_subscription:organization_subscriptions(
                        *,
                        subscription_plan:subscription_plans(*)
                    )
                `)
                .eq('id', periodId)
                .single();

            if (periodError) {
                throw new Error(`Failed to get period: ${periodError.message}`);
            }

            // Get usage records for the period
            const { data: usageRecords, error: usageError } = await this.supabase
                .from('subscription_usage_records')
                .select('*')
                .eq('subscription_period_id', periodId)
                .order('recorded_at', { ascending: true });

            if (usageError) {
                throw new Error(`Failed to get usage records: ${usageError.message}`);
            }

            // Get organization details
            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('*')
                .eq('id', organizationId)
                .single();

            if (orgError) {
                throw new Error(`Failed to get organization: ${orgError.message}`);
            }

            const invoice = {
                invoice_id: `INV-${period.id.substring(0, 8).toUpperCase()}`,
                organization: organization,
                subscription: period.organization_subscription,
                plan: period.organization_subscription.subscription_plan,
                period: {
                    start: period.period_start,
                    end: period.period_end,
                    billing_cycle: period.billing_cycle
                },
                line_items: [
                    {
                        description: `${period.billing_cycle} subscription - ${period.organization_subscription.subscription_plan.name}`,
                        quantity: 1,
                        unit_price: period.base_amount,
                        total: period.base_amount
                    }
                ],
                usage_items: usageRecords.map(record => ({
                    description: record.description,
                    usage_type: record.usage_type,
                    quantity: record.quantity,
                    unit_cost: record.unit_cost,
                    total_cost: record.total_cost,
                    recorded_at: record.recorded_at
                })),
                subtotal: period.base_amount,
                additional_charges: period.additional_charges,
                total_amount: period.total_amount,
                paid_at: period.paid_at,
                status: period.paid_at ? 'paid' : 'pending'
            };

            return invoice;
        } catch (error) {
            console.error('Error generating invoice:', error);
            throw error;
        }
    }

    // Private helper methods

    async _getCurrentSubscription(organizationId) {
        const { data, error } = await this.supabase
            .from('organization_subscriptions')
            .select(`
                *,
                subscription_plan:subscription_plans(*)
            `)
            .eq('organization_id', organizationId)
            .eq('status', 'active')
            .single();

        if (error) {
            throw new Error(`Failed to get subscription: ${error.message}`);
        }
        return data;
    }

    async _getCurrentPeriod(subscriptionId) {
        const { data, error } = await this.supabase
            .from('subscription_periods')
            .select('*')
            .eq('organization_subscription_id', subscriptionId)
            .eq('status', 'active')
            .gte('period_end', new Date().toISOString())
            .order('period_start', { ascending: false })
            .limit(1)
            .single();

        if (error) {
            throw new Error(`Failed to get current period: ${error.message}`);
        }
        return data;
    }

    async _completePeriod(periodId, totalAmount) {
        const { error } = await this.supabase
            .from('subscription_periods')
            .update({
                status: 'completed',
                total_amount: totalAmount,
                paid_at: new Date().toISOString()
            })
            .eq('id', periodId);

        if (error) {
            throw new Error(`Failed to complete period: ${error.message}`);
        }
    }

    async _isAnnualRenewal(subscriptionId) {
        // Check if this is the start of a new annual cycle
        const { data: subscription, error } = await this.supabase
            .from('organization_subscriptions')
            .select('current_period_start, next_billing_date')
            .eq('id', subscriptionId)
            .single();

        if (error) {
            throw new Error(`Failed to check renewal status: ${error.message}`);
        }

        const periodStart = new Date(subscription.current_period_start);
        const nextBilling = new Date(subscription.next_billing_date);
        
        // If next billing date is exactly 12 months from period start, it's annual renewal
        const monthsDiff = (nextBilling.getFullYear() - periodStart.getFullYear()) * 12 + 
                          (nextBilling.getMonth() - periodStart.getMonth());
        
        return monthsDiff >= 12;
    }

    async _processAnnualPeriodTransition(subscriptionId, isAnnualRenewal) {
        const currentPeriod = await this._getCurrentPeriod(subscriptionId);
        
        // Mark usage as billed
        const { data: billedCount, error: billingError } = await this.supabase
            .rpc('mark_usage_records_billed', {
                p_subscription_period_id: currentPeriod.id
            });

        if (billingError) {
            throw new Error(`Failed to mark usage as billed: ${billingError.message}`);
        }

        // Complete current period
        await this._completePeriod(currentPeriod.id, currentPeriod.total_amount);

        // Process rollover if it's not annual renewal
        let rolloverData = {};
        if (!isAnnualRenewal) {
            rolloverData = await this.allocationService.rolloverUnusedAllocations(currentPeriod.id);
        }

        // Create next period
        const { data: nextPeriodId, error: nextPeriodError } = await this.supabase
            .rpc('create_next_billing_period', {
                p_subscription_id: subscriptionId
            });

        if (nextPeriodError) {
            throw new Error(`Failed to create next period: ${nextPeriodError.message}`);
        }

        return {
            completed_period_id: currentPeriod.id,
            next_period_id: nextPeriodId,
            rollover_data: rolloverData,
            billed_records: billedCount
        };
    }
}

export default BillingCycleService;