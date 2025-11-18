-- ============================================================================
-- CRM Audit Log and Organization Linking Migration
-- Created: 2025-11-17
-- Purpose: Add audit logging for CRM client changes and link clients to platform organizations
-- ============================================================================

-- 1. Create audit log table
CREATE TABLE IF NOT EXISTS lojiq_client_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES lojiq_clients(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  user_email TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('create', 'update', 'delete')),
  field_changes JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_audit_log_client_id ON lojiq_client_audit_log(client_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_user_id ON lojiq_client_audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON lojiq_client_audit_log(created_at DESC);

-- 2. Add organization_id column to lojiq_clients table
ALTER TABLE lojiq_clients 
ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;

-- Add index for organization lookups
CREATE INDEX IF NOT EXISTS idx_lojiq_clients_organization_id ON lojiq_clients(organization_id);

-- 3. Enable RLS on audit log table
ALTER TABLE lojiq_client_audit_log ENABLE ROW LEVEL SECURITY;

-- 4. Create RLS policy for audit log - only internal staff can read
CREATE POLICY "Internal staff can view audit logs"
ON lojiq_client_audit_log
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM auth.users
    WHERE auth.users.id = auth.uid()
    AND (
      auth.users.raw_user_meta_data->>'system_role' = 'super_admin'
      OR auth.users.raw_user_meta_data->>'system_role' = 'master_admin'
      OR auth.users.raw_user_meta_data->>'system_role' = 'lojiq_internal'
    )
  )
);

-- 5. Create RLS policy for audit log - only internal staff can insert
CREATE POLICY "Internal staff can create audit logs"
ON lojiq_client_audit_log
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM auth.users
    WHERE auth.users.id = auth.uid()
    AND (
      auth.users.raw_user_meta_data->>'system_role' = 'super_admin'
      OR auth.users.raw_user_meta_data->>'system_role' = 'master_admin'
      OR auth.users.raw_user_meta_data->>'system_role' = 'lojiq_internal'
    )
  )
);

-- 6. Add comment documentation
COMMENT ON TABLE lojiq_client_audit_log IS 'Audit trail for all changes made to CRM client records. Tracks who made changes, when, and what was modified.';
COMMENT ON COLUMN lojiq_clients.organization_id IS 'Optional link to a platform organization for this client. Allows displaying org metrics and info in the CRM.';

-- ============================================================================
-- Migration Complete
-- ============================================================================
