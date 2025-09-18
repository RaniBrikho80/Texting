-- Migration: Create organization admin roles and permissions
-- Uses the existing user_roles table to track organization admins

-- First, ensure we have the necessary permissions for organization admins
INSERT INTO permissions (name, display_name, description, category, action) VALUES
    -- Organization management permissions
    ('organization:manage', 'Manage Organization', 'Full organization management', 'organization', 'manage'),
    ('organization:view_admins', 'View Organization Admins', 'View organization administrators', 'organization', 'view'),
    ('organization:manage_admins', 'Manage Organization Admins', 'Add/remove organization administrators', 'organization', 'manage'),
    ('organization:manage_users', 'Manage Organization Users', 'Manage organization users', 'organization', 'manage'),
    ('organization:manage_billing', 'Manage Organization Billing', 'Manage organization billing', 'organization', 'manage'),
    ('organization:view_reports', 'View Organization Reports', 'View organization reports', 'organization', 'view'),
    ('organization:manage_settings', 'Manage Organization Settings', 'Manage organization settings', 'organization', 'manage')
ON CONFLICT (name) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    action = EXCLUDED.action;

-- Create a function to add default organization admin role to new organizations
CREATE OR REPLACE FUNCTION create_default_org_admin_role()
RETURNS TRIGGER AS $$
DECLARE
    system_user_id UUID;
BEGIN
    -- Get a system user ID (first master admin or use org ID)
    SELECT id INTO system_user_id FROM users WHERE system_role = 'master_admin' LIMIT 1;
    IF system_user_id IS NULL THEN
        system_user_id := NEW.id;
    END IF;

    -- Create organization_admin role for new organization
    INSERT INTO roles (
        organization_id,
        name,
        slug,
        description,
        is_default,
        created_by
    ) VALUES (
        NEW.id,
        'Organization Admin',
        'organization_admin',
        'Full administrative access to the organization',
        false,
        system_user_id
    );
    
    -- Get the role ID we just created
    WITH new_role AS (
        SELECT id FROM roles 
        WHERE organization_id = NEW.id 
        AND slug = 'organization_admin'
        LIMIT 1
    )
    -- Assign all organization permissions to this role
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT 
        new_role.id,
        p.id
    FROM new_role, permissions p
    WHERE p.name IN (
        'organization:manage',
        'organization:view_admins', 
        'organization:manage_admins',
        'organization:manage_users',
        'organization:manage_billing',
        'organization:view_reports',
        'organization:manage_settings'
    );
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to add organization admin role when organization is created
DROP TRIGGER IF EXISTS add_org_admin_role_on_org_create ON organizations;
CREATE TRIGGER add_org_admin_role_on_org_create
    AFTER INSERT ON organizations
    FOR EACH ROW
    EXECUTE FUNCTION create_default_org_admin_role();

-- Add organization admin roles to existing organizations
DO $$
DECLARE
    org RECORD;
    role_id UUID;
    system_user_id UUID;
BEGIN
    -- Get a system user ID (first master admin or first user)
    SELECT id INTO system_user_id FROM users WHERE system_role = 'master_admin' LIMIT 1;
    IF system_user_id IS NULL THEN
        SELECT id INTO system_user_id FROM users LIMIT 1;
    END IF;

    FOR org IN SELECT id FROM organizations LOOP
        -- Check if organization_admin role already exists
        SELECT id INTO role_id
        FROM roles 
        WHERE organization_id = org.id 
        AND slug = 'organization_admin';
        
        IF role_id IS NULL THEN
            -- Create organization_admin role
            INSERT INTO roles (
                organization_id,
                name,
                slug,
                description,
                is_default,
                created_by
            ) VALUES (
                org.id,
                'Organization Admin',
                'organization_admin',
                'Full administrative access to the organization',
                false,
                COALESCE(system_user_id, org.id)
            ) RETURNING id INTO role_id;
            
            -- Assign permissions to the role
            INSERT INTO role_permissions (role_id, permission_id)
            SELECT 
                role_id,
                p.id
            FROM permissions p
            WHERE p.name IN (
                'organization:manage',
                'organization:view_admins', 
                'organization:manage_admins',
                'organization:manage_users',
                'organization:manage_billing',
                'organization:view_reports',
                'organization:manage_settings'
            );
        END IF;
    END LOOP;
END $$;

-- Create additional role templates for different admin levels
DO $$
DECLARE
    org RECORD;
    system_user_id UUID;
BEGIN
    -- Get a system user ID
    SELECT id INTO system_user_id FROM users WHERE system_role = 'master_admin' LIMIT 1;
    IF system_user_id IS NULL THEN
        SELECT id INTO system_user_id FROM users LIMIT 1;
    END IF;

    FOR org IN SELECT id FROM organizations LOOP
        -- Create billing_admin role if doesn't exist
        IF NOT EXISTS (SELECT 1 FROM roles WHERE organization_id = org.id AND slug = 'billing_admin') THEN
            INSERT INTO roles (organization_id, name, slug, description, created_by)
            VALUES (org.id, 'Billing Admin', 'billing_admin', 'Manage organization billing and payments', COALESCE(system_user_id, org.id));
        END IF;

        -- Create user_manager role if doesn't exist
        IF NOT EXISTS (SELECT 1 FROM roles WHERE organization_id = org.id AND slug = 'user_manager') THEN
            INSERT INTO roles (organization_id, name, slug, description, created_by)
            VALUES (org.id, 'User Manager', 'user_manager', 'Manage organization users and roles', COALESCE(system_user_id, org.id));
        END IF;
    END LOOP;
END $$;

-- Assign permissions to billing_admin role
INSERT INTO role_permissions (role_id, permission_id)
SELECT 
    r.id,
    p.id
FROM roles r, permissions p
WHERE r.slug = 'billing_admin'
AND p.name IN ('organization:manage_billing', 'organization:view_reports')
ON CONFLICT DO NOTHING;

-- Assign permissions to user_manager role
INSERT INTO role_permissions (role_id, permission_id)
SELECT 
    r.id,
    p.id
FROM roles r, permissions p
WHERE r.slug = 'user_manager'
AND p.name IN ('organization:manage_users', 'organization:view_admins')
ON CONFLICT DO NOTHING;

-- Add comment for documentation
COMMENT ON FUNCTION create_default_org_admin_role() IS 'Automatically creates organization_admin role when a new organization is created';

-- Create a function to check if a user is an organization admin
CREATE OR REPLACE FUNCTION is_organization_admin(p_user_id UUID, p_organization_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM user_roles ur
        JOIN roles r ON ur.role_id = r.id
        WHERE ur.user_id = p_user_id
        AND r.organization_id = p_organization_id
        AND r.slug IN ('organization_admin', 'billing_admin', 'user_manager')
        AND ur.is_active = true
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION is_organization_admin(UUID, UUID) IS 'Check if a user has any admin role in an organization';