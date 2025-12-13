-- Migration: Add persona_name to ai_agents table
-- This field stores the friendly name the AI agent uses to introduce itself
-- For example: "Sarah", "Mike from Lojiq", "Your AI Assistant Alex"

-- Add persona_name column to ai_agents
ALTER TABLE ai_agents 
ADD COLUMN IF NOT EXISTS persona_name VARCHAR(100);

-- Add comment explaining the field
COMMENT ON COLUMN ai_agents.persona_name IS 'The friendly name the AI agent uses to introduce itself to callers and representatives';

-- Update existing agents to use agent_name as default persona_name if not set
-- This is a safe migration that preserves existing behavior
UPDATE ai_agents 
SET persona_name = agent_name 
WHERE persona_name IS NULL;
