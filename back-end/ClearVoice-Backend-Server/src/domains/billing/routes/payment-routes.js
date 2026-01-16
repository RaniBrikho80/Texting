import express from 'express';
import StripeService from '../services/StripeService.js';
import { BillingService } from '../services/BillingService.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requirePermission } from '../../../shared/middleware/rbac.js';
import { createClient } from '@supabase/supabase-js';
import organizationQuotaManagerService from '../services/OrganizationQuotaManagerService.js';

const router = express.Router();
const stripeService = new StripeService();
const billingService = new BillingService();

// Initialize Supabase client with validation
let supabase;
if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    supabase = createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY
    );
} else {
    console.warn('Payment routes: Supabase credentials not configured. Payment functionality will be limited.');
    supabase = null;
}

function ensureSupabaseConfigured() {
    if (!supabase) {
        throw new Error('Supabase is not configured. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables.');
    }
}

/**
 * Sync Stripe subscription status to database
 * Called on customer.subscription.created and customer.subscription.updated webhooks
 * Now syncs to organization_subscriptions (primary subscription table for organizations)
 */
async function syncSubscriptionStatus(stripeSubscription) {
    if (!supabase) {
        console.error('❌ Supabase not configured, cannot sync subscription');
        return;
    }
    
    const updateData = {
        status: stripeSubscription.status,
        current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
        current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString()
    };
    
    // Add cancel info if subscription is set to cancel at period end
    if (stripeSubscription.cancel_at_period_end) {
        updateData.canceled_at = stripeSubscription.canceled_at 
            ? new Date(stripeSubscription.canceled_at * 1000).toISOString() 
            : null;
        updateData.cancel_at_period_end = true;
    } else {
        // Clear cancel flag when Stripe says it's not set to cancel
        updateData.cancel_at_period_end = false;
    }
    
    // Update organization_subscriptions (primary table for org billing)
    const { data, error } = await supabase
        .from('organization_subscriptions')
        .update(updateData)
        .eq('stripe_subscription_id', stripeSubscription.id)
        .select('id, organization_id, status, current_period_end')
        .single();
    
    if (error) {
        console.error('❌ Error syncing subscription status to organization_subscriptions:', error);
    } else {
        console.log('✅ Organization subscription synced:', {
            subscriptionId: data.id,
            organizationId: data.organization_id,
            status: data.status,
            periodEnd: data.current_period_end
        });
    }
    
    return data;
}

/**
 * Handle invoice.paid webhook - update subscription period and reset usage
 * This fires on successful monthly/annual subscription renewal
 * Now updates organization_subscriptions (primary subscription table for organizations)
 */
