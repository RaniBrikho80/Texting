-- Migration: 034_create_time_based_routing_system.sql
-- Description: Create sophisticated time-based routing system for AI receptionists
-- Date: 2025-09-01
-- Author: System Architecture

BEGIN;

-- =====================================================
-- TIME-BASED ROUTING SYSTEM MIGRATION
-- =====================================================
-- This migration creates a comprehensive time-based routing system
-- that allows organizations to configure sophisticated call routing
-- based on time of day, day of week, holidays, and special exceptions.

-- 1. Create enum types for better data integrity
DO $$
BEGIN
    -- Create action type enum if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'routing_action_type') THEN
        CREATE TYPE routing_action_type AS ENUM (
            'ai_receptionist', 'direct_transfer', 'voicemail', 
            'message_hangup', 'message_transfer', 'ring_forward',
            'queue_hold', 'conditional'
        );
    END IF;
    
    -- Create schedule type enum if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'schedule_type') THEN
        CREATE TYPE schedule_type AS ENUM ('custom', 'template', 'exception', 'holiday');
    END IF;
    
    -- Create exception type enum if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'exception_type') THEN
        CREATE TYPE exception_type AS ENUM ('holiday', 'closure', 'special_hours', 'emergency');
    END IF;
END $$;

-- 2. Create receptionist_schedules table (main schedule container)
CREATE TABLE IF NOT EXISTS receptionist_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    
    -- Schedule Identity
    schedule_name VARCHAR(255) NOT NULL,
    schedule_type schedule_type NOT NULL DEFAULT 'custom',
    template_id UUID, -- References schedule_templates(id), constraint added later
    
    -- Schedule Priority (1 = highest, 10 = lowest)
    priority INTEGER NOT NULL DEFAULT 5 CHECK (priority >= 1 AND priority <= 10),
    
    -- Status
    is_active BOOLEAN NOT NULL DEFAULT true,
    
    -- Metadata
    description TEXT,
    metadata JSONB DEFAULT '{}',
    
    -- Audit fields
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),
    
    -- Ensure unique schedule names per receptionist
    UNIQUE(organization_id, receptionist_config_id, schedule_name)
);

-- 3. Create schedule_time_periods table (individual time periods)
CREATE TABLE IF NOT EXISTS schedule_time_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    schedule_id UUID NOT NULL REFERENCES receptionist_schedules(id) ON DELETE CASCADE,
    
    -- Time Configuration
    days_of_week INTEGER[] NOT NULL DEFAULT '{1,2,3,4,5}', -- 1=Monday, 7=Sunday
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    timezone VARCHAR(100) NOT NULL DEFAULT 'America/New_York',
    
    -- Date Range (optional for recurring schedules)
    effective_start_date DATE,
    effective_end_date DATE,
    
    -- Exception Dates (specific dates that override this period)
    excluded_dates DATE[],
    
    -- Action Configuration
    action_type routing_action_type NOT NULL,
    action_config JSONB NOT NULL DEFAULT '{}',
    fallback_action_type routing_action_type,
    fallback_action_config JSONB DEFAULT '{}',
    
    -- Audit fields
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Data validation constraints
    CONSTRAINT valid_time_range CHECK (
        start_time < end_time OR 
        (start_time > end_time AND end_time < '12:00:00')
    ), -- Allow overnight schedules
    CONSTRAINT valid_days_of_week CHECK (
        array_length(days_of_week, 1) > 0 AND 
        days_of_week <@ ARRAY[1,2,3,4,5,6,7]
    )
);

-- 4. Create schedule_templates table (reusable patterns)
CREATE TABLE IF NOT EXISTS schedule_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE, -- NULL for system templates
    
    -- Template Identity
    template_name VARCHAR(255) NOT NULL,
    template_slug VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'custom'
        CHECK (category IN ('system', 'industry', 'custom')),
    
    -- Template Configuration
    description TEXT,
    is_system_template BOOLEAN DEFAULT false,
    industry_type VARCHAR(100),
    
    -- Default Time Periods (JSON array of period configurations)
    default_periods JSONB NOT NULL DEFAULT '[]',
    
    -- Metadata
    usage_count INTEGER DEFAULT 0,
    metadata JSONB DEFAULT '{}',
    
    -- Audit fields
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    
    -- Format validation for template slug
    CONSTRAINT check_template_slug_format CHECK (template_slug ~ '^[a-z0-9_]+$')
);

