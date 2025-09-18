# Time-of-Day Routing System Architecture

## Executive Summary

This document outlines the design for a sophisticated time-based routing system that enables organizations to configure different AI receptionist behaviors based on time of day, day of week, and special dates. The system is fully organization-scoped and receptionist-scoped, integrating seamlessly with the existing receptionist management workflow.

## Core Design Principles

### 1. **Organization & Receptionist Scoping**
- Each organization manages their schedules independently
- Each receptionist can have multiple time-based routing schedules
- Configured through existing receptionist creation/editing flow
- Fully isolated data access between organizations

### 2. **Flexible Action Types**
- AI Receptionist (normal operation with optional time-specific prompts)
- Direct Transfer (to specific phone numbers with warm/cold options)
- Voicemail (using existing VoicemailService)
- Custom Message + Hangup
- Custom Message + Transfer
- Ring Forward (multiple numbers with fallback)
- Queue/Hold with music and periodic messages
- Conditional Logic (based on caller ID, number patterns, etc.)

### 3. **Conflict Resolution**
- Priority-based system for overlapping time periods
- Default fallback actions when no schedule matches
- Exception date handling overrides regular schedules

## Database Schema Design

### 1. **receptionist_schedules** Table
```sql
CREATE TABLE receptionist_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    
    -- Schedule Identity
    schedule_name VARCHAR(255) NOT NULL, -- e.g., "Business Hours", "After Hours", "Lunch Break"
    schedule_type VARCHAR(50) NOT NULL DEFAULT 'custom' 
        CHECK (schedule_type IN ('custom', 'template', 'exception', 'holiday')),
    template_id UUID REFERENCES schedule_templates(id),
    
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
```

### 2. **schedule_time_periods** Table
```sql
CREATE TABLE schedule_time_periods (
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
    CONSTRAINT valid_time_range CHECK (start_time < end_time OR (start_time > end_time AND end_time < '12:00:00')), -- Allow overnight schedules
    CONSTRAINT valid_days_of_week CHECK (array_length(days_of_week, 1) > 0 AND days_of_week <@ ARRAY[1,2,3,4,5,6,7])
);
```

### 3. **schedule_templates** Table (Reusable Patterns)
```sql
CREATE TABLE schedule_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE, -- NULL for system templates
    
    -- Template Identity
    template_name VARCHAR(255) NOT NULL,
    template_slug VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'custom'
        CHECK (category IN ('system', 'industry', 'custom')),
    
    -- Template Configuration
    description TEXT,
    is_system_template BOOLEAN DEFAULT false, -- System-wide templates
    industry_type VARCHAR(100), -- Links to industry_templates if applicable
    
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
```

### 4. **schedule_exceptions** Table (Holiday/Special Date Handling)
```sql
CREATE TABLE schedule_exceptions (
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
    created_by UUID REFERENCES users(id)
);
```

### 5. **routing_decision_log** Table (Analytics & Debugging)
```sql
CREATE TABLE routing_decision_log (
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
    decision_time_ms INTEGER, -- Time taken to make routing decision
    
    -- Additional Context
    caller_timezone VARCHAR(100),
    business_timezone VARCHAR(100),
    local_time TIME,
    business_local_time TIME,
    day_of_week INTEGER,
    
    -- Audit
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Service Architecture

### 1. **TimeBasedRoutingService** (Core Engine)

```javascript
// src/domains/telephony/services/TimeBasedRoutingService.js
class TimeBasedRoutingService {
    constructor() {
        this.supabase = createClient(/* ... */);
        this.voicemailService = new VoicemailService();
        this.transferService = /* existing transfer service */;
        
        // Caching for performance
        this.scheduleCache = new Map(); // org_id -> receptionist_id -> schedules
        this.cacheExpiry = 5 * 60 * 1000; // 5 minutes
    }

