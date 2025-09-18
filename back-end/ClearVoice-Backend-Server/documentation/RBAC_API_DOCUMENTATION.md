# RBAC API Documentation

## Overview

The ClearVoice RBAC (Role-Based Access Control) API provides comprehensive endpoints for managing permissions, roles, and user access within organizations. This API supports both predefined role templates and custom organization-specific roles with granular permission management.

## Base URL

All RBAC API endpoints are prefixed with:
```
/api/v1/
```

## Authentication

All endpoints require authentication via Bearer token in the Authorization header:

```http
Authorization: Bearer <your-jwt-token>
```

## Common Response Format

All API responses follow this standard format:

```json
{
  "success": boolean,
  "data": object | array,
  "message": string,
  "error": string (only on failure)
}
```

## Error Codes

| Code | Description |
|------|-------------|
| 400 | Bad Request - Invalid parameters or missing required fields |
| 401 | Unauthorized - Invalid or missing authentication token |
| 403 | Forbidden - Insufficient permissions for the requested action |
| 404 | Not Found - Requested resource does not exist |
| 500 | Internal Server Error - Server-side error occurred |

---

## Permission Endpoints

### GET /permissions

Get all available permissions in the system.

**Required Permission:** Any authenticated user

**Query Parameters:**
- `category` (optional): Filter by permission category
- `scope` (optional): Filter by permission scope (`system`, `organization`)
- `action` (optional): Filter by action type (`view`, `create`, `update`, `delete`, `manage`)

**Example Request:**
```http
GET /api/v1/permissions?category=campaigns&action=view
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Example Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid-1",
      "name": "campaigns.view",
      "display_name": "View Campaigns",
      "description": "View campaign details and analytics",
      "category": "campaign",
      "resource_type": "campaign",
      "action": "view",
      "scope": "organization",
      "is_system_permission": false,
      "is_active": true,
      "created_at": "2025-06-27T10:00:00Z"
    }
  ],
  "message": "Found 1 permissions"
}
```

### GET /permissions/categories

Get all permission categories.

**Required Permission:** Any authenticated user

**Example Request:**
```http
GET /api/v1/permissions/categories
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Example Response:**
```json
{
  "success": true,
  "data": [
    "system",
    "organization",
    "user",
    "campaign",
    "did",
    "billing",
    "reporting",
    "ai_agent",
    "transfer"
  ],
  "message": "Found 9 permission categories"
}
```

### GET /permissions/category/:category

Get permissions by specific category.

**Required Permission:** Any authenticated user

**Path Parameters:**
- `category`: The permission category to retrieve

**Example Request:**
```http
GET /api/v1/permissions/category/campaigns
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### POST /permissions/check

Check if a user has specific permissions.

**Required Permission:** `permissions:check` or `permissions:check_own`

**Request Body:**
```json
{
  "organizationId": "uuid",
  "permissions": ["campaigns.view", "campaigns.create"],
  "userId": "uuid (optional - defaults to current user)",
  "context": {
    "resourceId": "optional-resource-id",
    "additionalData": "any"
  }
}
```

**Example Request:**
```http
POST /api/v1/permissions/check
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "organizationId": "12345678-1234-1234-1234-123456789012",
  "permissions": ["campaigns.view", "campaigns.create"]
}
```

**Example Response:**
```json
{
  "success": true,
  "data": {
    "userId": "87654321-4321-4321-4321-210987654321",
    "organizationId": "12345678-1234-1234-1234-123456789012",
    "permissions": {
      "campaigns.view": true,
      "campaigns.create": false
    },
    "context": {}
  },
  "message": "Permission check completed"
}
```

### POST /permissions/check-single

Check if a user has a single permission.

**Required Permission:** `permissions:check` or `permissions:check_own`

**Request Body:**
```json
{
  "organizationId": "uuid",
  "permission": "campaigns.view",
  "userId": "uuid (optional)",
  "context": {}
}
```

**Example Response:**
```json
{
  "success": true,
  "data": {
    "userId": "87654321-4321-4321-4321-210987654321",
    "organizationId": "12345678-1234-1234-1234-123456789012",
    "permission": "campaigns.view",
    "hasPermission": true,
    "context": {}
  },
  "message": "Permission check completed"
}
```

### POST /permissions/evaluate

Evaluate permission with detailed context and reasoning.

**Required Permission:** `permissions:check` or `permissions:check_own`

