-- Migration: Add promo signup fields to users table
-- Purpose: Support promotional signup flow for free month receptionist offers
-- Date: 2026-01-20

-- Add promo fields to users table
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS promo_code VARCHAR(100) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS promo_source VARCHAR(100) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS desired_plan VARCHAR(100) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS promo_signup BOOLEAN DEFAULT FALSE;

-- Add comments for documentation
COMMENT ON COLUMN users.promo_code IS 'Promotional code used during signup (e.g., FREEMONTH)';
COMMENT ON COLUMN users.promo_source IS 'Source of the promotional signup (e.g., promo-banner, landing-page)';
COMMENT ON COLUMN users.desired_plan IS 'Plan the user intended to sign up for (e.g., receptionist-starter)';
COMMENT ON COLUMN users.promo_signup IS 'Flag indicating user came through a promotional signup flow';

-- Create index for querying promo signups
CREATE INDEX IF NOT EXISTS idx_users_promo_signup ON users(promo_signup) WHERE promo_signup = TRUE;
