# Frontend Billing Endpoint Update Instructions

## Objective
Update the frontend billing integration to use the new, more intuitive endpoint names that were just implemented on the backend.

## Required Changes

### 1. Update Endpoint URLs

**OLD ENDPOINTS (Remove these):**
```javascript
// ❌ OLD - Remove these endpoint calls
GET /api/v1/billing/organizations/{org_id}/call-based-costs
GET /api/v1/billing/organizations/{org_id}/call-based-pricing
GET /api/v1/billing/organizations/{org_id}/call-based-summary
```

**NEW ENDPOINTS (Use these instead):**
```javascript
// ✅ NEW - Use these cleaner endpoint names
GET /api/v1/billing/organizations/{org_id}/usage
GET /api/v1/billing/organizations/{org_id}/pricing
GET /api/v1/billing/organizations/{org_id}/usage-summary
```

### 2. Specific Code Changes Required

#### Change 1: Usage and Costs Endpoint
**Find and replace:**
```javascript
// OLD
fetch(`/api/v1/billing/organizations/${orgId}/call-based-costs`)

// NEW
fetch(`/api/v1/billing/organizations/${orgId}/usage`)
```

#### Change 2: Pricing Information Endpoint
**Find and replace:**
```javascript
// OLD
fetch(`/api/v1/billing/organizations/${orgId}/call-based-pricing`)

// NEW
fetch(`/api/v1/billing/organizations/${orgId}/pricing`)
```

#### Change 3: Usage Summary Endpoint (if used)
**Find and replace:**
```javascript
// OLD
fetch(`/api/v1/billing/organizations/${orgId}/call-based-summary`)

// NEW
fetch(`/api/v1/billing/organizations/${orgId}/usage-summary`)
```

### 3. Update Variable Names and Comments

**Update any variable names or comments that reference the old endpoints:**

```javascript
// OLD variable names
const callBasedCosts = ...
const callBasedPricing = ...

// NEW variable names
const currentUsage = ...
const pricingInfo = ...
```

```javascript
// OLD comments
// Fetch call-based costs from backend
// Get call-based pricing information

// NEW comments  
// Fetch current usage and costs from backend
// Get pricing information
```

### 4. Update Error Messages

**Update any error messages that reference the old endpoint names:**

```javascript
// OLD
console.error('Failed to fetch call-based costs:', error);
setError('Unable to load call-based pricing');

// NEW
console.error('Failed to fetch usage data:', error);
setError('Unable to load pricing information');
```

## Implementation Steps

1. **Search your codebase** for these old endpoint patterns:
   - `call-based-costs`
   - `call-based-pricing` 
   - `call-based-summary`

2. **Replace each occurrence** with the new endpoint names:
   - `usage`
   - `pricing`
   - `usage-summary`

3. **Update related variable names** and comments for consistency

4. **Test the changes** to ensure all API calls work with the new endpoints

5. **Verify error handling** still works properly with updated error messages

## Expected Results

After implementing these changes:
- All billing API calls will use cleaner, more intuitive endpoint names
- The functionality remains exactly the same
- Error messages will be more user-friendly
- Code will be more maintainable and easier to understand

## Notes

- The response data structure remains identical - only the endpoint URLs have changed
- All authentication and headers remain the same
- This is purely a cosmetic improvement to make the API more intuitive
- No changes to the UI or user experience are required