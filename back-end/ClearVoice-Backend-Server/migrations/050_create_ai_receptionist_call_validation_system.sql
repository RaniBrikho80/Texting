-- Migration: 050_create_ai_receptionist_call_validation_system.sql
-- Description: Create AI receptionist call validation and plan tracking system
-- Date: 2025-09-10
-- Author: System Migration
--
-- This migration implements a comprehensive call validation and quota tracking system
-- for AI receptionist services with billing period management, AI validation results,
-- and organization-level usage monitoring.

BEGIN;

-- =====================================================
-- AI RECEPTIONIST CALL VALIDATION SYSTEM MIGRATION
-- =====================================================

-- 1. Create organization_receptionist_quotas table
-- ========================================
-- Tracks organization-level quota usage with billing periods and cost tracking
CREATE TABLE organization_receptionist_quotas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Billing Period Management
    billing_period_start DATE NOT NULL,
    billing_period_end DATE NOT NULL,
    subscription_plan_id UUID REFERENCES subscription_plans(id) ON DELETE SET NULL,
    plan_tier VARCHAR(20) NOT NULL CHECK (plan_tier IN ('starter', 'basic', 'pro', 'enterprise')),
    
    -- Plan Configuration
    calls_included INTEGER NOT NULL DEFAULT 0,
    overage_rate_cents INTEGER NOT NULL DEFAULT 0, -- Cost per overage call in cents
    is_unlimited BOOLEAN DEFAULT false, -- Enterprise unlimited flag
    
    -- Usage Counters
    legitimate_calls_used INTEGER NOT NULL DEFAULT 0,
    total_calls_processed INTEGER NOT NULL DEFAULT 0,
    overage_calls INTEGER NOT NULL DEFAULT 0,
    invalid_calls_filtered INTEGER NOT NULL DEFAULT 0,
    
    -- Cost Tracking (all costs in cents)
    base_cost_cents INTEGER NOT NULL DEFAULT 0, -- Monthly subscription cost
    overage_cost_cents INTEGER NOT NULL DEFAULT 0, -- Total overage charges
    enterprise_usage_cost_cents INTEGER NOT NULL DEFAULT 0, -- Enterprise per-call costs
    total_cost_cents INTEGER GENERATED ALWAYS AS (
        base_cost_cents + overage_cost_cents + enterprise_usage_cost_cents
    ) STORED,
    
    -- AI Validation Statistics
    ai_validation_accuracy DECIMAL(5,4) DEFAULT 0.0, -- Overall accuracy rate (0-1)
    ai_confidence_avg DECIMAL(5,4) DEFAULT 0.0, -- Average confidence score (0-1)
    validation_processing_time_avg_ms INTEGER DEFAULT 0,
    
    -- Quota Status Tracking
    quota_status VARCHAR(20) DEFAULT 'normal' CHECK (
        quota_status IN ('normal', 'warning', 'exceeded', 'unlimited')
    ),
    quota_percentage_used DECIMAL(5,2) GENERATED ALWAYS AS (
        CASE 
            WHEN is_unlimited THEN 0.0
            WHEN calls_included = 0 THEN 100.0
            ELSE LEAST(100.0, (legitimate_calls_used * 100.0 / calls_included))
        END
    ) STORED,
    
    -- Metadata and Audit
    metadata JSONB DEFAULT '{}',
    billing_notes TEXT,
    last_quota_check TIMESTAMPTZ DEFAULT NOW(),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT unique_organization_billing_period 
        UNIQUE(organization_id, billing_period_start),
    CONSTRAINT valid_billing_period 
        CHECK (billing_period_end > billing_period_start),
    CONSTRAINT valid_usage_counters 
        CHECK (
            legitimate_calls_used >= 0 AND 
            total_calls_processed >= legitimate_calls_used AND
            overage_calls >= 0 AND
            invalid_calls_filtered >= 0
        ),
    CONSTRAINT valid_cost_values 
        CHECK (
            base_cost_cents >= 0 AND 
            overage_cost_cents >= 0 AND 
            enterprise_usage_cost_cents >= 0
        ),
    CONSTRAINT valid_ai_stats 
        CHECK (
            ai_validation_accuracy >= 0.0 AND ai_validation_accuracy <= 1.0 AND
            ai_confidence_avg >= 0.0 AND ai_confidence_avg <= 1.0 AND
            validation_processing_time_avg_ms >= 0
        )
);

