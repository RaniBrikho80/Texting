-- ============================================================================
-- CAMPAIGN KPI TRACKING
-- Configurable success metrics per campaign and per call
-- ============================================================================

-- Create enum for KPI types
DO $$ BEGIN
  CREATE TYPE campaign_kpi_type AS ENUM (
    'transfers',
    'interest_expressed',
    'appointments_set',
    'info_captured',
    'positive_sentiment'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Add KPI configuration to campaigns table
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS success_kpi_type campaign_kpi_type DEFAULT 'transfers';

-- Add KPI outcome tracking to calls table
ALTER TABLE calls
ADD COLUMN IF NOT EXISTS kpi_achieved BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS interest_expressed BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS appointment_set BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS info_captured JSONB DEFAULT '{}'::jsonb;

-- Add helpful comments
COMMENT ON COLUMN campaigns.success_kpi_type IS 'What metric defines success for this campaign (varies by industry)';
COMMENT ON COLUMN calls.kpi_achieved IS 'TRUE if this call met the campaign success criteria (calculated based on success_kpi_type)';
COMMENT ON COLUMN calls.interest_expressed IS 'TRUE if caller expressed interest (used for KPI calculation)';
COMMENT ON COLUMN calls.appointment_set IS 'TRUE if an appointment was scheduled (used for KPI calculation)';
COMMENT ON COLUMN calls.info_captured IS 'Structured data captured during the call (forms, answers, etc.)';

-- Create indexes for performance queries
CREATE INDEX IF NOT EXISTS idx_calls_kpi_achieved ON calls(kpi_achieved) WHERE kpi_achieved = true;
CREATE INDEX IF NOT EXISTS idx_campaigns_kpi_type ON campaigns(success_kpi_type);
