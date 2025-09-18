-- Migration: 052_create_organization_approval_system.sql
-- Description: Create manual organization approval system
-- Date: 2025-09-12
-- Author: System Migration
--
-- This migration implements a comprehensive manual organization approval system
-- that requires admin approval before organizations can be fully activated.
-- The system includes approval workflow, history tracking, permissions management,
-- and notification integration while maintaining backward compatibility.

BEGIN;

-- =====================================================
-- MANUAL ORGANIZATION APPROVAL SYSTEM MIGRATION
-- =====================================================

-- 1. Update organizations table to support approval workflow
-- ========================================
-- Add approval status tracking to existing organizations table
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS approval_status VARCHAR(50) DEFAULT 'approved' 
CHECK (approval_status IN ('pending_approval', 'approved', 'rejected'));

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS approval_submitted_at TIMESTAMPTZ;

-- Add approval metadata for storing additional context
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS approval_metadata JSONB DEFAULT '{}';

-- Update existing organizations to approved status for backward compatibility
UPDATE organizations 
SET 
    approval_status = 'approved', 
    approved_at = created_at,
    approval_submitted_at = created_at
WHERE approval_status IS NULL OR approval_status = 'approved';

-- 2. Create organization_approval_requests table
-- ========================================
-- Tracks organization approval workflow with detailed context
CREATE TABLE IF NOT EXISTS organization_approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    submitted_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    
    -- Request status and priority
    status VARCHAR(50) NOT NULL DEFAULT 'pending' 
        CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
    priority VARCHAR(20) NOT NULL DEFAULT 'normal' 
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    
    -- Business context for approval
    business_justification TEXT,
    use_case_description TEXT,
    expected_monthly_usage JSONB DEFAULT '{}',
    compliance_requirements TEXT[] DEFAULT '{}',
    
    -- Approval workflow timestamps
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    approved_at TIMESTAMPTZ,
    rejected_at TIMESTAMPTZ,
    rejection_reason TEXT,
    
    -- Review notes and metadata
    review_notes TEXT,
    internal_notes TEXT,
    metadata JSONB DEFAULT '{}',
    
    -- Audit trail
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT valid_approval_dates
        CHECK (approved_at IS NULL OR approved_at >= submitted_at),
    CONSTRAINT valid_rejection_dates
        CHECK (rejected_at IS NULL OR rejected_at >= submitted_at),
    CONSTRAINT valid_expiry_date
        CHECK (expires_at IS NULL OR expires_at > submitted_at),
    CONSTRAINT approval_xor_rejection
        CHECK (
            (approved_at IS NULL AND rejected_at IS NULL) OR
            (approved_at IS NOT NULL AND rejected_at IS NULL) OR
            (approved_at IS NULL AND rejected_at IS NOT NULL)
        )
);

-- 3. Create organization_approval_history table
-- ========================================
-- Complete audit trail of all approval actions
CREATE TABLE IF NOT EXISTS organization_approval_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    approval_request_id UUID NOT NULL REFERENCES organization_approval_requests(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Action details
    action_type VARCHAR(50) NOT NULL 
        CHECK (action_type IN ('submitted', 'approved', 'rejected', 'expired', 'escalated', 'note_added', 'priority_changed')),
    performed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Action context
    old_status VARCHAR(50),
    new_status VARCHAR(50),
    reason TEXT,
    notes TEXT,
    metadata JSONB DEFAULT '{}',
    
    -- System tracking for security audit
    ip_address INET,
    user_agent TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Create organization_approval_permissions table
-- ========================================
-- Admin approval permissions and delegation management
CREATE TABLE IF NOT EXISTS organization_approval_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Permission scope
    can_approve_organizations BOOLEAN NOT NULL DEFAULT false,
    can_reject_organizations BOOLEAN NOT NULL DEFAULT false,
    can_view_all_requests BOOLEAN NOT NULL DEFAULT false,
    can_escalate_requests BOOLEAN NOT NULL DEFAULT false,
    can_bulk_approve BOOLEAN NOT NULL DEFAULT false,
    
    -- Approval limits and restrictions
    max_approval_amount_cents INTEGER, -- For future billing integration
    industry_restrictions TEXT[] DEFAULT '{}', -- Limit to specific industries
    organization_type_restrictions TEXT[] DEFAULT '{}', -- Limit to specific org types
    
    -- Time-based restrictions
    approval_hours JSONB DEFAULT '{}', -- When this admin can approve
    timezone VARCHAR(50) DEFAULT 'UTC',
    
    -- Delegation tracking
    delegated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    delegation_expires_at TIMESTAMPTZ,
    delegation_notes TEXT,
    
    -- Status and audit
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT valid_delegation
        CHECK (
            (delegated_by IS NULL AND delegation_expires_at IS NULL) OR
            (delegated_by IS NOT NULL AND delegation_expires_at IS NOT NULL)
        ),
    CONSTRAINT valid_approval_amount
        CHECK (max_approval_amount_cents IS NULL OR max_approval_amount_cents >= 0),
    CONSTRAINT has_approval_permissions
        CHECK (
            can_approve_organizations = true OR 
            can_reject_organizations = true OR 
            can_view_all_requests = true OR 
            can_escalate_requests = true OR 
            can_bulk_approve = true
        )
);

