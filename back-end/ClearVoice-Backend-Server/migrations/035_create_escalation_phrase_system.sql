-- Migration: 035_create_escalation_phrase_system.sql
-- Description: Create database foundation for AI-powered escalation phrase system
-- Date: 2025-09-02
-- Author: System Architecture

BEGIN;

-- =====================================================
-- AI-POWERED ESCALATION PHRASE SYSTEM MIGRATION
-- =====================================================
-- This migration creates the database foundation for an AI-powered escalation phrase
-- system that allows ClearVoice users to define natural language escalation scenarios
-- that are processed by LLMs into structured rules for intelligent call routing.
--
-- Key Features:
-- - Natural language escalation phrase input
-- - LLM processing for keyword/phrase extraction
-- - Analytics and cost tracking for LLM usage
-- - High-performance JSONB storage with GIN indexing
-- - Organization-scoped security with RLS
-- - Comprehensive PostgreSQL functions for CRUD operations

-- =====================================================
-- 1. ADD ESCALATION PHRASES COLUMN TO RECEPTIONIST_CONFIGS
-- =====================================================

-- Add escalation_phrases JSONB column to store escalation phrase configurations
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS escalation_phrases JSONB DEFAULT '[]';

-- Add comment explaining the escalation phrases structure
COMMENT ON COLUMN receptionist_configs.escalation_phrases IS 'JSONB array of escalation phrase objects containing user descriptions, AI-processed keywords/phrases, priority levels, and routing actions';

-- =====================================================
-- 2. CREATE ESCALATION PHRASE PROCESSING LOGS TABLE
-- =====================================================

-- Table to track LLM processing of escalation phrases for analytics and cost management
CREATE TABLE IF NOT EXISTS escalation_phrase_processing_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    
    -- User Input and Processing
    user_input TEXT NOT NULL,
    processed_output JSONB NOT NULL,
    processing_model VARCHAR(50) NOT NULL, -- 'openai-gpt4', 'claude-3', 'gemini-pro', etc.
    
    -- Cost and Performance Tracking
    processing_cost DECIMAL(10,4), -- Cost tracking for LLM usage in USD
    processing_time_ms INTEGER, -- Performance tracking in milliseconds
    
    -- Processing Metadata
    prompt_version VARCHAR(20) DEFAULT 'v1.0',
    tokens_used INTEGER,
    processing_status VARCHAR(20) DEFAULT 'completed' 
        CHECK (processing_status IN ('completed', 'failed', 'timeout', 'error')),
    error_message TEXT,
    
    -- Audit fields
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

-- Add table comments
COMMENT ON TABLE escalation_phrase_processing_logs IS 'Analytics and cost tracking for LLM processing of escalation phrases';
COMMENT ON COLUMN escalation_phrase_processing_logs.user_input IS 'Original user-provided natural language escalation description';
COMMENT ON COLUMN escalation_phrase_processing_logs.processed_output IS 'LLM-generated structured escalation phrase data with keywords, triggers, and actions';
COMMENT ON COLUMN escalation_phrase_processing_logs.processing_model IS 'LLM model used for processing (e.g., openai-gpt4, claude-3, gemini-pro)';
COMMENT ON COLUMN escalation_phrase_processing_logs.processing_cost IS 'Cost of LLM processing in USD for billing and analytics';
COMMENT ON COLUMN escalation_phrase_processing_logs.processing_time_ms IS 'Time taken for LLM processing in milliseconds for performance monitoring';

-- =====================================================
-- 3. CREATE PERFORMANCE INDEXES
-- =====================================================

-- GIN index for escalation phrases JSONB search and queries
CREATE INDEX IF NOT EXISTS idx_receptionist_configs_escalation_phrases 
ON receptionist_configs USING GIN (escalation_phrases);

-- Standard indexes for escalation phrase processing logs
CREATE INDEX IF NOT EXISTS idx_escalation_processing_logs_org_id 
ON escalation_phrase_processing_logs(organization_id);

CREATE INDEX IF NOT EXISTS idx_escalation_processing_logs_receptionist_id 
ON escalation_phrase_processing_logs(receptionist_config_id);

