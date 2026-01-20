import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

// Module-level singleton cache for Stripe client
let _stripeClient = null;
let _stripeIsLiveMode = false;
let _stripeInitialized = false;

// Initialize Stripe client once at module load
function getStripeClient() {
    if (_stripeInitialized) {
        return { stripe: _stripeClient, isLiveMode: _stripeIsLiveMode };
    }
    
    _stripeInitialized = true;
    
    if (!process.env.STRIPE_SECRET_KEY) {
        console.warn('StripeService: STRIPE_SECRET_KEY not configured. Stripe functionality will be disabled.');
        _stripeClient = null;
        _stripeIsLiveMode = false;
    } else {
        _stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
        _stripeIsLiveMode = process.env.STRIPE_SECRET_KEY.startsWith('sk_live_');
        console.log(`🔑 Stripe initialized in ${_stripeIsLiveMode ? 'LIVE' : 'TEST'} mode`);
    }
    
    return { stripe: _stripeClient, isLiveMode: _stripeIsLiveMode };
}

export class StripeService {
    constructor() {
        // Use module-level singleton for Stripe client
        const { stripe, isLiveMode } = getStripeClient();
        this.stripe = stripe;
        this.isLiveMode = isLiveMode;

        if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
            console.warn('StripeService: Supabase credentials not configured. Using fallback.');
            this.supabase = null;
        } else {
            this.supabase = createClient(
                process.env.SUPABASE_URL,
                process.env.SUPABASE_SERVICE_ROLE_KEY
            );
        }

