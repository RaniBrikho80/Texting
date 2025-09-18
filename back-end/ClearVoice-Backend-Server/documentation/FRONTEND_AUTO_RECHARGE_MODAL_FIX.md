# AutoRechargeModal Frontend Fix

## Problem
The AutoRechargeModal component is getting a "Cannot read properties of undefined (reading 'toString')" error because it's trying to access `currentSettings.threshold` and `currentSettings.amount`, but the backend returns the auto-recharge configuration in a nested structure.

## Backend Response Structure
```json
{
  "success": true,
  "config": {
    "enabled": false,
    "threshold": 10.00,
    "amount": 50.00,
    "payment_method_id": null,
    "last_recharge_at": null
  }
}
```

## Frontend Fix
The frontend component needs to be updated to handle the nested response structure and add proper null/undefined checks.

## Updated AutoRechargeModal Component

Replace the `useEffect` hook in the AutoRechargeModal component:

```typescript
useEffect(() => {
  if (currentSettings) {
    // Handle nested response structure from backend
    const config = currentSettings.config || currentSettings;
    
    setEnabled(config.enabled || false);
    setThreshold((config.threshold || 10).toString());
    setAmount((config.amount || 50).toString());
  }
}, [currentSettings]);
```

## Alternative Fix (Recommended)
Update the parent component that fetches the auto-recharge configuration to extract the config from the response:

```typescript
// In the parent component that calls the API
const fetchAutoRechargeConfig = async () => {
  try {
    const response = await fetch(`/api/v1/billing/auto-recharge/${organizationId}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId
      }
    });
    
    if (response.ok) {
      const data = await response.json();
      // Extract the config from the nested response
      setAutoRechargeSettings(data.config);
    }
  } catch (error) {
    console.error('Error fetching auto-recharge config:', error);
  }
};
```

## Root Cause
The issue occurs because:
1. Backend returns: `{ success: true, config: { threshold: 10, amount: 50 } }`
2. Frontend expects: `{ threshold: 10, amount: 50 }`
3. When frontend tries to access `currentSettings.threshold`, it's actually trying to access `{ success: true, config: {...} }.threshold` which is `undefined`
4. Calling `.toString()` on `undefined` throws the error

## Quick Fix for AutoRechargeModal
Add null checks and handle the nested structure:

```typescript
useEffect(() => {
  if (currentSettings) {
    // Handle both direct config and nested response
    const config = currentSettings.config || currentSettings;
    
    setEnabled(config?.enabled || false);
    setThreshold((config?.threshold || 10).toString());
    setAmount((config?.amount || 50).toString());
  }
}, [currentSettings]);
```

This fix will work regardless of whether the parent component passes the full response or just the config object.