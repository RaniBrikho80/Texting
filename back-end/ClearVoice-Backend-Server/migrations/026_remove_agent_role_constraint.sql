-- Remove restrictive check constraints from ai_agents table
-- This allows for flexible agent roles, voice personas, and phone number formats

BEGIN;

-- Drop the existing check constraints that are too restrictive
ALTER TABLE ai_agents DROP CONSTRAINT IF EXISTS ai_agents_agent_role_check;
ALTER TABLE ai_agents DROP CONSTRAINT IF EXISTS ai_agents_voice_persona_check;
ALTER TABLE ai_agents DROP CONSTRAINT IF EXISTS valid_phone_number;

-- Add comments to document the changes
COMMENT ON COLUMN ai_agents.agent_role IS 'Agent role - flexible text field for various agent types (receptionist, customer_service, loan_specialist, etc.)';
COMMENT ON COLUMN ai_agents.voice_persona IS 'Voice persona/configuration - flexible field for voice IDs or personality types';
COMMENT ON COLUMN ai_agents.phone_number IS 'Phone number - flexible field for various phone number formats, placeholders, or NULL values';

COMMIT;