-- Migration: Add special phone number +15864964118 for Mike Morse organization
-- Date: 2025-08-11
-- Description: Adds the new special phone number +15864964118 to the system

BEGIN;

-- Insert the new special phone number +15864964118
INSERT INTO phone_numbers (
    id,
    phone_number,
    area_code,
    organization_id,
    is_active,
    status,
    number_type,
    friendly_name,
    capabilities,
    created_at,
    updated_at,
    purchased_at
) VALUES (
    gen_random_uuid(),
    '+15864964118',
    '586',
    '4042b82a-6abe-4f72-bffc-5ad658ada6ce', -- Mike Morse organization
    true,
    'active',
    'local',
    'Special Number 586-496-4118',
    '{"voice": true, "sms": true}',
    NOW(),
    NOW(),
    NOW()
);

COMMIT;