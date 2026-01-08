-- Migration: Unified Appointments System
-- Purpose: Create appointments table for calendar-synced appointments and availability rules
-- Date: 2026-01-08
-- 
-- This system handles:
-- 1. Inbound receptionist appointments (caller books during call)
-- 2. Outbound AI callback scheduling (AI schedules follow-up during call)
-- 3. Manual calendar entries (staff creates reminders)
--
-- IMPORTANT: This is SEPARATE from ai_scheduler which handles automated outbound call triggers.
-- Appointments sync to external calendars; ai_scheduler triggers the AI to make calls.

-- ============================================
-- TABLE: appointments
-- Unified table for all calendar-facing commitments
-- ============================================
CREATE TABLE IF NOT EXISTS appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Source tracking: where did this appointment come from?
    source VARCHAR(50) NOT NULL CHECK (source IN ('inbound_receptionist', 'outbound_ai_callback', 'manual')),
    
    -- Fulfillment mode: how should this appointment be handled?
    -- ai_auto_call: scheduler-processor will trigger an AI call at this time
    -- human_manual: just a calendar reminder, human calls manually
    -- human_live_transfer: AI calls, confirms lead is there, warm transfers to human
    fulfillment_mode VARCHAR(50) NOT NULL DEFAULT 'human_manual' CHECK (fulfillment_mode IN ('ai_auto_call', 'human_manual', 'human_live_transfer')),
    
    -- Link to ai_scheduler when fulfillment_mode = 'ai_auto_call'
    ai_scheduler_id UUID REFERENCES ai_scheduler(scheduler_id) ON DELETE SET NULL,
    
    -- Link to receptionist config if booked via receptionist
    receptionist_config_id UUID REFERENCES receptionist_configs(id) ON DELETE SET NULL,
    
    -- Link to campaign if booked via outbound campaign call
    campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
    
    -- Call context (for appointments created during a call)
    -- Note: calls.id is BIGINT, not UUID
    source_call_id BIGINT REFERENCES calls(id) ON DELETE SET NULL,
    
    -- Appointment details
    appointment_datetime TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER DEFAULT 30,
    timezone VARCHAR(100) DEFAULT 'America/New_York',
    
    -- Contact information (who is the appointment with?)
    contact_name VARCHAR(255) NOT NULL,
    contact_phone VARCHAR(50),
    contact_email VARCHAR(255),
    
    -- Purpose and notes
    purpose TEXT,
    notes TEXT,
    
    -- For human_live_transfer mode: who to transfer to
    transfer_to_name VARCHAR(255),
    transfer_to_phone VARCHAR(50),
    
    -- Status tracking
    status VARCHAR(50) DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled', 'no_show', 'rescheduled')),
    
    -- External calendar sync tracking
    external_calendar_event_id VARCHAR(255),
    -- Note: calendar_integrations.id is INTEGER, not UUID
    calendar_integration_id INTEGER REFERENCES calendar_integrations(id) ON DELETE SET NULL,
    calendar_sync_status VARCHAR(50) DEFAULT 'pending' CHECK (calendar_sync_status IN ('pending', 'synced', 'failed', 'not_configured')),
    calendar_sync_error TEXT,
    last_synced_at TIMESTAMPTZ,
    
    -- Confirmation tracking
    confirmation_sent BOOLEAN DEFAULT false,
    confirmation_sent_at TIMESTAMPTZ,
    confirmation_method VARCHAR(50) CHECK (confirmation_method IN ('sms', 'email', 'both')),
    
    -- Reminder tracking
    reminder_sent BOOLEAN DEFAULT false,
    reminder_sent_at TIMESTAMPTZ,
    
    -- Metadata
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_appointments_org_id ON appointments(organization_id);
CREATE INDEX IF NOT EXISTS idx_appointments_datetime ON appointments(appointment_datetime);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);
CREATE INDEX IF NOT EXISTS idx_appointments_source ON appointments(source);
CREATE INDEX IF NOT EXISTS idx_appointments_receptionist ON appointments(receptionist_config_id);
CREATE INDEX IF NOT EXISTS idx_appointments_campaign ON appointments(campaign_id);
CREATE INDEX IF NOT EXISTS idx_appointments_ai_scheduler ON appointments(ai_scheduler_id);
CREATE INDEX IF NOT EXISTS idx_appointments_org_datetime ON appointments(organization_id, appointment_datetime);

