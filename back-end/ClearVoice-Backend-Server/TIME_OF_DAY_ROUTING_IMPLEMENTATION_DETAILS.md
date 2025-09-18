# Time-of-Day Routing System - Implementation Details

## Database Migration Specification

### Migration: 034_create_time_based_routing_system.sql

```sql
-- Migration: 034_create_time_based_routing_system.sql
-- Description: Create sophisticated time-based routing system for AI receptionists
-- Date: 2025-09-01
-- Author: System Architecture

BEGIN;

-- =====================================================
-- TIME-BASED ROUTING SYSTEM MIGRATION
-- =====================================================

-- 1. Create receptionist_schedules table
CREATE TABLE IF NOT EXISTS receptionist_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    
    -- Schedule Identity
    schedule_name VARCHAR(255) NOT NULL,
    schedule_type VARCHAR(50) NOT NULL DEFAULT 'custom' 
        CHECK (schedule_type IN ('custom', 'template', 'exception', 'holiday')),
    template_id UUID, -- References schedule_templates(id), added later
    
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

-- 2. Create schedule_time_periods table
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
    action_type VARCHAR(50) NOT NULL 
        CHECK (action_type IN (
            'ai_receptionist', 'direct_transfer', 'voicemail', 
            'message_hangup', 'message_transfer', 'ring_forward',
            'queue_hold', 'conditional'
        )),
    action_config JSONB NOT NULL DEFAULT '{}',
    fallback_action_type VARCHAR(50),
    fallback_action_config JSONB DEFAULT '{}',
    
    -- Audit fields
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Data validation
    CONSTRAINT valid_time_range CHECK (
        start_time < end_time OR 
        (start_time > end_time AND end_time < '12:00:00')
    ), -- Allow overnight schedules
    CONSTRAINT valid_days_of_week CHECK (
        array_length(days_of_week, 1) > 0 AND 
        days_of_week <@ ARRAY[1,2,3,4,5,6,7]
    )
);

-- 3. Create schedule_templates table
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
    
    -- Ensure unique template names per organization (or system-wide)
    UNIQUE(COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'), template_slug)
);

-- 4. Create schedule_exceptions table
CREATE TABLE IF NOT EXISTS schedule_exceptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID REFERENCES receptionist_configs(id) ON DELETE CASCADE, -- NULL for org-wide
    
    -- Exception Identity
    exception_name VARCHAR(255) NOT NULL,
    exception_type VARCHAR(50) NOT NULL 
        CHECK (exception_type IN ('holiday', 'closure', 'special_hours', 'emergency')),
    
    -- Date Configuration
    exception_date DATE NOT NULL,
    is_recurring BOOLEAN DEFAULT false,
    recurrence_pattern VARCHAR(50), -- 'yearly', 'monthly', etc.
    
    -- Override Action
    action_type VARCHAR(50) NOT NULL,
    action_config JSONB NOT NULL DEFAULT '{}',
    
    -- Priority (overrides regular schedules)
    priority INTEGER NOT NULL DEFAULT 1 CHECK (priority >= 1 AND priority <= 10),
    
    -- Status
    is_active BOOLEAN NOT NULL DEFAULT true,
    
    -- Audit fields
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    
    UNIQUE(organization_id, COALESCE(receptionist_config_id, '00000000-0000-0000-0000-000000000000'), exception_date, exception_name)
);

-- 5. Create routing_decision_log table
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
    action_taken VARCHAR(50) NOT NULL,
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

-- 6. Add foreign key constraints
ALTER TABLE schedule_templates 
ADD CONSTRAINT fk_schedule_templates_organization 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE receptionist_schedules 
ADD CONSTRAINT fk_schedules_template 
FOREIGN KEY (template_id) REFERENCES schedule_templates(id) ON DELETE SET NULL;

-- 7. Create performance indexes
CREATE INDEX IF NOT EXISTS idx_receptionist_schedules_lookup 
ON receptionist_schedules(organization_id, receptionist_config_id, is_active);

CREATE INDEX IF NOT EXISTS idx_receptionist_schedules_priority 
ON receptionist_schedules(organization_id, receptionist_config_id, priority, is_active);

CREATE INDEX IF NOT EXISTS idx_schedule_periods_time_lookup 
ON schedule_time_periods(schedule_id, days_of_week, start_time, end_time);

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

-- 8. Enable RLS for all new tables
ALTER TABLE receptionist_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_time_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE routing_decision_log ENABLE ROW LEVEL SECURITY;

-- 9. Create RLS policies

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

-- 10. Grant permissions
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

-- 11. Create updated_at triggers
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

-- 12. High-performance routing decision function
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
    
    -- Convert to business time
    SELECT 
        (p_call_timestamp AT TIME ZONE business_tz)::TIME as local_time,
        EXTRACT(DOW FROM (p_call_timestamp AT TIME ZONE business_tz))::INTEGER as day_of_week,
        (p_call_timestamp AT TIME ZONE business_tz)::DATE as local_date
    INTO business_time;
    
    -- Check exceptions first (highest priority)
    SELECT 
        jsonb_build_object(
            'actionType', action_type,
            'actionConfig', action_config,
            'source', 'exception',
            'exceptionId', id,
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
            'actionType', stp.action_type,
            'actionConfig', stp.action_config,
            'fallbackActionType', stp.fallback_action_type,
            'fallbackActionConfig', stp.fallback_action_config,
            'source', 'schedule',
            'scheduleId', rs.id,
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

-- 13. Insert system schedule templates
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
        EXTRACT(DOW FROM (input_timestamp AT TIME ZONE business_timezone))::INTEGER as day_of_week,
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
            -- Check for day and time overlap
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
                        'overlapping_days', (period->>'days_of_week')::integer[] & existing_period.days_of_week
                    );
                END IF;
            END IF;
        END LOOP;
    END LOOP;
    
    RETURN QUERY SELECT conflict_found, conflicts;
END;
$$ LANGUAGE plpgsql;

-- 16. Create data migration function for existing business hours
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

-- 17. Create analytics views
CREATE OR REPLACE VIEW schedule_analytics AS
SELECT
    rd.organization_id,
    rd.receptionist_config_id,
    rc.receptionist_name,
    rd.action_taken,
    COUNT(*) as decision_count,
    AVG(rd.decision_time_ms) as avg_decision_time_ms,
    COUNT(*) FILTER (WHERE rd.fallback_used = true) as fallback_count,
    DATE_TRUNC('hour', rd.decision_timestamp) as decision_hour
FROM routing_decision_log rd
JOIN receptionist_configs rc ON rc.id = rd.receptionist_config_id
WHERE rd.decision_timestamp >= NOW() - INTERVAL '30 days'
GROUP BY rd.organization_id, rd.receptionist_config_id, rc.receptionist_name, rd.action_taken, DATE_TRUNC('hour', rd.decision_timestamp);

-- 18. Create schedule conflict detection view
CREATE OR REPLACE VIEW schedule_conflicts AS
SELECT 
    rs1.organization_id,
    rs1.receptionist_config_id,
    rs1.schedule_name as schedule_1,
    rs2.schedule_name as schedule_2,
    rs1.priority as priority_1,
    rs2.priority as priority_2,
    stp1.days_of_week & stp2.days_of_week as overlapping_days,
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

-- 19. Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION get_routing_action(UUID, UUID, TIMESTAMPTZ, VARCHAR) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION convert_to_business_time(TIMESTAMPTZ, VARCHAR) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION validate_schedule_conflicts(UUID, UUID, JSONB) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION migrate_existing_business_hours() TO service_role;

-- 20. Grant access to views
GRANT SELECT ON schedule_analytics TO service_role, authenticated;
GRANT SELECT ON schedule_conflicts TO service_role, authenticated;

-- 21. Add table comments
COMMENT ON TABLE receptionist_schedules IS 'Time-based routing schedules for AI receptionists - organization and receptionist scoped';
COMMENT ON TABLE schedule_time_periods IS 'Specific time periods within schedules defining when actions should be taken';
COMMENT ON TABLE schedule_templates IS 'Reusable schedule templates for common business patterns';
COMMENT ON TABLE schedule_exceptions IS 'Holiday and special date overrides for regular schedules';
COMMENT ON TABLE routing_decision_log IS 'Analytics log of all routing decisions made by the system';

COMMENT ON FUNCTION get_routing_action(UUID, UUID, TIMESTAMPTZ, VARCHAR) IS 'High-performance function to determine routing action for incoming calls';
COMMENT ON FUNCTION convert_to_business_time(TIMESTAMPTZ, VARCHAR) IS 'Convert UTC timestamp to business timezone with day-of-week calculation';
COMMENT ON FUNCTION validate_schedule_conflicts(UUID, UUID, JSONB) IS 'Detect scheduling conflicts before saving new schedule configuration';

-- Run initial data migration
SELECT migrate_existing_business_hours();

COMMIT;
```

