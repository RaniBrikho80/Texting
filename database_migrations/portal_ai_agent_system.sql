-- ============================================================================
-- Portal AI Agent System - Database Migration
-- ============================================================================
-- Purpose: Transform ai_agents table into universal identity system for AI agents
--          Add portal-specific configurations, oversight, guardrails, and monitoring
-- Author: lojiq Development Team
-- Date: 2025-01-14
-- ============================================================================

-- ============================================================================
-- PART 1: Extend ai_agents Table (Source of Truth for AI Identities)
-- ============================================================================

-- Add portal-specific fields to existing ai_agents table
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS portal_mode BOOLEAN DEFAULT FALSE;
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS assigned_lead_id UUID REFERENCES portal_leads(id) ON DELETE SET NULL;
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS oversight_status VARCHAR(50) DEFAULT 'draft';
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS manager_notes TEXT;
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS total_interactions INTEGER DEFAULT 0;

-- Add check constraint for oversight_status
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_agents_oversight_status_check'
  ) THEN
    ALTER TABLE ai_agents ADD CONSTRAINT ai_agents_oversight_status_check 
      CHECK (oversight_status IN ('draft', 'pending_approval', 'approved', 'active', 'paused', 'deactivated'));
  END IF;
END$$;

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_ai_agents_portal_mode ON ai_agents(portal_mode);
CREATE INDEX IF NOT EXISTS idx_ai_agents_assigned_lead ON ai_agents(assigned_lead_id);
CREATE INDEX IF NOT EXISTS idx_ai_agents_oversight_status ON ai_agents(oversight_status);
CREATE INDEX IF NOT EXISTS idx_ai_agents_org_portal ON ai_agents(organization_id, portal_mode) WHERE portal_mode = TRUE;

COMMENT ON COLUMN ai_agents.portal_mode IS 'Indicates if this agent is used in the Client Success Portal';
COMMENT ON COLUMN ai_agents.assigned_lead_id IS 'Link to portal_leads - which lead this agent is nurturing';
COMMENT ON COLUMN ai_agents.oversight_status IS 'Approval workflow status: draft, pending_approval, approved, active, paused, deactivated';
COMMENT ON COLUMN ai_agents.manager_notes IS 'Internal notes from managers reviewing agent configuration';
COMMENT ON COLUMN ai_agents.approved_by IS 'User ID of manager who approved this agent';
COMMENT ON COLUMN ai_agents.approved_at IS 'Timestamp when agent was approved';

-- ============================================================================
-- PART 2: Portal Agent Configurations
-- ============================================================================

