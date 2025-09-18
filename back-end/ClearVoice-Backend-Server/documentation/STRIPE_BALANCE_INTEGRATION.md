# Stripe Balance Integration Summary

## How Stripe Payments Add to Organization Balance

### 1. Environment Configuration
Add these keys to your `.env` file:
```
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key_here
STRIPE_WEBHOOK_SECRET=whsec_your_stripe_webhook_secret_here
```

### 2. Balance Addition Flow

When a Stripe payment succeeds (either manual top-up or auto-recharge), the balance is added through this flow:

#### Manual Payment Flow:
1. User initiates payment via `/api/payment/process-payment`
2. Payment is processed through Stripe
3. On success, `StripeService.addBalanceFromPayment()` is called immediately
4. This method calls `BillingService.recordTransaction()` with type 'credit'
5. Balance is instantly available

#### Auto-Recharge Flow:
1. When balance drops below trigger threshold
2. `BillingService.checkAndTriggerAutoRecharge()` is called after any balance deduction
3. `StripeService.checkAutoRecharge()` checks if auto-recharge is needed
4. If yes, payment is processed automatically
5. On success, balance is added via `addBalanceFromPayment()`

#### Webhook Confirmation:
1. Stripe sends webhook to `/api/payment/webhook`
2. `handlePaymentSuccess()` verifies the payment
3. If payment wasn't already recorded, it adds the balance as a failsafe

### 3. Key Integration Points

#### StripeService.addBalanceFromPayment()
```javascript
async addBalanceFromPayment(organizationId, amount, stripePaymentId) {
    const BillingService = require('./BillingService');
    const billingService = new BillingService();
    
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
```

This integrates with the existing billing system by:
- Using the standard `recordTransaction` method
- Recording as a 'credit' type transaction
- Including Stripe payment ID in metadata for tracking
- Maintaining full audit trail in billing_usage table

### 4. Database Records

When a Stripe payment is processed:
1. The organization's balance is updated directly through the `process_transaction` stored procedure
   - Transaction type: 'credit'
   - Amount: The payment amount (positive value)
   - Metadata includes stripe_payment_id and source info
   
2. A record is added to `payment_history` table with:
   - `stripe_payment_id`: Unique Stripe payment ID
   - `amount`: Payment amount
   - `status`: 'succeeded'
   - `type`: 'manual' or 'auto_recharge'

### 5. Balance Availability
- Balance is available immediately after successful payment
- No delay between payment and balance availability
- Auto-recharge ensures balance never runs out for critical operations

### 6. Error Handling
- Failed payments don't affect balance
- Webhook retries ensure eventual consistency
- Duplicate payment prevention through stripe_payment_id checks