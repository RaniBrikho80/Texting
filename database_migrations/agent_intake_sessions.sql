-- Migration: Create agent_intake_sessions table
-- Purpose: Store AI-powered intake conversations for receptionist and custom agent creation
-- Run this in Supabase SQL Editor

CREATE TABLE IF NOT EXISTS agent_intake_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  agent_type TEXT DEFAULT 'receptionist' CHECK (agent_type IN ('receptionist', 'custom')),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
  messages JSONB DEFAULT '[]'::jsonb,
  extracted_data JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_agent_intake_sessions_org ON agent_intake_sessions(organization_id);
CREATE INDEX IF NOT EXISTS idx_agent_intake_sessions_status ON agent_intake_sessions(status);
CREATE INDEX IF NOT EXISTS idx_agent_intake_sessions_created ON agent_intake_sessions(created_at DESC);

-- Enable RLS
ALTER TABLE agent_intake_sessions ENABLE ROW LEVEL SECURITY;

-- RLS Policies using user_roles table (the actual membership table in this system)
CREATE POLICY "Users can view their organization's intake sessions"
  ON agent_intake_sessions FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
  ));

CREATE POLICY "Users can create intake sessions for their organization"
  ON agent_intake_sessions FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
  ));

CREATE POLICY "Users can update their organization's intake sessions"
  ON agent_intake_sessions FOR UPDATE
  USING (organization_id IN (
    SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
  ));

-- Service role bypass for backend
CREATE POLICY "Service role has full access"
  ON agent_intake_sessions FOR ALL
  USING (auth.role() = 'service_role');

COMMENT ON TABLE agent_intake_sessions IS 'Stores AI-powered intake conversations for creating AI receptionists and custom agents';
