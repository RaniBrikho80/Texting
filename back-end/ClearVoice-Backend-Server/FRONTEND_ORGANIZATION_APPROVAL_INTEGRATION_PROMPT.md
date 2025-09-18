# Frontend Organization Approval Integration Guide

## Overview
Integrate organization approval workflow into the existing frontend onboarding flow. After payment, users will be placed in a pending approval state until an administrator reviews and approves their organization.

## Backend Changes Implemented ✅
- Organizations are created with `status: 'pending_approval'`
- Subscription status endpoint returns new approval-related statuses
- Organization approval middleware protects all routes
- Admin approval system available for organization management

## API Changes

### Updated Subscription Status Responses

The `GET /api/v1/subscriptions/status` endpoint now returns these additional statuses:

#### 1. Organization Pending Approval
```json
{
  "success": true,
  "data": {
    "status": "requires_org_approval",
    "message": "Organization is pending approval. Please wait for administrative review.",
    "organization_id": "uuid",
    "organization_name": "Company Name",
    "is_admin": true,
    "approval_status": "pending_approval",
    "submitted_at": "2024-01-15T10:30:00Z"
  }
}
```

#### 2. Organization Approval Rejected
```json
{
  "success": true,
  "data": {
    "status": "org_approval_rejected", 
    "message": "Organization approval was rejected. Please contact support.",
    "organization_id": "uuid",
    "organization_name": "Company Name",
    "is_admin": true,
    "approval_status": "rejected",
    "rejection_reason": "Please contact support for details"
  }
}
```

#### 3. Active Subscriber (Enhanced)
```json
{
  "success": true,
  "data": {
    "status": "active_subscriber",
    "message": "User has active subscriptions and organization access.",
    "organization_id": "uuid",
    "organization_name": "Company Name",
    "is_admin": true,
    "approval_status": "approved",
    "active_subscriptions": [
      {
        "service_type": "receptionist",
        "plan_tier": "professional"
      }
    ]
  }
}
```

## Frontend Integration Requirements

### 1. Update SubscriptionGate Component

Add handling for the new approval statuses in `SubscriptionGate.tsx`:

```typescript
// In SubscriptionGate.tsx
const handleSubscriptionStatus = (data: SubscriptionStatusData) => {
  switch (data.status) {
    case 'requires_org_approval':
      return <OrganizationApprovalPending data={data} />;
      
    case 'org_approval_rejected':
      return <OrganizationApprovalRejected data={data} />;
      
    case 'active_subscriber':
      // Continue with existing flow - render children
      return children;
      
    // ... existing cases
  }
};
```

### 2. Create New Components

#### OrganizationApprovalPending.tsx
A component to display when organization is pending approval:

```typescript
interface Props {
  data: {
    organization_name: string;
    submitted_at: string;
    organization_id: string;
  };
}

export const OrganizationApprovalPending: React.FC<Props> = ({ data }) => {
  return (
    <div className="approval-pending-container">
      <div className="approval-pending-card">
        <div className="approval-icon">
          <ClockIcon className="h-16 w-16 text-yellow-500" />
        </div>
        
        <h1 className="text-2xl font-bold text-gray-900 mb-4">
          Organization Approval Pending
        </h1>
        
        <p className="text-gray-600 mb-6 text-center max-w-md">
          Your organization "<strong>{data.organization_name}</strong>" has been submitted for review. 
          We'll notify you once it's approved and you can access your dashboard.
        </p>
        
        <div className="approval-details">
          <div className="detail-item">
            <span className="label">Organization:</span>
            <span className="value">{data.organization_name}</span>
          </div>
          <div className="detail-item">
            <span className="label">Submitted:</span>
            <span className="value">{formatDate(data.submitted_at)}</span>
          </div>
          <div className="detail-item">
            <span className="label">Status:</span>
            <span className="status-badge pending">Pending Review</span>
          </div>
        </div>
        
        <div className="approval-actions">
          <button 
            onClick={() => window.location.reload()} 
            className="btn-secondary"
          >
            Check Status
          </button>
          
          <a 
            href="mailto:support@clearvoice.com" 
            className="btn-primary"
          >
            Contact Support
          </a>
        </div>
        
        <div className="approval-timeline">
          <h3>What happens next?</h3>
          <ol>
            <li>Our team reviews your organization details</li>
            <li>We verify your business information</li>
            <li>You receive email notification of approval</li>
            <li>Full dashboard access is granted</li>
          </ol>
          <p className="timeline-note">
            This process typically takes 1-2 business days.
          </p>
        </div>
      </div>
    </div>
  );
};
```

#### OrganizationApprovalRejected.tsx
A component to display when organization approval is rejected:

