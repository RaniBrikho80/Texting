-- Migration: Add Receptionist System Tables
-- Date: 2025-01-20
-- Description: Adds all receptionist-related tables and columns for the AI receptionist system

-- ========================================
-- 1. CREATE receptionist_configs TABLE
-- ========================================
CREATE TABLE IF NOT EXISTS receptionist_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL,
    agent_id UUID NOT NULL,
    receptionist_name VARCHAR(255) NOT NULL,
    business_name VARCHAR(255) NOT NULL,
    industry_type VARCHAR(100),
    voice_persona TEXT,
    primary_greeting TEXT NOT NULL,
    business_hours JSONB DEFAULT '{}',
    timezone VARCHAR(50) DEFAULT 'America/New_York',
    after_hours_action VARCHAR(50) DEFAULT 'voicemail' CHECK (after_hours_action IN ('voicemail', 'transfer', 'message', 'custom')),
    formality_level INTEGER DEFAULT 5 CHECK (formality_level >= 1 AND formality_level <= 10),
    small_talk_mode VARCHAR(20) DEFAULT 'balanced' CHECK (small_talk_mode IN ('minimal', 'balanced', 'friendly')),
    notification_settings JSONB DEFAULT '{}',
    emergency_keywords TEXT[],
    emergency_transfer_number VARCHAR(20),
    compliance_settings JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for receptionist_configs
CREATE INDEX IF NOT EXISTS idx_receptionist_configs_organization_id ON receptionist_configs(organization_id);
CREATE INDEX IF NOT EXISTS idx_receptionist_configs_agent_id ON receptionist_configs(agent_id);
CREATE INDEX IF NOT EXISTS idx_receptionist_configs_created_at ON receptionist_configs(created_at);

-- Add comments for receptionist_configs
COMMENT ON TABLE receptionist_configs IS 'Configuration settings for AI receptionist agents';
COMMENT ON COLUMN receptionist_configs.receptionist_name IS 'How the AI introduces itself to callers';
COMMENT ON COLUMN receptionist_configs.business_hours IS 'JSONB object containing schedule configuration';
COMMENT ON COLUMN receptionist_configs.formality_level IS 'Scale from 1 (very casual) to 10 (very formal)';
COMMENT ON COLUMN receptionist_configs.notification_settings IS 'JSONB object for various notification configurations';
COMMENT ON COLUMN receptionist_configs.emergency_keywords IS 'Array of keywords that trigger emergency handling';
COMMENT ON COLUMN receptionist_configs.compliance_settings IS 'JSONB object for industry-specific compliance requirements';

-- ========================================
-- 2. CREATE greeting_variations TABLE
-- ========================================
CREATE TABLE IF NOT EXISTS greeting_variations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id UUID NOT NULL,
    time_period VARCHAR(20) NOT NULL CHECK (time_period IN ('morning', 'afternoon', 'evening', 'weekend')),
    greeting_text TEXT NOT NULL,
    is_holiday_greeting BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for greeting_variations
CREATE INDEX IF NOT EXISTS idx_greeting_variations_config_id ON greeting_variations(config_id);
CREATE INDEX IF NOT EXISTS idx_greeting_variations_time_period ON greeting_variations(time_period);
CREATE INDEX IF NOT EXISTS idx_greeting_variations_is_holiday ON greeting_variations(is_holiday_greeting);

-- Add comments for greeting_variations
COMMENT ON TABLE greeting_variations IS 'Different greeting variations based on time and context';
COMMENT ON COLUMN greeting_variations.time_period IS 'Time of day or week for this greeting variation';
COMMENT ON COLUMN greeting_variations.is_holiday_greeting IS 'Whether this is a special holiday greeting';

-- ========================================
-- 3. CREATE call_events TABLE
-- ========================================
CREATE TABLE IF NOT EXISTS call_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id UUID NOT NULL,
    call_id VARCHAR(255) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    event_data JSONB DEFAULT '{}',
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for call_events
CREATE INDEX IF NOT EXISTS idx_call_events_agent_id ON call_events(agent_id);
CREATE INDEX IF NOT EXISTS idx_call_events_call_id ON call_events(call_id);
CREATE INDEX IF NOT EXISTS idx_call_events_event_type ON call_events(event_type);
CREATE INDEX IF NOT EXISTS idx_call_events_timestamp ON call_events(timestamp);

-- Add comments for call_events
COMMENT ON TABLE call_events IS 'Event tracking for receptionist calls';
COMMENT ON COLUMN call_events.event_type IS 'Type of event (e.g., call_started, greeting_played, transfer_initiated)';
COMMENT ON COLUMN call_events.event_data IS 'JSONB object containing event-specific data';

