-- Fix Mike Morse Organization and Add Law Firm Templates
-- Run this entire script in your Supabase SQL Editor

-- Step 1: Update Mike Morse organization from mortgage to law firm
UPDATE organizations 
SET organization_type = 'lawyer',
    industry = 'lawyer'
WHERE name = 'Mike Morse' 
   OR id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';

-- Verify the update
SELECT id, name, organization_type, industry 
FROM organizations 
WHERE name = 'Mike Morse';

-- Step 2: Add law firm role templates (if they don't exist)
-- These are system templates available to all law firms

-- Law Firm Admin
INSERT INTO roles (
    name, 
    slug, 
    description, 
    is_system_template, 
    is_active, 
    permissions_locked, 
    organization_id,
    is_default
) VALUES (
    'Law Firm Admin',
    'law_admin',
    'Administrative access for law firm organizations',
    true,
    true,
    true,
    NULL,
    false
) ON CONFLICT (slug) DO NOTHING;

-- Attorney
INSERT INTO roles (
    name,
    slug,
    description,
    is_system_template,
    is_active,
    permissions_locked,
    organization_id,
    is_default
) VALUES (
    'Attorney',
    'attorney',
    'Attorney role for law firm organizations',
    true,
    true,
    true,
    NULL,
    false
) ON CONFLICT (slug) DO NOTHING;

-- Paralegal
INSERT INTO roles (
    name,
    slug,
    description,
    is_system_template,
    is_active,
    permissions_locked,
    organization_id,
    is_default
) VALUES (
    'Paralegal',
    'paralegal',
    'Paralegal role for law firm organizations',
    true,
    true,
    true,
    NULL,
    false
) ON CONFLICT (slug) DO NOTHING;

-- Receptionist
INSERT INTO roles (
    name,
    slug,
    description,
    is_system_template,
    is_active,
    permissions_locked,
    organization_id,
    is_default
) VALUES (
    'Receptionist',
    'receptionist',
    'Receptionist role for law firm organizations',
    true,
    true,
    true,
    NULL,
    false
) ON CONFLICT (slug) DO NOTHING;

-- Law Firm User
INSERT INTO roles (
    name,
    slug,
    description,
    is_system_template,
    is_active,
    permissions_locked,
    organization_id,
    is_default
) VALUES (
    'Law Firm User',
    'law_user',
    'Basic user role for law firm organizations',
    true,
    true,
    true,
    NULL,
    false
) ON CONFLICT (slug) DO NOTHING;

-- Step 3: Verify the law firm templates were created
SELECT name, slug, is_system_template, description
FROM roles 
WHERE is_system_template = true
ORDER BY name;

-- Step 4: Clean up the unused role_templates table if it exists
DROP TABLE IF EXISTS role_templates CASCADE;

-- Final verification - Check Mike Morse organization is now a law firm
SELECT 'Mike Morse is now configured as:' as status, 
       name,
       organization_type,
       industry
FROM organizations 
WHERE name = 'Mike Morse';

-- Final verification - Count law firm role templates
SELECT 'Law firm role templates created:' as status,
       COUNT(*) as template_count
FROM roles 
WHERE is_system_template = true 
  AND slug IN ('law_admin', 'attorney', 'paralegal', 'receptionist', 'law_user');