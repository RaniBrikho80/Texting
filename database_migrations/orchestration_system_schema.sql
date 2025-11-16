-- ============================================================================
-- AI Agent Orchestration System - Master/Sub-Agent Architecture
-- ============================================================================
-- Purpose: Enable master agents to spawn ephemeral sub-agents across voice/SMS/email
--          while maintaining unified consciousness via shared memory
-- 
-- Design Philosophy:
-- - ai_agents table = universal identity registry for ALL AI agents
-- - orchestration_enabled flag = isolation from existing features
-- - Master agents = persistent, hold all memory, orchestrate sub-agents
-- - Sub-agents = ephemeral, channel-specific, write back to master
-- - Complete backward compatibility with campaigns/receptionists/texting
-- ============================================================================

-- ============================================================================
-- STEP 1: Extend ai_agents table (additive only, zero breaking changes)
-- ============================================================================

-- Add orchestration capabilities to existing ai_agents table
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS orchestration_enabled BOOLEAN DEFAULT FALSE;
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS agent_class VARCHAR(50) DEFAULT 'legacy';
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS orchestration_config JSONB DEFAULT '{}';
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS max_concurrent_conversations INTEGER DEFAULT 10;
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS enabled_channels TEXT[] DEFAULT ARRAY['voice', 'sms'];

-- Add memory and context settings
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS memory_retention_days INTEGER DEFAULT 90;
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS context_window_size INTEGER DEFAULT 50;

-- Performance tracking
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS active_conversation_count INTEGER DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_ai_agents_orchestration_enabled ON ai_agents(orchestration_enabled) WHERE orchestration_enabled = TRUE;
CREATE INDEX IF NOT EXISTS idx_ai_agents_agent_class ON ai_agents(agent_class);

COMMENT ON COLUMN ai_agents.orchestration_enabled IS 'If true, uses master/sub-agent architecture. If false, uses legacy direct agent behavior (campaigns, receptionists).';
COMMENT ON COLUMN ai_agents.agent_class IS 'Agent classification: legacy, master, sub_agent';
COMMENT ON COLUMN ai_agents.orchestration_config IS 'Master agent configuration: personality, objectives, behavioral guidelines';
COMMENT ON COLUMN ai_agents.enabled_channels IS 'Channels this master agent can operate on: voice, sms, email';

-- ============================================================================
-- STEP 2: Conversation Tracking (active sub-agent sessions)
-- ============================================================================

CREATE TABLE IF NOT EXISTS agent_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Agent hierarchy
  master_agent_id UUID NOT NULL REFERENCES ai_agents(agent_id) ON DELETE CASCADE,
  sub_agent_id UUID REFERENCES ai_agents(agent_id) ON DELETE SET NULL,
  
  -- Context
  organization_id UUID NOT NULL REFERENCES organizations(organization_id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES portal_leads(lead_id) ON DELETE CASCADE,
  
  -- Conversation details
  conversation_id VARCHAR(255) UNIQUE NOT NULL,
  channel VARCHAR(20) NOT NULL,
  
  -- Status
  status VARCHAR(50) DEFAULT 'active',
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ended_at TIMESTAMP WITH TIME ZONE,
  duration_seconds INTEGER,
  
  -- Channel-specific identifiers
  call_id VARCHAR(255),
  sms_thread_id VARCHAR(255),
  email_thread_id VARCHAR(255),
  
  -- Contact info
  contact_phone VARCHAR(20),
  contact_email VARCHAR(255),
  
  -- Metadata
  metadata JSONB DEFAULT '{}',
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CHECK (channel IN ('voice', 'sms', 'email'))
);

