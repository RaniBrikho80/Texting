-- Consolidate duplicate admin roles and ensure proper permissions
-- This migration:
-- 1. Migrates users from old 'org_admin' to 'organization_admin'
-- 2. Removes the old 'org_admin' role
-- 3. Ensures all roles have proper permissions assigned

BEGIN;

-- ============================================================================
-- STEP 1: Migrate users from old 'org_admin' to 'organization_admin'
-- ============================================================================

DO $$
DECLARE
    old_admin_role_id UUID;
    new_admin_role_id UUID;
    user_count INTEGER;
BEGIN
    -- Get role IDs
    SELECT id INTO old_admin_role_id FROM roles WHERE slug = 'org_admin' AND organization_id IS NULL;
    SELECT id INTO new_admin_role_id FROM roles WHERE slug = 'organization_admin' AND organization_id IS NULL;
    
    IF old_admin_role_id IS NOT NULL AND new_admin_role_id IS NOT NULL THEN
        -- Count users to migrate
        SELECT COUNT(*) INTO user_count FROM user_roles WHERE role_id = old_admin_role_id;
        
        IF user_count > 0 THEN
            -- Migrate users to the new role
            UPDATE user_roles 
            SET role_id = new_admin_role_id
            WHERE role_id = old_admin_role_id;
            
            RAISE NOTICE 'Migrated % users from org_admin to organization_admin', user_count;
        END IF;
        
        -- Copy permissions from old role to new role (if new role has fewer permissions)
        INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
        SELECT gen_random_uuid(), new_admin_role_id, rp.permission_id, NOW(), true
        FROM role_permissions rp
        WHERE rp.role_id = old_admin_role_id
        ON CONFLICT (role_id, permission_id) DO NOTHING;
        
        -- Remove old role permissions
        DELETE FROM role_permissions WHERE role_id = old_admin_role_id;
        
        -- Remove old role
        DELETE FROM roles WHERE id = old_admin_role_id;
        
        RAISE NOTICE 'Removed old org_admin role and consolidated with organization_admin';
    END IF;
END $$;

-- ============================================================================
-- STEP 2: Ensure all roles have proper permissions for mortgage company workflows
-- ============================================================================

DO $$
DECLARE
    loan_officer_role_id UUID;
    team_leader_role_id UUID;
    permission_count INTEGER;
BEGIN
    -- Assign comprehensive permissions to loan_officer role
    SELECT id INTO loan_officer_role_id FROM roles WHERE slug = 'loan_officer';
    
    IF loan_officer_role_id IS NOT NULL THEN
        INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
        SELECT gen_random_uuid(), loan_officer_role_id, p.id, NOW(), true
        FROM permissions p
        WHERE p.name IN (
            -- Core lead management
            'leads.view', 'leads.create', 'leads.update',
            'campaigns.view', 'campaign.view', 'view_campaigns',
            'campaigns:read_leads', 'campaigns.manage_leads',
            -- Portal access for client interaction
            'portal.leads.view', 'portal.leads.create', 'portal.leads.update',
            'portal.sms.view', 'portal.sms.send',
            'portal.tasks.view', 'portal.tasks.create', 'portal.tasks.update',
            -- Basic reporting
            'reports.view', 'view_reports', 'reporting.view',
            -- Call access
            'calls.view', 'transfers.view',
            -- DID access for making calls
            'dids.view', 'did.view', 'dids:read_own',
            -- Organization info
            'organization.view', 'organizations:read_features_own'
        )
        ON CONFLICT (role_id, permission_id) DO NOTHING;
        
        SELECT COUNT(*) INTO permission_count FROM role_permissions WHERE role_id = loan_officer_role_id;
        RAISE NOTICE 'Loan Officer role now has % permissions', permission_count;
    END IF;
    
    -- Assign enhanced permissions to team_leader role
    SELECT id INTO team_leader_role_id FROM roles WHERE slug = 'team_leader';
    
    IF team_leader_role_id IS NOT NULL THEN
        INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
        SELECT gen_random_uuid(), team_leader_role_id, p.id, NOW(), true
        FROM permissions p
        WHERE p.name IN (
            -- All loan officer permissions plus management
            'leads.view', 'leads.create', 'leads.update', 'leads.delete',
            'campaigns.view', 'campaign.view', 'view_campaigns',
            'campaigns.create', 'campaigns.update', 'campaigns.manage',
            'campaigns:read_leads', 'campaigns.manage_leads',
            -- Portal management
            'portal.leads.view', 'portal.leads.create', 'portal.leads.update', 'portal.leads.delete',
            'portal.sms.view', 'portal.sms.send', 'portal.sms.manage',
            'portal.tasks.view', 'portal.tasks.create', 'portal.tasks.update', 'portal.tasks.delete',
            'portal.analytics.view',
            -- Advanced reporting
            'reports.view', 'reports.create', 'view_reports', 'reporting.view', 'reporting.generate',
            -- Call management
            'calls.view', 'calls.manage', 'transfers.view', 'transfers.manage',
            -- Team management
            'users.view', 'user.view',
            -- DID management
            'dids.view', 'did.view', 'dids:read_own', 'dids.manage',
            -- Organization management
            'organization.view', 'organizations:read_features_own'
        )
        ON CONFLICT (role_id, permission_id) DO NOTHING;
        
        SELECT COUNT(*) INTO permission_count FROM role_permissions WHERE role_id = team_leader_role_id;
        RAISE NOTICE 'Team Leader role now has % permissions', permission_count;
    END IF;
END $$;

-- ============================================================================
-- STEP 3: Verify final role structure
-- ============================================================================

DO $$
DECLARE
    total_roles INTEGER;
    duplicate_slugs INTEGER;
    role_name TEXT;
    role_slug TEXT;
    role_user_count INTEGER;
    role_perm_count INTEGER;
BEGIN
    -- Count total roles
    SELECT COUNT(*) INTO total_roles FROM roles;
    
    -- Check for duplicate slugs
    SELECT COUNT(*) INTO duplicate_slugs 
    FROM (
        SELECT slug, COUNT(*) as cnt 
        FROM roles 
        GROUP BY slug 
        HAVING COUNT(*) > 1
    ) duplicates;
    
    RAISE NOTICE '=== FINAL RBAC STRUCTURE ===';
    RAISE NOTICE 'Total roles: %', total_roles;
    RAISE NOTICE 'Duplicate slugs: %', duplicate_slugs;
    
    IF duplicate_slugs = 0 THEN
        RAISE NOTICE 'SUCCESS: All role slugs are unique!';
    ELSE
        RAISE WARNING 'ERROR: Still have duplicate slugs!';
    END IF;
    
    RAISE NOTICE '';
    RAISE NOTICE 'Role breakdown:';
    
    FOR role_name, role_slug, role_user_count, role_perm_count IN 
        SELECT r.name, r.slug, 
               COUNT(DISTINCT ur.user_id) as user_count,
               COUNT(DISTINCT rp.permission_id) as perm_count
        FROM roles r
        LEFT JOIN user_roles ur ON r.id = ur.role_id
        LEFT JOIN role_permissions rp ON r.id = rp.role_id
        GROUP BY r.id, r.name, r.slug
        ORDER BY r.slug
    LOOP
        RAISE NOTICE '  % (%) - % users, % permissions', 
            role_name, role_slug, role_user_count, role_perm_count;
    END LOOP;
    
    RAISE NOTICE '============================';
END $$;

COMMIT;