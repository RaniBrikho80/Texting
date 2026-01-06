-- Backfill script: Update potential_deals with 'Valued Customer' to use real lead names
-- Run this ONCE after deploying the metadata.full_name fix
-- Execute in Supabase SQL Editor

-- Step 1: Update from call metadata (most reliable - full_name is stored on call record)
UPDATE potential_deals pd
SET lead_name = (c.metadata->>'full_name')
FROM calls c
WHERE pd.ultravox_call_id = c.ultravox_call_id
  AND pd.lead_name = 'Valued Customer'
  AND c.metadata->>'full_name' IS NOT NULL
  AND c.metadata->>'full_name' != ''
  AND c.metadata->>'full_name' != 'Valued Customer';

-- Step 2: Fallback - Update from leads table using lead_id if available
UPDATE potential_deals pd
SET lead_name = COALESCE(
    CONCAT(l.first_name, ' ', l.last_name),
    l.full_name
)
FROM leads l
WHERE pd.lead_id = l.id
  AND pd.lead_name = 'Valued Customer'
  AND (l.full_name IS NOT NULL OR (l.first_name IS NOT NULL AND l.last_name IS NOT NULL));

-- Step 3: Fallback - Match by phone number within the same campaign
UPDATE potential_deals pd
SET lead_name = COALESCE(
    CONCAT(l.first_name, ' ', l.last_name),
    l.full_name
)
FROM leads l
WHERE pd.campaign_id = l.campaign_id
  AND pd.lead_name = 'Valued Customer'
  AND (
    -- Match normalized phone numbers (strip non-digits, handle +1 prefix)
    REGEXP_REPLACE(pd.phone_number, '[^0-9]', '', 'g') = REGEXP_REPLACE(l.phone_number, '[^0-9]', '', 'g')
    OR REGEXP_REPLACE(pd.phone_number, '[^0-9]', '', 'g') = REGEXP_REPLACE(REGEXP_REPLACE(l.phone_number, '[^0-9]', '', 'g'), '^1', '', 'g')
  )
  AND (l.full_name IS NOT NULL OR (l.first_name IS NOT NULL AND l.last_name IS NOT NULL));

-- Verify results: Count remaining 'Valued Customer' entries
SELECT 
    'Before/After Summary' as description,
    COUNT(*) FILTER (WHERE lead_name = 'Valued Customer') as still_valued_customer,
    COUNT(*) FILTER (WHERE lead_name != 'Valued Customer') as has_real_name,
    COUNT(*) as total_deals
FROM potential_deals;
