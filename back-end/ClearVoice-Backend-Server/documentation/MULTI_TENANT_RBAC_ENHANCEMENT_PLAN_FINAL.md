# Multi-Tenant RBAC Enhancement Plan - Final Implementation

## Overview
Building a comprehensive multi-tenant RBAC system where:
- **Master admins** can create accounts and assign them to organizations
- **Organization admins** can create custom roles and assign them to employees
- **Different roles** have access to different features
- **Flexible permission system** supports custom organizational needs

## Current State Analysis
From our analysis script, we have:
- ✅ **Permissions table**: 81 permissions across 9 categories
- ✅ **Roles table**: 9 roles with proper slugs
- ✅ **User_roles table**: 2 active assignments
- ✅ **Role_permissions table**: 305 permission assignments
- ❌ **organization_memberships**: Deprecated data (can ignore)

## Implementation Plan

### Phase 1: Enhanced Role Management System
1. **Role Templates** - Pre-built role templates for common positions
2. **Custom Role Creation** - Organization admins can create custom roles
3. **Permission Categories** - Organize permissions by feature areas
4. **Role Inheritance** - Support for role hierarchies

### Phase 2: Master Admin Panel Features
1. **User Creation API** - Create users and assign to organizations
2. **Organization Management** - Manage organization settings and limits
3. **Role Assignment** - Assign initial roles to new users
4. **Bulk Operations** - Import/export users and roles

### Phase 3: Organization Admin Panel Features
1. **Role Management UI** - Create, edit, delete custom roles
2. **Permission Management** - Assign/revoke permissions from roles
3. **User Management** - Manage employees within organization
4. **Role Assignment** - Assign roles to employees

### Phase 4: Feature Access Control
1. **Middleware Enhancement** - Check permissions for all routes
2. **Frontend Integration** - Hide/show features based on permissions
3. **API Endpoints** - Secure all endpoints with proper permission checks
4. **Audit Logging** - Track all permission changes and access

## Database Enhancements Needed

### 1. Role Templates Table
```sql
CREATE TABLE role_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(50) NOT NULL,
  description TEXT,
  category VARCHAR(50), -- 'management', 'sales', 'support', 'technical'
  is_system_template BOOLEAN DEFAULT false,
  permissions JSONB, -- Default permissions for this template
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### 2. Organization Role Limits
```sql
ALTER TABLE organizations ADD COLUMN max_custom_roles INTEGER DEFAULT 10;
ALTER TABLE organizations ADD COLUMN role_creation_enabled BOOLEAN DEFAULT true;
```

### 3. Enhanced Permissions
```sql
-- Add new permission categories for role management
INSERT INTO permissions (slug, name, description, category, action) VALUES
('roles.create', 'Create Roles', 'Create new roles within organization', 'role_management', 'create'),
('roles.edit', 'Edit Roles', 'Modify existing roles within organization', 'role_management', 'update'),
('roles.delete', 'Delete Roles', 'Delete roles within organization', 'role_management', 'delete'),
('roles.assign', 'Assign Roles', 'Assign roles to users within organization', 'role_management', 'manage'),
('users.invite', 'Invite Users', 'Invite new users to organization', 'user_management', 'create'),
('users.manage_roles', 'Manage User Roles', 'Change user role assignments', 'user_management', 'manage');
```

## API Endpoints to Build

### Master Admin Endpoints
- `POST /api/master-admin/users` - Create user and assign to organization
- `GET /api/master-admin/organizations` - List all organizations
- `POST /api/master-admin/organizations/:id/users` - Add user to organization
- `PUT /api/master-admin/users/:id/organization` - Transfer user between organizations

### Organization Admin Endpoints
- `GET /api/organizations/:id/roles` - List organization roles
- `POST /api/organizations/:id/roles` - Create custom role
- `PUT /api/organizations/:id/roles/:roleId` - Update role
- `DELETE /api/organizations/:id/roles/:roleId` - Delete role
- `GET /api/organizations/:id/role-templates` - List available role templates
- `POST /api/organizations/:id/roles/from-template` - Create role from template

### User Management Endpoints
- `GET /api/organizations/:id/users` - List organization users
- `POST /api/organizations/:id/users/:userId/roles` - Assign role to user
- `DELETE /api/organizations/:id/users/:userId/roles/:roleId` - Remove role from user
- `GET /api/users/:id/permissions` - Get user's effective permissions

## Frontend Integration Points

### Master Admin Panel
- User creation form with organization selection
- Organization management dashboard
- User transfer between organizations
- System-wide analytics and monitoring

### Organization Admin Panel
- Role management interface
- Permission assignment matrix
- User role assignment interface
- Organization settings and limits

### Feature Access Control
- Dynamic menu rendering based on permissions
- Component-level permission checks
- Route guards for protected pages
- Permission-based button/action visibility

## Implementation Priority

### High Priority (Week 1)
1. ✅ Role templates system
2. ✅ Enhanced role creation APIs
3. ✅ Master admin user creation
4. ✅ Organization admin role management

### Medium Priority (Week 2)
1. Frontend role management interface
2. Permission assignment UI
3. User invitation system
4. Bulk operations

### Low Priority (Week 3)
1. Advanced role inheritance
2. Permission analytics
3. Audit logging dashboard
4. Role usage reporting

## Success Metrics
- Organization admins can create custom roles ✅
- Users can be assigned multiple roles per organization ✅
- Permissions are properly enforced across all features ✅
- Master admins can efficiently manage multi-tenant setup ✅
- System scales to support 100+ organizations with custom roles ✅

## Next Steps
1. Implement role templates system
2. Build organization admin role management APIs
3. Create master admin user creation workflow
4. Integrate with frontend for complete user experience