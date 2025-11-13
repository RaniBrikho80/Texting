-- Migration: Add prompt_injections_enabled flag to control dynamic content injection
-- Date: 2025-11-12
-- Description: Adds a boolean flag to organization_prompts (campaigns) and receptionist_configs 
--              (receptionists) tables allowing users to disable prompt injections for specific 
--              AI agents. Useful for complex custom prompts where automatic injections 
--              (phone book, conversation principles) interfere.

-- ========================================
-- 1. ADD COLUMN TO organization_prompts (for campaigns)
-- ========================================
ALTER TABLE organization_prompts
ADD COLUMN IF NOT EXISTS prompt_injections_enabled BOOLEAN DEFAULT true;

-- ========================================
-- 2. ADD COLUMN TO receptionist_configs (for receptionists)
-- ========================================
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS prompt_injections_enabled BOOLEAN DEFAULT true;

-- ========================================
-- 3. UPDATE EXISTING ROWS (backward compatibility)
-- ========================================
-- Ensure all existing campaign prompts have injections enabled
UPDATE organization_prompts
SET prompt_injections_enabled = true
WHERE prompt_injections_enabled IS NULL;

-- Ensure all existing receptionist prompts have injections enabled
UPDATE receptionist_configs
SET prompt_injections_enabled = true
WHERE prompt_injections_enabled IS NULL;

-- ========================================
-- 4. ADD COLUMN COMMENTS FOR DOCUMENTATION
-- ========================================
COMMENT ON COLUMN organization_prompts.prompt_injections_enabled IS 
'Controls whether dynamic content (phone book, conversation principles, etc.) is injected into the base prompt. 
Set to FALSE to use raw prompt only, useful for complex custom prompts that don''t need automatic enhancements.';

COMMENT ON COLUMN receptionist_configs.prompt_injections_enabled IS 
'Controls whether dynamic content (phone book, conversation principles, etc.) is injected into the base prompt. 
Set to FALSE to use raw prompt only, useful for complex custom prompts that don''t need automatic enhancements.';

-- ========================================
-- 5. CREATE INDEXES FOR PERFORMANCE
-- ========================================
-- Index for filtering campaign prompts by injection status
CREATE INDEX IF NOT EXISTS idx_organization_prompts_injections_enabled
ON organization_prompts(prompt_injections_enabled);

-- Index for filtering receptionist configs by injection status
CREATE INDEX IF NOT EXISTS idx_receptionist_configs_injections_enabled
ON receptionist_configs(prompt_injections_enabled);

-- ========================================
-- 6. VERIFICATION QUERIES (Optional - for testing)
-- ========================================
-- Uncomment to verify the migration:

-- Verify campaign prompts:
-- SELECT 
--     'Campaign prompts migration' as status, 
--     COUNT(*) as total_prompts,
--     COUNT(*) FILTER (WHERE prompt_injections_enabled = true) as injections_enabled,
--     COUNT(*) FILTER (WHERE prompt_injections_enabled = false) as injections_disabled
-- FROM organization_prompts;

-- Verify receptionist prompts:
-- SELECT 
--     'Receptionist configs migration' as status, 
--     COUNT(*) as total_configs,
--     COUNT(*) FILTER (WHERE prompt_injections_enabled = true) as injections_enabled,
--     COUNT(*) FILTER (WHERE prompt_injections_enabled = false) as injections_disabled
-- FROM receptionist_configs;
