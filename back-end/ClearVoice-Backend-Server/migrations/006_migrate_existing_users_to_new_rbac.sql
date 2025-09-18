-- Migration: Migrate Existing Users to New RBAC System
-- This migration script handles the transition of existing users and organizations
-- to the new RBAC system with system roles and organization admins

-- Step 1: Update existing users to have default system_role if null
UPDATE users 
SET system_role = 'user' 
WHERE system_role IS NULL;

-- Step 2: Set the first user in the system as master_admin if no master_admin exists
DO $$
DECLARE
    master_admin_count INTEGER;
    first_user_id UUID;
BEGIN
    -- Check if there's already a master_admin
    SELECT COUNT(*) INTO master_admin_count 
    FROM users 
    WHERE system_role = 'master_admin';
    
    -- If no master_admin exists, make the first created user a master_admin
    IF master_admin_count = 0 THEN
        SELECT id INTO first_user_id 
        FROM users 
        ORDER BY created_at 
        LIMIT 1;
        
        IF first_user_id IS NOT NULL THEN
            UPDATE users 
            SET system_role = 'master_admin' 
            WHERE id = first_user_id;
            
            RAISE NOTICE 'Set user % as master_admin', first_user_id;
        END IF;
    END IF;
END $$;

-- Step 3: Apply default industry template to organizations without one
-- First, add industry_template_id column to organizations if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'industry_template_id'
    ) THEN
        ALTER TABLE organizations ADD COLUMN industry_template_id UUID REFERENCES industry_templates(id);
    END IF;
END $$;

-- Step 4: Set default industry template for organizations without one
UPDATE organizations 
SET industry_template_id = (
    SELECT id FROM industry_templates WHERE slug = 'general_business' LIMIT 1
)
WHERE industry_template_id IS NULL;

-- Step 5: Create roles from industry templates for organizations that don't have template-based roles
DO $$
DECLARE
    org_record RECORD;
    existing_role_count INTEGER;
    template_record RECORD;
    role_data JSONB;
    new_role_id UUID;
    master_admin_id UUID;
BEGIN
    -- Get master admin for role assignments
    SELECT id INTO master_admin_id FROM users WHERE system_role = 'master_admin' LIMIT 1;
    
    -- For each organization
    FOR org_record IN SELECT id, industry_template_id FROM organizations LOOP
        -- Check if organization has template-based roles (not just admin roles)
        SELECT COUNT(*) INTO existing_role_count 
        FROM roles 
        WHERE organization_id = org_record.id 
        AND slug NOT IN ('organization_admin', 'billing_admin', 'user_manager', 'portal_admin');
        
        -- If no template roles exist, create them from the industry template
        IF existing_role_count = 0 AND org_record.industry_template_id IS NOT NULL THEN
            -- Get the industry template
            SELECT * INTO template_record FROM industry_templates WHERE id = org_record.industry_template_id;
            
            -- Create roles from template
            IF template_record.default_roles IS NOT NULL THEN
                FOR role_data IN SELECT * FROM jsonb_array_elements(template_record.default_roles) LOOP
                    INSERT INTO roles (
                        organization_id, 
                        slug, 
                        name, 
                        description, 
                        is_default,
                        created_by
                    ) VALUES (
                        org_record.id,
                        (role_data->>'slug')::VARCHAR,
                        (role_data->>'name')::VARCHAR,
                        (role_data->>'description')::TEXT,
                        (role_data->>'is_default')::BOOLEAN,
                        COALESCE(master_admin_id, org_record.id)
                    );
                END LOOP;
                
                RAISE NOTICE 'Created template roles for organization %', org_record.id;
            END IF;
        END IF;
    END LOOP;
END $$;

-- Step 6: Summary report
DO $$
DECLARE
    user_count INTEGER;
    admin_count INTEGER;
    org_count INTEGER;
    role_count INTEGER;
    user_role_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO user_count FROM users;
    SELECT COUNT(*) INTO admin_count FROM users WHERE system_role IN ('admin', 'master_admin');
    SELECT COUNT(*) INTO org_count FROM organizations;
    SELECT COUNT(*) INTO role_count FROM roles;
    SELECT COUNT(*) INTO user_role_count FROM user_roles;
    
    RAISE NOTICE '=== RBAC Migration Summary ===';
    RAISE NOTICE 'Total Users: %', user_count;
    RAISE NOTICE 'System Admin Users: %', admin_count;
    RAISE NOTICE 'Organizations: %', org_count;
    RAISE NOTICE 'Total Roles: %', role_count;
    RAISE NOTICE 'Total User Role Assignments: %', user_role_count;
    RAISE NOTICE '================================';
END $$;

-- Add comment for documentation
COMMENT ON COLUMN organizations.industry_template_id IS 'Reference to the industry template used for this organization';