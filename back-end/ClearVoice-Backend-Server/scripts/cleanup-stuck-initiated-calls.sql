-- ============================================================================
-- SQL Script: Clean up stuck 'initiated' calls in development database
-- ============================================================================
-- Description: This script marks all calls stuck in 'initiated' status as 'failed'
--              for development campaigns where AMD webhooks were routed to production
--              instead of the dev backend, leaving calls orphaned.
--
-- IMPORTANT: Run this in Supabase SQL Editor ONLY
-- DO NOT run this on production database
--
-- Instructions:
-- 1. Open Supabase Dashboard → SQL Editor
-- 2. Copy and paste this entire script
-- 3. Click "Run" to execute
-- ============================================================================

-- Mark all stuck 'initiated' calls as 'failed'  
-- These are calls where AMD webhook never reached dev backend
UPDATE calls
SET 
  status = 'failed',
  ended_at = NOW(),
  updated_at = NOW()
WHERE 
  -- Only update calls still in 'initiated' status
  status = 'initiated'
  
  -- Only calls that have been stuck for more than 5 minutes
  AND created_at < (NOW() - INTERVAL '5 minutes')
  
  -- No end time recorded (call never completed)
  AND ended_at IS NULL
  
  -- Campaign calls (not inbound/receptionist)
  AND campaign_id IS NOT NULL;

-- Show how many calls were updated
SELECT COUNT(*) as calls_cleaned_up
FROM calls
WHERE 
  status = 'failed'
  AND updated_at >= (NOW() - INTERVAL '1 second');

-- Show summary of call statuses after cleanup
SELECT 
  status,
  COUNT(*) as count,
  MAX(created_at) as most_recent
FROM calls
WHERE campaign_id IS NOT NULL
GROUP BY status
ORDER BY count DESC;
