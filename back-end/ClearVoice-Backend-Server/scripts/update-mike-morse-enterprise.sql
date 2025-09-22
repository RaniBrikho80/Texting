-- Update Mike Morse organization to be an enterprise account
UPDATE organizations
SET enterprise_billing_config = jsonb_build_object(
    'billing_model', 'per_minute',
    'per_minute_rate_cents', 22,
    'no_limits', true,
    'services_included', ARRAY['ai_receptionist', 'outbound_campaigns', 'custom_agents']
)
WHERE id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';

-- Verify the update
SELECT 
    id, 
    name, 
    enterprise_billing_config
FROM organizations 
WHERE id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';