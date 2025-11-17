-- ============================================================================
-- Portal AI Agent System - Critical Fixes
-- ============================================================================
-- Purpose: Address architectural gaps identified in review:
--          1. Multi-lead support via agent_lead_assignments table
--          2. Lead-centric memory keys for cross-modal continuity
--          3. Channel-agnostic conversation tracking
-- ============================================================================

-- ============================================================================
-- FIX 1: Multi-Lead Support
-- ============================================================================

-- Remove single-lead constraint from ai_agents
-- Keep assigned_lead_id for backwards compatibility but make it nullable and non-primary
ALTER TABLE ai_agents ALTER COLUMN assigned_lead_id DROP NOT NULL;
ALTER TABLE portal_leads ALTER COLUMN assigned_agent_id DROP NOT NULL;

-- Create agent-lead assignment join table
CREATE TABLE IF NOT EXISTS agent_lead_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES portal_leads(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Assignment details
  assigned_by UUID NOT NULL REFERENCES users(id),
  assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Status
  is_active BOOLEAN DEFAULT TRUE,
  deactivated_at TIMESTAMP WITH TIME ZONE,
  deactivated_by UUID REFERENCES users(id),
  deactivation_reason TEXT,
  
  -- Performance tracking
  total_interactions INTEGER DEFAULT 0,
  last_interaction_at TIMESTAMP WITH TIME ZONE,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure one active assignment per agent-lead pair
  UNIQUE(agent_id, lead_id, is_active)
);