    /**
     * Main routing decision engine
     * @param {string} organizationId 
     * @param {string} receptionistConfigId 
     * @param {Object} callContext - { callerNumber, calledNumber, callSid, timestamp }
     * @returns {Object} - { actionType, actionConfig, scheduleMatched, fallbackUsed }
     */
    async determineRoutingAction(organizationId, receptionistConfigId, callContext) {
        const startTime = Date.now();
        
        try {
            // 1. Get effective timezone for organization/receptionist
            const timezone = await this.getEffectiveTimezone(organizationId, receptionistConfigId);
            
            // 2. Calculate current time in business timezone
            const businessTime = this.convertToBusinessTime(callContext.timestamp, timezone);
            
            // 3. Check for exception dates first (highest priority)
            const exceptionAction = await this.checkExceptionDates(
                organizationId, receptionistConfigId, businessTime
            );
            if (exceptionAction) {
                await this.logRoutingDecision(organizationId, receptionistConfigId, callContext, {
                    action: exceptionAction,
                    reason: 'exception_date_match',
                    decisionTimeMs: Date.now() - startTime
                });
                return exceptionAction;
            }
            
            // 4. Get active schedules for receptionist
            const schedules = await this.getActiveSchedules(organizationId, receptionistConfigId);
            
            // 5. Find matching time periods (ordered by priority)
            const matchingPeriods = await this.findMatchingPeriods(schedules, businessTime);
            
            // 6. Apply conflict resolution
            const selectedAction = this.resolveConflicts(matchingPeriods);
            
            // 7. Apply conditional logic if needed
            const finalAction = await this.applyConditionalLogic(selectedAction, callContext);
            
            // 8. Fallback to default if no match
            const effectiveAction = finalAction || await this.getDefaultAction(organizationId, receptionistConfigId);
            
            // 9. Log decision for analytics
            await this.logRoutingDecision(organizationId, receptionistConfigId, callContext, {
                action: effectiveAction,
                reason: finalAction ? 'schedule_match' : 'default_fallback',
                decisionTimeMs: Date.now() - startTime
            });
            
            return effectiveAction;
            
        } catch (error) {
            // Log error and use safe fallback
            await this.logRoutingDecision(organizationId, receptionistConfigId, callContext, {
                action: { actionType: 'ai_receptionist', actionConfig: {} },
                reason: 'error_fallback',
                error: error.message,
                decisionTimeMs: Date.now() - startTime
            });
            
            throw error;
        }
    }
}
```

### 2. **ScheduleValidationService** (Conflict Detection)

```javascript
// src/domains/telephony/services/ScheduleValidationService.js
class ScheduleValidationService {
    /**
     * Validate schedule configuration for conflicts
     * @param {string} organizationId 
     * @param {string} receptionistConfigId 
     * @param {Object} scheduleData 
     * @returns {Object} - { isValid, conflicts, warnings }
     */
    async validateSchedule(organizationId, receptionistConfigId, scheduleData) {
        const conflicts = [];
        const warnings = [];
        
        // 1. Check for time overlap conflicts
        const timeConflicts = await this.detectTimeOverlaps(
            organizationId, receptionistConfigId, scheduleData
        );
        conflicts.push(...timeConflicts);
        
        // 2. Check for priority conflicts
        const priorityWarnings = await this.detectPriorityIssues(
            organizationId, receptionistConfigId, scheduleData
        );
        warnings.push(...priorityWarnings);
        
        // 3. Validate action configurations
        const actionValidation = await this.validateActionConfig(scheduleData.actionConfig);
        if (!actionValidation.isValid) {
            conflicts.push(...actionValidation.errors);
        }
        
        return {
            isValid: conflicts.length === 0,
            conflicts,
            warnings,
            recommendations: this.generateRecommendations(conflicts, warnings)
        };
    }
}
```

### 3. **ActionExecutionService** (TwiML Generation)

```javascript
// src/domains/telephony/services/ActionExecutionService.js
class ActionExecutionService {
    /**
     * Execute routing action and generate appropriate TwiML
     * @param {Object} action - { actionType, actionConfig }
     * @param {Object} callContext 
     * @param {string} organizationId 
     * @returns {string} - TwiML response
     */
    async executeAction(action, callContext, organizationId) {
        const { actionType, actionConfig } = action;
        
        switch (actionType) {
            case 'ai_receptionist':
                return await this.generateAIReceptionistTwiML(actionConfig, callContext, organizationId);
                
            case 'direct_transfer':
                return await this.generateDirectTransferTwiML(actionConfig, callContext);
                
            case 'voicemail':
                return await this.generateVoicemailTwiML(actionConfig, callContext, organizationId);
                
            case 'message_hangup':
                return this.generateMessageHangupTwiML(actionConfig);
                
            case 'message_transfer':
                return await this.generateMessageTransferTwiML(actionConfig, callContext);
                
            case 'ring_forward':
                return await this.generateRingForwardTwiML(actionConfig, callContext);
                
            case 'queue_hold':
                return this.generateQueueHoldTwiML(actionConfig);
                
            case 'conditional':
                return await this.executeConditionalAction(actionConfig, callContext, organizationId);
                
            default:
                throw new Error(`Unknown action type: ${actionType}`);
        }
    }
}
```

## Integration Points

### 1. **Receptionist Creation Flow Enhancement**

Modify [`ReceptionistService.createReceptionist()`](src/domains/telephony/services/ReceptionistService.js:145) to include schedule setup:

```javascript
// Enhanced createReceptionist method
async createReceptionist(data) {
    // ... existing creation logic ...
    
    // 4. Setup default time-based routing schedule
    const defaultScheduleData = {
        organization_id: organizationId,
        receptionist_config_id: config.id,
        schedule_name: 'Business Hours',
        priority: 5,
        periods: [
            {
                days_of_week: [1,2,3,4,5], // Mon-Fri
                start_time: '09:00:00',
                end_time: '17:00:00',
                action_type: 'ai_receptionist',
                action_config: {
                    prompt_variation: 'business_hours',
                    transfer_enabled: true
                }
            }
        ]
    };
    
    const scheduleResult = await this.timeBasedRoutingService.createSchedule(defaultScheduleData);
    
    return {
        success: true,
        agent,
        config,
        prompt: finalPrompt,
        defaultSchedule: scheduleResult
    };
}
```

### 2. **Incoming Call Routing Enhancement**

Modify [`/incoming`](src/domains/agents/services/ai-agents.js:566) webhook to check time-based routing:

```javascript
// Enhanced incoming call handler
router.post('/incoming', express.urlencoded({ extended: false }), async (req, res) => {
    try {
        const calledNumber = req.body.To;
        const callerId = req.body.From;
        const twilioCallSid = req.body.CallSid;
        
        // ... organization_id determination logic ...
        
        // NEW: Check time-based routing BEFORE creating Ultravox call
        const routingDecision = await timeBasedRoutingService.determineRoutingAction(
            organization_id,
            receptionistConfig.id,
            {
                callerNumber: callerId,
                calledNumber: calledNumber,
                callSid: twilioCallSid,
                timestamp: new Date()
            }
        );
        
        // Execute the routing decision
        const twimlResponse = await actionExecutionService.executeAction(
            routingDecision,
            { callerId, calledNumber, twilioCallSid },
            organization_id
        );
        
        res.type('text/xml').send(twimlResponse);
        
    } catch (error) {
        // ... error handling ...
    }
});
```

## Action Type Configurations

### 1. **AI Receptionist Action**
```json
{
    "actionType": "ai_receptionist",
    "actionConfig": {
        "prompt_variation": "business_hours|after_hours|lunch_break",
        "voice_override": "voice_id_uuid", // Optional voice override
        "model_override": "model_name", // Optional model override
        "tools_enabled": ["transfer", "voicemail", "schedule"],
        "transfer_enabled": true,
        "voicemail_enabled": true,
        "emergency_bypass": true,
        "custom_greeting": "Good morning! Thanks for calling...",
        "context_injection": {
            "business_status": "We're open until 5 PM today",
            "special_offers": "Ask about our January promotion"
        }
    }
}
```

### 2. **Direct Transfer Action**
```json
{
    "actionType": "direct_transfer",
    "actionConfig": {
        "transfer_type": "warm|cold|screened",
        "primary_number": "+15551234567",
        "backup_numbers": ["+15551234568", "+15551234569"],
        "ring_timeout": 30,
        "screening_message": "Call from AI receptionist system",
        "caller_id_override": "+15551234567",
        "pre_transfer_message": "Please hold while I connect you",
        "failure_action": {
            "actionType": "voicemail",
            "actionConfig": {}
        }
    }
}
```

### 3. **Ring Forward Action**
```json
{
    "actionType": "ring_forward",
    "actionConfig": {
        "ring_strategy": "simultaneous|sequential|round_robin",
        "numbers": [
            {
                "number": "+15551234567",
                "priority": 1,
                "timeout": 20,
                "label": "Owner Mobile"
            },
            {
                "number": "+15551234568", 
                "priority": 2,
                "timeout": 15,
                "label": "Office Manager"
            }
        ],
        "max_ring_time": 60,
        "caller_id_passthrough": true,
        "failure_action": {
            "actionType": "voicemail",
            "actionConfig": {}
        }
    }
}
```

### 4. **Custom Message Action**
```json
{
    "actionType": "message_hangup",
    "actionConfig": {
        "message_type": "text|audio_url|tts",
        "message_content": "We're currently closed. Please call back during business hours or leave a voicemail.",
        "voice": "alice|polly|custom_voice_id",
        "language": "en-US",
        "audio_url": "https://example.com/custom-message.mp3",
        "repeat_count": 1,
        "pause_before_hangup": 2
    }
}
```

## API Design

### 1. **Schedule Management Endpoints**

```javascript
// GET /api/v1/telephony/receptionists/:receptionistId/schedules
// List all schedules for a receptionist
router.get('/:receptionistId/schedules', authenticateToken, async (req, res) => {
    const { organizationId } = req.query;
    const { receptionistId } = req.params;
    
    // Validate access
    const hasAccess = await RBACService.hasOrganizationPermission(
        req.user.id, organizationId, 'receptionist.view'
    );
    
    const schedules = await timeBasedRoutingService.getReceptionistSchedules(
        organizationId, receptionistId
    );
    
    res.json({ schedules });
});

