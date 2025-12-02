-- Migration: Fix release_expired_deal_claims function to also clear assigned_to
-- Run this in Supabase SQL Editor

-- Drop and recreate the function to clear both claimed_by AND assigned_to
-- This ensures expired claims fully return deals to the Available pool

CREATE OR REPLACE FUNCTION release_expired_deal_claims()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Clear BOTH claimed_by AND assigned_to for expired claims
    -- This ensures deals fully return to the Available pool
    UPDATE potential_deals
    SET 
        claimed_by = NULL,
        claimed_at = NULL,
        claim_expires_at = NULL,
        assigned_to = NULL  -- IMPORTANT: Also clear assignment so deal returns to Available
    WHERE 
        claim_expires_at IS NOT NULL 
        AND claim_expires_at < NOW();
    
    -- Log how many were released (optional debugging)
    RAISE NOTICE 'Released % expired claims', (SELECT COUNT(*) FROM potential_deals WHERE claimed_by IS NULL AND assigned_to IS NULL AND claim_expires_at IS NULL);
END;
$$;

-- Also fix any currently glitched deals that have assigned_to but no claimed_by
-- These are "stuck" deals that should return to Available
UPDATE potential_deals
SET assigned_to = NULL
WHERE 
    claimed_by IS NULL 
    AND assigned_to IS NOT NULL;

-- Verify the fix
SELECT 
    id, 
    lead_name, 
    phone_number,
    claimed_by,
    assigned_to,
    claim_expires_at
FROM potential_deals
WHERE 
    (claimed_by IS NOT NULL OR assigned_to IS NOT NULL)
    AND archived_at IS NULL
    AND discarded = false
ORDER BY created_at DESC
LIMIT 10;
