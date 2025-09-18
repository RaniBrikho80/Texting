-- Migration 041: Create Receptionist Phone Book System
-- Description: Implements comprehensive phone book system for receptionists with categories, 
--              contact management, quick dial, usage analytics, and seamless transfer integration
-- Date: 2025-09-06
-- Author: System Architecture Team
-- 
-- This migration creates a sophisticated phone book system that integrates with the existing
-- transfer infrastructure while maintaining robust security and organization isolation.

BEGIN;

-- =====================================================
-- RECEPTIONIST PHONE BOOK SYSTEM MIGRATION
-- =====================================================

-- 1. Create phone_book_categories table
-- ========================================
CREATE TABLE phone_book_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    
    -- Category Details
    name VARCHAR(100) NOT NULL,
    description TEXT,
    display_order INTEGER DEFAULT 0,
    icon VARCHAR(50), -- For UI icons (sales, support, billing, emergency, etc.)
    color VARCHAR(7), -- Hex color code for UI theming (#FF5722)
    
    -- Status and Metadata
    is_active BOOLEAN DEFAULT true,
    metadata JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    
    -- Constraints
    CONSTRAINT unique_category_per_receptionist 
        UNIQUE(receptionist_config_id, name),
    CONSTRAINT valid_color_format 
        CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$'),
    CONSTRAINT valid_display_order
        CHECK (display_order >= 0)
);

-- 2. Create phone_book_entries table
-- ========================================
CREATE TABLE phone_book_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    category_id UUID REFERENCES phone_book_categories(id) ON DELETE SET NULL,
    
    -- Contact Information
    name VARCHAR(255) NOT NULL,
    title VARCHAR(100),
    department VARCHAR(100),
    phone_number VARCHAR(20) NOT NULL,
    extension VARCHAR(10),
    email VARCHAR(255),
    
    -- Transfer Configuration
    transfer_mode VARCHAR(20) DEFAULT 'phone' CHECK (transfer_mode IN ('phone', 'softphone')),
    transfer_priority INTEGER DEFAULT 5 CHECK (transfer_priority BETWEEN 1 AND 10),
    is_emergency_contact BOOLEAN DEFAULT false,
    emergency_keywords TEXT[], -- Keywords that trigger this contact
    
    -- Availability and Scheduling
    business_hours JSONB DEFAULT '{}', -- Same format as receptionist business_hours
    timezone VARCHAR(50) DEFAULT 'America/New_York',
    availability_notes TEXT,
    
    -- Contact Preferences
    preferred_contact_method VARCHAR(20) DEFAULT 'phone' CHECK (preferred_contact_method IN ('phone', 'email', 'text')),
    screening_required BOOLEAN DEFAULT false, -- Require call screening
    screening_message TEXT,
    
    -- Metadata and Search
    notes TEXT,
    tags TEXT[], -- For search and filtering (VIP, urgent, after-hours, etc.)
    search_keywords TEXT[], -- Additional searchable terms
    metadata JSONB DEFAULT '{}', -- Flexible additional data
    
    -- Status and Analytics
    is_active BOOLEAN DEFAULT true,
    last_contacted_at TIMESTAMP WITH TIME ZONE,
    contact_count INTEGER DEFAULT 0, -- Track usage frequency
    success_rate DECIMAL(5,2), -- Transfer success rate percentage
    
    -- Timestamps and Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    last_modified_by UUID REFERENCES users(id),
    
    -- Constraints
    CONSTRAINT valid_phone_format 
        CHECK (phone_number ~ '^[+]?[0-9\s\-\(\)\.]{10,20}$'),
    CONSTRAINT valid_email_format 
        CHECK (email IS NULL OR email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
    CONSTRAINT valid_extension_format
        CHECK (extension IS NULL OR extension ~ '^[0-9]{1,10}$')
);

-- 3. Create phone_book_usage_logs table
-- ========================================
CREATE TABLE phone_book_usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    phone_book_entry_id UUID REFERENCES phone_book_entries(id) ON DELETE SET NULL,
    
    -- Call Context
    call_sid VARCHAR(255),
    caller_number VARCHAR(20),
    caller_name VARCHAR(255),
    
    -- Transfer Details
    transfer_reason TEXT,
    transfer_method VARCHAR(20), -- phone_book, search, quick_dial, emergency
    transfer_success BOOLEAN,
    transfer_duration_seconds INTEGER,
    
    -- User Interaction
    search_query TEXT, -- What the user searched for
    response_time_ms INTEGER, -- Time to select contact
    user_action VARCHAR(50), -- clicked, searched, quick_dialed
    
    -- Analytics Data
    session_id UUID, -- For grouping related actions
    user_id UUID REFERENCES users(id),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Create phone_book_quick_dial table