async function handleInvoicePaid(invoice) {
    if (!supabase) {
        console.error('❌ Supabase not configured, cannot handle invoice paid');
        return;
    }
    
    const stripeSubscriptionId = invoice.subscription;
    
    // Get the subscription from Stripe to get updated period info
    const stripe = stripeService.stripe;
    let stripeSubscription;
    try {
        stripeSubscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
    } catch (err) {
        console.error('❌ Error retrieving subscription from Stripe:', err);
        return;
    }
    
    // Update subscription with new period and reset usage counter
    const updateData = {
        status: 'active', // Payment succeeded, subscription is active
        current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
        current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
        calls_used_this_period: 0 // Reset usage counter for new billing period
    };
    
    // Update organization_subscriptions (primary table for org billing)
    const { data, error } = await supabase
        .from('organization_subscriptions')
        .update(updateData)
        .eq('stripe_subscription_id', stripeSubscriptionId)
        .select('id, organization_id, status, current_period_start, current_period_end, calls_used_this_period')
        .single();
    
    if (error) {
        console.error('❌ Error updating subscription on invoice.paid:', error);
    } else {
        console.log('✅ Organization subscription renewed successfully:', {
            subscriptionId: data.id,
            organizationId: data.organization_id,
            newPeriodStart: data.current_period_start,
            newPeriodEnd: data.current_period_end,
            usageReset: data.calls_used_this_period === 0
        });
        
        // CRITICAL: Also reset the organization_receptionist_quotas table
        // This ensures quota tracking stays synchronized with billing periods
        // Use organization_id from the updated record, fallback to Stripe metadata
        const organizationId = data.organization_id || stripeSubscription.metadata?.organization_id;
        if (organizationId) {
            try {
                const periodStart = new Date(stripeSubscription.current_period_start * 1000);
                const periodEnd = new Date(stripeSubscription.current_period_end * 1000);
                
                const quotaResetResult = await organizationQuotaManagerService.resetQuotaForNewBillingPeriod(
                    organizationId,
                    periodStart,
                    periodEnd
                );
                
                console.log('✅ Quota reset for new billing period:', {
                    organizationId,
                    action: quotaResetResult.action,
                    quotaId: quotaResetResult.quota?.id
                });
            } catch (quotaError) {
                console.error('❌ Error resetting quota on invoice.paid:', quotaError);
                // Log error but don't fail the webhook - subscription update was successful
            }
        } else {
            console.warn('⚠️ No organization_id in subscription metadata, skipping quota reset');
        }
        
        // Log the billing event for audit trail
        await supabase.from('billing_events').insert({
            organization_id: organizationId || null,
            event_type: 'subscription_renewal',
            description: `Subscription renewed via invoice ${invoice.id}`,
            amount_cents: invoice.amount_paid,
            metadata: {
                invoice_id: invoice.id,
                stripe_subscription_id: stripeSubscriptionId,
                billing_reason: invoice.billing_reason,
                period_start: updateData.current_period_start,
                period_end: updateData.current_period_end,
                quota_reset: organizationId ? 'attempted' : 'skipped'
            }
        }).then(({ error: logError }) => {
            if (logError) {
                console.warn('⚠️ Could not log billing event:', logError.message);
            }
        });
    }
    
    return data;
}

// Create a payment intent for adding balance
router.post('/create-payment-intent', authenticateToken, async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const { amount } = req.body;
        const organizationId = req.headers['x-organization-id'];

        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }

        // AMOUNT VALIDATION - Frontend always sends amounts in USD dollars
        let validatedAmount;
        
        try {
            // Handle various input types from frontend
            let rawAmount = amount;
            if (typeof amount === 'string') {
                rawAmount = amount.replace(/[,$\s]/g, ''); // Remove currency symbols, commas, spaces
            }
            
            const amountInDollars = parseFloat(rawAmount);
            console.log(`💰 PAYMENT REQUEST: Input="${amount}", Parsed=$${amountInDollars}`);
            
            if (!amountInDollars || isNaN(amountInDollars) || amountInDollars <= 0) {
                return res.status(400).json({
                    error: 'Invalid amount provided. Must be a positive number.'
                });
            }
            
            // Safety limits for top-up payments
            const MAX_AMOUNT = 10000;   // $10,000 maximum per transaction
            const MIN_AMOUNT = 1;       // $1 minimum
            
            if (amountInDollars > MAX_AMOUNT) {
                return res.status(400).json({
                    error: `Maximum payment amount is $${MAX_AMOUNT.toLocaleString()} per transaction`
                });
            }
            
            if (amountInDollars < MIN_AMOUNT) {
                return res.status(400).json({
                    error: `Minimum payment amount is $${MIN_AMOUNT}`
                });
            }
            
            // Log large payments for monitoring
            if (amountInDollars >= 1000) {
                console.warn(`⚠️  LARGE PAYMENT: $${amountInDollars.toLocaleString()} - monitoring for security`);
            }
            
            validatedAmount = amountInDollars;
            console.log(`✅ VALIDATED PAYMENT AMOUNT: $${validatedAmount.toLocaleString()} USD`);
            
        } catch (error) {
            console.error('Amount validation error:', error);
            return res.status(400).json({
                error: 'Invalid amount format'
            });
        }

        // Create payment intent - service will handle customer ID based on environment
        const paymentIntent = await stripeService.createPaymentIntent(
            null, // Service will get correct customer ID based on test/live mode
            validatedAmount,
            organizationId
        );

        // Get the customer ID that was used for the payment intent
        const customerIdField = stripeService.getCustomerIdField();
        const { data: org } = await supabase
            .from('organizations')
            .select(customerIdField)
            .eq('id', organizationId)
            .single();
        
        const customerId = org?.[customerIdField];

        // Create customer session to enable saved payment methods display
        let customerSessionSecret = null;
        if (customerId) {
            try {
                const customerSession = await stripeService.stripe.customerSessions.create({
                    customer: customerId,
                    components: {
                        payment_element: {
                            enabled: true,
                            features: {
                                payment_method_redisplay: 'enabled',
                                payment_method_allow_redisplay_filters: ['always', 'limited', 'unspecified']
                            }
                        }
                    }
                });
                customerSessionSecret = customerSession.client_secret;
                console.log('✅ Customer session created with payment_method_redisplay enabled');
            } catch (sessionError) {
                console.error('⚠️ Failed to create customer session:', sessionError.message);
                // Continue without customer session - user can still add new card
            }
        }

        res.json({
            clientSecret: paymentIntent.client_secret,
            paymentIntentId: paymentIntent.id,
            customerSessionSecret: customerSessionSecret,
            customerId: customerId
        });
    } catch (error) {
        console.error('Create payment intent error:', error);
        res.status(500).json({ error: 'Failed to create payment intent' });
    }
});