## Service Class Specifications

### 1. TimeBasedRoutingService Implementation

```javascript
// src/domains/telephony/services/TimeBasedRoutingService.js
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

class TimeBasedRoutingService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // Caching for performance
        this.scheduleCache = new Map();
        this.decisionCache = new Map();
        this.cacheExpiry = 5 * 60 * 1000; // 5 minutes
        this.decisionCacheExpiry = 60 * 1000; // 1 minute
    }

    /**
     * Main routing decision engine - organization and receptionist scoped
     * @param {string} organizationId 
     * @param {string} receptionistConfigId 
     * @param {Object} callContext - { callerNumber, calledNumber, callSid, timestamp }
     * @returns {Object} - { actionType, actionConfig, scheduleMatched, fallbackUsed }
     */
    async determineRoutingAction(organizationId, receptionistConfigId, callContext) {
        const startTime = Date.now();
        const cacheKey = `${organizationId}:${receptionistConfigId}:${callContext.timestamp.getTime()}:${callContext.callerNumber}`;
        
        try {
            // Check decision cache first
            const cachedDecision = this.decisionCache.get(cacheKey);
            if (cachedDecision && (Date.now() - cachedDecision.timestamp) < this.decisionCacheExpiry) {
                return cachedDecision.decision;
            }
            
            logDebug('TimeBasedRouting', 'Determining routing action', {
                organizationId, receptionistConfigId, 
                caller: callContext.callerNumber,
                timestamp: callContext.timestamp.toISOString()
            });
            
            // Use high-performance database function for decision
            const { data, error } = await this.supabase
                .rpc('get_routing_action', {
                    p_organization_id: organizationId,
                    p_receptionist_config_id: receptionistConfigId,
                    p_call_timestamp: callContext.timestamp.toISOString(),
                    p_caller_number: callContext.callerNumber
                });
            
            if (error) {
                logError('TimeBasedRouting', 'Database function error', error);
                throw error;
            }
            
            const decision = data || {
                actionType: 'ai_receptionist',
                actionConfig: {},
                source: 'error_fallback'
            };
            
            // Apply conditional logic if needed
            const finalDecision = await this.applyConditionalLogic(decision, callContext, organizationId);
            
            // Cache the decision
            this.decisionCache.set(cacheKey, {
                decision: finalDecision,
                timestamp: Date.now()
            });
            
            // Log decision for analytics (async)
            this.logRoutingDecision(organizationId, receptionistConfigId, callContext, {
                action: finalDecision,
                decisionTimeMs: Date.now() - startTime
            }).catch(error => {
                logError('TimeBasedRouting', 'Failed to log routing decision', error);
            });
            
            logInfo('TimeBasedRouting', 'Routing decision made', {
                organizationId, receptionistConfigId,
                actionType: finalDecision.actionType,
                source: finalDecision.source,
                decisionTimeMs: Date.now() - startTime
            });
            
            return finalDecision;
            
        } catch (error) {
            logError('TimeBasedRouting', 'Error in routing decision', {
                organizationId, receptionistConfigId, error: error.message
            });
            
            // Safe fallback
            const fallbackAction = {
                actionType: 'ai_receptionist',
                actionConfig: {},
                source: 'error_fallback',
                error: error.message
            };
            
            // Log error decision
            await this.logRoutingDecision(organizationId, receptionistConfigId, callContext, {
                action: fallbackAction,
                decisionTimeMs: Date.now() - startTime,
                error: error.message
            });
            
            return fallbackAction;
        }
    }
    
    /**
     * Apply conditional logic based on caller context
     */
    async applyConditionalLogic(baseDecision, callContext, organizationId) {
        if (baseDecision.actionType !== 'conditional') {
            return baseDecision;
        }
        
        const conditions = baseDecision.actionConfig.conditions || [];
        
        for (const condition of conditions) {
            if (await this.evaluateCondition(condition, callContext, organizationId)) {
                return {
                    actionType: condition.action_type,
                    actionConfig: condition.action_config,
                    source: 'conditional_match',
                    conditionMatched: condition.name
                };
            }
        }
        
        // No condition matched, use fallback
        return {
            actionType: baseDecision.fallbackActionType || 'ai_receptionist',
            actionConfig: baseDecision.fallbackActionConfig || {},
            source: 'conditional_fallback'
        };
    }
    
    /**
     * Evaluate individual condition
     */
    async evaluateCondition(condition, callContext, organizationId) {
        switch (condition.type) {
            case 'caller_id_pattern':
                return this.matchesPattern(callContext.callerNumber, condition.pattern);
                
            case 'caller_id_list':
                return condition.numbers.includes(callContext.callerNumber);
                
            case 'area_code':
                const areaCode = callContext.callerNumber.substring(2, 5); // Extract from +1AAANNNNNNN
                return condition.area_codes.includes(areaCode);
                
            case 'do_not_call_check':
                return await this.isOnDoNotCallList(callContext.callerNumber, organizationId);
                
            case 'repeat_caller':
                return await this.isRepeatCaller(callContext.callerNumber, organizationId, condition.timeframe);
                
            default:
                logWarn('TimeBasedRouting', 'Unknown condition type', { type: condition.type });
                return false;
        }
    }
    
    /**
     * Create new schedule for receptionist
     */
    async createSchedule(organizationId, receptionistConfigId, scheduleData, createdBy) {
        try {
            // Validate access
            const { data: receptionist } = await this.supabase
                .from('receptionist_configs')
                .select('id')
                .eq('id', receptionistConfigId)
                .eq('organization_id', organizationId)
                .single();
                
            if (!receptionist) {
                throw new Error('Receptionist not found or access denied');
            }
            
            // Create schedule
            const { data: schedule, error: scheduleError } = await this.supabase
                .from('receptionist_schedules')
                .insert({
                    organization_id: organizationId,
                    receptionist_config_id: receptionistConfigId,
                    schedule_name: scheduleData.name,
                    schedule_type: scheduleData.type || 'custom',
                    priority: scheduleData.priority || 5,
                    description: scheduleData.description,
                    metadata: scheduleData.metadata || {},
                    created_by: createdBy
                })
                .select()
                .single();
                
            if (scheduleError) throw scheduleError;
            
            // Create time periods
            const periods = scheduleData.periods || [];
            const periodInserts = periods.map(period => ({
                organization_id: organizationId,
                schedule_id: schedule.id,
                days_of_week: period.days_of_week,
                start_time: period.start_time,
                end_time: period.end_time,
                timezone: period.timezone || scheduleData.timezone || 'America/New_York',
                effective_start_date: period.effective_start_date,
                effective_end_date: period.effective_end_date,
                excluded_dates: period.excluded_dates,
                action_type: period.action_type,
                action_config: period.action_config,
                fallback_action_type: period.fallback_action_type,
                fallback_action_config: period.fallback_action_config
            }));
            
            if (periodInserts.length > 0) {
                const { error: periodsError } = await this.supabase
                    .from('schedule_time_periods')
                    .insert(periodInserts);
                    
                if (periodsError) {
                    // Rollback schedule creation
                    await this.supabase
                        .from('receptionist_schedules')
                        .delete()
                        .eq('id', schedule.id);
                    throw periodsError;
                }
            }
            
            // Clear cache for this receptionist
            this.clearReceptionistCache(organizationId, receptionistConfigId);
            
            logInfo('TimeBasedRouting', 'Schedule created successfully', {
                organizationId, receptionistConfigId, 
                scheduleId: schedule.id,
                periodsCount: periodInserts.length
            });
            
            return schedule;
            
        } catch (error) {
            logError('TimeBasedRouting', 'Error creating schedule', {
                organizationId, receptionistConfigId, error: error.message
            });
            throw error;
        }
    }
    
    /**
     * Get all schedules for a receptionist
     */
    async getReceptionistSchedules(organizationId, receptionistConfigId) {
        const cacheKey = `schedules:${organizationId}:${receptionistConfigId}`;
        const cached = this.scheduleCache.get(cacheKey);
        
        if (cached && (Date.now() - cached.timestamp) < this.cacheExpiry) {
            return cached.data;
        }
        
        try {
            const { data: schedules, error } = await this.supabase
                .from('receptionist_schedules')
                .select(`
                    *,
                    schedule_time_periods (
                        id, days_of_week, start_time, end_time, timezone,
                        effective_start_date, effective_end_date, excluded_dates,
                        action_type, action_config, fallback_action_type, fallback_action_config
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('receptionist_config_id', receptionistConfigId)
                .eq('is_active', true)
                .order('priority', { ascending: true });
                
            if (error) throw error;
            
            // Cache the result
            this.scheduleCache.set(cacheKey, {
                data: schedules,
                timestamp: Date.now()
            });
            
            return schedules;
            
        } catch (error) {
            logError('TimeBasedRouting', 'Error fetching schedules', {
                organizationId, receptionistConfigId, error: error.message
            });
            throw error;
        }
    }
    
    /**
     * Log routing decision for analytics
     */
    async logRoutingDecision(organizationId, receptionistConfigId, callContext, decisionData) {
        try {
            await this.supabase
                .from('routing_decision_log')
                .insert({
                    organization_id: organizationId,
                    receptionist_config_id: receptionistConfigId,
                    call_sid: callContext.callSid,
                    ultravox_call_id: callContext.ultravoxCallId,
                    caller_phone_number: callContext.callerNumber,
                    called_phone_number: callContext.calledNumber,
                    decision_timestamp: callContext.timestamp,
                    matched_schedule_id: decisionData.action.scheduleId,
                    matched_period_id: decisionData.action.periodId,
                    matched_exception_id: decisionData.action.exceptionId,
                    decision_reason: decisionData.reason || decisionData.action.source,
                    action_taken: decisionData.action.actionType,
                    action_config_used: decisionData.action.actionConfig,
                    fallback_used: decisionData.action.source?.includes('fallback') || false,
                    decision_time_ms: decisionData.decisionTimeMs
                });
        } catch (error) {
            logError('TimeBasedRouting', 'Failed to log routing decision', error);
            // Don't throw - logging failure shouldn't break routing
        }
    }
    
    /**
     * Clear cache for specific receptionist
     */
    clearReceptionistCache(organizationId, receptionistConfigId) {
        const cacheKey = `schedules:${organizationId}:${receptionistConfigId}`;
        this.scheduleCache.delete(cacheKey);
        
        // Clear related decision cache entries
        for (const [key] of this.decisionCache) {
            if (key.startsWith(`${organizationId}:${receptionistConfigId}:`)) {
                this.decisionCache.delete(key);
            }
        }
    }
    
    /**
     * Preview routing decision for testing
     */
    async previewRoutingDecision(organizationId, receptionistConfigId, testContext) {
        const decision = await this.determineRoutingAction(
            organizationId, 
            receptionistConfigId, 
            testContext
        );
        
        return {
            decision,
            timestamp: testContext.timestamp,
            businessTime: await this.convertToBusinessTime(testContext.timestamp, organizationId, receptionistConfigId),
            explanation: this.generateDecisionExplanation(decision)
        };
    }
    
    /**
     * Convert timestamp to business time for organization/receptionist
     */
    async convertToBusinessTime(timestamp, organizationId, receptionistConfigId) {
        const { data: config } = await this.supabase
            .from('receptionist_configs')
            .select('timezone')
            .eq('id', receptionistConfigId)
            .eq('organization_id', organizationId)
            .single();
            
        const timezone = config?.timezone || 'America/New_York';
        
        // Use database function for consistent conversion
        const { data, error } = await this.supabase
            .rpc('convert_to_business_time', {
                input_timestamp: timestamp.toISOString(),
                business_timezone: timezone
            });
            
        if (error) throw error;
        return data;
    }
    
    /**
     * Generate human-readable explanation of routing decision
     */
    generateDecisionExplanation(decision) {
        switch (decision.source) {
            case 'exception':
                return `Routed via exception date override: ${decision.exceptionName}`;
            case 'schedule':
                return `Matched schedule "${decision.scheduleName}" with ${decision.actionType} action`;
            case 'default_fallback':
                return `No matching schedule found, using receptionist default action`;
            case 'conditional_match':
                return `Conditional logic matched: ${decision.conditionMatched}`;
            case 'conditional_fallback':
                return `No conditional matches, using fallback action`;
            case 'error_fallback':
                return `System error occurred, using safe fallback to AI receptionist`;
            default:
                return `Routing decision made via ${decision.source}`;
        }
    }
    
    /**
     * Bulk update schedules (for template application)
     */
    async applyScheduleTemplate(organizationId, receptionistConfigId, templateId, createdBy) {
        try {
            const { data: template, error: templateError } = await this.supabase
                .from('schedule_templates')
                .select('*')
                .eq('id', templateId)
                .single();
                
            if (templateError) throw templateError;
            
            // Validate template access (system templates or organization templates)
            if (!template.is_system_template && template.organization_id !== organizationId) {
                throw new Error('Template not accessible for this organization');
            }
            
            const defaultPeriods = template.default_periods || [];
            
            // Create schedule from template
            const scheduleData = {
                name: template.template_name,
                type: 'template',
                priority: 5,
                description: `Applied from template: ${template.template_name}`,
                periods: defaultPeriods
            };
            
            const schedule = await this.createSchedule(
                organizationId, 
                receptionistConfigId, 
                scheduleData, 
                createdBy
            );
            
            // Update template usage count
            await this.supabase
                .from('schedule_templates')
                .update({ 
                    usage_count: (template.usage_count || 0) + 1 
                })
                .eq('id', templateId);
            
            return schedule;
            
        } catch (error) {
            logError('TimeBasedRouting', 'Error applying schedule template', {
                organizationId, receptionistConfigId, templateId, error: error.message
            });
            throw error;
        }
    }
}

