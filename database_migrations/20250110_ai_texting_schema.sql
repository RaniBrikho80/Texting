-- =====================================================
-- AI Texting Feature - Database Schema Migration
-- Created: 2025-01-10
-- Description: Complete schema for AI texting feature including
--              conversations, messages, A2P registration, DNC, drips
-- =====================================================

-- =====================================================
-- 1. CONVERSATIONS TABLE
-- Tracks SMS conversation threads with leads
-- =====================================================
CREATE TABLE IF NOT EXISTS texting_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
    lead_contact_id UUID REFERENCES leads(id) ON DELETE SET NULL,
    external_phone TEXT NOT NULL,
    persona TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'interested', 'not_interested', 'stopped', 'dnc')),
    classification TEXT CHECK (classification IN ('INTERESTED', 'NOT_INTERESTED', 'STOP', 'UNKNOWN')),
    classification_confidence NUMERIC(3,2),
    last_message_at TIMESTAMP WITH TIME ZONE,
    first_message_sent_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for conversations
CREATE INDEX idx_texting_conversations_org_campaign ON texting_conversations(organization_id, campaign_id);
CREATE INDEX idx_texting_conversations_phone ON texting_conversations(external_phone);
CREATE INDEX idx_texting_conversations_status ON texting_conversations(organization_id, status);
CREATE INDEX idx_texting_conversations_last_message ON texting_conversations(last_message_at DESC NULLS LAST);

-- Partial index for active conversations (hot path optimization)
CREATE INDEX idx_texting_conversations_active ON texting_conversations(organization_id, campaign_id) 
WHERE status = 'active';

-- Unique constraint: one conversation per org+phone+campaign
CREATE UNIQUE INDEX idx_texting_conversations_unique_phone_campaign ON texting_conversations(organization_id, external_phone, campaign_id)
WHERE campaign_id IS NOT NULL;

-- For standalone conversations (no campaign)
CREATE UNIQUE INDEX idx_texting_conversations_unique_phone_standalone ON texting_conversations(organization_id, external_phone)
WHERE campaign_id IS NULL;

-- =====================================================
-- 2. MESSAGES TABLE
-- Individual SMS messages within conversations
-- =====================================================
CREATE TABLE IF NOT EXISTS texting_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES texting_conversations(id) ON DELETE CASCADE,
    direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound', 'system')),
    body TEXT NOT NULL,
    from_phone TEXT,
    to_phone TEXT,
    twilio_message_sid TEXT UNIQUE,
    delivery_status TEXT NOT NULL DEFAULT 'queued' CHECK (delivery_status IN ('queued', 'sending', 'sent', 'delivered', 'failed', 'undelivered')),
    delivery_status_code TEXT,
    delivery_status_message TEXT,
    delivery_status_updated_at TIMESTAMP WITH TIME ZONE,
    classification TEXT CHECK (classification IN ('INTERESTED', 'NOT_INTERESTED', 'STOP', 'UNKNOWN', 'HELP')),
    classification_confidence NUMERIC(3,2),
    llm_trace JSONB,
    error_code TEXT,
    error_message TEXT,
    queued_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    sent_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for messages
CREATE INDEX idx_texting_messages_conversation ON texting_messages(conversation_id, created_at DESC);
CREATE INDEX idx_texting_messages_delivery_status ON texting_messages(delivery_status, queued_at);
CREATE INDEX idx_texting_messages_twilio_sid ON texting_messages(twilio_message_sid) WHERE twilio_message_sid IS NOT NULL;
CREATE INDEX idx_texting_messages_direction_created ON texting_messages(direction, created_at DESC);

-- =====================================================
-- 3. DO NOT CONTACT (DNC) TABLE
-- Organization-scoped do-not-contact list
-- =====================================================
CREATE TABLE IF NOT EXISTS texting_dnc (
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    phone_number TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('manual', 'stop_reply', 'carrier_block', 'import', 'admin')),
    conversation_id UUID REFERENCES texting_conversations(id) ON DELETE SET NULL,
    reason TEXT,
    added_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (organization_id, phone_number)
);

-- Index for DNC lookups
CREATE INDEX idx_texting_dnc_phone ON texting_dnc(phone_number);
CREATE INDEX idx_texting_dnc_org_created ON texting_dnc(organization_id, created_at DESC);

