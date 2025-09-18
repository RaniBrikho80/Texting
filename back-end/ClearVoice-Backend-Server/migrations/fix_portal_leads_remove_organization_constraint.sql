-- Fix Portal Leads Table - Remove Organization Constraint
-- This migration removes the organization_id requirement from portal_leads table
-- since leads are managed by ClearVoice employees, not scoped to specific organizations

-- First, drop the foreign key constraint
ALTER TABLE portal_leads 
DROP CONSTRAINT IF EXISTS portal_leads_organization_id_fkey;

-- Drop the NOT NULL constraint on organization_id
ALTER TABLE portal_leads 
ALTER COLUMN organization_id DROP NOT NULL;

-- Make organization_id optional by setting existing records to NULL if needed
-- (This is safe since the portal manages all leads globally)
UPDATE portal_leads 
SET organization_id = NULL 
WHERE organization_id IS NOT NULL;

-- Add a comment to clarify the purpose
COMMENT ON TABLE portal_leads IS 'ClearVoice internal lead management system for prospective clients';
COMMENT ON COLUMN portal_leads.organization_id IS 'Optional: can be set when lead converts to actual organization';
COMMENT ON COLUMN portal_leads.organization_name IS 'Name of the prospective client organization';