-- 5. Create schedule_exceptions table (holiday/special dates)
CREATE TABLE IF NOT EXISTS schedule_exceptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID REFERENCES receptionist_configs(id) ON DELETE CASCADE, -- NULL for org-wide
    
    -- Exception Identity
    exception_name VARCHAR(255) NOT NULL,
    exception_type exception_type NOT NULL,
    
    -- Date Configuration
    exception_date DATE NOT NULL,
    is_recurring BOOLEAN DEFAULT false,
    recurrence_pattern VARCHAR(50), -- 'yearly', 'monthly', etc.
    
    -- Override Action
    action_type routing_action_type NOT NULL,
    action_config JSONB NOT NULL DEFAULT '{}',
    
    -- Priority (overrides regular schedules)
    priority INTEGER NOT NULL DEFAULT 1 CHECK (priority >= 1 AND priority <= 10),
    
    -- Status
    is_active BOOLEAN NOT NULL DEFAULT true,
    
    -- Audit fields
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

-- 6. Create routing_decision_log table (analytics and performance tracking)
CREATE TABLE IF NOT EXISTS routing_decision_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    
    -- Call Information
    call_sid VARCHAR(50),
    ultravox_call_id VARCHAR(100),
    caller_phone_number VARCHAR(20),
    called_phone_number VARCHAR(20),
    
    -- Routing Decision
    decision_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    matched_schedule_id UUID REFERENCES receptionist_schedules(id),
    matched_period_id UUID REFERENCES schedule_time_periods(id),
    matched_exception_id UUID REFERENCES schedule_exceptions(id),
    
    -- Decision Details
    decision_reason TEXT,
    action_taken routing_action_type NOT NULL,
    action_config_used JSONB,
    fallback_used BOOLEAN DEFAULT false,
    
    -- Performance Metrics
    decision_time_ms INTEGER,
    
    -- Additional Context
    caller_timezone VARCHAR(100),
    business_timezone VARCHAR(100),
    local_time TIME,
    business_local_time TIME,
    day_of_week INTEGER,
    
    -- Audit
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Add foreign key constraints
ALTER TABLE receptionist_schedules 
ADD CONSTRAINT fk_schedules_template 
FOREIGN KEY (template_id) REFERENCES schedule_templates(id) ON DELETE SET NULL;

-- 8. Create performance-optimized indexes
CREATE INDEX IF NOT EXISTS idx_receptionist_schedules_lookup 
ON receptionist_schedules(organization_id, receptionist_config_id, is_active);

CREATE INDEX IF NOT EXISTS idx_receptionist_schedules_priority 
ON receptionist_schedules(organization_id, receptionist_config_id, priority, is_active);

CREATE INDEX IF NOT EXISTS idx_schedule_periods_time_lookup 
ON schedule_time_periods(schedule_id, days_of_week, start_time, end_time);

CREATE INDEX IF NOT EXISTS idx_schedule_periods_organization 
ON schedule_time_periods(organization_id);

CREATE INDEX IF NOT EXISTS idx_schedule_exceptions_date_lookup 
ON schedule_exceptions(organization_id, exception_date, is_active);

CREATE INDEX IF NOT EXISTS idx_schedule_exceptions_receptionist 
ON schedule_exceptions(organization_id, receptionist_config_id, exception_date, is_active);

CREATE INDEX IF NOT EXISTS idx_routing_decisions_analytics 
ON routing_decision_log(organization_id, decision_timestamp, action_taken);

CREATE INDEX IF NOT EXISTS idx_routing_decisions_performance 
ON routing_decision_log(organization_id, receptionist_config_id, decision_timestamp);

CREATE INDEX IF NOT EXISTS idx_schedule_templates_lookup 
ON schedule_templates(organization_id, category, is_system_template);

CREATE INDEX IF NOT EXISTS idx_schedule_templates_slug 
ON schedule_templates(template_slug);

-- Create unique constraint indexes for templates (handling NULL organization_id)
CREATE UNIQUE INDEX IF NOT EXISTS idx_schedule_templates_system_unique
ON schedule_templates(template_slug) 
WHERE organization_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_schedule_templates_org_unique
ON schedule_templates(organization_id, template_slug) 
WHERE organization_id IS NOT NULL;

-- Create unique constraint index for exceptions (handling NULL receptionist_config_id)
CREATE UNIQUE INDEX IF NOT EXISTS idx_schedule_exceptions_org_wide_unique
ON schedule_exceptions(organization_id, exception_date, exception_name) 
WHERE receptionist_config_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_schedule_exceptions_receptionist_unique
ON schedule_exceptions(organization_id, receptionist_config_id, exception_date, exception_name) 
WHERE receptionist_config_id IS NOT NULL;

-- 9. Enable RLS for all new tables
ALTER TABLE receptionist_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_time_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE routing_decision_log ENABLE ROW LEVEL SECURITY;

-- 10. Create RLS policies for organization isolation

-- Service role bypass for all tables
CREATE POLICY "schedules_service_role_all" ON receptionist_schedules FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "periods_service_role_all" ON schedule_time_periods FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "templates_service_role_all" ON schedule_templates FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "exceptions_service_role_all" ON schedule_exceptions FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "routing_log_service_role_all" ON routing_decision_log FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Organization member access policies
CREATE POLICY "schedules_organization_access" ON receptionist_schedules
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

