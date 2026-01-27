-- Migration: Add sms_consent column to organization_marketing_profiles
-- Purpose: 10DLC Compliance - Track explicit SMS consent separately from marketing consent
-- Per Telnyx 10DLC regulations, SMS consent must be:
--   1. Specific, explicit, and optional (not bundled with other consents)
--   2. Checkbox must be unchecked by default
--   3. Not a required field (phone number is required, consent is optional)
-- 
-- Date: 2026-01-27
-- Author: Replit Agent

-- Add sms_consent column to organization_marketing_profiles table
-- Default is FALSE to comply with 10DLC requirement that checkbox be unchecked by default
ALTER TABLE organization_marketing_profiles 
ADD COLUMN IF NOT EXISTS sms_consent BOOLEAN DEFAULT FALSE;

-- Add comment to document the regulatory requirement
COMMENT ON COLUMN organization_marketing_profiles.sms_consent IS 
'10DLC compliant SMS consent. Must be explicit, separate from other consents, optional (not required), and unchecked by default per Telnyx 10DLC regulations.';

-- Create index for querying organizations with SMS consent
CREATE INDEX IF NOT EXISTS idx_org_marketing_profiles_sms_consent 
ON organization_marketing_profiles(sms_consent) 
WHERE sms_consent = TRUE;
