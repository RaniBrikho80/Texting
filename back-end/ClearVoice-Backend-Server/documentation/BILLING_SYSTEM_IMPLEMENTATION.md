# Billing System Implementation Documentation

## Overview

This document describes the real-time billing and metering system implementation that tracks usage and automatically deducts balances as campaigns run or manual dials are made.

## System Architecture

### Core Components

1. **BillingService** (`services/BillingService.js`)
   - Handles balance checks before calls
   - Records usage with automatic balance deduction
   - Manages low balance notifications

2. **Usage Recording System**
   - Tracks all billable activities (campaigns, manual dials, transfers)
   - Automatically calculates costs based on duration
   - Creates balance transactions in real-time

3. **Balance Management**
   - Real-time balance tracking
   - Automatic deductions
   - Balance monitoring and alerts

## Key Features Implemented

### 1. Pre-Call Balance Validation

```javascript
// In BillingService.checkBalance()
async checkBalance(organizationId, estimatedCost = 0.17) {
    const balance = await this.getOrganizationBalance(organizationId);
    
    if (balance <= 0) {
        // Send notification
        await NotificationService.sendBalanceExhaustedNotification(organizationId);
        return { 
            allowed: false, 
            reason: 'BALANCE_EXHAUSTED',
            balance: balance 
        };
    }
    
    if (balance < estimatedCost) {
        return { 
            allowed: false, 
            reason: 'INSUFFICIENT_BALANCE',
            balance: balance,
            required: estimatedCost
        };
    }
    
    // Check for low balance warning
    if (balance <= 10 && balance > 5) {
        await NotificationService.sendLowBalanceWarning(organizationId, balance);
    } else if (balance <= 5) {
        await NotificationService.sendCriticalBalanceAlert(organizationId, balance);
    }
    
    return { allowed: true, balance: balance };
}
```

### 2. Automatic Balance Deduction

```javascript
// In BillingService.recordUsageWithDeduction()
async recordUsageWithDeduction(usageData) {
    // Create usage record
    const usageRecord = await this.createUsageRecord(usageData);
    
    // Automatically deduct from balance
    const costInDollars = usageRecord.total_cost_cents / 100;
    
    const transactionId = await supabase.rpc('create_balance_transaction', {
        p_organization_id: usageData.organization_id,
        p_transaction_type: 'debit',
        p_amount: -costInDollars,
        p_currency: 'USD',
        p_description: `${usageData.usage_type} - ${usageData.duration_seconds}s`,
        p_reference_type: 'usage_record',
        p_reference_id: usageRecord.id,
        p_metadata: {
            usage_record_id: usageRecord.id,
            duration_seconds: usageData.duration_seconds,
            usage_type: usageData.usage_type
        }
    });
    
    // Check new balance for alerts
    const newBalance = await this.getOrganizationBalance(usageData.organization_id);
    await this.checkBalanceAlerts(usageData.organization_id, newBalance);
    
    return { usageRecord, transactionId, newBalance };
}
```

### 3. Integration Points

#### Campaign Calls (autodialer.js)
```javascript
// Before starting a call
const balanceCheck = await BillingService.checkBalance(
    campaign.organization_id,
    0.17 // Minimum 1 minute cost
);

if (!balanceCheck.allowed) {
    logger.warn(`Call blocked due to ${balanceCheck.reason}`, {
        organizationId: campaign.organization_id,
        balance: balanceCheck.balance
    });
    return; // Skip this call
}

// After call completes
await BillingService.recordUsageWithDeduction({
    organization_id: campaign.organization_id,
    usage_type: 'campaign_call',
    call_id: callResult.callId,
    started_at: callResult.startTime,
    ended_at: callResult.endTime,
    duration_seconds: callResult.duration,
    metadata: {
        campaign_id: campaign.id,
        lead_id: lead.id,
        disposition: callResult.disposition
    }
});
```

