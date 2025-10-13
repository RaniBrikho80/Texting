import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { BillingService } from './BillingService.js';

export class StripeService {
    constructor() {
        // Validate required environment variables
        if (!process.env.STRIPE_SECRET_KEY) {
            console.warn('StripeService: STRIPE_SECRET_KEY not configured. Stripe functionality will be disabled.');
            this.stripe = null;
            this.isLiveMode = false;
        } else {
            this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
            // Detect if we're in live or test mode based on the secret key
            this.isLiveMode = process.env.STRIPE_SECRET_KEY.startsWith('sk_live_');
            console.log(`🔑 Stripe initialized in ${this.isLiveMode ? 'LIVE' : 'TEST'} mode`);
        }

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
        this.billingService = new BillingService();
    }

    /**
     * Get the correct customer ID field name based on environment
     */
    _getCustomerIdField() {
        return this.isLiveMode ? 'stripe_customer_id_live' : 'stripe_customer_id_test';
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
            
            // TEMPORARY Safety check to prevent massive charges
            if (amountInCents > 10000) { // > $100 (TEMPORARY LIMIT)
                throw new Error(`Amount ${amountInCents} cents ($${amountInCents/100}) exceeds temporary safety limit of $100`);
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
                    `billing@${org.name.toLowerCase().replace(/\s+/g, '-')}.clearvoice.ai`,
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
                            `billing@${org.name.toLowerCase().replace(/\s+/g, '-')}.clearvoice.ai`,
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
                },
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
            // Get the organization ID from the payment record
            const { data: payment, error: paymentError } = await this.supabase
                .from('stripe_payments')
                .select('organization_id')
                .eq('payment_intent_id', paymentIntent.id)
                .single();

            if (paymentError || !payment) {
                console.error('Error finding payment record:', paymentError);
                throw new Error(`Payment record not found for intent ${paymentIntent.id}`);
            }

            const organizationId = payment.organization_id;

            // Update payment status
            await this.supabase
                .from('stripe_payments')
                .update({
                    status: 'succeeded',
                    paid_at: new Date().toISOString()
                })
                .eq('payment_intent_id', paymentIntent.id);

            const balance = await this.billingService.getBalance(organizationId);
            const autoRechargeSettings = await this.getAutoRechargeSettings(organizationId);
            
            // Check if balance is below threshold after adding funds
            if (autoRechargeSettings?.enabled && balance < autoRechargeSettings.threshold) {
                console.log(`Balance still below threshold after payment, may need additional recharge`);
            }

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
            const paymentMethod = await this.stripe.paymentMethods.attach(
                paymentMethodId,
                { customer: customerId }
            );

            return paymentMethod;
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