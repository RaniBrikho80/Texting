-- Migration: Add Intent Tracking to Calls Table
-- Purpose: Track AI-detected customer intent for campaign KPIs
-- Date: 2025-10-21

-- Add intent_identified column to track if AI detected customer intent to visit/do business
ALTER TABLE calls 
ADD COLUMN IF NOT EXISTS intent_identified BOOLEAN DEFAULT FALSE;

-- Add intent_confidence column to store AI confidence score (0-100)
ALTER TABLE calls 
ADD COLUMN IF NOT EXISTS intent_confidence DECIMAL(5,2) DEFAULT 0.0;

-- Add index for fast campaign intent queries
CREATE INDEX IF NOT EXISTS idx_calls_campaign_intent 
ON calls(campaign_id, intent_identified) 
WHERE campaign_id IS NOT NULL;

-- Add index for intent confidence analysis
CREATE INDEX IF NOT EXISTS idx_calls_intent_confidence 
ON calls(intent_identified, intent_confidence) 
WHERE intent_identified = TRUE;

-- Add comments for documentation
COMMENT ON COLUMN calls.intent_identified IS 'AI-detected customer intent to visit/do business based on transcript analysis';
COMMENT ON COLUMN calls.intent_confidence IS 'AI confidence score (0-100) for intent detection';