CREATE POLICY "periods_organization_access" ON schedule_time_periods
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

-- Templates: Allow access to system templates + organization templates
CREATE POLICY "templates_access" ON schedule_templates
FOR ALL TO authenticated
USING (
    is_system_template = true OR 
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

CREATE POLICY "exceptions_organization_access" ON schedule_exceptions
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

CREATE POLICY "routing_log_organization_access" ON routing_decision_log
FOR SELECT TO authenticated
USING (
    organization_id IN (
        SELECT ur.organization_id FROM user_roles ur 
        WHERE ur.user_id = auth.uid() AND ur.is_active = true
    )
);

-- 11. Grant permissions
GRANT ALL ON receptionist_schedules TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON receptionist_schedules TO authenticated;

GRANT ALL ON schedule_time_periods TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON schedule_time_periods TO authenticated;

GRANT ALL ON schedule_templates TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON schedule_templates TO authenticated;

GRANT ALL ON schedule_exceptions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON schedule_exceptions TO authenticated;

GRANT ALL ON routing_decision_log TO service_role;
GRANT SELECT, INSERT ON routing_decision_log TO authenticated;

-- 12. Create updated_at triggers
CREATE OR REPLACE FUNCTION update_time_routing_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_receptionist_schedules_updated_at
    BEFORE UPDATE ON receptionist_schedules
    FOR EACH ROW EXECUTE FUNCTION update_time_routing_updated_at();

CREATE TRIGGER update_schedule_time_periods_updated_at
    BEFORE UPDATE ON schedule_time_periods
    FOR EACH ROW EXECUTE FUNCTION update_time_routing_updated_at();

CREATE TRIGGER update_schedule_templates_updated_at
    BEFORE UPDATE ON schedule_templates
    FOR EACH ROW EXECUTE FUNCTION update_time_routing_updated_at();

CREATE TRIGGER update_schedule_exceptions_updated_at
    BEFORE UPDATE ON schedule_exceptions
    FOR EACH ROW EXECUTE FUNCTION update_time_routing_updated_at();

-- 13. Create high-performance routing decision function
CREATE OR REPLACE FUNCTION get_routing_action(
    p_organization_id UUID,
    p_receptionist_config_id UUID,
    p_call_timestamp TIMESTAMPTZ,
    p_caller_number VARCHAR DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
    business_tz VARCHAR;
    business_time RECORD;
    exception_action JSONB;
    schedule_action JSONB;
    default_action JSONB;
BEGIN
    -- Get business timezone
    SELECT timezone INTO business_tz 
    FROM receptionist_configs 
    WHERE id = p_receptionist_config_id AND organization_id = p_organization_id;
    
    -- Default to Eastern Time if no timezone configured
    business_tz := COALESCE(business_tz, 'America/New_York');
    
    -- Convert to business time
    SELECT 
        (p_call_timestamp AT TIME ZONE business_tz)::TIME as local_time,
        EXTRACT(DOW FROM (p_call_timestamp AT TIME ZONE business_tz))::INTEGER as day_of_week,
        (p_call_timestamp AT TIME ZONE business_tz)::DATE as local_date
    INTO business_time;
    
    -- Convert PostgreSQL DOW (0=Sunday, 6=Saturday) to our format (1=Monday, 7=Sunday)
    business_time.day_of_week := CASE 
        WHEN business_time.day_of_week = 0 THEN 7  -- Sunday
        ELSE business_time.day_of_week             -- Monday-Saturday
    END;
    
    -- Check exceptions first (highest priority)
    SELECT 
        jsonb_build_object(
            'actionType', action_type::text,
            'actionConfig', action_config,
            'source', 'exception',
            'exceptionId', id,
            'exceptionName', exception_name,
            'priority', priority,
            'matched_at', NOW()
        ) INTO exception_action
    FROM schedule_exceptions se
    WHERE se.organization_id = p_organization_id
    AND (se.receptionist_config_id = p_receptionist_config_id OR se.receptionist_config_id IS NULL)
    AND se.exception_date = business_time.local_date
    AND se.is_active = true
    ORDER BY se.priority ASC, se.created_at ASC
    LIMIT 1;
    
    IF exception_action IS NOT NULL THEN
        RETURN exception_action;
    END IF;
    
    -- Check regular schedules with time period matching
    SELECT 
        jsonb_build_object(
            'actionType', stp.action_type::text,
            'actionConfig', stp.action_config,
            'fallbackActionType', stp.fallback_action_type::text,
            'fallbackActionConfig', stp.fallback_action_config,
            'source', 'schedule',
            'scheduleId', rs.id,
            'scheduleName', rs.schedule_name,
            'periodId', stp.id,
            'priority', rs.priority,
            'matched_at', NOW()
        ) INTO schedule_action
    FROM receptionist_schedules rs
    JOIN schedule_time_periods stp ON stp.schedule_id = rs.id
    WHERE rs.organization_id = p_organization_id
    AND rs.receptionist_config_id = p_receptionist_config_id
    AND rs.is_active = true
    AND business_time.day_of_week = ANY(stp.days_of_week)
    AND (
        -- Normal day schedule (start < end)
        (stp.start_time <= stp.end_time AND business_time.local_time BETWEEN stp.start_time AND stp.end_time)
        OR 
        -- Overnight schedule (start > end, crosses midnight)
        (stp.start_time > stp.end_time AND (business_time.local_time >= stp.start_time OR business_time.local_time <= stp.end_time))
    )
    AND (stp.effective_start_date IS NULL OR business_time.local_date >= stp.effective_start_date)
    AND (stp.effective_end_date IS NULL OR business_time.local_date <= stp.effective_end_date)
    AND (stp.excluded_dates IS NULL OR business_time.local_date != ALL(stp.excluded_dates))
    ORDER BY rs.priority ASC, rs.created_at ASC
    LIMIT 1;
    
    IF schedule_action IS NOT NULL THEN
        RETURN schedule_action;
    END IF;
    
    -- Fallback to receptionist's after_hours_action
    SELECT 
        jsonb_build_object(
            'actionType', 
            CASE rc.after_hours_action 
                WHEN 'voicemail' THEN 'voicemail'
                WHEN 'transfer' THEN 'direct_transfer'
                WHEN 'message' THEN 'message_hangup'
                ELSE 'ai_receptionist'
            END,
            'actionConfig', 
            CASE rc.after_hours_action
                WHEN 'transfer' THEN jsonb_build_object('transfer_number', rc.emergency_transfer_number)
                ELSE jsonb_build_object()
            END,
            'source', 'default_fallback',
            'matched_at', NOW()
        ) INTO default_action
    FROM receptionist_configs rc
    WHERE rc.id = p_receptionist_config_id AND rc.organization_id = p_organization_id;
    
    RETURN COALESCE(default_action, jsonb_build_object(
        'actionType', 'ai_receptionist',
        'actionConfig', jsonb_build_object(),
        'source', 'system_fallback',
        'matched_at', NOW()
    ));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 14. Create timezone conversion helper function
CREATE OR REPLACE FUNCTION convert_to_business_time(
    input_timestamp TIMESTAMPTZ,
    business_timezone VARCHAR
) RETURNS RECORD AS $$
DECLARE
    result RECORD;
BEGIN
    SELECT 
        (input_timestamp AT TIME ZONE business_timezone)::TIME as local_time,
        CASE 
            WHEN EXTRACT(DOW FROM (input_timestamp AT TIME ZONE business_timezone))::INTEGER = 0 THEN 7
            ELSE EXTRACT(DOW FROM (input_timestamp AT TIME ZONE business_timezone))::INTEGER
        END as day_of_week,
        (input_timestamp AT TIME ZONE business_timezone)::DATE as local_date,
        input_timestamp AT TIME ZONE business_timezone as local_datetime
    INTO result;
    
    RETURN result;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 15. Create schedule validation function
CREATE OR REPLACE FUNCTION validate_schedule_conflicts(
    p_organization_id UUID,
    p_receptionist_config_id UUID,
    p_new_periods JSONB
) RETURNS TABLE (
    has_conflicts BOOLEAN,
    conflict_details JSONB
) AS $$
DECLARE
    conflict_found BOOLEAN := false;
    conflicts JSONB := '[]'::jsonb;
    period JSONB;
    existing_period RECORD;
BEGIN
    -- Loop through each new period to check for conflicts
    FOR period IN SELECT * FROM jsonb_array_elements(p_new_periods)
    LOOP
        -- Check against existing periods
        FOR existing_period IN 
            SELECT rs.schedule_name, stp.start_time, stp.end_time, stp.days_of_week, rs.priority
            FROM receptionist_schedules rs
            JOIN schedule_time_periods stp ON stp.schedule_id = rs.id
            WHERE rs.organization_id = p_organization_id
            AND rs.receptionist_config_id = p_receptionist_config_id
            AND rs.is_active = true
        LOOP
            -- Check for day and time overlap using array overlap operator
            IF (period->>'days_of_week')::integer[] && existing_period.days_of_week THEN
                -- Check time overlap
                IF (
                    (period->>'start_time')::time < (period->>'end_time')::time AND
                    existing_period.start_time < existing_period.end_time AND
                    NOT (
                        (period->>'end_time')::time <= existing_period.start_time OR
                        (period->>'start_time')::time >= existing_period.end_time
                    )
                ) THEN
                    conflict_found := true;
                    conflicts := conflicts || jsonb_build_object(
                        'type', 'time_overlap',
                        'existing_schedule', existing_period.schedule_name,
                        'existing_time', existing_period.start_time || ' - ' || existing_period.end_time,
                        'new_time', (period->>'start_time') || ' - ' || (period->>'end_time'),
                        'overlapping_days', array_to_string(
                            array(
                                SELECT unnest((period->>'days_of_week')::integer[])
                                INTERSECT
                                SELECT unnest(existing_period.days_of_week)
                            ), ','
                        )
                    );
                END IF;
            END IF;
        END LOOP;
    END LOOP;
    
    RETURN QUERY SELECT conflict_found, conflicts;
END;
$$ LANGUAGE plpgsql;

-- 16. Create default schedule creation function
CREATE OR REPLACE FUNCTION create_default_schedule(
    p_organization_id UUID,
    p_receptionist_config_id UUID,
    p_template_slug VARCHAR DEFAULT 'business_hours_only',
    p_created_by UUID DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
    template_record RECORD;
    schedule_id UUID;
    period_data JSONB;
BEGIN
    -- Get template
    SELECT * INTO template_record
    FROM schedule_templates
    WHERE template_slug = p_template_slug
    AND (is_system_template = true OR organization_id = p_organization_id);
    
    IF template_record.id IS NULL THEN
        RAISE EXCEPTION 'Template "%" not found', p_template_slug;
    END IF;
    
    -- Create schedule
    INSERT INTO receptionist_schedules (
        organization_id, receptionist_config_id, schedule_name, 
        schedule_type, template_id, priority, is_active, 
        description, created_by
    ) VALUES (
        p_organization_id, p_receptionist_config_id, template_record.template_name,
        'template', template_record.id, 5, true,
        'Default schedule created from template: ' || template_record.template_name,
        p_created_by
    ) RETURNING id INTO schedule_id;
    
    -- Create time periods from template
    FOR period_data IN SELECT * FROM jsonb_array_elements(template_record.default_periods)
    LOOP
        INSERT INTO schedule_time_periods (
            organization_id, schedule_id,
            days_of_week, start_time, end_time, timezone,
            action_type, action_config,
            fallback_action_type, fallback_action_config
        ) VALUES (
            p_organization_id, schedule_id,
            (period_data->>'days_of_week')::integer[],
            (period_data->>'start_time')::time,
            (period_data->>'end_time')::time,
            COALESCE(period_data->>'timezone', 'America/New_York'),
            (period_data->>'action_type')::routing_action_type,
            period_data->'action_config',
            (period_data->>'fallback_action_type')::routing_action_type,
            period_data->'fallback_action_config'
        );
    END LOOP;
    
    -- Update template usage count
    UPDATE schedule_templates
    SET usage_count = usage_count + 1
    WHERE id = template_record.id;
    
    RETURN schedule_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 17. Create analytics function
CREATE OR REPLACE FUNCTION get_schedule_analytics(
    p_organization_id UUID,
    p_start_date DATE DEFAULT CURRENT_DATE - INTERVAL '30 days',
    p_end_date DATE DEFAULT CURRENT_DATE
) RETURNS TABLE (
    action_type TEXT,
    decision_count BIGINT,
    avg_decision_time_ms NUMERIC,
    fallback_percentage NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        rdl.action_taken::text,
        COUNT(*) as decision_count,
        ROUND(AVG(rdl.decision_time_ms)::numeric, 2) as avg_decision_time_ms,
        ROUND((COUNT(*) FILTER (WHERE rdl.fallback_used = true) * 100.0 / COUNT(*))::numeric, 2) as fallback_percentage
    FROM routing_decision_log rdl
    WHERE rdl.organization_id = p_organization_id
    AND rdl.decision_timestamp::date BETWEEN p_start_date AND p_end_date
    GROUP BY rdl.action_taken
    ORDER BY decision_count DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 18. Insert system schedule templates
INSERT INTO schedule_templates (template_name, template_slug, category, is_system_template, description, default_periods) VALUES
(
    'Business Hours Only',
    'business_hours_only',
    'system',
    true,
    'Standard Monday-Friday 9 AM to 5 PM business hours with voicemail after hours',
    '[
        {
            "days_of_week": [1,2,3,4,5],
            "start_time": "09:00:00",
            "end_time": "17:00:00",
            "action_type": "ai_receptionist",
            "action_config": {"prompt_variation": "business_hours"}
        }
    ]'::jsonb
),
(
    '24/7 Service',
    'always_available',
    'system',
    true,
    'Round-the-clock AI receptionist service with emergency transfer backup',
    '[
        {
            "days_of_week": [1,2,3,4,5,6,7],
            "start_time": "00:00:00",
            "end_time": "23:59:59",
            "action_type": "ai_receptionist",
            "action_config": {"emergency_bypass": true}
        }
    ]'::jsonb
),
(
    'Extended Hours',
    'extended_hours',
    'system',
    true,
    'Monday-Friday 8 AM to 8 PM, Saturday morning, with after-hours messaging',
    '[
        {
            "days_of_week": [1,2,3,4,5],
            "start_time": "08:00:00",
            "end_time": "20:00:00",
            "action_type": "ai_receptionist",
            "action_config": {"prompt_variation": "extended_hours"}
        },
        {
            "days_of_week": [6],
            "start_time": "09:00:00",
            "end_time": "14:00:00",
            "action_type": "ai_receptionist",
            "action_config": {"prompt_variation": "weekend"}
        }
    ]'::jsonb
),
(
    'Professional Services',
    'professional_services',
    'system',
    true,
    'Business hours with lunch break messaging and after-hours voicemail',
    '[
        {
            "days_of_week": [1,2,3,4,5],
            "start_time": "09:00:00",
            "end_time": "12:00:00",
            "action_type": "ai_receptionist",
            "action_config": {"prompt_variation": "morning"}
        },
        {
            "days_of_week": [1,2,3,4,5],
            "start_time": "12:00:00",
            "end_time": "13:00:00",
            "action_type": "message_hangup",
            "action_config": {
                "message_content": "We are currently at lunch and will return at 1 PM. Please call back then or leave a voicemail.",
                "voice": "alice"
            }
        },
        {
            "days_of_week": [1,2,3,4,5],
            "start_time": "13:00:00",
            "end_time": "17:00:00",
            "action_type": "ai_receptionist",
            "action_config": {"prompt_variation": "afternoon"}
        }
    ]'::jsonb
),
(
    'Healthcare Emergency',
    'healthcare_emergency',
    'system',
    true,
    'Healthcare hours with emergency line for after-hours urgent calls',
    '[
        {
            "days_of_week": [1,2,3,4,5],
            "start_time": "08:00:00",
            "end_time": "18:00:00",
            "action_type": "ai_receptionist",
            "action_config": {
                "prompt_variation": "healthcare",
                "emergency_keywords": ["emergency", "urgent", "pain", "bleeding"]
            }
        },
        {
            "days_of_week": [6],
            "start_time": "09:00:00",
            "end_time": "12:00:00",
            "action_type": "ai_receptionist",
            "action_config": {"prompt_variation": "weekend_healthcare"}
        }
    ]'::jsonb
);

