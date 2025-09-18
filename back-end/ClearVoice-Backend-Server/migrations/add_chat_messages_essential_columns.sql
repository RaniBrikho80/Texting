-- Migration: Add essential columns to chat_messages table
-- Description: Adds only the essential missing columns that the ChatSessionService needs

-- Add essential missing columns to chat_messages table
ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS content_type VARCHAR(50) DEFAULT 'text';

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS parent_message_id UUID REFERENCES chat_messages(id) ON DELETE SET NULL;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS branch_id VARCHAR(100);

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS is_active_branch BOOLEAN DEFAULT true;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS original_message_id UUID REFERENCES chat_messages(id) ON DELETE SET NULL;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS completion_id VARCHAR(100);

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS state VARCHAR(50) DEFAULT 'done';

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS error_type VARCHAR(100);

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS error_details JSONB;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS file_metadata JSONB;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS token_count INTEGER DEFAULT 0;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS generation_time_ms INTEGER;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS first_token_time_ms INTEGER;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS is_edited BOOLEAN DEFAULT false;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;

ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS processing_time_ms INTEGER DEFAULT 0;

-- Create basic indexes for performance
CREATE INDEX IF NOT EXISTS idx_chat_messages_parent_message_id ON chat_messages(parent_message_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_state ON chat_messages(state);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_updated ON chat_messages(session_id, updated_at DESC);

-- Update trigger for updated_at
CREATE OR REPLACE FUNCTION update_chat_messages_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_chat_messages_updated_at ON chat_messages;
CREATE TRIGGER update_chat_messages_updated_at
BEFORE UPDATE ON chat_messages
FOR EACH ROW
EXECUTE FUNCTION update_chat_messages_updated_at();

-- This migration is safe to run multiple times
-- Run this to add the missing columns to your database