-- 2. Create receptionist_call_events table
-- ========================================
-- Detailed tracking of each call with AI validation results and billing impact
CREATE TABLE receptionist_call_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    quota_record_id UUID REFERENCES organization_receptionist_quotas(id) ON DELETE SET NULL,
    
    -- Call Identification
    call_id BIGINT REFERENCES calls(id) ON DELETE SET NULL,
    ultravox_call_id VARCHAR(255),
    twilio_call_sid VARCHAR(255),
    
    -- Call Details
    call_start_time TIMESTAMPTZ NOT NULL,
    call_end_time TIMESTAMPTZ,
    call_duration_seconds INTEGER,
    caller_phone_number VARCHAR(20) NOT NULL,
    called_phone_number VARCHAR(20) NOT NULL,
    ai_agent_id UUID, -- References ai_agents(id) - added conditionally below
    
    -- AI Validation Results
    validation_status VARCHAR(20) DEFAULT 'pending' CHECK (
        validation_status IN ('pending', 'processing', 'completed', 'failed', 'skipped')
    ),
    is_legitimate_call BOOLEAN,
    legitimacy_confidence DECIMAL(5,4), -- AI confidence in legitimacy determination (0-1)
    call_category VARCHAR(50), -- business, personal, spam, robocall, etc.
    validation_reasoning TEXT, -- AI explanation for validation decision
    validation_flags TEXT[], -- Array of validation flags (short_duration, no_speech, etc.)
    
    -- Billing Results
    billing_status VARCHAR(20) DEFAULT 'pending' CHECK (
        billing_status IN ('pending', 'counted', 'excluded', 'overage', 'error')
    ),
    quota_impact INTEGER DEFAULT 0, -- How many quota calls this consumed (usually 0 or 1)
    overage_charge_cents INTEGER DEFAULT 0, -- Overage cost for this call in cents
    billing_notes TEXT, -- Additional billing context
    
    -- Performance Metrics
    transcript_quality_score DECIMAL(5,4), -- Quality of call transcript (0-1)
    ai_response_time_ms INTEGER, -- Time for AI to respond during call
    validation_processing_time_ms INTEGER, -- Time to validate call post-completion
    
    -- Metadata and Context
    call_context JSONB DEFAULT '{}', -- Additional call context data
    validation_metadata JSONB DEFAULT '{}', -- AI validation detailed results
    
    -- Audit Trail
    processed_at TIMESTAMPTZ,
    processed_by VARCHAR(50) DEFAULT 'ai_validation_service',
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT valid_call_duration 
        CHECK (call_duration_seconds IS NULL OR call_duration_seconds >= 0),
    CONSTRAINT valid_confidence_scores 
        CHECK (
            (legitimacy_confidence IS NULL OR 
             (legitimacy_confidence >= 0.0 AND legitimacy_confidence <= 1.0)) AND
            (transcript_quality_score IS NULL OR 
             (transcript_quality_score >= 0.0 AND transcript_quality_score <= 1.0))
        ),
    CONSTRAINT valid_response_times 
        CHECK (
            (ai_response_time_ms IS NULL OR ai_response_time_ms >= 0) AND
            (validation_processing_time_ms IS NULL OR validation_processing_time_ms >= 0)
        ),
    CONSTRAINT valid_billing_values 
        CHECK (
            quota_impact >= 0 AND 
            overage_charge_cents >= 0
        ),
    CONSTRAINT valid_call_times 
        CHECK (call_end_time IS NULL OR call_end_time >= call_start_time)
);