-- 19. Create data migration function for existing business hours
CREATE OR REPLACE FUNCTION migrate_existing_business_hours() 
RETURNS TABLE(migrated_count INTEGER, error_count INTEGER) AS $$
DECLARE
    config_record RECORD;
    schedule_id UUID;
    migrated INTEGER := 0;
    errors INTEGER := 0;
    day_name TEXT;
    day_config JSONB;
    day_number INTEGER;
BEGIN
    FOR config_record IN 
        SELECT id, organization_id, business_hours, after_hours_action, timezone
        FROM receptionist_configs 
        WHERE business_hours IS NOT NULL 
        AND business_hours != '{}'::jsonb
        AND NOT EXISTS (
            SELECT 1 FROM receptionist_schedules 
            WHERE receptionist_config_id = id
        )
    LOOP
        BEGIN
            -- Create default "Business Hours" schedule
            INSERT INTO receptionist_schedules (
                organization_id, receptionist_config_id, schedule_name, 
                schedule_type, priority, is_active, description,
                created_at, updated_at
            ) VALUES (
                config_record.organization_id, config_record.id, 'Business Hours',
                'custom', 5, true, 'Migrated from existing business_hours configuration',
                NOW(), NOW()
            ) RETURNING id INTO schedule_id;
            
            -- Process each day in business_hours JSON
            FOR day_name IN SELECT jsonb_object_keys(config_record.business_hours)
            LOOP
                day_config := config_record.business_hours -> day_name;
                
                -- Convert day name to number (Monday=1, Sunday=7)
                day_number := CASE day_name
                    WHEN 'monday' THEN 1
                    WHEN 'tuesday' THEN 2
                    WHEN 'wednesday' THEN 3
                    WHEN 'thursday' THEN 4
                    WHEN 'friday' THEN 5
                    WHEN 'saturday' THEN 6
                    WHEN 'sunday' THEN 7
                    ELSE 0
                END;
                
                -- Only create period if day is open and has valid times
                IF day_number > 0 AND 
                   (day_config->>'isOpen')::boolean = true AND
                   day_config ? 'open' AND day_config ? 'close' THEN
                    
                    INSERT INTO schedule_time_periods (
                        organization_id, schedule_id,
                        days_of_week, start_time, end_time, timezone,
                        action_type, action_config,
                        fallback_action_type, fallback_action_config,
                        created_at
                    ) VALUES (
                        config_record.organization_id, schedule_id,
                        ARRAY[day_number], 
                        (day_config->>'open')::TIME, 
                        (day_config->>'close')::TIME,
                        config_record.timezone,
                        'ai_receptionist',
                        jsonb_build_object(
                            'prompt_variation', 'business_hours',
                            'transfer_enabled', true,
                            'voicemail_enabled', true
                        ),
                        CASE config_record.after_hours_action
                            WHEN 'voicemail' THEN 'voicemail'
                            WHEN 'transfer' THEN 'direct_transfer'
                            WHEN 'message' THEN 'message_hangup'
                            ELSE 'voicemail'
                        END,
                        CASE config_record.after_hours_action
                            WHEN 'transfer' THEN jsonb_build_object(
                                'transfer_number', (SELECT emergency_transfer_number FROM receptionist_configs WHERE id = config_record.id)
                            )
                            ELSE jsonb_build_object()
                        END,
                        NOW()
                    );
                END IF;
            END LOOP;
            
            migrated := migrated + 1;
            
        EXCEPTION WHEN OTHERS THEN
            errors := errors + 1;
            -- Log error but continue with next record
            RAISE WARNING 'Failed to migrate business hours for receptionist %: %', config_record.id, SQLERRM;
        END;
    END LOOP;
    
    RETURN QUERY SELECT migrated, errors;