// Stripe webhook handler (raw body applied at global middleware level)
router.post('/webhook', async (req, res) => {
    const sig = req.headers['stripe-signature'];
    console.log('🔔 WEBHOOK RECEIVED:', { 
        hasSignature: !!sig, 
        bodySize: req.body?.length,
        headers: Object.keys(req.headers)
    });
    
    try {
        ensureSupabaseConfigured();
        const event = await stripeService.handleWebhook(req.body, sig);
        console.log('✅ WEBHOOK EVENT:', event.type, event.id);
        
        // Handle the event
        switch (event.type) {
            case 'payment_intent.succeeded':
                console.log('💰 PAYMENT SUCCEEDED WEBHOOK');
                const paymentIntent = event.data.object;
                console.log('💳 Payment Intent:', {
                    id: paymentIntent.id,
                    amount: paymentIntent.amount,
                    status: paymentIntent.status
                });
                
                // Process successful payment
                await stripeService.processSuccessfulPayment(paymentIntent);
                console.log('✅ Processed successful payment');
                
                // Add balance to organization
                const { data: payment, error: paymentLookupError } = await supabase
                    .from('stripe_payments')
                    .select('organization_id, amount')
                    .eq('payment_intent_id', paymentIntent.id)
                    .single();
                
                console.log('🔍 Payment lookup result:', { payment, paymentLookupError });
                
                if (payment) {
                    console.log('💵 Adding credit:', {
                        orgId: payment.organization_id,
                        amountDollars: payment.amount / 100
                    });
                    await billingService.addCredit(
                        payment.organization_id,
                        payment.amount / 100, // Convert from cents
                        `Stripe payment: ${paymentIntent.id}`,
                        'stripe_payment',
                        null, // referenceId (UUID field, not applicable for Stripe payments)
                        null, // processedBy
                        { stripePaymentIntentId: paymentIntent.id }
                    );
                    console.log('✅ Credit added successfully');
                } else {
                    console.error('❌ No payment record found for:', paymentIntent.id);
                }
                break;
                
            case 'payment_intent.payment_failed':
                const failedPayment = event.data.object;
                await supabase
                    .from('stripe_payments')
                    .update({ 
                        status: 'failed',
                        failure_message: failedPayment.last_payment_error?.message 
                    })
                    .eq('payment_intent_id', failedPayment.id);
                break;

            // ==========================================
            // SUBSCRIPTION LIFECYCLE WEBHOOKS
            // ==========================================
            
            case 'customer.subscription.created':
                console.log('📦 SUBSCRIPTION CREATED WEBHOOK');
                const newSubscription = event.data.object;
                console.log('📦 New Subscription:', {
                    id: newSubscription.id,
                    status: newSubscription.status,
                    customerId: newSubscription.customer,
                    metadata: newSubscription.metadata
                });
                
                // Sync subscription status to database
                await syncSubscriptionStatus(newSubscription);
                console.log('✅ Subscription created and synced');
                break;

            case 'customer.subscription.updated':
                console.log('🔄 SUBSCRIPTION UPDATED WEBHOOK');
                const updatedSubscription = event.data.object;
                console.log('🔄 Updated Subscription:', {
                    id: updatedSubscription.id,
                    status: updatedSubscription.status,
                    cancelAtPeriodEnd: updatedSubscription.cancel_at_period_end,
                    currentPeriodEnd: new Date(updatedSubscription.current_period_end * 1000).toISOString()
                });
                
                // Sync subscription status to database
                await syncSubscriptionStatus(updatedSubscription);
                console.log('✅ Subscription updated and synced');
                break;

            case 'customer.subscription.deleted':
                console.log('❌ SUBSCRIPTION DELETED/CANCELED WEBHOOK');
                const deletedSubscription = event.data.object;
                console.log('❌ Deleted Subscription:', {
                    id: deletedSubscription.id,
                    status: deletedSubscription.status
                });
                
                // Mark subscription as canceled in organization_subscriptions (primary table for org billing)
                const { error: cancelError } = await supabase
                    .from('organization_subscriptions')
                    .update({ 
                        status: 'canceled',
                        canceled_at: new Date().toISOString()
                    })
                    .eq('stripe_subscription_id', deletedSubscription.id);
                
                if (cancelError) {
                    console.error('❌ Error marking organization subscription as canceled:', cancelError);
                } else {
                    console.log('✅ Organization subscription marked as canceled');
                }
                break;

            case 'invoice.paid':
                console.log('💳 INVOICE PAID WEBHOOK - Subscription Renewal');
                const paidInvoice = event.data.object;
                console.log('💳 Paid Invoice:', {
                    id: paidInvoice.id,
                    subscriptionId: paidInvoice.subscription,
                    amountPaid: paidInvoice.amount_paid,
                    billingReason: paidInvoice.billing_reason
                });
                
                // Only process subscription invoices (not one-time payments)
                if (paidInvoice.subscription) {
                    await handleInvoicePaid(paidInvoice);
                    console.log('✅ Invoice payment processed, subscription period updated');
                }
                break;

            case 'invoice.payment_failed':
                console.log('⚠️ INVOICE PAYMENT FAILED WEBHOOK');
                const failedInvoice = event.data.object;
                console.log('⚠️ Failed Invoice:', {
                    id: failedInvoice.id,
                    subscriptionId: failedInvoice.subscription,
                    attemptCount: failedInvoice.attempt_count,
                    nextPaymentAttempt: failedInvoice.next_payment_attempt
                });
                
                // Mark subscription as past_due if payment fails (organization_subscriptions is primary table)
                if (failedInvoice.subscription) {
                    // First get current metadata from organization_subscriptions
                    const { data: existingSub } = await supabase
                        .from('organization_subscriptions')
                        .select('metadata')
                        .eq('stripe_subscription_id', failedInvoice.subscription)
                        .single();
                    
                    const updatedMetadata = {
                        ...(existingSub?.metadata || {}),
                        last_payment_failure: {
                            invoice_id: failedInvoice.id,
                            attempt_count: failedInvoice.attempt_count,
                            failed_at: new Date().toISOString()
                        }
                    };
                    
                    const { error: pastDueError } = await supabase
                        .from('organization_subscriptions')
                        .update({ 
                            status: 'past_due',
                            metadata: updatedMetadata
                        })
                        .eq('stripe_subscription_id', failedInvoice.subscription);
                    
                    if (pastDueError) {
                        console.error('❌ Error marking organization subscription as past_due:', pastDueError);
                    } else {
                        console.log('✅ Organization subscription marked as past_due due to payment failure');
                    }
                }
                break;
        }
        
        res.json({ received: true });
    } catch (error) {
        console.error('Webhook error:', error);
        res.status(400).send(`Webhook Error: ${error.message}`);
    }
});

