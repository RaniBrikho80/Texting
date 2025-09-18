-- Migration 040: Fix UUID Phone Numbers and Agent Role Validation
-- This migration fixes ai_agents that have phone_number_id stored instead of actual phone numbers
-- and updates the validation function to allow RECEPTIONIST role

BEGIN;

-- Step 1: Fix the validation function to allow RECEPTIONIST
CREATE OR REPLACE FUNCTION validate_agent_update()
RETURNS TRIGGER AS $$
BEGIN
    -- Updated to allow RECEPTIONIST role
    IF NEW.agent_role NOT IN ('CUSTOMER_SERVICE', 'LOAN_SPECIALIST', 'RECEPTIONIST') THEN
        RAISE EXCEPTION 'Invalid agent_role. Must be CUSTOMER_SERVICE, LOAN_SPECIALIST, or RECEPTIONIST';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 2: First update agent_role to RECEPTIONIST for receptionist agents
UPDATE ai_agents 
SET agent_role = 'RECEPTIONIST'
WHERE agent_type = 'receptionist' 
AND agent_role = 'receptionist';

-- Step 3: Identify agents with UUID phone numbers (should be actual phone number strings)
SELECT 
    'AGENTS_WITH_UUID_PHONE_NUMBERS' as issue_type,
    aa.agent_id,
    aa.agent_name,
    aa.phone_number as current_phone_field,
    pn.phone_number as actual_phone_number,
    aa.organization_id,
    o.name as org_name
FROM ai_agents aa
LEFT JOIN phone_numbers pn ON aa.phone_number = pn.id::text
LEFT JOIN organizations o ON aa.organization_id = o.id
WHERE aa.phone_number ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
AND pn.phone_number IS NOT NULL;

-- Step 4: Fix agents by replacing UUID with actual phone number
UPDATE ai_agents 
SET phone_number = pn.phone_number
FROM phone_numbers pn
WHERE ai_agents.phone_number = pn.id::text
AND ai_agents.phone_number ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

-- Step 5: Verification - show all agents and their phone numbers after fix
SELECT 
    'POST_FIX_VERIFICATION' as verification_type,
    aa.agent_id,
    aa.agent_name,
    aa.phone_number,
    aa.agent_role,
    aa.organization_id,
    o.name as org_name,
    CASE 
        WHEN aa.phone_number ~ '^[+][0-9]+$' THEN 'CORRECT_PHONE_FORMAT'
        WHEN aa.phone_number ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN 'STILL_UUID_FORMAT'
        ELSE 'OTHER_FORMAT'
    END as phone_format_status
FROM ai_agents aa
LEFT JOIN organizations o ON aa.organization_id = o.id
WHERE aa.agent_type = 'receptionist'
ORDER BY aa.agent_name;

-- Step 6: Create audit log entry
INSERT INTO migration_audit_log (
    migration_name,
    operation,
    table_name,
    new_values,
    created_at
) VALUES (
    '040_fix_uuid_phone_numbers_in_ai_agents',
    'data_fix',
    'ai_agents',
    jsonb_build_object(
        'description', 'Fixed ai_agents with UUID phone numbers and updated validation to allow RECEPTIONIST role',
        'affected_tables', ARRAY['ai_agents'],
        'status', 'completed',
        'migration_number', 40,
        'validation_fix', 'Added RECEPTIONIST to allowed agent_role values'
    ),
    NOW()
);

COMMIT;

-- Instructions:
-- 1. This fixes existing agents with UUID phone numbers
-- 2. Updates validation function to allow RECEPTIONIST agent_role  
-- 3. Future agent creation will handle this correctly due to backend fixes
-- 4. Phone numbers should now display properly in frontend