END;
$$ LANGUAGE plpgsql;

-- 20. Create analytics views
CREATE OR REPLACE VIEW schedule_analytics AS
SELECT
    rd.organization_id,
    rd.receptionist_config_id,
    rc.receptionist_name,
    rd.action_taken::text as action_type,
    COUNT(*) as decision_count,
    AVG(rd.decision_time_ms) as avg_decision_time_ms,
    COUNT(*) FILTER (WHERE rd.fallback_used = true) as fallback_count,
    DATE_TRUNC('hour', rd.decision_timestamp) as decision_hour
FROM routing_decision_log rd
JOIN receptionist_configs rc ON rc.id = rd.receptionist_config_id
WHERE rd.decision_timestamp >= NOW() - INTERVAL '30 days'
GROUP BY rd.organization_id, rd.receptionist_config_id, rc.receptionist_name, rd.action_taken, DATE_TRUNC('hour', rd.decision_timestamp);

-- 21. Create schedule conflict detection view  
CREATE OR REPLACE VIEW schedule_conflicts AS
SELECT 
    rs1.organization_id,
    rs1.receptionist_config_id,
    rs1.schedule_name as schedule_1,
    rs2.schedule_name as schedule_2,
    rs1.priority as priority_1,
    rs2.priority as priority_2,
    array_to_string(
        array(
            SELECT unnest(stp1.days_of_week)
            INTERSECT
            SELECT unnest(stp2.days_of_week)
        ), ','
    ) as overlapping_days,
    stp1.start_time as start_1,
    stp1.end_time as end_1,
    stp2.start_time as start_2,
    stp2.end_time as end_2
