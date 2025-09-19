-- Script to add law firm role templates to Supabase
-- Run this in your Supabase SQL Editor

-- First, check what system templates currently exist
SELECT name, slug, is_system_template 
FROM roles 
WHERE is_system_template = true
ORDER BY name;

-- Add Law Firm Admin template (clone permissions from any organization_admin)
DO $$
DECLARE
    new_role_id UUID;
    source_role_id UUID;
BEGIN
    -- Check if already exists
    IF NOT EXISTS (SELECT 1 FROM roles WHERE slug = 'law_admin' AND is_system_template = true) THEN
        -- Insert the new role
        INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
        VALUES ('Law Firm Admin', 'law_admin', 'Administrative access for law firm organizations', true, true, true, NULL)
        RETURNING id INTO new_role_id;
        
        -- Find a source organization_admin role to copy permissions from
        SELECT id INTO source_role_id
        FROM roles 
        WHERE slug = 'organization_admin' 
        AND is_active = true 
        LIMIT 1;
        
        -- Copy permissions if source found
        IF source_role_id IS NOT NULL THEN
            INSERT INTO role_permissions (role_id, permission_id, granted_by, granted_at)
            SELECT new_role_id, rp.permission_id, NULL, now()
            FROM role_permissions rp
            WHERE rp.role_id = source_role_id;
        END IF;
        
        RAISE NOTICE 'Created Law Firm Admin role template';
    ELSE
        RAISE NOTICE 'Law Firm Admin already exists';
    END IF;
END $$;

-- Add Attorney template (clone permissions from agent or create basic)
DO $$
DECLARE
    new_role_id UUID;
    source_role_id UUID;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM roles WHERE slug = 'attorney' AND is_system_template = true) THEN
        INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
        VALUES ('Attorney', 'attorney', 'Attorney role for law firm organizations', true, true, true, NULL)
        RETURNING id INTO new_role_id;
        
        -- Find agent role to copy from
        SELECT id INTO source_role_id
        FROM roles 
        WHERE slug = 'agent' 
        AND is_active = true 
        LIMIT 1;
        
        IF source_role_id IS NOT NULL THEN
            INSERT INTO role_permissions (role_id, permission_id, granted_by, granted_at)
            SELECT new_role_id, rp.permission_id, NULL, now()
            FROM role_permissions rp
            WHERE rp.role_id = source_role_id;
        END IF;
        
        RAISE NOTICE 'Created Attorney role template';
    ELSE
        RAISE NOTICE 'Attorney already exists';
    END IF;
END $$;

-- Add Paralegal template (clone permissions from agent or create basic)
DO $$
DECLARE
    new_role_id UUID;
    source_role_id UUID;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM roles WHERE slug = 'paralegal' AND is_system_template = true) THEN
        INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
        VALUES ('Paralegal', 'paralegal', 'Paralegal role for law firm organizations', true, true, true, NULL)
        RETURNING id INTO new_role_id;
        
        -- Find agent role to copy from
        SELECT id INTO source_role_id
        FROM roles 
        WHERE slug = 'agent' 
        AND is_active = true 
        LIMIT 1;
        
        IF source_role_id IS NOT NULL THEN
            INSERT INTO role_permissions (role_id, permission_id, granted_by, granted_at)
            SELECT new_role_id, rp.permission_id, NULL, now()
            FROM role_permissions rp
            WHERE rp.role_id = source_role_id;
        END IF;
        
        RAISE NOTICE 'Created Paralegal role template';
    ELSE
        RAISE NOTICE 'Paralegal already exists';
    END IF;
END $$;

-- Add Receptionist template (clone permissions from agent or user)
DO $$
DECLARE
    new_role_id UUID;
    source_role_id UUID;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM roles WHERE slug = 'receptionist' AND is_system_template = true) THEN
        INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
        VALUES ('Receptionist', 'receptionist', 'Receptionist role for law firm organizations', true, true, true, NULL)
        RETURNING id INTO new_role_id;
        
        -- Find user role to copy from
        SELECT id INTO source_role_id
        FROM roles 
        WHERE slug IN ('user', 'agent')
        AND is_active = true 
        LIMIT 1;
        
        IF source_role_id IS NOT NULL THEN
            INSERT INTO role_permissions (role_id, permission_id, granted_by, granted_at)
            SELECT new_role_id, rp.permission_id, NULL, now()
            FROM role_permissions rp
            WHERE rp.role_id = source_role_id;
        END IF;
        
        RAISE NOTICE 'Created Receptionist role template';
    ELSE
        RAISE NOTICE 'Receptionist already exists';
    END IF;
END $$;

-- Add Law Firm User template (clone permissions from user)
DO $$
DECLARE
    new_role_id UUID;
    source_role_id UUID;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM roles WHERE slug = 'law_user' AND is_system_template = true) THEN
        INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
        VALUES ('Law Firm User', 'law_user', 'Basic user role for law firm organizations', true, true, true, NULL)
        RETURNING id INTO new_role_id;
        
        -- Find user role to copy from
        SELECT id INTO source_role_id
        FROM roles 
        WHERE slug = 'user' 
        AND is_active = true 
        LIMIT 1;
        
        IF source_role_id IS NOT NULL THEN
            INSERT INTO role_permissions (role_id, permission_id, granted_by, granted_at)
            SELECT new_role_id, rp.permission_id, NULL, now()
            FROM role_permissions rp
            WHERE rp.role_id = source_role_id;
        ELSE
            -- If no user role found, try to find any basic role
            SELECT id INTO source_role_id
            FROM roles 
            WHERE is_active = true 
            AND slug != 'master_admin'
            LIMIT 1;
            
            IF source_role_id IS NOT NULL THEN
                INSERT INTO role_permissions (role_id, permission_id, granted_by, granted_at)
                SELECT new_role_id, rp.permission_id, NULL, now()
                FROM role_permissions rp
                WHERE rp.role_id = source_role_id;
            END IF;
        END IF;
        
        RAISE NOTICE 'Created Law Firm User role template';
    ELSE
        RAISE NOTICE 'Law Firm User already exists';
    END IF;
END $$;

-- Verify all law firm templates were created
SELECT name, slug, description, is_system_template 
FROM roles 
WHERE is_system_template = true
ORDER BY name;

-- Also clean up the unused role_templates table if it exists
DROP TABLE IF EXISTS role_templates CASCADE;