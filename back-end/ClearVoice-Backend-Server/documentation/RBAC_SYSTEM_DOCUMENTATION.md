# Role-Based Access Control (RBAC) System Documentation

## Overview

The ClearVoice RBAC system provides a flexible permission management system that supports both predefined role templates and custom organization-specific roles. This system ensures secure access control while allowing organizations to tailor permissions to their specific needs.

## Key Features

- **Role Templates**: Predefined roles that organizations can use as starting points
- **Custom Roles**: Organizations can create their own roles with specific permission sets
- **Permission Management**: Granular permissions across different system areas
- **Organization Isolation**: Each organization manages its own roles and user assignments
- **System-Level Security**: Master Admin role restricted to system administrators only

## Database Schema

### Core Tables

1. **`permissions`** - Defines all available permissions in the system
2. **`roles`** - Contains both system templates and organization-specific roles
3. **`role_permissions`** - Maps permissions to roles (many-to-many)
4. **`user_roles`** - Assigns roles to users within organizations

### Permission Categories

- **System**: Core system administration (restricted to Master Admin)
- **Organization**: Organization management and settings
- **Users**: User management within organizations
- **Campaigns**: Campaign creation, management, and execution
- **DIDs**: Phone number management and configuration
- **Billing**: Payment and usage management
- **Reporting**: Analytics and report generation
- **AI Agents**: AI agent configuration and management
- **Transfers**: Call transfer and queue management

## Role Templates

### Available Templates

1. **Master Admin** (System Only)
   - Full system access across all organizations
   - Cannot be created by organizations
   - Reserved for system administrators

2. **Organization Admin**
   - Full administrative access within the organization
   - Can manage users, roles, and all organization features
   - Default role for organization owners

3. **Campaign Manager**
   - Manage campaigns, leads, and analytics
   - Access to AI agents and call management
   - View reporting capabilities

4. **DID Manager**
   - Manage phone numbers and quotas
   - Configure DID settings
   - View billing and usage reports

5. **Billing Manager**
   - Manage billing and payment methods
   - View usage reports and analytics
   - Handle organization financial settings

6. **Report Viewer**
   - Read-only access to reports and analytics
   - View campaigns, DIDs, and billing information
   - No modification rights

7. **Agent**
   - Basic user access for call agents
   - View assigned campaigns and calls
   - Limited reporting access

## Custom Role Management

### Creating Custom Roles

Organizations can create custom roles using the `create_custom_role()` function:

```sql
SELECT create_custom_role(
    'org-uuid',                    -- Organization ID
    'Custom Role Name',            -- Role name
    'custom_role_slug',           -- Role slug
    'Role description',           -- Description
    'creator-user-uuid',          -- Created by user ID
    ARRAY['campaigns.view', 'reports.view']  -- Permission names
);
```

### Managing Role Permissions

Update permissions for existing roles:

```sql
SELECT update_role_permissions(
    'role-uuid',                  -- Role ID
    ARRAY['campaigns.view', 'campaigns.create'],  -- New permission set
    'updater-user-uuid'          -- Updated by user ID
);
```

### Deleting Custom Roles

Remove custom roles (cannot delete templates or roles with active users):

```sql
SELECT delete_custom_role(
    'role-uuid',                 -- Role ID
    'deleter-user-uuid'         -- Deleted by user ID
);
```

## Permission System

### Permission Structure

Each permission has:
- **Name**: Unique identifier (e.g., `campaigns.create`)
- **Category**: Functional area (e.g., `campaigns`)
- **Action**: Specific action (e.g., `create`)
- **Scope**: Permission scope (e.g., `organization`)
- **System Flag**: Whether it's a system-level permission

### Permission Checking

Use the `user_has_permission()` function to check access:

```sql
SELECT user_has_permission(
    'user-uuid',                 -- User ID
    'org-uuid',                  -- Organization ID
    'campaigns.create'           -- Permission name
);
```

## Organization Setup

### Initializing Default Roles

When creating a new organization, initialize default roles:

```sql
SELECT initialize_organization_roles('new-org-uuid');
```

This creates organization-specific instances of all role templates (except Master Admin).

### Assigning Users to Roles

Assign users to roles within an organization:

```sql
SELECT assign_user_to_role(
    'user-uuid',                 -- User ID
    'role-uuid',                 -- Role ID
    'assigner-user-uuid'         -- Assigned by user ID
);
```

## API Integration

### Getting Available Templates

```sql
SELECT * FROM get_available_role_templates();
```

### Getting Organization Roles

```sql
SELECT * FROM get_organization_roles('org-uuid');
```

### Getting Available Permissions

```sql
SELECT * FROM get_available_permissions_for_organization();
```

## Security Considerations

### Master Admin Protection

- Master Admin role cannot be created by organizations
- Only system administrators can assign Master Admin roles
- Master Admin has access to all system and organization permissions

### Permission Isolation

- Organizations can only assign non-system permissions
- System permissions are restricted to Master Admin
- Role templates ensure consistent permission sets

### Audit Trail

- All role assignments and permission changes are logged
- Created/updated timestamps track all modifications
- User attribution for all role management actions

## Best Practices

### Role Design

1. **Start with Templates**: Use role templates as starting points
2. **Principle of Least Privilege**: Grant minimum necessary permissions
3. **Regular Review**: Periodically review and update role permissions
4. **Clear Naming**: Use descriptive names for custom roles

### Permission Management

1. **Group Related Permissions**: Assign permissions in logical groups
2. **Test Thoroughly**: Verify permission changes in development
3. **Document Custom Roles**: Maintain documentation for custom roles
4. **Monitor Usage**: Track which permissions are actually used

### Organization Setup

1. **Initialize Early**: Set up default roles during organization creation
2. **Assign Appropriately**: Ensure users have appropriate role assignments
3. **Plan Hierarchy**: Design role hierarchy based on organizational structure
4. **Train Users**: Educate administrators on role management

## Migration Files

The RBAC system is implemented through the following migration files:

1. `20250627_001_create_permissions_table.sql` - Core permissions table
2. `20250627_002_create_roles_table.sql` - Roles and role management functions
3. `20250627_003_create_role_permissions_table.sql` - Role-permission mappings
4. `20250627_004_create_user_roles_table.sql` - User role assignments
5. `20250627_005_seed_initial_permissions.sql` - Initial permission data
6. `20250627_006_seed_role_templates.sql` - Role templates and functions
7. `20250627_007_add_role_management_permissions.sql` - Role management permissions

## Example Usage

### Creating a Custom "Sales Manager" Role

```sql
-- Create the role
SELECT create_custom_role(
    '12345678-1234-1234-1234-123456789012',  -- Organization ID
    'Sales Manager',
    'sales_manager',
    'Manages sales campaigns and leads with reporting access',
    '87654321-4321-4321-4321-210987654321',  -- Creator user ID
    ARRAY[
        'campaigns.view', 'campaigns.create', 'campaigns.update',
        'campaigns.manage_leads', 'reports.view', 'reports.create',
        'ai_agents.view', 'calls.view'
    ]
);
```

### Assigning the Role to a User

```sql
-- Get the role ID
SELECT id FROM roles 
WHERE organization_id = '12345678-1234-1234-1234-123456789012' 
AND slug = 'sales_manager';

-- Assign to user
SELECT assign_user_to_role(
    'user-uuid',
    'role-uuid-from-above',
    'assigner-user-uuid'
);
```

This documentation provides a comprehensive guide to implementing and using the RBAC system in the ClearVoice platform.