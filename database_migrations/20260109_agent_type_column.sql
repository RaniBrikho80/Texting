-- Migration: Add Agent Type Column to receptionist_configs
-- Purpose: Unify receptionist and custom agent storage in the same table
-- Date: 2026-01-09
-- 
-- This allows both AI Receptionists and Custom Agents to be stored in the same table
-- with identical configuration options. The only difference is handled by prompt engineers
-- who can assign additional tools for custom agents.

-- Add agent_type column to receptionist_configs
-- Default to 'receptionist' for backward compatibility with existing records
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS agent_type VARCHAR(50) DEFAULT 'receptionist';

-- Add check constraint for valid agent types
ALTER TABLE receptionist_configs
DROP CONSTRAINT IF EXISTS receptionist_configs_agent_type_check;

ALTER TABLE receptionist_configs
ADD CONSTRAINT receptionist_configs_agent_type_check 
CHECK (agent_type IN ('receptionist', 'custom'));

-- Update existing records to have 'receptionist' type (in case any are NULL)
UPDATE receptionist_configs 
SET agent_type = 'receptionist' 
WHERE agent_type IS NULL;

-- Add comment explaining the column
COMMENT ON COLUMN receptionist_configs.agent_type IS 'Type of agent: receptionist (standard AI receptionist) or custom (premium custom agent with additional tools)';

-- Create index for efficient filtering by agent type
CREATE INDEX IF NOT EXISTS idx_receptionist_configs_agent_type 
ON receptionist_configs(agent_type);

-- Also update ai_agents table to have consistent agent_type values
-- This ensures ai_agents.agent_type aligns with receptionist_configs.agent_type
-- Note: ai_agents already has an agent_type column, just ensure custom agents use 'custom'
