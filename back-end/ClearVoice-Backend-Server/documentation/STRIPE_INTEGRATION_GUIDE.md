# 💳 Stripe Integration Guide for ClearVoice Billing System

## Overview

This guide explains how to integrate Stripe with the existing ClearVoice billing system to enable automatic balance top-ups, payment processing, and subscription management.

## 🏗️ Architecture Overview

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Frontend UI   │────▶│   Backend API    │────▶│     Stripe      │
│                 │     │                  │     │                 │
│ - Payment Form  │     │ - Payment Routes │     │ - Charges API   │
│ - Auto-recharge │     │ - Webhook Handler│     │ - Customers API │
│ - Invoices     │     │ - Balance Updates│     │ - Webhooks      │
└─────────────────┘     └──────────────────┘     └─────────────────┘
                               │
                               ▼
                        ┌──────────────────┐
                        │    Database      │
                        │                  │
                        │ - Organizations  │
                        │ - Transactions   │
                        │ - Subscriptions  │
                        └──────────────────┘
```

## 🚀 Implementation Steps

### 1. Install Stripe SDK

```bash
npm install stripe
```

### 2. Create Stripe Service

```javascript
// services/StripeService.js
const Stripe = require('stripe');

class StripeService {
    constructor() {
        this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
        this.webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    }

    // Create a customer for an organization
    async createCustomer(organizationId, email, name) {
        try {
            const customer = await this.stripe.customers.create({
                email,
                name,
                metadata: {
                    organization_id: organizationId
                }
            });

            // Store customer ID in organizations table
            await supabase
                .from('organizations')
                .update({ stripe_customer_id: customer.id })
                .eq('id', organizationId);

            return customer;
        } catch (error) {
            console.error('Error creating Stripe customer:', error);
            throw error;
        }
    }

    // Process a one-time payment to add balance
    async createPayment(organizationId, amount, paymentMethodId) {
        try {
            // Get organization and customer
            const { data: org } = await supabase
                .from('organizations')
                .select('stripe_customer_id, name')
                .eq('id', organizationId)
                .single();

            if (!org.stripe_customer_id) {
                throw new Error('No Stripe customer found for organization');
            }

            // Create payment intent
            const paymentIntent = await this.stripe.paymentIntents.create({
                amount: Math.round(amount * 100), // Convert to cents
                currency: 'usd',
                customer: org.stripe_customer_id,
                payment_method: paymentMethodId,
                confirm: true,
                metadata: {
                    organization_id: organizationId,
                    type: 'balance_topup'
                },
                description: `Balance top-up for ${org.name}`
            });

            // If payment succeeded, add balance
            if (paymentIntent.status === 'succeeded') {
                await this.addBalanceFromPayment(
                    organizationId,
                    amount,
                    paymentIntent.id
                );
            }

            return paymentIntent;
        } catch (error) {
            console.error('Error creating payment:', error);
            throw error;
        }
    }

    // Add balance after successful payment
    async addBalanceFromPayment(organizationId, amount, stripePaymentId) {
        const billingService = require('./BillingService');
        
        // Record the payment as a credit transaction
        await billingService.recordTransaction(
            organizationId,
            'credit',
            amount,
            {
                source: 'stripe_payment',
                stripe_payment_id: stripePaymentId,
                description: 'Balance top-up via Stripe'
            }
        );

        console.log(`Added $${amount} to organization ${organizationId} balance`);
    }

    // Set up auto-recharge subscription
    async createAutoRecharge(organizationId, rechargeAmount, triggerBalance) {
        try {
            const { data: org } = await supabase
                .from('organizations')
                .select('stripe_customer_id')
                .eq('id', organizationId)
                .single();

            if (!org.stripe_customer_id) {
                throw new Error('No Stripe customer found');
            }

            // Create a subscription for auto-recharge
            // This uses Stripe's metered billing
            const subscription = await this.stripe.subscriptions.create({
                customer: org.stripe_customer_id,
                items: [{
                    price: process.env.STRIPE_AUTO_RECHARGE_PRICE_ID
                }],
                metadata: {
                    organization_id: organizationId,
                    recharge_amount: rechargeAmount,
                    trigger_balance: triggerBalance
                }
            });

            // Store auto-recharge settings
            await supabase
                .from('organization_billing_settings')
                .upsert({
                    organization_id: organizationId,
                    auto_recharge_enabled: true,
                    auto_recharge_amount: rechargeAmount,
                    auto_recharge_trigger: triggerBalance,
                    stripe_subscription_id: subscription.id
                });

            return subscription;
        } catch (error) {
            console.error('Error creating auto-recharge:', error);
            throw error;
        }
    }

