-- Migration: Add title column to chat_sessions table
-- Description: Adds missing title column required for chat session creation

-- Add title column to chat_sessions table
ALTER TABLE chat_sessions 
ADD COLUMN IF NOT EXISTS title VARCHAR(255) DEFAULT 'New Chat';

-- Add organization_id column if it doesn't exist (for consistency with backend)
ALTER TABLE chat_sessions 
ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;

-- Add index for organization_id
CREATE INDEX IF NOT EXISTS idx_chat_sessions_organization_id ON chat_sessions(organization_id);

-- Update comments
COMMENT ON COLUMN chat_sessions.title IS 'User-friendly title for the chat session';
COMMENT ON COLUMN chat_sessions.organization_id IS 'Organization ID for multi-tenant support';