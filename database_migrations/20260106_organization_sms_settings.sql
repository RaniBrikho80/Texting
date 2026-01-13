-- SMS Provider Settings Migration
-- Adds support for multiple SMS providers (Twilio, Telnyx) per organization
-- Execute this in Supabase SQL Editor

-- Create organization_sms_settings table if not exists
CREATE TABLE IF NOT EXISTS organization_sms_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Provider selection
    sms_provider TEXT NOT NULL DEFAULT 'twilio' CHECK (sms_provider IN ('twilio', 'telnyx')),
    
    -- Telnyx-specific settings (credentials stored securely)
    telnyx_api_key TEXT,
    telnyx_messaging_profile_id TEXT,
    telnyx_webhook_secret TEXT,
    
    -- Twilio-specific settings (may already exist elsewhere, referenced here)
    twilio_messaging_service_sid TEXT,
    
    -- Common settings
    default_from_number TEXT,
    webhook_url TEXT,
    enabled BOOLEAN DEFAULT true,
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_org_sms_settings_org_id ON organization_sms_settings(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_sms_settings_provider ON organization_sms_settings(sms_provider);

-- Enable RLS
ALTER TABLE organization_sms_settings ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their organization SMS settings"
    ON organization_sms_settings FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM users WHERE auth_id = auth.uid()
        )
    );

CREATE POLICY "Admins can manage their organization SMS settings"
    ON organization_sms_settings FOR ALL
    USING (
        organization_id IN (
            SELECT u.organization_id 
            FROM users u
            LEFT JOIN roles r ON u.role_id = r.id
            WHERE u.auth_id = auth.uid()
            AND (r.name IN ('Admin', 'Owner') OR u.is_master_admin = true)
        )
    );

-- Update trigger for updated_at
CREATE OR REPLACE FUNCTION update_org_sms_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_org_sms_settings_timestamp ON organization_sms_settings;
CREATE TRIGGER update_org_sms_settings_timestamp
    BEFORE UPDATE ON organization_sms_settings
    FOR EACH ROW
    EXECUTE FUNCTION update_org_sms_settings_updated_at();

-- Add provider column to sms_messages if not exists (for tracking which provider sent the message)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'sms_messages' AND column_name = 'provider'
    ) THEN
        ALTER TABLE sms_messages ADD COLUMN provider TEXT DEFAULT 'twilio';
    END IF;
END $$;

-- Add provider column to sms_scheduled_leads if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'sms_scheduled_leads' AND column_name = 'provider'
    ) THEN
        ALTER TABLE sms_scheduled_leads ADD COLUMN provider TEXT DEFAULT 'twilio';
    END IF;
END $$;

-- Comment for documentation
COMMENT ON TABLE organization_sms_settings IS 'Stores SMS provider configuration per organization. Supports Twilio and Telnyx providers.';
COMMENT ON COLUMN organization_sms_settings.sms_provider IS 'The SMS provider to use: twilio or telnyx';
COMMENT ON COLUMN organization_sms_settings.telnyx_api_key IS 'Encrypted Telnyx API key for the organization';
COMMENT ON COLUMN organization_sms_settings.telnyx_messaging_profile_id IS 'Telnyx Messaging Profile ID for routing';
