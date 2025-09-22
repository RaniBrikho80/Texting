-- Add sample enterprise usage data for Mike Morse organization
-- This demonstrates per-minute billing at $0.22/minute

-- Sample AI Receptionist calls
INSERT INTO enterprise_usage_tracking (
    organization_id,
    ultravox_call_id,
    call_start_time,
    call_end_time,
    call_duration_seconds,
    billed_minutes,
    per_minute_rate_cents,
    total_charge_cents,
    service_type,
    is_legitimate,
    created_at
) VALUES 
    -- Today's calls
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_001_' || gen_random_uuid(), 
     NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour 45 minutes', 900, 15, 22, 330, 
     'receptionist', true, NOW() - INTERVAL '2 hours'),
    
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_002_' || gen_random_uuid(),
     NOW() - INTERVAL '4 hours', NOW() - INTERVAL '3 hours 50 minutes', 600, 10, 22, 220,
     'receptionist', true, NOW() - INTERVAL '4 hours'),
    
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_003_' || gen_random_uuid(),
     NOW() - INTERVAL '6 hours', NOW() - INTERVAL '5 hours 48 minutes', 720, 12, 22, 264,
     'receptionist', true, NOW() - INTERVAL '6 hours'),
    
    -- Yesterday's calls  
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_004_' || gen_random_uuid(),
     NOW() - INTERVAL '1 day 2 hours', NOW() - INTERVAL '1 day 1 hour 40 minutes', 1200, 20, 22, 440,
     'receptionist', true, NOW() - INTERVAL '1 day 2 hours'),
    
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_005_' || gen_random_uuid(),
     NOW() - INTERVAL '1 day 5 hours', NOW() - INTERVAL '1 day 4 hours 45 minutes', 900, 15, 22, 330,
     'receptionist', true, NOW() - INTERVAL '1 day 5 hours'),
    
    -- Outbound campaign calls
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_006_' || gen_random_uuid(),
     NOW() - INTERVAL '3 hours', NOW() - INTERVAL '2 hours 52 minutes', 480, 8, 22, 176,
     'outbound_campaigns', true, NOW() - INTERVAL '3 hours'),
    
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_007_' || gen_random_uuid(),
     NOW() - INTERVAL '1 day', NOW() - INTERVAL '23 hours 50 minutes', 600, 10, 22, 220,
     'outbound_campaigns', true, NOW() - INTERVAL '1 day'),
    
    -- Custom agent calls
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_008_' || gen_random_uuid(),
     NOW() - INTERVAL '5 hours', NOW() - INTERVAL '4 hours 30 minutes', 1800, 30, 22, 660,
     'custom_agents', true, NOW() - INTERVAL '5 hours'),
    
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_009_' || gen_random_uuid(),
     NOW() - INTERVAL '1 day 3 hours', NOW() - INTERVAL '1 day 2 hours 35 minutes', 1500, 25, 22, 550,
     'custom_agents', true, NOW() - INTERVAL '1 day 3 hours'),
    
    -- More calls from past week
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_010_' || gen_random_uuid(),
     NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days' + INTERVAL '8 minutes', 480, 8, 22, 176,
     'receptionist', true, NOW() - INTERVAL '2 days'),
     
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_011_' || gen_random_uuid(),
     NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days' + INTERVAL '15 minutes', 900, 15, 22, 330,
     'receptionist', true, NOW() - INTERVAL '3 days'),
     
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_012_' || gen_random_uuid(),
     NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days' + INTERVAL '20 minutes', 1200, 20, 22, 440,
     'outbound_campaigns', true, NOW() - INTERVAL '4 days'),
     
    ('4042b82a-6abe-4f72-bffc-5ad658ada6ce', 'call_013_' || gen_random_uuid(),
     NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days' + INTERVAL '12 minutes', 720, 12, 22, 264,
     'custom_agents', true, NOW() - INTERVAL '5 days');

-- Update the enterprise_usage summary table for current month
INSERT INTO enterprise_usage (
    organization_id,
    billing_period_start,
    billing_period_end,
    total_minutes,
    total_cost_cents,
    created_at
) VALUES (
    '4042b82a-6abe-4f72-bffc-5ad658ada6ce',
    DATE_TRUNC('month', CURRENT_DATE),
    DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month' - INTERVAL '1 day',
    (SELECT COALESCE(SUM(billed_minutes), 0) FROM enterprise_usage_tracking 
     WHERE organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce' 
     AND call_start_time >= DATE_TRUNC('month', CURRENT_DATE)),
    (SELECT COALESCE(SUM(total_charge_cents), 0) FROM enterprise_usage_tracking 
     WHERE organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce' 
     AND call_start_time >= DATE_TRUNC('month', CURRENT_DATE)),
    NOW()
)
ON CONFLICT (organization_id, billing_period_start) 
DO UPDATE SET
    total_minutes = EXCLUDED.total_minutes,
    total_cost_cents = EXCLUDED.total_cost_cents,
    updated_at = NOW();

-- Output summary
SELECT 
    'Sample enterprise usage data added for Mike Morse organization' as message,
    COUNT(*) as total_calls_added,
    SUM(billed_minutes) as total_minutes_billed,
    SUM(total_charge_cents) / 100.0 as total_charges_dollars
FROM enterprise_usage_tracking
WHERE organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce'
AND created_at >= NOW() - INTERVAL '1 hour';