    // Check and trigger auto-recharge if needed
    async checkAutoRecharge(organizationId) {
        try {
            // Get organization settings
            const { data: settings } = await supabase
                .from('organization_billing_settings')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            if (!settings?.auto_recharge_enabled) {
                return null;
            }

            // Get current balance
            const billingService = require('./BillingService');
            const balance = await billingService.getBalance(organizationId);

            // Check if we need to recharge
            if (balance < settings.auto_recharge_trigger) {
                console.log(`Auto-recharge triggered for org ${organizationId}: balance $${balance} < trigger $${settings.auto_recharge_trigger}`);
                
                // Get default payment method
                const { data: org } = await supabase
                    .from('organizations')
                    .select('stripe_customer_id')
                    .eq('id', organizationId)
                    .single();

                const paymentMethods = await this.stripe.paymentMethods.list({
                    customer: org.stripe_customer_id,
                    type: 'card'
                });

                if (paymentMethods.data.length === 0) {
                    console.error('No payment method found for auto-recharge');
                    return null;
                }

                // Process auto-recharge payment
                return await this.createPayment(
                    organizationId,
                    settings.auto_recharge_amount,
                    paymentMethods.data[0].id
                );
            }

            return null;
        } catch (error) {
            console.error('Error checking auto-recharge:', error);
            throw error;
        }
    }

    // Handle Stripe webhooks
    async handleWebhook(req) {
        const sig = req.headers['stripe-signature'];
        let event;

        try {
            event = this.stripe.webhooks.constructEvent(
                req.body,
                sig,
                this.webhookSecret
            );
        } catch (err) {
            console.error('Webhook signature verification failed:', err);
            throw new Error('Invalid webhook signature');
        }

        // Handle different event types
        switch (event.type) {
            case 'payment_intent.succeeded':
                await this.handlePaymentSuccess(event.data.object);
                break;
            
            case 'payment_intent.payment_failed':
                await this.handlePaymentFailure(event.data.object);
                break;
            
            case 'customer.subscription.deleted':
                await this.handleSubscriptionCanceled(event.data.object);
                break;
            
            default:
                console.log(`Unhandled event type: ${event.type}`);
        }
    }

    async handlePaymentSuccess(paymentIntent) {
        const organizationId = paymentIntent.metadata.organization_id;
        const amount = paymentIntent.amount / 100; // Convert from cents

        console.log(`Payment succeeded for org ${organizationId}: $${amount}`);
        
        // Balance should already be added, but verify
        // This acts as a failsafe
        const { data: existing } = await supabase
            .from('billing_usage')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('metadata->>stripe_payment_id', paymentIntent.id)
            .single();

        if (!existing) {
            await this.addBalanceFromPayment(
                organizationId,
                amount,
                paymentIntent.id
            );
        }
    }

    async handlePaymentFailure(paymentIntent) {
        const organizationId = paymentIntent.metadata.organization_id;
        
        console.error(`Payment failed for org ${organizationId}`);
        
        // Send notification about failed payment
        const notificationService = require('./NotificationService');
        await notificationService.sendPaymentFailedNotification(
            organizationId,
            paymentIntent.last_payment_error?.message
        );
    }

    async handleSubscriptionCanceled(subscription) {
        const organizationId = subscription.metadata.organization_id;
        
        // Disable auto-recharge
        await supabase
            .from('organization_billing_settings')
            .update({ auto_recharge_enabled: false })
            .eq('organization_id', organizationId);
        
        console.log(`Auto-recharge disabled for org ${organizationId}`);
    }
}

module.exports = StripeService;
```

### 3. Create Payment Routes

```javascript
// routes/payment-routes.js
const express = require('express');
const router = express.Router();
const StripeService = require('../services/StripeService');
const { authenticateToken } = require('../middleware/auth');

const stripeService = new StripeService();

