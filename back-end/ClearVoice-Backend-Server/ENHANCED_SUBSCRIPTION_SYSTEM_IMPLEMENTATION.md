# Enhanced Subscription System Implementation

## Overview

This implementation provides a complete subscription system with Stripe integration, organization creation, and industry templates. It replaces the existing subscription endpoint with proper Stripe recurring billing and enhanced onboarding flow.

## 🚀 What's Implemented

### 1. **Enhanced Subscription Service** 
- **File**: `src/domains/billing/services/EnhancedSubscriptionService.js`
- **Features**:
  - Stripe recurring subscription creation
  - Webhook handling for subscription lifecycle events
  - Call usage tracking and limits enforcement
  - Organization-level billing

### 2. **Enhanced Onboarding Service**
- **File**: `src/domains/onboarding/services/EnhancedOnboardingService.js`
- **Features**:
  - Complete onboarding flow: payment → organization creation
  - Automatic industry template application
  - User becomes organization admin automatically
  - Payment methods attached to organization level

### 3. **Updated Database Schema**
- **File**: `migrations/028_update_subscription_plans_stripe_integration.sql`
- **Updates**:
  - Maps subscription plans to Stripe price IDs
  - Updates plan names (AI Receptionist, Outbound Campaigns)
  - Disables Custom Agents plans (coming in future update)
  - Adds metadata for features and call limits

### 4. **Enhanced API Routes**
- **Subscription Routes**: `src/domains/billing/routes/enhanced-subscription-routes.js`
- **Onboarding Routes**: `src/domains/onboarding/routes/enhanced-onboarding-routes.js`

## 📊 Stripe Integration Mapping

### AI Receptionist Plans
- **Starter**: `price_1RcBNyC4Buinh5Qd7MmzChCs` - $99/month, 50 calls
- **Basic**: `price_1S18OfC4Buinh5QdECFYDIpZ` - $299/month, 200 calls  
- **Professional**: `price_1S18PnC4Buinh5QdybhK6Dwe` - $899/month, 600 calls
- **Enterprise**: Custom pricing, unlimited calls

### Outbound Campaigns Plans
- **Starter**: `price_1S18VWC4Buinh5QdbVzu84PA` - $249/month, 1,000 calls
- **Basic**: `price_1S18XIC4Buinh5QdYdhycua1` - $799/month, 3,000 calls
- **Professional**: `price_1S18YhC4Buinh5QdwNbQYjI3` - $1,599/month, 8,000 calls
- **Enterprise**: Custom pricing, unlimited calls

### Custom Agents Plans
- **Status**: Disabled (all tiers marked as "Coming Soon")
- **Future**: Will be enabled in future updates

## 🔧 Implementation Steps

### 1. Run Database Migration
```sql
-- Execute the migration file
-- migrations/028_update_subscription_plans_stripe_integration.sql
```

### 2. Update Environment Variables
Ensure you have the Stripe sandbox keys:
```env
STRIPE_SECRET_KEY=sk_test_51RbRmKC4Buinh5QdFC0zvAhCuN2HAknfgkwTT6P0yvRTQuotjxsRTWqQLXN0GY7n2qXHhvj8cNhh7COZ7sAUjdC000uNJHYHiW
STRIPE_PUBLISHABLE_KEY=pk_test_51RbRmKC4Buinh5QdaYQDuJRLDiJj3aPeGhCYHYagOQfpMoDDTgWVx0QmSpM8hcqVrwKd2yCi3P2JUkWjoHWpGW4N004l2Qtxtj
STRIPE_WEBHOOK_SECRET=your_webhook_secret_here
```

### 3. Update Route Imports
Add the new routes to your main router:

```javascript
// In your main index.js or routes file
import enhancedSubscriptionRoutes from './src/domains/billing/routes/enhanced-subscription-routes.js';
import enhancedOnboardingRoutes from './src/domains/onboarding/routes/enhanced-onboarding-routes.js';

// Mount the routes
app.use('/api/v1/subscriptions', enhancedSubscriptionRoutes);
app.use('/api/v1/onboarding', enhancedOnboardingRoutes);
```

## 🧪 Testing Instructions

### 1. **Test Subscription Plan Retrieval**
```bash
curl -X GET "http://localhost:3000/api/v1/subscriptions/plans" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Expected Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "plan-id",
      "name": "AI Receptionist Starter",
      "service_type": "receptionist",
      "monthly_price_cents": 9900,
      "monthly_calls_included": 50,
      "stripe_price_id": "price_1RcBNyC4Buinh5Qd7MmzChCs"
    }
  ]
}
```

### 2. **Test Complete Onboarding Flow**
```bash
curl -X POST "http://localhost:3000/api/v1/onboarding/complete-flow" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "plan_id": "PLAN_UUID_HERE",
    "organization_data": {
      "name": "Test Company",
      "type": "business",
      "industry": "real_estate",
      "description": "A test real estate company"
    }
  }'
```

**Expected Response (if payment requires action):**
```json
{
  "success": true,
  "data": {
    "step": "payment_action_required",
    "client_secret": "pi_xxx_secret_xxx",
    "next_step": "complete_organization_setup"
  }
}
```