// POST /api/v1/telephony/receptionists/:receptionistId/schedules
// Create new schedule for receptionist
router.post('/:receptionistId/schedules', authenticateToken, async (req, res) => {
    const { organizationId } = req.query;
    const { receptionistId } = req.params;
    const scheduleData = req.body;
    
    // Validate access
    const hasAccess = await RBACService.hasOrganizationPermission(
        req.user.id, organizationId, 'receptionist.update'
    );
    
    // Validate schedule configuration
    const validation = await scheduleValidationService.validateSchedule(
        organizationId, receptionistId, scheduleData
    );
    
    if (!validation.isValid) {
        return res.status(400).json({ 
            error: 'Invalid schedule configuration',
            conflicts: validation.conflicts,
            warnings: validation.warnings
        });
    }
    
    const schedule = await timeBasedRoutingService.createSchedule(
        organizationId, receptionistId, scheduleData, req.user.id
    );
    
    res.status(201).json({ schedule });
});

// PUT /api/v1/telephony/receptionists/:receptionistId/schedules/:scheduleId
// Update existing schedule
router.put('/:receptionistId/schedules/:scheduleId', authenticateToken, async (req, res) => {
    // ... similar validation and update logic
});

// DELETE /api/v1/telephony/receptionists/:receptionistId/schedules/:scheduleId
// Delete schedule
router.delete('/:receptionistId/schedules/:scheduleId', authenticateToken, async (req, res) => {
    // ... validation and deletion logic
});
```

### 2. **Schedule Templates**

```javascript
// GET /api/v1/telephony/schedule-templates
// Get available schedule templates for organization
router.get('/schedule-templates', authenticateToken, async (req, res) => {
    const { organizationId } = req.query;
    
    const templates = await scheduleTemplateService.getAvailableTemplates(organizationId);
    res.json({ templates });
});

