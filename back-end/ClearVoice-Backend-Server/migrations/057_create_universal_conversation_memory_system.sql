-- Migration: Create Universal Conversation Memory System
-- Enables AI agents to maintain persistent memory across all interactions
-- Supports receptionists, campaigns, document collection, and future agent types

-- ============================================================================
-- CORE UNIVERSAL MEMORY TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS agent_conversation_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Agent Identity
  agent_type TEXT NOT NULL CHECK (agent_type IN ('receptionist', 'campaign', 'document_collection', 'intake', 'sales')),
  agent_id UUID NOT NULL, -- References specific receptionist/campaign/request ID
  agent_name TEXT, -- Human-readable name for UI display
  
  -- Contact Information
  contact_phone_number TEXT NOT NULL,
  contact_name TEXT,
  contact_email TEXT,
  
  -- Call Metadata
  call_id TEXT, -- Ultravox call ID
  twilio_call_sid TEXT, -- Twilio call SID
  conversation_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  call_duration_seconds INTEGER,
  call_status TEXT, -- 'completed', 'no-answer', 'busy', 'failed'
  
  -- AI-Extracted Intelligence
  conversation_summary TEXT, -- Brief summary of what happened
  key_details JSONB, -- Structured extraction: {"mentioned_kids": true, "works_in": "healthcare", "prefers_evening_calls": true}
  sentiment_score NUMERIC(3,2) CHECK (sentiment_score >= -1 AND sentiment_score <= 1), -- -1 (negative) to 1 (positive)
  trust_level TEXT CHECK (trust_level IN ('skeptical', 'cautious', 'neutral', 'trusting', 'highly_trusting')),
  
  -- Actionable Intelligence
  commitments_made JSONB, -- [{"action": "upload document", "deadline": "2025-01-20", "likelihood": "high"}]
  objections_raised JSONB, -- [{"objection": "security concern", "severity": "high", "resolved": false}]
  questions_asked JSONB, -- [{"question": "is this legitimate?", "answered": true}]
  
  -- Memory Context for Next Interaction
  memory_context TEXT, -- "Customer was skeptical but we verified legitimacy. Now trusting. Mentioned being busy with work - be respectful of time."
  next_recommended_action TEXT, -- "Follow up in 2 days. Reference successful verification from this call."
  recommended_approach TEXT, -- "Be brief and respectful. Customer values efficiency."
  
  -- Relationship Tracking
  interaction_number INTEGER DEFAULT 1, -- 1st, 2nd, 3rd interaction with this contact
  is_first_interaction BOOLEAN DEFAULT true,
  previous_interaction_id UUID REFERENCES agent_conversation_memory(id),
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Full transcript (optional, for detailed review)
  full_transcript TEXT,
  
  -- Custom fields for specific use cases
  custom_data JSONB
);

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================

-- Fast lookup by phone number (most common query)
CREATE INDEX idx_conversation_memory_phone ON agent_conversation_memory(contact_phone_number, organization_id);

-- Fast lookup by agent
CREATE INDEX idx_conversation_memory_agent ON agent_conversation_memory(agent_type, agent_id);

-- Fast lookup by organization
CREATE INDEX idx_conversation_memory_org ON agent_conversation_memory(organization_id);

-- Fast lookup for recent conversations
CREATE INDEX idx_conversation_memory_timestamp ON agent_conversation_memory(conversation_timestamp DESC);

-- Compound index for cross-agent memory retrieval
CREATE INDEX idx_conversation_memory_cross_agent ON agent_conversation_memory(organization_id, contact_phone_number, conversation_timestamp DESC);

-- ============================================================================
-- DOCUMENT COLLECTION ENHANCEMENTS
-- ============================================================================

-- Add conversation tracking to document requests
ALTER TABLE document_requests 
ADD COLUMN IF NOT EXISTS last_ultravox_call_id TEXT,
ADD COLUMN IF NOT EXISTS conversation_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS trust_level TEXT CHECK (trust_level IN ('skeptical', 'cautious', 'neutral', 'trusting', 'highly_trusting')),
ADD COLUMN IF NOT EXISTS last_conversation_summary TEXT;

-- Add company verification fields
ALTER TABLE document_requests
ADD COLUMN IF NOT EXISTS company_phone_number TEXT,
ADD COLUMN IF NOT EXISTS company_website TEXT,
ADD COLUMN IF NOT EXISTS transfer_contact_name TEXT,
ADD COLUMN IF NOT EXISTS transfer_phone_number TEXT,
ADD COLUMN IF NOT EXISTS verification_instructions TEXT;

