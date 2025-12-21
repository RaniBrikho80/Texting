-- Promotional Codes System Migration
-- Purpose: Enable promotional codes for 30-day free trials and other promotions
-- Run this migration in Supabase SQL Editor

-- =============================================================================
-- 1. PROMOTIONAL CODES TABLE
-- Stores the promotional codes that can be redeemed by users
-- =============================================================================

CREATE TABLE IF NOT EXISTS promotional_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- The promotional code string (e.g., "FREETRIAL30", "LAUNCH2025")
    code VARCHAR(50) NOT NULL UNIQUE,
    
    -- Human-readable name for the promotion
    name VARCHAR(255) NOT NULL,
    
    -- Description of what the promotion offers
    description TEXT,
    
    -- Type of promotion: 'trial' (free trial), 'discount' (percentage off), 'credits' (account credits)
    promotion_type VARCHAR(50) NOT NULL DEFAULT 'trial',
    
    -- For trial promotions: number of free days (e.g., 30)
    trial_days INTEGER DEFAULT 30,
    
    -- For discount promotions: percentage discount (e.g., 20 for 20% off)
    discount_percent INTEGER DEFAULT 0,
    
    -- For credits promotions: amount in cents to credit
    credit_amount_cents INTEGER DEFAULT 0,
    
    -- Which service types this code applies to (NULL = all services)
    -- Can be: 'receptionist', 'outbound', 'custom_agents' or NULL for all
    applicable_service_types TEXT[] DEFAULT NULL,
    
    -- Which plan tiers this code applies to (NULL = all tiers)
    -- Can be: 'starter', 'basic', 'professional' or NULL for all
    applicable_plan_tiers TEXT[] DEFAULT NULL,
    
    -- Maximum number of times this code can be redeemed (NULL = unlimited)
    max_redemptions INTEGER DEFAULT NULL,
    
    -- Number of times this code has been redeemed
    times_redeemed INTEGER DEFAULT 0,
    
    -- When the code expires (NULL = never expires)
    expires_at TIMESTAMPTZ DEFAULT NULL,
    
    -- Whether the code is currently active
    is_active BOOLEAN DEFAULT true,
    
    -- Who created this promotional code
    created_by UUID REFERENCES auth.users(id),
    
    -- Additional metadata as JSON
    metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================================================
-- 2. PROMOTIONAL CODE REDEMPTIONS TABLE
-- Tracks who has redeemed which codes and when
-- =============================================================================

CREATE TABLE IF NOT EXISTS promotional_code_redemptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- The promotional code that was redeemed
    promotional_code_id UUID NOT NULL REFERENCES promotional_codes(id) ON DELETE CASCADE,
    
    -- The user who redeemed the code
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- The organization the code was applied to
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- The subscription this code was applied to (if applicable)
    subscription_id UUID REFERENCES organization_subscriptions(id) ON DELETE SET NULL,
    
    -- The code string at time of redemption (for historical reference)
    code_used VARCHAR(50) NOT NULL,
    
    -- What benefit was applied
    benefit_applied JSONB DEFAULT '{}',
    -- Example: { "type": "trial", "trial_days": 30, "trial_end_date": "2025-01-21" }
    
    -- When the trial/promotion ends (for trial promotions)
    promotion_ends_at TIMESTAMPTZ,
    
    -- Status: 'active', 'expired', 'cancelled', 'converted'
    status VARCHAR(50) DEFAULT 'active',
    
    -- Stripe-related fields if applicable
    stripe_subscription_id VARCHAR(255),
    
    -- IP address for fraud prevention (optional)
    ip_address VARCHAR(45),
    
    -- Timestamps
    redeemed_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================================================
-- 3. INDEXES FOR PERFORMANCE
-- =============================================================================

-- Fast lookup by code (case-insensitive)
CREATE INDEX IF NOT EXISTS idx_promotional_codes_code_upper ON promotional_codes(UPPER(code));

-- Find active codes
CREATE INDEX IF NOT EXISTS idx_promotional_codes_active ON promotional_codes(is_active) WHERE is_active = true;

-- Find codes by creator
CREATE INDEX IF NOT EXISTS idx_promotional_codes_created_by ON promotional_codes(created_by);

-- Redemptions by user
CREATE INDEX IF NOT EXISTS idx_redemptions_user_id ON promotional_code_redemptions(user_id);

