-- Migration: Add logo_url column to organizations table
-- Purpose: Allow organizations to have company logos for display on organization cards
-- This is separate from video_logo_url which is used for video content

-- Add logo_url column to organizations table
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS logo_url TEXT;

-- Add comment to clarify the purpose
COMMENT ON COLUMN organizations.logo_url IS 'URL to the organization company logo image for display on organization cards';
COMMENT ON COLUMN organizations.video_logo_url IS 'URL to the organization video logo/branding for video content';