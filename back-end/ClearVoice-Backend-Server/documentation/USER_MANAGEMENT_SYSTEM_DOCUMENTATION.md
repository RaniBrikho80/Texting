# User Management System with Organization Limits

## Overview

This document describes the comprehensive user management system implemented for ClearVoice.AI, which includes role-based access control (RBAC) and organization user limits.

## Key Features

### 1. User Creation with RBAC Integration
- **Master Admin User Creation**: Can create users and assign them to any organization, bypassing user limits
- **Organization Admin User Creation**: Can create users within their own organization, subject to user limits
- **Automatic Role Assignment**: Users are automatically assigned roles during creation
- **Supabase Auth Integration**: Full integration with Supabase authentication system

### 2. Organization User Limits
- **Configurable Limits**: Each organization has a `max_users` limit (default: 50)
- **Automatic Enforcement**: User creation is blocked when organization reaches its limit
- **Master Admin Bypass**: Master admins can exceed limits when necessary
- **Real-time Checking**: User count is validated before each user creation

### 3. Comprehensive API Endpoints
- **User Creation**: Multiple endpoints for different user creation scenarios
- **Role Management**: Full CRUD operations for user roles
- **Limit Management**: Endpoints to check and update organization user limits

## Database Schema Changes

### Organizations Table Enhancement
```sql
-- Added max_users column to organizations table
ALTER TABLE organizations ADD COLUMN max_users INTEGER DEFAULT 50;
```

## Service Layer Architecture

### UserService Class
Located: `services/UserService.js`

#### Key Methods:
- `createUserWithOrganizationAndRole(userData, createdBy, skipUserLimit = false)`
- `checkOrganizationUserLimit(organizationId)`
- `getUserWithRoles(userId)`
- `updateUserRole(userId, organizationId, newRoleId, updatedBy)`
- `removeUserFromOrganization(userId, organizationId, removedBy)`
- `getOrganizationRoles(organizationId)`

#### User Limit Checking Logic:
```javascript
async checkOrganizationUserLimit(organizationId) {
    // Get organization's max_users setting
    const { data: org, error: orgError } = await this.supabase
        .from('organizations')
        .select('max_users')
        .eq('id', organizationId)
        .single();

    if (orgError || !org) {
        throw new Error(`Organization not found: ${organizationId}`);
    }

    // Count current users in organization
    const { data: memberships, error: memberError } = await this.supabase
        .from('organization_memberships')
        .select('user_id')
        .eq('organization_id', organizationId);

    if (memberError) {
        throw new Error(`Failed to count organization users: ${memberError.message}`);
    }

    const currentCount = memberships ? memberships.length : 0;
    const maxUsers = org.max_users || 50;
    const canAddUser = currentCount < maxUsers;

    return {
        currentCount,
        maxUsers,
        canAddUser,
        remainingSlots: canAddUser ? maxUsers - currentCount : 0
    };
}
```

## API Endpoints

### User Creation Endpoints

#### 1. Master Admin User Creation
**Endpoint**: `POST /api/v1/users/create-with-organization`
**Authentication**: Master Admin required
**Features**: 
- Can assign users to any organization
- Bypasses user limits
- Full role assignment capabilities

```javascript
// Request body example
{
    "email": "user@example.com",
    "username": "newuser",
    "first_name": "John",
    "last_name": "Doe",
    "organization_id": "org-uuid",
    "role_id": "role-uuid"
}
```

#### 2. Organization Admin User Creation
**Endpoint**: `POST /api/v1/users/create-in-organization`
**Authentication**: Organization Admin required
**Features**:
- Can only create users in their own organization
- Subject to organization user limits
- Role assignment within organization scope

```javascript
// Request body example
{
    "email": "user@example.com",
    "username": "newuser",
    "first_name": "John",
    "last_name": "Doe",
    "role_id": "role-uuid"
}
```

### User Management Endpoints

#### 3. Update User Role
**Endpoint**: `PUT /api/v1/users/:userId/role`
**Authentication**: Organization Admin or Master Admin
```javascript
// Request body
{
    "organization_id": "org-uuid",
    "role_id": "new-role-uuid"
}
```

#### 4. Remove User from Organization
**Endpoint**: `DELETE /api/v1/users/:userId/organization/:organizationId`
**Authentication**: Organization Admin or Master Admin

#### 5. Get User with Roles
**Endpoint**: `GET /api/v1/users/:userId`
**Authentication**: Authenticated user
**Returns**: Complete user data with roles and organization memberships

### Organization Limit Endpoints

#### 6. Check Organization User Limit
**Endpoint**: `GET /api/v1/users/organization/:organizationId/user-limit`
**Authentication**: Organization member
**Returns**:
```javascript
{
    "currentCount": 25,
    "maxUsers": 50,
    "canAddUser": true,
    "remainingSlots": 25
}
```

#### 7. Update Organization Max Users
**Endpoint**: `PUT /api/v1/users/organization/:organizationId/max-users`
**Authentication**: Master Admin only
```javascript
// Request body
{
    "max_users": 100
}
```