**Request Body:**
```json
{
  "organizationId": "uuid",
  "permission": "campaigns.view",
  "userId": "uuid (optional)",
  "context": {
    "resourceOwnerId": "uuid",
    "resourceType": "campaign",
    "resourceId": "uuid"
  }
}
```

**Example Response:**
```json
{
  "success": true,
  "data": {
    "hasPermission": true,
    "reason": "User has role-based permission",
    "context": {
      "resourceOwnerId": "uuid",
      "resourceType": "campaign",
      "resourceId": "uuid"
    },
    "timestamp": "2025-06-29T21:45:00Z",
    "userId": "87654321-4321-4321-4321-210987654321",
    "organizationId": "12345678-1234-1234-1234-123456789012",
    "permissionName": "campaigns.view"
  },
  "message": "Permission evaluation completed"
}
```

### GET /permissions/users/:userId

Get all effective permissions for a user in an organization.

**Required Permission:** `permissions:read` or `permissions:read_own`

**Path Parameters:**
- `userId`: The user ID to get permissions for

**Query Parameters:**
- `organizationId`: Required - The organization ID

**Example Request:**
```http
GET /api/v1/permissions/users/87654321-4321-4321-4321-210987654321?organizationId=12345678-1234-1234-1234-123456789012
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Example Response:**
```json
{
  "success": true,
  "data": {
    "userId": "87654321-4321-4321-4321-210987654321",
    "organizationId": "12345678-1234-1234-1234-123456789012",
    "permissions": [
      {
        "id": "uuid-1",
        "name": "campaigns.view",
        "display_name": "View Campaigns",
        "category": "campaign",
        "action": "view",
        "scope": "organization"
      }
    ],
    "role": {
      "id": "role-uuid",
      "name": "Campaign Manager",
      "slug": "campaign_manager"
    },
    "permissionCount": 1
  },
  "message": "Found 1 permissions for user"
}
```

### GET /permissions/users/:userId/role

Get user's current role in an organization.

**Required Permission:** `permissions:read` or `permissions:read_own`

**Path Parameters:**
- `userId`: The user ID

**Query Parameters:**
- `organizationId`: Required - The organization ID

**Example Response:**
```json
{
  "success": true,
  "data": {
    "userId": "87654321-4321-4321-4321-210987654321",
    "organizationId": "12345678-1234-1234-1234-123456789012",
    "role": {
      "id": "role-uuid",
      "name": "Campaign Manager",
      "slug": "campaign_manager",
      "description": "Manages sales campaigns and leads with reporting access",
      "is_default": false,
      "permissions": [
        {
          "name": "campaigns.view",
          "display_name": "View Campaigns"
        }
      ]
    }
  },
  "message": "User role retrieved successfully"
}
```

### POST /permissions

Create a new permission (Master Admin only).

**Required Permission:** `permissions:create` (Master Admin only)

**Request Body:**
```json
{
  "name": "custom.permission",
  "display_name": "Custom Permission",
  "description": "Description of the custom permission",
  "category": "custom",
  "resource_type": "custom_resource",
  "action": "custom_action",
  "scope": "organization",
  "is_system_permission": false
}
```

**Example Response:**
```json
{
  "success": true,
  "data": {
    "id": "new-permission-uuid",
    "name": "custom.permission",
    "display_name": "Custom Permission",
    "description": "Description of the custom permission",
    "category": "custom",
    "resource_type": "custom_resource",
    "action": "custom_action",
    "scope": "organization",
    "is_system_permission": false,
    "is_active": true,
    "created_at": "2025-06-29T21:45:00Z"
  },
  "message": "Permission created successfully"
}
```

---

## Role Endpoints

### GET /roles

Get all roles for an organization.

**Required Permission:** `roles:read` or `roles:read_own`

**Query Parameters:**
- `organizationId`: Required - The organization ID

**Example Request:**
```http
GET /api/v1/roles?organizationId=12345678-1234-1234-1234-123456789012
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Example Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "role-uuid-1",
      "name": "Organization Admin",
      "slug": "organization_admin",
      "description": "Full administrative access within the organization",
      "organization_id": "12345678-1234-1234-1234-123456789012",
      "is_default": false,
      "is_system_template": true,
      "permissions_locked": true,
      "permission_count": 25,
      "active_user_count": 2,
      "permissions": [
        {
          "id": "perm-uuid-1",
          "name": "organization.view",
          "display_name": "View Organization",
          "category": "organization",
          "action": "view"
        }
      ],
      "assigned_users": [
        {
          "id": "user-uuid-1",
          "email": "admin@example.com"
        }
      ],
      "created_at": "2025-06-27T10:00:00Z"
    }
  ],
  "message": "Found 1 roles for organization"
}
```

### GET /roles/:id

Get a specific role by ID.

**Required Permission:** `roles:read` or `roles:read_own`

**Path Parameters:**
- `id`: The role ID

**Query Parameters:**
- `organizationId`: Required - The organization ID

**Example Request:**
```http
GET /api/v1/roles/role-uuid-1?organizationId=12345678-1234-1234-1234-123456789012
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Example Response:**
```json
{
  "success": true,
  "data": {
    "id": "role-uuid-1",
    "name": "Campaign Manager",
    "slug": "campaign_manager",
    "description": "Manages sales campaigns and leads with reporting access",
    "organization_id": "12345678-1234-1234-1234-123456789012",
    "is_default": false,
    "is_system_template": false,
    "permissions_locked": false,
    "permissions": [
      {
        "id": "perm-uuid-1",
        "name": "campaigns.view",
        "display_name": "View Campaigns",
        "description": "View campaign details and analytics",
        "category": "campaign",
        "action": "view",
        "scope": "organization",
        "granted_by": "admin-user-uuid",
        "granted_at": "2025-06-27T10:00:00Z",
        "expires_at": null
      }
    ],
    "assigned_users": [
      {
        "id": "user-uuid-1",
        "email": "manager@example.com",
        "assigned_by": "admin-user-uuid",
        "assigned_at": "2025-06-27T10:00:00Z",
        "expires_at": null
      }
    ],
    "created_by_user": {
      "id": "admin-user-uuid",
      "email": "admin@example.com"
    },
    "created_at": "2025-06-27T10:00:00Z",
    "updated_at": "2025-06-27T10:00:00Z"
  },
  "message": "Role retrieved successfully"
}
```

