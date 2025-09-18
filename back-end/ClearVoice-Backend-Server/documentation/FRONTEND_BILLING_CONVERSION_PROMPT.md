# Frontend Billing Migration Prompt: Subscription to Usage-Based Billing

## CRITICAL MIGRATION NOTICE
**The system has completely transitioned from subscription-based billing to usage-based billing.** 

### REMOVE ALL SUBSCRIPTION-RELATED CODE
The frontend is currently making calls to old subscription endpoints that no longer exist and should be completely removed:

❌ **REMOVE THESE ENDPOINTS:**
- `/api/v1/subscriptions/*` - All subscription endpoints
- `/api/v1/billing/auto-recharge/*` - Auto-recharge functionality (not implemented)
- Any subscription-related state management
- Any subscription-related UI components or logic

### NEW BILLING MODEL
All billing is now based on actual call usage with costs calculated per minute of Ultravox + Twilio usage at $0.17/minute total ($0.15 Ultravox + $0.02 Twilio).

## Objective
Convert the existing beautiful billing UI from static/mock data to functional integration with the new usage-based billing backend APIs while preserving the current design and user experience.

## Available API Endpoints

### 1. Organization Balance
**GET** `/api/v1/billing/organizations/{organization_id}/balance`

**Headers:**
```
Authorization: Bearer {jwt_token}
x-organization-id: {organization_id}
```

**Response:**
```json
{
  "success": true,
  "balance": {
    "organization_id": "uuid",
    "current_balance": 25.50,
    "currency": "USD",
    "last_updated": "2024-06-24T17:30:00Z",
    "low_balance_threshold": 10.00,
    "is_low_balance": false
  }
}
```

### 2. Call-Based Usage Costs (Current Month)
**GET** `/api/v1/billing/organizations/{organization_id}/call-based-costs`

**Headers:**
```
Authorization: Bearer {jwt_token}
x-organization-id: {organization_id}
```

**Response:**
```json
{
  "success": true,
  "costs": {
    "current_month": {
      "total_cost": 45.75,
      "connected_calls": {
        "count": 150,
        "total_minutes": 225.5,
        "total_cost": 38.34
      },
      "voicemail_calls": {
        "count": 25,
        "total_minutes": 43.5,
        "total_cost": 7.41
      },
      "other_calls": {
        "count": 5,
        "total_minutes": 0,
        "total_cost": 0.00
      }
    },
    "billing_period": {
      "start_date": "2024-06-01",
      "end_date": "2024-06-30"
    }
  }
}
```

### 3. Transaction History
**GET** `/api/v1/billing/organizations/{organization_id}/transactions`

**Query Parameters:**
- `limit` (optional): Number of transactions to return (default: 50)
- `offset` (optional): Offset for pagination (default: 0)
- `transaction_type` (optional): Filter by type (credit, debit)
- `start_date` (optional): Filter from date (YYYY-MM-DD)
- `end_date` (optional): Filter to date (YYYY-MM-DD)

**Headers:**
```
Authorization: Bearer {jwt_token}
x-organization-id: {organization_id}
```

**Response:**
```json
{
  "success": true,
  "transactions": [
    {
      "id": "uuid",
      "organization_id": "uuid",
      "transaction_type": "credit",
      "amount": 50.00,
      "balance_after": 75.50,
      "description": "Credit card payment",
      "reference_type": "payment",
      "reference_id": "payment_123",
      "created_at": "2024-06-24T15:30:00Z",
      "created_by": "user_uuid",
      "metadata": {
        "payment_method": "credit_card"
      }
    },
    {
      "id": "uuid",
      "organization_id": "uuid", 
      "transaction_type": "debit",
      "amount": -12.25,
      "balance_after": 63.25,
      "description": "Call usage charges",
      "reference_type": "usage",
      "reference_id": "usage_period_123",
      "created_at": "2024-06-23T23:59:59Z",
      "created_by": null,
      "metadata": {
        "billing_period": "2024-06",
        "total_minutes": 72.0
      }
    }
  ]
}
```

### 4. Add Funds (Credit)
**POST** `/api/v1/billing/organizations/{organization_id}/add-credit`

**Headers:**
```
Authorization: Bearer {jwt_token}
x-organization-id: {organization_id}
Content-Type: application/json
```

**Request Body:**
```json
{
  "amount": 50.00,
  "description": "Credit card payment",
  "referenceType": "payment",
  "referenceId": "payment_123",
  "metadata": {
    "payment_method": "credit_card",
    "payment_processor": "stripe"
  }
}
```

**Response:**
```json
{
  "success": true,
  "result": {
    "transaction": {
      "id": "uuid",
      "amount": 50.00,
      "balance_after": 125.50,
      "created_at": "2024-06-24T17:30:00Z"
    },
    "new_balance": 125.50
  }
}
```

### 5. Call-Based Pricing Information
**GET** `/api/v1/billing/organizations/{organization_id}/call-based-pricing`

**Headers:**
```
Authorization: Bearer {jwt_token}
x-organization-id: {organization_id}
```