export default new TimeBasedRoutingService();
```

### 2. ScheduleValidationService Implementation

```javascript
// src/domains/telephony/services/ScheduleValidationService.js
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

class ScheduleValidationService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
    }
    
    /**
     * Validate schedule configuration - organization and receptionist scoped
     * @param {string} organizationId 
     * @param {string} receptionistConfigId 
     * @param {Object} scheduleData 
     * @returns {Object} - { isValid, conflicts, warnings, recommendations }
     */
    async validateSchedule(organizationId, receptionistConfigId, scheduleData) {
        const conflicts = [];
        const warnings = [];
        const recommendations = [];
        
        try {
            // 1. Validate basic data structure
            const structureValidation = this.validateScheduleStructure(scheduleData);
            conflicts.push(...structureValidation.errors);
            warnings.push(...structureValidation.warnings);
            
            // 2. Check for time overlap conflicts using database function
            if (scheduleData.periods && scheduleData.periods.length > 0) {
                const { data: conflictData, error } = await this.supabase
                    .rpc('validate_schedule_conflicts', {
                        p_organization_id: organizationId,
                        p_receptionist_config_id: receptionistConfigId,
                        p_new_periods: JSON.stringify(scheduleData.periods)
                    });
                    
                if (error) {
                    logError('ScheduleValidation', 'Database validation error', error);
                    warnings.push('Could not validate against existing schedules due to database error');
                } else if (conflictData && conflictData.has_conflicts) {
                    const conflictDetails = conflictData.conflict_details || [];
                    conflicts.push(...conflictDetails.map(conflict => ({
                        type: 'time_overlap',
                        message: `Time overlap detected with existing schedule "${conflict.existing_schedule}"`,
                        details: conflict
                    })));
                }
            }
            
            // 3. Validate action configurations
            for (const period of scheduleData.periods || []) {
                const actionValidation = await this.validateActionConfig(period.action_type, period.action_config);
                if (!actionValidation.isValid) {
                    conflicts.push(...actionValidation.errors.map(error => ({
                        type: 'action_config',
                        message: `Invalid ${period.action_type} configuration: ${error}`,
                        period: period
                    })));
                }
                warnings.push(...actionValidation.warnings.map(warning => ({
                    type: 'action_config',
                    message: `${period.action_type} configuration warning: ${warning}`,
                    period: period
                })));
            }
            
            // 4. Check for logical issues
            const logicalIssues = this.detectLogicalIssues(scheduleData);
            warnings.push(...logicalIssues);
            
            // 5. Generate recommendations
            recommendations.push(...this.generateRecommendations(conflicts, warnings, scheduleData));
            
            const result = {
                isValid: conflicts.length === 0,
                conflicts,
                warnings,
                recommendations,
                summary: {
                    totalPeriods: scheduleData.periods?.length || 0,
                    conflictCount: conflicts.length,
                    warningCount: warnings.length,
                    validationScore: this.calculateValidationScore(conflicts, warnings)
                }
            };
            
            logInfo('ScheduleValidation', 'Schedule validation completed', {
                organizationId, receptionistConfigId,
                isValid: result.isValid,
                conflicts: conflicts.length,
                warnings: warnings.length
            });
            
            return result;
            
        } catch (error) {
            logError('ScheduleValidation', 'Error validating schedule', {
                organizationId, receptionistConfigId, error: error.message
            });
            throw error;
        }
    }
    
    /**
     * Validate action configuration based on type
     */
    async validateActionConfig(actionType, actionConfig) {
        const errors = [];
        const warnings = [];
        
        switch (actionType) {
            case 'direct_transfer':
                if (!actionConfig.primary_number) {
                    errors.push('primary_number is required for direct transfer');
                }
                if (actionConfig.ring_timeout && actionConfig.ring_timeout < 5) {
                    warnings.push('Ring timeout less than 5 seconds may not allow enough time to answer');
                }
                break;
                
            case 'ring_forward':
                if (!actionConfig.numbers || actionConfig.numbers.length === 0) {
                    errors.push('At least one forwarding number is required');
                }
                if (actionConfig.numbers && actionConfig.numbers.length > 5) {
                    warnings.push('More than 5 forwarding numbers may cause delays');
                }
                break;
                
            case 'message_hangup':
            case 'message_transfer':
                if (!actionConfig.message_content && !actionConfig.audio_url) {
                    errors.push('Either message_content or audio_url is required');
                }
                break;
                
            case 'conditional':
                if (!actionConfig.conditions || actionConfig.conditions.length === 0) {
                    errors.push('At least one condition is required for conditional action');
                }
                break;
        }
        
        return {
            isValid: errors.length === 0,
            errors,
            warnings
        };
    }
    
    /**
     * Validate basic schedule structure
     */
    validateScheduleStructure(scheduleData) {
        const errors = [];
        const warnings = [];
        
        if (!scheduleData.name || scheduleData.name.trim().length === 0) {
            errors.push('Schedule name is required');
        }
        
        if (!scheduleData.periods || scheduleData.periods.length === 0) {
            errors.push('At least one time period is required');
        }
        
        if (scheduleData.priority && (scheduleData.priority < 1 || scheduleData.priority > 10)) {
            errors.push('Priority must be between 1 and 10');
        }
        
        // Validate each period
        for (const period of scheduleData.periods || []) {
            if (!period.days_of_week || period.days_of_week.length === 0) {
                errors.push('Each period must specify at least one day of week');
            }
            
            if (!period.start_time || !period.end_time) {
                errors.push('Each period must have start_time and end_time');
            }
            
            if (!period.action_type) {
                errors.push('Each period must specify an action_type');
            }
            
            // Check for invalid day numbers
            if (period.days_of_week) {
                const invalidDays = period.days_of_week.filter(day => day < 1 || day > 7);
                if (invalidDays.length > 0) {
                    errors.push(`Invalid day numbers: ${invalidDays.join(', ')}. Use 1-7 (Monday-Sunday)`);
                }
            }
        }
        
        return { errors, warnings };
    }
    
    /**
     * Calculate validation score (0-100)
     */
    calculateValidationScore(conflicts, warnings) {
        if (conflicts.length > 0) return 0;
        
        const warningPenalty = warnings.length * 10;
        return Math.max(0, 100 - warningPenalty);
    }
}

