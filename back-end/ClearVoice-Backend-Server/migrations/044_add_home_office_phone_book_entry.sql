-- Description: Adds "Home Office" entry to handle existing cases and established clients
-- Phone: (248) 350-9050

-- Add Home Office entry to the Departments category
INSERT INTO phone_book_entries (Dparts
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
    '4042b82a-6abe-4f7
    '4042b82a-6abe-4f72-bffc-5ad658ada6ce', -- Mike Morse Law Firm organization ID2-bffc-5ad658ada6ce', -- Mike Morse Law Firm organization ID
    'faa1b126-b0c2-4c4c-b5ba-35981fd7a95c', -- Receptionist config ID
    (SELECT id FROM phone_book_categories WHERE receptionist_config_id = 'faa1b126-b0c2-4c4c-b5ba-35981fd7a95c' AND name = 'Management' LIMIT 1), -- Management category
    'Home Office',
    '(248) 350-9050',
    'phone',
    5, -- Medium-high priority, higher than intake for existing cases
    false,
    '{}',
    '{}',
    'America/New_York',
    'phone',
    false,
    'Home Office department for handling existing cases and established clients',
    '{}',
    '{"home", "office", "existing", "case", "current", "client", "established", "ongoing", "follow", "up", "followup", "settlement", "case", "update", "case", "status", "case", "progress", "case", "inquiry", "returning", "previous", "matter", "current", "matter", "ongoing", "matter"}',
    '{}',
    true,
    0,
    0.00,
    NOW(),
    NOW()
);

-- Log the migration
INSERT INTO migration_audit_log (
    migration_name,
    operation,
    table_name,
    new_values,
    created_at
) VALUES (
    '044_add_home_office_phone_book_entry',
    'INSERT',
    'phone_book_entries',
    jsonb_build_object(
        'description', 'Added Home Office phone book entry for Mike Morse Law Firm to handle existing cases',
        'contact_name', 'Home Office',
        'phone_number', '(248) 350-9050',
        'organization_id', '4042b82a-6abe-4f72-bffc-5ad658ada6ce',
        'category', 'Management',
        'migration_number', 44,
        'status', 'completed'
    ),
    NOW()
);

-- Verify the entry was created
SELECT 
    pbe.name,
    pbe.phone_number,
    pbc.name as category_name,
    pbe.search_keywords
FROM phone_book_entries pbe
LEFT JOIN phone_book_categories pbc ON pbe.category_id = pbc.id
WHERE pbe.name = 'Home Office'
  AND pbe.organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';