// Get payment methods
router.get('/payment-methods', authenticateToken, async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }
        
        // Get the correct customer ID field for current environment (test/live)
        const customerIdField = stripeService.getCustomerIdField();
        
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select(customerIdField)
            .eq('id', organizationId)
            .single();
            
        if (orgError || !org) {
            console.error('Organization not found:', orgError);
            return res.status(400).json({ error: 'Organization not found' });
        }
            
        if (!org?.[customerIdField]) {
            return res.json({ paymentMethods: [] });
        }
        
        const paymentMethods = await stripeService.getPaymentMethods(org[customerIdField]);
        
        res.json({ 
            paymentMethods: paymentMethods.map(pm => ({
                id: pm.id,
                brand: pm.card.brand,
                last4: pm.card.last4,
                expMonth: pm.card.exp_month,
                expYear: pm.card.exp_year,
                isDefault: pm.id === pm.customer.default_source
            }))
        });
    } catch (error) {
        console.error('Get payment methods error:', error);
        res.status(500).json({ error: 'Failed to get payment methods' });
    }
});

// Add a payment method
router.post('/payment-methods', authenticateToken, async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const { paymentMethodId } = req.body;
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }
        
        // Get the correct customer ID field for current environment (test/live)
        const customerIdField = stripeService.getCustomerIdField();
        
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select(`${customerIdField}, name`)
            .eq('id', organizationId)
            .single();
            
        if (orgError || !org) {
            console.error('Organization not found:', orgError);
            return res.status(400).json({ error: 'Organization not found' });
        }
            
        let customerId = org?.[customerIdField];
        
        // Create customer if doesn't exist
        if (!customerId) {
            const customer = await stripeService.createCustomer(
                organizationId,
                req.user.email,
                org.name
            );
            customerId = customer.id;
        } else {
            // Verify the customer still exists in Stripe
            try {
                await stripeService.stripe.customers.retrieve(customerId);
                console.log(`✅ Customer ${customerId} verified`);
            } catch (error) {
                if (error.code === 'resource_missing') {
                    console.warn(`⚠️ Customer ${customerId} not found in Stripe, creating new...`);
                    const newCustomer = await stripeService.createCustomer(
                        organizationId,
                        req.user.email,
                        org.name
                    );
                    customerId = newCustomer.id;
                } else {
                    throw error;
                }
            }
        }
        
        const paymentMethod = await stripeService.attachPaymentMethod(
            customerId,
            paymentMethodId
        );
        
        // Set as default payment method for the customer
        await stripeService.stripe.customers.update(customerId, {
            invoice_settings: {
                default_payment_method: paymentMethod.id
            }
        });
        
        console.log(`✅ Payment method ${paymentMethod.id} set as default for customer ${customerId}`);
        
        res.json({ 
            paymentMethod: {
                id: paymentMethod.id,
                brand: paymentMethod.card.brand,
                last4: paymentMethod.card.last4,
                expMonth: paymentMethod.card.exp_month,
                expYear: paymentMethod.card.exp_year
            }
        });
    } catch (error) {
        console.error('Add payment method error:', error);
        res.status(500).json({ error: 'Failed to add payment method' });
    }
});

