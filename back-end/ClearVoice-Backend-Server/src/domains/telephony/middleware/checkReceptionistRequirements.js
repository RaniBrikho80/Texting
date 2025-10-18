import { createClient } from '@supabase/supabase-js';
import StripeService from '../../billing/services/StripeService.js';
import { logError, logDebug } from '../../../shared/logger.js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables: SUPABASE_URL and SUPABASE_ANON_KEY are required');
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);
const stripeService = new StripeService();

export async function checkReceptionistRequirements(req, res, next) {
    try {
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            logError('checkReceptionistRequirements', 'No organization ID in request headers');
            return res.status(400).json({ 
                error: 'Organization ID header required' 
            });
        }

        logDebug('checkReceptionistRequirements', `Checking receptionist requirements for org: ${organizationId}`);

        // Get organization's Stripe customer ID and balance based on environment
        const customerIdField = stripeService._getCustomerIdField();
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select(`${customerIdField}, balance_cents`)
            .eq('id', organizationId)
            .single();
            
        if (orgError || !org) {
            logError('checkReceptionistRequirements', 'Organization not found', orgError);
            return res.status(404).json({ 
                error: 'Organization not found' 
            });
        }

        const stripeCustomerId = org[customerIdField];
        const balanceCents = org.balance_cents || 0;
        const balanceDollars = balanceCents / 100;
        const MINIMUM_BALANCE_DOLLARS = 20;
        const MINIMUM_BALANCE_CENTS = MINIMUM_BALANCE_DOLLARS * 100;
        
        // If no Stripe customer exists, payment method is required
        if (!stripeCustomerId) {
            logDebug('checkReceptionistRequirements', `No Stripe customer for org ${organizationId} - payment required`);
            return res.status(402).json({
                success: false,
                requiresPaymentMethod: true,
                requiresBalance: balanceCents < MINIMUM_BALANCE_CENTS,
                currentBalance: balanceDollars,
                minimumBalance: MINIMUM_BALANCE_DOLLARS,
                message: 'Payment method required to create receptionists',
                redirectTo: '/admin/billing'
            });
        }

        // Check if customer has a default payment method
        try {
            const customer = await stripeService.stripe.customers.retrieve(stripeCustomerId);
            const defaultPaymentMethodId = customer.invoice_settings?.default_payment_method;
            
            if (!defaultPaymentMethodId) {
                logDebug('checkReceptionistRequirements', `No default payment method for org ${organizationId} - payment required`);
                return res.status(402).json({
                    success: false,
                    requiresPaymentMethod: true,
                    requiresBalance: false,
                    currentBalance: balanceDollars,
                    minimumBalance: MINIMUM_BALANCE_DOLLARS,
                    message: 'Payment method required to create receptionists',
                    redirectTo: '/admin/billing'
                });
            }

            // Check if organization has minimum balance
            if (balanceCents < MINIMUM_BALANCE_CENTS) {
                logDebug('checkReceptionistRequirements', `Insufficient balance for org ${organizationId}: $${balanceDollars} (minimum: $${MINIMUM_BALANCE_DOLLARS})`);
                return res.status(402).json({
                    success: false,
                    requiresPaymentMethod: false,
                    requiresBalance: true,
                    currentBalance: balanceDollars,
                    minimumBalance: MINIMUM_BALANCE_DOLLARS,
                    message: `Minimum balance of $${MINIMUM_BALANCE_DOLLARS} required to create receptionists. Current balance: $${balanceDollars.toFixed(2)}`,
                    redirectTo: '/admin/billing'
                });
            }

            // Payment method exists and balance is sufficient, allow request to proceed
            logDebug('checkReceptionistRequirements', `Payment method and balance verified for org ${organizationId} - proceeding`);
            next();

        } catch (stripeError) {
            logError('checkReceptionistRequirements', 'Error checking Stripe payment method', stripeError);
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
        logError('checkReceptionistRequirements', 'Unexpected error in payment check middleware', error);
        res.status(500).json({ 
            error: 'Failed to verify receptionist requirements',
            message: error.message
        });
    }
}

export default checkReceptionistRequirements;
