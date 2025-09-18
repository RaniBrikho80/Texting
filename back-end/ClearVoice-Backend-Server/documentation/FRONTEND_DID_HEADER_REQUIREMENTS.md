# Frontend DID Provisioning API Header Requirements

## Issue
The DID provisioning API endpoints require the `X-Organization-ID` header to be sent with all requests for proper multi-tenant operation. Currently, the frontend is not sending this header, causing 400 errors.

## Required Header
All DID provisioning API requests must include:
```
X-Organization-ID: <organization-uuid>
```

## Affected API Endpoints
All endpoints under `/api/v1/dids/` and `/api/v1/billing/` require this header:

### DID Management Endpoints
- `GET /api/v1/dids/list/:organization_id` - List organization DIDs
- `POST /api/v1/dids/search-enhanced` - Search available numbers
- `POST /api/v1/dids/purchase-enhanced` - Purchase a DID
- `DELETE /api/v1/dids/release-enhanced` - Release a DID
- `GET /api/v1/dids/usage/:organization_id` - Get usage records
- `GET /api/v1/dids/quotas/:organization_id` - Get quotas

### Billing Endpoints
- `GET /api/v1/billing/balance/:organization_id` - Get balance
- `POST /api/v1/billing/transactions` - Create transaction
- `GET /api/v1/billing/transactions/:organization_id` - List transactions

## Implementation Instructions

### 1. Update API Client Configuration
Add the organization ID header to all DID/billing API calls:

```javascript
// Example with fetch
const response = await fetch('/api/v1/dids/search-enhanced', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${authToken}`,
    'X-Organization-ID': organizationId  // ADD THIS HEADER
  },
  body: JSON.stringify(searchParams)
});

// Example with axios
const response = await axios.post('/api/v1/dids/search-enhanced', searchParams, {
  headers: {
    'Authorization': `Bearer ${authToken}`,
    'X-Organization-ID': organizationId  // ADD THIS HEADER
  }
});
```

### 2. Get Organization ID
The organization ID should be available from:
- User context/state management
- URL parameters (if organization is in the route)
- Selected organization in the UI

### 3. Error Handling
Handle the specific error case:
```javascript
if (response.status === 400 && response.data?.error?.includes('X-Organization-ID')) {
  // Handle missing organization ID header error
  console.error('Organization ID header is required for this request');
  // Redirect to organization selection or show error
}
```

### 4. Global API Configuration
Consider setting up a global API interceptor to automatically add this header:

```javascript
// Axios interceptor example
axios.interceptors.request.use((config) => {
  const organizationId = getCurrentOrganizationId(); // Your method to get org ID
  if (organizationId && (config.url.includes('/api/v1/dids/') || config.url.includes('/api/v1/billing/'))) {
    config.headers['X-Organization-ID'] = organizationId;
  }
  return config;
});
```

## Current Error
The backend is logging:
```
Missing X-Organization-ID header for required route: GET /api/v1/dids/list/557ae7df-4d6a-44c8-b69b-abcff23a2a88
```

This means the frontend needs to add the header to the request for the organization ID `557ae7df-4d6a-44c8-b69b-abcff23a2a88`.

## Priority
**HIGH** - This is blocking all DID provisioning functionality. The API endpoints are working correctly but require this header for security and multi-tenant data isolation.

## Testing
After implementing, verify that:
1. All DID API calls include the `X-Organization-ID` header
2. The header value matches the organization being managed
3. No more "Missing X-Organization-ID header" errors in the console
4. DID listing, searching, and purchasing work correctly