-- 3. Add conditional foreign key constraint for ai_agents
-- ========================================
DO $$
BEGIN
    -- Check if ai_agents table exists and has id column
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'ai_agents' AND column_name = 'id'
    ) THEN
        ALTER TABLE receptionist_call_events
        ADD CONSTRAINT fk_receptionist_call_events_ai_agent
        FOREIGN KEY (ai_agent_id)
        REFERENCES ai_agents(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 4. Create performance-optimized indexes
-- ========================================

-- Organization Receptionist Quotas Indexes
CREATE INDEX IF NOT EXISTS idx_org_receptionist_quotas_organization 
    ON organization_receptionist_quotas(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_receptionist_quotas_billing_period 
    ON organization_receptionist_quotas(organization_id, billing_period_start, billing_period_end);
CREATE INDEX IF NOT EXISTS idx_org_receptionist_quotas_quota_status 
    ON organization_receptionist_quotas(quota_status) WHERE quota_status IN ('warning', 'exceeded');
CREATE INDEX IF NOT EXISTS idx_org_receptionist_quotas_last_check 
    ON organization_receptionist_quotas(last_quota_check);
CREATE INDEX IF NOT EXISTS idx_org_receptionist_quotas_plan 
    ON organization_receptionist_quotas(subscription_plan_id) WHERE subscription_plan_id IS NOT NULL;

-- Receptionist Call Events Indexes
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_organization 
    ON receptionist_call_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_quota 
    ON receptionist_call_events(quota_record_id) WHERE quota_record_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_call_time 
    ON receptionist_call_events(organization_id, call_start_time DESC);
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_validation_status 
    ON receptionist_call_events(validation_status) WHERE validation_status IN ('pending', 'processing');
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_billing_status 
    ON receptionist_call_events(billing_status) WHERE billing_status = 'pending';
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_legitimate 
    ON receptionist_call_events(organization_id, is_legitimate_call) WHERE is_legitimate_call = true;
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_call_id 
    ON receptionist_call_events(call_id) WHERE call_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_ultravox 
    ON receptionist_call_events(ultravox_call_id) WHERE ultravox_call_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_twilio 
    ON receptionist_call_events(twilio_call_sid) WHERE twilio_call_sid IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_caller_phone 
    ON receptionist_call_events(caller_phone_number);

-- Composite indexes for common analytics queries
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_org_billing_legitimate 
    ON receptionist_call_events(organization_id, billing_status, is_legitimate_call, call_start_time DESC);
CREATE INDEX IF NOT EXISTS idx_receptionist_call_events_quota_stats 
    ON receptionist_call_events(quota_record_id, is_legitimate_call, quota_impact);

-- 5. Enable Row Level Security (RLS)
-- ========================================
ALTER TABLE organization_receptionist_quotas ENABLE ROW LEVEL SECURITY;
ALTER TABLE receptionist_call_events ENABLE ROW LEVEL SECURITY;

-- 6. Create RLS policies for organization isolation
-- ========================================

-- Service role bypass policies
CREATE POLICY "org_receptionist_quotas_service_role_access" ON organization_receptionist_quotas
    FOR ALL TO service_role USING (true);
CREATE POLICY "receptionist_call_events_service_role_access" ON receptionist_call_events
    FOR ALL TO service_role USING (true);

-- Organization member access policies
CREATE POLICY "org_receptionist_quotas_org_isolation" ON organization_receptionist_quotas
    FOR ALL TO authenticated
    USING (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur
            WHERE ur.user_id = auth.uid() AND ur.is_active = true
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur
            WHERE ur.user_id = auth.uid() AND ur.is_active = true
        )
    );

CREATE POLICY "receptionist_call_events_org_isolation" ON receptionist_call_events
    FOR ALL TO authenticated
    USING (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur
            WHERE ur.user_id = auth.uid() AND ur.is_active = true
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur
            WHERE ur.user_id = auth.uid() AND ur.is_active = true
        )
    );

-- 7. Grant appropriate permissions
-- ========================================
GRANT ALL ON organization_receptionist_quotas TO service_role;
GRANT SELECT, INSERT, UPDATE ON organization_receptionist_quotas TO authenticated;

GRANT ALL ON receptionist_call_events TO service_role;
GRANT SELECT, INSERT, UPDATE ON receptionist_call_events TO authenticated;

-- 8. Create updated_at triggers
-- ========================================
CREATE OR REPLACE FUNCTION update_receptionist_quota_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_receptionist_call_events_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_organization_receptionist_quotas_updated_at
    BEFORE UPDATE ON organization_receptionist_quotas
    FOR EACH ROW EXECUTE FUNCTION update_receptionist_quota_updated_at();

CREATE TRIGGER update_receptionist_call_events_updated_at
    BEFORE UPDATE ON receptionist_call_events
    FOR EACH ROW EXECUTE FUNCTION update_receptionist_call_events_updated_at();

