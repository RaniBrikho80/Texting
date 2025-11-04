-- Migration 061: Enhance Phone Book for Universal Prompt Injection System
-- Description: Adds entry types, transfer circumstances, AI agent linking, and human escalation support
--              to enable Mike Morse-style prompt injection across all organizations
-- Date: 2025-01-04
-- Author: System Architecture Team

BEGIN;

-- =====================================================
-- PHONE BOOK PROMPT INJECTION ENHANCEMENTS
-- =====================================================

-- Add entry type enum to classify phone book entries
DO $$ BEGIN
    CREATE TYPE phone_book_entry_type AS ENUM ('employee', 'ai_agent', 'human_escalation');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Add new columns to phone_book_entries table (with IF NOT EXISTS checks)
ALTER TABLE phone_book_entries
ADD COLUMN IF NOT EXISTS entry_type phone_book_entry_type DEFAULT 'employee',
ADD COLUMN IF NOT EXISTS transfer_circumstances TEXT,
ADD COLUMN IF NOT EXISTS ai_agent_id UUID REFERENCES ai_agents(agent_id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS is_human_escalation_contact BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS transfer_instructions TEXT;

-- Create index for human escalation lookups
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_human_escalation 
    ON phone_book_entries(receptionist_config_id, is_human_escalation_contact) 
    WHERE is_human_escalation_contact = true;

-- Create index for AI agent references
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_ai_agent 
    ON phone_book_entries(ai_agent_id) 
    WHERE ai_agent_id IS NOT NULL;

-- Create index for entry type filtering
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_type 
    ON phone_book_entries(receptionist_config_id, entry_type);

-- Add constraint: Only one human escalation contact per receptionist
CREATE UNIQUE INDEX IF NOT EXISTS unique_human_escalation_per_receptionist 
    ON phone_book_entries(receptionist_config_id) 
    WHERE is_human_escalation_contact = true;

-- Add constraint: AI agent entries must have ai_agent_id
DO $$ BEGIN
    ALTER TABLE phone_book_entries
    ADD CONSTRAINT check_ai_agent_entry_has_agent_id
        CHECK (entry_type != 'ai_agent' OR ai_agent_id IS NOT NULL);
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Add constraint: Human escalation entries must be marked
DO $$ BEGIN
    ALTER TABLE phone_book_entries
    ADD CONSTRAINT check_human_escalation_consistency
        CHECK ((entry_type = 'human_escalation') = is_human_escalation_contact);
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Add constraint: AI agent must belong to same organization
CREATE OR REPLACE FUNCTION validate_phone_book_ai_agent_org()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.ai_agent_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM ai_agents 
            WHERE agent_id = NEW.ai_agent_id 
            AND organization_id = NEW.organization_id
        ) THEN
            RAISE EXCEPTION 'AI agent must belong to the same organization';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ensure_phone_book_ai_agent_same_org ON phone_book_entries;
CREATE TRIGGER ensure_phone_book_ai_agent_same_org
    BEFORE INSERT OR UPDATE ON phone_book_entries
    FOR EACH ROW
    EXECUTE FUNCTION validate_phone_book_ai_agent_org();

-- Add prompt regeneration tracking to receptionist_configs
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS phone_book_last_modified TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS prompt_needs_regeneration BOOLEAN DEFAULT false;

-- Create function to trigger prompt regeneration when phone book changes
CREATE OR REPLACE FUNCTION mark_prompt_for_regeneration()
RETURNS TRIGGER AS $$
BEGIN
    -- Mark the receptionist config as needing prompt regeneration
    UPDATE receptionist_configs
    SET 
        phone_book_last_modified = NOW(),
        prompt_needs_regeneration = true
    WHERE id = COALESCE(NEW.receptionist_config_id, OLD.receptionist_config_id);
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-mark prompts for regeneration on phone book changes
DROP TRIGGER IF EXISTS phone_book_entry_change_triggers_regeneration ON phone_book_entries;
CREATE TRIGGER phone_book_entry_change_triggers_regeneration
    AFTER INSERT OR UPDATE OR DELETE ON phone_book_entries
    FOR EACH ROW
    EXECUTE FUNCTION mark_prompt_for_regeneration();

-- Add helpful comments
COMMENT ON COLUMN phone_book_entries.entry_type IS 'Type of phone book entry: employee (company staff), ai_agent (another AI receptionist), or human_escalation (required fallback for human requests)';
COMMENT ON COLUMN phone_book_entries.transfer_circumstances IS 'Natural language description of WHEN to transfer to this entry (e.g., "Transfer to John when caller asks about billing or payment issues")';
COMMENT ON COLUMN phone_book_entries.ai_agent_id IS 'Reference to AI agent for ai_agent entry types (enables AI-to-AI transfers)';
COMMENT ON COLUMN phone_book_entries.is_human_escalation_contact IS 'True if this is the designated human escalation contact (required, only one per receptionist)';
COMMENT ON COLUMN phone_book_entries.transfer_instructions IS 'Detailed prompt instructions for how/when to transfer to this contact';

-- Log the migration
INSERT INTO migration_audit_log (
    migration_name,
    operation,
    table_name,
    new_values,
    created_at
) VALUES (
    '061_enhance_phone_book_for_prompt_injection',
    'ALTER',
    'phone_book_entries',
    jsonb_build_object(
        'description', 'Enhanced phone book system with entry types, transfer circumstances, AI agent linking, and human escalation support for universal prompt injection',
        'new_columns', ARRAY['entry_type', 'transfer_circumstances', 'ai_agent_id', 'is_human_escalation_contact', 'transfer_instructions'],
        'new_constraints', ARRAY['unique_human_escalation_per_receptionist', 'check_ai_agent_entry_has_agent_id', 'check_human_escalation_consistency'],
        'triggers', ARRAY['ensure_phone_book_ai_agent_same_org', 'phone_book_entry_change_triggers_regeneration'],
        'migration_number', 61,
        'status', 'completed'
    ),
    NOW()
);

COMMIT;