### POST /roles

Create a new role.

**Required Permission:** `roles:create` or `roles:create_own`

**Request Body:**
```json
{
  "name": "Sales Manager",
  "display_name": "Sales Manager",
  "description": "Manages sales campaigns and leads with reporting access",
  "organization_id": "12345678-1234-1234-1234-123456789012",
  "is_default": false
}
```

**Example Request:**
```http
POST /api/v1/roles
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "name": "Sales Manager",
  "display_name": "Sales Manager",
  "description": "Manages sales campaigns and leads with reporting access",
  "organization_id": "12345678-1234-1234-1234-123456789012",
  "is_default": false
}
```

**Example Response:**
```json
{
  "success": true,
  "data": {
    "id": "new-role-uuid",
    "name": "Sales Manager",
    "slug": "sales_manager",
    "description": "Manages sales campaigns and leads with reporting access",
    "organization_id": "12345678-1234-1234-1234-123456789012",
    "is_default": false,
    "is_system_template": false,
    "permissions_locked": false,
    "created_by": "admin-user-uuid",
    "created_at": "2025-06-29T21:45:00Z",
    "updated_at": "2025-06-29T21:45:00Z"
  },
  "message": "Role created successfully"
}
```

### PUT /roles/:id

Update an existing role.

**Required Permission:** `roles:update` or `roles:update_own`

**Path Parameters:**
- `id`: The role ID to update

**Request Body:**
```json
{
  "name": "Senior Sales Manager",
  "description": "Senior role for managing sales campaigns and teams",
  "is_default": false
}
```

**Example Response:**
```json
{
  "success": true,
  "data": {
    "id": "role-uuid",
    "name": "Senior Sales Manager",
    "slug": "sales_manager",
    "description": "Senior role for managing sales campaigns and teams",
    "organization_id": "12345678-1234-1234-1234-123456789012",
    "is_default": false,
    "updated_at": "2025-06-29T21:45:00Z"
  },
  "message": "Role updated successfully"
}
```

### DELETE /roles/:id

Delete a role.

**Required Permission:** `roles:delete` or `roles:delete_own`

**Path Parameters:**
- `id`: The role ID to delete

