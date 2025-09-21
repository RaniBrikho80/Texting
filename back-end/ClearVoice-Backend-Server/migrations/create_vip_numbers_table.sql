-- Create VIP Numbers Table for Lojiq
-- This table stores phone numbers that should bypass AI and immediately transfer to human

CREATE TABLE IF NOT EXISTS vip_numbers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    phone_number VARCHAR(20) NOT NULL,
    name VARCHAR(255),
    notes TEXT,
    transfer_to VARCHAR(20), -- Phone number to transfer to
    transfer_to_name VARCHAR(255), -- Name of person/department to transfer to
    bypass_ai BOOLEAN DEFAULT true, -- Whether to bypass AI completely
    priority INTEGER DEFAULT 10, -- Higher number = higher priority
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    
    -- Ensure unique phone numbers per organization
    UNIQUE(organization_id, phone_number)
);

-- Create indexes for performance
CREATE INDEX idx_vip_numbers_org_phone ON vip_numbers(organization_id, phone_number);
CREATE INDEX idx_vip_numbers_active ON vip_numbers(organization_id, is_active);
CREATE INDEX idx_vip_numbers_phone ON vip_numbers(phone_number);

-- Add RLS policies
ALTER TABLE vip_numbers ENABLE ROW LEVEL SECURITY;

-- Policy for viewing VIP numbers (organization members can view)
CREATE POLICY "Organization members can view VIP numbers"
ON vip_numbers FOR SELECT
USING (
    organization_id IN (
        SELECT organization_id 
        FROM user_organizations 
        WHERE user_id = auth.uid()
    )
);

-- Policy for inserting VIP numbers (organization admins only)
CREATE POLICY "Organization admins can insert VIP numbers"
ON vip_numbers FOR INSERT
WITH CHECK (
    EXISTS (
        SELECT 1 
        FROM user_organizations uo
        JOIN user_roles ur ON uo.user_id = ur.user_id AND uo.organization_id = ur.organization_id
        JOIN roles r ON ur.role_id = r.id
        WHERE uo.user_id = auth.uid()
        AND uo.organization_id = vip_numbers.organization_id
        AND r.name IN ('Admin', 'Manager', 'Owner')
    )
);

-- Policy for updating VIP numbers (organization admins only)
CREATE POLICY "Organization admins can update VIP numbers"
ON vip_numbers FOR UPDATE
USING (
    EXISTS (
        SELECT 1 
        FROM user_organizations uo
        JOIN user_roles ur ON uo.user_id = ur.user_id AND uo.organization_id = ur.organization_id
        JOIN roles r ON ur.role_id = r.id
        WHERE uo.user_id = auth.uid()
        AND uo.organization_id = vip_numbers.organization_id
        AND r.name IN ('Admin', 'Manager', 'Owner')
    )
);

-- Policy for deleting VIP numbers (organization admins only)
CREATE POLICY "Organization admins can delete VIP numbers"
ON vip_numbers FOR DELETE
USING (
    EXISTS (
        SELECT 1 
        FROM user_organizations uo
        JOIN user_roles ur ON uo.user_id = ur.user_id AND uo.organization_id = ur.organization_id
        JOIN roles r ON ur.role_id = r.id
        WHERE uo.user_id = auth.uid()
        AND uo.organization_id = vip_numbers.organization_id
        AND r.name IN ('Admin', 'Manager', 'Owner')
    )
);

-- Add trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_vip_numbers_updated_at
BEFORE UPDATE ON vip_numbers
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Add comments for documentation
COMMENT ON TABLE vip_numbers IS 'Stores VIP phone numbers that bypass AI and get immediate human transfer';
COMMENT ON COLUMN vip_numbers.phone_number IS 'VIP caller phone number (formatted)';
COMMENT ON COLUMN vip_numbers.transfer_to IS 'Phone number to transfer VIP calls to';
COMMENT ON COLUMN vip_numbers.bypass_ai IS 'If true, skip AI completely and transfer immediately';
COMMENT ON COLUMN vip_numbers.priority IS 'Priority level for handling (higher = more important)';