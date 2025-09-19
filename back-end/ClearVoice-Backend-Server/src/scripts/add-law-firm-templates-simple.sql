-- Simple script to add law firm role templates to Supabase
-- Run this in your Supabase SQL Editor

-- Add Law Firm Admin template
INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
VALUES ('Law Firm Admin', 'law_admin', 'Administrative access for law firm organizations', true, true, true, NULL)
ON CONFLICT (slug) DO NOTHING;

-- Add Attorney template
INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
VALUES ('Attorney', 'attorney', 'Attorney role for law firm organizations', true, true, true, NULL)
ON CONFLICT (slug) DO NOTHING;

-- Add Paralegal template
INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
VALUES ('Paralegal', 'paralegal', 'Paralegal role for law firm organizations', true, true, true, NULL)
ON CONFLICT (slug) DO NOTHING;

-- Add Receptionist template
INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
VALUES ('Receptionist', 'receptionist', 'Receptionist role for law firm organizations', true, true, true, NULL)
ON CONFLICT (slug) DO NOTHING;

-- Add Law Firm User template
INSERT INTO roles (name, slug, description, is_system_template, is_active, permissions_locked, organization_id)
VALUES ('Law Firm User', 'law_user', 'Basic user role for law firm organizations', true, true, true, NULL)
ON CONFLICT (slug) DO NOTHING;

-- Verify they were created
SELECT name, slug, is_system_template 
FROM roles 
WHERE is_system_template = true
ORDER BY name;