**Expected Response (if payment succeeds immediately):**
```json
{
  "success": true,
  "data": {
    "step": "completed",
    "subscription": { ... },
    "organization": { ... },
    "template_applied": true
  }
}
```

### 3. **Test Stripe Webhooks**
Set up a webhook endpoint in Stripe dashboard pointing to:
```
https://yourdomain.com/api/v1/subscriptions/webhook
```

**Events to listen for:**
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.payment_succeeded`
- `invoice.payment_failed`

### 4. **Test Call Usage Tracking**
```bash
curl -X POST "http://localhost:3000/api/v1/subscriptions/track-usage" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "service_type": "receptionist",
    "call_count": 1
  }'
```

### 5. **Test Call Allowance Check**
```bash
curl -X GET "http://localhost:3000/api/v1/subscriptions/allowance/receptionist" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "hasAllowance": true,
    "remaining": 49,
    "total": 50,
    "used": 1
  }
}
```

## 🎯 Frontend Integration

### Updated Payment Flow
Your frontend should now:

1. **Get available plans**: `GET /api/v1/onboarding/subscription-plans`
2. **Show plan selection** with proper pricing and features
3. **Collect organization details** including industry selection
4. **Submit complete flow**: `POST /api/v1/onboarding/complete-flow`
5. **Handle payment actions** if `requires_action: true`
6. **Complete organization setup** if payment succeeded

### Frontend Updates Needed

1. **Update the existing payment button** to use new endpoint
2. **Add industry selection** during organization creation
3. **Handle 3D Secure authentication** for EU cards
4. **Update plan display** to show new names and features

### Example Frontend Integration

```javascript
// 1. Get available plans
const plans = await fetch('/api/v1/onboarding/subscription-plans');

// 2. Get industry templates
const industries = await fetch('/api/v1/onboarding/industry-templates');

// 3. Complete onboarding flow
const result = await fetch('/api/v1/onboarding/complete-flow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    plan_id: selectedPlanId,
    organization_data: {
      name: 'Company Name',
      type: 'business',
      industry: 'real_estate',
      description: 'Company description'
    }
  })
});

// 4. Handle payment action if required
if (result.data.step === 'payment_action_required') {
  const { error } = await stripe.confirmCardPayment(result.data.client_secret);
  if (!error) {
    // Payment succeeded, user will be redirected to dashboard
  }
}
```

## 🔒 Security Features

1. **Organization-level billing**: Payment methods are attached to organizations, not users
2. **Admin assignment**: User who creates organization automatically becomes admin
3. **Call limits enforcement**: Tracks usage and blocks calls when limits exceeded
4. **Webhook signature verification**: All Stripe webhooks are verified
5. **Proper error handling**: Rollback subscriptions if database operations fail

## 📈 Usage Monitoring

### Call Tracking Integration
Integrate call tracking in your telephony services:

```javascript
import EnhancedSubscriptionService from '../billing/services/EnhancedSubscriptionService.js';

// Before making a call
const allowance = await EnhancedSubscriptionService.checkCallAllowance(userId, 'receptionist');
if (!allowance.hasAllowance) {
  throw new Error('Call limit exceeded');
}

// After successful call
await EnhancedSubscriptionService.trackCallUsage(userId, 'receptionist', 1);
```

## 🚨 Important Notes

### Migration Requirements
1. **Run the migration** before deploying new code
2. **Update environment variables** with Stripe keys
3. **Set up webhook endpoints** in Stripe dashboard
4. **Test with Stripe test cards** before going live

### Breaking Changes
- The `POST /api/v1/subscriptions` endpoint now creates **Stripe subscriptions**, not just database records
- Organization creation is now **coupled with subscription creation**
- Call limits are now **enforced** based on subscription tiers

### Backward Compatibility
- Existing subscription records will continue to work
- Old API endpoints remain functional but deprecated
- Migration script updates existing plans with Stripe integration

## 🎉 Features Added

### ✅ Core Functionality
- [x] Stripe recurring subscription creation
- [x] Organization-level payment methods
- [x] Automatic admin assignment for organization creator
- [x] Industry template application
- [x] Call usage tracking and limits
- [x] Webhook handling for subscription events

### ✅ Enhanced User Experience
- [x] Industry selection during onboarding
- [x] Automatic role assignment based on industry
- [x] Seamless payment to dashboard flow
- [x] Real-time usage monitoring
- [x] Professional plan naming and descriptions

### ✅ Developer Experience
- [x] Comprehensive error handling
- [x] Detailed logging throughout the flow
- [x] Clean separation of concerns
- [x] Extensible architecture for future features
- [x] Complete testing documentation

## 🔄 Next Steps

1. **Run the migration**: Execute the SQL migration file
2. **Update your main router**: Import and mount the new routes
3. **Test the endpoints**: Use the provided curl commands
4. **Update your frontend**: Integrate with the new onboarding flow
5. **Set up Stripe webhooks**: Configure webhook endpoints for production
6. **Monitor usage**: Implement call tracking in your telephony services

This implementation provides a solid foundation for your subscription system that can scale with your business needs. The modular design makes it easy to add new features and plan types in the future.