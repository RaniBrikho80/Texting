# Usage-Based Billing System

## Overview

The ClearVoice.AI platform has been migrated from a subscription-based billing model to a usage-based billing system. This new system charges customers based on their actual usage of Ultravox AI calls and Twilio telephony services.

## Pricing Structure

### Ultravox AI Calls
- **Rate**: $0.15 per minute
- **Minimum Billing**: 1 minute (calls under 1 minute are rounded up to 1 minute)
- **Billing Method**: Per-second accuracy, rounded up to the nearest minute

### Twilio Telephony
- **Rate**: $0.02 per minute
- **Minimum Billing**: Per-second accuracy
- **Billing Method**: Exact duration billing

### Cost Calculation Example
For a 45-second call:
- **Ultravox**: 45 seconds → rounded up to 60 seconds = $0.15
- **Twilio**: 45 seconds = $0.015
- **Total**: $0.165

For a 90-second call:
- **Ultravox**: 90 seconds = $0.225
- **Twilio**: 90 seconds = $0.03
- **Total**: $0.255

## Database Schema

### Core Tables

#### `usage_records`
Tracks all billable usage events:
- `organization_id`: Which organization incurred the usage
- `call_id`: Reference to the call record (if applicable)
- `usage_type`: 'ultravox_call', 'twilio_call', etc.
- `duration_seconds`: Actual call duration
- `billable_duration_seconds`: Duration used for billing (with minimums applied)
- `unit_price_cents`: Price per unit (minute)
- `quantity`: Billable minutes
- `total_cost_cents`: Final cost in cents

#### `billing_periods`
Monthly billing cycles:
- `organization_id`: Organization
- `period_start`/`period_end`: Billing period dates
- `total_usage_cost_cents`: Total cost for the period
- `total_ultravox_minutes`: Total Ultravox usage
- `total_twilio_minutes`: Total Twilio usage
- `total_calls`: Total number of calls

#### `organization_billing_settings`
Billing preferences per organization:
- `billing_cycle`: 'monthly', 'weekly', 'daily'
- `billing_threshold_cents`: Auto-bill threshold
- `usage_alert_threshold_cents`: Alert threshold
- `billing_email`: Contact for billing

#### `pricing_rules`
Flexible pricing configuration:
- `usage_type`: Type of usage
- `base_price_cents`: Price per unit
- `minimum_billable_units`: Minimum billing (e.g., 1 minute for Ultravox)

## API Endpoints

### Usage Summary
```
GET /api/v1/usage-billing/organizations/{org_id}/summary
```
Returns current month usage summary with costs breakdown.

### Current Costs
```
GET /api/v1/usage-billing/organizations/{org_id}/current-costs
```
Real-time current month costs with detailed breakdown.

### Usage Records
```
GET /api/v1/usage-billing/organizations/{org_id}/usage-records
```
Detailed usage records with filtering options.

### Billing Settings
```
GET/PUT /api/v1/usage-billing/organizations/{org_id}/settings
```
Manage billing preferences and thresholds.

### Pricing Rules
```
GET /api/v1/usage-billing/pricing-rules
```
Current pricing structure.

## Usage Tracking Integration

### Automatic Tracking

#### Ultravox Calls
Usage is automatically recorded when Ultravox calls end via the webhook:
```javascript
// In /api/v1/webhooks/ultravox/call-ended
await usageBillingService.recordUltravoxUsage({
    organizationId: organization_id,
    callId: callRecordId,
    startedAt: details.created,
    endedAt: details.ended,
    durationSeconds: callLengthSeconds,
    ultravoxCallId: callId
});
```

#### Twilio Calls
Usage is automatically recorded when Twilio calls complete via the status webhook:
```javascript
// In /api/v1/call-status
await usageBillingService.recordTwilioUsage({
    organizationId: organization_id,
    callId: call.id,
    startedAt: call.created_at,
    endedAt: callData.ended_at,
    durationSeconds: parseInt(CallDuration),
    twilioCallSid: CallSid,
    direction: call.direction
});
```

## Frontend Integration

### Replace Subscription Components

The frontend needs to be updated to show usage-based billing instead of subscription plans:

#### Current Month Usage Display
```javascript
// Replace subscription plan display with usage summary
const response = await fetch(`/api/v1/usage-billing/organizations/${orgId}/current-costs`);
const { data: costs } = await response.json();

// Display:
// - Total cost this month: $costs.total_cost_dollars
// - Ultravox minutes: costs.usage_breakdown.ultravox.minutes
// - Twilio minutes: costs.usage_breakdown.twilio.minutes
// - Average cost per call: $costs.average_cost_per_call_cents / 100
```

