-- Migration 063: Create Feature Override Tables
-- This migration creates the organization_feature_overrides and feature_override_audit tables
-- that support the Developer Panel feature toggle system.

-- ============================================================================
-- 1. Create organization_feature_overrides table
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'organization_feature_overrides') THEN
    CREATE TABLE organization_feature_overrides (
      organization_id UUID NOT NULL,
      feature_key TEXT NOT NULL,
      enabled BOOLEAN NOT NULL DEFAULT false,
      overridden_by UUID,
      overridden_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMP WITH TIME ZONE,
      
      -- Composite primary key
      PRIMARY KEY (organization_id, feature_key),
      
      -- Foreign key constraints
      CONSTRAINT fk_organization_feature_overrides_organization
        FOREIGN KEY (organization_id)
        REFERENCES organizations(organization_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
      
      CONSTRAINT fk_organization_feature_overrides_feature
        FOREIGN KEY (feature_key)
        REFERENCES features(feature_key)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
      
      CONSTRAINT fk_organization_feature_overrides_user
        FOREIGN KEY (overridden_by)
        REFERENCES users(user_id)
        ON DELETE SET NULL
        ON UPDATE CASCADE
    );

    -- Create covering index for common queries
    CREATE INDEX idx_organization_feature_overrides_organization_time
      ON organization_feature_overrides(organization_id, overridden_at DESC);

    -- Create index for expired overrides cleanup
    CREATE INDEX idx_organization_feature_overrides_expires_at
      ON organization_feature_overrides(expires_at)
      WHERE expires_at IS NOT NULL;

    -- Add table comment
    COMMENT ON TABLE organization_feature_overrides IS 
      'Stores organization-specific feature flag overrides for development and testing purposes';

    RAISE NOTICE 'Created table: organization_feature_overrides';
  ELSE
    RAISE NOTICE 'Table organization_feature_overrides already exists, skipping creation';
  END IF;
END $$;

-- ============================================================================
-- 2. Create feature_override_audit table
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'feature_override_audit') THEN
    CREATE TABLE feature_override_audit (
      id BIGSERIAL PRIMARY KEY,
      organization_id UUID NOT NULL,
      feature_key TEXT NOT NULL,
      previous_state BOOLEAN,
      new_state BOOLEAN NOT NULL,
      changed_by UUID,
      changed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
      reason TEXT,
      
      -- Foreign key constraints
      CONSTRAINT fk_feature_override_audit_organization
        FOREIGN KEY (organization_id)
        REFERENCES organizations(organization_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
      
      CONSTRAINT fk_feature_override_audit_feature
        FOREIGN KEY (feature_key)
        REFERENCES features(feature_key)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
      
      CONSTRAINT fk_feature_override_audit_user
        FOREIGN KEY (changed_by)
        REFERENCES users(user_id)
        ON DELETE SET NULL
        ON UPDATE CASCADE
    );

    -- Create covering index for audit queries
    CREATE INDEX idx_feature_override_audit_organization_time
      ON feature_override_audit(organization_id, changed_at DESC);

    -- Create index for feature-specific audit queries
    CREATE INDEX idx_feature_override_audit_feature_time
      ON feature_override_audit(feature_key, changed_at DESC);

    -- Add table comment
    COMMENT ON TABLE feature_override_audit IS 
      'Audit trail for all feature flag override changes made by developers and admins';

    RAISE NOTICE 'Created table: feature_override_audit';
  ELSE
    RAISE NOTICE 'Table feature_override_audit already exists, skipping creation';
  END IF;
END $$;

-- ============================================================================
-- 3. Enable RLS (Row Level Security) on both tables
-- ============================================================================

ALTER TABLE organization_feature_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE feature_override_audit ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 4. Create RLS policies for organization_feature_overrides
-- ============================================================================

-- Policy for service role (full access)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'organization_feature_overrides' 
    AND policyname = 'service_role_all_organization_feature_overrides'
  ) THEN
    CREATE POLICY service_role_all_organization_feature_overrides
      ON organization_feature_overrides
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- Policy for authenticated users (read access to their organization's overrides)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'organization_feature_overrides' 
    AND policyname = 'users_read_own_org_overrides'
  ) THEN
    CREATE POLICY users_read_own_org_overrides
      ON organization_feature_overrides
      FOR SELECT
      TO authenticated
      USING (
        organization_id IN (
          SELECT organization_id 
          FROM user_organizations 
          WHERE user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- Policy for admins to manage overrides
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'organization_feature_overrides' 
    AND policyname = 'admins_manage_org_overrides'
  ) THEN
    CREATE POLICY admins_manage_org_overrides
      ON organization_feature_overrides
      FOR ALL
      TO authenticated
      USING (
        organization_id IN (
          SELECT uo.organization_id 
          FROM user_organizations uo
          JOIN user_roles ur ON uo.user_id = ur.user_id AND uo.organization_id = ur.organization_id
          JOIN roles r ON ur.role_id = r.role_id
          WHERE uo.user_id = auth.uid()
          AND r.slug IN ('owner', 'admin')
        )
      )
      WITH CHECK (
        organization_id IN (
          SELECT uo.organization_id 
          FROM user_organizations uo
          JOIN user_roles ur ON uo.user_id = ur.user_id AND uo.organization_id = ur.organization_id
          JOIN roles r ON ur.role_id = r.role_id
          WHERE uo.user_id = auth.uid()
          AND r.slug IN ('owner', 'admin')
        )
      );
  END IF;
END $$;

-- ============================================================================
-- 5. Create RLS policies for feature_override_audit
-- ============================================================================

-- Policy for service role (full access)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'feature_override_audit' 
    AND policyname = 'service_role_all_feature_override_audit'
  ) THEN
    CREATE POLICY service_role_all_feature_override_audit
      ON feature_override_audit
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- Policy for authenticated users (read access to their organization's audit logs)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'feature_override_audit' 
    AND policyname = 'users_read_own_org_audit'
  ) THEN
    CREATE POLICY users_read_own_org_audit
      ON feature_override_audit
      FOR SELECT
      TO authenticated
      USING (
        organization_id IN (
          SELECT organization_id 
          FROM user_organizations 
          WHERE user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- Policy for admins to insert audit records
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'feature_override_audit' 
    AND policyname = 'admins_insert_audit_records'
  ) THEN
    CREATE POLICY admins_insert_audit_records
      ON feature_override_audit
      FOR INSERT
      TO authenticated
      WITH CHECK (
        organization_id IN (
          SELECT uo.organization_id 
          FROM user_organizations uo
          JOIN user_roles ur ON uo.user_id = ur.user_id AND uo.organization_id = ur.organization_id
          JOIN roles r ON ur.role_id = r.role_id
          WHERE uo.user_id = auth.uid()
          AND r.slug IN ('owner', 'admin')
        )
      );
  END IF;
END $$;

-- ============================================================================
-- Migration complete
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE '✅ Migration 063: Feature override tables created successfully';
  RAISE NOTICE '   - organization_feature_overrides table with composite PK and foreign keys';
  RAISE NOTICE '   - feature_override_audit table with audit trail';
  RAISE NOTICE '   - RLS policies for secure access control';
  RAISE NOTICE '   - Covering indexes for performance optimization';
END $$;
