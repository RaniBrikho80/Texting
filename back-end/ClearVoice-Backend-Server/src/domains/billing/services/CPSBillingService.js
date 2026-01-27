import { createClient } from '@supabase/supabase-js';
import { BillingService } from './BillingService.js';
import { logInfo, logError, logWarn } from '../../../../logger.js';

/**
 * CPSBillingService - Handles monthly CPS (Calls Per Second) capacity billing
 * Organizations with cps_billing_enabled are charged monthly based on their CPS tier
 */
class CPSBillingService {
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
    }

    /**
     * Process monthly CPS billing for all organizations
     * Should be called on the 1st of each month
     */
    async processMonthlyBilling() {
        try {
            logInfo('CPSBilling', 'Starting monthly CPS billing check');
            
            // Get all organizations with CPS billing enabled
            const { data: organizations, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, twilio_cps_limit, cps_billing_enabled')
                .eq('cps_billing_enabled', true)
                .gt('twilio_cps_limit', 1); // Only bill orgs with CPS > 1 (default)
            
            if (orgError) {
                logError('CPSBilling', 'Failed to fetch organizations', { error: orgError.message });
                return;
            }
            
            if (!organizations || organizations.length === 0) {
                logInfo('CPSBilling', 'No organizations with CPS billing enabled');
                return;
            }
            
            // Get active pricing tiers
            const { data: pricingTiers, error: tierError } = await this.supabase
                .from('cps_pricing_tiers')
                .select('*')
                .eq('is_active', true)
                .order('min_cps');
            
            if (tierError) {
                logError('CPSBilling', 'Failed to fetch pricing tiers', { error: tierError.message });
                return;
            }
            
            logInfo('CPSBilling', `Processing ${organizations.length} organizations with ${pricingTiers?.length || 0} pricing tiers`);
            
            // Process each organization
            let successCount = 0;
            let failCount = 0;
            
            for (const org of organizations) {
                try {
                    const result = await this.chargeOrganizationCPS(org, pricingTiers || []);
                    if (result.success) {
                        successCount++;
                    } else {
                        failCount++;
                    }
                } catch (error) {
                    logError('CPSBilling', `Error processing org ${org.id}`, { error: error.message });
                    failCount++;
                }
            }
            
            logInfo('CPSBilling', `Monthly billing complete: ${successCount} successful, ${failCount} failed`);
            
        } catch (error) {
            logError('CPSBilling', 'Error in monthly billing', { error: error.message });
        }
    }

    /**
     * Charge a single organization for their CPS capacity
     */
    async chargeOrganizationCPS(organization, pricingTiers) {
        const { id: organizationId, name, twilio_cps_limit } = organization;
        
        // Find the applicable pricing tier
        const tier = pricingTiers.find(t => 
            twilio_cps_limit >= t.min_cps && twilio_cps_limit <= t.max_cps
        );
        
        if (!tier) {
            logWarn('CPSBilling', `No pricing tier found for org ${name} with ${twilio_cps_limit} CPS`);
            return { success: false, reason: 'no_pricing_tier' };
        }
        
        const amountCents = tier.monthly_rate_cents;
        const amountDollars = amountCents / 100;
        
        // Skip if no charge for this tier
        if (amountCents <= 0) {
            logInfo('CPSBilling', `Skipping ${name} - tier has $0 rate`);
            return { success: true, reason: 'zero_rate' };
        }
        
        // Check for existing charge this billing period (prevent duplicate billing)
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);
        
        const { data: existingCharge } = await this.supabase
            .from('balance_transactions')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('transaction_type', 'debit')
            .ilike('description', '%CPS capacity%')
            .gte('created_at', startOfMonth.toISOString())
            .limit(1);
        
        if (existingCharge && existingCharge.length > 0) {
            logInfo('CPSBilling', `Skipping ${name} - already billed this month`);
            return { success: true, reason: 'already_billed' };
        }
        
        // Create the charge
        const description = `Monthly CPS capacity fee (${twilio_cps_limit} CPS - ${tier.description || 'Standard tier'})`;
        
        const debitResult = await this.billingService.debitBalance(
            organizationId,
            amountDollars,
            description,
            'cps_charge',
            null,
            {
                cps_limit: twilio_cps_limit,
                tier_id: tier.id,
                tier_description: tier.description,
                billing_category: 'cps_capacity',
                billing_period_start: startOfMonth.toISOString()
            },
            { allowNegativeBalance: true }
        );
        
        if (!debitResult.success) {
            logError('CPSBilling', `Failed to charge ${name}`, { error: debitResult.error });
            return { success: false, reason: 'charge_failed', error: debitResult.error };
        }
        
        // Record in cps_billing_records for historical tracking
        const { error: recordError } = await this.supabase
            .from('cps_billing_records')
            .insert({
                organization_id: organizationId,
                billing_period_start: startOfMonth.toISOString(),
                billing_period_end: new Date(startOfMonth.getFullYear(), startOfMonth.getMonth() + 1, 0).toISOString(),
                cps_level: twilio_cps_limit,
                amount_cents: amountCents,
                tier_id: tier.id,
                status: 'paid',
                transaction_id: debitResult.transactionId
            });
        
        if (recordError) {
            logWarn('CPSBilling', `Failed to create billing record for ${name}`, { error: recordError.message });
        }
        
        logInfo('CPSBilling', `Charged ${name} $${amountDollars.toFixed(2)} for ${twilio_cps_limit} CPS capacity`);
        
        return { success: true, amount: amountDollars };
    }

    /**
     * Check if monthly CPS billing should run today (1st of month)
     */
    shouldRunMonthlyBilling() {
        const today = new Date();
        return today.getDate() === 1;
    }
}

export default CPSBillingService;
