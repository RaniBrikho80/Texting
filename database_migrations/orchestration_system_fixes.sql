-- ============================================================================
-- Orchestration System Critical Fixes
-- ============================================================================
-- Purpose: Fix concurrency race conditions, UUID mismatches, and isolation gaps
-- ============================================================================

-- ============================================================================
-- FIX 1: Atomic Concurrency Management
-- ============================================================================

-- Function to atomically spawn a conversation (increments counter with lock)
CREATE OR REPLACE FUNCTION atomic_spawn_conversation(
  p_master_agent_id UUID,
  p_organization_id UUID,
  p_lead_id UUID,
  p_conversation_id VARCHAR,
  p_channel VARCHAR,
  p_contact_phone VARCHAR DEFAULT NULL,
  p_contact_email VARCHAR DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
  conversation_record agent_conversations,
  allowed BOOLEAN,
  reason TEXT
) AS $$
DECLARE
  v_agent RECORD;
  v_conversation agent_conversations;
BEGIN
  -- Lock the agent row for update (prevents race conditions)
  SELECT * INTO v_agent
  FROM ai_agents
  WHERE id = p_master_agent_id
  FOR UPDATE;
  
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::agent_conversations, FALSE, 'Agent not found';
    RETURN;
  END IF;
  
  -- Check if orchestration is enabled
  IF NOT v_agent.orchestration_enabled THEN
    RETURN QUERY SELECT NULL::agent_conversations, FALSE, 'Orchestration not enabled for this agent';
    RETURN;
  END IF;
  
  -- Check concurrent conversation limit
  IF v_agent.active_conversation_count >= v_agent.max_concurrent_conversations THEN
    RETURN QUERY SELECT NULL::agent_conversations, FALSE, 
      format('Max concurrent conversations reached (%s/%s)', v_agent.active_conversation_count, v_agent.max_concurrent_conversations);
    RETURN;
  END IF;
  
  -- Check if channel is enabled
  IF NOT (p_channel = ANY(v_agent.enabled_channels)) THEN
    RETURN QUERY SELECT NULL::agent_conversations, FALSE, 
      format('Channel %s not enabled for this agent', p_channel);
    RETURN;
  END IF;
  
  -- Create conversation record
  INSERT INTO agent_conversations (
    master_agent_id,
    organization_id,
    lead_id,
    conversation_id,
    channel,
    contact_phone,
    contact_email,
    metadata,
    status
  ) VALUES (
    p_master_agent_id,
    p_organization_id,
    p_lead_id,
    p_conversation_id,
    p_channel,
    p_contact_phone,
    p_contact_email,
    p_metadata,
    'active'
  )
  RETURNING * INTO v_conversation;
  
  -- Atomically increment counter
  UPDATE ai_agents
  SET active_conversation_count = active_conversation_count + 1
  WHERE id = p_master_agent_id;
  
  RETURN QUERY SELECT v_conversation, TRUE, 'Success';
  
EXCEPTION
  WHEN OTHERS THEN
    RETURN QUERY SELECT NULL::agent_conversations, FALSE, SQLERRM;
END;
$$ LANGUAGE plpgsql;

-- Function to atomically end a conversation (decrements counter)
CREATE OR REPLACE FUNCTION atomic_end_conversation(
  p_conversation_id VARCHAR,
  p_end_status VARCHAR DEFAULT 'completed'
)
RETURNS agent_conversations AS $$
DECLARE
  v_conversation agent_conversations;
  v_duration_seconds INTEGER;
BEGIN
  -- Get and lock conversation
  SELECT * INTO v_conversation
  FROM agent_conversations
  WHERE conversation_id = p_conversation_id
  FOR UPDATE;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation not found: %', p_conversation_id;
  END IF;
  
  IF v_conversation.status != 'active' THEN
    RAISE EXCEPTION 'Conversation already ended with status: %', v_conversation.status;
  END IF;
  
  -- Calculate duration
  v_duration_seconds := EXTRACT(EPOCH FROM (NOW() - v_conversation.started_at))::INTEGER;
  
  -- Update conversation
  UPDATE agent_conversations
  SET 
    status = p_end_status,
    ended_at = NOW(),
    duration_seconds = v_duration_seconds
  WHERE id = v_conversation.id
  RETURNING * INTO v_conversation;
  
  -- Atomically decrement counter
  UPDATE ai_agents
  SET active_conversation_count = GREATEST(active_conversation_count - 1, 0)
  WHERE id = v_conversation.master_agent_id;
  
  RETURN v_conversation;
  
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION atomic_spawn_conversation IS 'Atomically creates conversation and increments counter - prevents race conditions';
COMMENT ON FUNCTION atomic_end_conversation IS 'Atomically ends conversation and decrements counter - prevents stale counts';

