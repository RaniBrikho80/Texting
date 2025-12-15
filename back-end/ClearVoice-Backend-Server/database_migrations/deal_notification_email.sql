-- Migration: Add deal_notification_email column to organizations table
-- Purpose: Store email address for potential deal notifications per organization
-- Run this in Supabase SQL Editor

-- Add the column to organizations table
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS deal_notification_email VARCHAR(255) DEFAULT NULL;

-- Add a comment to document the column
COMMENT ON COLUMN organizations.deal_notification_email IS 'Email address to receive notifications when new potential deals are detected by AI';

-- Create an index for faster lookups when sending notifications
CREATE INDEX IF NOT EXISTS idx_organizations_deal_notification_email 
ON organizations(deal_notification_email) 
WHERE deal_notification_email IS NOT NULL;
