-- Migration: Add Employees Feature Flag
-- Date: 2025-01-09
-- Description: Adds the 'employees' feature to the feature flag system,
-- allowing organizations to enable/disable the AI Employees management tab.

-- ============================================================================
-- 1. INSERT FEATURE INTO features TABLE
-- ============================================================================

INSERT INTO features (feature_key, feature_name, description, created_at, updated_at) VALUES
('employees', 'AI Employees', 'Manage your AI workforce - deploy autonomous AI agents as employees to handle tasks across any industry', NOW(), NOW())
ON CONFLICT (feature_key) DO NOTHING;

-- ============================================================================
-- 2. INSERT FEATURE MAPPINGS FOR ALL ORGANIZATION TYPES
-- ============================================================================
-- Enable by default for all organization types (can be overridden per-org)

INSERT INTO organization_type_features (organization_type, feature_key, is_enabled, created_at, updated_at) VALUES
('hiring', 'employees', TRUE, NOW(), NOW()),
('marijuana_dispensary', 'employees', TRUE, NOW(), NOW()),
('mortgage', 'employees', TRUE, NOW(), NOW()),
('insurance', 'employees', TRUE, NOW(), NOW()),
('real_estate', 'employees', TRUE, NOW(), NOW()),
('healthcare', 'employees', TRUE, NOW(), NOW()),
('finance', 'employees', TRUE, NOW(), NOW()),
('retail', 'employees', TRUE, NOW(), NOW()),
('hospitality', 'employees', TRUE, NOW(), NOW()),
('legal', 'employees', TRUE, NOW(), NOW()),
('education', 'employees', TRUE, NOW(), NOW()),
('technology', 'employees', TRUE, NOW(), NOW()),
('manufacturing', 'employees', TRUE, NOW(), NOW()),
('logistics', 'employees', TRUE, NOW(), NOW()),
('consulting', 'employees', TRUE, NOW(), NOW()),
('marketing', 'employees', TRUE, NOW(), NOW()),
('nonprofit', 'employees', TRUE, NOW(), NOW()),
('government', 'employees', TRUE, NOW(), NOW()),
('other', 'employees', TRUE, NOW(), NOW())
ON CONFLICT (organization_type, feature_key) DO NOTHING;

-- ============================================================================
-- 3. VERIFICATION
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE '✅ Employees Feature Flag Migration Complete';
    RAISE NOTICE '   - employees feature added to features table';
    RAISE NOTICE '   - Feature enabled by default for all organization types';
    RAISE NOTICE '   - Can be overridden per-organization using organization_feature_overrides';
END $$;
