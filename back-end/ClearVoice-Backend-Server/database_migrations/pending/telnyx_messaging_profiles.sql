-- Migration: Add Telnyx Messaging Profiles Support
-- Date: 2026-01-20
-- Description: Creates telnyx_messaging_profiles table for A2P brand/campaign management
--              and adds messaging profile association to phone_numbers table
-- 
-- IMPORTANT: Execute this migration manually in Supabase SQL Editor
-- Do NOT run this via automated migration tools

-- ============================================
-- 1. Create telnyx_messaging_profiles table
-- ============================================
-- This table stores Telnyx messaging profile configurations
-- Each organization can have multiple messaging profiles for different use cases
-- A2P brands and campaigns are registered at the messaging profile level

CREATE TABLE IF NOT EXISTS telnyx_messaging_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Telnyx identifiers
    profile_id TEXT NOT NULL,
    profile_name TEXT NOT NULL,
    
    -- A2P 10DLC registration (required for US SMS compliance)
    a2p_brand_id TEXT,
    a2p_campaign_id TEXT,
    
    -- Profile status tracking
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
    
    -- Webhook configuration for delivery receipts
    webhook_url TEXT,
    
    -- Use case categorization
    use_case TEXT CHECK (use_case IN ('notifications', 'marketing', 'transactional', 'conversational', 'support')),
    
    -- Whether this is the default profile for the organization
    is_default BOOLEAN NOT NULL DEFAULT false,
    
    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Ensure profile_id is unique per organization
    UNIQUE(organization_id, profile_id)
);

-- Create index for fast lookups by organization
CREATE INDEX IF NOT EXISTS idx_telnyx_messaging_profiles_org_id 
ON telnyx_messaging_profiles(organization_id);

-- Create index for finding default profile
CREATE INDEX IF NOT EXISTS idx_telnyx_messaging_profiles_org_default 
ON telnyx_messaging_profiles(organization_id, is_default) WHERE is_default = true;

-- ============================================
-- 2. Add messaging profile reference to phone_numbers
-- ============================================
-- Links each phone number to its Telnyx messaging profile
-- This enables automatic A2P routing when sending from a number

ALTER TABLE phone_numbers 
ADD COLUMN IF NOT EXISTS telnyx_messaging_profile_id UUID REFERENCES telnyx_messaging_profiles(id) ON DELETE SET NULL;

-- Create index for fast profile lookup by phone number
CREATE INDEX IF NOT EXISTS idx_phone_numbers_telnyx_profile 
ON phone_numbers(telnyx_messaging_profile_id) WHERE telnyx_messaging_profile_id IS NOT NULL;

-- ============================================
-- 3. Add provider column to phone_numbers if missing
-- ============================================
-- Indicates which provider owns/manages the phone number

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'phone_numbers' AND column_name = 'provider'
    ) THEN
        ALTER TABLE phone_numbers ADD COLUMN provider TEXT DEFAULT 'twilio' CHECK (provider IN ('twilio', 'telnyx'));
    END IF;
END $$;

-- ============================================
-- 4. Enable RLS on telnyx_messaging_profiles
-- ============================================

ALTER TABLE telnyx_messaging_profiles ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their organization's messaging profiles
CREATE POLICY "Users can view own org messaging profiles" ON telnyx_messaging_profiles
    FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

-- Policy: Organization admins can manage messaging profiles
CREATE POLICY "Org admins can manage messaging profiles" ON telnyx_messaging_profiles
    FOR ALL
    USING (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur
            JOIN roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid() 
            AND ur.is_active = true 
            AND r.slug IN ('organization_admin', 'org_admin', 'master_admin')
        )
    );

-- Service role bypass for backend operations
CREATE POLICY "Service role full access to messaging profiles" ON telnyx_messaging_profiles
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- ============================================
-- 5. Add updated_at trigger
-- ============================================

CREATE OR REPLACE FUNCTION update_telnyx_messaging_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_telnyx_messaging_profiles_updated_at ON telnyx_messaging_profiles;
CREATE TRIGGER trigger_update_telnyx_messaging_profiles_updated_at
    BEFORE UPDATE ON telnyx_messaging_profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_telnyx_messaging_profiles_updated_at();

-- ============================================
-- 6. Comments for documentation
-- ============================================

COMMENT ON TABLE telnyx_messaging_profiles IS 'Stores Telnyx messaging profile configurations for A2P SMS compliance';
COMMENT ON COLUMN telnyx_messaging_profiles.profile_id IS 'Telnyx messaging profile ID from Telnyx Mission Control';
COMMENT ON COLUMN telnyx_messaging_profiles.a2p_brand_id IS 'A2P 10DLC brand registration ID';
COMMENT ON COLUMN telnyx_messaging_profiles.a2p_campaign_id IS 'A2P 10DLC campaign registration ID';
COMMENT ON COLUMN telnyx_messaging_profiles.use_case IS 'Primary use case for this messaging profile';
COMMENT ON COLUMN phone_numbers.telnyx_messaging_profile_id IS 'Links this DID to a Telnyx messaging profile for A2P compliance';
