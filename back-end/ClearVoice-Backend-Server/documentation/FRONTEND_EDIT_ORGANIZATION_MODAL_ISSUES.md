# EditOrganizationModal Code Review - Potential Issues

## Issues Found

### 1. Unsafe Nested Property Access in Subscription Data Setup

**Problem Location**: Lines in `fetchSubscriptionData()` function
```typescript
// UNSAFE - could fail if subscription is null/undefined
if (subscriptionData.subscription.subscription_plan?.id) {
  setSelectedPlan(subscriptionData.subscription.subscription_plan.id);
  setBillingCycle(subscriptionData.subscription.billing_cycle || 'monthly');
}
```

**Issue**: If `subscriptionData.subscription` is null/undefined, accessing `.subscription_plan` will throw an error.

**Fix**:
```typescript
// SAFE - add proper null checks
const subscription = subscriptionData.subscription || subscriptionData;
if (subscription?.subscription_plan?.id) {
  setSelectedPlan(subscription.subscription_plan.id);
  setBillingCycle(subscription.billing_cycle || 'monthly');
}
```

### 2. Unsafe Property Access in JSX Rendering

**Problem Location**: Subscription plan name display
```typescript
// UNSAFE - could fail if subscription_plan is null/undefined
{subscription.subscription_plan.name || subscription.subscription_plan.display_name}
```

**Issue**: If `subscription.subscription_plan` is null/undefined, accessing `.name` will throw an error.

**Fix**:
```typescript
// SAFE - use optional chaining
{subscription.subscription_plan?.name || subscription.subscription_plan?.display_name}
```

### 3. Unsafe Date Property Access

**Problem Location**: Date formatting in JSX
```typescript
// UNSAFE - could fail if date fields are null/undefined
{new Date(subscription.current_period_start).toLocaleDateString()}
{new Date(subscription.current_period_end).toLocaleDateString()}
{new Date(subscription.next_billing_date).toLocaleDateString()}
```

**Issue**: If date fields are null/undefined, `new Date(null)` creates invalid dates.

**Fix**:
```typescript
// SAFE - add null checks and fallbacks
{subscription.current_period_start ? new Date(subscription.current_period_start).toLocaleDateString() : 'N/A'}
{subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString() : 'N/A'}
{subscription.next_billing_date ? new Date(subscription.next_billing_date).toLocaleDateString() : 'N/A'}
```

### 4. Unsafe Usage Data Access

**Problem Location**: Usage data rendering
```typescript
// UNSAFE - could fail if current_period is null/undefined
{(usageData.current_period.leads_used || 0).toLocaleString()}
{(usageData.current_period.leads_allocated || 0).toLocaleString()}
```

**Issue**: If `usageData.current_period` is null/undefined, accessing properties will throw an error.

**Fix**:
```typescript
// SAFE - use optional chaining
{(usageData.current_period?.leads_used || 0).toLocaleString()}
{(usageData.current_period?.leads_allocated || 0).toLocaleString()}
```

### 5. Unsafe Progress Bar Calculation

**Problem Location**: Progress bar width calculation
```typescript
// UNSAFE - could fail if current_period is null/undefined
width: `${Math.min(
  usageData.current_period.leads_allocated ? 
  (usageData.current_period.leads_used / usageData.current_period.leads_allocated) * 100 : 0, 
  100
)}%`
```

**Issue**: Accessing properties on potentially null `current_period`.

**Fix**:
```typescript
// SAFE - use optional chaining
width: `${Math.min(
  usageData.current_period?.leads_allocated ? 
  ((usageData.current_period?.leads_used || 0) / usageData.current_period.leads_allocated) * 100 : 0, 
  100
)}%`
```

### 6. Unsafe Additional Costs Access

**Problem Location**: Additional costs rendering
```typescript
// UNSAFE - could fail if current_period is null/undefined
{formatCurrency(usageData.current_period.additional_campaigns_cost || 0)}
{formatCurrency(usageData.overage_cost || 0)}
```

**Issue**: First line accesses `current_period` without null check.

**Fix**:
```typescript
// SAFE - use optional chaining
{formatCurrency(usageData.current_period?.additional_campaigns_cost || 0)}
{formatCurrency(usageData.overage_cost || 0)}
```

## Comprehensive Fix Summary

The main pattern of issues is similar to the AutoRechargeModal problem:
1. **Nested property access without proper null checks**
2. **Assuming backend response structure without validation**
3. **Missing optional chaining operators**

## Recommended Fixes

### 1. Update fetchSubscriptionData function:
```typescript
// Handle different response formats safely
const subscription = subscriptionData.subscription || subscriptionData;
setSubscription(subscription);

// Set initial selected plan if subscription exists - SAFE VERSION
if (subscription?.subscription_plan?.id) {
  setSelectedPlan(subscription.subscription_plan.id);
  setBillingCycle(subscription.billing_cycle || 'monthly');
}
```

### 2. Add safety checks in JSX rendering:
```typescript
// Safe subscription plan name
{subscription?.subscription_plan?.name || subscription?.subscription_plan?.display_name || 'Unknown Plan'}

// Safe date formatting
{subscription?.current_period_start ? new Date(subscription.current_period_start).toLocaleDateString() : 'N/A'}

// Safe usage data access
{(usageData?.current_period?.leads_used || 0).toLocaleString()}
```

### 3. Add conditional rendering guards:
```typescript
{/* Only render usage section if data exists */}
{usageData?.current_period && (
  <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
    {/* Usage content */}
  </div>
)}
```

## Root Cause
The same issue as AutoRechargeModal: **assuming backend response structure without proper null/undefined checks**. The backend might return different structures or null values that the frontend doesn't handle gracefully.

## Prevention Strategy
1. Always use optional chaining (`?.`) for nested property access
2. Provide fallback values for all displayed data
3. Add conditional rendering for optional sections
4. Validate response structure before setting state