-- Fix duplicate role slugs by consolidating to globally unique roles
-- This migration creates a proper RBAC system with:
-- 1. Globally unique role slugs
-- 2. Single role definitions that work across all organizations
-- 3. Organization context comes from user.organization_id, not duplicate roles

BEGIN;

-- ============================================================================
-- STEP 1: Create new global roles with unique slugs (if they don't exist)
-- ============================================================================

-- Global Organization Admin role
INSERT INTO roles (id, organization_id, name, slug, description, is_active, created_at, updated_at)
VALUES (
    gen_random_uuid(),
    NULL,  -- Global role
    'Organization Admin',
    'organization_admin',
    'Full administrative access to their organization',
    true,
    NOW(),
    NOW()
)
ON CONFLICT (organization_id, slug) DO NOTHING;

-- Global Team Member role  
INSERT INTO roles (id, organization_id, name, slug, description, is_active, created_at, updated_at)
VALUES (
    gen_random_uuid(),
    NULL,
    'Team Member', 
    'team_member',
    'Standard team member with basic access within their organization',
    true,
    NOW(),
    NOW()
)
ON CONFLICT (organization_id, slug) DO NOTHING;

-- Global Manager role
INSERT INTO roles (id, organization_id, name, slug, description, is_active, created_at, updated_at)
VALUES (
    gen_random_uuid(),
    NULL,
    'Manager',
    'manager', 
    'Management role with team oversight within their organization',
    true,
    NOW(),
    NOW()
)
ON CONFLICT (organization_id, slug) DO NOTHING;

-- Global Billing Admin role
INSERT INTO roles (id, organization_id, name, slug, description, is_active, created_at, updated_at)
VALUES (
    gen_random_uuid(),
    NULL,
    'Billing Admin',
    'billing_admin',
    'Manage billing and payments for their organization',
    true,
    NOW(),
    NOW()
)
ON CONFLICT (organization_id, slug) DO NOTHING;

-- Global User Manager role
INSERT INTO roles (id, organization_id, name, slug, description, is_active, created_at, updated_at)
VALUES (
    gen_random_uuid(),
    NULL,
    'User Manager',
    'user_manager',
    'Manage users and roles within their organization',
    true,
    NOW(),
    NOW()
)
ON CONFLICT (organization_id, slug) DO NOTHING;

-- Industry-specific global roles
INSERT INTO roles (id, organization_id, name, slug, description, is_active, created_at, updated_at)
VALUES (
    gen_random_uuid(),
    NULL,
    'Loan Officer',
    'loan_officer',
    'Handle mortgage applications and client relationships',
    true,
    NOW(),
    NOW()
)
ON CONFLICT (organization_id, slug) DO NOTHING;

INSERT INTO roles (id, organization_id, name, slug, description, is_active, created_at, updated_at)
VALUES (
    gen_random_uuid(),
    NULL,
    'Team Leader',
    'team_leader',
    'Lead a team and oversee operations',
    true,
    NOW(),
    NOW()
)
ON CONFLICT (organization_id, slug) DO NOTHING;

-- ============================================================================
-- STEP 2: Migrate users from organization-specific roles to global roles
-- ============================================================================

DO $$
DECLARE
    user_record RECORD;
    target_role_id UUID;
    old_role_slug VARCHAR;
BEGIN
    -- Migrate all users from organization-specific roles to global equivalents
    FOR user_record IN 
        SELECT DISTINCT ur.user_id, ur.role_id, r.slug, r.organization_id as role_org_id
        FROM user_roles ur
        JOIN roles r ON ur.role_id = r.id
        WHERE r.organization_id IS NOT NULL  -- Organization-specific roles
    LOOP
        old_role_slug := user_record.slug;
        
        -- Find the corresponding global role
        SELECT id INTO target_role_id
        FROM roles 
        WHERE organization_id IS NULL 
          AND slug = old_role_slug;
        
        IF target_role_id IS NOT NULL THEN
            -- Update user's role to the global equivalent
            UPDATE user_roles 
            SET role_id = target_role_id
            WHERE user_id = user_record.user_id 
              AND role_id = user_record.role_id;
            
            RAISE NOTICE 'Migrated user % from org-specific % role to global role %', 
                user_record.user_id, old_role_slug, target_role_id;
        ELSE
            RAISE WARNING 'No global role found for slug: %', old_role_slug;
        END IF;
    END LOOP;
END $$;

-- ============================================================================
-- STEP 3: Copy permissions from organization-specific roles to global roles
-- ============================================================================

DO $$
DECLARE
    role_slug_record RECORD;
    global_role_id UUID;
BEGIN
    -- For each unique role slug that had organization-specific instances
    FOR role_slug_record IN 
        SELECT DISTINCT r.slug
        FROM roles r
        WHERE r.organization_id IS NOT NULL
    LOOP
        -- Get the global role for this slug
        SELECT id INTO global_role_id
        FROM roles 
        WHERE organization_id IS NULL 
          AND slug = role_slug_record.slug;
        
        IF global_role_id IS NOT NULL THEN
            -- Copy all permissions from any organization-specific role to the global role
            INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
            SELECT DISTINCT gen_random_uuid(), global_role_id, rp.permission_id, NOW(), true
            FROM roles r
            JOIN role_permissions rp ON r.id = rp.role_id
            WHERE r.organization_id IS NOT NULL 
              AND r.slug = role_slug_record.slug
            ON CONFLICT (role_id, permission_id) DO NOTHING;
            
            RAISE NOTICE 'Copied permissions to global role: %', role_slug_record.slug;
        END IF;
    END LOOP;
END $$;

-- ============================================================================
-- STEP 4: Remove duplicate organization-specific roles and their permissions
-- ============================================================================

DO $$
DECLARE
    role_record RECORD;
    user_count INTEGER;
BEGIN
    -- Remove organization-specific roles (but keep global ones)
    FOR role_record IN 
        SELECT id, name, slug, organization_id
        FROM roles 
        WHERE organization_id IS NOT NULL
    LOOP
        -- Check if any users are still assigned (should be 0 after migration)
        SELECT COUNT(*) INTO user_count
        FROM user_roles
        WHERE role_id = role_record.id;
        
        IF user_count = 0 THEN
            -- Delete role permissions first
            DELETE FROM role_permissions WHERE role_id = role_record.id;
            
            -- Delete the role
            DELETE FROM roles WHERE id = role_record.id;
            
            RAISE NOTICE 'Removed duplicate role: % (org: %)', 
                role_record.slug, role_record.organization_id;
        ELSE
            RAISE WARNING 'Role % still has % users assigned!', 
                role_record.slug, user_count;
        END IF;
    END LOOP;
END $$;

-- ============================================================================
-- STEP 5: Clean up any remaining obsolete global roles with no users
-- ============================================================================

DO $$
DECLARE
    role_record RECORD;
    user_count INTEGER;
BEGIN
    -- Check obsolete global roles
    FOR role_record IN 
        SELECT id, name, slug 
        FROM roles 
        WHERE organization_id IS NULL 
          AND slug IN ('org_admin', 'agent', 'campaign_manager', 'did_manager', 'report_viewer')
    LOOP
        -- Count users assigned to this role
        SELECT COUNT(*) INTO user_count
        FROM user_roles
        WHERE role_id = role_record.id;
        
        IF user_count = 0 THEN
            RAISE NOTICE 'Removing obsolete global role: %', role_record.slug;
            
            -- Delete role permissions first
            DELETE FROM role_permissions WHERE role_id = role_record.id;
            
            -- Delete the role
            DELETE FROM roles WHERE id = role_record.id;
        ELSE
            RAISE NOTICE 'Keeping global role % - % users assigned', 
                role_record.slug, user_count;
        END IF;
    END LOOP;
END $$;

-- ============================================================================
-- STEP 6: Verify the cleanup and provide summary
-- ============================================================================

DO $$
DECLARE
    total_roles INTEGER;
    total_users_with_roles INTEGER;
    duplicate_slugs INTEGER;
    role_name TEXT;
    role_slug TEXT;
    role_scope TEXT;
    role_user_count INTEGER;
BEGIN
    -- Count total roles
    SELECT COUNT(*) INTO total_roles FROM roles;
    
    -- Count users with role assignments
    SELECT COUNT(DISTINCT user_id) INTO total_users_with_roles FROM user_roles;
    
    -- Check for any remaining duplicate slugs
    SELECT COUNT(*) INTO duplicate_slugs 
    FROM (
        SELECT slug, COUNT(*) as cnt 
        FROM roles 
        GROUP BY slug 
        HAVING COUNT(*) > 1
    ) duplicates;
    
    RAISE NOTICE '=== ROLE CLEANUP SUMMARY ===';
    RAISE NOTICE 'Total roles after cleanup: %', total_roles;
    RAISE NOTICE 'Users with role assignments: %', total_users_with_roles;
    RAISE NOTICE 'Duplicate slugs remaining: %', duplicate_slugs;
    
    IF duplicate_slugs = 0 THEN
        RAISE NOTICE 'SUCCESS: All role slugs are now unique!';
    ELSE
        RAISE WARNING 'WARNING: Still have duplicate slugs!';
    END IF;
    
    RAISE NOTICE '============================';
    
    -- Show final roles (using simpler approach)
    RAISE NOTICE 'Final roles in system:';
    FOR role_name, role_slug, role_scope, role_user_count IN 
        SELECT r.name, r.slug, 
               CASE WHEN r.organization_id IS NULL THEN 'GLOBAL' ELSE 'ORG-SPECIFIC' END as scope,
               COUNT(ur.user_id) as user_count
        FROM roles r
        LEFT JOIN user_roles ur ON r.id = ur.role_id
        GROUP BY r.id, r.name, r.slug, r.organization_id
        ORDER BY r.slug
    LOOP
        RAISE NOTICE '  % (%) - % - % users', 
            role_name, role_slug, role_scope, role_user_count;
    END LOOP;
END $$;

COMMIT;