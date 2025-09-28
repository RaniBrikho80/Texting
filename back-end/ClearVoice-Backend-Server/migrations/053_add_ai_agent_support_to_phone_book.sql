-- Migration: Add AI agent support to phone book system
-- Date: 2025-09-28
-- Description: Add ai_agent_id columns to phone_book_categories and phone_book_entries 
--              to support universal phone book creation for all agent types

-- Add ai_agent_id column to phone_book_categories
ALTER TABLE phone_book_categories 
ADD COLUMN ai_agent_id UUID REFERENCES ai_agents(agent_id);

-- Add ai_agent_id column to phone_book_entries
ALTER TABLE phone_book_entries 
ADD COLUMN ai_agent_id UUID REFERENCES ai_agents(agent_id);

-- Add check constraint to ensure exactly one of receptionist_config_id or ai_agent_id is set
ALTER TABLE phone_book_categories 
ADD CONSTRAINT phone_book_categories_config_constraint 
CHECK (
    (receptionist_config_id IS NOT NULL AND ai_agent_id IS NULL) OR 
    (receptionist_config_id IS NULL AND ai_agent_id IS NOT NULL)
);

ALTER TABLE phone_book_entries 
ADD CONSTRAINT phone_book_entries_config_constraint 
CHECK (
    (receptionist_config_id IS NOT NULL AND ai_agent_id IS NULL) OR 
    (receptionist_config_id IS NULL AND ai_agent_id IS NOT NULL)
);

-- Create indexes for performance on new ai_agent_id columns
CREATE INDEX idx_phone_book_categories_ai_agent_id 
ON phone_book_categories(ai_agent_id) 
WHERE ai_agent_id IS NOT NULL;

CREATE INDEX idx_phone_book_entries_ai_agent_id 
ON phone_book_entries(ai_agent_id) 
WHERE ai_agent_id IS NOT NULL;

-- Create composite indexes for organization + agent queries
CREATE INDEX idx_phone_book_categories_org_ai_agent 
ON phone_book_categories(organization_id, ai_agent_id) 
WHERE ai_agent_id IS NOT NULL;

CREATE INDEX idx_phone_book_entries_org_ai_agent 
ON phone_book_entries(organization_id, ai_agent_id) 
WHERE ai_agent_id IS NOT NULL;

-- Add RLS policies for ai_agent_id access (similar to existing receptionist policies)
-- Categories policy for ai_agent access
CREATE POLICY "phone_book_categories_ai_agent_access" ON phone_book_categories
FOR ALL USING (
    ai_agent_id IS NOT NULL AND 
    organization_id = current_setting('app.current_organization_id')::uuid
);

-- Entries policy for ai_agent access  
CREATE POLICY "phone_book_entries_ai_agent_access" ON phone_book_entries
FOR ALL USING (
    ai_agent_id IS NOT NULL AND 
    organization_id = current_setting('app.current_organization_id')::uuid
);

-- Update existing policies to handle both receptionist and ai_agent cases
DROP POLICY IF EXISTS "phone_book_categories_org_access" ON phone_book_categories;
CREATE POLICY "phone_book_categories_org_access" ON phone_book_categories
FOR ALL USING (
    organization_id = current_setting('app.current_organization_id')::uuid
);

DROP POLICY IF EXISTS "phone_book_entries_org_access" ON phone_book_entries;
CREATE POLICY "phone_book_entries_org_access" ON phone_book_entries
FOR ALL USING (
    organization_id = current_setting('app.current_organization_id')::uuid
);

-- Add helpful comments
COMMENT ON COLUMN phone_book_categories.ai_agent_id IS 'Reference to AI agent for universal phone book support (mutually exclusive with receptionist_config_id)';
COMMENT ON COLUMN phone_book_entries.ai_agent_id IS 'Reference to AI agent for universal phone book support (mutually exclusive with receptionist_config_id)';