#### Manual Dials (dids.js)
```javascript
// In handleManualDial()
router.post('/manual-dial', authenticateToken, async (req, res) => {
    // ... existing validation ...
    
    // Check balance before dialing
    const balanceCheck = await BillingService.checkBalance(
        req.user.organization_id,
        0.17
    );
    
    if (!balanceCheck.allowed) {
        return res.status(402).json({
            error: 'Insufficient balance',
            reason: balanceCheck.reason,
            balance: balanceCheck.balance,
            required: balanceCheck.required
        });
    }
    
    // ... proceed with dial ...
});

// In call status webhook
if (callStatus === 'completed') {
    await BillingService.recordUsageWithDeduction({
        organization_id: call.organization_id,
        usage_type: 'manual_dial',
        call_id: callSid,
        started_at: call.startTime,
        ended_at: new Date(),
        duration_seconds: duration,
        metadata: {
            from_number: call.from,
            to_number: call.to
        }
    });
}
```

## Database Schema

### Usage Records Table
```sql
CREATE TABLE usage_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    usage_type VARCHAR(50) NOT NULL,
    description TEXT,
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ NOT NULL,
    duration_seconds INTEGER NOT NULL,
    billable_duration_seconds INTEGER NOT NULL,
    unit_price_cents INTEGER NOT NULL,
    quantity DECIMAL(10,4) NOT NULL,
    total_cost_cents INTEGER NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_usage_records_org_created ON usage_records(organization_id, created_at DESC);
```

### Balance Transactions Table
```sql
CREATE TABLE balance_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('credit', 'debit')),
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    balance_after DECIMAL(10,2) NOT NULL,
    description TEXT,
    reference_type VARCHAR(50),
    reference_id UUID,
    processed_by UUID REFERENCES users(id),
    stripe_payment_intent_id VARCHAR(255),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_balance_transactions_org ON balance_transactions(organization_id, created_at DESC);
```

### RPC Functions
```sql
-- Get current balance
CREATE OR REPLACE FUNCTION get_organization_balance(p_organization_id UUID)
RETURNS DECIMAL AS $$
BEGIN
    RETURN COALESCE(
        (SELECT balance_after 
         FROM balance_transactions 
         WHERE organization_id = p_organization_id 
         ORDER BY created_at DESC 
         LIMIT 1),
        0
    );
END;
$$ LANGUAGE plpgsql;

-- Create balance transaction with automatic balance calculation
CREATE OR REPLACE FUNCTION create_balance_transaction(
    p_organization_id UUID,
    p_transaction_type VARCHAR,
    p_amount DECIMAL,
    p_currency VARCHAR DEFAULT 'USD',
    p_description TEXT DEFAULT NULL,
    p_reference_type VARCHAR DEFAULT NULL,
    p_reference_id UUID DEFAULT NULL,
    p_processed_by UUID DEFAULT NULL,
    p_stripe_payment_intent_id VARCHAR DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
    v_current_balance DECIMAL;
    v_new_balance DECIMAL;
    v_transaction_id UUID;
BEGIN
    -- Get current balance
    v_current_balance := get_organization_balance(p_organization_id);
    
    -- Calculate new balance
    v_new_balance := v_current_balance + p_amount;
    
    -- Prevent negative balance
    IF v_new_balance < 0 THEN
        v_new_balance := 0;
    END IF;
    
    -- Insert transaction
    INSERT INTO balance_transactions (
        organization_id,
        transaction_type,
        amount,
        currency,
        balance_after,
        description,
        reference_type,
        reference_id,
        processed_by,
        stripe_payment_intent_id,
        metadata
    ) VALUES (
        p_organization_id,
        p_transaction_type,
        p_amount,
        p_currency,
        v_new_balance,
        p_description,
        p_reference_type,
        p_reference_id,
        p_processed_by,
        p_stripe_payment_intent_id,
        p_metadata
    ) RETURNING id INTO v_transaction_id;
    
    -- Update organization balance cache
    UPDATE organizations 
    SET balance = v_new_balance,
        updated_at = NOW()
    WHERE id = p_organization_id;
    
    RETURN v_transaction_id;
END;
$$ LANGUAGE plpgsql;
```

## API Endpoints