// Remove a payment method
router.delete('/payment-methods/:id', authenticateToken, async (req, res) => {
    try {
        const paymentMethodId = req.params.id;
        
        await stripeService.detachPaymentMethod(paymentMethodId);
        
        res.json({ success: true });
    } catch (error) {
        console.error('Remove payment method error:', error);
        res.status(500).json({ error: 'Failed to remove payment method' });
    }
});

// Set default payment method
router.post('/payment-methods/:id/set-default', authenticateToken, async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const paymentMethodId = req.params.id;
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }
        
        // Get the correct customer ID field for current environment (test/live)
        const customerIdField = stripeService.getCustomerIdField();
        
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select(customerIdField)
            .eq('id', organizationId)
            .single();
            
        if (orgError || !org) {
            console.error('Organization not found:', orgError);
            return res.status(400).json({ error: 'Organization not found' });
        }
            
        if (!org?.[customerIdField]) {
            return res.status(400).json({ error: 'No Stripe customer found' });
        }
        
        await stripeService.setDefaultPaymentMethod(
            org[customerIdField],
            paymentMethodId
        );
        
        res.json({ success: true });
    } catch (error) {
        console.error('Set default payment method error:', error);
        res.status(500).json({ error: 'Failed to set default payment method' });
    }
});

// Get payment history
router.get('/payment-history', authenticateToken, async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }
        const { limit = 10, offset = 0 } = req.query;
        
        const { data: payments, error } = await supabase
            .from('stripe_payments')
            .select('*')
            .eq('organization_id', organizationId)
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1);
            
        if (error) throw error;
        
        res.json({ 
            payments: payments.map(p => ({
                id: p.payment_intent_id,
                amount: p.amount / 100, // Convert from cents
                status: p.status,
                createdAt: p.created_at,
                description: p.description
            }))
        });
    } catch (error) {
        console.error('Get payment history error:', error);
        res.status(500).json({ error: 'Failed to get payment history' });
    }
});

