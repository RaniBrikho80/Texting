# Master Admin User Creation - Frontend Update Prompt

## Task
Update the existing master admin user creation form to use the new RBAC-enabled user creation API endpoint.

## Current Situation
You have a "Create User" button in the master admin panel that opens a form. This form needs to be updated to work with our new user management system that includes organization assignment and role-based access control.

## New API Endpoint
**POST** `/api/v1/users/create-with-organization`

**Headers:**
```javascript
{
  'Authorization': `Bearer ${jwtToken}`,
  'Content-Type': 'application/json'
}
```

**Request Body:**
```javascript
{
  "email": "john.doe@example.com",
  "username": "johndoe", 
  "first_name": "John",
  "last_name": "Doe",
  "organization_id": "550e8400-e29b-41d4-a716-446655440000",
  "role_id": "660e8400-e29b-41d4-a716-446655440001"
}
```

**Success Response (201):**
```javascript
{
  "success": true,
  "message": "User created successfully",
  "data": {
    "user": {
      "id": "770e8400-e29b-41d4-a716-446655440002",
      "email": "john.doe@example.com",
      "username": "johndoe",
      "first_name": "John",
      "last_name": "Doe"
    },
    "organization": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Acme Corporation"
    },
    "role": {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "name": "Manager"
    }
  }
}
```

## Required Form Changes

### 1. Add Two New Dropdown Fields:
- **Organization Selector**: Populate from `GET /api/v1/organizations`
- **Role Selector**: Populate from `GET /api/v1/users/organization/{organizationId}/roles` (loads when organization is selected)

### 2. Organizations API:
```javascript
GET /api/v1/organizations
// Returns: { "success": true, "data": { "organizations": [{"id": "...", "name": "Acme Corp"}, ...] }}
```

### 3. Roles API:
```javascript
GET /api/v1/users/organization/{organizationId}/roles  
// Returns: { "success": true, "data": { "roles": [{"id": "...", "name": "Manager", "description": "..."}, ...] }}
```

### 4. Error Handling:
```javascript
// 409 Conflict - Email exists
{ "error": "User with email john.doe@example.com already exists", "code": "EMAIL_ALREADY_EXISTS" }

// 409 Conflict - Username exists  
{ "error": "Username johndoe is already taken", "code": "USERNAME_ALREADY_EXISTS" }

// 404 Not Found - Organization/Role doesn't exist
{ "error": "Organization not found", "code": "ORGANIZATION_NOT_FOUND" }
```

## Implementation Steps:
1. Update the form to include organization and role dropdowns
2. Load organizations on form open
3. Load roles when organization is selected (clear role selection when org changes)
4. Update the API call to use the new endpoint with all 6 required fields
5. Handle the new response structure and error codes
6. Show success message with user, organization, and role information

The form should validate that all fields are filled before allowing submission.