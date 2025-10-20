-- REVISED KPI Tracking System Migration
-- This migration moves success_kpi_type to the agent level (campaign_agent_library)
-- where it belongs, instead of the campaign level.
-- 
-- IMPORTANT: Run this migration in Supabase SQL Editor
-- DO NOT use npm run db:push - this must be run manually

-- Step 1: Add success_kpi_type to campaign_agent_library table
ALTER TABLE campaign_agent_library
ADD COLUMN IF NOT EXISTS success_kpi_type VARCHAR(50) DEFAULT 'transfers_completed' CHECK (
  success_kpi_type IN (
    'transfers_completed',
    'interest_expressed', 
    'appointments_set',
    'information_captured',
    'positive_sentiment'
  )
);

COMMENT ON COLUMN campaign_agent_library.success_kpi_type IS 
'Defines what constitutes success for this agent. Set by prompt engineers during agent approval. Used to measure agent performance consistently across all campaigns.';

-- Step 2: Add campaign_agent_id to campaigns table to link campaigns to agent library
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS campaign_agent_id UUID REFERENCES campaign_agent_library(id) ON DELETE SET NULL;

COMMENT ON COLUMN campaigns.campaign_agent_id IS 
'Links this campaign to a reusable agent in the agent library. Campaign inherits the agent''s success_kpi_type.';

-- Step 3: Keep call connection tracking on calls table (correct location)
-- These columns track whether the call actually connected to a human
ALTER TABLE calls
ADD COLUMN IF NOT EXISTS call_connected BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS call_outcome VARCHAR(50) CHECK (
  call_outcome IN (
    'human_answered',
    'voicemail',
    'no_answer',
    'busy',
    'failed',
    'canceled'
  )
),
ADD COLUMN IF NOT EXISTS human_answer_timestamp TIMESTAMPTZ;

COMMENT ON COLUMN calls.call_connected IS 
'TRUE if a human answered (not voicemail/no-answer). Only connected calls count toward success metrics.';

COMMENT ON COLUMN calls.call_outcome IS 
'Detailed outcome of the call attempt. Used to distinguish between different non-connected scenarios.';

COMMENT ON COLUMN calls.human_answer_timestamp IS 
'Timestamp when a human answered the call. NULL for voicemail/no-answer.';

-- Step 4: Add KPI achievement tracking to calls table
ALTER TABLE calls
ADD COLUMN IF NOT EXISTS kpi_achieved BOOLEAN,
ADD COLUMN IF NOT EXISTS interest_expressed BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS appointment_set BOOLEAN DEFAULT false;

COMMENT ON COLUMN calls.kpi_achieved IS 
'Whether this call achieved the agent''s defined success metric. Evaluated after call ends based on campaign_agent_library.success_kpi_type.';

COMMENT ON COLUMN calls.interest_expressed IS 
'TRUE if lead expressed interest during the call. Used for interest_expressed KPI type.';

COMMENT ON COLUMN calls.appointment_set IS 
'TRUE if an appointment was scheduled during the call. Used for appointments_set KPI type.';

-- Step 5: Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_calls_connected_kpi ON calls(call_connected, kpi_achieved) 
WHERE call_connected = true;

CREATE INDEX IF NOT EXISTS idx_campaigns_agent_id ON campaigns(campaign_agent_id)
WHERE campaign_agent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_agent_library_kpi_type ON campaign_agent_library(success_kpi_type);

-- Step 6: Update existing agents to have a default KPI type if they don't have one
UPDATE campaign_agent_library
SET success_kpi_type = 'transfers_completed'
WHERE success_kpi_type IS NULL;

-- Step 7: Add validation to ensure new agents always have a KPI type
ALTER TABLE campaign_agent_library
ALTER COLUMN success_kpi_type SET NOT NULL;

-- Migration complete!
-- Next steps:
-- 1. Prompt engineers will select success_kpi_type when approving new agents
-- 2. Campaign creators select an agent, which sets campaign_agent_id and inherits the agent's success metric
-- 3. Performance metrics are calculated consistently across all uses of each agent