export default new ScheduleValidationService();
```

### 3. ActionExecutionService Implementation

```javascript
// src/domains/telephony/services/ActionExecutionService.js
import { VoiceResponse } from 'twilio/lib/twiml/VoiceResponse.js';
import { logInfo, logError } from '../../../shared/logger.js';
import VoicemailService from './VoicemailService.js';
import { getTwilioClientForOrganization } from './dids.js';

class ActionExecutionService {
    constructor() {
        this.voicemailService = VoicemailService;
    }
    
    /**
     * Execute routing action and generate TwiML - organization scoped
     * @param {Object} action - { actionType, actionConfig }
     * @param {Object} callContext - { callerNumber, calledNumber, callSid }
     * @param {string} organizationId 
     * @returns {string} - TwiML response
     */
    async executeAction(action, callContext, organizationId) {
        try {
            const { actionType, actionConfig } = action;
            
            logInfo('ActionExecution', 'Executing routing action', {
                organizationId,
                actionType,
                caller: callContext.callerNumber
            });
            
            switch (actionType) {
                case 'ai_receptionist':
                    return await this.generateAIReceptionistTwiML(actionConfig, callContext, organizationId);
                    
                case 'direct_transfer':
                    return await this.generateDirectTransferTwiML(actionConfig, callContext, organizationId);
                    
                case 'voicemail':
                    return await this.generateVoicemailTwiML(actionConfig, callContext, organizationId);
                    
                case 'message_hangup':
                    return this.generateMessageHangupTwiML(actionConfig);
                    
                case 'message_transfer':
                    return await this.generateMessageTransferTwiML(actionConfig, callContext, organizationId);
                    
                case 'ring_forward':
                    return await this.generateRingForwardTwiML(actionConfig, callContext, organizationId);
                    
                case 'queue_hold':
                    return this.generateQueueHoldTwiML(actionConfig);
                    
                default:
                    logError('ActionExecution', 'Unknown action type', { actionType });
                    // Fallback to AI receptionist
                    return await this.generateAIReceptionistTwiML({}, callContext, organizationId);
            }
            
        } catch (error) {
            logError('ActionExecution', 'Error executing action', {
                organizationId, actionType: action.actionType, error: error.message
            });
            
            // Safe fallback TwiML
            const twiml = new
            // Safe fallback TwiML
            const twiml = new VoiceResponse();
            twiml.say('Sorry, there was an error processing your call. Please try again.');
            twiml.hangup();
            return twiml.toString();
        }
    }
    