```typescript
interface Props {
  data: {
    organization_name: string;
    rejection_reason: string;
    organization_id: string;
  };
}

export const OrganizationApprovalRejected: React.FC<Props> = ({ data }) => {
  return (
    <div className="approval-rejected-container">
      <div className="approval-rejected-card">
        <div className="rejection-icon">
          <XCircleIcon className="h-16 w-16 text-red-500" />
        </div>
        
        <h1 className="text-2xl font-bold text-gray-900 mb-4">
          Organization Approval Required
        </h1>
        
        <p className="text-gray-600 mb-6 text-center max-w-md">
          Your organization "<strong>{data.organization_name}</strong>" requires additional 
          review before we can grant access.
        </p>
        
        <div className="rejection-details">
          <div className="detail-item">
            <span className="label">Organization:</span>
            <span className="value">{data.organization_name}</span>
          </div>
          <div className="detail-item">
            <span className="label">Status:</span>
            <span className="status-badge rejected">Needs Review</span>
          </div>
          {data.rejection_reason && (
            <div className="detail-item">
              <span className="label">Details:</span>
              <span className="value">{data.rejection_reason}</span>
            </div>
          )}
        </div>
        
        <div className="rejection-actions">
          <a 
            href="mailto:support@clearvoice.com?subject=Organization Approval - ${data.organization_name}" 
            className="btn-primary"
          >
            Contact Support
          </a>
          
          <button 
            onClick={() => window.location.reload()} 
            className="btn-secondary"
          >
            Check Status
          </button>
        </div>
        
        <div className="help-section">
          <h3>Need Help?</h3>
          <p>
            Our support team is ready to help you resolve any issues with your 
            organization approval. Please contact us for assistance.
          </p>
          <ul>
            <li>📧 Email: support@clearvoice.com</li>
            <li>📞 Phone: 1-800-CLEARVOICE</li>
            <li>💬 Live Chat: Available 9 AM - 5 PM EST</li>
          </ul>
        </div>
      </div>
    </div>
  );
};
```

### 3. Update Type Definitions

Add new types to your subscription status types:

```typescript
// types/subscription.ts
export type SubscriptionStatus = 
  | 'new_user'
  | 'active_subscriber'
  | 'needs_renewal'
  | 'incomplete_organization_setup'
  | 'paid_needs_organization'
  | 'master_admin_access'
  | 'requires_org_approval'  // NEW
  | 'org_approval_rejected'; // NEW

export interface SubscriptionStatusData {
  status: SubscriptionStatus;
  message: string;
  organization_id?: string;
  organization_name?: string;
  is_admin: boolean;
  approval_status?: 'pending_approval' | 'approved' | 'rejected'; // NEW
  submitted_at?: string; // NEW
  rejection_reason?: string; // NEW
  active_subscriptions?: Array<{
    service_type: string;
    plan_tier: string;
  }>;
}
```

### 4. Add Polling for Status Updates

Implement periodic status checking for pending approvals:

```typescript
// hooks/useApprovalPolling.ts
export const useApprovalPolling = (isApprovalPending: boolean) => {
  const [shouldPoll, setShouldPoll] = useState(isApprovalPending);
  
  useEffect(() => {
    if (!shouldPoll) return;
    
    const pollInterval = setInterval(async () => {
      try {
        const response = await fetch('/api/v1/subscriptions/status');
        const data = await response.json();
        
        if (data.success && data.data.status !== 'requires_org_approval') {
          setShouldPoll(false);
          window.location.reload(); // Refresh to update the app state
        }
      } catch (error) {
        console.error('Error polling approval status:', error);
      }
    }, 30000); // Poll every 30 seconds
    
    return () => clearInterval(pollInterval);
  }, [shouldPoll]);
  
  return { setShouldPoll };
};
```

### 5. Update Existing Components

#### SubscriptionOnboarding.tsx
No changes needed - the approval flow happens after organization creation.

#### OrganizationSelect.tsx
Add handling for approval status when displaying organizations:

```typescript
// In OrganizationSelect.tsx - when displaying organization list
const renderOrganizationCard = (org: Organization) => (
  <div className={`organization-card ${org.approval_status === 'pending_approval' ? 'pending' : ''}`}>
    <h3>{org.name}</h3>
    <p>Role: {org.user_role}</p>
    
    {org.approval_status === 'pending_approval' && (
      <div className="approval-status">
        <span className="status-badge pending">Pending Approval</span>
        <p className="status-text">This organization is awaiting admin approval</p>
      </div>
    )}
    
    {org.approval_status === 'rejected' && (
      <div className="approval-status">
        <span className="status-badge rejected">Approval Required</span>
        <p className="status-text">Contact support for assistance</p>
      </div>
    )}
    
    <button 
      onClick={() => selectOrganization(org)}
      disabled={org.approval_status !== 'approved' && org.approval_status !== 'active'}
      className="select-org-btn"
    >
      {org.approval_status === 'approved' || org.approval_status === 'active' 
        ? 'Select Organization' 
        : 'Awaiting Approval'
      }
    </button>
  </div>
);
```