-- ========================================
CREATE TABLE phone_book_quick_dial (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    phone_book_entry_id UUID NOT NULL REFERENCES phone_book_entries(id) ON DELETE CASCADE,
    
    -- Quick Dial Configuration
    speed_dial_code VARCHAR(10) NOT NULL, -- 1-9, *1-*99, etc.
    is_active BOOLEAN DEFAULT true,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    
    -- Constraints
    CONSTRAINT unique_speed_dial_per_receptionist 
        UNIQUE(receptionist_config_id, speed_dial_code),
    CONSTRAINT valid_speed_dial_format
        CHECK (speed_dial_code ~ '^(\*?[0-9]{1,2}|[0-9])$')
);

-- 5. Enhance existing tables with phone book integration
-- ========================================

-- Add phone book settings to receptionist_configs
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS phone_book_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS phone_book_settings JSONB DEFAULT '{
    "auto_create_categories": true,
    "require_category": false,
    "default_transfer_mode": "phone",
    "search_enabled": true,
    "quick_dial_enabled": true,
    "emergency_auto_lookup": true,
    "max_entries": 500,
    "max_categories": 50
}'::jsonb;

-- Add phone book context to call_transfers for tracking
ALTER TABLE call_transfers 
ADD COLUMN IF NOT EXISTS phone_book_entry_id UUID REFERENCES phone_book_entries(id),
ADD COLUMN IF NOT EXISTS transfer_source VARCHAR(50) DEFAULT 'manual' 
    CHECK (transfer_source IN ('manual', 'phone_book', 'emergency', 'quick_dial', 'search'));

-- Add phone book usage to calls table for analytics
ALTER TABLE calls
ADD COLUMN IF NOT EXISTS phone_book_entry_used UUID REFERENCES phone_book_entries(id),
ADD COLUMN IF NOT EXISTS phone_book_search_query TEXT;

-- 6. Add permissions for phone book operations
-- ========================================
INSERT INTO permissions (name, display_name, description, category, action) VALUES
('phone_book:view', 'View Phone Book', 'View phone book entries and categories', 'ai_agent', 'view'),
('phone_book:manage', 'Manage Phone Book', 'Create, update, and delete phone book entries', 'ai_agent', 'manage'),
('phone_book:analytics', 'Phone Book Analytics', 'View phone book usage analytics', 'ai_agent', 'view'),
('phone_book:bulk_operations', 'Phone Book Bulk Operations', 'Perform bulk import/export operations', 'ai_agent', 'manage')
ON CONFLICT (name) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    action = EXCLUDED.action;

-- 7. Create performance-optimized indexes
-- ========================================

-- Phone Book Categories
CREATE INDEX IF NOT EXISTS idx_phone_book_categories_org_receptionist 
    ON phone_book_categories(organization_id, receptionist_config_id);
