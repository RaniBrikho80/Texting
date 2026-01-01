-- Migration: Prompt Engineer Shift Management System
-- Created: 2026-01-01
-- Purpose: Enable master admins to control which prompt engineers are on shift
--          and receive job assignments/notifications
-- 
-- IMPORTANT: Execute this migration manually in the Supabase SQL Editor
-- as per project requirements (do not use automated migrations)

-- Create the prompt_engineer_shifts table to track on-shift status
CREATE TABLE IF NOT EXISTS prompt_engineer_shifts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    is_on_shift BOOLEAN DEFAULT false,
    shift_started_at TIMESTAMPTZ,
    shift_ended_at TIMESTAMPTZ,
    updated_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id)
);

-- Add index for quick lookups of on-shift engineers
CREATE INDEX IF NOT EXISTS idx_prompt_engineer_shifts_on_shift 
ON prompt_engineer_shifts(is_on_shift) WHERE is_on_shift = true;

-- Create audit log for shift changes
CREATE TABLE IF NOT EXISTS prompt_engineer_shift_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL, -- 'shift_started', 'shift_ended'
    performed_by UUID REFERENCES auth.users(id),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add index for audit queries
CREATE INDEX IF NOT EXISTS idx_prompt_engineer_shift_audit_user 
ON prompt_engineer_shift_audit(user_id, created_at DESC);

-- Enable RLS
ALTER TABLE prompt_engineer_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE prompt_engineer_shift_audit ENABLE ROW LEVEL SECURITY;

-- RLS Policies for prompt_engineer_shifts
-- Master admins can read and update all shift records
CREATE POLICY "Master admins can manage shifts" ON prompt_engineer_shifts
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.system_role = 'master_admin'
        )
    );

-- Prompt engineers can view their own shift status
CREATE POLICY "Prompt engineers can view own shift" ON prompt_engineer_shifts
    FOR SELECT USING (user_id = auth.uid());

-- RLS Policies for prompt_engineer_shift_audit
CREATE POLICY "Master admins can view audit" ON prompt_engineer_shift_audit
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.system_role = 'master_admin'
        )
    );

CREATE POLICY "Users can view own audit" ON prompt_engineer_shift_audit
    FOR SELECT USING (user_id = auth.uid());

-- Add comments for documentation
COMMENT ON TABLE prompt_engineer_shifts IS 'Tracks which prompt engineers are currently on shift to receive job assignments';
COMMENT ON COLUMN prompt_engineer_shifts.is_on_shift IS 'Whether the prompt engineer is currently available for job assignments';
COMMENT ON COLUMN prompt_engineer_shifts.shift_started_at IS 'When the current shift started';
COMMENT ON COLUMN prompt_engineer_shifts.shift_ended_at IS 'When the last shift ended';
COMMENT ON COLUMN prompt_engineer_shifts.updated_by IS 'Master admin who last changed the shift status';

COMMENT ON TABLE prompt_engineer_shift_audit IS 'Audit trail for prompt engineer shift changes';