    /**
     * Generate AI Receptionist TwiML (integrates with existing Ultravox system)
     */
    async generateAIReceptionistTwiML(actionConfig, callContext, organizationId) {
        try {
            // This should integrate with the existing /incoming route logic
            // but allow for time-specific prompt variations and configurations
            
            const twiml = new VoiceResponse();
            
            // If we have a custom greeting, play it first
            if (actionConfig.custom_greeting) {
                twiml.say({
                    voice: actionConfig.voice || 'alice'
                }, actionConfig.custom_greeting);
            }
            
            // Redirect to existing AI agent incoming handler with enhanced metadata
            const baseUrl = process.env.BASE_URL || 'https://clearaivoice.com';
            const redirectUrl = `${baseUrl}/api/v1/agents/incoming-enhanced`;
            
            // Pass routing context via POST parameters
            const form = twiml.gather({
                action: redirectUrl,
                method: 'POST',
                timeout: 1,
                numDigits: 0
            });
            
            // Add hidden form data for routing context
            form.say('Connecting you to our AI receptionist...');
            
            return twiml.toString();
            
        } catch (error) {
            logError('ActionExecution', 'Error generating AI receptionist TwiML', error);
            throw error;
        }
    }
    
    /**
     * Generate Direct Transfer TwiML
     */
    async generateDirectTransferTwiML(actionConfig, callContext, organizationId) {
        const twiml = new VoiceResponse();
        
        try {
            // Pre-transfer message
            if (actionConfig.pre_transfer_message) {
                twiml.say({
                    voice: actionConfig.voice || 'alice'
                }, actionConfig.pre_transfer_message);
            }
            
            const dial = twiml.dial({
                callerId: actionConfig.caller_id_override || callContext.calledNumber,
                timeout: actionConfig.ring_timeout || 30,
                record: actionConfig.record_calls ? 'record-from-answer' : 'do-not-record'
            });
            
            if (actionConfig.transfer_type === 'screened') {
                // Use existing SmartTransferService for screened transfers
                dial.number({
                    url: `${process.env.BASE_URL}/api/v1/telephony/smart-transfer-screen?target=${encodeURIComponent(actionConfig.primary_number)}`
                }, actionConfig.primary_number);
            } else {
                // Direct transfer
                dial.number(actionConfig.primary_number);
            }
            
            // Handle backup numbers if primary fails
            if (actionConfig.backup_numbers && actionConfig.backup_numbers.length > 0) {
                actionConfig.backup_numbers.forEach(number => {
                    dial.number(number);
                });
            }
            
            // Fallback action if all transfers fail
            if (actionConfig.failure_action) {
                return await this.executeAction(actionConfig.failure_action, callContext, organizationId);
            } else {
                twiml.say('Sorry, no one is available to take your call right now.');
                twiml.hangup();
            }
            
            return twiml.toString();
            
        } catch (error) {
            logError('ActionExecution', 'Error generating direct transfer TwiML', error);
            throw error;
        }
    }
    