// Create a payment intent for adding balance
router.post('/create-payment-intent', authenticateToken, async (req, res) => {
    try {
        const { amount } = req.body;
        const organizationId = req.user.organization_id;

        if (!amount || amount < 10) {
            return res.status(400).json({ 
                error: 'Minimum payment amount is $10' 
            });
        }

        // Create payment intent
        const { data: org } = await supabase
            .from('organizations')
            .select('stripe_customer_id')
            .eq('id', organizationId)
            .single();

        let customerId = org?.stripe_customer_id;

        // Create customer if doesn't exist
        if (!customerId) {
            const customer = await stripeService.createCustomer(
                organizationId,
                req.user.email,
                org.name
            );
            customerId = customer.id;
        }

        // Create payment intent
        const paymentIntent = await stripeService.stripe.paymentIntents.create({
            amount: Math.round(amount * 100),
            currency: 'usd',
            customer: customerId,
            metadata: {
                organization_id: organizationId,
                type: 'balance_topup'
            }
        });

        res.json({
            clientSecret: paymentIntent.client_secret,
            amount: amount
        });
    } catch (error) {
        console.error('Error creating payment intent:', error);
        res.status(500).json({ error: error.message });
    }
});

// Confirm payment and add balance
router.post('/confirm-payment', authenticateToken, async (req, res) => {
    try {
        const { paymentIntentId } = req.body;
        const organizationId = req.user.organization_id;

        // Retrieve payment intent
        const paymentIntent = await stripeService.stripe.paymentIntents.retrieve(
            paymentIntentId
        );

        // Verify it belongs to this organization
        if (paymentIntent.metadata.organization_id !== organizationId) {
            return res.status(403).json({ error: 'Unauthorized' });
        }

        // Add balance if payment succeeded
        if (paymentIntent.status === 'succeeded') {
            await stripeService.addBalanceFromPayment(
                organizationId,
                paymentIntent.amount / 100,
                paymentIntent.id
            );

            res.json({ 
                success: true, 
                newBalance: await billingService.getBalance(organizationId) 
            });
        } else {
            res.status(400).json({ 
                error: 'Payment not completed',
                status: paymentIntent.status 
            });
        }
    } catch (error) {
        console.error('Error confirming payment:', error);
        res.status(500).json({ error: error.message });
    }
});

// Set up auto-recharge
router.post('/setup-auto-recharge', authenticateToken, async (req, res) => {
    try {
        const { rechargeAmount, triggerBalance } = req.body;
        const organizationId = req.user.organization_id;

        if (rechargeAmount < 50) {
            return res.status(400).json({ 
                error: 'Minimum auto-recharge amount is $50' 
            });
        }

        if (triggerBalance < 10) {
            return res.status(400).json({ 
                error: 'Minimum trigger balance is $10' 
            });
        }

        const subscription = await stripeService.createAutoRecharge(
            organizationId,
            rechargeAmount,
            triggerBalance
        );

        res.json({ 
            success: true, 
            subscriptionId: subscription.id 
        });
    } catch (error) {
        console.error('Error setting up auto-recharge:', error);
        res.status(500).json({ error: error.message });
    }
});

// Cancel auto-recharge
router.post('/cancel-auto-recharge', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user.organization_id;

        // Get subscription ID
        const { data: settings } = await supabase
            .from('organization_billing_settings')
            .select('stripe_subscription_id')
            .eq('organization_id', organizationId)
            .single();

        if (settings?.stripe_subscription_id) {
            await stripeService.stripe.subscriptions.del(
                settings.stripe_subscription_id
            );
        }

        // Update settings
        await supabase
            .from('organization_billing_settings')
            .update({ auto_recharge_enabled: false })
            .eq('organization_id', organizationId);

        res.json({ success: true });
    } catch (error) {
        console.error('Error canceling auto-recharge:', error);
        res.status(500).json({ error: error.message });
    }
});

// Stripe webhook endpoint
router.post('/stripe-webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    try {
        await stripeService.handleWebhook(req);
        res.json({ received: true });
    } catch (error) {
        console.error('Webhook error:', error);
        res.status(400).json({ error: error.message });
    }
});

