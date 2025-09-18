# Organization Edit Modal - Subscription Management Enhancement

## Overview
Add subscription management functionality to the existing Organization Edit Modal. The subscription management section should be positioned on the left side of the modal, alongside the existing organization details form fields, while maintaining the current UI layout and design consistency.

## Current Modal Layout
The modal currently has:
- Left side: Organization form fields (Name, Type, Status, Industry, Description)
- Right side: AI Prompts section with tabs
- Bottom: Cancel and Save Changes buttons

## Required Enhancement

### Left Side Addition - Subscription Management Section
Add a new section below the existing form fields on the left side of the modal, titled "Subscription Management". 

**Important:** The backend will automatically handle access control. Simply make API calls with the JWT token - if the user is not a master admin, the backend will return appropriate error responses (403 Forbidden). The frontend should gracefully handle these responses and either hide the section or show an appropriate message.

### Subscription Management Section Content

#### 1. Current Subscription Status Display
Show the organization's current subscription information in a card format:
- Plan name and description (e.g., "IGNITE 2K - 2,000 campaign leads per month")
- Current status (Active, Cancelled, Pending, etc.) with appropriate status badge styling
- Pricing information (monthly/annual rate)
- Subscription start date
- Next billing date
- Cancellation date (if applicable)

If no subscription exists, display "No Active Subscription" with appropriate styling.

#### 2. Current Period Usage Summary
Display usage metrics for the current billing period:
- Campaign leads used vs. allocated (with progress bar visualization)
- Additional charges incurred
- Usage percentage indicator

#### 3. Plan Management Controls
Provide form controls to manage the subscription:

**Plan Selection Dropdown:**
- Populate with available subscription plans from the API
- Show plan names, pricing, and lead allocations
- Include "No Plan" option for removing subscriptions

**Billing Cycle Selection:**
- Radio buttons for Monthly vs Annual
- Show savings percentage for annual billing
- Auto-update pricing display when changed

**Change Timing Options:**
- Radio buttons for "Apply Immediately" vs "Apply at Next Billing Cycle"
- Show proration information for immediate changes
- Explain the implications of each option

**Admin Notes Field:**
- Text area for adding administrative notes about the subscription change
- Placeholder text suggesting common reasons for changes

#### 4. Action Buttons
Provide action buttons based on current subscription status:
- "Assign Plan" button (if no current subscription)
- "Change Plan" button (if subscription exists)
- "Cancel Subscription" button (for active subscriptions)
- "Reactivate Subscription" button (for cancelled subscriptions)
- "View Billing History" button (opens separate modal/page)

### UI/UX Requirements

#### Visual Design
- Maintain consistency with existing modal styling
- Use the same form field styling as the organization details
- Apply appropriate spacing and padding to match current layout
- Use status badges similar to the existing Status field
- Implement progress bars for usage visualization
- Use warning colors for cancellation actions
- Use success colors for activation/assignment actions

#### Access Control Handling
- When the modal opens, attempt to load subscription data
- If the API returns 403 Forbidden, either:
  - Hide the subscription management section entirely, OR
  - Show a message like "Subscription management requires administrator privileges"
- Handle 403 errors gracefully on all subscription-related API calls

#### Loading States
- Show loading spinners during API calls
- Disable form controls while operations are in progress
- Display skeleton loading for subscription data while fetching

#### Error Handling
- Show inline error messages for failed operations
- Display validation errors for incomplete form submissions
- Handle 403 Forbidden responses appropriately (access denied)
- Provide clear feedback for other API errors

### API Integration Requirements

#### Authentication
All API calls must include the Authorization header with the user's JWT token. The backend will automatically determine if the user has master admin privileges.

#### Required API Endpoints

**Get Organization Subscription Details:**
```
GET /api/v1/subscriptions/admin/organizations/{organizationId}
Authorization: Bearer {jwt_token}
```
Returns complete subscription information including current plan, usage, and billing details.
- Returns 403 if user is not a master admin
- Returns 404 if organization not found
- Returns 200 with subscription data if successful

**Response Structure:**
```json
{
  "success": true,
  "subscription": {
    "id": "string",
    "organization_id": "string",
    "subscription_plan": {
      "name": "string",
      "display_name": "string",
      "monthly_price": "number",
      "annual_price": "number"
    },
    "billing_cycle": "monthly" | "annual",
    "status": "string",
    "current_period_start": "string",
    "current_period_end": "string",
    "next_billing_date": "string",
    "next_billing_amount": "number",
    "cancel_at_period_end": "boolean"
  },
  "current_period": { /* period details */ },
  "usage": { /* usage details */ }
}
```
**Important:** Access plan data via `response.subscription.subscription_plan.name` (not `response.subscription.plan.name`)

