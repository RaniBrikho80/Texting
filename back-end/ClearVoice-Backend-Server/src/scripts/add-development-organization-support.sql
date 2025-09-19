-- Add Development Organization Support
-- This script adds support for development/QA organizations with isolation from production

-- Step 1: Add is_development_org flag to organizations table if it doesn't exist
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS is_development_org BOOLEAN DEFAULT false;

-- Step 2: Add environment_type column for better categorization
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS environment_type VARCHAR(20) DEFAULT 'production' 
CHECK (environment_type IN ('production', 'development', 'qa', 'staging'));

-- Step 3: Add dev_restrictions JSON field for storing development-specific restrictions
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS dev_restrictions JSONB DEFAULT '{}'::jsonb;

-- Step 4: Add whitelisted_phones array for development organizations
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS whitelisted_phones TEXT[] DEFAULT '{}';

-- Step 5: Add index for faster filtering of development organizations
CREATE INDEX IF NOT EXISTS idx_organizations_development 
ON organizations(is_development_org) 
WHERE is_development_org = true;

-- Step 6: Create the lojiq Development Team organization
-- First check if it exists to avoid conflicts
DO $$
DECLARE
    dev_org_id UUID;
BEGIN
    -- Try to find existing dev organization
    SELECT id INTO dev_org_id 
    FROM organizations 
    WHERE name = 'lojiq Development Team'
    LIMIT 1;
    
    IF dev_org_id IS NULL THEN
        -- Create new development organization
        INSERT INTO organizations (
            id,
            name,
            domain,
            is_development_org,
            environment_type,
            dev_restrictions,
            whitelisted_phones,
            created_at,
            updated_at
        ) VALUES (
            gen_random_uuid(),
            'lojiq Development Team',
            'dev.lojiq.ai',
            true,
            'development',
            jsonb_build_object(
                'max_concurrent_calls', 10,
                'call_prefix', '[DEV]',
                'recording_auto_expire_days', 7,
                'rate_limit_per_minute', 20,
                'allowed_hours', jsonb_build_object(
                    'start', '08:00',
                    'end', '20:00'
                )
            ),
            ARRAY[
                '+15551234567',  -- Example test number 1
                '+15559876543',  -- Example test number 2
                '+15555551234'   -- Example test number 3
            ],
            NOW(),
            NOW()
        );
    ELSE
        -- Update existing organization
        UPDATE organizations
        SET 
            is_development_org = true,
            environment_type = 'development',
            dev_restrictions = jsonb_build_object(
                'max_concurrent_calls', 10,
                'call_prefix', '[DEV]',
                'recording_auto_expire_days', 7,
                'rate_limit_per_minute', 20,
                'allowed_hours', jsonb_build_object(
                    'start', '08:00',
                    'end', '20:00'
                )
            ),
            whitelisted_phones = ARRAY[
                '+15551234567',  -- Example test number 1
                '+15559876543',  -- Example test number 2
                '+15555551234'   -- Example test number 3
            ],
            updated_at = NOW()
        WHERE id = dev_org_id;
    END IF;
END $$;

-- Step 7: Add columns for environment-specific Twilio configurations
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS twilio_dev_config JSONB DEFAULT '{}'::jsonb;

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS twilio_prod_config JSONB DEFAULT '{}'::jsonb;

-- Update the dev organization with dev TwiML app configuration
UPDATE organizations 
SET twilio_dev_config = jsonb_build_object(
    'twiml_app_sid', '', -- Will be populated with actual DEV TwiML App SID
    'voice_webhook_url', 'http://localhost:6000/api/v1/twilio/voice',
    'status_callback_url', 'http://localhost:6000/api/v1/twilio/status',
    'sms_webhook_url', 'http://localhost:6000/api/v1/twilio/sms'
),
twilio_prod_config = jsonb_build_object(
    'twiml_app_sid', '', -- Will be populated with actual PROD TwiML App SID
    'voice_webhook_url', 'https://lojiq.ai/api/v1/twilio/voice',
    'status_callback_url', 'https://lojiq.ai/api/v1/twilio/status',
    'sms_webhook_url', 'https://lojiq.ai/api/v1/twilio/sms'
)
WHERE name = 'lojiq Development Team';

-- Step 8: Create audit trail for this change
INSERT INTO rbac_audit_logs (
    id,
    organization_id,
    user_id,
    action,
    entity_type,
    entity_id,
    details,
    created_at
)
SELECT 
    gen_random_uuid(),
    id,
    '1fd40992-5550-44ba-9a44-32dc5fc7714f', -- Master admin user ID
    'development_organization_created',
    'organization',
    id,
    jsonb_build_object(
        'message', 'Development organization created with safety restrictions',
        'environment', 'development',
        'restrictions_applied', true
    ),
    NOW()
FROM organizations
WHERE name = 'lojiq Development Team';

-- Step 9: Add comments for documentation
COMMENT ON COLUMN organizations.is_development_org IS 'Flag to identify development/QA organizations that should have restricted capabilities';
COMMENT ON COLUMN organizations.environment_type IS 'Environment classification: production, development, qa, staging';
COMMENT ON COLUMN organizations.dev_restrictions IS 'JSON object containing development-specific restrictions like rate limits, call prefixes, etc';
COMMENT ON COLUMN organizations.whitelisted_phones IS 'Array of phone numbers that development organizations are allowed to call';
COMMENT ON COLUMN organizations.twilio_dev_config IS 'JSON object containing development Twilio configuration including TwiML app SID and webhook URLs';
COMMENT ON COLUMN organizations.twilio_prod_config IS 'JSON object containing production Twilio configuration including TwiML app SID and webhook URLs';

-- Step 10: Verify the setup
SELECT 
    'Development Organization Setup Complete' as status,
    name,
    is_development_org,
    environment_type,
    dev_restrictions,
    whitelisted_phones
FROM organizations
WHERE is_development_org = true;