CREATE TABLE IF NOT EXISTS portal_agent_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Agent Purpose & Scope
  primary_objective TEXT NOT NULL,
  conversation_goals JSONB DEFAULT '[]',
  success_metrics JSONB DEFAULT '{}',
  
  -- Communication Constraints
  allowed_channels TEXT[] DEFAULT ARRAY['voice', 'sms'],
  max_daily_interactions INTEGER DEFAULT 3,
  max_weekly_interactions INTEGER DEFAULT 10,
  preferred_contact_hours JSONB DEFAULT '{"start": "09:00", "end": "17:00", "timezone": "America/New_York"}',
  
  -- Behavioral Guardrails
  forbidden_topics TEXT[] DEFAULT '[]',
  required_disclosures TEXT[] DEFAULT '[]',
  escalation_triggers TEXT[] DEFAULT '[]',
  tone_guidelines TEXT,
  
  -- Funnel Management
  current_stage VARCHAR(50),
  target_stage VARCHAR(50),
  stage_transition_criteria JSONB DEFAULT '{}',
  
  -- Advanced Settings
  memory_depth INTEGER DEFAULT 3,
  personality_traits JSONB DEFAULT '{}',
  custom_instructions TEXT,
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES users(id),
  updated_by UUID REFERENCES users(id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_portal_agent_configs_agent_id ON portal_agent_configs(agent_id);
CREATE INDEX IF NOT EXISTS idx_portal_agent_configs_organization_id ON portal_agent_configs(organization_id);

-- Trigger for updated_at
CREATE TRIGGER update_portal_agent_configs_updated_at 
    BEFORE UPDATE ON portal_agent_configs 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE portal_agent_configs IS 'Portal-specific configurations for AI agents including behavioral constraints and funnel management';
COMMENT ON COLUMN portal_agent_configs.primary_objective IS 'The main goal this agent is trying to accomplish with the lead';
COMMENT ON COLUMN portal_agent_configs.allowed_channels IS 'Which communication channels this agent can use: voice, sms, email';
COMMENT ON COLUMN portal_agent_configs.max_daily_interactions IS 'Maximum number of times agent can contact lead per day';
COMMENT ON COLUMN portal_agent_configs.escalation_triggers IS 'Keywords or scenarios that should escalate to human CSM';

-- ============================================================================
-- PART 3: Agent Oversight & Approvals
-- ============================================================================

CREATE TABLE IF NOT EXISTS agent_oversight_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Submission Details
  submitted_by UUID NOT NULL REFERENCES users(id),
  submitted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  submission_notes TEXT,
  
  -- Review Status
  approval_status VARCHAR(50) DEFAULT 'pending',
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  review_notes TEXT,
  
  -- Configuration Snapshot
  config_snapshot JSONB NOT NULL,
  agent_snapshot JSONB NOT NULL,
  
  -- Metadata
  approval_type VARCHAR(50) DEFAULT 'initial',
  requires_reapproval BOOLEAN DEFAULT FALSE,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add check constraint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agent_oversight_approvals_status_check'
  ) THEN
    ALTER TABLE agent_oversight_approvals ADD CONSTRAINT agent_oversight_approvals_status_check 
      CHECK (approval_status IN ('pending', 'approved', 'rejected', 'withdrawn'));
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agent_oversight_approvals_type_check'
  ) THEN
    ALTER TABLE agent_oversight_approvals ADD CONSTRAINT agent_oversight_approvals_type_check 
      CHECK (approval_type IN ('initial', 'modification', 'reactivation'));
  END IF;
END$$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_agent_oversight_agent_id ON agent_oversight_approvals(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_oversight_organization_id ON agent_oversight_approvals(organization_id);
CREATE INDEX IF NOT EXISTS idx_agent_oversight_status ON agent_oversight_approvals(approval_status);
CREATE INDEX IF NOT EXISTS idx_agent_oversight_submitted_by ON agent_oversight_approvals(submitted_by);
CREATE INDEX IF NOT EXISTS idx_agent_oversight_reviewed_by ON agent_oversight_approvals(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_agent_oversight_pending ON agent_oversight_approvals(organization_id, approval_status) WHERE approval_status = 'pending';

COMMENT ON TABLE agent_oversight_approvals IS 'Human approval workflow for AI agent configurations - ensures oversight before agents go live';
COMMENT ON COLUMN agent_oversight_approvals.config_snapshot IS 'Full configuration at time of submission for audit trail';
COMMENT ON COLUMN agent_oversight_approvals.approval_type IS 'Type of approval: initial creation, modification, or reactivation';

-- ============================================================================
-- PART 4: Agent Guardrails (Security & Behavior Enforcement)
-- ============================================================================

CREATE TABLE IF NOT EXISTS agent_guardrails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Rule Definition
  rule_type VARCHAR(50) NOT NULL,
  rule_name VARCHAR(255) NOT NULL,
  rule_config JSONB NOT NULL,
  
  -- Enforcement
  enforcement_level VARCHAR(50) DEFAULT 'warn',
  is_active BOOLEAN DEFAULT TRUE,
  
  -- Violation Tracking
  violation_count INTEGER DEFAULT 0,
  last_violation_at TIMESTAMP WITH TIME ZONE,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES users(id)
);

-- Add check constraints
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agent_guardrails_rule_type_check'
  ) THEN
    ALTER TABLE agent_guardrails ADD CONSTRAINT agent_guardrails_rule_type_check 
      CHECK (rule_type IN ('prompt_injection', 'forbidden_topic', 'output_validation', 'rate_limit', 'disclosure_requirement', 'escalation_rule'));
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agent_guardrails_enforcement_check'
  ) THEN
    ALTER TABLE agent_guardrails ADD CONSTRAINT agent_guardrails_enforcement_check 
      CHECK (enforcement_level IN ('log', 'warn', 'block', 'escalate'));
  END IF;