#### Usage History
```javascript
// Show detailed usage records
const response = await fetch(`/api/v1/usage-billing/organizations/${orgId}/usage-records`);
const { data: records } = await response.json();

// Display table of usage records with:
// - Date/time
// - Usage type (Ultravox/Twilio)
// - Duration
// - Cost
```

#### Billing Settings
```javascript
// Allow users to configure billing preferences
const settings = {
    billing_threshold_cents: 10000, // $100
    usage_alert_threshold_cents: 5000, // $50
    billing_email: 'billing@company.com'
};

await fetch(`/api/v1/usage-billing/organizations/${orgId}/settings`, {
    method: 'PUT',
    body: JSON.stringify(settings)
});
```

## Migration from Subscription System

### Database Migration
The migration script `20250623_001_create_usage_billing_system.sql` creates all necessary tables and:
1. Creates default pricing rules for Ultravox ($0.15/min) and Twilio ($0.02/min)
2. Creates billing settings for existing organizations
3. Creates current billing periods for all organizations

### Removing Subscription Dependencies
1. **Frontend**: Replace subscription plan displays with usage summaries
2. **Backend**: Remove subscription validation from call initiation
3. **Billing**: Replace monthly subscription charges with usage-based billing

### Data Preservation
- Existing call records remain unchanged
- Historical subscription data is preserved for reference
- New usage tracking starts from the migration date

## Cost Management Features

### Billing Thresholds
Organizations can set automatic billing thresholds:
- When usage exceeds the threshold, automatic billing is triggered
- Prevents surprise large bills at month-end

### Usage Alerts
Configurable alerts when usage approaches thresholds:
- Email notifications at 50%, 75%, 90% of threshold
- Real-time usage monitoring in dashboard

### Cost Optimization
- Real-time cost tracking per call
- Usage analytics to identify optimization opportunities
- Detailed breakdown of Ultravox vs Twilio costs

## Benefits of Usage-Based Billing

### For Customers
1. **Pay for what you use**: No fixed monthly fees
2. **Scalability**: Costs scale with business growth
3. **Transparency**: Clear per-minute pricing
4. **Flexibility**: No commitment to specific usage levels

### For ClearVoice.AI
1. **Margin Control**: 3x markup over actual costs (Ultravox + Twilio)
2. **Revenue Growth**: Revenue scales with customer usage
3. **Competitive Pricing**: More attractive than fixed plans for small users
4. **Cost Transparency**: Direct correlation between costs and revenue

## Monitoring and Analytics

### Real-Time Dashboards
- Current month usage and costs
- Daily/weekly usage trends
- Cost per call analytics
- Usage by call type (campaign vs manual)

### Billing Reports
- Monthly usage summaries
- Detailed usage records export
- Cost analysis and trends
- Customer usage patterns

## Implementation Status

### ✅ Completed
- [x] Database schema created
- [x] UsageBillingService implemented
- [x] API endpoints created
- [x] Ultravox usage tracking integrated
- [x] Twilio usage tracking integrated
- [x] Pricing rules configured

### 🔄 In Progress
- [ ] Frontend billing component updates
- [ ] Usage dashboard implementation
- [ ] Billing threshold automation
- [ ] Email notification system

### 📋 Planned
- [ ] Invoice generation
- [ ] Payment processing integration
- [ ] Advanced analytics dashboard
- [ ] Cost optimization recommendations

## Testing

### Manual Testing
```bash
# Test usage recording
curl -X POST http://localhost:6000/api/v1/usage-billing/record-usage \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "organizationId": "org-id",
    "usageType": "ultravox_call",
    "startedAt": "2025-06-23T12:00:00Z",
    "durationSeconds": 45
  }'

# Check current costs
curl http://localhost:6000/api/v1/usage-billing/organizations/org-id/current-costs \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### Automated Testing
- Unit tests for UsageBillingService
- Integration tests for usage tracking
- End-to-end tests for billing workflows

## Support and Troubleshooting

### Common Issues
1. **Missing usage records**: Check webhook delivery and error logs
2. **Incorrect billing**: Verify pricing rules and calculation logic
3. **Duplicate charges**: Check for duplicate webhook processing

### Monitoring
- Usage recording success rates
- Billing calculation accuracy
- API endpoint performance
- Customer usage patterns

### Logging
All usage events are logged with:
- Organization ID
- Call details
- Usage amounts
- Billing calculations
- Error conditions