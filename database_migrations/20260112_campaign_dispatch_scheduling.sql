-- Campaign Dispatch Scheduling Schema
-- Run this migration in Supabase SQL Editor

-- Campaign Dispatch Configurations
-- Stores pacing/throttling settings for all campaign types
CREATE TABLE IF NOT EXISTS campaign_dispatch_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Campaign reference (can be drip campaign or AI journey)
    campaign_type VARCHAR(50) NOT NULL CHECK (campaign_type IN ('drip', 'ai_journey')),
    campaign_id UUID NOT NULL,
    campaign_name VARCHAR(255) NOT NULL,
    
    -- Throttle settings
    messages_per_minute INTEGER DEFAULT 10,
    messages_per_hour INTEGER DEFAULT 500,
    max_daily_messages INTEGER DEFAULT 5000,
    
    -- Sending window (timezone-aware)
    timezone VARCHAR(100) DEFAULT 'America/New_York',
    send_window_start TIME DEFAULT '09:00:00',
    send_window_end TIME DEFAULT '17:00:00',
    send_days JSONB DEFAULT '["monday", "tuesday", "wednesday", "thursday", "friday"]',
    
    -- Status
    status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'failed')),
    is_paused BOOLEAN DEFAULT false,
    pause_reason TEXT,
    
    -- Progress tracking
    total_messages INTEGER DEFAULT 0,
    messages_sent INTEGER DEFAULT 0,
    messages_pending INTEGER DEFAULT 0,
    messages_failed INTEGER DEFAULT 0,
    messages_delivered INTEGER DEFAULT 0,
    
    -- Timestamps
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    last_message_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id, campaign_type, campaign_id)
);

-- Message Queue for tracking individual messages
CREATE TABLE IF NOT EXISTS dispatch_message_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    dispatch_config_id UUID NOT NULL REFERENCES campaign_dispatch_configs(id) ON DELETE CASCADE,
    
    -- Message details
    lead_id UUID,
    lead_phone VARCHAR(20) NOT NULL,
    lead_name VARCHAR(255),
    message_content TEXT NOT NULL,
    message_preview VARCHAR(160),
    
    -- Status tracking
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'queued', 'sending', 'delivered', 'failed')),
    scheduled_for TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    failed_at TIMESTAMPTZ,
    failure_reason TEXT,
    
    -- Provider info
    provider VARCHAR(50),
    provider_message_id VARCHAR(255),
    
    -- Ordering
    priority INTEGER DEFAULT 0,
    retry_count INTEGER DEFAULT 0,
    max_retries INTEGER DEFAULT 3,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- DID Utilization Tracking
CREATE TABLE IF NOT EXISTS did_utilization (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Phone number info
    phone_number VARCHAR(20) NOT NULL,
    provider VARCHAR(50) NOT NULL,
    
    -- Capacity info
    messages_per_second_limit DECIMAL(5,2) DEFAULT 1.0,
    daily_limit INTEGER DEFAULT 1000,
    
    -- Current utilization
    messages_today INTEGER DEFAULT 0,
    messages_this_hour INTEGER DEFAULT 0,
    messages_this_minute INTEGER DEFAULT 0,
    last_message_at TIMESTAMPTZ,
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    is_at_capacity BOOLEAN DEFAULT false,
    
    -- Reset tracking
    last_daily_reset TIMESTAMPTZ DEFAULT NOW(),
    last_hourly_reset TIMESTAMPTZ DEFAULT NOW(),
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id, phone_number)
);

-- Dispatch Activity Log for heatmap visualization
CREATE TABLE IF NOT EXISTS dispatch_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    dispatch_config_id UUID REFERENCES campaign_dispatch_configs(id) ON DELETE SET NULL,
    
    -- Activity tracking
    hour_bucket TIMESTAMPTZ NOT NULL,
    messages_sent INTEGER DEFAULT 0,
    messages_delivered INTEGER DEFAULT 0,
    messages_failed INTEGER DEFAULT 0,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id, dispatch_config_id, hour_bucket)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_dispatch_configs_org ON campaign_dispatch_configs(organization_id);
CREATE INDEX IF NOT EXISTS idx_dispatch_configs_status ON campaign_dispatch_configs(status);
CREATE INDEX IF NOT EXISTS idx_dispatch_configs_campaign ON campaign_dispatch_configs(campaign_type, campaign_id);

CREATE INDEX IF NOT EXISTS idx_message_queue_dispatch ON dispatch_message_queue(dispatch_config_id);
CREATE INDEX IF NOT EXISTS idx_message_queue_status ON dispatch_message_queue(status);
CREATE INDEX IF NOT EXISTS idx_message_queue_scheduled ON dispatch_message_queue(scheduled_for) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_did_utilization_org ON did_utilization(organization_id);
CREATE INDEX IF NOT EXISTS idx_did_utilization_active ON did_utilization(organization_id, is_active) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_activity_log_org_hour ON dispatch_activity_log(organization_id, hour_bucket);

-- Enable RLS
ALTER TABLE campaign_dispatch_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_message_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE did_utilization ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_activity_log ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their org dispatch configs" ON campaign_dispatch_configs
    FOR SELECT USING (organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    ));

CREATE POLICY "Users can manage their org dispatch configs" ON campaign_dispatch_configs
    FOR ALL USING (organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    ));

CREATE POLICY "Users can view their org message queue" ON dispatch_message_queue
    FOR SELECT USING (organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    ));

CREATE POLICY "Users can manage their org message queue" ON dispatch_message_queue
    FOR ALL USING (organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    ));

CREATE POLICY "Users can view their org DID utilization" ON did_utilization
    FOR SELECT USING (organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    ));

CREATE POLICY "Users can manage their org DID utilization" ON did_utilization
    FOR ALL USING (organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    ));

CREATE POLICY "Users can view their org activity log" ON dispatch_activity_log
    FOR SELECT USING (organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    ));

-- Updated_at trigger function (if not exists)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply updated_at triggers
DROP TRIGGER IF EXISTS update_dispatch_configs_updated_at ON campaign_dispatch_configs;
CREATE TRIGGER update_dispatch_configs_updated_at
    BEFORE UPDATE ON campaign_dispatch_configs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_message_queue_updated_at ON dispatch_message_queue;
CREATE TRIGGER update_message_queue_updated_at
    BEFORE UPDATE ON dispatch_message_queue
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_did_utilization_updated_at ON did_utilization;
CREATE TRIGGER update_did_utilization_updated_at
    BEFORE UPDATE ON did_utilization
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
