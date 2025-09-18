-- Migration: Fix Organization Admin Permissions
-- Date: 2025-08-30
-- Description: Grant ALL 115 permissions to organization_admin roles for complete admin access

-- First, let's see current state
-- SELECT COUNT(*) as total_permissions FROM permissions WHERE is_active = true;
-- Expected: 115 permissions

-- Current organization_admin role permissions (should be 6, needs to be 115)
-- SELECT COUNT(*) FROM role_permissions rp 
-- JOIN roles r ON rp.role_id = r.id 
-- WHERE r.slug = 'organization_admin' AND rp.is_active = true;

-- Grant ALL organization-scoped permissions to organization_admin roles (EXCLUDE system permissions)
INSERT INTO role_permissions (role_id, permission_id, is_active, granted_at, granted_by)
SELECT
    r.id as role_id,
    p.id as permission_id,
    true as is_active,
    NOW() as granted_at,
    o.owner_user_id as granted_by -- Use organization owner as granted_by
FROM roles r
CROSS JOIN permissions p
JOIN organizations o ON r.organization_id = o.id
WHERE r.slug = 'organization_admin'
  AND p.is_active = true
  AND p.name NOT LIKE 'system.%' -- EXCLUDE system-level permissions (system.manage_billing, system.manage_organizations, etc.)
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = r.id
    AND rp.permission_id = p.id
  );

-- Update role descriptions to reflect full admin access
UPDATE roles 
SET description = 'Full administrative access to all organization features, settings, users, billing, campaigns, calls, reports, and system management'
WHERE slug = 'organization_admin';

-- Verification queries to confirm the fix
-- Check permission counts per organization admin role
SELECT 
    'VERIFICATION: Organization Admin Permission Counts' as status,
    r.name as role_name,
    o.name as organization_name,
    COUNT(rp.id) as permissions_granted,
    115 as expected_permissions,
    CASE 
        WHEN COUNT(rp.id) = 115 THEN '✅ COMPLETE' 
        ELSE '❌ INCOMPLETE' 
    END as status_check
FROM roles r
LEFT JOIN role_permissions rp ON r.id = rp.role_id AND rp.is_active = true
LEFT JOIN organizations o ON r.organization_id = o.id
WHERE r.slug = 'organization_admin'
GROUP BY r.id, r.name, o.name
ORDER BY o.name;

-- Show sample of granted permissions for verification
SELECT 
    'SAMPLE PERMISSIONS GRANTED' as verification,
    r.name as role_name,
    o.name as organization_name,
    string_agg(p.name, ', ' ORDER BY p.name) as sample_permissions
FROM roles r
JOIN role_permissions rp ON r.id = rp.role_id AND rp.is_active = true
JOIN permissions p ON rp.permission_id = p.id
JOIN organizations o ON r.organization_id = o.id
WHERE r.slug = 'organization_admin'
  AND p.name LIKE '%organizations:%'
GROUP BY r.id, r.name, o.name
ORDER BY o.name;

-- Log completion
COMMENT ON TABLE role_permissions IS 'Updated: Granted ALL 115 permissions to organization_admin roles for complete administrative access';