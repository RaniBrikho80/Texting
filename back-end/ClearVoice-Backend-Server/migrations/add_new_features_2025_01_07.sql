-- Migration: Add New Features for ClearVoice.AI Dashboard
-- Date: 2025-01-07
-- Description: Adds overview, AI receptionists, and dispensary-specific features

-- ========================================
-- 1. INSERT NEW FEATURES INTO features TABLE
-- ========================================

-- Universal Features - Overview (for all organization types)
INSERT INTO features (feature_key, feature_name, description, created_at, updated_at) VALUES
('overview_hiring', 'Overview Dashboard', 'Overview dashboard with customizations for hiring industry', NOW(), NOW()),
('overview_marijuana_dispensary', 'Overview Dashboard', 'Overview dashboard with customizations for dispensary industry', NOW(), NOW()),
('overview_mortgage', 'Overview Dashboard', 'Overview dashboard with customizations for mortgage industry', NOW(), NOW());

-- Universal Features - AI Receptionists (for all organization types)
INSERT INTO features (feature_key, feature_name, description, created_at, updated_at) VALUES
('ai_receptionists_hiring', 'AI Receptionists', 'One screen to craft, test, and deploy voice personas—no dev ticket needed.', NOW(), NOW()),
('ai_receptionists_marijuana_dispensary', 'AI Receptionists', 'One screen to craft, test, and deploy voice personas—no dev ticket needed.', NOW(), NOW()),
('ai_receptionists_mortgage', 'AI Receptionists', 'One screen to craft, test, and deploy voice personas—no dev ticket needed.', NOW(), NOW());

-- Dispensary-Specific Features
INSERT INTO features (feature_key, feature_name, description, created_at, updated_at) VALUES
('loyalty_enrollments_marijuana_dispensary', 'Loyalty Enrollments', 'In-store tablets or inbound number where AI enrolls new customers, captures DOB for compliance, opts them into SMS club. Includes realtime ticker of new sign-ups and age-verification pass/fail bar.', NOW(), NOW()),
('dutchie_connect_marijuana_dispensary', 'Dutchie Connect', 'Plug-and-play POS & menu sync—so every call, text, or campaign is always on-brand and in-stock.', NOW(), NOW()),
('review_booster_marijuana_dispensary', 'Review Booster', '24 hrs post-purchase, AI requests Google/Leafly review, captures NPS. Dissatisfied callers get instant manager transfer. Includes NPS gauge and link click-through %.', NOW(), NOW()),
('deals_drops_marijuana_dispensary', 'Deals & Drops', 'Outbound AI calls/texts loyalty list each morning with today''s deals. Captures "Yes, hold an eighth" → pushes live transfer or reserves the item in POS (Dutchie/Treez). Includes queue of pending deal calls, conversion % donut, and "Top converting promo" tile.', NOW(), NOW()),
('order_ready_curbside_marijuana_dispensary', 'Order Ready / Curbside', 'AI auto-dials or texts when an order is packed. Let customer schedule a pickup slot or press 1 to speak to budtender. Includes table of pending pickups with countdown timers and "Notify again" / "Cancel" buttons.', NOW(), NOW());

-- ========================================
-- 2. INSERT FEATURE MAPPINGS INTO organization_type_features TABLE
-- ========================================

-- Overview Features (all organization types)
INSERT INTO organization_type_features (organization_type, feature_key, is_enabled, created_at, updated_at) VALUES
('hiring', 'overview_hiring', TRUE, NOW(), NOW()),
('marijuana_dispensary', 'overview_marijuana_dispensary', TRUE, NOW(), NOW()),
('mortgage', 'overview_mortgage', TRUE, NOW(), NOW());

-- AI Receptionists Features (all organization types)
INSERT INTO organization_type_features (organization_type, feature_key, is_enabled, created_at, updated_at) VALUES
('hiring', 'ai_receptionists_hiring', TRUE, NOW(), NOW()),
('marijuana_dispensary', 'ai_receptionists_marijuana_dispensary', TRUE, NOW(), NOW()),
('mortgage', 'ai_receptionists_mortgage', TRUE, NOW(), NOW());

-- Dispensary-Specific Features (marijuana_dispensary only)
INSERT INTO organization_type_features (organization_type, feature_key, is_enabled, created_at, updated_at) VALUES
('marijuana_dispensary', 'loyalty_enrollments_marijuana_dispensary', TRUE, NOW(), NOW()),
('marijuana_dispensary', 'dutchie_connect_marijuana_dispensary', TRUE, NOW(), NOW()),
('marijuana_dispensary', 'review_booster_marijuana_dispensary', TRUE, NOW(), NOW()),
('marijuana_dispensary', 'deals_drops_marijuana_dispensary', TRUE, NOW(), NOW()),
('marijuana_dispensary', 'order_ready_curbside_marijuana_dispensary', TRUE, NOW(), NOW());

-- ========================================
-- 3. VERIFICATION QUERIES (Optional - for testing)
-- ========================================

-- Uncomment these to verify the migration worked correctly:

-- SELECT 'Features Added' as status, COUNT(*) as count FROM features 
-- WHERE feature_key IN (
--     'overview_hiring', 'overview_marijuana_dispensary', 'overview_mortgage',
--     'ai_receptionists_hiring', 'ai_receptionists_marijuana_dispensary', 'ai_receptionists_mortgage',
--     'loyalty_enrollments_marijuana_dispensary', 'dutchie_connect_marijuana_dispensary', 
--     'review_booster_marijuana_dispensary', 'deals_drops_marijuana_dispensary', 
--     'order_ready_curbside_marijuana_dispensary'
-- );

-- SELECT 'Feature Mappings Added' as status, COUNT(*) as count FROM organization_type_features 
-- WHERE feature_key IN (
--     'overview_hiring', 'overview_marijuana_dispensary', 'overview_mortgage',
--     'ai_receptionists_hiring', 'ai_receptionists_marijuana_dispensary', 'ai_receptionists_mortgage',
--     'loyalty_enrollments_marijuana_dispensary', 'dutchie_connect_marijuana_dispensary', 
--     'review_booster_marijuana_dispensary', 'deals_drops_marijuana_dispensary', 
--     'order_ready_curbside_marijuana_dispensary'
-- );

-- SELECT organization_type, feature_key, is_enabled 
-- FROM organization_type_features 
-- WHERE feature_key LIKE '%overview%' OR feature_key LIKE '%ai_receptionists%' OR feature_key LIKE '%marijuana_dispensary'
-- ORDER BY organization_type, feature_key;