// Test auto-recharge
router.post('/test-auto-recharge', authenticateToken, requirePermission('billing_manage'), async (req, res) => {
    try {
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }
        
        const result = await billingService.checkAndTriggerAutoRecharge(organizationId);
        
        res.json({ 
            success: true,
            autoRechargeTriggered: result.triggered,
            currentBalance: result.currentBalance,
            rechargeThreshold: result.threshold,
            rechargeAmount: result.amount
        });
    } catch (error) {
        console.error('Test auto-recharge error:', error);
        res.status(500).json({ error: 'Failed to test auto-recharge' });
    }
});

// Get payment method status - check if org has a payment method on file
router.get('/payment-method-status', authenticateToken, async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }

        // Get organization's Stripe customer ID based on environment
        const customerIdField = stripeService._getCustomerIdField();
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select(`${customerIdField}`)
            .eq('id', organizationId)
            .single();
            
        if (orgError || !org) {
            console.error('Organization not found:', orgError);
            return res.status(404).json({ 
                hasPaymentMethod: false,
                error: 'Organization not found' 
            });
        }

        const stripeCustomerId = org[customerIdField];
        
        if (!stripeCustomerId) {
            return res.json({ 
                hasPaymentMethod: false,
                message: 'No Stripe customer found'
            });
        }

        // Get customer from Stripe to check default payment method
        try {
            const customer = await stripeService.stripe.customers.retrieve(stripeCustomerId);
            
            const defaultPaymentMethodId = customer.invoice_settings?.default_payment_method;
            
            if (!defaultPaymentMethodId) {
                return res.json({ 
                    hasPaymentMethod: false,
                    message: 'No default payment method set'
                });
            }

            // Get payment method details
            const paymentMethod = await stripeService.stripe.paymentMethods.retrieve(defaultPaymentMethodId);
            
            return res.json({
                hasPaymentMethod: true,
                defaultPaymentMethod: {
                    id: paymentMethod.id,
                    brand: paymentMethod.card?.brand || 'unknown',
                    last4: paymentMethod.card?.last4 || 'xxxx',
                    expMonth: paymentMethod.card?.exp_month,
                    expYear: paymentMethod.card?.exp_year
                }
            });

        } catch (stripeError) {
            console.error('Stripe API error:', stripeError);
            return res.json({ 
                hasPaymentMethod: false,
                message: 'Error retrieving payment method from Stripe'
            });
        }

    } catch (error) {
        console.error('Get payment method status error:', error);
        res.status(500).json({ error: 'Failed to check payment method status' });
    }
});