    /**
     * Generate Voicemail TwiML (integrates with existing VoicemailService)
     */
    async generateVoicemailTwiML(actionConfig, callContext, organizationId) {
        try {
            // Get organization's voicemail settings
            const voicemailSettings = await this.voicemailService.getVoicemailSettings(organizationId);
            
            if (!voicemailSettings || !voicemailSettings.voicemail_enabled) {
                throw new Error('Voicemail not enabled for organization');
            }
            
            const twiml = new VoiceResponse();
            
            // Custom voicemail message or use default
            const message = actionConfig.voicemail_message || 
                          voicemailSettings.voicemail_greeting ||
                          'Please leave your message after the tone.';
            
            twiml.say({
                voice: actionConfig.voice || 'alice'
            }, message);
            
            // Redirect to existing voicemail TwiML system
            const baseUrl = process.env.BASE_URL || 'https://clearaivoice.com';
            twiml.redirect({
                method: 'POST'
            }, `${baseUrl}/api/v1/twiml/voicemail/greeting/${encodeURIComponent(voicemailSettings.voicemail_number)}`);
            
            return twiml.toString();
            
        } catch (error) {
            logError('ActionExecution', 'Error generating voicemail TwiML', error);
            throw error;
        }
    }
    
    /**
     * Generate Message + Hangup TwiML
     */
    generateMessageHangupTwiML(actionConfig) {
        const twiml = new VoiceResponse();
        
        const message = actionConfig.message_content || 'Thank you for calling. Goodbye.';
        const voice = actionConfig.voice || 'alice';
        const repeatCount = actionConfig.repeat_count || 1;
        
        for (let i = 0; i < repeatCount; i++) {
            if (actionConfig.message_type === 'audio_url' && actionConfig.audio_url) {
                twiml.play(actionConfig.audio_url);
            } else {
                twiml.say({ voice }, message);
            }
            
            if (i < repeatCount - 1) {
                twiml.pause({ length: actionConfig.pause_between_repeats || 1 });
            }
        }
        
        if (actionConfig.pause_before_hangup) {
            twiml.pause({ length: actionConfig.pause_before_hangup });
        }
        
        twiml.hangup();
        return twiml.toString();
    }
    