**Response:**
```json
{
  "success": true,
  "pricing": {
    "per_minute_rate": 0.17,
    "currency": "USD",
    "billing_increment": "per_second",
    "minimum_charge_per_call": 0.17,
    "call_types": {
      "connected_calls": {
        "description": "Calls that connect to a person",
        "rate_per_minute": 0.17
      },
      "voicemail_calls": {
        "description": "Calls that reach voicemail",
        "rate_per_minute": 0.17
      },
      "other_calls": {
        "description": "Failed or incomplete calls",
        "rate_per_minute": 0.17
      }
    },
    "service_breakdown": {
      "note": "Combined rate includes both Ultravox AI and Twilio telephony services",
      "total_rate": 0.17
    }
  }
}
```

## Frontend Integration Requirements

### 1. Replace Static Balance Display
- Remove hardcoded `$0.00` balance
- Fetch real balance from `/balance` endpoint
- Update balance display in real-time
- Show currency formatting (USD)
- Add loading state while fetching

### 2. Usage Statistics Section
- Replace mock usage data with real call-based costs
- Display current month usage from `/call-based-costs` endpoint
- Show breakdown by call types (connected, voicemail, other)
- Display total minutes and costs
- Add billing period information

### 3. Transaction History
- Replace static transaction list with real data from `/transactions` endpoint
- Implement pagination (50 transactions per page)
- Add filtering options (date range, transaction type)
- Show proper transaction details (amount, type, description, date)
- Format amounts with proper currency display

### 4. Add Funds Functionality
- Make "Add Funds" button functional
- Integrate with `/add-credit` endpoint
- Add payment method selection (prepare for future payment integration)
- Show success/error feedback
- Update balance immediately after successful payment
- Add loading states during payment processing

### 5. Pricing Information Display
- Fetch and display current pricing from `/call-based-pricing` endpoint
- Show per-minute rate prominently
- Explain call-based billing model
- Hide technical service details (Ultravox/Twilio breakdown)

## User Experience Requirements

### 1. Real-Time Updates
- Refresh balance every 30 seconds or after transactions
- Update usage statistics when new calls are made
- Show live cost calculations

### 2. Loading States
- Add skeleton loaders for all data sections
- Show loading spinners for button actions
- Implement proper error boundaries

### 3. Error Handling
- Handle API failures gracefully
- Show user-friendly error messages
- Provide retry mechanisms for failed requests
- Handle authentication errors

### 4. Mobile Responsiveness
- Ensure all new functionality works on mobile
- Maintain responsive design for data tables
- Optimize touch interactions for mobile users

### 5. Success Feedback
- Show confirmation messages for successful actions
- Animate balance updates
- Provide clear feedback for payment processing

## Design Preservation Guidelines

### 1. Visual Consistency
- Maintain existing color scheme and typography
- Keep current layout structure
- Preserve existing animations and transitions
- Use existing component patterns

### 2. Component Updates
- Update existing components rather than replacing them
- Maintain current CSS classes and styling
- Keep existing responsive breakpoints
- Preserve accessibility features

### 3. Data Display
- Format currency consistently throughout
- Use existing table styles for transaction history
- Maintain current card layouts for statistics
- Keep existing icon usage patterns

## Technical Implementation Notes

### 1. Authentication
- All endpoints require JWT token in Authorization header
- Include organization ID in x-organization-id header
- Handle token expiration and refresh

### 2. Error Response Format
All endpoints return errors in this format:
```json
{
  "success": false,
  "error": "Error message",
  "details": "Detailed error information"
}
```

### 3. Date Formatting
- All dates are in ISO 8601 format (UTC)
- Convert to local timezone for display
- Use consistent date formatting throughout UI

### 4. Currency Formatting
- All amounts are in USD
- Display with 2 decimal places
- Use proper currency symbols and formatting

## Migration Checklist

### Phase 1: Remove Old Code
- [ ] Remove all `/api/v1/subscriptions/*` endpoint calls
- [ ] Remove subscription-related state management
- [ ] Remove auto-recharge related code
- [ ] Clean up unused subscription components

### Phase 2: Implement New Endpoints
- [ ] Integrate balance endpoint
- [ ] Implement call-based costs display
- [ ] Add transaction history functionality
- [ ] Make add funds button functional
- [ ] Display pricing information

### Phase 3: User Experience
- [ ] Add loading states
- [ ] Implement error handling
- [ ] Add real-time updates
- [ ] Test mobile responsiveness
- [ ] Add success feedback

### Phase 4: Testing
- [ ] Test all API integrations
- [ ] Verify error handling
- [ ] Test payment flow
- [ ] Validate mobile experience
- [ ] Performance testing

## Success Criteria
- Beautiful UI remains unchanged visually
- Real account balance displays instead of $0.00
- Usage statistics show actual call data
- Transaction history shows real transactions
- Add funds functionality works
- No subscription-related code remains
- All loading and error states work properly
- Mobile experience is maintained