// Get balance and payment requirements status - check if org meets $20 minimum + payment method
// Note: Receptionist subscription accounts (starter, starter_trial, pro) are EXEMPT from these requirements
// since they pay via subscription, not balance-based billing
router.get('/balance-requirements', authenticateToken, async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }

        const MINIMUM_BALANCE_DOLLARS = 20;

        // Get organization's Stripe customer ID and bypass_payment flag from organizations table
        const customerIdField = stripeService._getCustomerIdField();
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select(`${customerIdField}, bypass_payment`)
            .eq('id', organizationId)
            .single();
            
        if (orgError || !org) {
            console.error('Organization not found:', orgError);
            return res.status(404).json({ 
                error: 'Organization not found' 
            });
        }

        // Check if organization has an active receptionist subscription
        // Receptionist subscription accounts don't need balance-based billing requirements
        let hasActiveReceptionistSubscription = false;
        let receptionistSubscriptionDetails = null;
        
        try {
            // Query all active/trialing subscriptions for this org (may have multiple)
            // Use order + limit to avoid .single() errors with multiple subscriptions
            const { data: orgSubscriptions, error: subError } = await supabase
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
                    // Enterprise plans still use balance-based billing
                    const isSubscriptionPlan = ['starter', 'basic', 'pro', 'starter_trial'].includes(plan.plan_tier?.toLowerCase());
                    
                    if (isSubscriptionPlan) {
                        hasActiveReceptionistSubscription = true;
                        receptionistSubscriptionDetails = {
                            planName: plan.name,
                            planTier: plan.plan_tier,
                            status: receptionistSub.status,
                            currentPeriodEnd: receptionistSub.current_period_end
                        };
                        console.log(`[BalanceRequirements] Org ${organizationId} has active receptionist subscription (${plan.plan_tier}), bypassing balance requirements`);
                    }
                }
            }
        } catch (subCheckError) {
            // If subscription check fails, continue with normal flow
            console.error('[BalanceRequirements] Error checking subscription status:', subCheckError);
        }

        // If org has active receptionist subscription, bypass ALL requirements
        if (hasActiveReceptionistSubscription) {
            return res.json({
                success: true,
                meetsAllRequirements: true,
                hasPaymentMethod: true, // Not required for subscription accounts
                hasMinimumBalance: true, // Not required for subscription accounts
                bypassPayment: true,
                bypassMinimumBalance: true,
                hasActiveReceptionistSubscription: true,
                receptionistSubscription: receptionistSubscriptionDetails,
                currentBalance: 0, // Not relevant for subscription accounts
                minimumBalance: 0, // Not required
                balanceShortfall: 0,
                paymentMethod: null,
                requirements: {
                    paymentMethod: 'bypassed_subscription',
                    minimumBalance: 'bypassed_subscription'
                },
                message: 'Receptionist subscription active - no balance requirements needed'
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
        
        let hasPaymentMethod = false;
        let paymentMethodDetails = null;

        // Check if payment method exists
        if (stripeCustomerId) {
            try {
                const customer = await stripeService.stripe.customers.retrieve(stripeCustomerId);
                const defaultPaymentMethodId = customer.invoice_settings?.default_payment_method;
                
                if (defaultPaymentMethodId) {
                    hasPaymentMethod = true;
                    const paymentMethod = await stripeService.stripe.paymentMethods.retrieve(defaultPaymentMethodId);
                    paymentMethodDetails = {
                        id: paymentMethod.id,
                        brand: paymentMethod.card?.brand || 'unknown',
                        last4: paymentMethod.card?.last4 || 'xxxx'
                    };
                }
            } catch (stripeError) {
                console.error('Stripe API error:', stripeError);
                // Continue with hasPaymentMethod = false
            }
        }

        const bypassPayment = org.bypass_payment || false;
        const hasMinimumBalance = balanceDollars >= MINIMUM_BALANCE_DOLLARS;
        
        // If bypass_payment is enabled, only check balance requirement
        const meetsAllRequirements = bypassPayment 
            ? hasMinimumBalance  // Bypass: only need minimum balance
            : (hasPaymentMethod && hasMinimumBalance);  // Normal: need both payment method and balance

        return res.json({
            success: true,
            meetsAllRequirements,
            hasPaymentMethod,
            hasMinimumBalance,
            bypassPayment,  // Include bypass flag in response
            hasActiveReceptionistSubscription: false,
            currentBalance: balanceDollars,
            minimumBalance: MINIMUM_BALANCE_DOLLARS,
            balanceShortfall: hasMinimumBalance ? 0 : (MINIMUM_BALANCE_DOLLARS - balanceDollars),
            paymentMethod: paymentMethodDetails,
            requirements: {
                paymentMethod: bypassPayment ? 'bypassed' : (hasPaymentMethod ? 'met' : 'required'),
                minimumBalance: hasMinimumBalance ? 'met' : 'required'
            }
        });

    } catch (error) {
        console.error('Get balance requirements error:', error);
        res.status(500).json({ error: 'Failed to check balance requirements' });
    }
});

