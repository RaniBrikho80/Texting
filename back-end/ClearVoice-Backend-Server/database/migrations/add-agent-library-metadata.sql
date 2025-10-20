-- ============================================================================
-- AGENT LIBRARY METADATA ENHANCEMENT
-- Adds rich metadata to campaign_agent_library for Fortune 500-grade UX
-- ============================================================================

-- Add metadata columns to campaign_agent_library
ALTER TABLE campaign_agent_library
ADD COLUMN IF NOT EXISTS description TEXT,
ADD COLUMN IF NOT EXISTS ai_generated_summary TEXT,
ADD COLUMN IF NOT EXISTS use_case_tags TEXT[],
ADD COLUMN IF NOT EXISTS custom_icon VARCHAR(50) DEFAULT '🤖',
ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS usage_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS performance_metrics JSONB DEFAULT '{}'::jsonb;

-- Add helpful comment
COMMENT ON COLUMN campaign_agent_library.description IS 'User-editable description of what this agent does';
COMMENT ON COLUMN campaign_agent_library.ai_generated_summary IS 'AI-generated summary of agent purpose (based on prompt analysis, never shows actual prompt)';
COMMENT ON COLUMN campaign_agent_library.use_case_tags IS 'Searchable tags like credit_triggers, refinance, cold_outreach';
COMMENT ON COLUMN campaign_agent_library.custom_icon IS 'Emoji or icon identifier for visual recognition';
COMMENT ON COLUMN campaign_agent_library.last_used_at IS 'When this agent was last selected for a campaign';
COMMENT ON COLUMN campaign_agent_library.usage_count IS 'Number of campaigns using this agent';
COMMENT ON COLUMN campaign_agent_library.performance_metrics IS 'Aggregated performance data: {success_rate, total_connected_calls, total_kpi_achieved}';

-- Create index for faster filtering
CREATE INDEX IF NOT EXISTS idx_agent_library_last_used ON campaign_agent_library(last_used_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_library_usage ON campaign_agent_library(usage_count DESC);
