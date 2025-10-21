import { createClient } from '@supabase/supabase-js';
import StripeService from '../../billing/services/StripeService.js';
import { logError, logDebug } from '../../../shared/logger.js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Missing Supabase environment variables: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
}

// Use service role client to bypass RLS for admin operations
const supabase = createClient(supabaseUrl, supabaseServiceKey);
const stripeService = new StripeService();

export async function checkCampaignRequirements(req, res, next) {
    try {
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            logError('checkCampaignRequirements', 'No organization ID in request headers');
            return res.status(400).json({ 
                error: 'Organization ID header required' 
            });
        }

        logDebug('checkCampaignRequirements', `Checking campaign requirements for org: ${organizationId}`);

        // Get organization's Stripe customer ID and bypass_payment flag from organizations table
        const customerIdField = stripeService._getCustomerIdField();
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select(`${customerIdField}, bypass_payment`)
            .eq('id', organizationId)
            .single();
            
        if (orgError || !org) {
            logError('checkCampaignRequirements', 'Organization not found', orgError);
            return res.status(404).json({ 
                error: 'Organization not found' 
            });
        }

        // Get organization's balance from organization_balances table
        const { data: balanceRecord, error: balanceError } = await supabase
            .from('organization_balances')
            .select('balance')
            .eq('organization_id', organizationId)
            .single();

        const balanceDollars = (balanceRecord?.balance || 0);
        const stripeCustomerId = org[customerIdField];
        const bypassPayment = org.bypass_payment || false;
        const MINIMUM_BALANCE_DOLLARS = 20;
        
        // Check if organization has bypass_payment enabled (for enterprise trials)
        if (bypassPayment) {
            logDebug('checkCampaignRequirements', `Payment bypass enabled for org ${organizationId} - skipping payment method check`);
            
            // Still enforce minimum balance requirement even with bypass
            if (balanceDollars < MINIMUM_BALANCE_DOLLARS) {
                logDebug('checkCampaignRequirements', `Insufficient balance for org ${organizationId}: $${balanceDollars} (minimum: $${MINIMUM_BALANCE_DOLLARS})`);
                return res.status(402).json({
                    success: false,
                    requiresPaymentMethod: false,
                    requiresBalance: true,
                    currentBalance: balanceDollars,
                    minimumBalance: MINIMUM_BALANCE_DOLLARS,
                    message: `Minimum balance of $${MINIMUM_BALANCE_DOLLARS} required to create or launch campaigns. Current balance: $${balanceDollars.toFixed(2)}`,
                    redirectTo: '/admin/billing'
                });
            }
            
            // Balance is sufficient and payment method is bypassed, allow request
            logDebug('checkCampaignRequirements', `Payment bypass enabled and balance verified for org ${organizationId} - proceeding`);
            return next();
        }
        
        // If no Stripe customer exists, payment method is required
        if (!stripeCustomerId) {
            logDebug('checkCampaignRequirements', `No Stripe customer for org ${organizationId} - payment required`);
            return res.status(402).json({
                success: false,
                requiresPaymentMethod: true,
                requiresBalance: balanceDollars < MINIMUM_BALANCE_DOLLARS,
                currentBalance: balanceDollars,
                minimumBalance: MINIMUM_BALANCE_DOLLARS,
                message: 'Payment method required to create or launch campaigns',
                redirectTo: '/admin/billing'
            });
        }

        // Check if customer has a default payment method
        try {
            const customer = await stripeService.stripe.customers.retrieve(stripeCustomerId);
            const defaultPaymentMethodId = customer.invoice_settings?.default_payment_method;
            
            if (!defaultPaymentMethodId) {
                logDebug('checkCampaignRequirements', `No default payment method for org ${organizationId} - payment required`);
                return res.status(402).json({
                    success: false,
                    requiresPaymentMethod: true,
                    requiresBalance: false,
                    currentBalance: balanceDollars,
                    minimumBalance: MINIMUM_BALANCE_DOLLARS,
                    message: 'Payment method required to create or launch campaigns',
                    redirectTo: '/admin/billing'
                });
            }

            // Check if organization has minimum balance
            if (balanceDollars < MINIMUM_BALANCE_DOLLARS) {
                logDebug('checkCampaignRequirements', `Insufficient balance for org ${organizationId}: $${balanceDollars} (minimum: $${MINIMUM_BALANCE_DOLLARS})`);
                return res.status(402).json({
                    success: false,
                    requiresPaymentMethod: false,
                    requiresBalance: true,
                    currentBalance: balanceDollars,
                    minimumBalance: MINIMUM_BALANCE_DOLLARS,
                    message: `Minimum balance of $${MINIMUM_BALANCE_DOLLARS} required to create or launch campaigns. Current balance: $${balanceDollars.toFixed(2)}`,
                    redirectTo: '/admin/billing'
                });
            }

            // Payment method exists and balance is sufficient, allow request to proceed
            logDebug('checkCampaignRequirements', `Payment method and balance verified for org ${organizationId} - proceeding`);
            next();

        } catch (stripeError) {
            logError('checkCampaignRequirements', 'Error checking Stripe payment method', stripeError);
            return res.status(402).json({
                success: false,
                requiresPaymentMethod: true,
                requiresBalance: false,
                currentBalance: balanceDollars,
                minimumBalance: MINIMUM_BALANCE_DOLLARS,
                message: 'Unable to verify payment method. Please add a payment method.',
                redirectTo: '/admin/billing'
            });
        }

    } catch (error) {
        logError('checkCampaignRequirements', 'Unexpected error in payment check middleware', error);
        res.status(500).json({ 
            error: 'Failed to verify campaign requirements',
            message: error.message
        });
    }
}

export default checkCampaignRequirements;
