-- Add tools column to ai_agents and campaigns tables for per-agent tool configuration
-- NULL = use default tools (preserves existing behavior)
-- JSONB array = custom tools for this specific agent

-- Add tools column to ai_agents table
ALTER TABLE ai_agents 
ADD COLUMN IF NOT EXISTS tools JSONB DEFAULT NULL;

COMMENT ON COLUMN ai_agents.tools IS 'Custom UltraVox tools for this agent. NULL = use default tools. JSONB array of tool configurations.';

-- Add tools column to campaigns table
ALTER TABLE campaigns 
ADD COLUMN IF NOT EXISTS tools JSONB DEFAULT NULL;

COMMENT ON COLUMN campaigns.tools IS 'Custom UltraVox tools for this campaign. NULL = use default tools. JSONB array of tool configurations.';

-- Create index for tools column (useful for queries filtering by tools)
CREATE INDEX IF NOT EXISTS idx_ai_agents_tools ON ai_agents USING GIN (tools);
CREATE INDEX IF NOT EXISTS idx_campaigns_tools ON campaigns USING GIN (tools);