-- ============================================
-- TABLE: receptionist_availability_rules
-- Define when appointments can be booked per receptionist
-- ============================================
CREATE TABLE IF NOT EXISTS receptionist_availability_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    
    -- Rule type
    rule_type VARCHAR(50) NOT NULL DEFAULT 'weekly' CHECK (rule_type IN ('weekly', 'specific_date', 'blocked_date')),
    
    -- For weekly rules: which days and times
    day_of_week INTEGER CHECK (day_of_week >= 0 AND day_of_week <= 6), -- 0 = Sunday, 6 = Saturday
    start_time TIME,
    end_time TIME,
    
    -- For specific_date or blocked_date rules
    specific_date DATE,
    
    -- Booking configuration
    slot_duration_minutes INTEGER DEFAULT 30,
    buffer_between_slots_minutes INTEGER DEFAULT 0,
    max_advance_days INTEGER DEFAULT 30, -- How far in advance can appointments be booked
    min_notice_hours INTEGER DEFAULT 1, -- Minimum hours notice required
    
    -- Timezone for this rule
    timezone VARCHAR(100) DEFAULT 'America/New_York',
    
    -- Is this rule active?
    is_active BOOLEAN DEFAULT true,
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_availability_rules_receptionist ON receptionist_availability_rules(receptionist_config_id);
CREATE INDEX IF NOT EXISTS idx_availability_rules_org ON receptionist_availability_rules(organization_id);
CREATE INDEX IF NOT EXISTS idx_availability_rules_day ON receptionist_availability_rules(day_of_week);

-- ============================================
-- TABLE: appointment_reminders
-- Track scheduled reminders for appointments
-- ============================================
CREATE TABLE IF NOT EXISTS appointment_reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    
    -- Reminder configuration
    reminder_type VARCHAR(50) NOT NULL CHECK (reminder_type IN ('sms', 'email')),
    minutes_before INTEGER NOT NULL DEFAULT 60, -- How many minutes before appointment
    
    -- Status tracking
    scheduled_for TIMESTAMPTZ NOT NULL,
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'cancelled')),
    sent_at TIMESTAMPTZ,
    error_message TEXT,
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index
CREATE INDEX IF NOT EXISTS idx_reminders_appointment ON appointment_reminders(appointment_id);
CREATE INDEX IF NOT EXISTS idx_reminders_scheduled ON appointment_reminders(scheduled_for, status);

-- ============================================
-- Enable RLS (Row Level Security)
-- ============================================
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE receptionist_availability_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_reminders ENABLE ROW LEVEL SECURITY;

-- RLS Policies for appointments
CREATE POLICY appointments_org_isolation ON appointments
    FOR ALL
    USING (organization_id = current_setting('app.current_organization_id', true)::uuid);

-- RLS Policies for availability rules
CREATE POLICY availability_rules_org_isolation ON receptionist_availability_rules
    FOR ALL
    USING (organization_id = current_setting('app.current_organization_id', true)::uuid);

-- RLS Policies for reminders (through appointment relationship)
CREATE POLICY reminders_org_isolation ON appointment_reminders
    FOR ALL
    USING (
        appointment_id IN (
            SELECT id FROM appointments 
            WHERE organization_id = current_setting('app.current_organization_id', true)::uuid
        )
    );

-- ============================================
-- Update trigger for updated_at
-- ============================================
CREATE OR REPLACE FUNCTION update_appointments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER appointments_updated_at_trigger
    BEFORE UPDATE ON appointments
    FOR EACH ROW
    EXECUTE FUNCTION update_appointments_updated_at();

CREATE TRIGGER availability_rules_updated_at_trigger
    BEFORE UPDATE ON receptionist_availability_rules
    FOR EACH ROW
    EXECUTE FUNCTION update_appointments_updated_at();

-- ============================================
-- Comments for documentation
-- ============================================
COMMENT ON TABLE appointments IS 'Unified table for all calendar-synced appointments. Separate from ai_scheduler which handles automated call triggers.';
COMMENT ON COLUMN appointments.source IS 'Where the appointment originated: inbound_receptionist, outbound_ai_callback, or manual entry';
COMMENT ON COLUMN appointments.fulfillment_mode IS 'How to handle: ai_auto_call (triggers AI call), human_manual (calendar reminder only), human_live_transfer (AI calls then transfers)';
COMMENT ON COLUMN appointments.ai_scheduler_id IS 'Link to ai_scheduler entry when fulfillment_mode is ai_auto_call';
COMMENT ON TABLE receptionist_availability_rules IS 'Defines when appointments can be booked per receptionist';
COMMENT ON TABLE appointment_reminders IS 'Tracks scheduled SMS/email reminders for appointments';