CREATE INDEX IF NOT EXISTS idx_escalation_processing_logs_created_at 
ON escalation_phrase_processing_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_escalation_processing_logs_status 
ON escalation_phrase_processing_logs(processing_status);

CREATE INDEX IF NOT EXISTS idx_escalation_processing_logs_model 
ON escalation_phrase_processing_logs(processing_model);

-- Composite index for common analytics queries
CREATE INDEX IF NOT EXISTS idx_escalation_processing_logs_org_created 
ON escalation_phrase_processing_logs(organization_id, created_at DESC);

-- =====================================================
-- 4. ENABLE ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS for escalation phrase processing logs
ALTER TABLE escalation_phrase_processing_logs ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 5. CREATE RLS POLICIES FOR SECURITY
-- =====================================================

-- Service role bypass for escalation phrase processing logs
CREATE POLICY "escalation_logs_service_role_all" ON escalation_phrase_processing_logs
FOR ALL TO service_role
USING (true)
WITH CHECK (true);

-- Organization members can view escalation processing logs for their organization
CREATE POLICY "escalation_logs_organization_access" ON escalation_phrase_processing_logs
FOR SELECT TO authenticated
USING (
    organization_id IN (
        SELECT ur.organization_id FROM user_roles ur 
        WHERE ur.user_id = auth.uid() AND ur.is_active = true
    )
);

-- Organization members can insert escalation processing logs for their organization
CREATE POLICY "escalation_logs_organization_insert" ON escalation_phrase_processing_logs
FOR INSERT TO authenticated
WITH CHECK (
    organization_id IN (
        SELECT ur.organization_id FROM user_roles ur 
        WHERE ur.user_id = auth.uid() AND ur.is_active = true
    )
);

-- =====================================================
-- 6. GRANT PERMISSIONS
-- =====================================================

-- Grant permissions for escalation phrase processing logs
GRANT ALL ON escalation_phrase_processing_logs TO service_role;
GRANT SELECT, INSERT ON escalation_phrase_processing_logs TO authenticated;

-- =====================================================
-- 7. CREATE POSTGRESQL FUNCTIONS FOR ESCALATION PHRASE OPERATIONS
-- =====================================================

-- Function to add escalation phrase to receptionist config
CREATE OR REPLACE FUNCTION add_escalation_phrase(
    p_receptionist_config_id UUID,
    p_escalation_phrase JSONB
) RETURNS JSONB AS $$
DECLARE
    v_updated_phrases JSONB;
    v_organization_id UUID;
BEGIN
    -- Get organization_id for security check
    SELECT organization_id INTO v_organization_id 
    FROM receptionist_configs 
    WHERE id = p_receptionist_config_id;
    
    -- Security check: ensure user has access to this organization
    IF NOT EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = auth.uid() 
        AND ur.organization_id = v_organization_id 
        AND ur.is_active = true
    ) THEN
        RAISE EXCEPTION 'Access denied: User does not have permission to modify this receptionist configuration';
    END IF;
    
    -- Add escalation phrase with generated ID and timestamps
    UPDATE receptionist_configs 
    SET escalation_phrases = escalation_phrases || jsonb_build_array(
        p_escalation_phrase || jsonb_build_object(
            'id', gen_random_uuid(),
            'created_at', NOW(),
            'updated_at', NOW()
        )
    ),
    updated_at = NOW()
    WHERE id = p_receptionist_config_id
    RETURNING escalation_phrases INTO v_updated_phrases;
    
    -- Return the updated escalation phrases array
    RETURN v_updated_phrases;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update escalation phrase
CREATE OR REPLACE FUNCTION update_escalation_phrase(
    p_receptionist_config_id UUID,
    p_phrase_id UUID,
    p_updated_phrase JSONB
) RETURNS JSONB AS $$
DECLARE
    v_updated_phrases JSONB;
    v_organization_id UUID;