**Example Request:**
```http
DELETE /api/v1/roles/role-uuid
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Example Response:**
```json
{
  "success": true,
  "message": "Role deleted successfully"
}
```

### POST /roles/:id/permissions

Assign permissions to a role.

**Required Permission:** `roles:manage_permissions` or `roles:manage_permissions_own`

**Path Parameters:**
- `id`: The role ID

**Request Body:**
```json
{
  "permissionIds": [
    "perm-uuid-1",
    "perm-uuid-2",
    "perm-uuid-3"
  ]
}
```

**Example Request:**
```http
POST /api/v1/roles/role-uuid/permissions
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "permissionIds": [
    "campaigns-view-uuid",
    "campaigns-create-uuid",
    "reports-view-uuid"
  ]
}
```

**Example Response:**
```json
{
  "success": true,
  "message": "3 permissions assigned to role successfully"
}
```

### DELETE /roles/:id/permissions/:permissionId

Remove a permission from a role.

**Required Permission:** `roles:manage_permissions` or `roles:manage_permissions_own`

**Path Parameters:**
- `id`: The role ID
- `permissionId`: The permission ID to remove

**Example Request:**
```http
DELETE /api/v1/roles/role-uuid/permissions/perm-uuid
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Example Response:**
```json
{
  "success": true,
  "message": "Permission removed from role successfully"
}
```

### POST /roles/:id/users

Assign a user to a role.

**Required Permission:** `roles:assign_users` or `roles:assign_users_own`

**Path Parameters:**
- `id`: The role ID

**Request Body:**
```json
{
  "userId": "user-uuid",
  "expiresAt": "2025-12-31T23:59:59Z (optional)"
}
```

**Example Request:**
```http
POST /api/v1/roles/role-uuid/users
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "userId": "87654321-4321-4321-4321-210987654321",
  "expiresAt": "2025-12-31T23:59:59Z"
}
```

**Example Response:**
```json
{
  "success": true,
  "message": "User assigned to role successfully"
}
```

### DELETE /roles/:id/users/:userId

Remove a user from a role.

**Required Permission:** `roles:assign_users` or `roles:assign_users_own`

**Path Parameters:**
- `id`: The role ID
- `userId`: The user ID to remove

**Example Request:**
```http
DELETE /api/v1/roles/role-uuid/users/user-uuid
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Example Response:**
```json
{
  "success": true,
  "message": "User removed from role successfully"
}
```

---

## Integration Examples

### Frontend Permission Check

```javascript
// Check if current user can create campaigns
async function canCreateCampaigns(organizationId) {
  const response = await fetch('/api/v1/permissions/check-single', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${userToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      organizationId: organizationId,
      permission: 'campaigns.create'
    })
  });
  
  const result = await response.json();
  return result.success && result.data.hasPermission;
}
```

### Bulk Permission Check

```javascript
// Check multiple permissions at once
async function checkUserPermissions(organizationId, permissions) {
  const response = await fetch('/api/v1/permissions/check', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${userToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      organizationId: organizationId,
      permissions: permissions
    })
  });
  
  const result = await response.json();
  return result.success ? result.data.permissions : {};
}

// Usage
const permissions = await checkUserPermissions('org-uuid', [
  'campaigns.view',
  'campaigns.create',
  'reports.view',
  'users.manage'
]);

