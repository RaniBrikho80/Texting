-- Create organization_backups table for industry change backups
-- Migration: 055_create_organization_backups_table.sql

-- Create organization_backups table
CREATE TABLE IF NOT EXISTS organization_backups (
    id VARCHAR(255) PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    backup_type VARCHAR(50) NOT NULL DEFAULT 'industry_change',
    original_industry VARCHAR(100),
    backup_data JSONB NOT NULL,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    restored_at TIMESTAMPTZ,
    restored_by UUID REFERENCES users(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_organization_backups_org_id ON organization_backups(organization_id);
CREATE INDEX IF NOT EXISTS idx_organization_backups_created_at ON organization_backups(created_at);
CREATE INDEX IF NOT EXISTS idx_organization_backups_type ON organization_backups(backup_type);
CREATE INDEX IF NOT EXISTS idx_organization_backups_active ON organization_backups(is_active);

-- Add RLS policies
ALTER TABLE organization_backups ENABLE ROW LEVEL SECURITY;

-- Policy for organization members to read their own backups
CREATE POLICY "Users can read their organization backups" 
ON organization_backups FOR SELECT 
USING (
    organization_id IN (
        SELECT organization_id 
        FROM user_roles 
        WHERE user_id = auth.uid() 
        AND is_active = true
    )
);

-- Policy for organization admins to manage backups
CREATE POLICY "Organization admins can manage backups" 
ON organization_backups FOR ALL 
USING (
    organization_id IN (
        SELECT ur.organization_id 
        FROM user_roles ur
        JOIN roles r ON ur.role_id = r.id
        WHERE ur.user_id = auth.uid() 
        AND ur.is_active = true
        AND r.slug IN ('organization_admin', 'admin')
    )
);

-- Service role can access all backups
CREATE POLICY "Service role can access all backups" 
ON organization_backups FOR ALL 
USING (auth.jwt() ->> 'role' = 'service_role');

-- Add helpful comment
COMMENT ON TABLE organization_backups IS 'Stores configuration backups for organization changes like industry changes';
COMMENT ON COLUMN organization_backups.backup_data IS 'JSONB containing the backed up configuration data';
COMMENT ON COLUMN organization_backups.backup_type IS 'Type of backup: industry_change, role_migration, etc.';