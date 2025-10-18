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

        // Get organization's Stripe customer ID based on environment
        const customerIdField = stripeService._getCustomerIdField();
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select(`${customerIdField}`)
            .eq('id', organizationId)
            .single();
            
        if (orgError || !org) {
            logError('checkCampaignRequirements', 'Organization not found', orgError);
            return res.status(404).json({ 
                error: 'Organization not found' 
            });
        }

        const stripeCustomerId = org[customerIdField];
        
        // If no Stripe customer exists, payment method is required
        if (!stripeCustomerId) {
            logDebug('checkCampaignRequirements', `No Stripe customer for org ${organizationId} - payment required`);
            return res.status(402).json({
                success: false,
                requiresPaymentMethod: true,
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
                    message: 'Payment method required to create or launch campaigns',
                    redirectTo: '/admin/billing'
                });
            }

            // Payment method exists, allow request to proceed
            logDebug('checkCampaignRequirements', `Payment method verified for org ${organizationId} - proceeding`);
            next();

        } catch (stripeError) {
            logError('checkCampaignRequirements', 'Error checking Stripe payment method', stripeError);
            return res.status(402).json({
                success: false,
                requiresPaymentMethod: true,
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