-- =====================================================
-- 4. A2P 10DLC REGISTRATIONS TABLE
-- Tracks Twilio Trust Hub + A2P Campaign status per org
-- =====================================================
CREATE TABLE IF NOT EXISTS texting_a2p_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Trust Hub Brand
    trust_hub_business_name TEXT,
    trust_hub_brand_sid TEXT UNIQUE,
    trust_hub_brand_status TEXT CHECK (trust_hub_brand_status IN ('pending', 'in-review', 'twilio-approved', 'twilio-rejected', 'failed')),
    trust_hub_brand_failure_reason TEXT,
    trust_hub_ein TEXT,
    trust_hub_website TEXT,
    trust_hub_vertical TEXT,
    trust_hub_brand_type TEXT CHECK (trust_hub_brand_type IN ('standard', 'low_volume', 'sole_proprietor')),
    
    -- A2P Campaign
    campaign_sid TEXT UNIQUE,
    campaign_status TEXT CHECK (campaign_status IN ('pending', 'verified', 'failed', 'suspended')),
    campaign_use_case TEXT,
    campaign_description TEXT,
    campaign_sample_messages TEXT[],
    campaign_opt_in_method TEXT,
    campaign_help_message TEXT,
    campaign_stop_message TEXT,
    campaign_failure_reason TEXT,
    
    -- Messaging Service
    messaging_service_sid TEXT UNIQUE,
    messaging_service_name TEXT,
    
    -- Throughput Limits
    throughput_messages_per_second NUMERIC(10,2),
    throughput_daily_limit INTEGER,
    
    -- Status & Metadata
    overall_status TEXT NOT NULL DEFAULT 'not_started' CHECK (overall_status IN ('not_started', 'brand_submitted', 'brand_approved', 'campaign_submitted', 'campaign_approved', 'active', 'needs_changes', 'suspended', 'failed')),
    texting_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    last_polled_at TIMESTAMP WITH TIME ZONE,
    submitted_at TIMESTAMP WITH TIME ZONE,
    approved_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for A2P registrations
CREATE INDEX idx_texting_a2p_org ON texting_a2p_registrations(organization_id);
CREATE INDEX idx_texting_a2p_status ON texting_a2p_registrations(overall_status);
CREATE INDEX idx_texting_a2p_polling ON texting_a2p_registrations(last_polled_at) 
WHERE overall_status IN ('brand_submitted', 'campaign_submitted');

-- =====================================================
-- 5. MESSAGE QUEUE TABLE
-- Intelligent queue for pacing outbound messages
-- =====================================================
CREATE TABLE IF NOT EXISTS texting_message_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES texting_conversations(id) ON DELETE CASCADE,
    message_id UUID REFERENCES texting_messages(id) ON DELETE SET NULL,
    
    priority INTEGER NOT NULL DEFAULT 5 CHECK (priority BETWEEN 1 AND 10),
    earliest_send_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    -- Locking for background job processing
    locked_by TEXT,
    locked_at TIMESTAMP WITH TIME ZONE,
    lock_expires_at TIMESTAMP WITH TIME ZONE,
    
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    last_attempt_at TIMESTAMP WITH TIME ZONE,
    last_error TEXT,
    
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed', 'cancelled')),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    processed_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for queue processing
-- Note: Index only covers unlocked pending messages; expired lock filtering happens at query time
CREATE INDEX idx_texting_queue_pending ON texting_message_queue(organization_id, priority DESC, earliest_send_at)
WHERE status = 'pending' AND locked_at IS NULL;

-- Additional index for lock expiration queries
CREATE INDEX idx_texting_queue_lock_expires ON texting_message_queue(lock_expires_at)
WHERE status = 'pending' AND locked_at IS NOT NULL;

CREATE INDEX idx_texting_queue_org_status ON texting_message_queue(organization_id, status);
CREATE INDEX idx_texting_queue_conversation ON texting_message_queue(conversation_id);

