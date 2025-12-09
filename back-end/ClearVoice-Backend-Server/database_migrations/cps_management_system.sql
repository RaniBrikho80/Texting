-- CPS (Calls Per Second) Management System
-- Run this migration in Supabase SQL Editor
-- This adds per-organization CPS configuration and billing support

-- ============================================
-- Step 1: Add CPS columns to organizations table
-- ============================================

-- twilio_cps_limit: The CPS limit for this org's Twilio sub-account (default 1)
-- cps_verified_with_twilio: Confirmation that CPS increase was requested from Twilio
-- cps_billing_enabled: Whether this org is billed for their CPS tier
-- cps_last_updated_at: When CPS settings were last modified
-- cps_last_updated_by: Who last modified CPS settings

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS twilio_cps_limit INTEGER DEFAULT 1;

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS cps_verified_with_twilio BOOLEAN DEFAULT FALSE;

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS cps_billing_enabled BOOLEAN DEFAULT TRUE;

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS cps_last_updated_at TIMESTAMPTZ;

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS cps_last_updated_by UUID REFERENCES users(id);

-- Add comment for documentation
COMMENT ON COLUMN organizations.twilio_cps_limit IS 'The calls-per-second limit for this organization''s Twilio sub-account. Default is 1 CPS.';
COMMENT ON COLUMN organizations.cps_verified_with_twilio IS 'Confirmation that the CPS limit has been increased in Twilio for this sub-account.';
COMMENT ON COLUMN organizations.cps_billing_enabled IS 'Whether this organization is billed monthly for their CPS tier.';

-- ============================================
-- Step 2: Create CPS pricing tiers table
-- ============================================

CREATE TABLE IF NOT EXISTS cps_pricing_tiers (
    id SERIAL PRIMARY KEY,
    min_cps INTEGER NOT NULL,
    max_cps INTEGER NOT NULL,
    monthly_rate_cents INTEGER NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_cps_range UNIQUE (min_cps, max_cps),
    CONSTRAINT valid_cps_range CHECK (min_cps <= max_cps),
    CONSTRAINT positive_rate CHECK (monthly_rate_cents >= 0)
);

COMMENT ON TABLE cps_pricing_tiers IS 'Configurable pricing tiers for CPS billing. Monthly charges based on organization''s CPS limit.';

-- ============================================
-- Step 3: Insert default pricing tiers (PLACEHOLDER - UPDATE WITH ACTUAL TWILIO PRICING)
-- ============================================

INSERT INTO cps_pricing_tiers (min_cps, max_cps, monthly_rate_cents, description) VALUES
(1, 1, 0, 'Default CPS (included in base subscription)'),
(2, 5, 5000, 'Low Volume - 2-5 CPS'),
(6, 10, 10000, 'Medium Volume - 6-10 CPS'),
(11, 25, 20000, 'High Volume - 11-25 CPS'),
(26, 50, 35000, 'Enterprise - 26-50 CPS'),
(51, 100, 50000, 'Enterprise Plus - 51-100 CPS')
ON CONFLICT (min_cps, max_cps) DO NOTHING;

-- ============================================
-- Step 4: Create CPS audit log table
-- ============================================

CREATE TABLE IF NOT EXISTS cps_audit_log (
    id SERIAL PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    previous_cps INTEGER,
    new_cps INTEGER NOT NULL,
    changed_by UUID REFERENCES users(id),
    change_reason TEXT,
    verified_with_twilio BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cps_audit_org ON cps_audit_log(organization_id);
CREATE INDEX IF NOT EXISTS idx_cps_audit_created ON cps_audit_log(created_at);

COMMENT ON TABLE cps_audit_log IS 'Audit trail for all CPS limit changes per organization.';

-- ============================================
-- Step 5: Create CPS billing records table
-- ============================================

CREATE TABLE IF NOT EXISTS cps_billing_records (
    id SERIAL PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    billing_period_start DATE NOT NULL,
    billing_period_end DATE NOT NULL,
    cps_limit INTEGER NOT NULL,
    tier_id INTEGER REFERENCES cps_pricing_tiers(id),
    amount_cents INTEGER NOT NULL,
    payment_status VARCHAR(50) DEFAULT 'pending',
    stripe_invoice_id VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    paid_at TIMESTAMPTZ,
    CONSTRAINT unique_org_billing_period UNIQUE (organization_id, billing_period_start)
);

CREATE INDEX IF NOT EXISTS idx_cps_billing_org ON cps_billing_records(organization_id);
CREATE INDEX IF NOT EXISTS idx_cps_billing_period ON cps_billing_records(billing_period_start);
CREATE INDEX IF NOT EXISTS idx_cps_billing_status ON cps_billing_records(payment_status);

COMMENT ON TABLE cps_billing_records IS 'Monthly billing records for CPS charges per organization.';

-- ============================================
-- Step 6: Enable RLS for new tables
-- ============================================

ALTER TABLE cps_pricing_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE cps_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE cps_billing_records ENABLE ROW LEVEL SECURITY;

-- CPS Pricing Tiers - Read access for authenticated users, write for admins
CREATE POLICY "cps_pricing_tiers_select" ON cps_pricing_tiers
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "cps_pricing_tiers_admin" ON cps_pricing_tiers
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('super_admin', 'master_admin')
        )
    );

-- CPS Audit Log - Org members can view their own, admins can view all
CREATE POLICY "cps_audit_log_org_view" ON cps_audit_log
    FOR SELECT TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id FROM users WHERE id = auth.uid()
        )
        OR EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('super_admin', 'master_admin')
        )
    );

CREATE POLICY "cps_audit_log_admin_insert" ON cps_audit_log
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('super_admin', 'master_admin')
        )
    );

-- CPS Billing Records - Org members can view their own, admins can view all
CREATE POLICY "cps_billing_records_org_view" ON cps_billing_records
    FOR SELECT TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id FROM users WHERE id = auth.uid()
        )
        OR EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('super_admin', 'master_admin')
        )
    );

CREATE POLICY "cps_billing_records_admin_write" ON cps_billing_records
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('super_admin', 'master_admin')
        )
    );

-- ============================================
-- Verification: Check the migration was successful
-- ============================================

-- SELECT column_name, data_type, column_default 
-- FROM information_schema.columns 
-- WHERE table_name = 'organizations' 
-- AND column_name LIKE 'cps%' OR column_name = 'twilio_cps_limit';

-- SELECT * FROM cps_pricing_tiers;