FROM receptionist_schedules rs1
JOIN schedule_time_periods stp1 ON stp1.schedule_id = rs1.id
JOIN receptionist_schedules rs2 ON rs2.receptionist_config_id = rs1.receptionist_config_id 
    AND rs2.organization_id = rs1.organization_id
    AND rs2.id != rs1.id
JOIN schedule_time_periods stp2 ON stp2.schedule_id = rs2.id
WHERE rs1.is_active = true 
AND rs2.is_active = true
AND stp1.days_of_week && stp2.days_of_week  -- Array overlap operator
AND NOT (
    stp1.end_time <= stp2.start_time OR 
    stp1.start_time >= stp2.end_time
); -- Time overlap check

-- 22. Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION get_routing_action(UUID, UUID, TIMESTAMPTZ, VARCHAR) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION convert_to_business_time(TIMESTAMPTZ, VARCHAR) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION validate_schedule_conflicts(UUID, UUID, JSONB) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION create_default_schedule(UUID, UUID, VARCHAR, UUID) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION get_schedule_analytics(UUID, DATE, DATE) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION migrate_existing_business_hours() TO service_role;

-- 23. Grant access to views
GRANT SELECT ON schedule_analytics TO service_role, authenticated;
GRANT SELECT ON schedule_conflicts TO service_role, authenticated;

