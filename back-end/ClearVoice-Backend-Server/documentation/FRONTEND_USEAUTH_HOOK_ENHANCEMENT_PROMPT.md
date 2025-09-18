# Frontend useAuth Hook Enhancement for Multi-Tenant RBAC

## Objective
Enhance the `useAuth` hook to properly handle organization-specific admin permissions in a multi-tenant environment. The hook needs to determine if the currently logged-in user is an admin for the **currently selected organization**, not just any organization.

## Current Problem
The existing `isAdmin` logic doesn't account for the currently selected organization context. A user might be an admin of Organization A but not Organization B, so the admin panel should only show when they're viewing Organization A.

## Required API Endpoint
Use the existing endpoint: `GET /api/v1/users/me/admin-status`

**Response Format:**
```json
{
  "isAdmin": true,
  "type": "organization_admin", // or "master_admin"
  "organizationId": "uuid-here",
  "organizationName": "Organization Name",
  "organizations": [
    {
      "id": "uuid-here",
      "name": "Organization Name", 
      "status": "active"
    }
  ]
}
```

## Enhanced useAuth Hook Requirements

### 1. Context-Aware Admin Status
The hook should provide:
- `isAdmin`: Boolean indicating if user is admin of the **currently selected organization**
- `isMasterAdmin`: Boolean indicating if user is a master admin (always true regardless of selected org)
- `isOrganizationAdmin`: Boolean indicating if user is an organization admin for the current org
- `adminOrganizations`: Array of organization IDs where the user has admin privileges

### 2. Organization Selection Integration
The hook should:
- Accept the currently selected organization ID as a parameter or from context
- Recalculate admin status whenever the selected organization changes
- Handle cases where no organization is selected (default to first admin org or null)

### 3. Suggested Implementation Structure

```typescript
interface UseAuthReturn {
  // Existing fields
  user: User | null;
  loading: boolean;
  error: string | null;
  
  // Enhanced admin fields
  isAdmin: boolean; // True if admin of current org OR master admin
  isMasterAdmin: boolean; // True if master admin
  isOrganizationAdmin: boolean; // True if org admin of current org
  adminOrganizations: string[]; // Array of org IDs where user is admin
  
  // Organization context
  currentOrganizationId: string | null;
  setCurrentOrganization: (orgId: string) => void;
}

// Usage example
const useAuth = (selectedOrganizationId?: string) => {
  // Implementation details
}
```

### 4. Logic Flow

1. **Fetch admin status** from `/api/v1/users/me/admin-status`
2. **Determine current organization context**:
   - Use provided `selectedOrganizationId` parameter
   - Or get from organization context/state management
   - Or default to first organization where user has admin rights
3. **Calculate admin flags**:
   - `isMasterAdmin = (type === 'master_admin')`
   - `adminOrganizations = organizations.map(org => org.id)`
   - `isOrganizationAdmin = adminOrganizations.includes(currentOrganizationId)`
   - `isAdmin = isMasterAdmin || isOrganizationAdmin`

### 5. Edge Cases to Handle

- **No organization selected**: Default `isAdmin` to `false` unless master admin
- **User switches organizations**: Recalculate admin status immediately
- **User loses admin privileges**: Handle graceful degradation
- **Master admin**: Always show admin panel regardless of selected organization
- **Multi-organization admin**: User is admin of multiple orgs

### 6. Integration with Existing Components

Update these components to use the enhanced hook:

**DashboardLayout.tsx:**
```typescript
const { isAdmin, isMasterAdmin } = useAuth(currentOrganizationId);

// Show admin panel if user is admin of current org OR master admin
{isAdmin && (
  <button onClick={handleAdminPanelAccess}>
    <Settings className="w-5 h-5" />
    <span>Admin Panel</span>
  </button>
)}
```

**AdminPanel.tsx:**
```typescript
const { isAdmin, isMasterAdmin, currentOrganizationId } = useAuth();

if (!isAdmin) {
  return <AccessDenied message="You must be an organization admin to access this page." />;
}

// Show different content based on admin type
if (isMasterAdmin) {
  // Show master admin features
} else {
  // Show organization admin features for currentOrganizationId
}
```

### 7. Performance Considerations

- **Cache admin status** and only refetch when organization changes
- **Debounce organization switches** to avoid excessive API calls
- **Use React Query or SWR** for efficient caching and background updates

### 8. Testing Scenarios

Test the hook with these scenarios:
1. Master admin user (should always see admin panel)
2. Single organization admin (should see admin panel only for their org)
3. Multi-organization admin (should see admin panel for their orgs only)
4. Regular user (should never see admin panel)
5. Organization switching (admin status should update correctly)

## Implementation Priority

1. **High Priority**: Basic organization-aware admin checking
2. **Medium Priority**: Multi-organization admin support
3. **Low Priority**: Advanced caching and performance optimizations

This enhancement will ensure that admin privileges are properly scoped to the current organizational context, maintaining security and providing the correct user experience in your multi-tenant application.