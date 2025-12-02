-- Migration: Enable CRM Pipeline feature for Mortgage organizations
-- Date: 2025-12-02
-- Description: Adds the crm_pipeline feature and enables it for mortgage industry organizations

-- Step 1: Insert the crm_pipeline feature into the features table (if not exists)
INSERT INTO features (feature_key, feature_name, description)
VALUES (
    'crm_pipeline',
    'CRM Pipeline',
    'CRM pipeline for managing saved opportunities from AI-identified deals'
)
ON CONFLICT (feature_key) DO NOTHING;

-- Step 2: Enable crm_pipeline for mortgage organization types
-- This will automatically enable it for all organizations with industry = 'Mortgage'
INSERT INTO organization_type_features (organization_type, feature_key, is_enabled)
SELECT DISTINCT 
    'mortgage' as organization_type,
    'crm_pipeline' as feature_key,
    true as is_enabled
WHERE NOT EXISTS (
    SELECT 1 FROM organization_type_features 
    WHERE organization_type = 'mortgage' 
    AND feature_key = 'crm_pipeline'
);

-- Also enable for 'Mortgage' (capitalized) in case that's how it's stored
INSERT INTO organization_type_features (organization_type, feature_key, is_enabled)
SELECT DISTINCT 
    'Mortgage' as organization_type,
    'crm_pipeline' as feature_key,
    true as is_enabled
WHERE NOT EXISTS (
    SELECT 1 FROM organization_type_features 
    WHERE organization_type = 'Mortgage' 
    AND feature_key = 'crm_pipeline'
);

-- Step 3 (Optional): If you want to enable it for specific organizations directly,
-- uncomment and run with the specific organization IDs:
-- 
-- For Lend-A-Loan specifically (replace with actual org ID):
-- INSERT INTO organization_feature_overrides (organization_id, feature_key, enabled)
-- VALUES ('your-lend-a-loan-org-id-here', 'crm_pipeline', true)
-- ON CONFLICT (organization_id, feature_key) DO UPDATE SET enabled = true;

-- Verification query (run separately to check results):
-- SELECT o.name, o.industry, f.feature_key, f.feature_name
-- FROM organizations o
-- JOIN organization_type_features otf ON o.industry ILIKE otf.organization_type
-- JOIN features f ON otf.feature_key = f.feature_key
-- WHERE f.feature_key = 'crm_pipeline' AND otf.is_enabled = true;