-- 5. Create performance-optimized indexes
-- ========================================

-- Organization approval requests indexes
CREATE INDEX IF NOT EXISTS idx_approval_requests_organization
    ON organization_approval_requests(organization_id);
-- Partial unique index to ensure only one pending request per organization
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_pending_request_per_org
    ON organization_approval_requests(organization_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_approval_requests_status_priority 
    ON organization_approval_requests(status, priority) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_approval_requests_submitted_at 
    ON organization_approval_requests(submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_requests_expires_at 
    ON organization_approval_requests(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_approval_requests_submitted_by 
    ON organization_approval_requests(submitted_by);
CREATE INDEX IF NOT EXISTS idx_approval_requests_reviewed_by 
    ON organization_approval_requests(reviewed_by) WHERE reviewed_by IS NOT NULL;

-- Organization approval history indexes
CREATE INDEX IF NOT EXISTS idx_approval_history_request_id 
    ON organization_approval_history(approval_request_id);
CREATE INDEX IF NOT EXISTS idx_approval_history_organization 
    ON organization_approval_history(organization_id);
CREATE INDEX IF NOT EXISTS idx_approval_history_performed_at 
    ON organization_approval_history(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_history_action_type 
    ON organization_approval_history(action_type, performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_history_performed_by 
    ON organization_approval_history(performed_by) WHERE performed_by IS NOT NULL;

-- Organization approval permissions indexes
CREATE INDEX IF NOT EXISTS idx_approval_permissions_user_id 
    ON organization_approval_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_approval_permissions_active 
    ON organization_approval_permissions(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_approval_permissions_can_approve 
    ON organization_approval_permissions(can_approve_organizations) WHERE can_approve_organizations = true;
CREATE INDEX IF NOT EXISTS idx_approval_permissions_delegation_expires 
    ON organization_approval_permissions(delegation_expires_at) WHERE delegation_expires_at IS NOT NULL;

-- Organizations table approval status index
CREATE INDEX IF NOT EXISTS idx_organizations_approval_status 
    ON organizations(approval_status, created_at DESC);

-- Composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_approval_requests_status_submitted 
    ON organization_approval_requests(status, submitted_at DESC) WHERE status IN ('pending', 'approved', 'rejected');
CREATE INDEX IF NOT EXISTS idx_approval_history_org_action_date 
    ON organization_approval_history(organization_id, action_type, performed_at DESC);

-- 6. Enable Row Level Security (RLS)
-- ========================================
ALTER TABLE organization_approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_approval_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_approval_permissions ENABLE ROW LEVEL SECURITY;

-- 7. Create RLS policies for data protection
-- ========================================

-- Service role bypass policies (for API operations)
CREATE POLICY "approval_requests_service_role_access" ON organization_approval_requests
    FOR ALL TO service_role USING (true);
CREATE POLICY "approval_history_service_role_access" ON organization_approval_history
    FOR ALL TO service_role USING (true);
CREATE POLICY "approval_permissions_service_role_access" ON organization_approval_permissions
    FOR ALL TO service_role USING (true);

-- Admin access policies for approval requests
CREATE POLICY "approval_requests_admin_access" ON organization_approval_requests
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM organization_approval_permissions oap
            WHERE oap.user_id = auth.uid() 
            AND oap.is_active = true
            AND (oap.can_view_all_requests = true OR oap.can_approve_organizations = true OR oap.can_reject_organizations = true)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM organization_approval_permissions oap
            WHERE oap.user_id = auth.uid() 
            AND oap.is_active = true
            AND (oap.can_approve_organizations = true OR oap.can_reject_organizations = true)
        )
    );

-- Organization member access for their own requests
CREATE POLICY "approval_requests_org_member_access" ON organization_approval_requests
    FOR SELECT TO authenticated
    USING (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur
            WHERE ur.user_id = auth.uid() AND ur.is_active = true
        )
    );

-- Admin access policies for approval history
CREATE POLICY "approval_history_admin_access" ON organization_approval_history
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM organization_approval_permissions oap
            WHERE oap.user_id = auth.uid() 
            AND oap.is_active = true
            AND oap.can_view_all_requests = true
        )
    );

-- Organization member access for their own approval history
CREATE POLICY "approval_history_org_member_access" ON organization_approval_history
    FOR SELECT TO authenticated
    USING (
        organization_id IN (
            SELECT ur.organization_id FROM user_roles ur
            WHERE ur.user_id = auth.uid() AND ur.is_active = true
        )
    );

-- Admin-only access for approval permissions
CREATE POLICY "approval_permissions_admin_access" ON organization_approval_permissions
    FOR ALL TO authenticated
    USING (
        -- Only master admins or users with permissions can view/modify
        auth.uid() IN (
            SELECT id FROM users WHERE system_role = 'master_admin'
        ) OR
        EXISTS (
            SELECT 1 FROM organization_approval_permissions oap
            WHERE oap.user_id = auth.uid() 
            AND oap.is_active = true
            AND oap.can_view_all_requests = true
        )
    )
    WITH CHECK (
        auth.uid() IN (
            SELECT id FROM users WHERE system_role = 'master_admin'
        )
    );

-- Users can view their own approval permissions
CREATE POLICY "approval_permissions_self_access" ON organization_approval_permissions
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

-- 8. Grant appropriate permissions
-- ========================================
GRANT ALL ON organization_approval_requests TO service_role;
GRANT SELECT, INSERT, UPDATE ON organization_approval_requests TO authenticated;

GRANT ALL ON organization_approval_history TO service_role;
GRANT SELECT, INSERT ON organization_approval_history TO authenticated;

GRANT ALL ON organization_approval_permissions TO service_role;
GRANT SELECT ON organization_approval_permissions TO authenticated;

-- 9. Create updated_at triggers
-- ========================================
CREATE OR REPLACE FUNCTION update_approval_request_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_approval_permissions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_organization_approval_requests_updated_at
    BEFORE UPDATE ON organization_approval_requests
    FOR EACH ROW EXECUTE FUNCTION update_approval_request_updated_at();

CREATE TRIGGER update_organization_approval_permissions_updated_at
    BEFORE UPDATE ON organization_approval_permissions
    FOR EACH ROW EXECUTE FUNCTION update_approval_permissions_updated_at();

-- 10. Create utility functions for approval workflow
-- ========================================

-- Function to automatically add approval history entry
CREATE OR REPLACE FUNCTION add_approval_history_entry(
    p_approval_request_id UUID,
    p_organization_id UUID,
    p_action_type VARCHAR(50),
    p_performed_by UUID DEFAULT NULL,
    p_old_status VARCHAR(50) DEFAULT NULL,
    p_new_status VARCHAR(50) DEFAULT NULL,
    p_reason TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
    history_id UUID;
BEGIN
    INSERT INTO organization_approval_history (
        approval_request_id,
        organization_id,
        action_type,
        performed_by,
        old_status,
        new_status,
        reason,
        notes,
        metadata
    ) VALUES (
        p_approval_request_id,
        p_organization_id,
        p_action_type,
        p_performed_by,
        p_old_status,
        p_new_status,
        p_reason,
        p_notes,
        p_metadata
    ) RETURNING id INTO history_id;
    
    RETURN history_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if a user can approve organizations
CREATE OR REPLACE FUNCTION can_user_approve_organizations(p_user_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    has_permission BOOLEAN := false;
BEGIN
    -- Check if user is master admin
    SELECT EXISTS(
        SELECT 1 FROM users 
        WHERE id = p_user_id AND system_role = 'master_admin'
    ) INTO has_permission;
    
    IF has_permission THEN
        RETURN true;
    END IF;
    
    -- Check if user has approval permissions
    SELECT EXISTS(
        SELECT 1 FROM organization_approval_permissions
        WHERE user_id = p_user_id 
        AND is_active = true
        AND can_approve_organizations = true
        AND (delegation_expires_at IS NULL OR delegation_expires_at > NOW())
    ) INTO has_permission;
    
    RETURN has_permission;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get pending approval requests count
CREATE OR REPLACE FUNCTION get_pending_approval_requests_count()
RETURNS INTEGER AS $$
DECLARE
    request_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO request_count
    FROM organization_approval_requests
    WHERE status = 'pending';
    
    RETURN request_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to expire old approval requests
CREATE OR REPLACE FUNCTION expire_old_approval_requests()
RETURNS INTEGER AS $$
DECLARE
    expired_count INTEGER := 0;
    expired_request RECORD;
BEGIN
    -- Update expired requests
    FOR expired_request IN 
        SELECT id, organization_id 
        FROM organization_approval_requests 
        WHERE status = 'pending' 
        AND expires_at IS NOT NULL 
        AND expires_at < NOW()
    LOOP
        -- Update request status
        UPDATE organization_approval_requests 
        SET status = 'expired', updated_at = NOW()
        WHERE id = expired_request.id;
        
        -- Add history entry
        PERFORM add_approval_history_entry(
            expired_request.id,
            expired_request.organization_id,
            'expired',
            NULL, -- System action
            'pending',
            'expired',
            'Request automatically expired',
            'Expired due to timeout'
        );
        
        expired_count := expired_count + 1;
    END LOOP;
    
    RETURN expired_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 11. Add approval-specific notification types
-- ========================================
INSERT INTO notification_types (
    name, 
    display_name, 
    description, 
    severity, 
    default_channels, 
    template_subject, 
    template_body, 
    template_variables, 
    is_system_type
) VALUES
(
    'organization_approval_requested',
    'Organization Approval Requested',
    'New organization requires approval from administrators',
    'warning',
    ARRAY['in_app', 'email']::delivery_channel[],
    'New Organization Approval Required - {{organization_name}}',
    'A new organization "{{organization_name}}" has been submitted for approval by {{user_name}} ({{user_email}}). Industry: {{industry}}, Type: {{organization_type}}. Please review and approve or reject this request.',
    '{"organization_name": "string", "user_name": "string", "user_email": "string", "industry": "string", "organization_type": "string", "submitted_date": "string", "request_id": "string"}',
    true
),
(
    'organization_approved',
    'Organization Approved',
    'Organization has been approved and activated',
    'success',
    ARRAY['in_app', 'email']::delivery_channel[],
    'Your Organization "{{organization_name}}" Has Been Approved',
    'Congratulations! Your organization "{{organization_name}}" has been approved by {{approved_by_name}} on {{approved_date}}. You can now access all features and services.',
    '{"organization_name": "string", "approved_date": "string", "approved_by_name": "string"}',
    true
),
(
    'organization_rejected',
    'Organization Rejected',
    'Organization request has been rejected',
    'warning',
    ARRAY['in_app', 'email']::delivery_channel[],
    'Your Organization Request Has Been Rejected',
    'Unfortunately, your organization request for "{{organization_name}}" has been rejected by {{rejected_by_name}} on {{rejected_date}}. Reason: {{rejection_reason}}. Please contact support for more information.',
    '{"organization_name": "string", "rejection_reason": "string", "rejected_date": "string", "rejected_by_name": "string"}',
    true
),
(
    'organization_approval_expiring',
    'Organization Approval Expiring',
    'Approval request is about to expire',
    'warning',
    ARRAY['in_app', 'email']::delivery_channel[],
    'Organization Approval Request Expiring Soon',
    'The approval request for organization "{{organization_name}}" submitted by {{user_name}} will expire in {{days_remaining}} days. Please review promptly to avoid automatic rejection.',
    '{"organization_name": "string", "days_remaining": "number", "user_name": "string"}',
    true
),
(
    'approval_permission_granted',
    'Approval Permission Granted',
    'User has been granted organization approval permissions',
    'info',
    ARRAY['in_app', 'email']::delivery_channel[],
    'Organization Approval Permissions Granted',
    'You have been granted organization approval permissions by {{granted_by_name}}. You can now review and approve organization requests.',
    '{"granted_by_name": "string", "permission_details": "string"}',
    true
)
ON CONFLICT (name) DO NOTHING;

-- 12. Grant initial approval permissions to master admins
-- ========================================
INSERT INTO organization_approval_permissions (
    user_id,
    can_approve_organizations,
    can_reject_organizations,
    can_view_all_requests,
    can_escalate_requests,
    can_bulk_approve
)
SELECT 
    id,
    true,
    true,
    true,
    true,
    true
FROM users 
WHERE system_role = 'master_admin'
ON CONFLICT DO NOTHING;

-- 13. Grant execute permissions on functions
-- ========================================
GRANT EXECUTE ON FUNCTION update_approval_request_updated_at() TO service_role;
GRANT EXECUTE ON FUNCTION update_approval_permissions_updated_at() TO service_role;
GRANT EXECUTE ON FUNCTION add_approval_history_entry(UUID, UUID, VARCHAR(50), UUID, VARCHAR(50), VARCHAR(50), TEXT, TEXT, JSONB) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION can_user_approve_organizations(UUID) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION get_pending_approval_requests_count() TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION expire_old_approval_requests() TO service_role;

-- 14. Add table and column comments for documentation
-- ========================================
COMMENT ON TABLE organization_approval_requests IS 'Tracks organization approval workflow with business context and review status';
COMMENT ON TABLE organization_approval_history IS 'Complete audit trail of all approval actions and status changes';
COMMENT ON TABLE organization_approval_permissions IS 'Admin approval permissions and delegation management';

-- Column comments for organization_approval_requests
COMMENT ON COLUMN organization_approval_requests.business_justification IS 'Business case provided by organization for approval';
COMMENT ON COLUMN organization_approval_requests.use_case_description IS 'Detailed description of intended platform usage';
COMMENT ON COLUMN organization_approval_requests.expected_monthly_usage IS 'JSON object with projected usage metrics';
COMMENT ON COLUMN organization_approval_requests.compliance_requirements IS 'Array of compliance frameworks that apply';
COMMENT ON COLUMN organization_approval_requests.priority IS 'Request priority level for admin queue management';

-- Column comments for organization_approval_history
COMMENT ON COLUMN organization_approval_history.action_type IS 'Type of approval action performed (submitted, approved, rejected, etc.)';
COMMENT ON COLUMN organization_approval_history.ip_address IS 'IP address from which the action was performed';
COMMENT ON COLUMN organization_approval_history.user_agent IS 'User agent string for security audit trail';

-- Column comments for organization_approval_permissions
COMMENT ON COLUMN organization_approval_permissions.industry_restrictions IS 'Array of industries this admin can approve (empty = all)';
COMMENT ON COLUMN organization_approval_permissions.organization_type_restrictions IS 'Array of org types this admin can approve (empty = all)';
COMMENT ON COLUMN organization_approval_permissions.approval_hours IS 'JSON object defining when admin can approve (time restrictions)';
COMMENT ON COLUMN organization_approval_permissions.max_approval_amount_cents IS 'Maximum monetary approval amount in cents (future billing integration)';

-- Function comments
COMMENT ON FUNCTION add_approval_history_entry(UUID, UUID, VARCHAR(50), UUID, VARCHAR(50), VARCHAR(50), TEXT, TEXT, JSONB) IS 'Add entry to approval history audit trail';
COMMENT ON FUNCTION can_user_approve_organizations(UUID) IS 'Check if user has active approval permissions';
COMMENT ON FUNCTION get_pending_approval_requests_count() IS 'Get count of pending approval requests for dashboard';
COMMENT ON FUNCTION expire_old_approval_requests() IS 'Automatically expire approval requests past their deadline';

-- 15. Create audit log entry for migration tracking
-- ========================================
-- Insert audit record if migration_audit_log table exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'migration_audit_log') THEN
        INSERT INTO migration_audit_log (
            migration_name,
            operation,
            table_name,
            new_values,
            created_at
        ) VALUES (
            '052_create_organization_approval_system',
            'schema_creation',
            'organization_approval_system',
            jsonb_build_object(
                'description', 'Created manual organization approval system with workflow management',
                'tables_created', ARRAY[
                    'organization_approval_requests', 
                    'organization_approval_history', 
                    'organization_approval_permissions'
                ],
                'columns_added_to_organizations', ARRAY[
                    'approval_status', 'approved_by', 'approved_at', 
                    'rejection_reason', 'approval_submitted_at', 'approval_metadata'
                ],
                'functions_created', ARRAY[
                    'add_approval_history_entry', 
                    'can_user_approve_organizations', 
                    'get_pending_approval_requests_count',
                    'expire_old_approval_requests',
                    'update_approval_request_updated_at',
                    'update_approval_permissions_updated_at'
                ],
                'notification_types_added', ARRAY[
                    'organization_approval_requested',
                    'organization_approved', 
                    'organization_rejected',
                    'organization_approval_expiring',
                    'approval_permission_granted'
                ],
                'migration_number', 52,
                'rls_enabled', true,
                'performance_indexes_created', true,
                'backward_compatibility_maintained', true,
                'master_admin_permissions_granted', true,
                'status', 'completed'
            ),
            NOW()
        );
    END IF;
END $$;

-- 16. Verification and validation
-- ========================================
DO $$
DECLARE
    table_count INTEGER;
    column_count INTEGER;
    function_count INTEGER;
    index_count INTEGER;
    notification_count INTEGER;
    permission_count INTEGER;
    constraint_count INTEGER;
    existing_org_count INTEGER;
BEGIN
    -- Verify tables were created
    SELECT COUNT(*) INTO table_count
    FROM information_schema.tables
    WHERE table_name IN (
        'organization_approval_requests', 
        'organization_approval_history', 
        'organization_approval_permissions'
    );
    
    IF table_count != 3 THEN
        RAISE EXCEPTION 'Migration incomplete: only % of 3 required tables created', table_count;
    END IF;
    
    -- Verify columns were added to organizations table
    SELECT COUNT(*) INTO column_count
    FROM information_schema.columns
    WHERE table_name = 'organizations' 
    AND column_name IN (
        'approval_status', 'approved_by', 'approved_at', 
        'rejection_reason', 'approval_submitted_at', 'approval_metadata'
    );
    
    IF column_count != 6 THEN
        RAISE WARNING 'Only % of 6 expected columns added to organizations table', column_count;
    END IF;
    
    -- Verify functions were created
    SELECT COUNT(*) INTO function_count
    FROM information_schema.routines
    WHERE routine_name IN (
        'add_approval_history_entry',
        'can_user_approve_organizations',
        'get_pending_approval_requests_count',
        'expire_old_approval_requests',
        'update_approval_request_updated_at',
        'update_approval_permissions_updated_at'
    );
    
    IF function_count < 6 THEN
        RAISE WARNING 'Only % of 6 expected functions created', function_count;
    END IF;
    
    -- Check indexes creation
    SELECT COUNT(*) INTO index_count
    FROM pg_indexes
    WHERE indexname LIKE '%approval%' 
    AND (indexname LIKE '%requests%' OR indexname LIKE '%history%' OR indexname LIKE '%permissions%');
    
    -- Check notification types
    SELECT COUNT(*) INTO notification_count
    FROM notification_types
    WHERE name IN (
        'organization_approval_requested',
        'organization_approved',
        'organization_rejected', 
        'organization_approval_expiring',
        'approval_permission_granted'
    );
    
    -- Check permission grants to master admins
    SELECT COUNT(*) INTO permission_count
    FROM organization_approval_permissions oap
    INNER JOIN users u ON u.id = oap.user_id
    WHERE u.system_role = 'master_admin' AND oap.can_approve_organizations = true;
    
    -- Check foreign key constraints
    SELECT COUNT(*) INTO constraint_count
    FROM information_schema.table_constraints
    WHERE table_name IN (
        'organization_approval_requests', 
        'organization_approval_history', 
        'organization_approval_permissions'
    )
    AND constraint_type = 'FOREIGN KEY';
    
    -- Check existing organizations backward compatibility
    SELECT COUNT(*) INTO existing_org_count
    FROM organizations
    WHERE approval_status = 'approved' AND approved_at IS NOT NULL;
    
    RAISE NOTICE 'Manual Organization Approval System migration completed successfully!';
    RAISE NOTICE 'Created % tables with comprehensive approval workflow', table_count;
    RAISE NOTICE 'Added % columns to organizations table for approval tracking', column_count;
    RAISE NOTICE 'Created % utility functions for approval operations', function_count;
    RAISE NOTICE 'Created % performance indexes for optimal query performance', index_count;
    RAISE NOTICE 'Added % notification types for approval workflow', notification_count;
    RAISE NOTICE 'Granted approval permissions to % master admin users', permission_count;
    RAISE NOTICE 'Added % foreign key constraints for data integrity', constraint_count;
    RAISE NOTICE 'Updated % existing organizations with approved status for backward compatibility', existing_org_count;
    RAISE NOTICE 'RLS policies enabled for organization isolation and admin access control';
    RAISE NOTICE 'System ready for manual organization approval workflow';
    RAISE NOTICE 'Existing organizations remain fully functional with approved status';
END $$;

COMMIT;

-- =====================================================
-- MIGRATION VERIFICATION QUERIES (commented out)
-- =====================================================
-- Run these queries after migration to verify proper setup:
/*
-- 1. Verify table structures
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name IN ('organization_approval_requests', 'organization_approval_history', 'organization_approval_permissions')
ORDER BY table_name, ordinal_position;

-- 2. Check organization approval status distribution
SELECT approval_status, COUNT(*) as count
FROM organizations
GROUP BY approval_status;

-- 3. Verify master admin permissions
SELECT u.email, u.system_role, oap.can_approve_organizations, oap.can_reject_organizations
FROM organization_approval_permissions oap
INNER JOIN users u ON u.id = oap.user_id
WHERE oap.is_active = true;

-- 4. Check notification types
SELECT name, display_name, severity
FROM notification_types
WHERE name LIKE '%approval%'
ORDER BY name;

-- 5. Test approval functions
SELECT 
    get_pending_approval_requests_count() as pending_count,
    can_user_approve_organizations('00000000-0000-0000-0000-000000000000') as test_permission;

-- 6. Verify indexes
SELECT indexname, tablename
FROM pg_indexes
WHERE indexname LIKE '%approval%'
ORDER BY tablename, indexname;
*/

-- =====================================================
-- ROLLBACK INSTRUCTIONS (commented out)
-- =====================================================
-- To rollback this migration if needed, uncomment and run:
/*
BEGIN;

-- Drop triggers
DROP TRIGGER IF EXISTS update_organization_approval_requests_updated_at ON organization_approval_requests;
DROP TRIGGER IF EXISTS update_organization_approval_permissions_updated_at ON organization_approval_permissions;

-- Drop functions
DROP FUNCTION IF EXISTS update_approval_request_updated_at();
DROP FUNCTION IF EXISTS update_approval_permissions_updated_at();
DROP FUNCTION IF EXISTS add_approval_history_entry(UUID, UUID, VARCHAR(50), UUID, VARCHAR(50), VARCHAR(50), TEXT, TEXT, JSONB);
DROP FUNCTION IF EXISTS can_user_approve_organizations(UUID);
DROP FUNCTION IF EXISTS get_pending_approval_requests_count();
DROP FUNCTION IF EXISTS expire_old_approval_requests();

-- Remove notification types
DELETE FROM notification_types WHERE name IN (
    'organization_approval_requested',
    'organization_approved',
    'organization_rejected',
    'organization_approval_expiring',
    'approval_permission_granted'
);

-- Drop tables in dependency order
DROP TABLE IF EXISTS organization_approval_history CASCADE;
DROP TABLE IF EXISTS organization_approval_requests CASCADE;
DROP TABLE IF EXISTS organization_approval_permissions CASCADE;

-- Remove columns from organizations table (optional - consider keeping for data preservation)
-- ALTER TABLE organizations DROP COLUMN IF EXISTS approval_status;
-- ALTER TABLE organizations DROP COLUMN IF EXISTS approved_by;
-- ALTER TABLE organizations DROP COLUMN IF EXISTS approved_at;
-- ALTER TABLE organizations DROP COLUMN IF EXISTS rejection_reason;
-- ALTER TABLE organizations DROP COLUMN IF EXISTS approval_submitted_at;
-- ALTER TABLE organizations DROP COLUMN IF EXISTS approval_metadata;

-- Remove audit log entry
DELETE FROM migration_audit_log WHERE migration_name = '052_create_organization_approval_system';

COMMIT;
*/