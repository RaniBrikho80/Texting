# Organization Admin Panel Protection Prompt

## Task
Protect the organization admin panel so only organization admins can access it. Use the existing backend API to check if the current user is an organization admin.

## Backend API
**Endpoint:** `GET /api/v1/users/me/admin-status`
**Headers:** `Authorization: Bearer <token>`

**Organization Admin Response:**
```json
{
  "isAdmin": true,
  "type": "organization_admin",
  "organizationId": "uuid-here",
  "organizationName": "Organization Name"
}
```

**Non-Admin Response:**
```json
{
  "isAdmin": false,
  "type": null,
  "organizationId": null
}
```

## Requirements

1. **Check admin status** when user tries to access the organization admin panel
2. **Show admin panel** only if `isAdmin: true` AND `type: "organization_admin"`
3. **Hide/redirect non-admins** - show "Access Denied" or redirect to dashboard
4. **Handle loading state** while checking admin status
5. **Handle API errors** gracefully (network issues, token expiration)

## What to Protect
- Organization admin navigation menu items
- Organization admin pages/routes
- Organization admin buttons and features
- Any organization management functionality

## User Experience
- **Organization Admins:** See full admin panel with their organization name
- **Regular Users:** Don't see admin features, get clean interface
- **Loading:** Show loading indicator while checking permissions
- **Errors:** Show appropriate error message if API fails

## Security Note
This is for UI/UX only. The backend already protects all admin endpoints with proper authorization.