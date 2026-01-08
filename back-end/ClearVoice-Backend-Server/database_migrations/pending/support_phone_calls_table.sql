-- Support Phone Calls Table
-- Run this in the Supabase SQL Editor to enable the AI Phone Support feature
-- Created: January 2026

-- Create the support_phone_calls table to log all AI support phone calls
CREATE TABLE IF NOT EXISTS support_phone_calls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_sid VARCHAR(255) NOT NULL UNIQUE,
    phone_number VARCHAR(50) NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_email VARCHAR(255),
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'initiated',
    duration_seconds INTEGER,
    tool_secret VARCHAR(64) NOT NULL,
    initiated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    transcript TEXT,
    ai_summary TEXT,
    tools_used JSONB DEFAULT '[]'::jsonb,
    escalated_to VARCHAR(255),
    ticket_created_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_support_phone_calls_user_id ON support_phone_calls(user_id);
CREATE INDEX IF NOT EXISTS idx_support_phone_calls_organization_id ON support_phone_calls(organization_id);
CREATE INDEX IF NOT EXISTS idx_support_phone_calls_status ON support_phone_calls(status);
CREATE INDEX IF NOT EXISTS idx_support_phone_calls_initiated_at ON support_phone_calls(initiated_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_phone_calls_call_sid ON support_phone_calls(call_sid);

-- Add RLS policies
ALTER TABLE support_phone_calls ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to see their own calls
CREATE POLICY "Users can view their own support calls"
    ON support_phone_calls
    FOR SELECT
    USING (auth.uid() = user_id);

-- Allow service role full access
CREATE POLICY "Service role has full access to support calls"
    ON support_phone_calls
    FOR ALL
    USING (auth.role() = 'service_role');

-- Add updated_at trigger
CREATE OR REPLACE FUNCTION update_support_phone_calls_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_support_phone_calls_updated_at
    BEFORE UPDATE ON support_phone_calls
    FOR EACH ROW
    EXECUTE FUNCTION update_support_phone_calls_updated_at();

-- Grant permissions
GRANT SELECT ON support_phone_calls TO authenticated;
GRANT ALL ON support_phone_calls TO service_role;