// POST /api/v1/telephony/schedule-templates
// Create custom template for organization
router.post('/schedule-templates', authenticateToken, async (req, res) => {
    // ... template creation logic
});
```

### 3. **Preview and Testing**

```javascript
// POST /api/v1/telephony/receptionists/:receptionistId/schedules/preview
// Preview routing decision for specific time
router.post('/:receptionistId/schedules/preview', authenticateToken, async (req, res) => {
    const { organizationId } = req.query;
    const { receptionistId } = req.params;
    const { testDateTime, callerNumber } = req.body;
    
    const previewResult = await timeBasedRoutingService.previewRoutingDecision(
        organizationId, 
        receptionistId,
        {
            timestamp: new Date(testDateTime),
            callerNumber: callerNumber || '+15551234567'
        }
    );
    
    res.json({ preview: previewResult });
});
```

## System Templates

### Pre-built Schedule Templates

1. **Business Hours Only**
   - Monday-Friday 9 AM - 5 PM: AI Receptionist
   - All other times: Voicemail

2. **24/7 Service**
   - Monday-Sunday 24 hours: AI Receptionist
   - Backup: Transfer to emergency line

3. **Extended Hours**
   - Monday-Friday 8 AM - 8 PM: AI Receptionist
   - Saturday 9 AM - 2 PM: AI Receptionist  
   - All other times: After-hours message + voicemail

4. **Professional Services**
   - Monday-Friday 9 AM - 12 PM: AI Receptionist
   - Monday-Friday 12 PM - 1 PM: Lunch message + voicemail
   - Monday-Friday 1 PM - 5 PM: AI Receptionist
   - All other times: After-hours voicemail

5. **Healthcare/Emergency**
   - Monday-Friday 8 AM - 6 PM: AI Receptionist
   - All other times: Emergency line transfer
   - Emergency keywords: Immediate transfer override

## Performance Optimization

### 1. **Caching Strategy**
- **Schedule Cache**: Cache active schedules per receptionist for 5 minutes
- **Decision Cache**: Cache routing decisions for identical call patterns (1 minute)
- **Template Cache**: Cache system templates for 1 hour
- **Exception Cache**: Cache holiday/exception dates for 24 hours

### 2. **Database Optimization**
```sql
-- Performance indexes
CREATE INDEX idx_receptionist_schedules_lookup ON receptionist_schedules(organization_id, receptionist_config_id, is_active);
CREATE INDEX idx_schedule_periods_time_lookup ON schedule_time_periods(schedule_id, days_of_week, start_time, end_time);
CREATE INDEX idx_schedule_exceptions_date_lookup ON schedule_exceptions(organization_id, exception_date, is_active);
CREATE INDEX idx_routing_decisions_analytics ON routing_decision_log(organization_id, decision_timestamp, action_taken);

