-- Grant FULL permissions to law_firm_admin role for Mike Morse organization
-- This gives law firm admins identical permissions to organization admins
-- Run this script in Supabase SQL Editor

-- First, let's verify the role exists
SELECT 'Law Firm Admin Role:' as description, id, name, slug FROM roles WHERE slug = 'law_firm_admin';

-- Grant ALL active permissions to law_firm_admin role
-- This gives law firm admins full access to the platform
INSERT INTO role_permissions (role_id, permission_id, created_at, updated_at)
SELECT 
    'c3a2887f-b473-4bab-b8ea-a8e5131afee0' as role_id,  -- law_firm_admin role ID
    p.id as permission_id,
    NOW() as created_at,
    NOW() as updated_at
FROM permissions p
WHERE p.is_active = true
ON CONFLICT DO NOTHING;

-- Verify the permissions were granted
SELECT 
    COUNT(*) as permission_count,
    'law_firm_admin' as role
FROM role_permissions rp
WHERE rp.role_id = 'c3a2887f-b473-4bab-b8ea-a8e5131afee0';

-- Show sample of granted permissions
SELECT 
    r.name as role_name,
    r.slug as role_slug,
    p.category,
    COUNT(*) as permissions_in_category
FROM role_permissions rp
JOIN roles r ON rp.role_id = r.id
JOIN permissions p ON rp.permission_id = p.id
WHERE r.slug = 'law_firm_admin'
GROUP BY r.name, r.slug, p.category
ORDER BY p.category;