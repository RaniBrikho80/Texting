-- Migration: Update Organization Prompts for Receptionist Support
-- Date: 2025-01-20
-- Description: Adds new columns and indexes to organization_prompts table for receptionist and agent type support

-- ========================================
-- 1. ALTER organization_prompts TABLE
-- ========================================
-- Add new columns to existing organization_prompts table
ALTER TABLE organization_prompts
ADD COLUMN IF NOT EXISTS prompt_type VARCHAR(50) DEFAULT 'inbound',
ADD COLUMN IF NOT EXISTS agent_type VARCHAR(50),
ADD COLUMN IF NOT EXISTS template_variables JSONB DEFAULT '{}',
ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

-- Add CHECK constraint for prompt_type values
DO $$
BEGIN
    -- Check if constraint doesn't exist before adding
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'chk_organization_prompts_prompt_type'
        AND table_name = 'organization_prompts'
    ) THEN
        ALTER TABLE organization_prompts
        ADD CONSTRAINT chk_organization_prompts_prompt_type
        CHECK (prompt_type IN ('inbound', 'outbound', 'receptionist'));
    END IF;
END $$;

-- ========================================
-- 2. CREATE INDEXES FOR EFFICIENT QUERIES
-- ========================================
-- Create composite index for organization_id, prompt_type, and is_active
CREATE INDEX IF NOT EXISTS idx_organization_prompts_org_prompt_active
ON organization_prompts(organization_id, prompt_type, is_active);

-- Create composite index for organization_id, agent_type, and is_active
CREATE INDEX IF NOT EXISTS idx_organization_prompts_org_agent_active
ON organization_prompts(organization_id, agent_type, is_active);

-- Create index for is_active for prompt versioning queries
CREATE INDEX IF NOT EXISTS idx_organization_prompts_is_active
ON organization_prompts(is_active);

-- Create index for prompt_type for filtering queries
CREATE INDEX IF NOT EXISTS idx_organization_prompts_prompt_type
ON organization_prompts(prompt_type);

-- Create index for agent_type for filtering queries
CREATE INDEX IF NOT EXISTS idx_organization_prompts_agent_type
ON organization_prompts(agent_type);

-- ========================================
-- 3. ADD COMMENTS FOR DOCUMENTATION
-- ========================================
-- Add comments for new columns
COMMENT ON COLUMN organization_prompts.prompt_type IS 'Type of prompt: inbound (default), outbound, or receptionist';
COMMENT ON COLUMN organization_prompts.agent_type IS 'Type of agent this prompt is for (e.g., sales, support, receptionist)';
COMMENT ON COLUMN organization_prompts.template_variables IS 'JSONB object storing dynamic values used in prompt templates';
COMMENT ON COLUMN organization_prompts.is_active IS 'Whether this prompt version is active (for prompt versioning)';

-- ========================================
-- 4. UPDATE EXISTING DATA FOR BACKWARD COMPATIBILITY
-- ========================================
-- Set default values for existing rows to ensure backward compatibility
UPDATE organization_prompts
SET prompt_type = 'inbound'
WHERE prompt_type IS NULL;

UPDATE organization_prompts
SET is_active = true
WHERE is_active IS NULL;

UPDATE organization_prompts
SET template_variables = '{}'::jsonb
WHERE template_variables IS NULL;

-- ========================================
-- 5. CREATE TRIGGER FOR PROMPT VERSIONING
-- ========================================
-- Create or replace function to handle prompt versioning
CREATE OR REPLACE FUNCTION handle_prompt_versioning()
RETURNS TRIGGER AS $$
BEGIN
    -- When inserting a new active prompt, deactivate other prompts of the same type
    IF NEW.is_active = true THEN
        UPDATE organization_prompts
        SET is_active = false
        WHERE organization_id = NEW.organization_id
        AND prompt_type = NEW.prompt_type
        AND agent_type IS NOT DISTINCT FROM NEW.agent_type
        AND id != NEW.id
        AND is_active = true;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for prompt versioning
DROP TRIGGER IF EXISTS trigger_prompt_versioning ON organization_prompts;
CREATE TRIGGER trigger_prompt_versioning
    AFTER INSERT OR UPDATE OF is_active ON organization_prompts
    FOR EACH ROW
    WHEN (NEW.is_active = true)
    EXECUTE FUNCTION handle_prompt_versioning();

-- ========================================
-- 6. SAMPLE DATA FOR RECEPTIONIST PROMPTS (Optional)
-- ========================================
-- Uncomment below to insert sample receptionist prompt templates

/*
-- Sample receptionist prompt template
INSERT INTO organization_prompts (organization_id, prompt_type, agent_type, prompt, template_variables, is_active)
VALUES 
(
    '00000000-0000-0000-0000-000000000000', -- Replace with actual organization_id
    'receptionist',
    'receptionist',
    'You are {{receptionist_name}}, the AI receptionist for {{business_name}}. Be professional, helpful, and efficient in handling incoming calls. Your primary goal is to understand the caller''s needs and route them appropriately.',
    '{
        "receptionist_name": "Assistant",
        "business_name": "Example Business",
        "greeting_style": "professional",
        "transfer_options": ["sales", "support", "billing"]
    }'::jsonb,
    true
);
*/

-- ========================================
-- 7. VERIFICATION QUERIES (Optional - for testing)
-- ========================================

-- Uncomment these to verify the migration worked correctly:

-- SELECT 'New columns added' as status, COUNT(*) as new_columns 
-- FROM information_schema.columns 
-- WHERE table_name = 'organization_prompts' 
-- AND column_name IN ('prompt_type', 'agent_type', 'template_variables', 'is_active');

-- SELECT 'Indexes created' as status, COUNT(*) as index_count
-- FROM pg_indexes
-- WHERE tablename = 'organization_prompts'
-- AND indexname IN (
--     'idx_organization_prompts_org_prompt_active',
--     'idx_organization_prompts_org_agent_active',
--     'idx_organization_prompts_is_active',
--     'idx_organization_prompts_prompt_type',
--     'idx_organization_prompts_agent_type'
-- );

-- SELECT 'Check constraint added' as status, COUNT(*) as constraint_count
-- FROM information_schema.table_constraints
-- WHERE table_name = 'organization_prompts'
-- AND constraint_name = 'chk_organization_prompts_prompt_type';