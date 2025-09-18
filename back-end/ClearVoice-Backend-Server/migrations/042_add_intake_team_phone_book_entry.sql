-- Migration: Add Intake Team entry to phone book
-- Description: Adds "Intake Team" entry to the phone book for Mike Morse Law Firm
-- to handle auto accident intake transfers

-- Add Intake Team entry to the Departments category
INSERT INTO phone_book_entries (
    id,
    organization_id,
    receptionist_config_id,
    category_id,
    name,
    phone_number,
    transfer_mode,
    transfer_priority,
    is_emergency_contact,
    emergency_keywords,
    business_hours,
    timezone,
    preferred_contact_method,
    screening_required,
    notes,
    tags,
    search_keywords,
    metadata,
    is_active,
    contact_count,
    success_rate,
    created_at,
    updated_at
) VALUES (
    gen_random_uuid(),
    '4042b82a-6abe-4f72-bffc-5ad658ada6ce', -- Mike Morse Law Firm organization ID
    'faa1b126-b0c2-4c4c-b5ba-35981fd7a95c', -- Receptionist config ID
    'b3d0276f-4e5c-41d1-968a-e3c8e093e151', -- Departments category ID
    'Intake Team',
    '(248) 782-7688',
    'phone',
    10, -- High priority for intake calls
    false,
    '{}',
    '{}',
    'America/New_York',
    'phone',
    false,
    'Main intake team for auto accident and injury cases',
    '{}',
    '{"intake", "team", "auto", "accident", "injury", "cases", "new", "client"}',
    '{}',
    true,
    0,
    0.00,
    NOW(),
    NOW()
);

-- Verify the entry was created
SELECT 
    pbe.name,
    pbe.phone_number,
    pbc.name as category_name
FROM phone_book_entries pbe
JOIN phone_book_categories pbc ON pbe.category_id = pbc.id
WHERE pbe.name = 'Intake Team'
  AND pbe.organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';