BEGIN
    -- Get organization_id for security check
    SELECT organization_id INTO v_organization_id 
    FROM receptionist_configs 
    WHERE id = p_receptionist_config_id;
    
    -- Security check: ensure user has access to this organization
    IF NOT EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = auth.uid() 
        AND ur.organization_id = v_organization_id 
        AND ur.is_active = true
    ) THEN
        RAISE EXCEPTION 'Access denied: User does not have permission to modify this receptionist configuration';
    END IF;
    
    -- Update specific escalation phrase by ID
    UPDATE receptionist_configs 
    SET escalation_phrases = (
        SELECT jsonb_agg(
            CASE 
                WHEN (phrase->>'id')::UUID = p_phrase_id 
                THEN p_updated_phrase || jsonb_build_object('updated_at', NOW())
                ELSE phrase 
            END
        )
        FROM jsonb_array_elements(escalation_phrases) AS phrase
    ),
    updated_at = NOW()
    WHERE id = p_receptionist_config_id
    RETURNING escalation_phrases INTO v_updated_phrases;
    
    -- Return the updated escalation phrases array
    RETURN v_updated_phrases;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to delete escalation phrase
CREATE OR REPLACE FUNCTION delete_escalation_phrase(
    p_receptionist_config_id UUID,
    p_phrase_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_updated_phrases JSONB;
    v_organization_id UUID;
BEGIN
    -- Get organization_id for security check
    SELECT organization_id INTO v_organization_id 
    FROM receptionist_configs 
    WHERE id = p_receptionist_config_id;
    
    -- Security check: ensure user has access to this organization
    IF NOT EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = auth.uid() 
        AND ur.organization_id = v_organization_id 
        AND ur.is_active = true
    ) THEN
        RAISE EXCEPTION 'Access denied: User does not have permission to modify this receptionist configuration';
    END IF;
    
    -- Remove escalation phrase by ID
    UPDATE receptionist_configs 
    SET escalation_phrases = (
        SELECT jsonb_agg(phrase)
        FROM jsonb_array_elements(escalation_phrases) AS phrase
        WHERE (phrase->>'id')::UUID != p_phrase_id
    ),
    updated_at = NOW()
    WHERE id = p_receptionist_config_id
    RETURNING escalation_phrases INTO v_updated_phrases;
    
    -- Return the updated escalation phrases array
    RETURN v_updated_phrases;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get escalation phrases for a receptionist config
CREATE OR REPLACE FUNCTION get_escalation_phrases(
    p_receptionist_config_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_escalation_phrases JSONB;
    v_organization_id UUID;
BEGIN
    -- Get organization_id for security check
    SELECT organization_id INTO v_organization_id 
    FROM receptionist_configs 
    WHERE id = p_receptionist_config_id;
    
    -- Security check: ensure user has access to this organization
    IF NOT EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = auth.uid() 
        AND ur.organization_id = v_organization_id 
        AND ur.is_active = true
    ) THEN
        RAISE EXCEPTION 'Access denied: User does not have permission to view this receptionist configuration';
    END IF;
    
    -- Get escalation phrases
    SELECT escalation_phrases INTO v_escalation_phrases
    FROM receptionist_configs 
    WHERE id = p_receptionist_config_id;
    
    -- Return escalation phrases (empty array if null)
    RETURN COALESCE(v_escalation_phrases, '[]'::jsonb);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to log LLM processing of escalation phrases
CREATE OR REPLACE FUNCTION log_escalation_phrase_processing(
    p_organization_id UUID,
    p_receptionist_config_id UUID,
    p_user_input TEXT,
    p_processed_output JSONB,
    p_processing_model VARCHAR(50),
    p_processing_cost DECIMAL(10,4) DEFAULT NULL,
    p_processing_time_ms INTEGER DEFAULT NULL,
    p_tokens_used INTEGER DEFAULT NULL,
    p_prompt_version VARCHAR(20) DEFAULT 'v1.0'
) RETURNS UUID AS $$
DECLARE
    v_log_id UUID;
BEGIN
    -- Insert processing log
    INSERT INTO escalation_phrase_processing_logs (
        organization_id,
        receptionist_config_id,
        user_input,
        processed_output,
        processing_model,
        processing_cost,
        processing_time_ms,
        tokens_used,
        prompt_version,
        processing_status,
        created_by
    ) VALUES (
        p_organization_id,
        p_receptionist_config_id,
        p_user_input,
        p_processed_output,
        p_processing_model,
        p_processing_cost,
        p_processing_time_ms,
        p_tokens_used,
        p_prompt_version,
        'completed',
        auth.uid()
    ) RETURNING id INTO v_log_id;
    
    RETURN v_log_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get escalation phrase processing analytics
