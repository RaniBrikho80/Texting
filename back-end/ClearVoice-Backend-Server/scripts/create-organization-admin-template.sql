-- Create Organization Admin System Template Role
-- This role should be available to all organizations as a template
-- It has full power within an organization (but not master_admin level)

-- First, check if the system template already exists and delete it if it does
DELETE FROM roles 
WHERE slug = 'organization_admin' 
  AND is_system_template = true 
  AND organization_id IS NULL;

-- Insert the Organization Admin system template
INSERT INTO roles (
    id,
    name,
    slug,
    description,
    is_system_template,
    permissions_locked,
    is_active,
    organization_id,
    created_at,
    updated_at
) VALUES (
    gen_random_uuid(),
    'Organization Admin',
    'organization_admin',
    'Full administrative control within the organization - manage users, roles, settings, and billing',
    true,
    false,
    true,
    NULL,
    NOW(),
    NOW()
) RETURNING id;

-- Get the ID of the newly created role
DO $$
DECLARE
    new_role_id UUID;
    perm_id UUID;
BEGIN
    -- Get the role ID
    SELECT id INTO new_role_id 
    FROM roles 
    WHERE slug = 'organization_admin' 
      AND is_system_template = true 
      AND organization_id IS NULL;

    -- Assign all organization-level permissions to this role
    -- These permissions give full control within the organization
    FOR perm_id IN 
        SELECT id FROM permissions WHERE name IN (
            -- Core organization permissions
            'organization.view',
            'organization.update',
            'organization.manage_users',
            'organization.manage_roles',
            'organization.assign_roles',
            'organization.view_permissions',
            'organizations.read_features',
            'organizations.read_features_own',
            'organizations:read_features',
            'organizations:read_features_own',
            'organization:manage',
            'organization:view_admins',
            'organization:manage_admins',
            'organization:manage_users',
            'organization:manage_billing',
            'organization:view_reports',
            'organization:manage_settings',
            
            -- User management permissions
            'user.create',
            'user.read',
            'user.update',
            'user.delete',
            
            -- Role management permissions
            'role.create',
            'role.read',
            'role.update',
            'role.delete',
            'role_create',
            'role_update',
            'role_delete',
            'role_view',
            
            -- AI Agent permissions
            'aiagent.create',
            'aiagent.read',
            'aiagent.update',
            'aiagent.delete',
            'receptionist.create',
            'receptionist.view',
            'receptionist.edit',
            'receptionist.delete',
            
            -- Campaign permissions
            'campaign.create',
            'campaign.read',
            'campaign.update',
            'campaign.delete',
            'campaign.start',
            'campaign.stop',
            
            -- DID/Phone Number permissions
            'did.provision',
            'did.read',
            'did.update',
            'did.release',
            
            -- Analytics/Reporting permissions
            'analytics.view',
            'reports.view',
            'reports.export',
            
            -- Billing permissions
            'billing.view',
            'billing.manage',
            'subscription.view',
            'subscription.manage'
        )
    LOOP
        INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
        VALUES (gen_random_uuid(), new_role_id, perm_id, NOW(), true)
        ON CONFLICT DO NOTHING;
    END LOOP;

    RAISE NOTICE 'Organization Admin system template created successfully with ID: %', new_role_id;
END $$;

-- Verify the creation
SELECT 
    r.id,
    r.name,
    r.slug,
    r.is_system_template,
    r.organization_id,
    COUNT(rp.permission_id) as permission_count
FROM roles r
LEFT JOIN role_permissions rp ON r.id = rp.role_id
WHERE r.slug = 'organization_admin' 
  AND r.is_system_template = true
  AND r.organization_id IS NULL
GROUP BY r.id, r.name, r.slug, r.is_system_template, r.organization_id;