#### 8. Get Organization Roles
**Endpoint**: `GET /api/v1/users/organization/:organizationId/roles`
**Authentication**: Organization member
**Returns**: Available roles for the organization

## Authentication & Authorization

### Middleware Integration
- **`authenticateToken`**: Validates JWT tokens
- **`isMasterAdmin`**: Restricts access to master admin functions
- **`requirePermission`**: Checks specific RBAC permissions
- **Organization Membership Validation**: Ensures users can only manage their own organization

### Permission Levels
1. **Master Admin**: Full system access, can bypass all limits
2. **Organization Admin**: Can manage users within their organization
3. **Organization Member**: Can view organization data
4. **Regular User**: Basic access to their own data

## User Creation Flow

### Master Admin Flow
1. Authenticate as master admin
2. Validate target organization exists and is active
3. **Skip user limit check** (master admin privilege)
4. Create user in Supabase Auth
5. Create user record in public.users table
6. Create organization membership
7. Assign role to user
8. Return complete user data

### Organization Admin Flow
1. Authenticate as organization admin
2. Validate admin belongs to target organization
3. **Check organization user limit**
4. If limit exceeded, reject with error
5. Create user in Supabase Auth
6. Create user record in public.users table
7. Create organization membership
8. Assign role to user
9. Return complete user data

## Error Handling

### User Limit Errors
```javascript
// When organization reaches user limit
{
    "error": "Organization has reached its user limit (50/50). Cannot add more users.",
    "code": "USER_LIMIT_EXCEEDED",
    "details": {
        "currentCount": 50,
        "maxUsers": 50,
        "organizationId": "org-uuid"
    }
}
```

### Permission Errors
```javascript
// When user lacks permission
{
    "error": "Insufficient permissions to create users in this organization",
    "code": "PERMISSION_DENIED"
}
```

## Integration with Existing RBAC System

### Role Service Integration
- Uses existing `RoleService` for permission checking
- Integrates with `organization_memberships` table
- Maintains compatibility with existing role hierarchy

### Permission Caching
- 5-minute cache timeout for performance
- Automatic cache invalidation on role changes
- Context-aware permission validation

## Migration Files

### Database Migration
**File**: `migrations/20250701_001_add_max_users_to_organizations.sql`
```sql
-- Add max_users column to organizations table
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS max_users INTEGER DEFAULT 50;

-- Add comment for documentation
COMMENT ON COLUMN organizations.max_users IS 'Maximum number of users allowed in this organization';
```

## Testing & Validation

### User Limit Testing
- Verify limit enforcement for organization admins
- Confirm master admin bypass functionality
- Test edge cases (exactly at limit, over limit)
- Validate user count calculations

### Role Assignment Testing
- Test role assignment during user creation
- Verify role updates work correctly
- Confirm role removal on organization departure

### API Endpoint Testing
- Test all authentication scenarios
- Verify proper error responses
- Confirm data validation

## Frontend Integration Guidelines

### User Creation Forms
1. **Master Admin Panel**: 
   - Organization selector dropdown
   - Role selector for target organization
   - No user limit warnings needed

2. **Organization Admin Panel**:
   - Automatic organization context
   - Role selector for current organization
   - User limit status display
   - Real-time limit checking

### User Limit Display
```javascript
// Example API call to check limits
const response = await fetch(`/api/v1/users/organization/${orgId}/user-limit`);
const limitInfo = await response.json();

// Display: "Users: 25/50 (25 remaining)"
```

### Error Handling in Frontend
```javascript
try {
    const newUser = await createUser(userData);
    // Success handling
} catch (error) {
    if (error.code === 'USER_LIMIT_EXCEEDED') {
        // Show user limit exceeded message
        // Offer to contact admin to increase limit
    } else if (error.code === 'PERMISSION_DENIED') {
        // Show permission error
    }
}
```

## Security Considerations

### Input Validation
- Email format validation
- Username uniqueness checking
- Role ID validation against organization
- Organization membership verification

### Access Control
- Master admin functions properly restricted
- Organization admins can only access their organization
- User data properly scoped to permissions

### Audit Logging
- All user creation events logged
- Role changes tracked
- Organization limit changes recorded

## Performance Considerations

### Database Optimization
- Indexed organization_memberships for fast counting
- Cached permission checks
- Efficient role lookup queries

### API Response Times
- User limit checks optimized for speed
- Bulk operations where possible
- Minimal database round trips

## Future Enhancements

### Potential Improvements
1. **Bulk User Import**: CSV/Excel import with limit validation
2. **User Limit Alerts**: Notifications when approaching limits
3. **Usage Analytics**: Track user creation patterns
4. **Flexible Limits**: Different limits for different user types
5. **Temporary Limit Increases**: Time-based limit overrides

### Scalability Considerations
- Database partitioning for large organizations
- Caching strategies for high-volume operations
- Background processing for bulk operations

## Conclusion

This user management system provides a comprehensive solution for managing users across multiple organizations with proper access controls and configurable limits. The system is designed to be secure, scalable, and easy to integrate with frontend applications while maintaining full compatibility with the existing RBAC infrastructure.