### 6. Styling Requirements

Add CSS for the new approval components:

```css
/* Approval Components Styles */
.approval-pending-container,
.approval-rejected-container {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 20px;
}

.approval-pending-card,
.approval-rejected-card {
  background: white;
  border-radius: 16px;
  padding: 40px;
  max-width: 600px;
  width: 100%;
  text-align: center;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
}

.approval-icon,
.rejection-icon {
  margin: 0 auto 24px;
  display: flex;
  justify-content: center;
}

.approval-details,
.rejection-details {
  background: #f8fafc;
  border-radius: 8px;
  padding: 20px;
  margin: 24px 0;
  text-align: left;
}

.detail-item {
  display: flex;
  justify-content: space-between;
  margin-bottom: 12px;
}

.detail-item:last-child {
  margin-bottom: 0;
}

.label {
  font-weight: 600;
  color: #4a5568;
}

.value {
  color: #2d3748;
}

.status-badge {
  padding: 4px 12px;
  border-radius: 20px;
  font-size: 14px;
  font-weight: 600;
}

.status-badge.pending {
  background: #fef3cd;
  color: #b45309;
}

.status-badge.rejected {
  background: #fee2e2;
  color: #dc2626;
}

.approval-actions,
.rejection-actions {
  display: flex;
  gap: 16px;
  justify-content: center;
  margin: 32px 0;
}

.btn-primary {
  background: #3b82f6;
  color: white;
  padding: 12px 24px;
  border-radius: 8px;
  text-decoration: none;
  font-weight: 600;
  transition: background 0.2s;
}

.btn-primary:hover {
  background: #2563eb;
}

.btn-secondary {
  background: white;
  color: #374151;
  padding: 12px 24px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  font-weight: 600;
  transition: all 0.2s;
}

.btn-secondary:hover {
  background: #f9fafb;
  border-color: #9ca3af;
}

.approval-timeline,
.help-section {
  background: #f0f9ff;
  border-radius: 8px;
  padding: 20px;
  margin-top: 24px;
  text-align: left;
}

.approval-timeline h3,
.help-section h3 {
  margin-bottom: 12px;
  color: #1e40af;
}

.approval-timeline ol {
  counter-reset: step-counter;
  list-style: none;
  padding-left: 0;
}

.approval-timeline li {
  counter-increment: step-counter;
  margin-bottom: 8px;
  padding-left: 24px;
  position: relative;
}

.approval-timeline li::before {
  content: counter(step-counter);
  position: absolute;
  left: 0;
  top: 0;
  background: #3b82f6;
  color: white;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
}

.timeline-note {
  margin-top: 16px;
  font-style: italic;
  color: #6b7280;
}

.help-section ul {
  list-style: none;
  padding-left: 0;
}

.help-section li {
  margin-bottom: 8px;
  padding-left: 24px;
}
```

### 7. Error Handling

Add error handling for approval-related API calls:

```typescript
// utils/approvalUtils.ts
export const handleApprovalError = (error: any) => {
  if (error.response?.status === 403 && error.response?.data?.error === 'ORGANIZATION_PENDING_APPROVAL') {
    // Redirect to pending approval screen
    window.location.href = '/organization-approval-pending';
  } else if (error.response?.status === 403 && error.response?.data?.error === 'ORGANIZATION_REJECTED') {
    // Redirect to rejection screen
    window.location.href = '/organization-approval-rejected';
  }
  // Handle other errors...
};
```

### 8. Testing Requirements

Test the following scenarios:

1. **New User Flow**: User pays → Organization created → Pending approval screen
2. **Approval Status Changes**: Admin approves → User gains access
3. **Rejection Handling**: Admin rejects → User sees rejection screen
4. **Existing Users**: Current users continue working normally
5. **Error Handling**: API errors show appropriate messages
6. **Polling**: Status updates are detected automatically

### 9. User Experience Considerations

- **Clear Communication**: Users understand why they're waiting
- **Expected Timeline**: Show realistic expectations (1-2 business days)
- **Support Access**: Easy contact methods for questions
- **Status Updates**: Automatic checking for approval status
- **Professional Design**: Maintains brand consistency
- **Mobile Responsive**: Works on all device sizes

### 10. Implementation Checklist

- [ ] Update SubscriptionGate to handle new statuses
- [ ] Create OrganizationApprovalPending component
- [ ] Create OrganizationApprovalRejected component  
- [ ] Add approval status polling
- [ ] Update type definitions
- [ ] Add approval status styling
- [ ] Update OrganizationSelect for approval status
- [ ] Implement error handling
- [ ] Test all approval scenarios
- [ ] Verify backward compatibility

This integration maintains the existing onboarding flow while seamlessly adding the organization approval workflow. Users will have a clear understanding of their status and next steps throughout the approval process.