module.exports = router;
```

### 4. Update BillingService for Auto-Recharge

Add this to the existing `BillingService.js`:

```javascript
// Add to recordUsageWithDeduction method after balance deduction
async checkAndTriggerAutoRecharge(organizationId) {
    try {
        const stripeService = new StripeService();
        const rechargeResult = await stripeService.checkAutoRecharge(organizationId);
        
        if (rechargeResult) {
            console.log(`Auto-recharge initiated for organization ${organizationId}`);
        }
    } catch (error) {
        console.error('Error checking auto-recharge:', error);
        // Don't throw - auto-recharge failure shouldn't break usage recording
    }
}
```

### 5. Database Schema Updates

```sql
-- Add Stripe fields to organizations table
ALTER TABLE organizations 
ADD COLUMN stripe_customer_id VARCHAR(255),
ADD COLUMN default_payment_method_id VARCHAR(255);

-- Create billing settings table
CREATE TABLE organization_billing_settings (
    organization_id UUID PRIMARY KEY REFERENCES organizations(id),
    auto_recharge_enabled BOOLEAN DEFAULT FALSE,
    auto_recharge_amount DECIMAL(10,2),
    auto_recharge_trigger DECIMAL(10,2),
    stripe_subscription_id VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create payment history table
CREATE TABLE payment_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    stripe_payment_id VARCHAR(255) UNIQUE,
    amount DECIMAL(10,2) NOT NULL,
    status VARCHAR(50) NOT NULL,
    type VARCHAR(50) NOT NULL, -- 'manual', 'auto_recharge'
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for faster lookups
CREATE INDEX idx_payment_history_org_id ON payment_history(organization_id);
CREATE INDEX idx_payment_history_created_at ON payment_history(created_at);
```

### 6. Frontend Integration Example

```javascript
// React component for payment
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';

const stripePromise = loadStripe(process.env.REACT_APP_STRIPE_PUBLISHABLE_KEY);

function PaymentForm({ organizationId, onSuccess }) {
    const stripe = useStripe();
    const elements = useElements();
    const [amount, setAmount] = useState(50);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!stripe || !elements) return;

        setLoading(true);

        try {
            // Create payment intent
            const { data } = await api.post('/api/v1/payments/create-payment-intent', {
                amount
            });

            // Confirm payment
            const result = await stripe.confirmCardPayment(data.clientSecret, {
                payment_method: {
                    card: elements.getElement(CardElement)
                }
            });

            if (result.error) {
                throw result.error;
            }

            // Confirm on backend and update balance
            await api.post('/api/v1/payments/confirm-payment', {
                paymentIntentId: result.paymentIntent.id
            });

            onSuccess(amount);
        } catch (error) {
            console.error('Payment failed:', error);
            alert(error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit}>
            <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                min="10"
                step="10"
            />
            <CardElement />
            <button type="submit" disabled={!stripe || loading}>
                Add ${amount} to Balance
            </button>
        </form>
    );
}

