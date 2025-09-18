-- Migration 051: Fix Organization Admin Permissions for New Users
-- This fixes the issue where organization_admin roles don't have the required permissions
-- for organizations:read_features and organizations:read_features_own

-- Part 1: Fix the specific user's organization_admin role that is currently broken
INSERT INTO role_permissions (role_id, permission_id)
SELECT 
    r.id as role_id,
    p.id as permission_id
FROM roles r
CROSS JOIN permissions p
WHERE r.slug = 'organization_admin' 
    AND r.organization_id = '4607cc7d-0944-4386-8b94-f8a631949d45'
    AND p.name IN ('organizations:read_features', 'organizations:read_features_own')
    AND NOT EXISTS (
        SELECT 1 FROM role_permissions rp 
        WHERE rp.role_id = r.id AND rp.permission_id = p.id
    );

-- Part 2: Fix ALL organization_admin roles that are missing these critical permissions
-- This ensures any other organizations with the same issue are also fixed
INSERT INTO role_permissions (role_id, permission_id)
SELECT 
    r.id as role_id,
    p.id as permission_id
FROM roles r
CROSS JOIN permissions p
WHERE r.slug = 'organization_admin' 
    AND r.organization_id IS NOT NULL
    AND p.name IN ('organizations:read_features', 'organizations:read_features_own')
    AND NOT EXISTS (
        SELECT 1 FROM role_permissions rp 
        WHERE rp.role_id = r.id AND rp.permission_id = p.id
    );

-- Part 3: Also ensure the template organization_admin role has these permissions
-- This is for the base template used when creating new organization roles
INSERT INTO role_permissions (role_id, permission_id)
SELECT 
    r.id as role_id,
    p.id as permission_id
FROM roles r
CROSS JOIN permissions p
WHERE r.slug = 'organization_admin' 
    AND r.organization_id IS NULL
    AND r.is_system_template = true
    AND p.name IN ('organizations:read_features', 'organizations:read_features_own')
    AND NOT EXISTS (
        SELECT 1 FROM role_permissions rp 
        WHERE rp.role_id = r.id AND rp.permission_id = p.id
    );

-- Verification query to check the fix
-- Run this after the migration to verify permissions are properly assigned
/*
SELECT 
    o.name as organization_name,
    r.slug as role_slug,
    p.name as permission_name
FROM role_permissions rp
JOIN roles r ON rp.role_id = r.id
JOIN permissions p ON rp.permission_id = p.id
LEFT JOIN organizations o ON r.organization_id = o.id
WHERE r.slug = 'organization_admin' 
    AND p.name IN ('organizations:read_features', 'organizations:read_features_own')
ORDER BY o.name, p.name;
*/