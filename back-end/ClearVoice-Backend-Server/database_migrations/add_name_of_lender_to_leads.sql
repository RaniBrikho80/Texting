-- Migration: Add name_of_lender column to leads table
-- Purpose: Support {{name_of_lender}} variable in campaign prompts
-- Execute manually in Supabase SQL Editor

-- Add name_of_lender column to leads table
ALTER TABLE leads 
ADD COLUMN IF NOT EXISTS name_of_lender VARCHAR(255);

-- Add index for potential filtering
CREATE INDEX IF NOT EXISTS idx_leads_name_of_lender ON leads(name_of_lender);

-- Add comment explaining the column
COMMENT ON COLUMN leads.name_of_lender IS 'Name of the lender/financial institution for this lead - used in campaign variable replacement';