        this.webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
        // Lazy-load BillingService to avoid circular dependency
        this._billingService = null;
    }
    
    /**
     * Get BillingService instance (lazy initialization to avoid circular dependency)
     * Uses async dynamic import since we're in ESM environment
     */
    async _getBillingService() {
        if (!this._billingService) {
            // Dynamic import to break circular dependency at construction time
            // BillingService is exported as a named export, so destructure it correctly
            const module = await import('./BillingService.js');
            const BillingService = module.BillingService;
            this._billingService = new BillingService();
        }
        return this._billingService;
    }

    /**
     * Get the correct customer ID field name based on environment
     */
    _getCustomerIdField() {
        return this.isLiveMode ? 'stripe_customer_id_live' : 'stripe_customer_id_test';
    }

    /**
     * Get the correct customer ID field name for the current environment (public helper for routes)
     */
    getCustomerIdField() {
        return this._getCustomerIdField();
    }

    _ensureStripeConfigured() {
        if (!this.stripe) {
            throw new Error('Stripe is not configured. Please set STRIPE_SECRET_KEY environment variable.');
        }
    }

    _ensureSupabaseConfigured() {
        if (!this.supabase) {
            throw new Error('Supabase is not configured. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables.');
        }
    }

    /**
     * Create a Stripe customer for an organization
     */
    async createCustomer(organizationId, email, name) {
        try {
            this._ensureStripeConfigured();
            this._ensureSupabaseConfigured();
            
            const customer = await this.stripe.customers.create({
                email,
                name,
                metadata: {
                    organization_id: organizationId,
                    environment: this.isLiveMode ? 'live' : 'test'
                }
            });

            // Update organization with Stripe customer ID in the correct field
            const customerIdField = this._getCustomerIdField();
            await this.supabase
                .from('organizations')
                .update({ [customerIdField]: customer.id })
                .eq('id', organizationId);

            console.log(`✅ Created ${this.isLiveMode ? 'LIVE' : 'TEST'} customer: ${customer.id} for org ${organizationId}`);
            return customer;
        } catch (error) {
            console.error('Error creating Stripe customer:', error);
            throw error;
        }
    }

    /**
     * Create a payment intent for adding balance
     */
    async createPaymentIntent(customerId, amount, organizationId) {
        try {
            // CRITICAL: Ensure correct amount conversion to prevent overcharging
            // Amount should be in dollars (e.g., 25.00), convert to cents for Stripe
            const amountInCents = Math.round(parseFloat(amount) * 100);
            
            console.log(`🔍 PAYMENT DEBUG: Received amount: ${amount}, Converting to cents: ${amountInCents}`);
            
            // Safety check to prevent excessive charges
            if (amountInCents > 1000000) { // > $10,000 maximum per transaction
                throw new Error(`Amount ${amountInCents} cents ($${amountInCents/100}) exceeds maximum limit of $10,000`);
            }
            
            if (amountInCents < 100) { // < $1
                throw new Error(`Amount ${amountInCents} cents ($${amountInCents/100}) is below minimum of $1`);
            }

            // Get the correct customer ID based on environment (test vs live)
            const customerIdField = this._getCustomerIdField();
            const { data: org } = await this.supabase
                .from('organizations')
                .select(`name, owner_user_id, ${customerIdField}`)
                .eq('id', organizationId)
                .single();

            let validCustomerId = org?.[customerIdField];

            // If no customer ID exists for this environment, create one
            if (!validCustomerId && org) {
                console.log(`⚙️ No ${this.isLiveMode ? 'LIVE' : 'TEST'} customer found, creating new customer...`);
                const newCustomer = await this.createCustomer(
                    organizationId,
                    `billing@${org.name.toLowerCase().replace(/\s+/g, '-')}.lojiq.ai`,
                    org.name
                );
                validCustomerId = newCustomer.id;
            } else if (validCustomerId) {
                // Verify the customer still exists in Stripe
                try {
                    await this.stripe.customers.retrieve(validCustomerId);
                    console.log(`✅ ${this.isLiveMode ? 'LIVE' : 'TEST'} customer ${validCustomerId} verified`);
                } catch (error) {
                    if (error.code === 'resource_missing') {
                        console.warn(`⚠️ Customer ${validCustomerId} not found in Stripe, creating new...`);
                        const newCustomer = await this.createCustomer(
                            organizationId,
                            `billing@${org.name.toLowerCase().replace(/\s+/g, '-')}.lojiq.ai`,
                            org.name
                        );
                        validCustomerId = newCustomer.id;
                    } else {
                        throw error;
                    }
                }
            }

            const paymentIntent = await this.stripe.paymentIntents.create({
                amount: amountInCents,
                currency: 'usd',
                customer: validCustomerId,
                automatic_payment_methods: {
                    enabled: true,
                    allow_redirects: 'never',
                },
                setup_future_usage: 'off_session',
                metadata: {
                    type: 'balance_addition'
                }
            });

            // Store payment intent in database

            await this.supabase
                .from('stripe_payments')
                .insert({
                    organization_id: organizationId,
                    payment_intent_id: paymentIntent.id,
                    amount: paymentIntent.amount,
                    currency: paymentIntent.currency,
                    status: paymentIntent.status
                });

            return paymentIntent;
        } catch (error) {
            console.error('Error creating payment intent:', error);
            throw error;
        }
    }

    /**
     * Process successful payment
     */
    async processSuccessfulPayment(paymentIntent) {
        try {
            // Update payment status to succeeded (updated_at will be auto-updated)
            const { error: updateError } = await this.supabase
                .from('stripe_payments')
                .update({
                    status: 'succeeded'
                })
                .eq('payment_intent_id', paymentIntent.id);

            if (updateError) {
                console.error('Error updating payment status:', updateError);
                throw updateError;
            }

            console.log(`✅ Payment ${paymentIntent.id} marked as succeeded`);
            return true;
        } catch (error) {
            console.error('Error processing successful payment:', error);
            throw error;
        }
    }

    /**
     * Get payment methods for a customer
     */
    async getPaymentMethods(customerId) {
        try {
            const paymentMethods = await this.stripe.paymentMethods.list({
                customer: customerId,
                type: 'card'
            });

            return paymentMethods.data;
        } catch (error) {
            console.error('Error getting payment methods:', error);
            throw error;
        }
    }

    /**
     * Attach a payment method to a customer
     */
    async attachPaymentMethod(customerId, paymentMethodId) {
        try {
            // Attach payment method to customer
            const paymentMethod = await this.stripe.paymentMethods.attach(
                paymentMethodId,
                { customer: customerId }
            );

            // Update payment method to allow redisplay in PaymentElement
            const updatedPaymentMethod = await this.stripe.paymentMethods.update(
                paymentMethodId,
                { allow_redisplay: 'always' }
            );

            console.log(`✅ Payment method ${paymentMethodId} attached and configured for redisplay`);
            return updatedPaymentMethod;
        } catch (error) {
            console.error('Error attaching payment method:', error);
            throw error;
        }
    }

    /**
     * Detach a payment method
     */
    async detachPaymentMethod(paymentMethodId) {
        try {
            const paymentMethod = await this.stripe.paymentMethods.detach(paymentMethodId);
            return paymentMethod;
        } catch (error) {
            console.error('Error detaching payment method:', error);
            throw error;
        }
    }

    /**
     * Set default payment method for a customer
     */
    async setDefaultPaymentMethod(customerId, paymentMethodId) {
        try {
            await this.stripe.customers.update(customerId, {
                invoice_settings: {
                    default_payment_method: paymentMethodId
                }
            });

            return true;
        } catch (error) {
            console.error('Error setting default payment method:', error);
            throw error;
        }
    }

    /**
     * Charge a subscription customer for DID provisioning costs
     * Unlike balance auto-recharge, this doesn't add credits - just charges for DID costs
     * @param {string} organizationId - Organization ID
     * @param {number} amountDollars - Amount to charge in dollars
     * @param {string} stripeCustomerId - Stripe customer ID
     * @param {Object} metadata - Additional metadata for the payment
     * @returns {Promise<Object>} Payment result
     */
    async chargeSubscriptionDIDCosts(organizationId, amountDollars, stripeCustomerId, metadata = {}) {
        try {
            this._ensureStripeConfigured();
            this._ensureSupabaseConfigured();

            // Get default payment method
            const customer = await this.stripe.customers.retrieve(stripeCustomerId);
            const defaultPaymentMethod = customer.invoice_settings?.default_payment_method;

            if (!defaultPaymentMethod) {
                return { success: false, error: 'No default payment method set' };
            }

            const amountCents = Math.round(amountDollars * 100);

            // Create and confirm payment intent
            const paymentIntent = await this.stripe.paymentIntents.create({
                amount: amountCents,
                currency: 'usd',
                customer: stripeCustomerId,
                payment_method: defaultPaymentMethod,
                off_session: true,
                confirm: true,
                metadata: {
                    type: 'subscription_did_charge',
                    organization_id: organizationId,
                    ...metadata
                }
            });

            if (paymentIntent.status === 'succeeded') {
                // Store payment record
                await this.supabase
                    .from('stripe_payments')
                    .insert({
                        organization_id: organizationId,
                        payment_intent_id: paymentIntent.id,
                        amount: amountCents,
                        currency: 'usd',
                        status: 'succeeded',
                        description: 'Subscription DID provisioning charges'
                    });

                console.log(`[StripeService] ✅ Charged subscription org ${organizationId} $${amountDollars.toFixed(2)} for DID costs`);

                return {
                    success: true,
                    chargedAmount: amountDollars,
                    paymentIntentId: paymentIntent.id
                };
            } else {
                return {
                    success: false,
                    error: `Payment not successful: ${paymentIntent.status}`,
                    paymentIntentId: paymentIntent.id
                };
            }
        } catch (error) {
            console.error(`[StripeService] Error charging subscription DID costs:`, error);

            if (error.type === 'StripeCardError') {
                return {
                    success: false,
                    error: error.message,
                    errorCode: error.code,
                    declineCode: error.decline_code
                };
            }

            return {
                success: false,
                error: error.message || 'Payment processing failed'
            };
        }
    }

    /**
     * Charge a customer for auto-recharge
     */
    async chargeForAutoRecharge(organizationId, amount) {
        try {
            const { data: org } = await this.supabase
                .from('organizations')
                .select('stripe_customer_id')
                .eq('id', organizationId)
                .single();

            if (!org?.stripe_customer_id) {
                throw new Error('No Stripe customer found for organization');
            }

            // Get default payment method
            const customer = await this.stripe.customers.retrieve(org.stripe_customer_id);
            const defaultPaymentMethod = customer.invoice_settings?.default_payment_method;

            if (!defaultPaymentMethod) {
                throw new Error('No default payment method set');
            }

            // Create and confirm payment intent
            const paymentIntent = await this.stripe.paymentIntents.create({
                amount: amount * 100, // Convert to cents
                currency: 'usd',
                customer: org.stripe_customer_id,
                payment_method: defaultPaymentMethod,
                off_session: true,
                confirm: true,
                metadata: {
                    type: 'auto_recharge',
                    organization_id: organizationId
                }
            });

            // Store payment in database
            await this.supabase
                .from('stripe_payments')
                .insert({
                    organization_id: organizationId,
                    payment_intent_id: paymentIntent.id,
                    amount: paymentIntent.amount,
                    currency: paymentIntent.currency,
                    status: paymentIntent.status,
                    description: 'Auto-recharge'
                });

            return paymentIntent;
        } catch (error) {
            console.error('Error charging for auto-recharge:', error);
            throw error;
        }
    }

    /**
     * Check if organization needs auto-recharge and execute if conditions are met
     * Called when balance drops below threshold during active campaigns
     * @param {string} organizationId - Organization ID
     * @param {number} minimumNeeded - Optional minimum balance needed in dollars
     * @returns {Promise<Object|null>} Recharge result or null if not needed/possible
     */
    async checkAutoRecharge(organizationId, minimumNeeded = 0) {
        try {
            console.log(`[StripeService] Checking auto-recharge for org ${organizationId}, minimum needed: $${minimumNeeded}`);
            
            // Get auto-recharge settings from organization_balances table (primary location)
            const { data: balanceData, error: balanceError } = await this.supabase
                .from('organization_balances')
                .select('balance, auto_recharge_enabled, auto_recharge_threshold, auto_recharge_amount, stripe_customer_id')
                .eq('organization_id', organizationId)
                .single();
            
            if (balanceError) {
                console.error(`[StripeService] Failed to get balance data for auto-recharge:`, balanceError);
                return null;
            }
            
            const {
                balance: currentBalance,
                auto_recharge_enabled: enabled,
                auto_recharge_threshold: threshold,
                auto_recharge_amount: rechargeAmount,
                stripe_customer_id: stripeCustomerId
            } = balanceData;
            
            // Check if auto-recharge is enabled
            if (!enabled) {
                console.log(`[StripeService] Auto-recharge not enabled for org ${organizationId}`);
                return null;
            }
            
            // Check if balance is below threshold
            const effectiveThreshold = Math.max(threshold || 10, minimumNeeded);
            if (currentBalance > effectiveThreshold) {
                console.log(`[StripeService] Balance $${currentBalance} is above threshold $${effectiveThreshold}, no recharge needed`);
                return null;
            }
            
            // Determine charge amount
            const chargeAmountDollars = rechargeAmount || 500; // Default $500
            
            console.log(`[StripeService] 💳 Auto-recharge triggered: balance $${currentBalance} <= threshold $${effectiveThreshold}, charging $${chargeAmountDollars}`);
            
            // Execute the charge
            const result = await this.executeAutoRecharge(organizationId, chargeAmountDollars, stripeCustomerId);
            
            return result;
        } catch (error) {
            console.error(`[StripeService] Error in checkAutoRecharge:`, error);
            return null;
        }
    }
    
    /**
     * Execute auto-recharge payment and credit the account
     * @param {string} organizationId - Organization ID
     * @param {number} amountDollars - Amount to charge in dollars
     * @param {string} stripeCustomerId - Stripe customer ID (optional, will fetch if not provided)
     * @returns {Promise<Object>} Result of the recharge attempt
     */
    async executeAutoRecharge(organizationId, amountDollars, stripeCustomerId = null) {
        try {
            this._ensureStripeConfigured();
            this._ensureSupabaseConfigured();
            
            // Get Stripe customer ID if not provided
            if (!stripeCustomerId) {
                const customerIdField = this._getCustomerIdField();
                const { data: org } = await this.supabase
                    .from('organization_balances')
                    .select('stripe_customer_id')
                    .eq('organization_id', organizationId)
                    .single();
                    
                stripeCustomerId = org?.stripe_customer_id;
            }
            
            if (!stripeCustomerId) {
                console.error(`[StripeService] No Stripe customer ID for org ${organizationId}`);
                return { success: false, error: 'No Stripe customer ID found' };
            }
            
            // Get default payment method
            const customer = await this.stripe.customers.retrieve(stripeCustomerId);
            const defaultPaymentMethod = customer.invoice_settings?.default_payment_method;
            
            if (!defaultPaymentMethod) {
                console.error(`[StripeService] No default payment method for org ${organizationId}`);
                return { success: false, error: 'No default payment method set' };
            }
            
            const amountCents = Math.round(amountDollars * 100);
            
            // Create and confirm payment intent
            const paymentIntent = await this.stripe.paymentIntents.create({
                amount: amountCents,
                currency: 'usd',
                customer: stripeCustomerId,
                payment_method: defaultPaymentMethod,
                off_session: true,
                confirm: true,
                metadata: {
                    type: 'auto_recharge',
                    organization_id: organizationId,
                    triggered_by: 'low_balance_during_campaign'
                }
            });
            
            if (paymentIntent.status === 'succeeded') {
                // Credit the balance using BillingService
                const billingService = await this._getBillingService();
                await billingService.addCredit(
                    organizationId,
                    amountDollars,
                    `Auto-recharge: $${amountDollars.toFixed(2)}`,
                    'auto_recharge',
                    paymentIntent.id,
                    null, // processedBy - system
                    { 
                        payment_intent_id: paymentIntent.id,
                        triggered_by: 'low_balance',
                        automatic: true
                    }
                );
                
                // Store payment record
                await this.supabase
                    .from('stripe_payments')
                    .insert({
                        organization_id: organizationId,
                        payment_intent_id: paymentIntent.id,
                        amount: amountCents,
                        currency: 'usd',
                        status: 'succeeded',
                        description: 'Auto-recharge (low balance during campaign)'
                    });
                
                console.log(`[StripeService] ✅ Auto-recharge successful for org ${organizationId}: $${amountDollars}`);
                
                return {
                    success: true,
                    chargedAmount: amountDollars,
                    paymentIntentId: paymentIntent.id,
                    newBalance: null // Caller should fetch updated balance if needed
                };
            } else {
                console.error(`[StripeService] Payment intent status: ${paymentIntent.status}`);
                return {
                    success: false,
                    error: `Payment not successful: ${paymentIntent.status}`,
                    paymentIntentId: paymentIntent.id
                };
            }
            
        } catch (error) {
            console.error(`[StripeService] Auto-recharge failed for org ${organizationId}:`, error);
            
            // Handle specific Stripe errors
            if (error.type === 'StripeCardError') {
                return {
                    success: false,
                    error: error.message,
                    errorCode: error.code,
                    declineCode: error.decline_code
                };
            }
            
            return {
                success: false,
                error: error.message || 'Payment processing failed'
            };
        }
    }

    /**
     * Get auto-recharge settings for an organization
     */
    async getAutoRechargeSettings(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('stripe_auto_recharge_settings')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            if (error && error.code !== 'PGRST116') { // Not found error
                throw error;
            }

            return data;
        } catch (error) {
            console.error('Error getting auto-recharge settings:', error);
            throw error;
        }
    }

    /**
     * Update auto-recharge settings
     */
    async updateAutoRechargeSettings(organizationId, settings) {
        try {
            const { data, error } = await this.supabase
                .from('stripe_auto_recharge_settings')
                .upsert({
                    organization_id: organizationId,
                    ...settings,
                    updated_at: new Date().toISOString()
                })
                .select()
                .single();

            if (error) throw error;

            return data;
        } catch (error) {
            console.error('Error updating auto-recharge settings:', error);
            throw error;
        }
    }

    /**
     * Handle Stripe webhook
     */
    async handleWebhook(payload, signature) {
        try {
            const event = this.stripe.webhooks.constructEvent(
                payload,
                signature,
                this.webhookSecret
            );

            return event;
        } catch (error) {
            console.error('Webhook signature verification failed:', error);
            throw error;
        }
    }
}

// Export only the class, no singleton instance
export default StripeService;