-- =====================================================
-- 6. DRIP CAMPAIGNS TABLE
-- Multi-step text sequences
-- =====================================================
CREATE TABLE IF NOT EXISTS texting_drip_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    
    -- Persona & Industry
    industry_persona TEXT NOT NULL,
    persona_config JSONB DEFAULT '{}'::jsonb,
    
    -- Entry Point
    entry_point TEXT NOT NULL DEFAULT 'standalone' CHECK (entry_point IN ('standalone', 'voice_followup')),
    linked_campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
    
    -- Approval & Status
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'active', 'paused', 'completed', 'rejected')),
    approval_status_reason TEXT,
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    rejected_by UUID REFERENCES users(id) ON DELETE SET NULL,
    rejected_at TIMESTAMP WITH TIME ZONE,
    rejection_reason TEXT,
    
    -- Configuration
    messaging_service_sid TEXT,
    estimated_monthly_volume INTEGER,
    
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for drip campaigns
CREATE INDEX idx_texting_drip_org_status ON texting_drip_campaigns(organization_id, status);
CREATE INDEX idx_texting_drip_approval ON texting_drip_campaigns(status) 
WHERE status = 'pending_approval';

-- =====================================================
-- 7. DRIP CAMPAIGN STEPS TABLE
-- Individual messages in drip sequence
-- =====================================================
CREATE TABLE IF NOT EXISTS texting_drip_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    drip_campaign_id UUID NOT NULL REFERENCES texting_drip_campaigns(id) ON DELETE CASCADE,
    step_order INTEGER NOT NULL,
    
    message_template TEXT NOT NULL,
    delay_minutes INTEGER NOT NULL DEFAULT 0,
    send_only_if_no_reply BOOLEAN NOT NULL DEFAULT FALSE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(drip_campaign_id, step_order)
);

-- Index for step ordering
CREATE INDEX idx_texting_drip_steps_campaign ON texting_drip_steps(drip_campaign_id, step_order);

-- =====================================================
-- 8. DRIP ENROLLMENTS TABLE
-- Tracks leads enrolled in drip campaigns
-- =====================================================
CREATE TABLE IF NOT EXISTS texting_drip_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    drip_campaign_id UUID NOT NULL REFERENCES texting_drip_campaigns(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES texting_conversations(id) ON DELETE CASCADE,
    
    current_step_id UUID REFERENCES texting_drip_steps(id) ON DELETE SET NULL,
    next_step_id UUID REFERENCES texting_drip_steps(id) ON DELETE SET NULL,
    next_fire_at TIMESTAMP WITH TIME ZONE,
    
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'active', 'completed', 'stopped', 'failed')),
    stop_reason TEXT CHECK (stop_reason IN ('user_replied', 'dnc_added', 'campaign_paused', 'completed_sequence', 'error')),
    
    enrolled_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    
    UNIQUE(drip_campaign_id, conversation_id)
);

-- Indexes for enrollment processing
CREATE INDEX idx_texting_drip_enrollments_fire ON texting_drip_enrollments(next_fire_at)
WHERE status IN ('scheduled', 'active') AND next_fire_at IS NOT NULL;

CREATE INDEX idx_texting_drip_enrollments_campaign ON texting_drip_enrollments(drip_campaign_id, status);
CREATE INDEX idx_texting_drip_enrollments_conversation ON texting_drip_enrollments(conversation_id);

-- =====================================================
-- 9. TEXTING EVENTS TABLE (Audit Log)
-- Comprehensive audit trail for compliance
-- =====================================================
CREATE TABLE IF NOT EXISTS texting_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES texting_conversations(id) ON DELETE SET NULL,
    message_id UUID REFERENCES texting_messages(id) ON DELETE SET NULL,
    
    event_type TEXT NOT NULL CHECK (event_type IN (
        'MESSAGE_QUEUED', 'MESSAGE_SENT', 'DELIVERY_CONFIRMED', 'DELIVERY_FAILED',
        'REPLY_RECEIVED', 'CLASSIFICATION_COMPLETED', 'DNC_ADDED', 'STOP_RECEIVED',
        'INTERESTED_DETECTED', 'CALL_TRIGGERED', 'TRANSFER_COMPLETED',
        'DRIP_ENROLLED', 'DRIP_COMPLETED', 'A2P_SUBMITTED', 'A2P_APPROVED'
    )),
    
    metadata JSONB DEFAULT '{}'::jsonb,
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for event querying
CREATE INDEX idx_texting_events_org_type ON texting_events(organization_id, event_type, created_at DESC);
CREATE INDEX idx_texting_events_conversation ON texting_events(conversation_id, created_at DESC);
CREATE INDEX idx_texting_events_created ON texting_events(created_at DESC);

-- =====================================================
-- 10. EXTEND CAMPAIGNS TABLE
-- Add texting configuration to existing campaigns
-- =====================================================
ALTER TABLE campaigns 
ADD COLUMN IF NOT EXISTS supercharge_with_texting BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS texting_persona TEXT,
ADD COLUMN IF NOT EXISTS texting_persona_config JSONB DEFAULT '{}'::jsonb;

