-- Backfill potential_deals lead_name from call metadata or leads table
-- Run this in Supabase SQL Editor to fix existing "Valued Customer" entries
-- 
-- This script:
-- 1. First tries to get lead name from the calls.metadata JSONB field (full_name key)
-- 2. Falls back to looking up from leads table via lead_id
-- 3. Falls back to matching lead by phone_number + campaign_id
-- 
-- Safe to run multiple times - only updates records with "Valued Customer" or NULL

-- Step 1: Update from calls.metadata.full_name
UPDATE potential_deals pd
SET 
    lead_name = c.metadata->>'full_name',
    updated_at = NOW()
FROM calls c
WHERE pd.ultravox_call_id = c.ultravox_call_id
    AND (pd.lead_name = 'Valued Customer' OR pd.lead_name IS NULL)
    AND c.metadata->>'full_name' IS NOT NULL
    AND c.metadata->>'full_name' != ''
    AND c.metadata->>'full_name' != 'Valued Customer';

-- Step 2: Update from leads table via lead_id (for any remaining)
UPDATE potential_deals pd
SET 
    lead_name = COALESCE(
        NULLIF(CONCAT(l.first_name, ' ', l.last_name), ' '),
        l.full_name
    ),
    lead_first_name = COALESCE(pd.lead_first_name, l.first_name),
    lead_last_name = COALESCE(pd.lead_last_name, l.last_name),
    lead_email = COALESCE(pd.lead_email, l.email),
    updated_at = NOW()
FROM leads l
WHERE pd.lead_id = l.id
    AND (pd.lead_name = 'Valued Customer' OR pd.lead_name IS NULL)
    AND (l.full_name IS NOT NULL OR (l.first_name IS NOT NULL AND l.last_name IS NOT NULL));

-- Step 3: Update from leads table via phone number + campaign_id match (for any remaining)
UPDATE potential_deals pd
SET 
    lead_name = COALESCE(
        NULLIF(CONCAT(l.first_name, ' ', l.last_name), ' '),
        l.full_name
    ),
    lead_id = COALESCE(pd.lead_id, l.id),
    lead_first_name = COALESCE(pd.lead_first_name, l.first_name),
    lead_last_name = COALESCE(pd.lead_last_name, l.last_name),
    lead_email = COALESCE(pd.lead_email, l.email),
    updated_at = NOW()
FROM leads l
WHERE pd.campaign_id = l.campaign_id
    AND (
        pd.phone_number = l.phone_number
        OR REPLACE(REPLACE(pd.phone_number, '+1', ''), '-', '') = REPLACE(REPLACE(l.phone_number, '+1', ''), '-', '')
    )
    AND (pd.lead_name = 'Valued Customer' OR pd.lead_name IS NULL)
    AND (l.full_name IS NOT NULL OR (l.first_name IS NOT NULL AND l.last_name IS NOT NULL));

-- Report what was updated
SELECT 
    COUNT(*) FILTER (WHERE lead_name != 'Valued Customer' AND lead_name IS NOT NULL) as deals_with_names,
    COUNT(*) FILTER (WHERE lead_name = 'Valued Customer' OR lead_name IS NULL) as deals_still_missing_names,
    COUNT(*) as total_deals
FROM potential_deals;