-- ============================================================================
-- FIX 2: UUID Foreign Key Alignment
-- ============================================================================

-- Update agent_memory_events to use conversation UUID (not string)
ALTER TABLE agent_memory_events 
  DROP CONSTRAINT IF EXISTS agent_memory_events_conversation_id_fkey;

-- Rename the column to be clearer
ALTER TABLE agent_memory_events 
  RENAME COLUMN conversation_id TO conversation_uuid;

-- Make conversation_uuid NOT NULL to prevent orphaned memories
ALTER TABLE agent_memory_events 
  ALTER COLUMN conversation_uuid SET NOT NULL;

-- Add proper foreign key
ALTER TABLE agent_memory_events
  ADD CONSTRAINT agent_memory_events_conversation_uuid_fkey
  FOREIGN KEY (conversation_uuid) REFERENCES agent_conversations(id) ON DELETE CASCADE;

-- Add index
CREATE INDEX IF NOT EXISTS idx_agent_memory_events_conversation_uuid 
  ON agent_memory_events(conversation_uuid);

COMMENT ON COLUMN agent_memory_events.conversation_uuid IS 'FK to agent_conversations.id (UUID), not the string conversation_id - REQUIRED';

-- Helper function to get conversation UUID from string ID
CREATE OR REPLACE FUNCTION get_conversation_uuid(p_conversation_id VARCHAR)
RETURNS UUID AS $$
DECLARE
  v_uuid UUID;
BEGIN
  SELECT id INTO v_uuid
  FROM agent_conversations
  WHERE conversation_id = p_conversation_id;
  
  RETURN v_uuid;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FIX 3: Isolation Enforcement
-- ============================================================================

-- Add check constraint to prevent accidental orchestration leakage
ALTER TABLE ai_agents 
  ADD CONSTRAINT check_orchestration_channels 
  CHECK (
    (orchestration_enabled = FALSE) OR 
    (orchestration_enabled = TRUE AND enabled_channels IS NOT NULL AND array_length(enabled_channels, 1) > 0)
  );

-- Function to verify agent isolation before operations
CREATE OR REPLACE FUNCTION verify_agent_orchestration_mode(
  p_agent_id UUID,
  p_expected_mode BOOLEAN
)
RETURNS BOOLEAN AS $$
DECLARE
  v_orchestration_enabled BOOLEAN;
BEGIN
  SELECT orchestration_enabled INTO v_orchestration_enabled
  FROM ai_agents
  WHERE id = p_agent_id;
  
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  
  RETURN v_orchestration_enabled = p_expected_mode;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION verify_agent_orchestration_mode IS 'Guards operations to ensure legacy/orchestration isolation';

-- View for legacy agents only (for existing code paths)
CREATE OR REPLACE VIEW legacy_ai_agents AS
SELECT * FROM ai_agents
WHERE orchestration_enabled = FALSE OR orchestration_enabled IS NULL;

-- View for orchestrated agents only
CREATE OR REPLACE VIEW orchestrated_ai_agents AS
SELECT * FROM ai_agents
WHERE orchestration_enabled = TRUE;

COMMENT ON VIEW legacy_ai_agents IS 'Read-only view for existing campaign/receptionist code - ensures isolation';
COMMENT ON VIEW orchestrated_ai_agents IS 'Orchestration system agents only';

-- ============================================================================
-- FIX 4: Update existing triggers to use new atomic functions
-- ============================================================================

-- Remove old trigger that caused race conditions
DROP TRIGGER IF EXISTS trigger_update_master_agent_conversation_count ON agent_conversations;
DROP FUNCTION IF EXISTS update_master_agent_conversation_count();

-- New triggers are handled by atomic functions above

-- ============================================================================
-- Data Migration: Reset stale conversation counts
-- ============================================================================

-- Recalculate accurate conversation counts from actual data
UPDATE ai_agents aa
SET active_conversation_count = (
  SELECT COUNT(*)
  FROM agent_conversations ac
  WHERE ac.master_agent_id = aa.id
    AND ac.status = 'active'
)
WHERE orchestration_enabled = TRUE;

-- ============================================================================
-- Migration Complete
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Orchestration System Fixes Applied';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'FIX 1: Atomic concurrency management functions created';
  RAISE NOTICE 'FIX 2: UUID foreign key alignment corrected';
  RAISE NOTICE 'FIX 3: Isolation views and guards added';
  RAISE NOTICE 'FIX 4: Stale conversation counts reset';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'IMPORTANT: Update service code to use:';
  RAISE NOTICE '- atomic_spawn_conversation() instead of manual INSERT';
  RAISE NOTICE '- atomic_end_conversation() instead of manual UPDATE';
  RAISE NOTICE '- conversation_uuid (not conversation_id) in memory writes';
  RAISE NOTICE '========================================';
END$$;