**Get Available Subscription Plans:**
```
GET /api/v1/subscriptions/plans
Authorization: Bearer {jwt_token}
```
Returns list of all available subscription plans with pricing and features.
- This endpoint is available to all authenticated users

**Assign or Change Subscription Plan:**
```
POST /api/v1/subscriptions/admin/organizations/{organizationId}/assign-plan
Authorization: Bearer {jwt_token}
Content-Type: application/json

{
  "plan_id": "string",
  "billing_cycle": "monthly" | "annual",
  "change_type": "immediate" | "next_cycle",
  "reason": "string"
}
```
- Returns 403 if user is not a master admin

**Cancel Organization Subscription:**
```
POST /api/v1/subscriptions/admin/organizations/{organizationId}/cancel
Authorization: Bearer {jwt_token}
Content-Type: application/json

{
  "reason": "string",
  "cancel_at_period_end": boolean
}
```
- Returns 403 if user is not a master admin

**Reactivate Cancelled Subscription:**
```
POST /api/v1/subscriptions/admin/organizations/{organizationId}/reactivate
Authorization: Bearer {jwt_token}
Content-Type: application/json

{
  "reason": "string"
}
```
- Returns 403 if user is not a master admin

**Get Organization Usage Data:**
```
GET /api/v1/subscriptions/{organizationId}/usage
Authorization: Bearer {jwt_token}
```
Returns current period usage information including:
- Leads used vs allocated
- Additional charges
- Usage percentages
- Returns empty data structure if no active subscription

**Response Structure:**
```json
{
  "success": true,
  "usage": {
    "period": null | { /* period details */ },
    "summary": {
      "campaigns": {
        "allocated": "number",
        "used": "number",
        "remaining": "number"
      },
      "leads": {
        "allocated": "number",
        "used": "number",
        "remaining": "number"
      },
      "calls": {
        "allocated": "number",
        "used": "number",
        "remaining": "number"
      }
    },
    "message": "string" // Present when no subscription exists
  }
}
```

### Data Structure Expectations

#### Subscription Data Response
The subscription API will return data including:
- Subscription status and dates
- Current plan details (name, pricing, features)
- Current billing period information
- Usage statistics (leads used/allocated, additional charges)
- Billing cycle (monthly/annual)

#### Available Plans Response
The plans API will return an array of plan objects with:
- Plan ID, name, and display name
- Monthly and annual pricing
- Lead allocation limits
- Plan descriptions and features

### Functional Requirements

#### Access Control Implementation
1. On modal open, attempt to fetch subscription data for the organization
2. If the call returns 403 Forbidden:
   - Either hide the subscription management section completely
   - Or show a disabled section with "Administrator access required" message
3. If the call succeeds, show the full subscription management interface
4. Handle 403 errors on all subsequent API calls with appropriate user feedback

#### Form Validation
- Require plan selection before allowing plan assignment/changes
- Validate billing cycle selection
- Ensure admin notes are provided for significant changes
- Prevent duplicate submissions during processing

#### User Feedback
- Show success messages after successful operations
- Display confirmation dialogs for destructive actions (cancellations)
- Provide clear error messages for failed operations
- Show specific messages for access denied (403) responses
- Show proration calculations for immediate plan changes

#### Data Refresh
- Automatically refresh subscription data after successful changes
- Update usage information when modal is opened
- Refresh available plans list periodically

### Available Subscription Plans
The system includes these subscription tiers:
- **IGNITE 2K**: $479/month or $4,790/year (2,000 campaign leads)
- **BOOST 5K**: $1,199/month or $11,990/year (5,000 campaign leads)
- **TURBO 10K**: $2,239/month or $22,390/year (10,000 campaign leads)
- **ENTERPRISE**: Custom pricing (unlimited campaign leads)

### Implementation Notes
- The backend handles all authorization logic - simply send the JWT token
- Integrate seamlessly with existing modal state management
- Maintain the current modal's responsive design patterns
- Use existing UI component library and styling conventions
- Ensure proper cleanup of subscription data when modal closes
- Consider adding tooltips for complex subscription concepts
- Test thoroughly with both admin and non-admin users
- Test with organizations in different subscription states

### Success Criteria
- Master administrators can view complete subscription information
- Non-admin users receive appropriate access denied handling
- Plan assignments and changes work reliably for authorized users
- Subscription cancellations and reactivations function properly
- UI remains consistent with existing modal design
- All operations provide appropriate user feedback
- Error states are handled gracefully
- The feature works across different screen sizes
- Access control is handled entirely by the backend