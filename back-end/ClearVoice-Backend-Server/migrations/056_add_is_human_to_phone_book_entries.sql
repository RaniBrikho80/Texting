-- Migration 056: Add is_human column to phone_book_entries
-- Description: Adds is_human boolean column to support filtering between human and AI agents
--              This enables callers to request human agents when they prefer not to speak with AI
-- Date: 2025-10-06
-- Author: System Architecture Team

BEGIN;

-- Add is_human column to phone_book_entries table
ALTER TABLE phone_book_entries 
ADD COLUMN IF NOT EXISTS is_human BOOLEAN DEFAULT false NOT NULL;

-- Add index for efficient filtering by is_human flag
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_is_human 
    ON phone_book_entries(organization_id, receptionist_config_id, is_human) 
    WHERE is_active = true;

-- Add column comment for documentation
COMMENT ON COLUMN phone_book_entries.is_human IS 
    'Indicates whether this contact represents a human agent (true) or AI agent (false). Used to filter contacts when caller requests human assistance via human_request tag.';

-- Create audit log entry
INSERT INTO migration_audit_log (
    migration_name,
    operation,
    table_name,
    new_values,
    created_at
) VALUES (
    '056_add_is_human_to_phone_book_entries',
    'add_column',
    'phone_book_entries',
    jsonb_build_object(
        'column_name', 'is_human',
        'column_type', 'BOOLEAN',
        'default_value', false,
        'nullable', false,
        'purpose', 'Filter human vs AI agents based on caller preference'
    ),
    NOW()
) ON CONFLICT DO NOTHING;

COMMIT;
