-- Fix chat_sessions table to support anonymous users
-- Migration: fix_chat_sessions_anonymous_users.sql

-- Allow NULL values for user_id to support anonymous users
ALTER TABLE chat_sessions 
ALTER COLUMN user_id DROP NOT NULL;

-- Add comment to document the change
COMMENT ON COLUMN chat_sessions.user_id IS 'NULL for anonymous users, references auth.users for authenticated users';

-- Optional: Add an index for performance on anonymous sessions
CREATE INDEX IF NOT EXISTS idx_chat_sessions_anonymous ON chat_sessions(user_id) WHERE user_id IS NULL;