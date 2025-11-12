-- =====================================================
-- Fix A2P Registration - Add Correct Twilio SID Columns
-- =====================================================
-- This migration adds proper Twilio SID tracking for the correct
-- Trust Hub + A2P registration workflow
-- Created: 2025-01-11
-- 
-- MANUAL EXECUTION REQUIRED:
-- Execute this SQL in your Supabase SQL Editor after reviewing
-- =====================================================

-- Add new Twilio SID columns for correct workflow tracking
ALTER TABLE texting_a2p_registrations
ADD COLUMN IF NOT EXISTS customer_profile_sid TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS a2p_trust_product_sid TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS brand_registration_sid TEXT UNIQUE;

-- Rename existing trust_hub_brand_sid to legacy_trust_hub_brand_sid
-- (Keep old data for reference during migration)
ALTER TABLE texting_a2p_registrations
RENAME COLUMN trust_hub_brand_sid TO legacy_trust_hub_brand_sid;

-- Add comments explaining the SID hierarchy
COMMENT ON COLUMN texting_a2p_registrations.customer_profile_sid IS 'Twilio Trust Hub Customer Profile SID (BU*) - Business identity';
COMMENT ON COLUMN texting_a2p_registrations.a2p_trust_product_sid IS 'Twilio Trust Hub A2P Trust Product SID (BU*) - A2P messaging profile';
COMMENT ON COLUMN texting_a2p_registrations.brand_registration_sid IS 'Twilio Brand Registration SID (BN*) - Created from both BU* SIDs above';
COMMENT ON COLUMN texting_a2p_registrations.messaging_service_sid IS 'Twilio Messaging Service SID (MG*) - Used for sending messages';
COMMENT ON COLUMN texting_a2p_registrations.campaign_sid IS 'Twilio Campaign SID (QE*) - Carrier-approved use case';
COMMENT ON COLUMN texting_a2p_registrations.legacy_trust_hub_brand_sid IS 'DEPRECATED - Old column from incorrect workflow';

-- Update indexes
DROP INDEX IF EXISTS idx_texting_a2p_brand_sid;
CREATE INDEX IF NOT EXISTS idx_texting_a2p_customer_profile ON texting_a2p_registrations(customer_profile_sid) WHERE customer_profile_sid IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_texting_a2p_trust_product ON texting_a2p_registrations(a2p_trust_product_sid) WHERE a2p_trust_product_sid IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_texting_a2p_brand_reg ON texting_a2p_registrations(brand_registration_sid) WHERE brand_registration_sid IS NOT NULL;

-- =====================================================
-- Migration Summary
-- =====================================================
-- Added Columns:
-- - customer_profile_sid: Trust Hub Customer Profile (BU*)
-- - a2p_trust_product_sid: Trust Hub A2P Trust Product (BU*)
-- - brand_registration_sid: Brand Registration (BN*)
--
-- Renamed Columns:
-- - trust_hub_brand_sid → legacy_trust_hub_brand_sid
--
-- Correct Twilio Workflow:
-- 1. Create Customer Profile → customer_profile_sid (BU*)
-- 2. Create A2P Trust Product → a2p_trust_product_sid (BU*)
-- 3. Create Brand Registration → brand_registration_sid (BN*)
-- 4. Create Messaging Service → messaging_service_sid (MG*)
-- 5. Create Campaign → campaign_sid (QE*)
-- =====================================================
