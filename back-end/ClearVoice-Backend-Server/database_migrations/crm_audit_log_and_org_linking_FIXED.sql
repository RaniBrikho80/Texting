-- ============================================================================
-- CRM Audit Log and Organization Linking Migration (FIXED)
-- Created: 2025-11-18
-- Purpose: Add audit logging for CRM client changes and link clients to platform organizations
-- Fixed: RLS policies now use JWT claims instead of querying auth.users table
-- ============================================================================

-- 1. Drop existing policies if they exist (in case you're re-running this)
DROP POLICY IF EXISTS "Internal staff can view audit logs" ON lojiq_client_audit_log;
DROP POLICY IF EXISTS "Internal staff can create audit logs" ON lojiq_client_audit_log;

-- 2. Create improved RLS policies that use JWT claims instead of auth.users table
CREATE POLICY "Internal staff can view audit logs"
ON lojiq_client_audit_log
FOR SELECT
TO authenticated
USING (
  (current_setting('request.jwt.claims', true)::json->>'system_role') IN ('super_admin', 'master_admin', 'lojiq_internal')
);

CREATE POLICY "Internal staff can create audit logs"
ON lojiq_client_audit_log
FOR INSERT
TO authenticated
WITH CHECK (
  (current_setting('request.jwt.claims', true)::json->>'system_role') IN ('super_admin', 'master_admin', 'lojiq_internal')
);

-- ============================================================================
-- Migration Complete
-- ============================================================================
-- To apply this fix:
-- 1. Copy this entire SQL file
-- 2. Open your Supabase SQL Editor
-- 3. Paste and execute the SQL
-- 
-- This will drop the old problematic policies and create new ones that work correctly.
-- ============================================================================