CREATE INDEX IF NOT EXISTS idx_phone_book_categories_active 
    ON phone_book_categories(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_phone_book_categories_display_order 
    ON phone_book_categories(receptionist_config_id, display_order);

-- Phone Book Entries  
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_org_receptionist 
    ON phone_book_entries(organization_id, receptionist_config_id);
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_category 
    ON phone_book_entries(category_id) WHERE category_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_phone 
    ON phone_book_entries(phone_number);
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_name_search 
    ON phone_book_entries USING gin(to_tsvector('english', 
        name || ' ' || COALESCE(department, '') || ' ' || COALESCE(title, '')));
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_tags 
    ON phone_book_entries USING gin(tags);
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_keywords 
    ON phone_book_entries USING gin(emergency_keywords);
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_active 
    ON phone_book_entries(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_phone_book_entries_emergency 
    ON phone_book_entries(organization_id, receptionist_config_id, is_emergency_contact) 
    WHERE is_emergency_contact = true;

-- Quick Dial
CREATE INDEX IF NOT EXISTS idx_phone_book_quick_dial_receptionist 
    ON phone_book_quick_dial(receptionist_config_id);
CREATE INDEX IF NOT EXISTS idx_phone_book_quick_dial_code 
    ON phone_book_quick_dial(receptionist_config_id, speed_dial_code);

-- Usage Logs
CREATE INDEX IF NOT EXISTS idx_phone_book_usage_org_receptionist 
    ON phone_book_usage_logs(organization_id, receptionist_config_id);
CREATE INDEX IF NOT EXISTS idx_phone_book_usage_created_at 
    ON phone_book_usage_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_phone_book_usage_entry_stats 
    ON phone_book_usage_logs(phone_book_entry_id, transfer_success);

-- 8. Enable Row Level Security (RLS) on all phone book tables
-- ========================================
ALTER TABLE phone_book_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE phone_book_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE phone_book_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE phone_book_quick_dial ENABLE ROW LEVEL SECURITY;

-- 9. Create RLS policies for organization isolation
-- ========================================

-- Service role bypass for all tables (backend operations)
CREATE POLICY "phone_book_categories_service_role_access" ON phone_book_categories
    FOR ALL TO service_role USING (true);
CREATE POLICY "phone_book_entries_service_role_access" ON phone_book_entries  
    FOR ALL TO service_role USING (true);
CREATE POLICY "phone_book_usage_service_role_access" ON phone_book_usage_logs
    FOR ALL TO service_role USING (true);
CREATE POLICY "phone_book_quick_dial_service_role_access" ON phone_book_quick_dial
    FOR ALL TO service_role USING (true);

-- Organization member access policies
CREATE POLICY "phone_book_categories_org_isolation" ON phone_book_categories
    FOR ALL TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

CREATE POLICY "phone_book_entries_org_isolation" ON phone_book_entries
    FOR ALL TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

CREATE POLICY "phone_book_usage_logs_org_isolation" ON phone_book_usage_logs
    FOR ALL TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

CREATE POLICY "phone_book_quick_dial_org_isolation" ON phone_book_quick_dial
    FOR ALL TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    )
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

-- 10. Grant appropriate permissions
-- ========================================
GRANT ALL ON phone_book_categories TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON phone_book_categories TO authenticated;

GRANT ALL ON phone_book_entries TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON phone_book_entries TO authenticated;

GRANT ALL ON phone_book_usage_logs TO service_role;
GRANT SELECT, INSERT ON phone_book_usage_logs TO authenticated;

GRANT ALL ON phone_book_quick_dial TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON phone_book_quick_dial TO authenticated;

-- 11. Create updated_at triggers
-- ========================================
CREATE OR REPLACE FUNCTION update_phone_book_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_phone_book_categories_updated_at
    BEFORE UPDATE ON phone_book_categories
    FOR EACH ROW EXECUTE FUNCTION update_phone_book_updated_at();

CREATE TRIGGER update_phone_book_entries_updated_at
    BEFORE UPDATE ON phone_book_entries
    FOR EACH ROW EXECUTE FUNCTION update_phone_book_updated_at();

-- 12. Create default categories for existing receptionists
-- ========================================
INSERT INTO phone_book_categories (organization_id, receptionist_config_id, name, description, display_order, icon, created_at, updated_at)
SELECT
    rc.organization_id,
    rc.id,
    category_name,
    category_description,
    category_order,
    category_icon,
    NOW(),
    NOW()
FROM receptionist_configs rc
CROSS JOIN (VALUES
    ('Sales', 'Sales team and account managers', 1, 'users'),
    ('Support', 'Technical and customer support', 2, 'headphones'),
    ('Billing', 'Billing and account inquiries', 3, 'credit-card'),
    ('Management', 'Managers and supervisors', 4, 'user-tie'),
    ('Emergency', 'Emergency contacts and urgent issues', 5, 'exclamation-triangle')
) AS default_categories(category_name, category_description, category_order, category_icon)
WHERE rc.phone_book_enabled IS DISTINCT FROM false;

-- 13. Migrate existing emergency transfer numbers to phone book entries
-- ========================================
INSERT INTO phone_book_entries (
    organization_id, receptionist_config_id, category_id, name, phone_number,
    transfer_mode, transfer_priority, is_emergency_contact, emergency_keywords,
    created_at, updated_at
)
SELECT
    rc.organization_id,
    rc.id,
    (SELECT id FROM phone_book_categories WHERE receptionist_config_id = rc.id AND name = 'Emergency' LIMIT 1),
    'Emergency Contact',
    rc.emergency_transfer_number,
    'phone',
    10, -- Highest priority
    true,
    rc.emergency_keywords,
    NOW(),
    NOW()
FROM receptionist_configs rc
WHERE rc.emergency_transfer_number IS NOT NULL
AND rc.emergency_transfer_number != ''
AND NOT EXISTS (
    SELECT 1 FROM phone_book_entries 
    WHERE receptionist_config_id = rc.id 
    AND phone_number = rc.emergency_transfer_number
);

-- 14. Create phone book utility functions
-- ========================================

-- Function to search phone book entries with full-text search
CREATE OR REPLACE FUNCTION search_phone_book_entries(
    p_organization_id UUID,
    p_receptionist_config_id UUID,
    p_search_query TEXT DEFAULT '',
    p_category_id UUID DEFAULT NULL,
    p_emergency_only BOOLEAN DEFAULT false,
    p_limit INTEGER DEFAULT 50
) RETURNS TABLE (
    id UUID,
    name VARCHAR(255),
    phone_number VARCHAR(20),
    department VARCHAR(100),
    category_name VARCHAR(100),
    transfer_priority INTEGER,
    is_emergency_contact BOOLEAN,
    contact_count INTEGER,
    success_rate DECIMAL(5,2)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pbe.id,
        pbe.name,
        pbe.phone_number,
        pbe.department,
        pbc.name as category_name,
        pbe.transfer_priority,
        pbe.is_emergency_contact,
        pbe.contact_count,
        pbe.success_rate
    FROM phone_book_entries pbe
    LEFT JOIN phone_book_categories pbc ON pbc.id = pbe.category_id
    WHERE pbe.organization_id = p_organization_id
    AND pbe.receptionist_config_id = p_receptionist_config_id
    AND pbe.is_active = true
    AND (p_category_id IS NULL OR pbe.category_id = p_category_id)
    AND (NOT p_emergency_only OR pbe.is_emergency_contact = true)
    AND (
        p_search_query = '' OR
        to_tsvector('english', pbe.name || ' ' || COALESCE(pbe.department, '') || ' ' || COALESCE(pbe.title, ''))
        @@ plainto_tsquery('english', p_search_query)
    )
    ORDER BY 
        pbe.is_emergency_contact DESC,
        pbe.transfer_priority DESC,
        pbe.contact_count DESC,
        pbe.name ASC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get phone book analytics
CREATE OR REPLACE FUNCTION get_phone_book_analytics(
    p_organization_id UUID,
    p_receptionist_config_id UUID,
    p_days_back INTEGER DEFAULT 30
) RETURNS TABLE (
    total_entries INTEGER,
    total_categories INTEGER,
    emergency_contacts INTEGER,
    total_transfers INTEGER,
    successful_transfers INTEGER,
    success_rate DECIMAL(5,2),
    avg_response_time_ms INTEGER,
    most_used_contact_name VARCHAR(255)
) AS $$
DECLARE
    start_date TIMESTAMP := NOW() - (p_days_back || ' days')::INTERVAL;
BEGIN
    RETURN QUERY
    SELECT 
        (SELECT COUNT(*)::INTEGER FROM phone_book_entries 
         WHERE organization_id = p_organization_id 
         AND receptionist_config_id = p_receptionist_config_id 
         AND is_active = true) as total_entries,
        (SELECT COUNT(*)::INTEGER FROM phone_book_categories 
         WHERE organization_id = p_organization_id 
         AND receptionist_config_id = p_receptionist_config_id 
         AND is_active = true) as total_categories,
        (SELECT COUNT(*)::INTEGER FROM phone_book_entries 
         WHERE organization_id = p_organization_id 
         AND receptionist_config_id = p_receptionist_config_id 
         AND is_emergency_contact = true 
         AND is_active = true) as emergency_contacts,
        (SELECT COUNT(*)::INTEGER FROM phone_book_usage_logs 
         WHERE organization_id = p_organization_id 
         AND receptionist_config_id = p_receptionist_config_id 
         AND created_at >= start_date) as total_transfers,
        (SELECT COUNT(*)::INTEGER FROM phone_book_usage_logs 
         WHERE organization_id = p_organization_id 
         AND receptionist_config_id = p_receptionist_config_id 
         AND transfer_success = true 
         AND created_at >= start_date) as successful_transfers,
        (SELECT CASE 
            WHEN COUNT(*) = 0 THEN 0 
            ELSE ROUND((COUNT(*) FILTER (WHERE transfer_success = true) * 100.0 / COUNT(*))::NUMERIC, 2) 
         END
         FROM phone_book_usage_logs 
         WHERE organization_id = p_organization_id 
         AND receptionist_config_id = p_receptionist_config_id 
         AND created_at >= start_date) as success_rate,
        (SELECT COALESCE(AVG(response_time_ms)::INTEGER, 0) FROM phone_book_usage_logs 
         WHERE organization_id = p_organization_id 
         AND receptionist_config_id = p_receptionist_config_id 
         AND created_at >= start_date 
         AND response_time_ms IS NOT NULL) as avg_response_time_ms,
        (SELECT pbe.name FROM phone_book_usage_logs pul
         JOIN phone_book_entries pbe ON pbe.id = pul.phone_book_entry_id
         WHERE pul.organization_id = p_organization_id 
         AND pul.receptionist_config_id = p_receptionist_config_id 
         AND pul.created_at >= start_date
         GROUP BY pbe.name, pbe.id
         ORDER BY COUNT(*) DESC
         LIMIT 1) as most_used_contact_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 15. Grant execute permissions on functions
-- ========================================
GRANT EXECUTE ON FUNCTION search_phone_book_entries(UUID, UUID, TEXT, UUID, BOOLEAN, INTEGER) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION get_phone_book_analytics(UUID, UUID, INTEGER) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION update_phone_book_updated_at() TO service_role;

-- 16. Add table comments for documentation
-- ========================================
COMMENT ON TABLE phone_book_categories IS 'Categories for organizing phone book entries per receptionist configuration';
COMMENT ON TABLE phone_book_entries IS 'Main phone book entries with contact information and transfer configuration';
COMMENT ON TABLE phone_book_usage_logs IS 'Analytics log tracking phone book usage and transfer outcomes';
COMMENT ON TABLE phone_book_quick_dial IS 'Quick dial shortcuts for frequently used phone book entries';

COMMENT ON COLUMN phone_book_entries.emergency_keywords IS 'Keywords that trigger automatic suggestion of this contact during emergency detection';
COMMENT ON COLUMN phone_book_entries.business_hours IS 'Contact availability schedule in same format as receptionist business_hours';
COMMENT ON COLUMN phone_book_entries.transfer_priority IS 'Priority level 1-10 for contact suggestion ordering (10 = highest priority)';
COMMENT ON COLUMN phone_book_entries.screening_required IS 'Whether this contact requires call screening before transfer';

COMMENT ON FUNCTION search_phone_book_entries(UUID, UUID, TEXT, UUID, BOOLEAN, INTEGER) IS 'Full-text search function for phone book entries with category and emergency filtering';
COMMENT ON FUNCTION get_phone_book_analytics(UUID, UUID, INTEGER) IS 'Generate comprehensive analytics for phone book usage and performance';

-- 17. Create audit log entry
-- ========================================
INSERT INTO migration_audit_log (
    migration_name,
    operation,
    table_name,
    new_values,
    created_at
) VALUES (
    '041_create_receptionist_phone_book_system',
    'schema_creation',
    'phone_book_system',
    jsonb_build_object(
        'description', 'Created comprehensive phone book system for receptionists',
        'tables_created', ARRAY['phone_book_categories', 'phone_book_entries', 'phone_book_usage_logs', 'phone_book_quick_dial'],
        'columns_added', ARRAY['receptionist_configs.phone_book_enabled', 'receptionist_configs.phone_book_settings', 'call_transfers.phone_book_entry_id', 'call_transfers.transfer_source', 'calls.phone_book_entry_used', 'calls.phone_book_search_query'],
        'permissions_added', ARRAY['phone_book:view', 'phone_book:manage', 'phone_book:analytics', 'phone_book:bulk_operations'],
        'migration_number', 41,
        'rls_enabled', true,
        'indexes_created', true,
        'default_data_migrated', true,
        'status', 'completed'
    ),
    NOW()
);

-- 18. Verification and validation
-- ========================================
DO $$
DECLARE
    table_count INTEGER;
    function_count INTEGER;
    permission_count INTEGER;
    category_count INTEGER;
    emergency_entry_count INTEGER;
BEGIN
    -- Verify all tables were created
    SELECT COUNT(*) INTO table_count
    FROM information_schema.tables
    WHERE table_name IN (
        'phone_book_categories', 'phone_book_entries', 
        'phone_book_usage_logs', 'phone_book_quick_dial'
    );
    
    IF table_count != 4 THEN
        RAISE EXCEPTION 'Migration incomplete: only % of 4 phone book tables created', table_count;
    END IF;
    
    -- Verify functions were created
    SELECT COUNT(*) INTO function_count
    FROM information_schema.routines
    WHERE routine_name IN (
        'search_phone_book_entries', 'get_phone_book_analytics', 'update_phone_book_updated_at'
    );
    
    IF function_count < 3 THEN
        RAISE WARNING 'Only % of 3 expected phone book functions created', function_count;
    END IF;
    
    -- Verify permissions were added
    SELECT COUNT(*) INTO permission_count
    FROM permissions
    WHERE name LIKE 'phone_book:%';
    
    IF permission_count < 4 THEN
        RAISE WARNING 'Only % of 4 expected phone book permissions created', permission_count;
    END IF;
    
    -- Check default categories creation
    SELECT COUNT(*) INTO category_count
    FROM phone_book_categories
    WHERE name IN ('Sales', 'Support', 'Billing', 'Management', 'Emergency');
    
    -- Check emergency contact migration
    SELECT COUNT(*) INTO emergency_entry_count
    FROM phone_book_entries
    WHERE is_emergency_contact = true;
    
    RAISE NOTICE 'Phone book system migration completed successfully!';
    RAISE NOTICE 'Created % tables, % functions, % permissions', table_count, function_count, permission_count;
    RAISE NOTICE 'Created % default categories across all receptionists', category_count;
    RAISE NOTICE 'Migrated % emergency contacts to phone book entries', emergency_entry_count;
    RAISE NOTICE 'All tables have RLS policies for organization isolation';
    RAISE NOTICE 'Performance indexes created for optimal search and lookup';
    RAISE NOTICE 'System is ready for phone book operations with seamless transfer integration';
END $$;

COMMIT;

-- =====================================================
-- ROLLBACK INSTRUCTIONS (commented out)
-- =====================================================
-- To rollback this migration if needed, uncomment and run the following:
/*
BEGIN;

-- Drop triggers
DROP TRIGGER IF EXISTS update_phone_book_categories_updated_at ON phone_book_categories;
DROP TRIGGER IF EXISTS update_phone_book_entries_updated_at ON phone_book_entries;

-- Drop functions
DROP FUNCTION IF EXISTS update_phone_book_updated_at();
DROP FUNCTION IF EXISTS search_phone_book_entries(UUID, UUID, TEXT, UUID, BOOLEAN, INTEGER);
DROP FUNCTION IF EXISTS get_phone_book_analytics(UUID, UUID, INTEGER);

-- Remove added columns
ALTER TABLE receptionist_configs DROP COLUMN IF EXISTS phone_book_enabled;
ALTER TABLE receptionist_configs DROP COLUMN IF EXISTS phone_book_settings;
ALTER TABLE call_transfers DROP COLUMN IF EXISTS phone_book_entry_id;
ALTER TABLE call_transfers DROP COLUMN IF EXISTS transfer_source;
ALTER TABLE calls DROP COLUMN IF EXISTS phone_book_entry_used;
ALTER TABLE calls DROP COLUMN IF EXISTS phone_book_search_query;

-- Drop tables in dependency order
DROP TABLE IF EXISTS phone_book_usage_logs CASCADE;
DROP TABLE IF EXISTS phone_book_quick_dial CASCADE;
DROP TABLE IF EXISTS phone_book_entries CASCADE;
DROP TABLE IF EXISTS phone_book_categories CASCADE;

-- Remove permissions
DELETE FROM permissions WHERE name LIKE 'phone_book:%';

-- Remove audit log entry
DELETE FROM migration_audit_log WHERE migration_name = '041_create_receptionist_phone_book_system';

COMMIT;
*/