### Balance Management
```javascript
// Get current balance
GET /api/v1/billing/balance/:organizationId
Response: {
    balance: 125.50,
    currency: "USD",
    estimatedCallsRemaining: 737,
    lastUpdated: "2025-01-26T20:30:00Z"
}

// Get usage summary
GET /api/v1/billing/usage/:organizationId?startDate=2025-01-01&endDate=2025-01-31
Response: {
    totalMinutes: 342.5,
    totalCalls: 127,
    totalCostDollars: 58.23,
    avgDurationMinutes: 2.7,
    byUsageType: {
        campaign_call: {
            totalMinutes: 280,
            totalCalls: 100,
            totalCostDollars: 47.60
        },
        manual_dial: {
            totalMinutes: 62.5,
            totalCalls: 27,
            totalCostDollars: 10.63
        }
    }
}

// Get transactions
GET /api/v1/billing/transactions/:organizationId?page=1&limit=50
Response: {
    transactions: [...],
    total: 250,
    page: 1,
    limit: 50
}
```

## Monitoring and Alerts

### Balance Alert Thresholds
- **Low Balance Warning**: $10.00 (approx. 58 minutes)
- **Critical Balance Alert**: $5.00 (approx. 29 minutes)
- **Balance Exhausted**: $0.00

### Alert Channels
1. **In-app notifications** - Real-time via WebSocket
2. **Email notifications** - For critical alerts
3. **SMS alerts** - Optional for balance exhausted

### Monitoring Dashboard Queries
```sql
-- Organizations with low balance
SELECT 
    o.id,
    o.name,
    o.balance,
    COUNT(DISTINCT c.id) as active_campaigns,
    MAX(ut.created_at) as last_activity
FROM organizations o
LEFT JOIN campaigns c ON c.organization_id = o.id AND c.status = 'active'
LEFT JOIN usage_records ut ON ut.organization_id = o.id
WHERE o.is_active = true
  AND o.balance <= 10
GROUP BY o.id, o.name, o.balance
ORDER BY o.balance ASC;

-- Daily usage trends
SELECT 
    DATE(created_at) as date,
    organization_id,
    SUM(total_cost_cents) / 100.0 as daily_cost,
    SUM(duration_seconds) / 60.0 as daily_minutes,
    COUNT(*) as call_count
FROM usage_records
WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY DATE(created_at), organization_id
ORDER BY date DESC, daily_cost DESC;
```

## Testing

### Test Balance Deduction
```javascript
// Test script: test-billing-flow.js
async function testBillingFlow() {
    const testOrgId = 'test-org-id';
    
    // 1. Check initial balance
    const initialBalance = await BillingService.getOrganizationBalance(testOrgId);
    console.log('Initial balance:', initialBalance);
    
    // 2. Record test usage
    const result = await BillingService.recordUsageWithDeduction({
        organization_id: testOrgId,
        usage_type: 'test_call',
        started_at: new Date(),
        ended_at: new Date(Date.now() + 120000), // 2 minutes
        duration_seconds: 120,
        metadata: { test: true }
    });
    
    console.log('Usage recorded:', result.usageRecord);
    console.log('New balance:', result.newBalance);
    console.log('Balance change:', initialBalance - result.newBalance);
}
```

## Troubleshooting

### Common Issues

1. **Balance Not Updating**
   - Check if balance_transactions table has records
   - Verify RPC function permissions
   - Check for database transaction rollbacks

2. **Calls Not Being Billed**
   - Verify webhook endpoints are receiving call status updates
   - Check usage_records table for missing entries
   - Review application logs for billing errors

3. **Incorrect Billing Amounts**
   - Verify duration calculation (billable minimum is 60 seconds)
   - Check unit_price_cents value (should be 17 for $0.17/min)
   - Ensure quantity calculation is correct (duration_seconds / 60)

## Future Enhancements

1. **Prepaid Credits System**
   - Purchase call credits in bulk
   - Discount tiers for volume purchases

2. **Usage Limits**
   - Daily/monthly spending caps
   - Per-campaign budget limits

3. **Advanced Analytics**
   - Cost per successful call
   - ROI tracking by campaign
   - Predictive balance alerts

4. **Billing Integrations**
   - Stripe auto-recharge
   - Invoice generation
   - Usage reports export

## Summary

The billing system now provides:
- ✅ Real-time balance tracking
- ✅ Automatic balance deduction on call completion
- ✅ Pre-call balance validation
- ✅ Low balance notifications
- ✅ Comprehensive usage tracking
- ✅ Transaction history
- ✅ Frontend monitoring capabilities

This ensures organizations can only make calls when they have sufficient balance, and all usage is properly tracked and billed.