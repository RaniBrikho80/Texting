# Frontend Organization Approval System Integration Guide
**Simplified Single-Status Architecture**

## 🚀 **MAJOR BACKEND CHANGE - CRITICAL UPDATE**

The backend has been **completely refactored** to eliminate redundant status fields. The organization approval system now uses **ONLY** the `organizations.status` field.

### **⚠️ BREAKING CHANGE: Status Field Consolidation**

**OLD (Redundant):**
```javascript
// ❌ REMOVED - Don't use these anymore
organization.approval_status  // DELETED from database
organization.status          // Used for multiple purposes
```

**NEW (Simplified):**
```javascript
// ✅ SINGLE SOURCE OF TRUTH
organization.status // Now handles ALL organization states
```

---

## 📋 **Organization Status Values**

The `organization.status` field now handles the complete approval workflow:

| Status Value | Meaning | Frontend Action |
|-------------|---------|----------------|
| `"pending_approval"` | **DEFAULT** - Org awaiting admin approval | Show approval waiting screen |
| `"active"` | Approved and fully functional | Full dashboard access |
| `"rejected"` | Approval denied | Show rejection screen |
| `"inactive"` | Temporarily disabled | Limited access |
| `"suspended"` | Admin suspension | Block access |

**Key Changes:**
- ✅ **Default status:** `"pending_approval"` (not `"active"`)
- ✅ **Approved organizations:** `status: "active"` (not `"approved"`)
- ✅ **Pending organizations:** `status: "pending_approval"`
- ✅ **Rejected organizations:** `status: "rejected"`

---

## 🔗 **Updated API Endpoints**

### **1. Subscription Status Endpoint**
**Endpoint:** `GET /api/subscriptions/status`

**Updated Response Format:**
```javascript
// For organizations pending approval
{
  "success": true,
  "data": {
    "status": "requires_org_approval",
    "message": "Organization is pending approval. Please wait for administrative review.",
    "organization_id": "uuid",
    "organization_name": "My Organization",
    "is_admin": true,
    "approval_status": "pending_approval", // API response field (for frontend compatibility)
    "submitted_at": "2025-09-13T17:19:13.777Z"
  }
}

// For rejected organizations  
{
  "success": true,
  "data": {
    "status": "org_approval_rejected",
    "message": "Organization approval was rejected. Please contact support.",
    "organization_id": "uuid", 
    "organization_name": "My Organization",
    "is_admin": true,
    "approval_status": "rejected", // API response field (for frontend compatibility)
    "rejection_reason": "Reason provided by admin"
  }
}

// For active organizations
{
  "success": true,
  "data": {
    "status": "active_subscriber",
    "message": "User has active subscriptions and organization access.",
    "organization_id": "uuid",
    "organization_name": "My Organization", 
    "is_admin": true,
    "approval_status": "approved", // API response field (for frontend compatibility)
    "active_subscriptions": [...]
  }
}
```

### **2. Organization Details**
Any organization queries now return simplified structure:
```javascript
{
  "id": "uuid",
  "name": "Organization Name",
  "status": "pending_approval", // SINGLE status field
  "created_at": "timestamp",
  "approval_submitted_at": "timestamp",
  "approved_at": "timestamp", // When approved
  "approved_by": "admin_user_id", // Who approved
  "rejection_reason": "text" // If rejected
}
```

---

## 🎯 **Frontend Integration Requirements**

### **1. Update SubscriptionGate Component**

The SubscriptionGate should handle the updated response format:

```typescript
interface SubscriptionStatusResponse {
  status: 'requires_org_approval' | 'org_approval_rejected' | 'active_subscriber' | 'new_user' | 'needs_renewal';
  organization_id?: string;
  organization_name?: string;
  is_admin: boolean;
  approval_status: 'pending_approval' | 'rejected' | 'approved'; // For UI routing
  submitted_at?: string;
  rejection_reason?: string;
  active_subscriptions?: Array<{
    service_type: string;
    plan_tier: string;
  }>;
}
```

