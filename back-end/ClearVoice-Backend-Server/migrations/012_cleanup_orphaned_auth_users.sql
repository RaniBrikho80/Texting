-- Migration: Cleanup orphaned auth users
-- Description: Remove auth.users records that don't have corresponding public.users records
-- This fixes registration issues caused by incomplete user creation processes

-- First, let's see what we're cleaning up
DO $$
DECLARE
    orphaned_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO orphaned_count
    FROM auth.users au 
    LEFT JOIN public.users u ON au.id = u.id 
    WHERE u.id IS NULL;
    
    RAISE NOTICE 'Found % orphaned auth user records to clean up', orphaned_count;
END $$;

-- Delete orphaned auth users that don't have corresponding public user records
DELETE FROM auth.users 
WHERE id IN (
    SELECT au.id 
    FROM auth.users au 
    LEFT JOIN public.users u ON au.id = u.id 
    WHERE u.id IS NULL
);

-- Verify cleanup
DO $$
DECLARE
    remaining_count INTEGER;
    auth_count INTEGER;
    public_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO auth_count FROM auth.users;
    SELECT COUNT(*) INTO public_count FROM public.users;
    SELECT COUNT(*) INTO remaining_count
    FROM auth.users au 
    LEFT JOIN public.users u ON au.id = u.id 
    WHERE u.id IS NULL;
    
    RAISE NOTICE 'After cleanup: % auth users, % public users, % orphaned records remaining', 
                 auth_count, public_count, remaining_count;
END $$;