-- ========================================
-- 4. CREATE smart_transfer_logs TABLE
-- ========================================
CREATE TABLE IF NOT EXISTS smart_transfer_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id VARCHAR(255) NOT NULL,
    from_number VARCHAR(20) NOT NULL,
    to_number VARCHAR(20) NOT NULL,
    screening_result JSONB DEFAULT '{}',
    transfer_status VARCHAR(30) DEFAULT 'pending' CHECK (transfer_status IN ('pending', 'completed', 'failed', 'cancelled')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for smart_transfer_logs
CREATE INDEX IF NOT EXISTS idx_smart_transfer_logs_call_id ON smart_transfer_logs(call_id);
CREATE INDEX IF NOT EXISTS idx_smart_transfer_logs_from_number ON smart_transfer_logs(from_number);
CREATE INDEX IF NOT EXISTS idx_smart_transfer_logs_transfer_status ON smart_transfer_logs(transfer_status);
CREATE INDEX IF NOT EXISTS idx_smart_transfer_logs_created_at ON smart_transfer_logs(created_at);

-- Add comments for smart_transfer_logs
COMMENT ON TABLE smart_transfer_logs IS 'Logs for smart transfer decisions and outcomes';
COMMENT ON COLUMN smart_transfer_logs.screening_result IS 'JSONB object containing screening criteria and results';
COMMENT ON COLUMN smart_transfer_logs.transfer_status IS 'Current status of the transfer attempt';

-- ========================================
-- 5. ALTER ai_agents TABLE
-- ========================================
-- Add new columns to existing ai_agents table
ALTER TABLE ai_agents
ADD COLUMN IF NOT EXISTS agent_type VARCHAR(50) DEFAULT 'receptionist',
ADD COLUMN IF NOT EXISTS config_id UUID;

-- Add index for agent_type
CREATE INDEX IF NOT EXISTS idx_ai_agents_agent_type ON ai_agents(agent_type);

-- Add comments for new columns
COMMENT ON COLUMN ai_agents.agent_type IS 'Type of AI agent (e.g., receptionist, sales, support)';
COMMENT ON COLUMN ai_agents.config_id IS 'Reference to agent-specific configuration';

-- ========================================
-- 6. CREATE TRIGGER FOR UPDATED_AT
-- ========================================
-- Create or replace function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger for receptionist_configs
DROP TRIGGER IF EXISTS update_receptionist_configs_updated_at ON receptionist_configs;
CREATE TRIGGER update_receptionist_configs_updated_at
    BEFORE UPDATE ON receptionist_configs
    FOR EACH ROW
    EXECUTE PROCEDURE update_updated_at_column();

-- ========================================
-- 7. ADD FOREIGN KEY CONSTRAINTS (if tables exist)
-- ========================================
-- Add foreign key constraints only if referenced tables exist
DO $$
BEGIN
    -- Check if organizations table exists and has id column
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'organizations' AND column_name = 'id'
    ) THEN
        ALTER TABLE receptionist_configs
        ADD CONSTRAINT fk_receptionist_configs_organization
        FOREIGN KEY (organization_id)
        REFERENCES organizations(id) ON DELETE CASCADE;
    END IF;

    -- Check if ai_agents table exists and has id column
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'ai_agents' AND column_name = 'id'
    ) THEN
        ALTER TABLE receptionist_configs
        ADD CONSTRAINT fk_receptionist_configs_agent
        FOREIGN KEY (agent_id)
        REFERENCES ai_agents(id) ON DELETE CASCADE;
        
        ALTER TABLE call_events
        ADD CONSTRAINT fk_call_events_agent
        FOREIGN KEY (agent_id)
        REFERENCES ai_agents(id) ON DELETE CASCADE;
    END IF;

    -- Add foreign key for greeting_variations (receptionist_configs should exist now)
    ALTER TABLE greeting_variations
    ADD CONSTRAINT fk_greeting_variations_config
    FOREIGN KEY (config_id)
    REFERENCES receptionist_configs(id) ON DELETE CASCADE;

    -- Add foreign key for ai_agents.config_id
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'ai_agents' AND column_name = 'config_id'
    ) THEN
        ALTER TABLE ai_agents
        ADD CONSTRAINT fk_ai_agents_config
        FOREIGN KEY (config_id)
        REFERENCES receptionist_configs(id) ON DELETE SET NULL;
    END IF;
END $$;

-- ========================================
-- 8. VERIFICATION QUERIES (Optional - for testing)
-- ========================================

-- Uncomment these to verify the migration worked correctly:

-- SELECT 'receptionist_configs table created' as status, COUNT(*) as columns 
-- FROM information_schema.columns 
-- WHERE table_name = 'receptionist_configs';

-- SELECT 'greeting_variations table created' as status, COUNT(*) as columns 
-- FROM information_schema.columns 
-- WHERE table_name = 'greeting_variations';

-- SELECT 'call_events table created' as status, COUNT(*) as columns 
-- FROM information_schema.columns 
-- WHERE table_name = 'call_events';

-- SELECT 'smart_transfer_logs table created' as status, COUNT(*) as columns 
-- FROM information_schema.columns 
-- WHERE table_name = 'smart_transfer_logs';

-- SELECT 'ai_agents columns added' as status, COUNT(*) as new_columns 
-- FROM information_schema.columns 
-- WHERE table_name = 'ai_agents' 
-- AND column_name IN ('agent_type', 'config_id');