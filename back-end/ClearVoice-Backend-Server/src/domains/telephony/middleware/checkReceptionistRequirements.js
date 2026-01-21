import { createClient } from '@supabase/supabase-js';
import StripeService from '../../billing/services/StripeService.js';
import { logError, logDebug } from '../../../shared/logger.js';

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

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

        // Check if organization has an active receptionist subscription
        // Subscription accounts bypass ALL payment and balance requirements
        try {
            const { data: orgSubscriptions, error: subError } = await supabaseServiceRole
                .from('organization_subscriptions')
                .select(`
                    id,
                    status,
                    current_period_end,
                    subscription_plans:subscription_plan_id (
                        id,
                        name,
                        service_type,
                        plan_tier
                    )
                `)
                .eq('organization_id', organizationId)
                .in('status', ['active', 'trialing'])
                .gte('current_period_end', new Date().toISOString())
                .order('created_at', { ascending: false });
            
            if (orgSubscriptions && !subError && orgSubscriptions.length > 0) {
                // Find a receptionist subscription among active subscriptions
                const receptionistSub = orgSubscriptions.find(sub => {
                    const plan = sub.subscription_plans;
                    return plan && plan.service_type === 'receptionist';
                });
                
                if (receptionistSub) {
                    const plan = receptionistSub.subscription_plans;
                    // For subscription-based plans (starter, basic, pro), bypass all requirements
                    const isSubscriptionPlan = ['starter', 'basic', 'pro', 'starter_trial'].includes(plan.plan_tier?.toLowerCase());
                    
                    if (isSubscriptionPlan) {
                        logDebug('checkReceptionistRequirements', `Org ${organizationId} has active receptionist subscription (${plan.plan_tier}), bypassing all requirements`);
                        return next();
                    }
                }
            }
        } catch (subCheckError) {
            // If subscription check fails, continue with normal flow
            logError('checkReceptionistRequirements', 'Error checking subscription status', subCheckError);
        }

        // Get organization's Stripe customer ID and bypass_payment flag from organizations table
        const customerIdField = stripeService._getCustomerIdField();
        const { data: org, error: orgError } = await supabaseServiceRole
            .from('organizations')
            .select(`${customerIdField}, bypass_payment`)
            .eq('id', organizationId)
            .single();
            
        if (orgError || !org) {
            logError('checkReceptionistRequirements', 'Organization not found', orgError);
            return res.status(404).json({ 
                error: 'Organization not found' 
            });
        }

        // Get organization's balance from organization_balances table
        const { data: balanceRecord, error: balanceError } = await supabaseServiceRole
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
            logDebug('checkReceptionistRequirements', `Payment bypass enabled for org ${organizationId} - skipping payment method check`);
            
            // Still enforce minimum balance requirement even with bypass
            if (balanceDollars < MINIMUM_BALANCE_DOLLARS) {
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
            
            // Balance is sufficient and payment method is bypassed, allow request
            logDebug('checkReceptionistRequirements', `Payment bypass enabled and balance verified for org ${organizationId} - proceeding`);
            return next();
        }
        
        // If no Stripe customer exists, payment method is required
        if (!stripeCustomerId) {
            logDebug('checkReceptionistRequirements', `No Stripe customer for org ${organizationId} - payment required`);
            return res.status(402).json({
                success: false,
                requiresPaymentMethod: true,
                requiresBalance: balanceDollars < MINIMUM_BALANCE_DOLLARS,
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
            if (balanceDollars < MINIMUM_BALANCE_DOLLARS) {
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
