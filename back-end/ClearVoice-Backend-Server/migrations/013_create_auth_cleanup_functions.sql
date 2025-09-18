-- Migration: Create database functions for robust auth user cleanup
-- Description: Add helper functions for identifying and cleaning orphaned auth records

-- Function to get orphaned auth users by email
CREATE OR REPLACE FUNCTION get_orphaned_auth_users_by_email(email_param TEXT)
RETURNS TABLE(id UUID, email TEXT, created_at TIMESTAMPTZ) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT au.id, au.email, au.created_at
    FROM auth.users au
    LEFT JOIN public.users u ON au.id = u.id
    WHERE au.email = email_param
      AND u.id IS NULL;
END;
$$;

-- Function to get all orphaned auth users (for bulk cleanup)
CREATE OR REPLACE FUNCTION get_all_orphaned_auth_users()
RETURNS TABLE(id UUID, email TEXT, created_at TIMESTAMPTZ) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT au.id, au.email, au.created_at
    FROM auth.users au
    LEFT JOIN public.users u ON au.id = u.id
    WHERE u.id IS NULL
    ORDER BY au.created_at DESC;
END;
$$;

-- Function to check user consistency across auth and public tables
CREATE OR REPLACE FUNCTION check_user_consistency()
RETURNS TABLE(
    status TEXT,
    auth_count BIGINT,
    public_count BIGINT,
    orphaned_auth_count BIGINT,
    orphaned_public_count BIGINT
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    auth_total BIGINT;
    public_total BIGINT;
    orphaned_auth BIGINT;
    orphaned_public BIGINT;
BEGIN
    -- Count auth users
    SELECT COUNT(*) INTO auth_total FROM auth.users;
    
    -- Count public users
    SELECT COUNT(*) INTO public_total FROM public.users;
    
    -- Count orphaned auth users (auth.users without public.users)
    SELECT COUNT(*) INTO orphaned_auth
    FROM auth.users au
    LEFT JOIN public.users u ON au.id = u.id
    WHERE u.id IS NULL;
    
    -- Count orphaned public users (public.users without auth.users)
    SELECT COUNT(*) INTO orphaned_public
    FROM public.users u
    LEFT JOIN auth.users au ON u.id = au.id
    WHERE au.id IS NULL;
    
    RETURN QUERY SELECT 
        'consistency_check'::TEXT,
        auth_total,
        public_total,
        orphaned_auth,
        orphaned_public;
END;
$$;

-- Function to safely create user with atomic-like behavior
-- This function ensures both auth and public user records are consistent
CREATE OR REPLACE FUNCTION ensure_user_consistency(
    user_id UUID,
    user_email TEXT,
    user_full_name TEXT,
    user_username TEXT DEFAULT NULL,
    user_system_role TEXT DEFAULT 'user'
)
RETURNS TABLE(success BOOLEAN, message TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    auth_exists BOOLEAN := FALSE;
    public_exists BOOLEAN := FALSE;
BEGIN
    -- Check if auth user exists
    SELECT EXISTS(SELECT 1 FROM auth.users WHERE id = user_id) INTO auth_exists;
    
    -- Check if public user exists
    SELECT EXISTS(SELECT 1 FROM public.users WHERE id = user_id) INTO public_exists;
    
    -- If both exist, user is consistent
    IF auth_exists AND public_exists THEN
        RETURN QUERY SELECT TRUE, 'User already exists and is consistent';
        RETURN;
    END IF;
    
    -- If only auth exists, create public user
    IF auth_exists AND NOT public_exists THEN
        INSERT INTO public.users (
            id, email, full_name, username, system_role, status, created_at, updated_at
        ) VALUES (
            user_id, 
            user_email, 
            user_full_name, 
            user_username, 
            user_system_role::public.system_role_enum,
            'pending_verification',
            NOW(),
            NOW()
        );
        
        RETURN QUERY SELECT TRUE, 'Created missing public user record';
        RETURN;
    END IF;
    
    -- If only public exists (unusual), return warning
    IF NOT auth_exists AND public_exists THEN
        RETURN QUERY SELECT FALSE, 'Public user exists but auth user missing - manual intervention required';
        RETURN;
    END IF;
    
    -- If neither exists, return error
    RETURN QUERY SELECT FALSE, 'Neither auth nor public user exists';
END;
$$;

-- Grant necessary permissions
GRANT EXECUTE ON FUNCTION get_orphaned_auth_users_by_email(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION get_all_orphaned_auth_users() TO service_role;
GRANT EXECUTE ON FUNCTION check_user_consistency() TO service_role;
GRANT EXECUTE ON FUNCTION ensure_user_consistency(UUID, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- Log the creation
DO $$
BEGIN
    RAISE NOTICE 'Created auth cleanup functions: get_orphaned_auth_users_by_email, get_all_orphaned_auth_users, check_user_consistency, ensure_user_consistency';
END $$;