-- Fix duplicate user_roles for law firm admin user
-- This removes the inactive duplicate role assignment

-- Delete the inactive user_role record for the law firm admin user
DELETE FROM user_roles 
WHERE id = '559d4669-3b19-42d6-8015-7f3102756f28'
AND is_active = false;

-- Verify the active law_firm_admin role remains
SELECT 
    ur.id,
    ur.user_id,
    ur.role_id,
    ur.organization_id,
    ur.is_active,
    r.slug as role_slug,
    r.name as role_name
FROM user_roles ur
JOIN roles r ON ur.role_id = r.id
WHERE ur.user_id = '4d42d9d5-fbb8-45bc-8665-33a821565821'
AND ur.organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';