console.log('Can view campaigns:', permissions['campaigns.view']);
console.log('Can create campaigns:', permissions['campaigns.create']);
```

### Create Custom Role

```javascript
// Create a custom role with specific permissions
async function createCustomRole(organizationId, roleData, permissionIds) {
  // First create the role
  const roleResponse = await fetch('/api/v1/roles', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${userToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      ...roleData,
      organization_id: organizationId
    })
  });
  
  const roleResult = await roleResponse.json();
  
  if (!roleResult.success) {
    throw new Error(roleResult.error);
  }
  
  // Then assign permissions to the role
  const permissionsResponse = await fetch(`/api/v1/roles/${roleResult.data.id}/permissions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${userToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      permissionIds: permissionIds
    })
  });
  
  const permissionsResult = await permissionsResponse.json();
  
  if (!permissionsResult.success) {
    throw new Error(permissionsResult.error);
  }
  
  return roleResult.data;
}

// Usage
const newRole = await createCustomRole('org-uuid', {
  name: 'Marketing Manager',
  display_name: 'Marketing Manager',
  description: 'Manages marketing campaigns and analytics'
}, [
  'campaigns-view-uuid',
  'campaigns-create-uuid',
  'reports-view-uuid'
]);
```

### Assign User to Role

```javascript
// Assign a user to a role
async function assignUserToRole(roleId, userId, expiresAt = null) {
  const response = await fetch(`/api/v1/roles/${roleId}/users`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${userToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      userId: userId,
      expiresAt: expiresAt
    })
  });
  
  const result = await response.json();
  
  if (!result.success) {
    throw new Error(result.error);
  }
  
  return result;
}

// Usage
await assignUserToRole('role-uuid', 'user-uuid', '2025-12-31T23:59:59Z');
```

---

## Error Handling

### Common Error Responses

**400 Bad Request:**
```json
{
  "success": false,
  "message": "Organization ID is required",
  "error": "Missing required field: organizationId"
}
```

**401 Unauthorized:**
```json
{
  "success": false,
  "message": "Authentication required",
  "error": "Invalid or expired token. Please log in again."
}
```

**403 Forbidden:**
```json
{
  "success": false,
  "message": "Insufficient permissions",
  "error": "Forbidden: You do not have the required permission: campaigns.create"
}
```

**404 Not Found:**
```json
{
  "success": false,
  "message": "Role not found",
  "error": "The requested role does not exist"
}
```

**500 Internal Server Error:**
```json
{
  "success": false,
  "message": "Internal server error",
  "error": "Failed to process request due to server error"
}
```

### Error Handling Best Practices

1. **Always check the `success` field** in responses before processing data
2. **Handle specific error codes** appropriately in your application
3. **Display user-friendly messages** based on error types
4. **Implement retry logic** for 500 errors with exponential backoff
5. **Log errors** for debugging and monitoring purposes

```javascript
async function handleApiCall(apiCall) {
  try {
    const response = await apiCall();
    const result = await response.json();
    
    if (!result.success) {
      switch (response.status) {
        case 401:
          // Redirect to login
          window.location.href = '/login';
          break;
        case 403:
          // Show permission denied message
          showError('You do not have permission to perform this action');
          break;
        case 404:
          // Show not found message
          showError('The requested resource was not found');
          break;
        default:
          // Show generic error
          showError(result.error || 'An error occurred');
      }
      return null;
    }
    
    return result.data;
  } catch (error) {
    console.error('API call failed:', error);
    showError('Network error occurred. Please try again.');
    return null;
  }
}
```

---

## Rate Limiting

The RBAC API implements rate limiting to prevent abuse:

- **Permission checks**: 100 requests per minute per user
- **Role management**: 50 requests per minute per user
- **User assignment**: 30 requests per minute per user

Rate limit headers are included in responses:
```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640995200
```

---

## Webhooks

The RBAC system can send webhooks for important events:

### Supported Events

- `role.created` - New role created
- `role.updated` - Role modified
- `role.deleted` - Role deleted
- `user.role_assigned` - User assigned to role
- `user.role_revoked` - User removed from role
- `permission.granted` - Permission granted to role
- `permission.revoked` - Permission revoked from role

### Webhook Payload Example

```json
{
  "event": "role.created",
  "timestamp": "2025-06-29T21:45:00Z",
  "organization_id": "12345678-1234-1234-1234-123456789012",
  "data": {
    "role": {
      "id": "role-uuid",
      "name": "Marketing Manager",
      "slug": "marketing_manager",
      "created_by": "admin-user-uuid"
    },
    "actor": {
      "id": "admin-user-uuid",
      "email": "admin@example.com"
    }
  }
}
```

---

## Testing

### Using curl

```bash
# Get all permissions
curl -X GET "https://api.clearvoice.ai/api/v1/permissions" \
  -H "Authorization: Bearer YOUR_TOKEN"

# Check permission
curl -X POST "https://api.clearvoice.ai/api/v1/permissions/check-single" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "organizationId": "12345678-1234-1234-1234-123456789012",
    "permission": "campaigns.view"
  }'

# Create role
curl -X POST "https://api.clearvoice.ai/api/v1/roles" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Role",
    "display_name": "Test Role",
    "description": "A test role",
    "organization_id": "12345678-1234-1234-1234-123456789012"
  }'
```

### Using Postman

Import the provided Postman collection (available separately) which includes:
- Pre-configured requests for all endpoints
- Environment variables for easy testing
- Example payloads and responses
- Automated tests for common scenarios

---

## Support

For API support and questions:
- Documentation: [https://docs.clearvoice.ai/rbac](https://docs.clearvoice.ai/rbac)
- Support Email: api-support@clearvoice.ai
- Developer Portal: [https://developers.clearvoice.ai](https://developers.clearvoice.ai)