-- Performance function for fast timezone conversion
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
        (input_timestamp AT TIME ZONE business_timezone)::DATE as local_date
    INTO result;
    
    RETURN result;
END;
$$ LANGUAGE plpgsql IMMUTABLE;
```

### 3. **Real-time Decision Function**
```sql
-- High-performance routing decision function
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
    SELECT * INTO business_time 
    FROM convert_to_business_time(p_call_timestamp, business_tz);
    
    -- Check exceptions first (highest priority)
    SELECT 
        jsonb_build_object(
            'actionType', action_type,
            'actionConfig', action_config,
            'source', 'exception',
            'exceptionId', id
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
    
    -- Check regular schedules
    SELECT 
        jsonb_build_object(
            'actionType', stp.action_type,
            'actionConfig', stp.action_config,
            'source', 'schedule',
            'scheduleId', rs.id,
            'periodId', stp.id
        ) INTO schedule_action
    FROM receptionist_schedules rs
    JOIN schedule_time_periods stp ON stp.schedule_id = rs.id
    WHERE rs.organization_id = p_organization_id
    AND rs.receptionist_config_id = p_receptionist_config_id
    AND rs.is_active = true
    AND business_time.day_of_week = ANY(stp.days_of_week)
    AND (
        (stp.start_time <= stp.end_time AND business_time.local_time BETWEEN stp.start_time AND stp.end_time)
        OR (stp.start_time > stp.end_time AND (business_time.local_time >= stp.start_time OR business_time.local_time <= stp.end_time))
    )
    AND (stp.effective_start_date IS NULL OR business_time.local_date >= stp.effective_start_date)
    AND (stp.effective_end_date IS NULL OR business_time.local_date <= stp.effective_end_date)
    AND (stp.excluded_dates IS NULL OR business_time.local_date != ALL(stp.excluded_dates))
    ORDER BY rs.priority ASC, rs.created_at ASC
    LIMIT 1;
    
    IF schedule_action IS NOT NULL THEN
        RETURN schedule_action;
    END IF;
    
    -- Fallback to default action
    SELECT 
        jsonb_build_object(
            'actionType', 'ai_receptionist',
            'actionConfig', jsonb_build_object(),
            'source', 'default'
        ) INTO default_action;
    
    RETURN default_action;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

## Migration Strategy

### Phase 1: Schema Migration
```sql
-- 034_create_time_based_routing_system.sql
-- Create new tables while preserving existing business_hours
-- Migrate existing business_hours to new schedule format
-- Add backward compatibility views
```

### Phase 2: Data Migration
```sql
-- Function to migrate existing business hours to new format
CREATE OR REPLACE FUNCTION migrate_existing_business_hours() 
RETURNS TABLE(migrated_count INTEGER) AS $$
DECLARE
    config_record RECORD;
    schedule_id UUID;
    migrated INTEGER := 0;
BEGIN
    FOR config_record IN 
        SELECT id, organization_id, business_hours, after_hours_action, timezone
        FROM receptionist_configs 
        WHERE business_hours IS NOT NULL AND business_hours != '{}'
    LOOP
        -- Create default "Business Hours" schedule
        INSERT INTO receptionist_schedules (
            organization_id, receptionist_config_id, schedule_name, 
            priority, is_active
        ) VALUES (
            config_record.organization_id, config_record.id, 'Business Hours',
            5, true
        ) RETURNING id INTO schedule_id;
        
        -- Migrate each day's hours to time periods
        -- ... migration logic for each day ...
        
        migrated := migrated + 1;
    END LOOP;
    
    RETURN QUERY SELECT migrated;
END;
$$ LANGUAGE plpgsql;
```

## Frontend Integration

### 1. **Schedule Management Component**
The frontend will have a sophisticated schedule builder integrated into the receptionist creation/editing flow:

```javascript
// ReceptionistScheduleBuilder.jsx
const ScheduleBuilder = ({ receptionistId, organizationId, onScheduleChange }) => {
    const [schedules, setSchedules] = useState([]);
    const [templates, setTemplates] = useState([]);
    
    // Load existing schedules and templates
    useEffect(() => {
        loadSchedules();
        loadTemplates();
    }, [receptionistId]);
    
    const handleAddSchedule = (templateId = null) => {
        // Add new schedule or from template
    };
    
    const handlePreviewSchedule = (scheduleData, testDateTime) => {
        // Preview routing decision for specific time
    };
    
    return (
        <div className="schedule-builder">
            <ScheduleTemplateSelector templates={templates} onSelect={handleAddSchedule} />
            <ScheduleList schedules={schedules} onEdit={handleEditSchedule} />
            <SchedulePreview onPreview={handlePreviewSchedule} />
            <ConflictValidator schedules={schedules} />
        </div>
    );
};
```

### 2. **Integration with Receptionist Creation**
```javascript
// Enhanced ReceptionistCreationForm.jsx
const ReceptionistCreationForm = () => {
    const [formData, setFormData] = useState({
        // ... existing fields ...
        schedules: [
            // Default business hours schedule
            {
                name: 'Business Hours',
                periods: [{
                    days: [1,2,3,4,5],
                    startTime: '09:00',
                    endTime: '17:00',
                    action: 'ai_receptionist'
                }]
            }
        ]
    });
    
    // Submit includes schedule data
    const handleSubmit = async () => {
        const response = await createReceptionist({
            ...formData,
            schedules: formData.schedules
        });
    };
};
```

## Testing Framework

### 1. **Time-based Test Scenarios**
```javascript
// tests/time-based-routing-test.js
describe('Time-based Routing System', () => {
    describe('Schedule Matching', () => {
        test('should route to AI receptionist during business hours', async () => {
            const testTime = new Date('2025-01-15T14:30:00-05:00'); // Wednesday 2:30 PM EST
            const action = await timeBasedRoutingService.determineRoutingAction(
                orgId, receptionistId, { timestamp: testTime }
            );
            expect(action.actionType).toBe('ai_receptionist');
        });
        
        test('should route to voicemail after hours', async () => {
            const testTime = new Date('2025-01-15T19:30:00-05:00'); // Wednesday 7:30 PM EST
            const action = await timeBasedRoutingService.determineRoutingAction(
                orgId, receptionistId, { timestamp: testTime }
            );
            expect(action.actionType).toBe('voicemail');
        });
        
        test('should handle timezone conversions correctly', async () => {
            // Test various timezone scenarios
        });
        
        test('should prioritize exception dates over regular schedules', async () => {
            // Test holiday override functionality
        });
    });
});
```

This architecture provides:

✅ **Organization & Receptionist Scoping**: Every table includes `organization_id` and links to `receptionist_config_id`
✅ **Integration with Existing Systems**: Builds on current voicemail, transfer, and AI infrastructure  
✅ **Flexible Action Types**: Supports all requested routing scenarios
✅ **Conflict Resolution**: Priority-based system with validation
✅ **Performance Optimization**: Cached decisions with database functions
✅ **Easy Frontend Integration**: RESTful API that fits existing patterns
✅ **Migration Path**: Preserves existing business hours while adding advanced features

Would you like me to proceed with documenting the complete implementation plan, or would you prefer me to focus on any specific aspect of this architecture?
