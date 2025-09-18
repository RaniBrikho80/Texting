-- Migration: Update portal permissions for admin system role
-- This ensures that users with 'admin' system role can access the customer success portal

-- Create a function to grant portal permissions to admin system role users
CREATE OR REPLACE FUNCTION grant_portal_permissions_to_admin()
RETURNS void AS $$
DECLARE
    admin_user RECORD;
    org RECORD;
    admin_role_id UUID;
    perm RECORD;
BEGIN
    -- For each user with admin system role
    FOR admin_user IN SELECT id FROM users WHERE system_role = 'admin' LOOP
        -- For each organization they belong to
        FOR org IN 
            SELECT DISTINCT o.id 
            FROM organizations o
            JOIN user_roles ur ON ur.user_id = admin_user.id
            JOIN roles r ON r.id = ur.role_id
            WHERE r.organization_id = o.id
        LOOP
            -- Find or create a portal_admin role for this organization
            SELECT id INTO admin_role_id
            FROM roles 
            WHERE organization_id = org.id 
            AND slug = 'portal_admin';
            
            IF admin_role_id IS NULL THEN
                -- Create portal_admin role
                INSERT INTO roles (
                    organization_id,
                    name,
                    slug,
                    description,
                    is_default,
                    created_by
                ) VALUES (
                    org.id,
                    'Portal Admin',
                    'portal_admin',
                    'Access to customer success portal',
                    false,
                    admin_user.id
                ) RETURNING id INTO admin_role_id;
                
                -- Assign all portal permissions to this role
                INSERT INTO role_permissions (role_id, permission_id)
                SELECT 
                    admin_role_id,
                    p.id
                FROM permissions p
                WHERE p.category = 'portal';
            END IF;
            
            -- Assign the portal_admin role to the admin user if not already assigned
            INSERT INTO user_roles (user_id, role_id, organization_id, assigned_by, is_active)
            VALUES (admin_user.id, admin_role_id, org.id, admin_user.id, true)
            ON CONFLICT (user_id, role_id, organization_id) DO UPDATE
            SET is_active = true;
        END LOOP;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Execute the function to grant permissions
SELECT grant_portal_permissions_to_admin();

-- Clean up the function
DROP FUNCTION grant_portal_permissions_to_admin();

-- Create a trigger to automatically grant portal permissions when a user's system_role is set to 'admin'
CREATE OR REPLACE FUNCTION auto_grant_portal_permissions()
RETURNS TRIGGER AS $$
DECLARE
    org RECORD;
    admin_role_id UUID;
    system_user_id UUID;
BEGIN
    -- Only proceed if system_role is being set to 'admin'
    IF NEW.system_role = 'admin' AND (OLD.system_role IS NULL OR OLD.system_role != 'admin') THEN
        -- Get a system user ID for created_by
        system_user_id := NEW.id;
        
        -- For each organization the user belongs to
        FOR org IN 
            SELECT DISTINCT o.id 
            FROM organizations o
            JOIN user_roles ur ON ur.user_id = NEW.id
            JOIN roles r ON r.id = ur.role_id
            WHERE r.organization_id = o.id
        LOOP
            -- Find or create a portal_admin role for this organization
            SELECT id INTO admin_role_id
            FROM roles 
            WHERE organization_id = org.id 
            AND slug = 'portal_admin';
            
            IF admin_role_id IS NULL THEN
                -- Create portal_admin role
                INSERT INTO roles (
                    organization_id,
                    name,
                    slug,
                    description,
                    is_default,
                    created_by
                ) VALUES (
                    org.id,
                    'Portal Admin',
                    'portal_admin',
                    'Access to customer success portal',
                    false,
                    system_user_id
                ) RETURNING id INTO admin_role_id;
                
                -- Assign all portal permissions to this role
                INSERT INTO role_permissions (role_id, permission_id)
                SELECT 
                    admin_role_id,
                    p.id
                FROM permissions p
                WHERE p.category = 'portal';
            END IF;
            
            -- Assign the portal_admin role to the admin user if not already assigned
            INSERT INTO user_roles (user_id, role_id, organization_id, assigned_by, is_active)
            VALUES (NEW.id, admin_role_id, org.id, system_user_id, true)
            ON CONFLICT (user_id, role_id, organization_id) DO UPDATE
            SET is_active = true;
        END LOOP;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for auto-granting portal permissions
DROP TRIGGER IF EXISTS auto_grant_portal_permissions_trigger ON users;
CREATE TRIGGER auto_grant_portal_permissions_trigger
    AFTER INSERT OR UPDATE OF system_role ON users
    FOR EACH ROW
    EXECUTE FUNCTION auto_grant_portal_permissions();

-- Add comment for documentation
COMMENT ON FUNCTION auto_grant_portal_permissions() IS 'Automatically grants portal permissions when a user is assigned admin system role';

-- Create a helper function to check if a user has portal access
CREATE OR REPLACE FUNCTION has_portal_access(p_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    -- Check if user has admin system role
    IF EXISTS (SELECT 1 FROM users WHERE id = p_user_id AND system_role = 'admin') THEN
        RETURN true;
    END IF;
    
    -- Check if user has any portal permissions through roles
    RETURN EXISTS (
        SELECT 1
        FROM user_roles ur
        JOIN role_permissions rp ON ur.role_id = rp.role_id
        JOIN permissions p ON rp.permission_id = p.id
        WHERE ur.user_id = p_user_id
        AND p.category = 'portal'
        AND ur.is_active = true
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION has_portal_access(UUID) IS 'Check if a user has access to the customer success portal';