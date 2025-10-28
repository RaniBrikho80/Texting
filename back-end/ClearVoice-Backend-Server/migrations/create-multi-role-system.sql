-- Migration: Create Multi-Role System for Users
-- Purpose: Allow users to have multiple system roles simultaneously
-- Date: 2025-01-XX
-- Instructions: Run this SQL in Supabase SQL Editor

-- ====================================================================
-- STEP 1: Create user_system_roles junction table
-- ====================================================================

CREATE TABLE IF NOT EXISTS user_system_roles (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_name VARCHAR(50) NOT NULL,
    assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure unique user-role combinations
    CONSTRAINT unique_user_role UNIQUE (user_id, role_name),
    
    -- Ensure valid role names
    CONSTRAINT valid_role_name CHECK (
        role_name IN (
            'user',
            'beta_tester',
            'developer',
            'prompt_engineer',
            'support_agent',
            'client_portal_admin',
            'admin',
            'master_admin'
        )
    )
);

-- Add indexes for performance
CREATE INDEX idx_user_system_roles_user_id ON user_system_roles(user_id);
CREATE INDEX idx_user_system_roles_role_name ON user_system_roles(role_name);
CREATE INDEX idx_user_system_roles_assigned_by ON user_system_roles(assigned_by);

-- Add updated_at trigger
CREATE OR REPLACE FUNCTION update_user_system_roles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_user_system_roles_updated_at
    BEFORE UPDATE ON user_system_roles
    FOR EACH ROW
    EXECUTE FUNCTION update_user_system_roles_updated_at();

-- ====================================================================
-- STEP 2: Migrate existing system_role data to user_system_roles
-- ====================================================================

-- Migrate all users' current system_role to the new table
-- This ensures backward compatibility
INSERT INTO user_system_roles (user_id, role_name, assigned_by, notes)
SELECT 
    id as user_id,
    system_role as role_name,
    NULL as assigned_by,  -- NULL indicates auto-migration
    'Auto-migrated from legacy system_role column' as notes
FROM users
WHERE system_role IS NOT NULL
ON CONFLICT (user_id, role_name) DO NOTHING;

-- ====================================================================
-- STEP 3: Create helper functions for role management
-- ====================================================================

-- Function to check if a user has a specific role (checks both old and new)
CREATE OR REPLACE FUNCTION user_has_role(p_user_id UUID, p_role_name VARCHAR)
RETURNS BOOLEAN AS $$
DECLARE
    has_role BOOLEAN;
BEGIN
    -- Check new user_system_roles table
    SELECT EXISTS (
        SELECT 1 
        FROM user_system_roles 
        WHERE user_id = p_user_id 
        AND role_name = p_role_name
    ) INTO has_role;
    
    -- If found in new table, return true
    IF has_role THEN
        RETURN TRUE;
    END IF;
    
    -- Fallback: check legacy system_role column for backward compatibility
    SELECT EXISTS (
        SELECT 1 
        FROM users 
        WHERE id = p_user_id 
        AND system_role = p_role_name
    ) INTO has_role;
    
    RETURN has_role;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get all roles for a user
CREATE OR REPLACE FUNCTION get_user_roles(p_user_id UUID)
RETURNS TABLE(role_name VARCHAR, source VARCHAR) AS $$
BEGIN
    RETURN QUERY
    -- Get roles from new table
    SELECT 
        usr.role_name::VARCHAR,
        'user_system_roles'::VARCHAR as source
    FROM user_system_roles usr
    WHERE usr.user_id = p_user_id
    
    UNION
    
    -- Get legacy role if it exists and isn't already in new table
    SELECT 
        u.system_role::VARCHAR,
        'legacy_system_role'::VARCHAR as source
    FROM users u
    WHERE u.id = p_user_id
    AND u.system_role IS NOT NULL
    AND NOT EXISTS (
        SELECT 1 FROM user_system_roles usr2 
        WHERE usr2.user_id = u.id 
        AND usr2.role_name = u.system_role
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ====================================================================
-- STEP 4: Add Row Level Security (RLS)
-- ====================================================================

ALTER TABLE user_system_roles ENABLE ROW LEVEL SECURITY;

-- Allow users to read their own roles
CREATE POLICY "Users can view their own roles"
    ON user_system_roles
    FOR SELECT
    USING (
        user_id = auth.uid()
    );

-- Allow master admins to view all roles
CREATE POLICY "Master admins can view all roles"
    ON user_system_roles
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND system_role = 'master_admin'
        )
        OR
        EXISTS (
            SELECT 1 FROM user_system_roles usr
            WHERE usr.user_id = auth.uid()
            AND usr.role_name = 'master_admin'
        )
    );

-- Allow master admins to insert roles
CREATE POLICY "Master admins can assign roles"
    ON user_system_roles
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND system_role = 'master_admin'
        )
        OR
        EXISTS (
            SELECT 1 FROM user_system_roles usr
            WHERE usr.user_id = auth.uid()
            AND usr.role_name = 'master_admin'
        )
    );

-- Allow master admins to delete roles
CREATE POLICY "Master admins can remove roles"
    ON user_system_roles
    FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND system_role = 'master_admin'
        )
        OR
        EXISTS (
            SELECT 1 FROM user_system_roles usr
            WHERE usr.user_id = auth.uid()
            AND usr.role_name = 'master_admin'
        )
    );

-- Allow master admins to update roles
CREATE POLICY "Master admins can update roles"
    ON user_system_roles
    FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND system_role = 'master_admin'
        )
        OR
        EXISTS (
            SELECT 1 FROM user_system_roles usr
            WHERE usr.user_id = auth.uid()
            AND usr.role_name = 'master_admin'
        )
    );

-- ====================================================================
-- VERIFICATION QUERIES (Run these to verify migration worked)
-- ====================================================================

-- Check total roles migrated
-- SELECT COUNT(*) as total_roles_migrated FROM user_system_roles;

-- Check roles per user
-- SELECT u.email, u.system_role as legacy_role, array_agg(usr.role_name) as new_roles
-- FROM users u
-- LEFT JOIN user_system_roles usr ON usr.user_id = u.id
-- GROUP BY u.id, u.email, u.system_role
-- ORDER BY u.email;

-- Test the helper functions
-- SELECT user_has_role('USER_ID_HERE', 'prompt_engineer');
-- SELECT * FROM get_user_roles('USER_ID_HERE');

-- ====================================================================
-- NOTES
-- ====================================================================
-- 1. The legacy 'system_role' column in users table is KEPT for backward compatibility
-- 2. New code should check user_system_roles table FIRST, then fall back to system_role
-- 3. Users can now have multiple roles: e.g., prompt_engineer + support_agent
-- 4. Master admins retain full access through both legacy column and new table
-- 5. RLS policies ensure only master admins can modify role assignments
