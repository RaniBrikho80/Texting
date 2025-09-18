-- Migration: Create helper function to check auth user verification status
-- This function allows the service role to check auth.users table safely

-- Create a function to get auth user verification status
CREATE OR REPLACE FUNCTION get_auth_user_verification_status(user_id_param UUID)
RETURNS TABLE(email_confirmed_at TIMESTAMPTZ)
LANGUAGE SQL
SECURITY DEFINER
SET search_path = auth, pg_temp
AS $$
  SELECT users.email_confirmed_at
  FROM auth.users
  WHERE users.id = user_id_param;
$$;

-- Grant execute permission to service role
GRANT EXECUTE ON FUNCTION get_auth_user_verification_status(UUID) TO service_role;

-- Also create a function to sync user verification status from auth to public
CREATE OR REPLACE FUNCTION sync_user_verification_status(user_id_param UUID)
RETURNS TABLE(success BOOLEAN, verified BOOLEAN, email_confirmed_at TIMESTAMPTZ, status TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, public, pg_temp
AS $$
DECLARE
    auth_user_record RECORD;
    public_user_record RECORD;
    is_verified BOOLEAN;
    updated_status TEXT;
BEGIN
    -- Get auth user data
    SELECT users.email_confirmed_at INTO auth_user_record
    FROM auth.users
    WHERE users.id = user_id_param;
    
    -- Get public user data
    SELECT status INTO public_user_record
    FROM public.users
    WHERE id = user_id_param;
    
    -- Determine verification status
    is_verified := auth_user_record.email_confirmed_at IS NOT NULL;
    
    -- Update public users table if verified but status is still pending
    IF is_verified AND public_user_record.status = 'pending_verification' THEN
        UPDATE public.users 
        SET status = 'active', updated_at = NOW()
        WHERE id = user_id_param AND status = 'pending_verification';
        updated_status := 'active';
    ELSE
        updated_status := public_user_record.status;
    END IF;
    
    -- Return the result
    RETURN QUERY SELECT 
        true as success,
        is_verified as verified,
        auth_user_record.email_confirmed_at as email_confirmed_at,
        updated_status as status;
END;
$$;

-- Grant execute permission to service role
GRANT EXECUTE ON FUNCTION sync_user_verification_status(UUID) TO service_role;