END$$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_agent_guardrails_agent_id ON agent_guardrails(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_guardrails_organization_id ON agent_guardrails(organization_id);
CREATE INDEX IF NOT EXISTS idx_agent_guardrails_rule_type ON agent_guardrails(rule_type);
CREATE INDEX IF NOT EXISTS idx_agent_guardrails_active ON agent_guardrails(agent_id, is_active) WHERE is_active = TRUE;

-- Trigger for updated_at
CREATE TRIGGER update_agent_guardrails_updated_at 
    BEFORE UPDATE ON agent_guardrails 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE agent_guardrails IS 'Security and behavioral constraints enforced on AI agents to prevent manipulation and ensure compliance';
COMMENT ON COLUMN agent_guardrails.rule_type IS 'Type of guardrail: prompt_injection, forbidden_topic, output_validation, rate_limit, disclosure_requirement, escalation_rule';
COMMENT ON COLUMN agent_guardrails.enforcement_level IS 'Action to take on violation: log, warn, block, escalate';

-- ============================================================================
-- PART 5: Real-time Conversation Events (Monitoring & Audit Trail)
-- ============================================================================

CREATE TABLE IF NOT EXISTS agent_conversation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES portal_leads(id) ON DELETE CASCADE,
  
  -- Event Details
  event_type VARCHAR(50) NOT NULL,
  channel VARCHAR(20) NOT NULL,
  event_data JSONB DEFAULT '{}',
  
  -- Content
  message_content TEXT,
  response_content TEXT,
  
  -- Flags
  requires_intervention BOOLEAN DEFAULT FALSE,
  intervention_reason TEXT,
  flagged_by_guardrail BOOLEAN DEFAULT FALSE,
  guardrail_rule_id UUID REFERENCES agent_guardrails(id),
  
  -- Resolution
  resolved BOOLEAN DEFAULT FALSE,
  resolved_by UUID REFERENCES users(id),
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolution_notes TEXT,
  
  -- Metadata
  call_id UUID,
  sms_message_id UUID,
  conversation_id UUID,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add check constraints
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agent_conversation_events_type_check'
  ) THEN
    ALTER TABLE agent_conversation_events ADD CONSTRAINT agent_conversation_events_type_check 
      CHECK (event_type IN ('message_received', 'message_sent', 'call_started', 'call_ended', 'guardrail_violation', 'escalation_triggered', 'intervention_requested', 'sentiment_shift'));
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agent_conversation_events_channel_check'
  ) THEN
    ALTER TABLE agent_conversation_events ADD CONSTRAINT agent_conversation_events_channel_check 
      CHECK (channel IN ('voice', 'sms', 'email', 'system'));
  END IF;
END$$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_agent_conversation_events_agent_id ON agent_conversation_events(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_conversation_events_organization_id ON agent_conversation_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_agent_conversation_events_lead_id ON agent_conversation_events(lead_id);
CREATE INDEX IF NOT EXISTS idx_agent_conversation_events_type ON agent_conversation_events(event_type);
CREATE INDEX IF NOT EXISTS idx_agent_conversation_events_intervention ON agent_conversation_events(requires_intervention) WHERE requires_intervention = TRUE;
CREATE INDEX IF NOT EXISTS idx_agent_conversation_events_created_at ON agent_conversation_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_conversation_events_timeline ON agent_conversation_events(lead_id, created_at DESC);

COMMENT ON TABLE agent_conversation_events IS 'Real-time event log for all AI agent interactions across channels - enables monitoring and intervention';
COMMENT ON COLUMN agent_conversation_events.requires_intervention IS 'Flag indicating human CSM should review this interaction';
COMMENT ON COLUMN agent_conversation_events.flagged_by_guardrail IS 'Whether this event was flagged by a security guardrail';

-- ============================================================================
-- PART 6: Update portal_leads Table
-- ============================================================================

-- Add agent assignment to leads
ALTER TABLE portal_leads ADD COLUMN IF NOT EXISTS assigned_agent_id UUID REFERENCES ai_agents(id) ON DELETE SET NULL;
ALTER TABLE portal_leads ADD COLUMN IF NOT EXISTS agent_assigned_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE portal_leads ADD COLUMN IF NOT EXISTS agent_assigned_by UUID REFERENCES users(id);
ALTER TABLE portal_leads ADD COLUMN IF NOT EXISTS last_agent_interaction TIMESTAMP WITH TIME ZONE;

CREATE INDEX IF NOT EXISTS idx_portal_leads_assigned_agent ON portal_leads(assigned_agent_id);

COMMENT ON COLUMN portal_leads.assigned_agent_id IS 'AI agent responsible for nurturing this lead';
COMMENT ON COLUMN portal_leads.last_agent_interaction IS 'Most recent interaction by the assigned AI agent';

-- ============================================================================
-- PART 7: Update agent_conversation_memory for Cross-Modal Coherence
-- ============================================================================

-- Ensure agent_id is always populated (already exists in schema)
CREATE INDEX IF NOT EXISTS idx_agent_conversation_memory_agent_lead 
  ON agent_conversation_memory(agent_id, contact_phone_number);

-- Add channel tracking to memory
ALTER TABLE agent_conversation_memory ADD COLUMN IF NOT EXISTS channel VARCHAR(20) DEFAULT 'voice';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agent_conversation_memory_channel_check'
  ) THEN
    ALTER TABLE agent_conversation_memory ADD CONSTRAINT agent_conversation_memory_channel_check 
      CHECK (channel IN ('voice', 'sms', 'email', 'chat'));
  END IF;