-- Redemptions by organization
CREATE INDEX IF NOT EXISTS idx_redemptions_organization_id ON promotional_code_redemptions(organization_id);

-- Redemptions by code
CREATE INDEX IF NOT EXISTS idx_redemptions_code_id ON promotional_code_redemptions(promotional_code_id);

-- Active redemptions
CREATE INDEX IF NOT EXISTS idx_redemptions_status ON promotional_code_redemptions(status);

-- =============================================================================
-- 4. UNIQUE CONSTRAINT: One redemption per user per code
-- =============================================================================

ALTER TABLE promotional_code_redemptions
ADD CONSTRAINT unique_user_code_redemption UNIQUE (user_id, promotional_code_id);

-- =============================================================================
-- 5. TRIGGER TO UPDATE times_redeemed ON PROMOTIONAL CODES
-- =============================================================================

CREATE OR REPLACE FUNCTION update_promo_code_redemption_count()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE promotional_codes 
        SET times_redeemed = times_redeemed + 1,
            updated_at = NOW()
        WHERE id = NEW.promotional_code_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE promotional_codes 
        SET times_redeemed = GREATEST(times_redeemed - 1, 0),
            updated_at = NOW()
        WHERE id = OLD.promotional_code_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_promo_redemption_count ON promotional_code_redemptions;
CREATE TRIGGER trg_update_promo_redemption_count
AFTER INSERT OR DELETE ON promotional_code_redemptions
FOR EACH ROW EXECUTE FUNCTION update_promo_code_redemption_count();

-- =============================================================================
-- 6. TRIGGER TO UPDATE updated_at TIMESTAMP
-- =============================================================================

CREATE OR REPLACE FUNCTION update_promotional_codes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_promotional_codes_updated_at ON promotional_codes;
CREATE TRIGGER trg_promotional_codes_updated_at
BEFORE UPDATE ON promotional_codes
FOR EACH ROW EXECUTE FUNCTION update_promotional_codes_updated_at();

DROP TRIGGER IF EXISTS trg_redemptions_updated_at ON promotional_code_redemptions;
CREATE TRIGGER trg_redemptions_updated_at
BEFORE UPDATE ON promotional_code_redemptions
FOR EACH ROW EXECUTE FUNCTION update_promotional_codes_updated_at();

-- =============================================================================
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================

ALTER TABLE promotional_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotional_code_redemptions ENABLE ROW LEVEL SECURITY;

-- promotional_codes: Only master admins can manage codes
-- Public can validate codes via API (no direct table access needed)

CREATE POLICY "Master admins can manage promotional codes"
ON promotional_codes
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM user_profiles
        WHERE user_profiles.user_id = auth.uid()
        AND user_profiles.system_role IN ('master_admin', 'super_admin')
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM user_profiles
        WHERE user_profiles.user_id = auth.uid()
        AND user_profiles.system_role IN ('master_admin', 'super_admin')
    )
);

-- promotional_code_redemptions: Users can see their own redemptions
CREATE POLICY "Users can view their own redemptions"
ON promotional_code_redemptions
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- Master admins can view all redemptions
CREATE POLICY "Master admins can view all redemptions"
ON promotional_code_redemptions
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM user_profiles
        WHERE user_profiles.user_id = auth.uid()
        AND user_profiles.system_role IN ('master_admin', 'super_admin')
    )
);

-- Service role can insert redemptions (for backend API)
CREATE POLICY "Service role can manage redemptions"
ON promotional_code_redemptions
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- =============================================================================
-- 8. SAMPLE PROMOTIONAL CODE (Optional - for testing)
-- =============================================================================

-- Uncomment to create a sample 30-day trial code:
-- INSERT INTO promotional_codes (code, name, description, promotion_type, trial_days, applicable_service_types)
-- VALUES (
--     'FREETRIAL30',
--     '30-Day Free Trial',
--     'Get 30 days free trial of our AI Receptionist service',
--     'trial',
--     30,
--     ARRAY['receptionist']
-- );

-- =============================================================================
-- MIGRATION COMPLETE
-- =============================================================================

COMMENT ON TABLE promotional_codes IS 'Stores promotional codes for free trials and discounts';
COMMENT ON TABLE promotional_code_redemptions IS 'Tracks which users have redeemed which promotional codes';