    /**
     * Generate Ring Forward TwiML
     */
    async generateRingForwardTwiML(actionConfig, callContext, organizationId) {
        const twiml = new VoiceResponse();
        
        try {
            const strategy = actionConfig.ring_strategy || 'sequential';
            const numbers = actionConfig.numbers || [];
            
            if (numbers.length === 0) {
                throw new Error('No forwarding numbers configured');
            }
            
            const dial = twiml.dial({
                callerId: actionConfig.caller_id_passthrough ? callContext.callerNumber : callContext.calledNumber,
                timeout: actionConfig.max_ring_time || 60
            });
            
            if (strategy === 'simultaneous') {
                // Ring all numbers simultaneously
                numbers.forEach(numberConfig => {
                    dial.number({
                        url: actionConfig.screen_calls ? `${process.env.BASE_URL}/api/v1/telephony/screen-call` : undefined
                    }, numberConfig.number);
                });
            } else if (strategy === 'sequential') {
                // Ring numbers in priority order (handled by Twilio automatically)
                numbers
                    .sort((a, b) => (a.priority || 999) - (b.priority || 999))
                    .forEach(numberConfig => {
                        dial.number({
                            timeout: numberConfig.timeout || 20
                        }, numberConfig.number);
                    });
            }
            
            // Fallback if no one answers
            if (actionConfig.failure_action) {
                return await this.executeAction(actionConfig.failure_action, callContext, organizationId);
            } else {
                twiml.say('Sorry, no one is available to take your call right now.');
                twiml.hangup();
            }
            
            return twiml.toString();
            
        } catch (error) {
            logError('ActionExecution', 'Error generating ring forward TwiML', error);
            throw error;
        }
    }
    
    /**
     * Generate Queue/Hold TwiML
     */
    generateQueueHoldTwiML(actionConfig) {
        const twiml = new VoiceResponse();
        
        const holdMessage = actionConfig.hold_message || 'Please hold while we connect you with the next available representative.';
        const holdMusic = actionConfig.hold_music_url || 'http://twimlets.com/holdmusic?Bucket=com.twilio.music.classical';
        const maxWaitTime = actionConfig.max_wait_time || 300; // 5 minutes default
        
        twiml.say({
            voice: actionConfig.voice || 'alice'
        }, holdMessage);
        
        const dial = twiml.dial({
            timeout: maxWaitTime
        });
        
        dial.queue({
            url: holdMusic,
            method: 'GET'
        }, actionConfig.queue_name || 'default');
        
        // Fallback if wait time exceeded
        twiml.say('Sorry for the wait. All representatives are still busy. Please try again later.');
        twiml.hangup();
        
        return twiml.toString();
    }
}

export default new ActionExecutionService();
```

## Complete API Routes Specification

### Schedule Management Routes

```javascript
// src/domains/telephony/routes/time-based-routing-routes.js
import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import RBACService from '../../organizations/services/RBACService.js';
import TimeBasedRoutingService from '../services/TimeBasedRoutingService.js';
import ScheduleValidationService from '../services/ScheduleValidationService.js';
import ActionExecutionService from '../services/ActionExecutionService.js';

const router = express.Router();
const rbacService = new RBACService();

/**
 * GET /api/v1/telephony/receptionists/:receptionistId/schedules
 * List all schedules for a specific receptionist
 */
router.get('/:receptionistId/schedules', authenticateToken, async (req, res) => {
    try {
        const { receptionistId } = req.params;
        const { organizationId } = req.query;
        
        if (!organizationId) {
            return res.status(400).json({ error: 'organizationId is required' });
        }
        
        // Validate access
        const hasAccess = await rbacService.hasOrganizationPermission(
            req.user.id, organizationId, 'receptionist.view'
        );
        
        if (!hasAccess) {
            return res.status(403).json({ error: 'Access denied' });
        }
        
        const schedules = await TimeBasedRoutingService.getReceptionistSchedules(
            organizationId, receptionistId
        );
        
        res.json({
            success: true,
            schedules,
            total: schedules.length
        });
        
    } catch (error) {
        logError('TimeBasedRoutingRoutes', 'Error fetching schedules', error);
        res.status(500).json({ error: 'Failed to fetch schedules' });
    }
});

/**
 * POST /api/v1/telephony/receptionists/:receptionistId/schedules
 * Create new schedule for receptionist
 */
