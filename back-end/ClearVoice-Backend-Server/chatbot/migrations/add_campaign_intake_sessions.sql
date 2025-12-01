-- Campaign Intake Sessions Table
-- Stores AI-driven campaign setup conversations for rich context collection

CREATE TABLE IF NOT EXISTS campaign_intake_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'completed', 'abandoned')),
    messages JSONB DEFAULT '[]'::jsonb,
    extracted_data JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_campaign_intake_sessions_org ON campaign_intake_sessions(organization_id);
CREATE INDEX IF NOT EXISTS idx_campaign_intake_sessions_user ON campaign_intake_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_campaign_intake_sessions_status ON campaign_intake_sessions(status);

-- RLS Policies
ALTER TABLE campaign_intake_sessions ENABLE ROW LEVEL SECURITY;

-- Users can view their organization's intake sessions
CREATE POLICY "Users can view their organization's intake sessions" ON campaign_intake_sessions
    FOR SELECT USING (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur WHERE ur.user_id = auth.uid()
        )
    );

-- Users can create intake sessions for their organization
CREATE POLICY "Users can create intake sessions for their organization" ON campaign_intake_sessions
    FOR INSERT WITH CHECK (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur WHERE ur.user_id = auth.uid()
        )
    );

-- Users can update their organization's intake sessions
CREATE POLICY "Users can update their organization's intake sessions" ON campaign_intake_sessions
    FOR UPDATE USING (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur WHERE ur.user_id = auth.uid()
        )
    );

-- Service role bypass for backend operations
CREATE POLICY "Service role full access" ON campaign_intake_sessions
    FOR ALL USING (auth.role() = 'service_role');

COMMENT ON TABLE campaign_intake_sessions IS 'Stores AI chatbot conversations for campaign setup, providing rich context for prompt engineers';
