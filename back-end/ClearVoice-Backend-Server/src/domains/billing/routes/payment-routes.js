import express from 'express';
import StripeService from '../services/StripeService.js';
import { BillingService } from '../services/BillingService.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requirePermission } from '../../../shared/middleware/rbac.js';
import { createClient } from '@supabase/supabase-js';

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

        // BULLETPROOF AMOUNT VALIDATION - Handles any frontend input safely
        let normalizedAmount;
        
        try {
            // Handle various input types from frontend
            let rawAmount = amount;
            if (typeof amount === 'string') {
                rawAmount = amount.replace(/[,$\s]/g, ''); // Remove currency symbols, commas, spaces
            }
            
            const numericAmount = parseFloat(rawAmount);
            console.log(`🔍 PAYMENT DEBUG: Raw: "${amount}", Cleaned: "${rawAmount}", Parsed: ${numericAmount}`);
            
            if (!numericAmount || isNaN(numericAmount) || numericAmount <= 0) {
                return res.status(400).json({
                    error: 'Invalid amount provided. Must be a positive number.'
                });
            }
            
            // SMART DETECTION: Determine if input is in dollars or cents
            if (numericAmount >= 1000) {
                // Likely in cents (e.g., 2500 = $25.00)
                normalizedAmount = numericAmount / 100;
                console.log(`💡 DETECTED CENTS: ${numericAmount} cents = $${normalizedAmount}`);
            } else {
                // Likely in dollars (e.g., 25.00 = $25.00)
                normalizedAmount = numericAmount;
                console.log(`💡 DETECTED DOLLARS: $${normalizedAmount}`);
            }
            
            // TEMPORARY SAFETY LIMITS - $100 max to prevent overcharge issues
            const MAX_AMOUNT = 100;   // $100 maximum (TEMPORARY LIMIT)
            const MIN_AMOUNT = 1;     // $1 minimum
            
            if (normalizedAmount > MAX_AMOUNT) {
                return res.status(400).json({
                    error: `Maximum payment amount is $${MAX_AMOUNT.toLocaleString()} per transaction`
                });
            }
            
            if (normalizedAmount < MIN_AMOUNT) {
                return res.status(400).json({
                    error: `Minimum payment amount is $${MIN_AMOUNT}`
                });
            }
            
            // FINAL VALIDATION: Ensure amount makes sense
            if (normalizedAmount > 5000) {
                console.warn(`⚠️  LARGE PAYMENT: $${normalizedAmount} - requires extra validation`);
            }
            
            console.log(`✅ VALIDATED AMOUNT: $${normalizedAmount} (from input: ${amount})`);
            
        } catch (error) {
            console.error('Amount validation error:', error);
            return res.status(400).json({
                error: 'Invalid amount format'
            });
        }
        
        // Use the normalized amount for the rest of the function
        const validatedAmount = normalizedAmount;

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