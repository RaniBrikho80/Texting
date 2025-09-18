# DID Management Frontend Implementation

## Overview
Create a "Phone Numbers" tab between "Leads" and "Reports" in the admin panel for DID (phone number) management with billing integration.

## Key Features Required
1. **DID List Table** - Show phone numbers, area codes, costs, with search/filter
2. **Search & Purchase Modal** - Find and buy new phone numbers
3. **Billing Dashboard** - Balance, transactions, auto-recharge settings
4. **Coverage Analysis** - Show missing area codes, suggest purchases

## API Endpoints Available

### DID Management
```
GET /api/v1/dids/list/:organization_id
POST /api/v1/dids/search-enhanced
POST /api/v1/dids/purchase-enhanced
DELETE /api/v1/dids/release-enhanced/:did_id
GET /api/v1/dids/coverage/:organization_id
```

### Billing Management
```
GET /api/v1/billing/balance/:organization_id
POST /api/v1/billing/add-funds
GET /api/v1/billing/transactions/:organization_id
GET /api/v1/billing/usage-summary/:organization_id
POST /api/v1/billing/auto-recharge/configure
POST /api/v1/billing/cost-estimate
```

## UI Components Needed

### 1. Main Dashboard Cards
- Total DIDs count
- Monthly cost
- Current balance (with color coding)
- Coverage percentage

### 2. DID Table
Columns: Phone Number, Area Code, Type, Monthly Cost, Actions
Features: Search, sort, pagination, bulk actions

### 3. Search & Purchase Modal
- Area code selector
- Number type filter (Local/Toll-Free)
- Results list with purchase buttons
- Cost preview

### 4. Billing Section
- Balance card with "Add Funds" button
- Transaction history table
- Auto-recharge toggle and settings
- Usage charts

## Sample API Calls
```javascript
// Get DIDs
fetch(`/api/v1/dids/list/${orgId}`, {
  headers: { 'Authorization': `Bearer ${token}` }
})

// Search numbers
fetch('/api/v1/dids/search-enhanced', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
  body: JSON.stringify({ organization_id: orgId, area_code: '555' })
})

// Purchase number
fetch('/api/v1/dids/purchase-enhanced', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
  body: JSON.stringify({ organization_id: orgId, phone_number: '+15551234567' })
})

// Get balance
fetch(`/api/v1/billing/balance/${orgId}`, {
  headers: { 'Authorization': `Bearer ${token}` }
})

// Add funds
fetch('/api/v1/billing/add-funds', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
  body: JSON.stringify({ organization_id: orgId, amount: 50.00 })
})
```

## Design Requirements
- Follow existing admin panel styling
- Responsive design
- Loading states for all operations
- Error handling with user-friendly messages
- Confirmation dialogs for destructive actions
- Success notifications for completed actions

## Implementation Priority
1. Basic DID list and search/purchase
2. Billing dashboard and balance management
3. Advanced features (auto-recharge, analytics)

Keep it simple, functional, and consistent with the existing admin interface.