CREATE OR REPLACE FUNCTION get_escalation_phrase_analytics(
    p_organization_id UUID,
    p_start_date TIMESTAMPTZ DEFAULT NOW() - INTERVAL '30 days',
    p_end_date TIMESTAMPTZ DEFAULT NOW()
) RETURNS TABLE (
    total_processed BIGINT,
    total_cost DECIMAL(12,4),
    avg_processing_time_ms DECIMAL(10,2),
    most_used_model VARCHAR(50),
    processing_by_model JSONB,
    daily_usage JSONB
) AS $$
BEGIN
    RETURN QUERY
    WITH processing_stats AS (
        SELECT 
            COUNT(*) as total_count,
            SUM(processing_cost) as total_cost_sum,
            AVG(processing_time_ms) as avg_time,
            processing_model,
            DATE_TRUNC('day', created_at) as processing_date
        FROM escalation_phrase_processing_logs
        WHERE organization_id = p_organization_id
        AND created_at BETWEEN p_start_date AND p_end_date
        AND processing_status = 'completed'
        GROUP BY processing_model, DATE_TRUNC('day', created_at)
    ),
    model_usage AS (
        SELECT jsonb_object_agg(processing_model, total_count) as by_model
        FROM (
            SELECT processing_model, SUM(total_count) as total_count
            FROM processing_stats
            GROUP BY processing_model
        ) sub
    ),
    daily_usage_agg AS (
        SELECT jsonb_object_agg(processing_date::TEXT, total_count) as by_day
        FROM (
            SELECT processing_date, SUM(total_count) as total_count
            FROM processing_stats
            GROUP BY processing_date
        ) sub
    ),
    top_model AS (
        SELECT processing_model
        FROM processing_stats
        GROUP BY processing_model
        ORDER BY SUM(total_count) DESC
        LIMIT 1
    )
    SELECT 
        COALESCE(SUM(ps.total_count), 0)::BIGINT,
        COALESCE(SUM(ps.total_cost_sum), 0)::DECIMAL(12,4),
        COALESCE(AVG(ps.avg_time), 0)::DECIMAL(10,2),
        COALESCE(tm.processing_model, 'none'::VARCHAR(50)),
        COALESCE(mu.by_model, '{}'::JSONB),
        COALESCE(du.by_day, '{}'::JSONB)
    FROM processing_stats ps
    CROSS JOIN model_usage mu
    CROSS JOIN daily_usage_agg du
    CROSS JOIN top_model tm;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 8. GRANT EXECUTE PERMISSIONS ON FUNCTIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION add_escalation_phrase(UUID, JSONB) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION update_escalation_phrase(UUID, UUID, JSONB) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION delete_escalation_phrase(UUID, UUID) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION get_escalation_phrases(UUID) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION log_escalation_phrase_processing(UUID, UUID, TEXT, JSONB, VARCHAR, DECIMAL, INTEGER, INTEGER, VARCHAR) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION get_escalation_phrase_analytics(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO service_role, authenticated;

-- =====================================================
-- 9. INSERT EXAMPLE ESCALATION PHRASES FOR DOCUMENTATION
-- =====================================================

-- Insert example escalation phrases for common scenarios (commented out for production)
-- These examples demonstrate the JSONB structure and common use cases

/*
-- Example 1: Billing escalation with customer retention risk
UPDATE receptionist_configs 
SET escalation_phrases = escalation_phrases || jsonb_build_array(
    jsonb_build_object(
        'id', gen_random_uuid(),
        'user_description', 'When someone is really angry about their bill and threatens to leave',
        'trigger_keywords', ARRAY['angry', 'mad', 'upset', 'furious', 'bill', 'billing', 'payment', 'leave', 'cancel', 'switch'],
        'trigger_phrases', ARRAY['angry about bill', 'upset with billing', 'threatening to leave', 'cancel service', 'switch providers'],
        'priority_level', 8,
        'escalation_message', 'I understand your frustration with billing. Let me connect you with our billing specialist right away.',
        'transfer_reason', 'Billing escalation - customer retention risk',
        'transfer_department', 'billing_retention',
        'is_active', true,
        'created_at', NOW(),
        'updated_at', NOW()
    )
)
WHERE id = 'example-receptionist-config-id';

-- Example 2: Emergency medical situation
UPDATE receptionist_configs 
SET escalation_phrases = escalation_phrases || jsonb_build_array(
    jsonb_build_object(
        'id', gen_random_uuid(),
        'user_description', 'Medical emergency or urgent health situation requiring immediate attention',
        'trigger_keywords', ARRAY['emergency', 'urgent', 'bleeding', 'pain', 'chest pain', 'breathing', 'unconscious', 'accident'],
        'trigger_phrases', ARRAY['medical emergency', 'chest pain', 'trouble breathing', 'urgent medical', 'emergency room'],
        'priority_level', 10,
        'escalation_message', 'This sounds like a medical emergency. I am transferring you to our emergency line immediately.',
        'transfer_reason', 'Medical emergency - immediate attention required',
        'transfer_department', 'emergency_medical',
        'is_active', true,
        'created_at', NOW(),
        'updated_at', NOW()
    )
)
WHERE id = 'example-receptionist-config-id';

-- Example 3: VIP customer identification
UPDATE receptionist_configs 
SET escalation_phrases = escalation_phrases || jsonb_build_array(
    jsonb_build_object(
        'id', gen_random_uuid(),
        'user_description', 'VIP customer or high-value client needs special attention',
        'trigger_keywords', ARRAY['VIP', 'premium', 'executive', 'priority', 'important', 'urgent'],
        'trigger_phrases', ARRAY['VIP member', 'premium customer', 'executive account', 'priority client'],
        'priority_level', 7,
        'escalation_message', 'I see you are one of our valued VIP clients. Let me connect you with our priority support team.',
        'transfer_reason', 'VIP customer - priority handling',
        'transfer_department', 'vip_support',
        'is_active', true,
        'created_at', NOW(),
        'updated_at', NOW()
    )
)
WHERE id = 'example-receptionist-config-id';
*/

-- =====================================================
-- 10. ESCALATION PHRASE JSONB STRUCTURE DOCUMENTATION
-- =====================================================

-- The escalation_phrases column stores an array of escalation phrase objects with this structure:
-- [
--   {
--     "id": "uuid",                              -- Unique identifier for the escalation phrase
--     "user_description": "string",              -- User's natural language description
--     "trigger_keywords": ["array", "of", "strings"],  -- AI-extracted keywords that trigger escalation
--     "trigger_phrases": ["array", "of", "phrases"],   -- AI-extracted phrases that trigger escalation
--     "priority_level": number,                  -- Priority level from 1 (low) to 10 (critical)
--     "escalation_message": "string",            -- Message to play before transfer/action
--     "transfer_reason": "string",               -- Reason for escalation (for logging)
--     "transfer_department": "string",           -- Department or queue to transfer to
--     "transfer_number": "string",               -- Optional: specific phone number to transfer to
--     "action_type": "string",                   -- Type of action: "transfer", "priority_queue", "voicemail", "message"
--     "action_config": {...},                    -- Additional configuration for the action
--     "is_active": boolean,                      -- Whether this escalation phrase is active
--     "created_at": "timestamp",                 -- When this escalation phrase was created
--     "updated_at": "timestamp"                  -- When this escalation phrase was last updated
--   }
-- ]

-- =====================================================
-- 11. CREATE UPDATED_AT TRIGGER FOR PROCESSING LOGS
-- =====================================================

-- Create trigger function for updating updated_at (reuse existing if available)
CREATE OR REPLACE FUNCTION update_escalation_logs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Note: No updated_at column in processing logs table as it's primarily for analytics
-- and doesn't need update tracking

-- =====================================================
-- 12. VERIFICATION AND VALIDATION
-- =====================================================

DO $$
DECLARE
    column_exists BOOLEAN;
    table_exists BOOLEAN;
    index_count INTEGER;
    function_count INTEGER;
BEGIN
    -- Verify escalation_phrases column was added
    SELECT EXISTS(
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'receptionist_configs' 
        AND column_name = 'escalation_phrases'
    ) INTO column_exists;
    
    IF NOT column_exists THEN
        RAISE EXCEPTION 'Migration failed: escalation_phrases column not added to receptionist_configs';
    END IF;
    
    -- Verify processing logs table was created
    SELECT EXISTS(
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'escalation_phrase_processing_logs'
    ) INTO table_exists;
    
    IF NOT table_exists THEN
        RAISE EXCEPTION 'Migration failed: escalation_phrase_processing_logs table not created';
    END IF;
    
    -- Verify indexes were created
    SELECT COUNT(*) INTO index_count
    FROM pg_indexes 
    WHERE tablename IN ('receptionist_configs', 'escalation_phrase_processing_logs')
    AND indexname LIKE '%escalation%';
    
    IF index_count < 6 THEN
        RAISE WARNING 'Expected at least 6 escalation-related indexes, found %', index_count;
    END IF;
    
    -- Verify functions were created
    SELECT COUNT(*) INTO function_count
    FROM information_schema.routines
    WHERE routine_name LIKE '%escalation_phrase%' 
    OR routine_name IN ('add_escalation_phrase', 'update_escalation_phrase', 'delete_escalation_phrase', 'get_escalation_phrases');
    
    IF function_count < 6 THEN
        RAISE WARNING 'Expected at least 6 escalation phrase functions, found %', function_count;
    END IF;
    
    RAISE NOTICE 'AI-powered escalation phrase system migration completed successfully!';
    RAISE NOTICE 'Added escalation_phrases JSONB column to receptionist_configs table';
    RAISE NOTICE 'Created escalation_phrase_processing_logs table for LLM analytics';
    RAISE NOTICE 'Created % indexes for performance optimization', index_count;
    RAISE NOTICE 'Created % PostgreSQL functions for escalation phrase operations', function_count;
    RAISE NOTICE 'Added RLS policies for organization-scoped security';
    RAISE NOTICE 'System ready for AI-powered escalation phrase processing with LLM integration';
END $$;

COMMIT;

-- =====================================================
-- ROLLBACK INSTRUCTIONS (COMMENTED OUT)
-- =====================================================
-- UNCOMMENT AND RUN THE FOLLOWING TO ROLLBACK THIS MIGRATION
-- WARNING: This will remove all escalation phrase data and configuration

/*
-- ROLLBACK SCRIPT - ONLY RUN IF MIGRATION NEEDS TO BE REVERSED
-- WARNING: This will remove all escalation phrase data and functionality

BEGIN;

-- Drop functions
DROP FUNCTION IF EXISTS get_escalation_phrase_analytics(UUID, TIMESTAMPTZ, TIMESTAMPTZ);
DROP FUNCTION IF EXISTS log_escalation_phrase_processing(UUID, UUID, TEXT, JSONB, VARCHAR, DECIMAL, INTEGER, INTEGER, VARCHAR);
DROP FUNCTION IF EXISTS get_escalation_phrases(UUID);
DROP FUNCTION IF EXISTS delete_escalation_phrase(UUID, UUID);
DROP FUNCTION IF EXISTS update_escalation_phrase(UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS add_escalation_phrase(UUID, JSONB);
DROP FUNCTION IF EXISTS update_escalation_logs_updated_at();

-- Drop indexes
DROP INDEX IF EXISTS idx_escalation_processing_logs_org_created;
DROP INDEX IF EXISTS idx_escalation_processing_logs_model;
DROP INDEX IF EXISTS idx_escalation_processing_logs_status;
DROP INDEX IF EXISTS idx_escalation_processing_logs_created_at;
DROP INDEX IF EXISTS idx_escalation_processing_logs_receptionist_id;
DROP INDEX IF EXISTS idx_escalation_processing_logs_org_id;
DROP INDEX IF EXISTS idx_receptionist_configs_escalation_phrases;

-- Drop table
DROP TABLE IF EXISTS escalation_phrase_processing_logs CASCADE;

-- Remove column from receptionist_configs
ALTER TABLE receptionist_configs DROP COLUMN IF EXISTS escalation_phrases;

COMMIT;
*/