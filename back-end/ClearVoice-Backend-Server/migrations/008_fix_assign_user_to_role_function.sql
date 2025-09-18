-- Fix the assign_user_to_role function to match the actual user_roles table schema
-- The table has: id, user_id, role_id, organization_id, assigned_by, assigned_at, expires_at, is_active, notes

CREATE OR REPLACE FUNCTION public.assign_user_to_role(
    p_user_id uuid, 
    p_role_id uuid, 
    p_organization_id uuid, 
    p_assigned_by uuid DEFAULT NULL::uuid, 
    p_expires_at timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS uuid
LANGUAGE plpgsql
AS $function$
DECLARE
    v_user_role_id UUID;
    v_role_name TEXT;
    v_existing_role_id UUID;
BEGIN
    -- Get role name for logging
    SELECT name INTO v_role_name FROM roles WHERE id = p_role_id;
    
    -- Check if user already has an active role in this organization
    SELECT id INTO v_existing_role_id
    FROM user_roles 
    WHERE user_id = p_user_id 
      AND organization_id = p_organization_id 
      AND is_active = true;

    -- If user has an existing active role, deactivate it
    IF v_existing_role_id IS NOT NULL THEN
        UPDATE user_roles 
        SET is_active = false
        WHERE id = v_existing_role_id;
        
        RAISE NOTICE 'Deactivated existing role for user % in organization %', p_user_id, p_organization_id;
    END IF;

    -- Create new role assignment
    INSERT INTO user_roles (
        id,
        user_id,
        role_id,
        organization_id,
        assigned_by,
        assigned_at,
        expires_at,
        is_active
    ) VALUES (
        gen_random_uuid(),
        p_user_id,
        p_role_id,
        p_organization_id,
        p_assigned_by,
        NOW(),
        p_expires_at,
        true
    ) RETURNING id INTO v_user_role_id;

    RAISE NOTICE 'Assigned role % to user % in organization %', v_role_name, p_user_id, p_organization_id;
    
    RETURN v_user_role_id;
    
EXCEPTION
    WHEN others THEN
        RAISE EXCEPTION 'Failed to assign role: %', SQLERRM;
END;
$function$;