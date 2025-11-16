-- Conversation Escalations Table
-- Tracks human handoff requests from AI agent conversations

CREATE TABLE IF NOT EXISTS conversation_escalations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id TEXT NOT NULL,
  master_agent_id UUID NOT NULL REFERENCES ai_agents(agent_id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(organization_id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES portal_leads(lead_id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('voice', 'sms', 'email')),
  
  -- Escalation details
  reason TEXT NOT NULL,
  urgency TEXT NOT NULL DEFAULT 'normal' CHECK (urgency IN ('low', 'normal', 'high', 'critical')),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'assigned', 'in_progress', 'resolved', 'cancelled')),
  
  -- Assignment
  assigned_to TEXT,
  assigned_to_email TEXT,
  assigned_at TIMESTAMPTZ,
  
  -- Resolution
  resolution TEXT,
  resolution_notes TEXT,
  resolved_at TIMESTAMPTZ,
  
  -- Conversation context
  conversation_summary TEXT,
  critical_info JSONB DEFAULT '{}'::jsonb,
  metadata JSONB DEFAULT '{}'::jsonb,
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_escalations_conversation ON conversation_escalations(conversation_id);
CREATE INDEX IF NOT EXISTS idx_escalations_master_agent ON conversation_escalations(master_agent_id);
CREATE INDEX IF NOT EXISTS idx_escalations_organization ON conversation_escalations(organization_id);
CREATE INDEX IF NOT EXISTS idx_escalations_lead ON conversation_escalations(lead_id);
CREATE INDEX IF NOT EXISTS idx_escalations_status ON conversation_escalations(status);
CREATE INDEX IF NOT EXISTS idx_escalations_urgency ON conversation_escalations(urgency);
CREATE INDEX IF NOT EXISTS idx_escalations_channel ON conversation_escalations(channel);
CREATE INDEX IF NOT EXISTS idx_escalations_created ON conversation_escalations(created_at DESC);

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_escalation_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER escalation_updated_at_trigger
  BEFORE UPDATE ON conversation_escalations
  FOR EACH ROW
  EXECUTE FUNCTION update_escalation_updated_at();

COMMENT ON TABLE conversation_escalations IS 'Tracks escalations from AI conversations to human agents';
COMMENT ON COLUMN conversation_escalations.conversation_id IS 'Reference to agent_conversations.conversation_id';
COMMENT ON COLUMN conversation_escalations.urgency IS 'Priority level for human review';
COMMENT ON COLUMN conversation_escalations.critical_info IS 'Extracted critical information from conversation summary';