-- 24. Add table comments for documentation
COMMENT ON TABLE receptionist_schedules IS 'Time-based routing schedules for AI receptionists - organization and receptionist scoped';
COMMENT ON TABLE schedule_time_periods IS 'Specific time periods within schedules defining when actions should be taken';
COMMENT ON TABLE schedule_templates IS 'Reusable schedule templates for common business patterns';
COMMENT ON TABLE schedule_exceptions IS 'Holiday and special date overrides for regular schedules';
COMMENT ON TABLE routing_decision_log IS 'Analytics log of all routing decisions made by the system';

COMMENT ON FUNCTION get_routing_action(UUID, UUID, TIMESTAMPTZ, VARCHAR) IS 'High-performance function to determine routing action for incoming calls';
COMMENT ON FUNCTION convert_to_business_time(TIMESTAMPTZ, VARCHAR) IS 'Convert UTC timestamp to business timezone with day-of-week calculation';
COMMENT ON FUNCTION validate_schedule_conflicts(UUID, UUID, JSONB) IS 'Detect scheduling conflicts before saving new schedule configuration';
COMMENT ON FUNCTION create_default_schedule(UUID, UUID, VARCHAR, UUID) IS 'Create default schedule from system or organization template';
COMMENT ON FUNCTION get_schedule_analytics(UUID, DATE, DATE) IS 'Generate routing analytics and performance metrics for organization';