-- =====================================================
-- 11. ROW LEVEL SECURITY (RLS) POLICIES
-- Multi-tenant security
-- =====================================================

-- Enable RLS on all texting tables
ALTER TABLE texting_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE texting_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE texting_dnc ENABLE ROW LEVEL SECURITY;
ALTER TABLE texting_a2p_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE texting_message_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE texting_drip_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE texting_drip_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE texting_drip_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE texting_events ENABLE ROW LEVEL SECURITY;

-- Conversations RLS
CREATE POLICY texting_conversations_org_policy ON texting_conversations
    FOR ALL
    USING (organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid);

-- Service role bypass
CREATE POLICY texting_conversations_service_role ON texting_conversations
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Messages RLS
CREATE POLICY texting_messages_org_policy ON texting_messages
    FOR ALL
    USING (
        conversation_id IN (
            SELECT id FROM texting_conversations 
            WHERE organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid
        )
    );

CREATE POLICY texting_messages_service_role ON texting_messages
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- DNC RLS
CREATE POLICY texting_dnc_org_policy ON texting_dnc
    FOR ALL
    USING (organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid);

CREATE POLICY texting_dnc_service_role ON texting_dnc
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- A2P Registrations RLS
CREATE POLICY texting_a2p_org_policy ON texting_a2p_registrations
    FOR ALL
    USING (organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid);

CREATE POLICY texting_a2p_service_role ON texting_a2p_registrations
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Message Queue RLS
CREATE POLICY texting_queue_org_policy ON texting_message_queue
    FOR ALL
    USING (organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid);

CREATE POLICY texting_queue_service_role ON texting_message_queue
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Drip Campaigns RLS
CREATE POLICY texting_drip_org_policy ON texting_drip_campaigns
    FOR ALL
    USING (organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid);

CREATE POLICY texting_drip_service_role ON texting_drip_campaigns
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Drip Steps RLS (via parent campaign)
CREATE POLICY texting_drip_steps_org_policy ON texting_drip_steps
    FOR ALL
    USING (
        drip_campaign_id IN (
            SELECT id FROM texting_drip_campaigns 
            WHERE organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid
        )
    );

CREATE POLICY texting_drip_steps_service_role ON texting_drip_steps
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Drip Enrollments RLS (via parent campaign)
CREATE POLICY texting_drip_enrollments_org_policy ON texting_drip_enrollments
    FOR ALL
    USING (
        drip_campaign_id IN (
            SELECT id FROM texting_drip_campaigns 
            WHERE organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid
        )
    );

CREATE POLICY texting_drip_enrollments_service_role ON texting_drip_enrollments
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Events RLS
CREATE POLICY texting_events_org_policy ON texting_events
    FOR ALL
    USING (organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid);

CREATE POLICY texting_events_service_role ON texting_events
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- =====================================================
-- 12. UPDATED_AT TRIGGERS
-- Automatic timestamp updates
-- =====================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_texting_conversations_updated_at BEFORE UPDATE ON texting_conversations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_texting_a2p_updated_at BEFORE UPDATE ON texting_a2p_registrations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_texting_drip_updated_at BEFORE UPDATE ON texting_drip_campaigns
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

COMMENT ON TABLE texting_conversations IS 'SMS conversation threads with leads, multi-tenant by organization';
COMMENT ON TABLE texting_messages IS 'Individual SMS messages with delivery tracking and AI classification';
COMMENT ON TABLE texting_dnc IS 'Organization-scoped do-not-contact list for STOP/opt-out handling';
COMMENT ON TABLE texting_a2p_registrations IS 'Twilio A2P 10DLC Trust Hub + Campaign registration status';
COMMENT ON TABLE texting_message_queue IS 'Intelligent queue for pacing outbound messages per A2P limits';
COMMENT ON TABLE texting_drip_campaigns IS 'Multi-step timed text sequences requiring approval';
COMMENT ON TABLE texting_drip_steps IS 'Individual messages in drip campaign sequences';
COMMENT ON TABLE texting_drip_enrollments IS 'Tracks leads enrolled in drip campaigns';
COMMENT ON TABLE texting_events IS 'Comprehensive audit log for compliance and debugging';
