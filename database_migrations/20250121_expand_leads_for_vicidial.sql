-- =====================================================
-- EXPAND LEADS TABLE FOR VICIDIAL INTEGRATION
-- Adds required fields for Vicidial webhook integration
-- Date: 2025-01-21
-- =====================================================

-- Add new columns to leads table for Vicidial integration
-- These fields are required by Vicidial CRM when creating leads via webhook

ALTER TABLE leads 
ADD COLUMN IF NOT EXISTS first_name VARCHAR(100),
ADD COLUMN IF NOT EXISTS last_name VARCHAR(100),
ADD COLUMN IF NOT EXISTS city VARCHAR(100),
ADD COLUMN IF NOT EXISTS state VARCHAR(2),
ADD COLUMN IF NOT EXISTS postal_code VARCHAR(10),
ADD COLUMN IF NOT EXISTS ssn VARCHAR(11);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_leads_first_name ON leads(first_name);
CREATE INDEX IF NOT EXISTS idx_leads_last_name ON leads(last_name);
CREATE INDEX IF NOT EXISTS idx_leads_city ON leads(city);
CREATE INDEX IF NOT EXISTS idx_leads_state ON leads(state);
CREATE INDEX IF NOT EXISTS idx_leads_postal_code ON leads(postal_code);

-- Add comments for documentation
COMMENT ON COLUMN leads.first_name IS 'Lead first name - used for Vicidial integration';
COMMENT ON COLUMN leads.last_name IS 'Lead last name - used for Vicidial integration';
COMMENT ON COLUMN leads.city IS 'Lead city - used for Vicidial integration';
COMMENT ON COLUMN leads.state IS 'Lead state abbreviation (2 chars) - used for Vicidial integration';
COMMENT ON COLUMN leads.postal_code IS 'Lead postal/zip code - used for Vicidial integration';
COMMENT ON COLUMN leads.ssn IS 'Lead SSN (encrypted in production) - used for Vicidial integration';

-- Note: The full_name column will remain for backward compatibility
-- When first_name and last_name are available, they take precedence
-- full_name can be used as a fallback or for display purposes

-- =====================================================
-- IMPORTANT: Run this migration manually in Supabase SQL Editor
-- or via your migration tool before deploying the code changes
-- =====================================================