-- 9. Create v_organization_call_usage view
-- ========================================
-- Comprehensive organization usage summary with quota status calculation
CREATE OR REPLACE VIEW v_organization_call_usage AS
SELECT
    orq.organization_id,
    orq.id as quota_record_id,
    
    -- Organization Information
    o.name as organization_name,
    o.organization_type,
    
    -- Billing Period Information
    orq.billing_period_start,
    orq.billing_period_end,
    orq.plan_tier,
    orq.subscription_plan_id,
    sp.name as plan_name,
    
    -- Plan Configuration
    orq.calls_included,
    orq.overage_rate_cents,
    orq.is_unlimited,
    
    -- Usage Statistics
    orq.legitimate_calls_used,
    orq.total_calls_processed,
    orq.overage_calls,
    orq.invalid_calls_filtered,
    
    -- Usage Percentages
    orq.quota_percentage_used,
    CASE 
        WHEN orq.is_unlimited THEN 0.0
        WHEN orq.calls_included = 0 THEN 100.0
        ELSE ROUND((orq.total_calls_processed * 100.0 / orq.calls_included)::NUMERIC, 2)
    END as total_usage_percentage,
    
    -- Quota Status Calculation
    CASE
        WHEN orq.is_unlimited THEN 'unlimited'
        WHEN orq.quota_percentage_used >= 100 THEN 'exceeded'
        WHEN orq.quota_percentage_used >= 85 THEN 'warning'
        ELSE 'normal'
    END as calculated_quota_status,
    
    -- Cost Information (in cents)
    orq.base_cost_cents,
    orq.overage_cost_cents,
    orq.enterprise_usage_cost_cents,
    orq.total_cost_cents,
    
    -- Cost in dollars for display
    ROUND(orq.total_cost_cents / 100.0, 2) as total_cost_dollars,
    ROUND(orq.overage_cost_cents / 100.0, 2) as overage_cost_dollars,
    
    -- AI Validation Statistics
    orq.ai_validation_accuracy,
    orq.ai_confidence_avg,
    orq.validation_processing_time_avg_ms,
    
    -- Derived Analytics
    CASE 
        WHEN orq.total_calls_processed = 0 THEN 0.0
        ELSE ROUND((orq.invalid_calls_filtered * 100.0 / orq.total_calls_processed)::NUMERIC, 2)
    END as spam_filter_rate,
    
    CASE 
        WHEN orq.total_calls_processed = 0 THEN 0.0
        ELSE ROUND((orq.legitimate_calls_used * 100.0 / orq.total_calls_processed)::NUMERIC, 2)
    END as legitimate_call_rate,
    
    -- Remaining quota calculations
    CASE
        WHEN orq.is_unlimited THEN NULL
        ELSE GREATEST(0, orq.calls_included - orq.legitimate_calls_used)
    END as calls_remaining,
    
    -- Days remaining in billing period
    (orq.billing_period_end - CURRENT_DATE)::INTEGER as days_remaining,
    
    -- Timestamps
    orq.created_at,
    orq.updated_at,
    orq.last_quota_check

FROM organization_receptionist_quotas orq
INNER JOIN organizations o ON o.id = orq.organization_id
LEFT JOIN subscription_plans sp ON sp.id = orq.subscription_plan_id;

-- 10. Create utility functions for quota management
-- ========================================

