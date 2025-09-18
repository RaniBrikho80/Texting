-- Migration: Make username field optional in users table
-- This allows users to be created without requiring a username

-- Remove NOT NULL constraint from username column
ALTER TABLE users 
ALTER COLUMN username DROP NOT NULL;

-- Add a comment to document the change
COMMENT ON COLUMN users.username IS 'Optional username for the user. Can be null if not provided.';