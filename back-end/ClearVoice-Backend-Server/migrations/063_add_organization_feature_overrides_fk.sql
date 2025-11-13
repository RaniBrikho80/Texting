-- Migration: Add foreign key constraint for organization_feature_overrides
-- Date: 2025-11-13
-- Description: Fixes the relationship between organization_feature_overrides and features tables
-- Error Fixed: "Could not find a relationship between 'organization_feature_overrides' and 'features' in the schema cache"

-- This migration should be executed manually in the Supabase SQL Editor

-- First, check if the constraint already exists
DO $$ 
BEGIN
    -- Check if the foreign key constraint exists
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.table_constraints 
        WHERE constraint_name = 'organization_feature_overrides_feature_key_fkey'
        AND table_name = 'organization_feature_overrides'
    ) THEN
        -- Add the foreign key constraint
        ALTER TABLE organization_feature_overrides
        ADD CONSTRAINT organization_feature_overrides_feature_key_fkey
        FOREIGN KEY (feature_key)
        REFERENCES features(feature_key)
        ON DELETE CASCADE
        ON UPDATE CASCADE;
        
        RAISE NOTICE 'Foreign key constraint added successfully';
    ELSE
        RAISE NOTICE 'Foreign key constraint already exists';
    END IF;
END $$;

-- Verify the constraint was created
SELECT 
    tc.constraint_name, 
    tc.table_name, 
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name 
FROM 
    information_schema.table_constraints AS tc 
    JOIN information_schema.key_column_usage AS kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage AS ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY' 
    AND tc.table_name = 'organization_feature_overrides'
    AND kcu.column_name = 'feature_key';