-- Function to get current billing period quota for an organization
CREATE OR REPLACE FUNCTION get_current_quota_for_organization(p_organization_id UUID)
RETURNS TABLE (
    quota_record_id UUID,
    calls_included INTEGER,
    legitimate_calls_used INTEGER,
    calls_remaining INTEGER,
    quota_status VARCHAR(20),
    is_unlimited BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        orq.id,
        orq.calls_included,
        orq.legitimate_calls_used,
        CASE
            WHEN orq.is_unlimited THEN NULL
            ELSE GREATEST(0, orq.calls_included - orq.legitimate_calls_used)
        END,
        orq.quota_status,
        orq.is_unlimited
    FROM organization_receptionist_quotas orq
    WHERE orq.organization_id = p_organization_id
    AND CURRENT_DATE BETWEEN orq.billing_period_start AND orq.billing_period_end
    ORDER BY orq.billing_period_start DESC
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update quota usage after call validation
CREATE OR REPLACE FUNCTION update_quota_usage(
    p_organization_id UUID,
    p_is_legitimate BOOLEAN,
    p_overage_charge_cents INTEGER DEFAULT 0
)
RETURNS BOOLEAN AS $$
DECLARE
    quota_record organization_receptionist_quotas%ROWTYPE;
    calls_over_limit INTEGER;
BEGIN
    -- Get current quota record
    SELECT * INTO quota_record
    FROM organization_receptionist_quotas
    WHERE organization_id = p_organization_id
    AND CURRENT_DATE BETWEEN billing_period_start AND billing_period_end
    FOR UPDATE;
    
    IF NOT FOUND THEN
        RAISE WARNING 'No active billing period found for organization %', p_organization_id;
        RETURN false;
    END IF;
    
    -- Update counters
    UPDATE organization_receptionist_quotas
    SET 
        total_calls_processed = total_calls_processed + 1,
        legitimate_calls_used = CASE 
            WHEN p_is_legitimate THEN legitimate_calls_used + 1 
            ELSE legitimate_calls_used 
        END,
        invalid_calls_filtered = CASE 
            WHEN NOT p_is_legitimate THEN invalid_calls_filtered + 1 
            ELSE invalid_calls_filtered 
        END,
        overage_calls = CASE
            WHEN p_is_legitimate AND NOT is_unlimited AND legitimate_calls_used >= calls_included 
            THEN overage_calls + 1
            ELSE overage_calls
        END,
        overage_cost_cents = overage_cost_cents + p_overage_charge_cents,
        quota_status = CASE
            WHEN is_unlimited THEN 'unlimited'
            WHEN legitimate_calls_used + CASE WHEN p_is_legitimate THEN 1 ELSE 0 END >= calls_included THEN 'exceeded'
            WHEN (legitimate_calls_used + CASE WHEN p_is_legitimate THEN 1 ELSE 0 END) * 100.0 / calls_included >= 85 THEN 'warning'
            ELSE 'normal'
        END,
        last_quota_check = NOW(),
        updated_at = NOW()
    WHERE id = quota_record.id;
    
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to create new billing period quota record
CREATE OR REPLACE FUNCTION create_billing_period_quota(
    p_organization_id UUID,
    p_billing_start DATE,
    p_billing_end DATE,
    p_subscription_plan_id UUID DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    new_quota_id UUID;
    plan_info RECORD;
BEGIN
    -- Get plan information
    IF p_subscription_plan_id IS NOT NULL THEN
        SELECT 
            plan_tier,
            monthly_calls_included,
            monthly_price_cents
        INTO plan_info
        FROM subscription_plans
        WHERE id = p_subscription_plan_id;
    ELSE
        -- Default to starter plan if no subscription found
        plan_info.plan_tier := 'starter';
        plan_info.monthly_calls_included := 50;
        plan_info.monthly_price_cents := 9900; -- $99
    END IF;
    
    -- Create quota record
    INSERT INTO organization_receptionist_quotas (
        organization_id,
        billing_period_start,
        billing_period_end,
        subscription_plan_id,
        plan_tier,
        calls_included,
        overage_rate_cents,
        base_cost_cents,
        is_unlimited
    ) VALUES (
        p_organization_id,
        p_billing_start,
        p_billing_end,
        p_subscription_plan_id,
        plan_info.plan_tier,
        COALESCE(plan_info.monthly_calls_included, 50),
        99, -- Default overage rate
        COALESCE(plan_info.monthly_price_cents, 9900),
        plan_info.plan_tier = 'enterprise'
    ) RETURNING id INTO new_quota_id;
    
    RETURN new_quota_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 11. Grant execute permissions on functions
-- ========================================
GRANT EXECUTE ON FUNCTION get_current_quota_for_organization(UUID) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION update_quota_usage(UUID, BOOLEAN, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION create_billing_period_quota(UUID, DATE, DATE, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION update_receptionist_quota_updated_at() TO service_role;
GRANT EXECUTE ON FUNCTION update_receptionist_call_events_updated_at() TO service_role;

-- Grant view access
GRANT SELECT ON v_organization_call_usage TO service_role, authenticated;

-- 12. Add table and column comments for documentation
-- ========================================
COMMENT ON TABLE organization_receptionist_quotas IS 'Organization-level AI receptionist quota tracking with billing periods, usage counters, and cost management';
COMMENT ON TABLE receptionist_call_events IS 'Detailed tracking of receptionist calls with AI validation results and billing impact';
COMMENT ON VIEW v_organization_call_usage IS 'Comprehensive organization call usage summary with quota status and analytics';

-- Column comments for organization_receptionist_quotas
COMMENT ON COLUMN organization_receptionist_quotas.billing_period_start IS 'Start date of the billing period for quota tracking';
COMMENT ON COLUMN organization_receptionist_quotas.billing_period_end IS 'End date of the billing period for quota tracking';
COMMENT ON COLUMN organization_receptionist_quotas.legitimate_calls_used IS 'Count of validated legitimate calls that count against quota';
COMMENT ON COLUMN organization_receptionist_quotas.total_calls_processed IS 'Total number of calls processed including spam/invalid calls';
COMMENT ON COLUMN organization_receptionist_quotas.invalid_calls_filtered IS 'Number of calls filtered out as spam/invalid by AI validation';
COMMENT ON COLUMN organization_receptionist_quotas.quota_percentage_used IS 'Calculated percentage of quota used based on legitimate calls';
COMMENT ON COLUMN organization_receptionist_quotas.ai_validation_accuracy IS 'Overall accuracy rate of AI validation system (0-1)';

-- Column comments for receptionist_call_events
COMMENT ON COLUMN receptionist_call_events.validation_status IS 'Status of AI validation processing for the call';
COMMENT ON COLUMN receptionist_call_events.is_legitimate_call IS 'AI determination of whether call is legitimate business call';
COMMENT ON COLUMN receptionist_call_events.legitimacy_confidence IS 'AI confidence score for legitimacy determination (0-1)';
COMMENT ON COLUMN receptionist_call_events.call_category IS 'AI-determined category of call (business, personal, spam, robocall, etc.)';
COMMENT ON COLUMN receptionist_call_events.validation_reasoning IS 'AI explanation for validation decision';
COMMENT ON COLUMN receptionist_call_events.billing_status IS 'Billing processing status for quota management';
COMMENT ON COLUMN receptionist_call_events.quota_impact IS 'Number of quota calls this event consumes (usually 0 or 1)';

-- Function comments
COMMENT ON FUNCTION get_current_quota_for_organization(UUID) IS 'Retrieve current billing period quota information for an organization';
COMMENT ON FUNCTION update_quota_usage(UUID, BOOLEAN, INTEGER) IS 'Update quota usage counters after call validation completion';
COMMENT ON FUNCTION create_billing_period_quota(UUID, DATE, DATE, UUID) IS 'Create new billing period quota record for organization';

-- 13. Create initial quota records for existing organizations
-- ========================================
-- Create current month quota records for organizations with receptionist configs
INSERT INTO organization_receptionist_quotas (
    organization_id,
    billing_period_start,
    billing_period_end,
    subscription_plan_id,
    plan_tier,
    calls_included,
    overage_rate_cents,
    base_cost_cents,
    is_unlimited
)
SELECT DISTINCT
    os.organization_id,
    DATE_TRUNC('month', CURRENT_DATE)::DATE as billing_period_start,
    (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::DATE as billing_period_end,
    us.subscription_plan_id,
    COALESCE(sp.plan_tier, 'starter') as plan_tier,
    COALESCE(sp.monthly_calls_included, 50) as calls_included,
    99 as overage_rate_cents, -- Default overage rate
    COALESCE(sp.monthly_price_cents, 9900) as base_cost_cents,
    COALESCE(sp.plan_tier = 'enterprise', false) as is_unlimited
FROM organization_subscriptions os
INNER JOIN organizations o ON o.id = os.organization_id
INNER JOIN user_subscriptions us ON us.id = os.user_subscription_id
LEFT JOIN subscription_plans sp ON sp.id = us.subscription_plan_id
WHERE us.status = 'active'
AND sp.service_type = 'receptionist'
AND NOT EXISTS (
    SELECT 1 FROM organization_receptionist_quotas orq
    WHERE orq.organization_id = os.organization_id
    AND CURRENT_DATE BETWEEN orq.billing_period_start AND orq.billing_period_end
);

-- 14. Create audit log entry
-- ========================================
INSERT INTO migration_audit_log (
    migration_name,
    operation,
    table_name,
    new_values,
    created_at
) VALUES (
    '050_create_ai_receptionist_call_validation_system',
    'schema_creation',
    'ai_receptionist_call_validation_system',
    jsonb_build_object(
        'description', 'Created AI receptionist call validation and quota tracking system',
        'tables_created', ARRAY['organization_receptionist_quotas', 'receptionist_call_events'],
        'views_created', ARRAY['v_organization_call_usage'],
        'functions_created', ARRAY[
            'get_current_quota_for_organization', 
            'update_quota_usage', 
            'create_billing_period_quota',
            'update_receptionist_quota_updated_at',
            'update_receptionist_call_events_updated_at'
        ],
        'migration_number', 50,
        'rls_enabled', true,
        'performance_indexes_created', true,
        'initial_quota_records_created', true,
        'foreign_key_constraints_added', true,
        'status', 'completed'
    ),
    NOW()
);

-- 15. Verification and validation
-- ========================================
DO $$
DECLARE
    table_count INTEGER;
    view_count INTEGER;
    function_count INTEGER;
    index_count INTEGER;
    quota_record_count INTEGER;
    constraint_count INTEGER;
BEGIN
    -- Verify tables were created
    SELECT COUNT(*) INTO table_count
    FROM information_schema.tables
    WHERE table_name IN ('organization_receptionist_quotas', 'receptionist_call_events');
    
    IF table_count != 2 THEN
        RAISE EXCEPTION 'Migration incomplete: only % of 2 required tables created', table_count;
    END IF;
    
    -- Verify view was created
    SELECT COUNT(*) INTO view_count
    FROM information_schema.views
    WHERE table_name = 'v_organization_call_usage';
    
    IF view_count != 1 THEN
        RAISE EXCEPTION 'Migration incomplete: v_organization_call_usage view not created';
    END IF;
    
    -- Verify functions were created
    SELECT COUNT(*) INTO function_count
    FROM information_schema.routines
    WHERE routine_name IN (
        'get_current_quota_for_organization',
        'update_quota_usage',
        'create_billing_period_quota',
        'update_receptionist_quota_updated_at',
        'update_receptionist_call_events_updated_at'
    );
    
    IF function_count < 5 THEN
        RAISE WARNING 'Only % of 5 expected functions created', function_count;
    END IF;
    
    -- Check indexes creation
    SELECT COUNT(*) INTO index_count
    FROM pg_indexes
    WHERE indexname LIKE '%receptionist%' 
    AND (indexname LIKE '%quota%' OR indexname LIKE '%call_events%');
    
    -- Check initial quota records
    SELECT COUNT(*) INTO quota_record_count
    FROM organization_receptionist_quotas;
    
    -- Check foreign key constraints
    SELECT COUNT(*) INTO constraint_count
    FROM information_schema.table_constraints
    WHERE table_name IN ('organization_receptionist_quotas', 'receptionist_call_events')
    AND constraint_type = 'FOREIGN KEY';
    
    RAISE NOTICE 'AI Receptionist Call Validation System migration completed successfully!';
    RAISE NOTICE 'Created % tables, % views, % functions', table_count, view_count, function_count;
    RAISE NOTICE 'Created % performance indexes for optimal query performance', index_count;
    RAISE NOTICE 'Initialized % quota records for existing organizations', quota_record_count;
    RAISE NOTICE 'Added % foreign key constraints for data integrity', constraint_count;
    RAISE NOTICE 'RLS policies enabled for organization isolation';
    RAISE NOTICE 'System ready for AI call validation and quota tracking';
    RAISE NOTICE 'View v_organization_call_usage available for usage analytics';
END $$;

COMMIT;

-- =====================================================
-- ROLLBACK INSTRUCTIONS (commented out)
-- =====================================================
-- To rollback this migration if needed, uncomment and run the following:
/*
BEGIN;

-- Drop triggers
DROP TRIGGER IF EXISTS update_organization_receptionist_quotas_updated_at ON organization_receptionist_quotas;
DROP TRIGGER IF EXISTS update_receptionist_call_events_updated_at ON receptionist_call_events;

-- Drop functions
DROP FUNCTION IF EXISTS update_receptionist_quota_updated_at();
DROP FUNCTION IF EXISTS update_receptionist_call_events_updated_at();
DROP FUNCTION IF EXISTS get_current_quota_for_organization(UUID);
DROP FUNCTION IF EXISTS update_quota_usage(UUID, BOOLEAN, INTEGER);
DROP FUNCTION IF EXISTS create_billing_period_quota(UUID, DATE, DATE, UUID);

-- Drop view
DROP VIEW IF EXISTS v_organization_call_usage;

-- Drop tables in dependency order
DROP TABLE IF EXISTS receptionist_call_events CASCADE;
DROP TABLE IF EXISTS organization_receptionist_quotas CASCADE;

-- Remove audit log entry
DELETE FROM migration_audit_log WHERE migration_name = '050_create_ai_receptionist_call_validation_system';

COMMIT;
*/