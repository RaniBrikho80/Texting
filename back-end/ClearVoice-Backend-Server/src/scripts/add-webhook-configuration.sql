-- Add webhook configuration storage to organizations table
-- This allows per-organization webhook URL configuration for better multi-tenant support

-- Step 1: Add webhook_config column to organizations table
ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS webhook_config JSONB DEFAULT jsonb_build_object(
    'voice_url', NULL,
    'voice_method', 'POST',
    'voice_fallback_url', NULL,
    'voice_fallback_method', 'POST',
    'status_callback_url', NULL,
    'status_callback_method', 'POST',
    'sms_url', NULL,
    'sms_method', 'POST',
    'sms_fallback_url', NULL,
    'sms_fallback_method', 'POST',
    'use_environment_defaults', true
);

-- Step 2: Add comment for documentation
COMMENT ON COLUMN organizations.webhook_config IS 'Webhook URLs configuration for Twilio integration. If use_environment_defaults is true or URLs are NULL, system falls back to environment variables';

-- Step 3: Update existing organizations to use default configuration
-- This maintains backward compatibility
UPDATE organizations
SET webhook_config = jsonb_build_object(
    'voice_url', NULL,
    'voice_method', 'POST',
    'voice_fallback_url', NULL,
    'voice_fallback_method', 'POST',
    'status_callback_url', NULL,
    'status_callback_method', 'POST',
    'sms_url', NULL,
    'sms_method', 'POST',
    'sms_fallback_url', NULL,
    'sms_fallback_method', 'POST',
    'use_environment_defaults', true
)
WHERE webhook_config IS NULL;

-- Step 4: Update development organization with specific webhook URLs if it exists
UPDATE organizations
SET webhook_config = jsonb_build_object(
    'voice_url', 'http://localhost:6000/api/v1/ai-agents/incoming',
    'voice_method', 'POST',
    'voice_fallback_url', 'http://localhost:6000/api/v1/ai-agents/incoming',
    'voice_fallback_method', 'POST',
    'status_callback_url', 'http://localhost:6000/api/v1/twilio/status',
    'status_callback_method', 'POST',
    'sms_url', 'http://localhost:6000/api/v1/twilio/sms',
    'sms_method', 'POST',
    'sms_fallback_url', 'http://localhost:6000/api/v1/twilio/sms',
    'sms_fallback_method', 'POST',
    'use_environment_defaults', false
)
WHERE name = 'lojiq Development Team' AND is_development_org = true;

-- Step 5: Create index for performance when querying by webhook configuration
CREATE INDEX IF NOT EXISTS idx_organizations_webhook_config 
ON organizations USING GIN (webhook_config);

-- Step 6: Example configurations for different environments (commented out, for reference)
/*
-- Production organization example:
UPDATE organizations
SET webhook_config = jsonb_build_object(
    'voice_url', 'https://lojiq.ai/api/v1/ai-agents/incoming',
    'voice_method', 'POST',
    'voice_fallback_url', 'https://lojiq.ai/api/v1/ai-agents/incoming',
    'voice_fallback_method', 'POST',
    'status_callback_url', 'https://lojiq.ai/api/v1/twilio/status',
    'status_callback_method', 'POST',
    'sms_url', 'https://lojiq.ai/api/v1/twilio/sms',
    'sms_method', 'POST',
    'sms_fallback_url', 'https://lojiq.ai/api/v1/twilio/sms',
    'sms_fallback_method', 'POST',
    'use_environment_defaults', false
)
WHERE id = 'your-production-org-id';

-- Staging organization example:
UPDATE organizations
SET webhook_config = jsonb_build_object(
    'voice_url', 'https://staging.lojiq.ai/api/v1/ai-agents/incoming',
    'voice_method', 'POST',
    'voice_fallback_url', 'https://staging.lojiq.ai/api/v1/ai-agents/incoming',
    'voice_fallback_method', 'POST',
    'status_callback_url', 'https://staging.lojiq.ai/api/v1/twilio/status',
    'status_callback_method', 'POST',
    'sms_url', 'https://staging.lojiq.ai/api/v1/twilio/sms',
    'sms_method', 'POST',
    'sms_fallback_url', 'https://staging.lojiq.ai/api/v1/twilio/sms',
    'sms_fallback_method', 'POST',
    'use_environment_defaults', false
)
WHERE id = 'your-staging-org-id';
*/