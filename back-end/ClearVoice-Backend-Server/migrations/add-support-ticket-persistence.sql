-- Add fields to support_tickets table for ticket persistence and lifecycle management
-- Run this in Supabase SQL Editor

-- Add new columns to support_tickets table
ALTER TABLE support_tickets
ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS closed_by UUID REFERENCES auth.users(id),
ADD COLUMN IF NOT EXISTS closed_by_type VARCHAR(10) CHECK (closed_by_type IN ('user', 'staff')),
ADD COLUMN IF NOT EXISTS closure_reason TEXT,
ADD COLUMN IF NOT EXISTS allow_reopen BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS reopened_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS reopen_prompt_shown BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

-- Add comment for documentation
COMMENT ON COLUMN support_tickets.closed_at IS 'Timestamp when ticket was closed by staff or user';
COMMENT ON COLUMN support_tickets.closed_by IS 'User ID who closed the ticket';
COMMENT ON COLUMN support_tickets.closed_by_type IS 'Whether closed by user or staff';
COMMENT ON COLUMN support_tickets.closure_reason IS 'Optional reason provided when closing ticket';
COMMENT ON COLUMN support_tickets.allow_reopen IS 'Whether user can reopen this ticket (controlled by staff)';
COMMENT ON COLUMN support_tickets.reopened_at IS 'Timestamp when ticket was reopened';
COMMENT ON COLUMN support_tickets.reopen_prompt_shown IS 'Whether reopen/new ticket prompt has been shown to user';
COMMENT ON COLUMN support_tickets.resolved_at IS 'Timestamp when ticket was marked as resolved';

-- Update status column to include new statuses if not already present
-- Valid statuses: open, assigned, ai_handled, closed, resolved
DO $$
BEGIN
    -- No ALTER needed if using varchar, just document valid values
    NULL;
END $$;

-- Create index for faster queries on active tickets
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_active ON support_tickets(user_id, organization_id, status) 
WHERE status IN ('open', 'assigned', 'ai_handled');

-- Create index for closed tickets
CREATE INDEX IF NOT EXISTS idx_support_tickets_closed ON support_tickets(user_id, organization_id, closed_at) 
WHERE status = 'closed';
