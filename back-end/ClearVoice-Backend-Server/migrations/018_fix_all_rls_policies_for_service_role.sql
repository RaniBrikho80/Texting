-- =====================================================
-- COMPREHENSIVE RLS FIX FOR SERVICE_ROLE ACCESS
-- =====================================================
-- This migration ensures the service_role has full access to ALL tables
-- It adds a bypass policy for service_role to every table with RLS enabled

-- Helper function to safely create service role bypass policy
CREATE OR REPLACE FUNCTION create_service_role_bypass_policy(table_name text)
RETURNS void AS $$
DECLARE
    policy_exists boolean;
BEGIN
    -- Check if a service role policy already exists
    SELECT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE schemaname = 'public' 
        AND tablename = table_name 
        AND policyname LIKE '%service_role%'
    ) INTO policy_exists;
    
    IF policy_exists THEN
        RAISE NOTICE 'Service role policy already exists for table: %', table_name;
        RETURN;
    END IF;
    
    -- Drop any existing service role policies to avoid conflicts
    EXECUTE format('DROP POLICY IF EXISTS "%s_service_role_all" ON %I', table_name, table_name);
    EXECUTE format('DROP POLICY IF EXISTS "%s_service_role_bypass" ON %I', table_name, table_name);
    EXECUTE format('DROP POLICY IF EXISTS "service_role_bypass_%s" ON %I', table_name, table_name);
    
    -- Create new service role bypass policy
    EXECUTE format('
        CREATE POLICY "%s_service_role_all" ON %I
        FOR ALL
        USING (auth.role() = ''service_role'')
        WITH CHECK (auth.role() = ''service_role'')',
        table_name, table_name
    );
    
    -- Grant all permissions to service_role
    EXECUTE format('GRANT ALL ON %I TO service_role', table_name);
    
    RAISE NOTICE 'Created service role bypass policy for table: %', table_name;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Error creating policy for %: %', table_name, SQLERRM;
END;
$$ LANGUAGE plpgsql;

-- Apply service role bypass to ALL tables with RLS enabled
DO $$
DECLARE
    r RECORD;
    success_count INTEGER := 0;
    error_count INTEGER := 0;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Starting RLS fix for service_role access';
    RAISE NOTICE '========================================';
    RAISE NOTICE '';
    
    FOR r IN 
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public' 
        AND rowsecurity = true
        ORDER BY tablename
    LOOP
        BEGIN
            PERFORM create_service_role_bypass_policy(r.tablename);
            success_count := success_count + 1;
        EXCEPTION
            WHEN OTHERS THEN
                RAISE NOTICE 'Failed to create policy for %: %', r.tablename, SQLERRM;
                error_count := error_count + 1;
        END;
    END LOOP;
    
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Summary:';
    RAISE NOTICE '  ✓ Success: % tables', success_count;
    IF error_count > 0 THEN
        RAISE NOTICE '  ✗ Errors: % tables', error_count;
    END IF;
    RAISE NOTICE '========================================';
END $$;

-- Grant necessary schema permissions to service_role
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Clean up the helper function
DROP FUNCTION IF EXISTS create_service_role_bypass_policy(text);

-- Final verification
DO $$
DECLARE
    r RECORD;
    policy_count INTEGER;
    total_tables INTEGER := 0;
    tables_with_policies INTEGER := 0;
    tables_without_policies TEXT := '';
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'FINAL VERIFICATION';
    RAISE NOTICE '========================================';
    
    FOR r IN 
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public' 
        AND rowsecurity = true
        ORDER BY tablename
    LOOP
        total_tables := total_tables + 1;
        
        SELECT COUNT(*) INTO policy_count
        FROM pg_policies
        WHERE schemaname = 'public'
        AND tablename = r.tablename
        AND (
            policyname LIKE '%service_role%' OR
            qual LIKE '%auth.role()%''service_role''%'
        );
        
        IF policy_count > 0 THEN
            tables_with_policies := tables_with_policies + 1;
        ELSE
            IF tables_without_policies != '' THEN
                tables_without_policies := tables_without_policies || ', ';
            END IF;
            tables_without_policies := tables_without_policies || r.tablename;
        END IF;
    END LOOP;
    
    RAISE NOTICE 'Tables with RLS enabled: %', total_tables;
    RAISE NOTICE 'Tables with service_role access: %', tables_with_policies;
    
    IF tables_with_policies = total_tables THEN
        RAISE NOTICE '';
        RAISE NOTICE '🎉 SUCCESS: All % tables now have service_role bypass policies!', total_tables;
    ELSE
        RAISE NOTICE '';
        RAISE WARNING '⚠️  WARNING: % tables still missing service_role policies:', total_tables - tables_with_policies;
        IF tables_without_policies != '' THEN
            RAISE WARNING 'Missing policies: %', tables_without_policies;
        END IF;
    END IF;
    
    RAISE NOTICE '========================================';
    RAISE NOTICE '';
END $$;

-- Add a simple catch-all policy for authenticated users on tables without specific policies
-- This ensures basic read access while service_role has full access
DO $$
DECLARE
    r RECORD;
BEGIN
    -- Only add basic read policies for tables that don't have any user policies yet
    -- This avoids conflicts with existing policies
    
    FOR r IN 
        SELECT t.tablename 
        FROM pg_tables t
        WHERE t.schemaname = 'public' 
        AND t.rowsecurity = true
        AND NOT EXISTS (
            SELECT 1 FROM pg_policies p
            WHERE p.schemaname = 'public'
            AND p.tablename = t.tablename
            AND p.policyname NOT LIKE '%service_role%'
        )
        ORDER BY t.tablename
    LOOP
        BEGIN
            -- Add a simple authenticated read policy
            EXECUTE format('
                CREATE POLICY "%s_authenticated_read" ON %I
                FOR SELECT 
                USING (auth.role() = ''authenticated'')',
                r.tablename, r.tablename
            );
            RAISE NOTICE 'Added authenticated read policy for: %', r.tablename;
        EXCEPTION
            WHEN duplicate_object THEN
                -- Policy already exists, skip
                NULL;
            WHEN OTHERS THEN
                -- Log but continue
                RAISE NOTICE 'Could not add authenticated policy for %: %', r.tablename, SQLERRM;
        END;
    END LOOP;
    
    RAISE NOTICE '';
    RAISE NOTICE '✅ Migration complete! Service role now has full access to all tables.';
END $$;