CREATE INDEX IF NOT EXISTS idx_agent_lead_assignments_agent_id ON agent_lead_assignments(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_lead_assignments_lead_id ON agent_lead_assignments(lead_id);
CREATE INDEX IF NOT EXISTS idx_agent_lead_assignments_organization_id ON agent_lead_assignments(organization_id);
CREATE INDEX IF NOT EXISTS idx_agent_lead_assignments_active ON agent_lead_assignments(agent_id, is_active) WHERE is_active = TRUE;

COMMENT ON TABLE agent_lead_assignments IS 'Many-to-many relationship allowing AI agents to serve multiple leads';
COMMENT ON COLUMN agent_lead_assignments.is_active IS 'Whether this assignment is currently active - agents can be reassigned';

-- ============================================================================
-- FIX 2: Lead-Centric Memory Keys
-- ============================================================================

-- Add lead_id to agent_conversation_memory for channel-agnostic retrieval
ALTER TABLE agent_conversation_memory ADD COLUMN IF NOT EXISTS lead_id UUID REFERENCES portal_leads(id) ON DELETE SET NULL;
ALTER TABLE agent_conversation_memory ADD COLUMN IF NOT EXISTS contact_email VARCHAR(255);

-- Create composite index for lead-centric + channel retrieval
CREATE INDEX IF NOT EXISTS idx_agent_conversation_memory_lead_channel 
  ON agent_conversation_memory(lead_id, channel, conversation_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_agent_conversation_memory_lead_agent 
  ON agent_conversation_memory(lead_id, agent_id, conversation_timestamp DESC);

COMMENT ON COLUMN agent_conversation_memory.lead_id IS 'Link to portal lead for cross-modal memory retrieval';
COMMENT ON COLUMN agent_conversation_memory.contact_email IS 'Email address for email channel conversations';

-- ============================================================================
-- FIX 3: Channel Metadata for Timeline Assembly
-- ============================================================================

-- Add channel identifiers to conversation events
ALTER TABLE agent_conversation_events ADD COLUMN IF NOT EXISTS email_message_id VARCHAR(255);
ALTER TABLE agent_conversation_events ADD COLUMN IF NOT EXISTS channel_metadata JSONB DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_agent_conversation_events_email 
  ON agent_conversation_events(email_message_id) WHERE email_message_id IS NOT NULL;

COMMENT ON COLUMN agent_conversation_events.channel_metadata IS 'Flexible storage for channel-specific identifiers (email thread_id, SMS sid, etc)';

-- ============================================================================
-- FIX 4: Contact Resolution Table
-- ============================================================================

-- Create contact resolution mapping for cross-channel identity matching
CREATE TABLE IF NOT EXISTS lead_contact_identifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES portal_leads(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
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
CREATE INDEX IF NOT EXISTS idx_lead_contact_identifiers_phone ON lead_contact_identifiers(phone_number);
CREATE INDEX IF NOT EXISTS idx_lead_contact_identifiers_email ON lead_contact_identifiers(email_address);

COMMENT ON TABLE lead_contact_identifiers IS 'Maps phone numbers and emails to leads for cross-channel conversation stitching';

-- ============================================================================
-- HELPER FUNCTIONS FOR LEAD-CENTRIC MEMORY RETRIEVAL
-- ============================================================================

-- Function to get all conversation memory for a lead across all channels
CREATE OR REPLACE FUNCTION get_lead_conversation_history(p_lead_id UUID, p_limit INTEGER DEFAULT 10)
RETURNS TABLE (
  memory_id UUID,
  agent_id UUID,
  agent_name VARCHAR,
  channel VARCHAR,
  conversation_summary TEXT,
  sentiment_score NUMERIC,
  trust_level VARCHAR,
  conversation_timestamp TIMESTAMP WITH TIME ZONE,
  interaction_number INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    acm.id AS memory_id,
    acm.agent_id,
    aa.agent_name,
    acm.channel,
    acm.conversation_summary,
    acm.sentiment_score,
    acm.trust_level,
    acm.conversation_timestamp,
    acm.interaction_number
  FROM agent_conversation_memory acm
  JOIN ai_agents aa ON acm.agent_id = aa.id
  WHERE acm.lead_id = p_lead_id
  ORDER BY acm.conversation_timestamp DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to get unified timeline for a lead (all events across channels)
CREATE OR REPLACE FUNCTION get_lead_unified_timeline(p_lead_id UUID, p_limit INTEGER DEFAULT 50)
RETURNS TABLE (
  event_id UUID,
  event_type VARCHAR,
  channel VARCHAR,
  agent_id UUID,
  agent_name VARCHAR,
  message_content TEXT,
  response_content TEXT,
  event_data JSONB,
  requires_intervention BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ace.id AS event_id,
    ace.event_type,
    ace.channel,
    ace.agent_id,
    aa.agent_name,
    ace.message_content,
    ace.response_content,
    ace.event_data,
    ace.requires_intervention,
    ace.created_at
  FROM agent_conversation_events ace
  JOIN ai_agents aa ON ace.agent_id = aa.id
  WHERE ace.lead_id = p_lead_id
  ORDER BY ace.created_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to link phone/email to lead_id for memory storage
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

-- Function to automatically create contact identifiers when lead is created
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

-- ============================================================================
-- FIX 5: Approval Workflow Completion Status
-- ============================================================================

-- Add workflow state tracking to approvals
ALTER TABLE agent_oversight_approvals ADD COLUMN IF NOT EXISTS workflow_step VARCHAR(50) DEFAULT 'submitted';
ALTER TABLE agent_oversight_approvals ADD COLUMN IF NOT EXISTS can_activate BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN agent_oversight_approvals.workflow_step IS 'Current step: submitted, under_review, approved, rejected';
COMMENT ON COLUMN agent_oversight_approvals.can_activate IS 'Whether this approval grants activation permission';

-- ============================================================================
-- DATA MIGRATION: Backfill lead_id in existing conversation memories
-- ============================================================================

-- This would run if you have existing data - backfills based on phone number matching
-- DO $$
-- DECLARE
--   v_count INTEGER;
-- BEGIN
--   UPDATE agent_conversation_memory acm
--   SET lead_id = lci.lead_id
--   FROM lead_contact_identifiers lci
--   WHERE acm.contact_phone_number = lci.phone_number
--     AND acm.organization_id = lci.organization_id
--     AND acm.lead_id IS NULL;
--   
--   GET DIAGNOSTICS v_count = ROW_COUNT;
--   RAISE NOTICE 'Backfilled lead_id for % conversation memories', v_count;
-- END$$;

-- ============================================================================
-- Migration Complete
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE 'Portal AI Agent System fixes applied successfully';
  RAISE NOTICE 'Fixed: Multi-lead support via agent_lead_assignments';
  RAISE NOTICE 'Fixed: Lead-centric memory keys for cross-modal continuity';
  RAISE NOTICE 'Fixed: Contact resolution for channel stitching';
  RAISE NOTICE 'Added: Helper functions for unified timeline retrieval';
END$$;