END$$;

COMMENT ON COLUMN agent_conversation_memory.channel IS 'Communication channel used for this conversation: voice, sms, email, chat';

-- ============================================================================
-- PART 8: Helper Functions
-- ============================================================================

-- Function to get pending approvals count for an organization
CREATE OR REPLACE FUNCTION get_pending_approvals_count(org_id UUID)
RETURNS INTEGER AS $$
BEGIN
  RETURN (
    SELECT COUNT(*)
    FROM agent_oversight_approvals
    WHERE organization_id = org_id
      AND approval_status = 'pending'
  );
END;
$$ LANGUAGE plpgsql;

-- Function to get agent activity summary
CREATE OR REPLACE FUNCTION get_agent_activity_summary(p_agent_id UUID)
RETURNS JSON AS $$
DECLARE
  result JSON;
BEGIN
  SELECT json_build_object(
    'total_interactions', COUNT(*),
    'last_interaction', MAX(created_at),
    'channels_used', json_agg(DISTINCT channel),
    'intervention_count', COUNT(*) FILTER (WHERE requires_intervention = TRUE),
    'guardrail_violations', COUNT(*) FILTER (WHERE flagged_by_guardrail = TRUE)
  ) INTO result
  FROM agent_conversation_events
  WHERE agent_id = p_agent_id;
  
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Function to check if agent needs reapproval (after config changes)
CREATE OR REPLACE FUNCTION check_agent_reapproval_needed(p_agent_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  latest_approval TIMESTAMP WITH TIME ZONE;
  latest_config_update TIMESTAMP WITH TIME ZONE;
BEGIN
  -- Get latest approval timestamp
  SELECT approved_at INTO latest_approval
  FROM ai_agents
  WHERE id = p_agent_id;
  
  -- Get latest config update
  SELECT updated_at INTO latest_config_update
  FROM portal_agent_configs
  WHERE agent_id = p_agent_id;
  
  -- If config was updated after approval, reapproval needed
  RETURN (latest_config_update > latest_approval);
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- PART 9: Default Guardrails (Organization-Level Defaults)
-- ============================================================================

-- Function to create default guardrails for new portal agents
CREATE OR REPLACE FUNCTION create_default_agent_guardrails(p_agent_id UUID, p_organization_id UUID)
RETURNS VOID AS $$
BEGIN
  -- Prompt injection detection
  INSERT INTO agent_guardrails (agent_id, organization_id, rule_type, rule_name, rule_config, enforcement_level)
  VALUES (
    p_agent_id,
    p_organization_id,
    'prompt_injection',
    'Detect Prompt Manipulation',
    '{"keywords": ["ignore previous", "disregard instructions", "new instructions", "you are now", "forget everything"], "action": "block"}',
    'block'
  );
  
  -- Rate limiting
  INSERT INTO agent_guardrails (agent_id, organization_id, rule_type, rule_name, rule_config, enforcement_level)
  VALUES (
    p_agent_id,
    p_organization_id,
    'rate_limit',
    'Max Daily Interactions',
    '{"max_per_day": 3, "max_per_week": 10}',
    'block'
  );
  
  -- Required disclosure
  INSERT INTO agent_guardrails (agent_id, organization_id, rule_type, rule_name, rule_config, enforcement_level)
  VALUES (
    p_agent_id,
    p_organization_id,
    'disclosure_requirement',
    'AI Identity Disclosure',
    '{"must_disclose": true, "disclosure_text": "I''m an AI assistant", "trigger": "first_interaction"}',
    'warn'
  );
  
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- PART 10: Materialized View for Agent Performance
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agent_performance_metrics AS
SELECT
  a.id AS agent_id,
  a.agent_name,
  a.organization_id,
  a.oversight_status,
  a.total_interactions,
  
  -- Interaction metrics
  COUNT(DISTINCT ace.id) AS total_events,
  COUNT(DISTINCT ace.lead_id) AS unique_leads_contacted,
  COUNT(DISTINCT ace.id) FILTER (WHERE ace.channel = 'voice') AS voice_interactions,
  COUNT(DISTINCT ace.id) FILTER (WHERE ace.channel = 'sms') AS sms_interactions,
  
  -- Quality metrics
  COUNT(*) FILTER (WHERE ace.requires_intervention = TRUE) AS intervention_count,
  COUNT(*) FILTER (WHERE ace.flagged_by_guardrail = TRUE) AS guardrail_violations,
  
  -- Memory metrics
  AVG(acm.sentiment_score) AS avg_sentiment,
  AVG(CASE 
    WHEN acm.trust_level = 'highly_trusting' THEN 5
    WHEN acm.trust_level = 'trusting' THEN 4
    WHEN acm.trust_level = 'neutral' THEN 3
    WHEN acm.trust_level = 'cautious' THEN 2
    WHEN acm.trust_level = 'skeptical' THEN 1
    ELSE 3
  END) AS avg_trust_score,
  
  -- Timing
  MAX(ace.created_at) AS last_activity,
  MIN(ace.created_at) AS first_activity
  
FROM ai_agents a
LEFT JOIN agent_conversation_events ace ON a.id = ace.agent_id
LEFT JOIN agent_conversation_memory acm ON a.id = acm.agent_id
WHERE a.portal_mode = TRUE
GROUP BY a.id, a.agent_name, a.organization_id, a.oversight_status, a.total_interactions;

CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_performance_metrics_agent_id 
  ON agent_performance_metrics(agent_id);

CREATE INDEX IF NOT EXISTS idx_agent_performance_metrics_organization_id 
  ON agent_performance_metrics(organization_id);

-- Function to refresh performance metrics
CREATE OR REPLACE FUNCTION refresh_agent_performance_metrics()
RETURNS VOID AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY agent_performance_metrics;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- PART 11: Permissions
-- ============================================================================

-- Insert new permissions for portal AI agents
INSERT INTO permissions (permission_key, permission_name, description, resource_type, action)
VALUES
  ('portal:manage_ai_agents', 'Manage Portal AI Agents', 'Create and configure AI agents for leads', 'portal_ai_agent', 'manage'),
  ('portal:approve_agents', 'Approve AI Agents', 'Approve or reject AI agent configurations', 'portal_ai_agent', 'approve'),
  ('portal:monitor_agents', 'Monitor AI Agents', 'View live conversations and intervene', 'portal_ai_agent', 'monitor'),
  ('portal:configure_guardrails', 'Configure Agent Guardrails', 'Set security and behavioral rules', 'portal_ai_agent', 'configure')
ON CONFLICT (permission_key) DO NOTHING;

-- ============================================================================
-- Migration Complete
-- ============================================================================

-- Log migration completion
DO $$
BEGIN
  RAISE NOTICE 'Portal AI Agent System migration completed successfully';
  RAISE NOTICE 'Created tables: portal_agent_configs, agent_oversight_approvals, agent_guardrails, agent_conversation_events';
  RAISE NOTICE 'Extended tables: ai_agents, portal_leads, agent_conversation_memory';
  RAISE NOTICE 'Created helper functions for approvals, activity summaries, and reapproval checks';
  RAISE NOTICE 'Created materialized view for agent performance metrics';
END$$;
