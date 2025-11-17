-- =====================================================
-- Update Lojiq CRM to Internal-Only Feature
-- =====================================================
-- This migration updates the existing lojiq_clients table
-- from organization-scoped to internal-only (no organization_id)
-- Run this in the Supabase SQL Editor

-- Step 1: Drop existing RLS policies
DROP POLICY IF EXISTS "Users can view their organization's clients" ON public.lojiq_clients;
DROP POLICY IF EXISTS "Users can insert clients to their organization" ON public.lojiq_clients;
DROP POLICY IF EXISTS "Users can update their organization's clients" ON public.lojiq_clients;
DROP POLICY IF EXISTS "Users can delete their organization's clients" ON public.lojiq_clients;
DROP POLICY IF EXISTS "Service role has full access to clients" ON public.lojiq_clients;

-- Step 2: Drop organization-related constraints and indexes
ALTER TABLE public.lojiq_clients DROP CONSTRAINT IF EXISTS lojiq_clients_organization_id_client_id_key;
ALTER TABLE public.lojiq_clients DROP CONSTRAINT IF EXISTS lojiq_clients_organization_id_fkey;
DROP INDEX IF EXISTS idx_lojiq_clients_organization_id;

-- Step 3: Drop the organization_id column
ALTER TABLE public.lojiq_clients DROP COLUMN IF EXISTS organization_id;

-- Step 4: Ensure client_id is unique (was only unique per organization before)
ALTER TABLE public.lojiq_clients ADD CONSTRAINT lojiq_clients_client_id_unique UNIQUE (client_id);

-- Step 5: Create helper function to check if user is Lojiq internal staff
CREATE OR REPLACE FUNCTION is_lojiq_internal_staff()
RETURNS BOOLEAN AS $$
BEGIN
  -- Check if user has a 'lojiq_internal', 'super_admin', or 'master_admin' role
  -- First check public.user_roles table (if it exists)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_roles') THEN
    RETURN EXISTS (
      SELECT 1 
      FROM public.user_roles 
      WHERE user_id = auth.uid() 
      AND user_role IN ('super_admin', 'master_admin', 'lojiq_internal')
    );
  END IF;
  
  -- Fallback: check public.users table for system_role
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
    RETURN EXISTS (
      SELECT 1 
      FROM public.users 
      WHERE id = auth.uid() 
      AND system_role IN ('super_admin', 'master_admin', 'lojiq_internal')
    );
  END IF;
  
  -- If neither table exists, deny access
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 6: Create new RLS policies for internal-only access
CREATE POLICY "Lojiq internal staff can view CRM clients"
  ON public.lojiq_clients
  FOR SELECT
  USING (is_lojiq_internal_staff());

CREATE POLICY "Lojiq internal staff can insert CRM clients"
  ON public.lojiq_clients
  FOR INSERT
  WITH CHECK (is_lojiq_internal_staff());

CREATE POLICY "Lojiq internal staff can update CRM clients"
  ON public.lojiq_clients
  FOR UPDATE
  USING (is_lojiq_internal_staff());

CREATE POLICY "Lojiq internal staff can delete CRM clients"
  ON public.lojiq_clients
  FOR DELETE
  USING (is_lojiq_internal_staff());

-- Service role policy (for backend operations)
CREATE POLICY "Service role has full access to clients"
  ON public.lojiq_clients
  FOR ALL
  USING (auth.jwt()->>'role' = 'service_role')
  WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- Step 7: Update permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lojiq_clients TO authenticated;
GRANT ALL ON public.lojiq_clients TO service_role;

-- Step 8: Update table comment
COMMENT ON TABLE public.lojiq_clients IS 'Internal CRM for Lojiq staff to track client organizations - NOT multi-tenant';

-- Migration complete!
SELECT 'Migration complete! The lojiq_clients table is now internal-only.' AS status;
