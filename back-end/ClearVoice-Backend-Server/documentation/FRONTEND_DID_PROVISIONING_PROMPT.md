# Frontend DID Provisioning Feature Implementation Prompt

## Overview
Implement a comprehensive DID (Direct Inward Dialing) provisioning and management feature for the organization admin panel. This feature should be positioned between the "Leads" and "Reports" tabs in the navigation.

## Backend Integration
The backend has been fully implemented with the following new architecture:
- Multi-tenant DID provisioning system
- Carrier adapter pattern (currently supports Twilio with organization subaccounts)
- Comprehensive billing and usage tracking
- Audit logging and compliance features
- Quota management and permissions system

## API Endpoints Available

### Legacy DID Management (Backward Compatible)
- `GET /api/v1/dids/list/:organization_id` - List all DIDs for organization
- `GET /api/v1/dids/coverage/:organization_id` - Check area code coverage
- `GET /api/v1/dids/area-codes/:organization_id` - Get covered area codes
- `GET /api/v1/dids/missing-coverage/:organization_id` - Get missing area code coverage
- `POST /api/v1/dids/purchase` - Purchase a new DID (legacy method)
- `POST /api/v1/dids/auto-provision` - Auto-provision DIDs for missing coverage
- `POST /api/v1/dids/add` - Add existing DID to organization
- `DELETE /api/v1/dids/remove/:phone_number` - Remove DID from organization

### Enhanced Features (New Architecture)
- `POST /api/v1/dids/search-enhanced` - Advanced DID search with filters
- `POST /api/v1/dids/purchase-enhanced` - Enhanced purchase with full billing integration
- `DELETE /api/v1/dids/release-enhanced/:did_id` - Enhanced release with audit logging
- `GET /api/v1/dids/balance/:organization_id` - Get organization balance and billing info
- `GET /api/v1/dids/usage/:organization_id` - Get usage records and billing history
- `GET /api/v1/dids/quotas/:organization_id` - Get organization quotas and limits

### Billing Management Endpoints
- `GET /api/v1/billing/balance/:organization_id` - Get detailed balance information
- `POST /api/v1/billing/add-funds` - Add funds to organization balance
- `POST /api/v1/billing/deduct-funds` - Deduct funds (for charges)
- `GET /api/v1/billing/transactions/:organization_id` - Get transaction history
- `GET /api/v1/billing/usage-summary/:organization_id` - Get usage summary and costs
- `POST /api/v1/billing/auto-recharge/configure` - Configure auto-recharge settings
- `GET /api/v1/billing/auto-recharge/:organization_id` - Get auto-recharge configuration
- `GET /api/v1/billing/invoice/:organization_id/:transaction_id` - Generate invoice
- `POST /api/v1/billing/cost-estimate` - Get cost estimates for operations
- `GET /api/v1/billing/payment-methods/:organization_id` - Get payment methods
- `POST /api/v1/billing/payment-methods` - Add new payment method

## Required UI Components

### 1. Main DID Management Tab
**Location**: Between "Leads" and "Reports" in admin navigation
**Tab Name**: "Phone Numbers" or "DIDs"
**Icon**: Phone or telephone icon

### 2. DID Dashboard (Main View)
Display overview cards showing:
- **Total Active DIDs**: Count of active phone numbers
- **Monthly Cost**: Current monthly billing amount
- **Account Balance**: Organization balance with top-up option
- **Coverage Status**: Percentage of required area codes covered

### 3. DID List/Table
**Columns**:
- Phone Number (formatted: +1 (555) 123-4567)
- Area Code
- Type (Local, Toll-Free, Mobile)
- Status (Active, Suspended, Pending)
- Monthly Cost
- Last Used
- Actions (Configure, Release, View Details)

**Features**:
- Search/filter by area code, phone number, status
- Sort by any column
- Bulk actions (release multiple DIDs)
- Export to CSV

### 4. Search & Purchase Modal
**Search Section**:
- Area Code input (with dropdown of common area codes)
- Number Type selector (Local, Toll-Free, Mobile)
- Contains/Pattern input (for specific number patterns)
- Advanced filters (collapse/expand)

**Results Section**:
- List of available numbers with costs
- Purchase button for each number
- Bulk purchase option
- Preview of monthly cost impact

