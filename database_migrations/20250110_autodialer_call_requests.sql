--
-- AI Texting Integration: Autodialer Call Requests Table
-- Creates a dedicated table for scheduling high-priority calls triggered by interested text replies
-- Integrates with existing CampaignEngine/autodialer queue system
--

-- Create autodialer_call_requests table
CREATE TABLE IF NOT EXISTS autodialer_call_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
    conversation_id UUID REFERENCES texting_conversations(id) ON DELETE SET NULL,
    
    phone_number TEXT NOT NULL,
    scheduled_for TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    priority INTEGER NOT NULL DEFAULT 5,
    
    status TEXT NOT NULL DEFAULT 'pending',
    trigger_type TEXT NOT NULL,
    
    conversation_context JSONB,
    metadata JSONB,
    
    call_id BIGINT REFERENCES calls(id) ON DELETE SET NULL,
    
    processed_at TIMESTAMPTZ,
    error_message TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    CONSTRAINT valid_status CHECK (status IN ('pending', 'queued', 'processing', 'completed', 'failed', 'cancelled')),
    CONSTRAINT valid_trigger_type CHECK (trigger_type IN ('interested_text_reply', 'manual', 'scheduled_followup', 'drip_campaign')),
    CONSTRAINT valid_priority CHECK (priority >= 1 AND priority <= 10)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_autodialer_call_requests_org_status ON autodialer_call_requests(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_autodialer_call_requests_scheduled ON autodialer_call_requests(scheduled_for) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_autodialer_call_requests_campaign ON autodialer_call_requests(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_autodialer_call_requests_conversation ON autodialer_call_requests(conversation_id);
CREATE INDEX IF NOT EXISTS idx_autodialer_call_requests_lead ON autodialer_call_requests(lead_id);

-- Unique constraint to prevent duplicate pending requests for same conversation
CREATE UNIQUE INDEX IF NOT EXISTS idx_autodialer_call_requests_conversation_pending 
    ON autodialer_call_requests(conversation_id) 
    WHERE status IN ('pending', 'queued', 'processing');

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_autodialer_call_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER autodialer_call_requests_updated_at
    BEFORE UPDATE ON autodialer_call_requests
    FOR EACH ROW
    EXECUTE FUNCTION update_autodialer_call_requests_updated_at();

-- Enable RLS
ALTER TABLE autodialer_call_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Organizations can only see their own call requests
CREATE POLICY autodialer_call_requests_org_isolation 
    ON autodialer_call_requests 
    FOR ALL 
    USING (organization_id = (auth.jwt() ->> 'organization_id')::uuid);

-- RLS Policy: Service role bypass (for backend operations)
CREATE POLICY autodialer_call_requests_service_role 
    ON autodialer_call_requests 
    FOR ALL 
    TO service_role 
    USING (true);

-- Grant permissions
GRANT ALL ON autodialer_call_requests TO authenticated;
GRANT ALL ON autodialer_call_requests TO service_role;

-- Add helpful comments
COMMENT ON TABLE autodialer_call_requests IS 'Dedicated table for scheduling high-priority calls triggered by interested text replies or other automation. Integrates with CampaignEngine/autodialer queue.';
COMMENT ON COLUMN autodialer_call_requests.trigger_type IS 'Source that triggered this call request: interested_text_reply, manual, scheduled_followup, drip_campaign';
COMMENT ON COLUMN autodialer_call_requests.priority IS 'Call priority (1-10), higher = more urgent. Interested replies default to 9.';
COMMENT ON COLUMN autodialer_call_requests.conversation_context IS 'JSONB containing recent SMS messages and classification for warm AI greeting';
COMMENT ON COLUMN autodialer_call_requests.scheduled_for IS 'When this call should be attempted. Interested replies default to +3 minutes.';
COMMENT ON COLUMN autodialer_call_requests.status IS 'Lifecycle: pending → queued → processing → completed/failed/cancelled';