CREATE INDEX IF NOT EXISTS idx_agent_conversations_master_agent ON agent_conversations(master_agent_id, status);
CREATE INDEX IF NOT EXISTS idx_agent_conversations_lead ON agent_conversations(lead_id, channel);
CREATE INDEX IF NOT EXISTS idx_agent_conversations_active ON agent_conversations(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_agent_conversations_channel_id ON agent_conversations(channel, call_id) WHERE call_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agent_conversations_started_at ON agent_conversations(started_at DESC);

COMMENT ON TABLE agent_conversations IS 'Tracks active sub-agent sessions for concurrent conversation management';
COMMENT ON COLUMN agent_conversations.master_agent_id IS 'The master agent orchestrating this conversation';
COMMENT ON COLUMN agent_conversations.sub_agent_id IS 'Ephemeral sub-agent spawned for this specific conversation (NULL if reusing master)';
COMMENT ON COLUMN agent_conversations.status IS 'active, completed, escalated, failed';

-- ============================================================================
-- STEP 3: Memory Events (hybrid write-back system)
-- ============================================================================

CREATE TABLE IF NOT EXISTS agent_memory_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Agent hierarchy
  master_agent_id UUID NOT NULL REFERENCES ai_agents(agent_id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES agent_conversations(id) ON DELETE CASCADE,
  
  -- Context
  organization_id UUID NOT NULL REFERENCES organizations(organization_id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES portal_leads(lead_id) ON DELETE CASCADE,
  
  -- Memory content
  event_type VARCHAR(50) NOT NULL,
  content TEXT NOT NULL,
  
  -- Channel context
  channel VARCHAR(20) NOT NULL,
  
  -- Metadata
  importance_score NUMERIC(3,2) DEFAULT 0.5,
  sentiment VARCHAR(20),
  extracted_entities JSONB DEFAULT '{}',
  
  -- Write-back strategy
  write_strategy VARCHAR(20) DEFAULT 'batch',
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CHECK (event_type IN ('key_fact', 'summary', 'preference', 'objection', 'commitment', 'sentiment_shift', 'escalation_trigger')),
  CHECK (write_strategy IN ('streaming', 'batch')),
  CHECK (importance_score >= 0 AND importance_score <= 1)
);

CREATE INDEX IF NOT EXISTS idx_agent_memory_events_master_agent ON agent_memory_events(master_agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_memory_events_lead ON agent_memory_events(lead_id, importance_score DESC);
CREATE INDEX IF NOT EXISTS idx_agent_memory_events_conversation ON agent_memory_events(conversation_id);
CREATE INDEX IF NOT EXISTS idx_agent_memory_events_type ON agent_memory_events(event_type, importance_score DESC);

COMMENT ON TABLE agent_memory_events IS 'Hybrid memory write-back: streaming key facts + batch summaries for efficiency at scale';
COMMENT ON COLUMN agent_memory_events.event_type IS 'Type of memory: key_fact (streaming), summary (batch), preference, objection, commitment, etc.';
COMMENT ON COLUMN agent_memory_events.importance_score IS '0-1 score for context prioritization (high score = include in limited context window)';
COMMENT ON COLUMN agent_memory_events.write_strategy IS 'streaming (real-time during conversation) or batch (written at conversation end)';

-- ============================================================================
-- STEP 4: Lead Contact Identifiers (cross-channel resolution)
-- ============================================================================

CREATE TABLE IF NOT EXISTS lead_contact_identifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES portal_leads(lead_id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(organization_id) ON DELETE CASCADE,
  
  -- Contact identifiers
  phone_number VARCHAR(20),
  email_address VARCHAR(255),
  
  -- Verification
  verified BOOLEAN DEFAULT FALSE,
  verified_at TIMESTAMP WITH TIME ZONE,
  
  -- Primary contact flags
  is_primary_phone BOOLEAN DEFAULT FALSE,
  is_primary_email BOOLEAN DEFAULT FALSE,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure uniqueness per lead
  UNIQUE(lead_id, phone_number),
  UNIQUE(lead_id, email_address)
);

CREATE INDEX IF NOT EXISTS idx_lead_contact_identifiers_lead_id ON lead_contact_identifiers(lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_contact_identifiers_phone ON lead_contact_identifiers(phone_number) WHERE phone_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_contact_identifiers_email ON lead_contact_identifiers(email_address) WHERE email_address IS NOT NULL;

COMMENT ON TABLE lead_contact_identifiers IS 'Maps phone numbers and emails to leads for cross-channel conversation stitching';

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Resolve lead_id from phone or email
CREATE OR REPLACE FUNCTION resolve_lead_from_contact(
  p_organization_id UUID,
  p_phone_number VARCHAR DEFAULT NULL,
  p_email_address VARCHAR DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_lead_id UUID;
BEGIN
  -- Try phone number first
  IF p_phone_number IS NOT NULL THEN
    SELECT lead_id INTO v_lead_id
    FROM lead_contact_identifiers
    WHERE organization_id = p_organization_id
      AND phone_number = p_phone_number
    LIMIT 1;
    
    IF v_lead_id IS NOT NULL THEN
      RETURN v_lead_id;
    END IF;
  END IF;
  
  -- Try email
  IF p_email_address IS NOT NULL THEN
    SELECT lead_id INTO v_lead_id
    FROM lead_contact_identifiers
    WHERE organization_id = p_organization_id
      AND email_address = p_email_address
    LIMIT 1;
    
    IF v_lead_id IS NOT NULL THEN
      RETURN v_lead_id;
    END IF;
  END IF;
  
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Get active conversations for a master agent
CREATE OR REPLACE FUNCTION get_master_agent_active_conversations(p_master_agent_id UUID)
RETURNS TABLE (
  conversation_id UUID,
  lead_id UUID,
  channel VARCHAR,
  started_at TIMESTAMP WITH TIME ZONE,
  duration_seconds INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ac.id AS conversation_id,
    ac.lead_id,
    ac.channel,
    ac.started_at,
    EXTRACT(EPOCH FROM (NOW() - ac.started_at))::INTEGER AS duration_seconds
  FROM agent_conversations ac
  WHERE ac.master_agent_id = p_master_agent_id
    AND ac.status = 'active'
  ORDER BY ac.started_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Get lead's conversation history with importance-weighted context
CREATE OR REPLACE FUNCTION get_lead_context_for_agent(
  p_lead_id UUID,
  p_master_agent_id UUID,
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
  event_id UUID,
  event_type VARCHAR,
  content TEXT,
  channel VARCHAR,
  importance_score NUMERIC,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ame.id AS event_id,
    ame.event_type,
    ame.content,
    ame.channel,
    ame.importance_score,
    ame.created_at
  FROM agent_memory_events ame
  WHERE ame.lead_id = p_lead_id
    AND ame.master_agent_id = p_master_agent_id
  ORDER BY ame.importance_score DESC, ame.created_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Unified timeline across all channels for a lead
CREATE OR REPLACE FUNCTION get_lead_unified_timeline(
  p_lead_id UUID,
  p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
  event_id UUID,
  event_source VARCHAR,
  event_type VARCHAR,
  channel VARCHAR,
  content TEXT,
  master_agent_id UUID,
  agent_name VARCHAR,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  (
    -- Memory events
    SELECT
      ame.id AS event_id,
      'memory_event'::VARCHAR AS event_source,
      ame.event_type,
      ame.channel,
      ame.content,
      ame.master_agent_id,
      aa.agent_name,
      ame.created_at
    FROM agent_memory_events ame
    JOIN ai_agents aa ON ame.master_agent_id = aa.id
    WHERE ame.lead_id = p_lead_id
  )
  UNION ALL
  (
    -- Conversation sessions
    SELECT
      ac.id AS event_id,
      'conversation'::VARCHAR AS event_source,
      ac.status AS event_type,
      ac.channel,
      'Conversation ' || ac.status AS content,
      ac.master_agent_id,
      aa.agent_name,
      ac.started_at AS created_at
    FROM agent_conversations ac
    JOIN ai_agents aa ON ac.master_agent_id = aa.id
    WHERE ac.lead_id = p_lead_id
  )
  ORDER BY created_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Auto-create contact identifiers when lead is created/updated
CREATE OR REPLACE FUNCTION auto_create_lead_contact_identifiers()
RETURNS TRIGGER AS $$
BEGIN
  -- Create phone identifier if provided
  IF NEW.phone IS NOT NULL THEN
    INSERT INTO lead_contact_identifiers (lead_id, organization_id, phone_number, is_primary_phone, verified)
    VALUES (NEW.id, NEW.organization_id, NEW.phone, TRUE, FALSE)
    ON CONFLICT (lead_id, phone_number) DO NOTHING;
  END IF;
  
  -- Create email identifier if provided
  IF NEW.email IS NOT NULL THEN
    INSERT INTO lead_contact_identifiers (lead_id, organization_id, email_address, is_primary_email, verified)
    VALUES (NEW.id, NEW.organization_id, NEW.email, TRUE, FALSE)
    ON CONFLICT (lead_id, email_address) DO NOTHING;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to portal_leads
DROP TRIGGER IF EXISTS trigger_auto_create_lead_contact_identifiers ON portal_leads;
CREATE TRIGGER trigger_auto_create_lead_contact_identifiers
  AFTER INSERT OR UPDATE OF phone, email ON portal_leads
  FOR EACH ROW
  EXECUTE FUNCTION auto_create_lead_contact_identifiers();

-- Update active conversation count on master agents
CREATE OR REPLACE FUNCTION update_master_agent_conversation_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'active' THEN
    UPDATE ai_agents
    SET active_conversation_count = active_conversation_count + 1
    WHERE id = NEW.master_agent_id;
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'active' AND NEW.status != 'active' THEN
    UPDATE ai_agents
    SET active_conversation_count = GREATEST(active_conversation_count - 1, 0)
    WHERE id = NEW.master_agent_id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_master_agent_conversation_count ON agent_conversations;
CREATE TRIGGER trigger_update_master_agent_conversation_count
  AFTER INSERT OR UPDATE OF status ON agent_conversations
  FOR EACH ROW
  EXECUTE FUNCTION update_master_agent_conversation_count();

-- ============================================================================
-- Migration Complete
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE 'AI Agent Orchestration System Schema Created';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Extended ai_agents with orchestration_enabled flag';
  RAISE NOTICE 'Created agent_conversations for sub-agent tracking';
  RAISE NOTICE 'Created agent_memory_events for hybrid write-back';
  RAISE NOTICE 'Created lead_contact_identifiers for cross-channel resolution';
  RAISE NOTICE 'Added helper functions for context retrieval';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Backward Compatibility: 100%% preserved';
  RAISE NOTICE 'Existing features will continue working unchanged';
  RAISE NOTICE 'orchestration_enabled=false agents use legacy behavior';
  RAISE NOTICE '========================================';
END$$;