### 5. DID Details Modal
When clicking on a DID, show:
- **Basic Info**: Number, area code, type, status
- **Configuration**: TwiML app, webhook URLs, capabilities
- **Billing**: Setup cost, monthly cost, total spent
- **Usage History**: Recent calls, usage patterns
- **Audit Log**: Purchase date, configuration changes

### 6. Billing & Usage Section
**Balance Card**:
- Current balance with visual indicator (green/yellow/red)
- Add funds button
- Auto-recharge settings

**Usage Table**:
- Date range selector
- Usage type (Monthly fees, Setup fees, Overage charges)
- Amount and description
- Download invoice/receipt options

### 7. Coverage Analysis
**Visual Map/Chart**:
- Required area codes vs covered area codes
- Missing coverage highlighted in red
- Suggested purchases for missing coverage
- Coverage percentage with progress bar

### 8. Billing Management Dashboard
**Balance Overview**:
- Current balance with visual status indicator
- Monthly spending trends chart
- Auto-recharge configuration panel
- Low balance alerts and notifications

**Transaction History**:
- Filterable transaction list (date range, type, amount)
- Transaction details modal with invoice generation
- Export functionality for accounting
- Search by reference or description

**Payment Methods**:
- Saved payment methods management
- Add new payment method form
- Default payment method selection
- Payment method verification status

**Cost Analysis**:
- Cost breakdown by service type (setup fees, monthly fees, usage)
- Spending forecasts based on current usage
- Cost optimization recommendations
- Budget alerts and spending limits

### 9. Quota Management (if applicable)
- Current usage vs limits
- Request quota increase option
- Approval status for pending requests

## Technical Implementation Details

### State Management
```javascript
// Example state structure
const didState = {
  dids: [],
  availableNumbers: [],
  balance: { amount: 0, currency: 'USD' },
  usage: [],
  quotas: [],
  coverage: { total: 0, covered: 0, missing: [] },
  loading: false,
  error: null
}
```

### Key API Calls
```javascript
// Search for available numbers
const searchDIDs = async (filters) => {
  const response = await fetch('/api/v1/dids/search-enhanced', {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({
      organization_id: currentOrg.id,
      ...filters
    })
  });
  return response.json();
};

// Purchase a DID
const purchaseDID = async (phoneNumber, config = {}) => {
  const response = await fetch('/api/v1/dids/purchase-enhanced', {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({
      organization_id: currentOrg.id,
      phone_number: phoneNumber,
      user_id: currentUser.id,
      ...config
    })
  });
  return response.json();
};

// Get organization balance
const getBalance = async (organizationId) => {
  const response = await fetch(`/api/v1/dids/balance/${organizationId}`, {
    headers: { 
      'Authorization': `Bearer ${authToken}`
    }
  });
  return response.json();
};

// Get DID list
const getDIDs = async (organizationId) => {
  const response = await fetch(`/api/v1/dids/list/${organizationId}`, {
    headers: { 
      'Authorization': `Bearer ${authToken}`
    }
  });
  return response.json();
};

// Get usage records
const getUsage = async (organizationId, filters = {}) => {
  const params = new URLSearchParams(filters);
  const response = await fetch(`/api/v1/dids/usage/${organizationId}?${params}`, {
    headers: { 
      'Authorization': `Bearer ${authToken}`
    }
  });
  return response.json();
};

// Get coverage analysis
const getCoverage = async (organizationId) => {
  const response = await fetch(`/api/v1/dids/coverage/${organizationId}`, {
    headers: {
      'Authorization': `Bearer ${authToken}`
    }
  });
  return response.json();
};

// Billing API calls
// Add funds to organization balance
const addFunds = async (organizationId, amount, paymentMethod, reference) => {
  const response = await fetch('/api/v1/billing/add-funds', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({
      organization_id: organizationId,
      amount,
      payment_method: paymentMethod,
      reference
    })
  });
  return response.json();
};

// Get transaction history
const getTransactions = async (organizationId, filters = {}) => {
  const params = new URLSearchParams(filters);
  const response = await fetch(`/api/v1/billing/transactions/${organizationId}?${params}`, {
    headers: {
      'Authorization': `Bearer ${authToken}`
    }
  });
  return response.json();
};

// Get usage summary
const getUsageSummary = async (organizationId, filters = {}) => {
  const params = new URLSearchParams(filters);
  const response = await fetch(`/api/v1/billing/usage-summary/${organizationId}?${params}`, {
    headers: {
      'Authorization': `Bearer ${authToken}`
    }
  });
  return response.json();
};

// Configure auto-recharge
const configureAutoRecharge = async (organizationId, config) => {
  const response = await fetch('/api/v1/billing/auto-recharge/configure', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({
      organization_id: organizationId,
      ...config
    })
  });
  return response.json();
};

// Get cost estimate
const getCostEstimate = async (organizationId, operation, phoneNumbers, durationMonths) => {
  const response = await fetch('/api/v1/billing/cost-estimate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({
      organization_id: organizationId,
      operation,
      phone_numbers: phoneNumbers,
      duration_months: durationMonths
    })
  });
  return response.json();
};

// Get payment methods
const getPaymentMethods = async (organizationId) => {
  const response = await fetch(`/api/v1/billing/payment-methods/${organizationId}`, {
    headers: {
      'Authorization': `Bearer ${authToken}`
    }
  });
  return response.json();
};
```

