-- Migration 039: Fix Cross-Organization Data Leakage
-- This migration fixes receptionist configs that have different organization_id
-- than their corresponding AI agents, which causes security breaches.

BEGIN;

-- Step 1: Identify cross-organization data inconsistencies
SELECT 
    'CROSS_ORG_DATA_LEAK' as issue_type,
    aa.agent_id,
    aa.agent_name,
    aa.organization_id as ai_agent_org,
    aa_org.name as ai_agent_org_name,
    rc.id as config_id,
    rc.organization_id as config_org,
    rc_org.name as config_org_name,
    'SECURITY_BREACH' as severity
FROM ai_agents aa
JOIN receptionist_configs rc ON aa.agent_id = rc.agent_id
LEFT JOIN organizations aa_org ON aa.organization_id = aa_org.id
LEFT JOIN organizations rc_org ON rc.organization_id = rc_org.id
WHERE aa.organization_id != rc.organization_id;

-- Step 2: Fix organization consistency - align receptionist_configs to match ai_agents
-- This ensures data isolation and security
UPDATE receptionist_configs 
SET 
    organization_id = (
        SELECT organization_id 
        FROM ai_agents 
        WHERE ai_agents.agent_id = receptionist_configs.agent_id
    ),
    updated_at = NOW()
WHERE agent_id IN (
    SELECT aa.agent_id
    FROM ai_agents aa
    JOIN receptionist_configs rc ON aa.agent_id = rc.agent_id
    WHERE aa.organization_id != rc.organization_id
);

-- Step 3: Verification - show all agents and their organization consistency
SELECT 
    'POST_FIX_VERIFICATION' as verification_type,
    aa.agent_id,
    aa.agent_name,
    aa.organization_id as ai_agent_org,
    aa_org.name as ai_agent_org_name,
    rc.id as config_id,
    rc.organization_id as config_org,
    rc_org.name as config_org_name,
    CASE 
        WHEN aa.organization_id = rc.organization_id THEN 'CONSISTENT'
        ELSE 'INCONSISTENT'
    END as data_consistency,
    aa.phone_number
FROM ai_agents aa
LEFT JOIN receptionist_configs rc ON aa.agent_id = rc.agent_id
LEFT JOIN organizations aa_org ON aa.organization_id = aa_org.id
LEFT JOIN organizations rc_org ON rc.organization_id = rc_org.id
WHERE aa.agent_type = 'receptionist'
ORDER BY aa.agent_name;

-- Step 4: Create audit log entry
INSERT INTO migration_audit_log (
    migration_name,
    operation,
    table_name,
    new_values,
    created_at
) VALUES (
    '039_fix_cross_organization_data_leakage',
    'security_fix',
    'receptionist_configs',
    jsonb_build_object(
        'description', 'Fixed critical cross-organization data leakage in receptionist configs',
        'severity', 'CRITICAL_SECURITY_BREACH',
        'affected_tables', ARRAY['receptionist_configs'],
        'status', 'completed',
        'migration_number', 39
    ),
    NOW()
);

COMMIT;

-- Security Notes:
-- 1. This migration aligns receptionist_configs.organization_id with ai_agents.organization_id
-- 2. Prevents cross-organization data exposure in dashboard listings
-- 3. Ensures proper data isolation for multi-tenant security
-- 4. AI agents are considered the authoritative source for organization membership
-- 5. After this fix, Megan's config will belong to Mike Morse org, not Zoom Mortgage