-- Fix missing balance record for The Probate Pro organization
-- This organization was created through master admin panel and is missing its balance record

INSERT INTO organization_balances (
    organization_id,
    balance,
    created_at,
    updated_at
) VALUES (
    '6752506f-f33a-42f6-b66f-af354908981a',
    0.00,
    NOW(),
    NOW()
);