-- ============================================================================
-- CROSS-AGENT CONTACT PROFILE VIEW
-- ============================================================================

-- Materialized view for fast contact profile aggregation
CREATE MATERIALIZED VIEW IF NOT EXISTS contact_memory_profiles AS
SELECT 
  organization_id,
  contact_phone_number,
  contact_name,
  COUNT(*) as total_interactions,
  MAX(conversation_timestamp) as last_interaction_at,
  MIN(conversation_timestamp) as first_interaction_at,
  AVG(sentiment_score) as average_sentiment,
  MODE() WITHIN GROUP (ORDER BY trust_level) as current_trust_level,
  ARRAY_AGG(DISTINCT agent_type) as interacted_agent_types,
  jsonb_agg(
    jsonb_build_object(
      'timestamp', conversation_timestamp,
      'agent_type', agent_type,
      'summary', conversation_summary,
      'sentiment', sentiment_score
    ) ORDER BY conversation_timestamp DESC
  ) FILTER (WHERE conversation_summary IS NOT NULL) as recent_conversations
FROM agent_conversation_memory
GROUP BY organization_id, contact_phone_number, contact_name;

-- Index for the materialized view
CREATE UNIQUE INDEX idx_contact_profiles_unique ON contact_memory_profiles(organization_id, contact_phone_number);

-- Function to refresh contact profiles (call after inserting memory)
CREATE OR REPLACE FUNCTION refresh_contact_memory_profiles()
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY contact_memory_profiles;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Get conversation history for a contact
CREATE OR REPLACE FUNCTION get_conversation_history(
  p_organization_id UUID,
  p_contact_phone TEXT,
  p_limit INTEGER DEFAULT 5
)
RETURNS TABLE (
  agent_type TEXT,
  agent_name TEXT,
  conversation_timestamp TIMESTAMP WITH TIME ZONE,
  conversation_summary TEXT,
  sentiment_score NUMERIC,
  trust_level TEXT,
  memory_context TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    acm.agent_type,
    acm.agent_name,
    acm.conversation_timestamp,
    acm.conversation_summary,
    acm.sentiment_score,
    acm.trust_level,
    acm.memory_context
  FROM agent_conversation_memory acm
  WHERE acm.organization_id = p_organization_id
    AND acm.contact_phone_number = p_contact_phone
  ORDER BY acm.conversation_timestamp DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Calculate interaction number for a contact
CREATE OR REPLACE FUNCTION get_next_interaction_number(
  p_organization_id UUID,
  p_contact_phone TEXT
)
RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) + 1 INTO v_count
  FROM agent_conversation_memory
  WHERE organization_id = p_organization_id
    AND contact_phone_number = p_contact_phone;
  
  RETURN COALESCE(v_count, 1);
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE agent_conversation_memory ENABLE ROW LEVEL SECURITY;

-- Organizations can only access their own conversation memory
CREATE POLICY org_conversation_memory_isolation ON agent_conversation_memory
  FOR ALL
  USING (organization_id = current_setting('app.current_organization_id')::UUID);

-- Service role can access all (for webhooks)
CREATE POLICY service_role_full_access ON agent_conversation_memory
  FOR ALL
  TO service_role
  USING (true);

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON TABLE agent_conversation_memory IS 'Universal conversation memory system - stores AI-extracted insights from all agent interactions';
COMMENT ON COLUMN agent_conversation_memory.agent_type IS 'Type of AI agent (receptionist, campaign, document_collection, etc.)';
COMMENT ON COLUMN agent_conversation_memory.memory_context IS 'Human-readable context for next interaction - what the next agent should know';
COMMENT ON COLUMN agent_conversation_memory.trust_level IS 'Current trust level of contact based on conversation patterns';
COMMENT ON COLUMN agent_conversation_memory.commitments_made IS 'Array of commitments customer made during conversation';
COMMENT ON COLUMN agent_conversation_memory.objections_raised IS 'Array of objections or concerns raised by customer';

COMMENT ON MATERIALIZED VIEW contact_memory_profiles IS 'Aggregated profile view for quick contact history lookup across all agents';
COMMENT ON FUNCTION get_conversation_history IS 'Retrieve conversation history for a contact to inject into AI prompts';