**Updated Logic:**
```typescript
// In SubscriptionGate component
const handleSubscriptionStatus = (response: SubscriptionStatusResponse) => {
  switch (response.status) {
    case 'requires_org_approval':
      return <OrganizationApprovalPending 
        organizationName={response.organization_name}
        submittedAt={response.submitted_at}
      />;
      
    case 'org_approval_rejected':
      return <OrganizationApprovalRejected 
        organizationName={response.organization_name}
        rejectionReason={response.rejection_reason}
      />;
      
    case 'active_subscriber':
      return <Navigate to="/dashboard" />;
      
    case 'new_user':
      return <SubscriptionPlanSelection />;
      
    default:
      return <SubscriptionPlanSelection />;
  }
};
```

### **2. Remove Old Field References**

**Search and Replace in Frontend:**
- ❌ Remove: `organization.approval_status` 
- ✅ Replace with: `organization.status`

**Status Mapping for Frontend:**
```typescript
// Update all status checks
const isOrganizationApproved = (org) => org.status === 'active';
const isOrganizationPending = (org) => org.status === 'pending_approval';  
const isOrganizationRejected = (org) => org.status === 'rejected';
```

### **3. Update Type Definitions**

```typescript
interface Organization {
  id: string;
  name: string;
  status: 'pending_approval' | 'active' | 'rejected' | 'inactive' | 'suspended';
  created_at: string;
  approval_submitted_at?: string;
  approved_at?: string;
  approved_by?: string;
  rejection_reason?: string;
  // ❌ REMOVED: approval_status field
}
```

---

## 🧪 **Testing Scenarios**

### **Scenario 1: New User Onboarding**
1. User signs up and pays for subscription
2. User creates organization → `status: "pending_approval"` (automatic)
3. API returns `status: "requires_org_approval"`
4. Frontend shows `OrganizationApprovalPending` component
5. Admin approves → `status: "active"`
6. User gets dashboard access

### **Scenario 2: Organization Rejection**
1. Admin rejects organization → `status: "rejected"`
2. API returns `status: "org_approval_rejected"`
3. Frontend shows `OrganizationApprovalRejected` component

### **Scenario 3: Existing Active Organizations**
1. Organization has `status: "active"`
2. API returns `status: "active_subscriber"`
3. Frontend provides full dashboard access

---

## 🎨 **UI Component Updates**

### **OrganizationApprovalPending Component**
```jsx
const OrganizationApprovalPending = ({ organizationName, submittedAt }) => {
  return (
    <div className="approval-pending">
      <h2>Organization Approval Pending</h2>
      <p>Your organization "{organizationName}" is pending administrative approval.</p>
      <p>Submitted: {new Date(submittedAt).toLocaleDateString()}</p>
      <p>You will receive an email notification once approved.</p>
    </div>
  );
};
```

### **OrganizationApprovalRejected Component**
```jsx
const OrganizationApprovalRejected = ({ organizationName, rejectionReason }) => {
  return (
    <div className="approval-rejected">
      <h2>Organization Approval Rejected</h2>
      <p>Your organization "{organizationName}" was not approved.</p>
      <p>Reason: {rejectionReason}</p>
      <p>Please contact support for more information.</p>
    </div>
  );
};
```

---

## 🔄 **Migration Checklist for Frontend**

### **Required Changes:**
- [ ] Update SubscriptionGate component logic
- [ ] Replace all `approval_status` references with `status`
- [ ] Update TypeScript interfaces
- [ ] Update status checking functions
- [ ] Test all approval workflow scenarios
- [ ] Update any cached/stored organization data

### **Status Value Mapping:**
- `approval_status: "approved"` → `status: "active"`
- `approval_status: "pending_approval"` → `status: "pending_approval"`
- `approval_status: "rejected"` → `status: "rejected"`

---

## 📊 **Backend Architecture Summary**

**Database Schema (Simplified):**
```sql
organizations table:
- status VARCHAR DEFAULT 'pending_approval'  -- SINGLE status field
- approved_at TIMESTAMP                      -- When approved  
- approved_by UUID                           -- Who approved
- rejection_reason TEXT                      -- If rejected
- approval_submitted_at TIMESTAMP            -- When submitted
```

**New Organization Flow:**
1. Organization created → `status: "pending_approval"` (automatic default)
2. Admin reviews → Updates `status` to `"active"` or `"rejected"`
3. Frontend receives consistent `status` values

**No More Field Redundancy:**
- ❌ Removed `approval_status` column entirely
- ✅ Single `status` field handles everything
- ✅ Consistent data, no conflicts
- ✅ Simpler queries and logic

---

This refactor eliminates the data inconsistency issues and provides a clean, single-source-of-truth approach to organization approval status.