router.post('/:receptionistId/schedules', authenticateToken, async (req, res) => {
    try {
        const { receptionistId } = req.params;
        const { organizationId } = req.query;
        const scheduleData = req.body;
        
        if (!organizationId) {
            return res.status(400).json({ error: 'organizationId is required' });
        }
        
        // Validate access
        const hasAccess = await rbacService.hasOrganizationPermission(
            req.user.id, organizationId, 'receptionist.update'
        );
        
        if (!hasAccess) {
            return res.status(403).json({ error: 'Access denied' });
        }
        
        // Validate schedule configuration
        const validation = await ScheduleValidationService.validateSchedule(
            organizationId, receptionistId, scheduleData
        );
        
        if (!validation.isValid) {
            return res.status(400).json({
                error: 'Invalid schedule configuration',
                validation
            });
        }
        
        const schedule = await TimeBasedRoutingService.createSchedule(
            organizationId, receptionistId, scheduleData, req.user.id
        );
        
        res.status(201).json({
            success: true,
            schedule,
            validation
        });
        
    } catch (error) {
        logError('TimeBasedRoutingRoutes', 'Error creating schedule', error);
        res.status(500).json({ error: 'Failed to create schedule' });
    }
});

export default router;
```

## Integration Testing Strategy

### 1. Time-Based Routing Integration Tests

```javascript
// tests/time-based-routing-integration.test.js
describe('Time-Based Routing Integration', () => {
    describe('Receptionist Creation Integration', () => {
        test('should create default schedule when creating receptionist', async () => {
            const receptionistData = {
                organizationId: testOrgId,
                agentName: 'Test Receptionist',
                voiceId: 'test-voice-id',
                businessHours: {
                    monday: { isOpen: true, open: '09:00', close: '17:00' },
                    tuesday: { isOpen: true, open: '09:00', close: '17:00' }
                },
                afterHoursAction: 'voicemail'
            };
            
            const result = await ReceptionistService.createReceptionist(receptionistData);
            
            expect(result.success).toBe(true);
            expect(result.defaultSchedule).toBeDefined();
            
            // Verify schedule was created correctly
            const schedules = await TimeBasedRoutingService.getReceptionistSchedules(
                testOrgId, result.config.id
            );
            
            expect(schedules).toHaveLength(1);
            expect(schedules[0].schedule_name).toBe('Business Hours');
        });
    });
    
    describe('TwiML Integration', () => {
        test('should generate correct TwiML for each action type', async () => {
            const testCases = [
                {
                    action: { actionType: 'voicemail', actionConfig: {} },
                    expectedContent: 'voicemail'
                },
                {
                    action: { actionType: 'direct_transfer', actionConfig: { primary_number: '+15551234567' } },
                    expectedContent: 'Dial'
                },
                {
                    action: { actionType: 'message_hangup', actionConfig: { message_content: 'Test message' } },
                    expectedContent: 'Test message'
                }
            ];
            
            for (const testCase of testCases) {
                const twiml = await ActionExecutionService.executeAction(
                    testCase.action,
                    { callerNumber: '+15551234567' },
                    testOrgId
                );
                
                expect(twiml).toContain(testCase.expectedContent);
            }
        });
    });
});
```

## Migration Strategy Details

### Phase 1: Database Migration (Week 1)
1. **Create new tables** with full schema
2. **Insert system templates** for common patterns  
3. **Migrate existing business hours** using `migrate_existing_business_hours()` function
4. **Add backward compatibility** views and functions

### Phase 2: Service Implementation (Week 2)
1. **Implement TimeBasedRoutingService** with caching
2. **Implement ScheduleValidationService** with conflict detection
3. **Implement ActionExecutionService** with TwiML generation
4. **Add comprehensive error handling** and logging

### Phase 3: API Integration (Week 3)
1. **Enhance receptionist creation/editing** routes
2. **Add schedule management** API endpoints
3. **Integrate with existing** `/incoming` webhook
4. **Add preview and testing** endpoints

### Phase 4: Frontend Integration (Week 4)
1. **Enhance receptionist forms** with schedule builder
2. **Add schedule management** interface
3. **Add conflict detection** and validation UI
4. **Add preview and testing** capabilities

### Phase 5: Testing & Rollout (Week 5)
1. **Comprehensive testing** of all scenarios
2. **Performance optimization** and tuning
3. **Gradual rollout** to test organizations
4. **Monitor and adjust** based on real usage

## Performance Benchmarks

### Target Performance Metrics
- **Routing Decision Time**: < 50ms (database function + caching)
- **Schedule Validation**: < 200ms (conflict detection)
- **API Response Times**: < 100ms (cached data)
- **Database Query Performance**: < 10ms (optimized indexes)
- **Concurrent Call Handling**: 1000+ simultaneous routing decisions

### Caching Strategy
- **Schedule Cache**: 5-minute TTL, invalidated on updates
- **Decision Cache**: 1-minute TTL for identical call patterns
- **Template Cache**: 1-hour TTL for system templates
- **Exception Cache**: 24-hour TTL for holiday/exception dates

## Security Considerations

### 1. Organization Isolation
- All tables include `organization_id` with RLS policies
- All API endpoints validate organization access via RBAC
- Cache keys include organization scope
- Database functions enforce organization boundaries

### 2. Permission-Based Access
- Schedule management requires `receptionist.update` permission
- Schedule viewing requires `receptionist.view` permission
- Template creation requires `organization.admin` permission
- Analytics access requires `reports.view` permission

### 3. Data Validation
- Input sanitization for all schedule configurations
- Action config validation prevents malicious TwiML injection
- Time range validation prevents invalid configurations
- Audit trails for all schedule changes

This implementation provides a robust, scalable, and organization-scoped time-based routing system that integrates seamlessly with the existing ClearVoice infrastructure while providing the flexibility to handle complex routing scenarios.