// Update auto-billing configuration
router.put('/auto-billing-config', authenticateToken, requirePermission('billing_manage'), async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const organizationId = req.headers['x-organization-id'];
        const { billingThresholdCents, autoBillingEnabled } = req.body;
        
        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }

        // Validate threshold (must be between -$1000 and $0)
        if (billingThresholdCents !== undefined) {
            if (typeof billingThresholdCents !== 'number') {
                return res.status(400).json({ 
                    error: 'billingThresholdCents must be a number' 
                });
            }
            if (billingThresholdCents > 0 || billingThresholdCents < -100000) {
                return res.status(400).json({ 
                    error: 'Billing threshold must be between -$1,000 and $0',
                    details: {
                        min: -100000,
                        max: 0,
                        provided: billingThresholdCents
                    }
                });
            }
        }

        // Validate autoBillingEnabled (must be boolean)
        if (autoBillingEnabled !== undefined && typeof autoBillingEnabled !== 'boolean') {
            return res.status(400).json({ 
                error: 'autoBillingEnabled must be a boolean' 
            });
        }

        // Build update object
        const updates = {};
        if (billingThresholdCents !== undefined) {
            updates.billing_threshold_cents = billingThresholdCents;
        }
        if (autoBillingEnabled !== undefined) {
            updates.auto_billing_enabled = autoBillingEnabled;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ 
                error: 'No valid fields to update',
                validFields: ['billingThresholdCents', 'autoBillingEnabled']
            });
        }

        // Update organization
        const { data: org, error: updateError } = await supabase
            .from('organizations')
            .update(updates)
            .eq('id', organizationId)
            .select('billing_threshold_cents, auto_billing_enabled')
            .single();

        if (updateError) {
            console.error('Failed to update auto-billing config:', updateError);
            return res.status(500).json({ error: 'Failed to update auto-billing configuration' });
        }

        res.json({
            success: true,
            message: 'Auto-billing configuration updated successfully',
            config: {
                billingThresholdCents: org.billing_threshold_cents,
                billingThresholdDollars: org.billing_threshold_cents / 100,
                autoBillingEnabled: org.auto_billing_enabled
            }
        });

    } catch (error) {
        console.error('Update auto-billing config error:', error);
        res.status(500).json({ error: 'Failed to update auto-billing configuration' });
    }
});

// POST /api/v1/billing/create-portal-session - Create Stripe Customer Portal session
router.post('/create-portal-session', authenticateToken, async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const organizationId = req.headers['x-organization-id'];
        const { return_url } = req.body;

        if (!organizationId) {
            console.error('No x-organization-id header found');
            return res.status(400).json({ error: 'Organization ID header required' });
        }

        // Get the correct customer ID field for current environment (test/live)
        const customerIdField = stripeService.getCustomerIdField();

        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select(`${customerIdField}, name`)
            .eq('id', organizationId)
            .single();

        if (orgError || !org) {
            console.error('Organization not found:', orgError);
            return res.status(400).json({ error: 'Organization not found' });
        }

        const customerId = org[customerIdField];
        if (!customerId) {
            return res.status(400).json({ 
                error: 'No payment method on file. Please add a payment method first.' 
            });
        }

        // Create Stripe Customer Portal session
        const stripe = stripeService.stripe;
        const portalSession = await stripe.billingPortal.sessions.create({
            customer: customerId,
            return_url: return_url || `${process.env.FRONTEND_URL || 'https://lojiq-ai-devdec19.replit.app'}/billing`
        });

        console.log('✅ Created Stripe Customer Portal session:', {
            organizationId,
            customerId,
            portalUrl: portalSession.url
        });

        res.json({
            success: true,
            url: portalSession.url
        });

    } catch (error) {
        console.error('Create portal session error:', error);
        res.status(500).json({ error: 'Failed to create billing portal session' });
    }
});

// GET /api/v1/billing/suspension-status - Check if campaigns are suspended
router.get('/suspension-status', authenticateToken, async (req, res) => {
    try {
        ensureSupabaseConfigured();
        const organizationId = req.headers['x-organization-id'];

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID required' });
        }

        // Get organization suspension status
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select('campaigns_suspended')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            console.error('Failed to fetch suspension status:', orgError);
            return res.status(500).json({ error: 'Failed to fetch suspension status' });
        }

        res.json({
            campaignsSuspended: org?.campaigns_suspended || false
        });

    } catch (error) {
        console.error('Suspension status check error:', error);
        res.status(500).json({ error: 'Failed to check suspension status' });
    }
});

export default router;