### Error Handling
- Display user-friendly error messages
- Handle insufficient balance scenarios
- Show quota exceeded warnings
- Network error retry mechanisms
- Proper authentication error handling

### Real-time Updates
- Refresh DID list after purchases/releases
- Update balance after transactions
- Show loading states during operations
- Optimistic UI updates where appropriate

## UI/UX Requirements

### Design Consistency
- Follow existing admin panel design patterns
- Use consistent color scheme and typography
- Maintain responsive design for mobile/tablet
- Match existing card layouts and button styles

### User Experience
- Intuitive navigation and clear action buttons
- Confirmation dialogs for destructive actions (release DID)
- Progress indicators for long-running operations
- Success/error notifications with proper messaging
- Breadcrumb navigation for nested views

### Accessibility
- Proper ARIA labels and roles
- Keyboard navigation support
- Screen reader compatibility
- High contrast mode support
- Focus management for modals

## Security Considerations
- Validate all user inputs on frontend
- Implement proper authorization checks
- Sanitize displayed data
- Use HTTPS for all API calls
- Handle authentication token expiration

## Performance Optimization
- Implement pagination for large DID lists
- Cache frequently accessed data (balance, quotas)
- Lazy load components when possible
- Optimize API calls to reduce server load
- Use debouncing for search inputs

## Testing Requirements
- Unit tests for all components
- Integration tests for API interactions
- E2E tests for critical user flows (purchase, release)
- Accessibility testing
- Cross-browser compatibility testing

## Deployment Notes
- Feature should be behind a feature flag initially
- Gradual rollout to organizations
- Monitor for performance issues
- Collect user feedback for improvements
- Database migrations are already deployed

## Success Metrics
- Time to purchase first DID
- User adoption rate
- Error rate reduction
- Customer satisfaction scores
- Support ticket reduction

## Future Enhancements (Phase 2)
- Multiple carrier support
- Advanced analytics and reporting
- Automated DID provisioning based on demand
- Integration with call routing rules
- Bulk import/export capabilities
- Real-time cost monitoring

## Sample Mockup Structure
```
┌─────────────────────────────────────────────────────────┐
│ [Dashboard] [Leads] [Phone Numbers] [Reports] [Settings] │
├─────────────────────────────────────────────────────────┤
│ Phone Numbers Management                                 │
│                                                         │
│ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐        │
│ │ 12 DIDs │ │ $45/mo  │ │ $125.50 │ │ 85%     │        │
│ │ Active  │ │ Cost    │ │ Balance │ │ Coverage│        │
│ └─────────┘ └─────────┘ └─────────┘ └─────────┘        │
│                                                         │
│ [Search & Purchase] [Import] [Export] [Settings]        │
│                                                         │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ Phone Number    │ Area │ Type  │ Cost │ Actions    │ │
│ │ +1 (555)123-4567│ 555  │ Local │ $1.00│ [•••]      │ │
│ │ +1 (800)555-0123│ 800  │ Toll  │ $2.00│ [•••]      │ │
│ └─────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

## Implementation Priority
1. **Phase 1**: Basic DID list, search, and purchase functionality
2. **Phase 2**: Billing integration and usage tracking
3. **Phase 3**: Advanced analytics and reporting
4. **Phase 4**: Automation and bulk operations

This implementation will provide a comprehensive, user-friendly interface for DID management while leveraging the robust backend architecture that has been implemented with full multi-tenant support and Twilio subaccount integration.