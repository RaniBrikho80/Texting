-- =====================================================
-- AI Journeys Feature - Database Schema Migration
-- Created: 2026-01-12
-- Description: Schema for AI-powered SMS journeys with
--              intent-based messaging and dynamic responses
-- =====================================================

-- =====================================================
-- 1. AI JOURNEYS TABLE
-- Main table for AI-powered conversation journeys
-- =====================================================
CREATE TABLE IF NOT EXISTS sms_ai_journeys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Journey Configuration
    name TEXT NOT NULL,
    description TEXT,
    goal TEXT NOT NULL,
    industry TEXT,
    
    -- Brand Voice Settings
    brand_voice TEXT NOT NULL DEFAULT 'professional' CHECK (brand_voice IN ('professional', 'friendly', 'casual', 'formal', 'empathetic')),
    brand_name TEXT,
    custom_instructions TEXT,
    
    -- Status & Lifecycle
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'active', 'paused', 'completed', 'rejected', 'archived')),
    approval_status_reason TEXT,
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMP WITH TIME ZONE,
    rejected_by UUID REFERENCES users(id) ON DELETE SET NULL,
    rejected_at TIMESTAMP WITH TIME ZONE,
    rejection_reason TEXT,
    
    -- Messaging Configuration
    messaging_service_sid TEXT,
    max_messages_per_conversation INTEGER NOT NULL DEFAULT 10,
    response_timeout_hours INTEGER NOT NULL DEFAULT 24,
    
    -- Metrics (denormalized for fast queries)
    total_enrollments INTEGER NOT NULL DEFAULT 0,
    active_enrollments INTEGER NOT NULL DEFAULT 0,
    total_messages_sent INTEGER NOT NULL DEFAULT 0,
    total_responses_received INTEGER NOT NULL DEFAULT 0,
    total_conversions INTEGER NOT NULL DEFAULT 0,
    
    -- Audit
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for journeys
CREATE INDEX idx_sms_ai_journeys_org_status ON sms_ai_journeys(organization_id, status);
CREATE INDEX idx_sms_ai_journeys_approval ON sms_ai_journeys(status) 
WHERE status = 'pending_approval';
CREATE INDEX idx_sms_ai_journeys_active ON sms_ai_journeys(organization_id) 
WHERE status = 'active';

-- =====================================================
-- 2. AI JOURNEY STEPS TABLE
-- Intent-based steps within a journey
-- =====================================================
CREATE TABLE IF NOT EXISTS sms_ai_journey_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journey_id UUID NOT NULL REFERENCES sms_ai_journeys(id) ON DELETE CASCADE,
    step_order INTEGER NOT NULL,
    
    -- Intent Configuration
    intent TEXT NOT NULL CHECK (intent IN (
        'initial_outreach',
        'follow_up', 
        'value_proposition',
        'schedule_call',
        'answer_questions',
        'urgency',
        'social_proof',
        'final_attempt'
    )),
    intent_description TEXT,
    
    -- Timing Configuration
    delay_minutes INTEGER NOT NULL DEFAULT 0,
    delay_hours INTEGER NOT NULL DEFAULT 0,
    delay_days INTEGER NOT NULL DEFAULT 0,
    
    -- Conditional Logic
    trigger_condition TEXT DEFAULT 'always' CHECK (trigger_condition IN (
        'always',
        'no_reply',
        'positive_reply',
        'negative_reply',
        'question_reply'
    )),
    skip_if_replied BOOLEAN NOT NULL DEFAULT FALSE,
    
    -- AI Generation Settings
    temperature NUMERIC(2,1) DEFAULT 0.7 CHECK (temperature >= 0 AND temperature <= 2),
    max_tokens INTEGER DEFAULT 200,
    
    -- Sample/Preview (cached for display)
    sample_message TEXT,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(journey_id, step_order)
);

-- Indexes for steps
CREATE INDEX idx_sms_ai_journey_steps_journey ON sms_ai_journey_steps(journey_id, step_order);
CREATE INDEX idx_sms_ai_journey_steps_intent ON sms_ai_journey_steps(intent);

-- =====================================================
-- 3. AI JOURNEY ENROLLMENTS TABLE
-- Tracks leads enrolled in AI journeys
-- =====================================================
CREATE TABLE IF NOT EXISTS sms_ai_journey_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journey_id UUID NOT NULL REFERENCES sms_ai_journeys(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES texting_conversations(id) ON DELETE CASCADE,
    lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
    
    -- Current State
    current_step_id UUID REFERENCES sms_ai_journey_steps(id) ON DELETE SET NULL,
    messages_sent INTEGER NOT NULL DEFAULT 0,
    messages_received INTEGER NOT NULL DEFAULT 0,
    
    -- Lead Classification (from AI analysis)
    lead_classification TEXT CHECK (lead_classification IN ('POSITIVE', 'NEGATIVE', 'STOP', 'QUESTION', 'BOOKING', 'NEUTRAL')),
    classification_confidence NUMERIC(3,2),
    last_classification_at TIMESTAMP WITH TIME ZONE,
    
    -- Scheduling
    next_step_id UUID REFERENCES sms_ai_journey_steps(id) ON DELETE SET NULL,
    next_fire_at TIMESTAMP WITH TIME ZONE,
    
    -- Status
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'paused', 'completed', 'converted', 'stopped', 'failed')),
    stop_reason TEXT CHECK (stop_reason IN ('user_replied_stop', 'dnc_added', 'journey_paused', 'completed_sequence', 'converted', 'max_messages_reached', 'timeout', 'error')),
    
    -- Conversion Tracking
    converted_at TIMESTAMP WITH TIME ZONE,
    conversion_type TEXT,
    
    enrolled_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(journey_id, conversation_id)
);