-- 25. Run initial data migration for existing business hours
SELECT migrate_existing_business_hours();

-- 26. Verification and final validation
DO $$
DECLARE
    table_count INTEGER;
    function_count INTEGER;
    template_count INTEGER;
    migrated_schedules INTEGER;
BEGIN
    -- Verify all tables were created
    SELECT COUNT(*) INTO table_count
    FROM information_schema.tables
    WHERE table_name IN (
        'receptionist_schedules', 'schedule_time_periods', 'schedule_templates',
        'schedule_exceptions', 'routing_decision_log'
    );
    
    IF table_count != 5 THEN
        RAISE EXCEPTION 'Migration incomplete: only % of 5 tables created', table_count;
    END IF;
    
    -- Verify functions were created
    SELECT COUNT(*) INTO function_count
    FROM information_schema.routines
    WHERE routine_name IN (
        'get_routing_action', 'convert_to_business_time', 'validate_schedule_conflicts',
        'create_default_schedule', 'get_schedule_analytics', 'migrate_existing_business_hours'
    );
    
    IF function_count < 6 THEN
        RAISE WARNING 'Only % of 6 expected functions created', function_count;
    END IF;
    
    -- Verify system templates were inserted
    SELECT COUNT(*) INTO template_count
    FROM schedule_templates
    WHERE is_system_template = true;
    
    IF template_count < 5 THEN
        RAISE WARNING 'Only % of 5 expected system templates created', template_count;
    END IF;
    
    -- Check how many schedules were migrated
    SELECT COUNT(*) INTO migrated_schedules
    FROM receptionist_schedules
    WHERE description LIKE '%Migrated from existing business_hours%';
    
    RAISE NOTICE 'Time-based routing system migration completed successfully!';
    RAISE NOTICE 'Created % tables, % functions, % system templates', table_count, function_count, template_count;
    RAISE NOTICE 'Migrated % existing receptionist configurations to new schedule system', migrated_schedules;
    RAISE NOTICE 'All tables have RLS policies and performance indexes';
    RAISE NOTICE 'System is ready for time-based routing with organization isolation';
END $$;

COMMIT;

-- Rollback instructions (commented out - uncomment if rollback is needed)
/*
-- ROLLBACK SCRIPT - ONLY RUN IF MIGRATION NEEDS TO BE REVERSED
-- WARNING: This will remove all time-based routing data and configuration

BEGIN;

-- Drop triggers
DROP TRIGGER IF EXISTS update_receptionist_schedules_updated_at ON receptionist_schedules;
DROP TRIGGER IF EXISTS update_schedule_time_periods_updated_at ON schedule_time_periods;
DROP TRIGGER IF EXISTS update_schedule_templates_updated_at ON schedule_templates;
DROP TRIGGER IF EXISTS update_schedule_exceptions_updated_at ON schedule_exceptions;

-- Drop functions
DROP FUNCTION IF EXISTS update_time_routing_updated_at();
DROP FUNCTION IF EXISTS get_routing_action(UUID, UUID, TIMESTAMPTZ, VARCHAR);
DROP FUNCTION IF EXISTS convert_to_business_time(TIMESTAMPTZ, VARCHAR);
DROP FUNCTION IF EXISTS validate_schedule_conflicts(UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS create_default_schedule(UUID, UUID, VARCHAR, UUID);
DROP FUNCTION IF EXISTS get_schedule_analytics(UUID, DATE, DATE);
DROP FUNCTION IF EXISTS migrate_existing_business_hours();

-- Drop views
DROP VIEW IF EXISTS schedule_analytics;
DROP VIEW IF EXISTS schedule_conflicts;

-- Drop tables in dependency order
DROP TABLE IF EXISTS routing_decision_log CASCADE;
DROP TABLE IF EXISTS schedule_exceptions CASCADE;
DROP TABLE IF EXISTS schedule_time_periods CASCADE;
DROP TABLE IF EXISTS receptionist_schedules CASCADE;
DROP TABLE IF EXISTS schedule_templates CASCADE;

-- Drop enum types
DROP TYPE IF EXISTS routing_action_type CASCADE;
DROP TYPE IF EXISTS schedule_type CASCADE;
DROP TYPE IF EXISTS exception_type CASCADE;

COMMIT;
*/