// Auto-recharge settings component
function AutoRechargeSettings({ organizationId }) {
    const [settings, setSettings] = useState({
        enabled: false,
        rechargeAmount: 100,
        triggerBalance: 20
    });

    const handleSave = async () => {
        try {
            if (settings.enabled) {
                await api.post('/api/v1/payments/setup-auto-recharge', {
                    rechargeAmount: settings.rechargeAmount,
                    triggerBalance: settings.triggerBalance
                });
            } else {
                await api.post('/api/v1/payments/cancel-auto-recharge');
            }
            alert('Auto-recharge settings updated');
        } catch (error) {
            alert('Failed to update settings: ' + error.message);
        }
    };

    return (
        <div>
            <label>
                <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(e) => setSettings({...settings, enabled: e.target.checked})}
                />
                Enable Auto-Recharge
            </label>
            
            {settings.enabled && (
                <>
                    <label>
                        Recharge Amount: $
                        <input
                            type="number"
                            value={settings.rechargeAmount}
                            onChange={(e) => setSettings({...settings, rechargeAmount: Number(e.target.value)})}
                            min="50"
                            step="10"
                        />
                    </label>
                    
                    <label>
                        Trigger when balance below: $
                        <input
                            type="number"
                            value={settings.triggerBalance}
                            onChange={(e) => setSettings({...settings, triggerBalance: Number(e.target.value)})}
                            min="10"
                            step="5"
                        />
                    </label>
                </>
            )}
            
            <button onClick={handleSave}>Save Settings</button>
        </div>
    );
}
```

### 7. Environment Variables

Add to your `.env` file:

```bash
# Stripe Configuration
STRIPE_SECRET_KEY=sk_test_... # or sk_live_... for production
STRIPE_PUBLISHABLE_KEY=pk_test_... # or pk_live_... for production
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_AUTO_RECHARGE_PRICE_ID=price_... # Create in Stripe Dashboard
```

### 8. Integration with Existing Billing

The Stripe integration works seamlessly with your existing billing system:

1. **Balance Top-ups**: Add balance through Stripe payments
2. **Auto-recharge**: Automatically add funds when balance is low
3. **Usage Tracking**: Existing system continues to track and deduct usage
4. **Notifications**: Get alerts for low balance and payment issues

## 🔒 Security Considerations

1. **Webhook Verification**: Always verify Stripe webhook signatures
2. **Payment Method Storage**: Never store card details - use Stripe tokens
3. **PCI Compliance**: Use Stripe Elements for card input
4. **Idempotency**: Prevent duplicate charges with idempotency keys

## 📊 Monitoring and Analytics

1. **Payment Success Rate**: Track successful vs failed payments
2. **Auto-recharge Triggers**: Monitor when and why auto-recharges occur
3. **Balance Usage Patterns**: Analyze spending to optimize recharge amounts
4. **Failed Payment Recovery**: Implement retry logic for failed payments

## 🚨 Error Handling

1. **Payment Failures**: Notify users and provide retry options
2. **Insufficient Funds**: Clear messaging when cards are declined
3. **Webhook Failures**: Implement retry queue for failed webhooks
4. **Balance Sync**: Regular reconciliation between Stripe and database

## 🧪 Testing

1. **Test Cards**: Use Stripe test card numbers
2. **Webhook Testing**: Use Stripe CLI for local webhook testing
3. **Error Scenarios**: Test declined cards, network failures
4. **Load Testing**: Ensure system handles concurrent payments

## 📝 Next Steps

1. Set up Stripe account and get API keys
2. Create products and prices in Stripe Dashboard
3. Implement the StripeService
4. Add payment routes to your API
5. Update frontend with payment forms
6. Configure webhooks in Stripe Dashboard
7. Test the complete flow
8. Monitor and optimize based on usage

This integration provides a complete payment solution that works seamlessly with your existing billing and metering system!

## 📱 Frontend Implementation Guides

To implement the Stripe integration in your frontend application, refer to these detailed implementation prompts:

### 1. **Add Funds Modal**
See `FRONTEND_STRIPE_ADD_FUNDS_PROMPT.md`
- Complete implementation of the payment modal with Stripe Elements
- Handles payment processing through backend API
- Includes amount selection and payment confirmation

### 2. **Payment Methods Management**
See `FRONTEND_STRIPE_PAYMENT_METHODS_PROMPT.md`
- Allow users to save and manage payment methods
- Support for multiple cards per organization
- Default payment method selection

### 3. **Auto-Recharge Settings**
See `FRONTEND_STRIPE_AUTO_RECHARGE_PROMPT.md`
- Configure automatic balance top-ups
- Set trigger thresholds and recharge amounts
- Enable/disable auto-recharge functionality

### 4. **Payment History**
See `FRONTEND_STRIPE_PAYMENT_HISTORY_PROMPT.md`
- Display transaction history with filtering
- Export and receipt functionality
- Search and pagination features

### 5. **Quick Button Fix**
See `FRONTEND_STRIPE_ADD_FUNDS_BUTTON_FIX.md`
- Fix the current "Auto-Recharge" button to properly trigger Add Funds
- Improve button layout and visual hierarchy

### Key Frontend Requirements:
- Install Stripe dependencies: `npm install @stripe/stripe-js @stripe/react-stripe-js`
- Never handle card details directly - always use Stripe Elements
- Include proper headers in all API calls: `Authorization` and `X-Organization-ID`
- Handle 3D Secure authentication flows properly
- Show clear loading and error states throughout the payment flow
- Implement proper error handling and user feedback

Each guide provides complete implementation details including:
- Component structure and state management
- API integration examples
- UI/UX best practices
- Error handling patterns
- Mobile responsive designs