-- Indexes for enrollment processing
CREATE INDEX idx_sms_ai_journey_enrollments_fire ON sms_ai_journey_enrollments(next_fire_at)
WHERE status = 'active' AND next_fire_at IS NOT NULL;

CREATE INDEX idx_sms_ai_journey_enrollments_journey ON sms_ai_journey_enrollments(journey_id, status);
CREATE INDEX idx_sms_ai_journey_enrollments_conversation ON sms_ai_journey_enrollments(conversation_id);
CREATE INDEX idx_sms_ai_journey_enrollments_lead ON sms_ai_journey_enrollments(lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX idx_sms_ai_journey_enrollments_active ON sms_ai_journey_enrollments(journey_id) WHERE status = 'active';

-- =====================================================
-- 4. AI MESSAGE GENERATIONS TABLE
-- Tracks AI-generated messages for analytics & cost tracking
-- =====================================================
CREATE TABLE IF NOT EXISTS sms_ai_generations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    journey_id UUID REFERENCES sms_ai_journeys(id) ON DELETE SET NULL,
    step_id UUID REFERENCES sms_ai_journey_steps(id) ON DELETE SET NULL,
    enrollment_id UUID REFERENCES sms_ai_journey_enrollments(id) ON DELETE SET NULL,
    message_id UUID REFERENCES texting_messages(id) ON DELETE SET NULL,
    
    -- Generation Details
    intent TEXT NOT NULL,
    brand_voice TEXT,
    generated_message TEXT NOT NULL,
    
    -- Lead Context (snapshot at generation time)
    lead_context JSONB DEFAULT '{}'::jsonb,
    conversation_history JSONB DEFAULT '[]'::jsonb,
    
    -- AI Model & Cost Tracking
    model TEXT NOT NULL,
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    total_tokens INTEGER,
    generation_time_ms INTEGER,
    
    -- Quality Metrics
    message_length INTEGER,
    was_sent BOOLEAN NOT NULL DEFAULT FALSE,
    was_delivered BOOLEAN,
    got_response BOOLEAN,
    response_classification TEXT,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for generations
CREATE INDEX idx_sms_ai_generations_org ON sms_ai_generations(organization_id, created_at DESC);
CREATE INDEX idx_sms_ai_generations_journey ON sms_ai_generations(journey_id, created_at DESC);
CREATE INDEX idx_sms_ai_generations_analytics ON sms_ai_generations(organization_id, was_sent, got_response, created_at);

-- =====================================================
-- 5. AI JOURNEY TEMPLATES TABLE (Optional)
-- Pre-built journey templates for quick setup
-- =====================================================
CREATE TABLE IF NOT EXISTS sms_ai_journey_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Template Info
    name TEXT NOT NULL,
    description TEXT,
    industry TEXT NOT NULL,
    goal_template TEXT NOT NULL,
    
    -- Default Configuration
    default_brand_voice TEXT NOT NULL DEFAULT 'professional',
    default_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
    
    -- Metadata
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    usage_count INTEGER NOT NULL DEFAULT 0,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for templates
CREATE INDEX idx_sms_ai_journey_templates_industry ON sms_ai_journey_templates(industry, is_active);

-- =====================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- Multi-tenant security
-- =====================================================

-- Enable RLS on all AI journey tables
ALTER TABLE sms_ai_journeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_ai_journey_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_ai_journey_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_ai_generations ENABLE ROW LEVEL SECURITY;

-- Journeys RLS
CREATE POLICY sms_ai_journeys_org_policy ON sms_ai_journeys
    FOR ALL
    USING (organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid);

CREATE POLICY sms_ai_journeys_service_role ON sms_ai_journeys
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Steps RLS (via parent journey)
CREATE POLICY sms_ai_journey_steps_org_policy ON sms_ai_journey_steps
    FOR ALL
    USING (
        journey_id IN (
            SELECT id FROM sms_ai_journeys 
            WHERE organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid
        )
    );

CREATE POLICY sms_ai_journey_steps_service_role ON sms_ai_journey_steps
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Enrollments RLS (via parent journey)
CREATE POLICY sms_ai_journey_enrollments_org_policy ON sms_ai_journey_enrollments
    FOR ALL
    USING (
        journey_id IN (
            SELECT id FROM sms_ai_journeys 
            WHERE organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid
        )
    );

CREATE POLICY sms_ai_journey_enrollments_service_role ON sms_ai_journey_enrollments
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- Generations RLS
CREATE POLICY sms_ai_generations_org_policy ON sms_ai_generations
    FOR ALL
    USING (organization_id = (current_setting('request.jwt.claims', true)::json->>'organization_id')::uuid);

CREATE POLICY sms_ai_generations_service_role ON sms_ai_generations
    FOR ALL
    USING (current_setting('request.jwt.claims', true)::json->>'role' = 'service_role');

-- =====================================================
-- 7. UPDATED_AT TRIGGERS
-- Automatic timestamp updates
-- =====================================================

CREATE TRIGGER update_sms_ai_journeys_updated_at BEFORE UPDATE ON sms_ai_journeys
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sms_ai_journey_steps_updated_at BEFORE UPDATE ON sms_ai_journey_steps
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sms_ai_journey_templates_updated_at BEFORE UPDATE ON sms_ai_journey_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- 8. INITIAL JOURNEY TEMPLATES
-- Pre-built templates for common use cases
-- =====================================================

INSERT INTO sms_ai_journey_templates (name, description, industry, goal_template, default_brand_voice, default_steps) VALUES
(
    'Sales Lead Nurture',
    'Convert warm leads into booked appointments through personalized AI conversations',
    'general',
    'Convert warm leads into scheduled appointments through personalized, value-driven conversations',
    'professional',
    '[
        {"intent": "initial_outreach", "delay_days": 0, "description": "Introduce yourself and ask an engaging question"},
        {"intent": "value_proposition", "delay_days": 1, "trigger_condition": "no_reply", "description": "Share a key benefit"},
        {"intent": "social_proof", "delay_days": 2, "trigger_condition": "no_reply", "description": "Share a relevant success story"},
        {"intent": "schedule_call", "delay_days": 3, "trigger_condition": "no_reply", "description": "Offer to schedule a call"},
        {"intent": "final_attempt", "delay_days": 5, "trigger_condition": "no_reply", "description": "Final respectful outreach"}
    ]'::jsonb
),
(
    'Insurance Quote Follow-up',
    'Follow up with insurance quote requests and guide them to policy completion',
    'insurance',
    'Help insurance leads complete their quote and understand their coverage options',
    'empathetic',
    '[
        {"intent": "initial_outreach", "delay_days": 0, "description": "Thank them for quote request, offer to answer questions"},
        {"intent": "value_proposition", "delay_days": 1, "trigger_condition": "no_reply", "description": "Highlight coverage benefits"},
        {"intent": "answer_questions", "delay_days": 2, "trigger_condition": "no_reply", "description": "Address common concerns"},
        {"intent": "urgency", "delay_days": 4, "trigger_condition": "no_reply", "description": "Mention time-sensitive aspect"},
        {"intent": "final_attempt", "delay_days": 7, "trigger_condition": "no_reply", "description": "Final follow-up"}
    ]'::jsonb
),
(
    'Mortgage Rate Check-in',
    'Engage mortgage leads with personalized rate information and scheduling',
    'mortgage',
    'Help mortgage leads understand their rate options and schedule a consultation',
    'friendly',
    '[
        {"intent": "initial_outreach", "delay_days": 0, "description": "Introduce yourself and ask about their timeline"},
        {"intent": "value_proposition", "delay_hours": 24, "trigger_condition": "no_reply", "description": "Share current rate opportunities"},
        {"intent": "answer_questions", "delay_days": 2, "trigger_condition": "no_reply", "description": "Address common mortgage questions"},
        {"intent": "schedule_call", "delay_days": 3, "trigger_condition": "no_reply", "description": "Offer to discuss options"},
        {"intent": "final_attempt", "delay_days": 5, "trigger_condition": "no_reply", "description": "Final respectful outreach"}
    ]'::jsonb
),
(
    'Solar Consultation Booking',
    'Guide solar leads through the consultation booking process',
    'solar',
    'Help homeowners understand solar benefits and book a free consultation',
    'friendly',
    '[
        {"intent": "initial_outreach", "delay_days": 0, "description": "Thank them for interest, ask about their energy situation"},
        {"intent": "value_proposition", "delay_days": 1, "trigger_condition": "no_reply", "description": "Share savings potential"},
        {"intent": "social_proof", "delay_days": 2, "trigger_condition": "no_reply", "description": "Share neighbor success story"},
        {"intent": "urgency", "delay_days": 3, "trigger_condition": "no_reply", "description": "Mention incentive deadlines"},
        {"intent": "schedule_call", "delay_days": 5, "trigger_condition": "no_reply", "description": "Offer free home assessment"}
    ]'::jsonb
);

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

COMMENT ON TABLE sms_ai_journeys IS 'AI-powered SMS conversation journeys with intent-based messaging';
COMMENT ON TABLE sms_ai_journey_steps IS 'Individual steps in AI journeys with intent configuration';
COMMENT ON TABLE sms_ai_journey_enrollments IS 'Tracks leads enrolled in AI journeys with state management';
COMMENT ON TABLE sms_ai_generations IS 'AI message generation tracking for analytics and cost management';
COMMENT ON TABLE sms_ai_journey_templates IS 'Pre-built journey templates for quick setup';
