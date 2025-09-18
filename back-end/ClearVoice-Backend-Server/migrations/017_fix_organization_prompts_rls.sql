-- Fix RLS policies for organization_prompts table to allow SERVICE_ROLE_KEY access

-- First, drop existing policies if they exist
DROP POLICY IF EXISTS "organization_prompts_select_policy" ON organization_prompts;
DROP POLICY IF EXISTS "organization_prompts_insert_policy" ON organization_prompts;
DROP POLICY IF EXISTS "organization_prompts_update_policy" ON organization_prompts;
DROP POLICY IF EXISTS "organization_prompts_delete_policy" ON organization_prompts;

-- Enable RLS if not already enabled
ALTER TABLE organization_prompts ENABLE ROW LEVEL SECURITY;

-- Create new policies that allow SERVICE_ROLE_KEY full access
-- and proper access for authenticated users

-- SELECT: Allow everyone to read prompts (including service role)
CREATE POLICY "organization_prompts_select_policy" ON organization_prompts
    FOR SELECT
    USING (true);  -- Allow all reads - prompts are not sensitive

-- INSERT: Only service role and admins can insert
CREATE POLICY "organization_prompts_insert_policy" ON organization_prompts
    FOR INSERT
    WITH CHECK (
        -- Service role can do anything
        auth.role() = 'service_role' OR
        -- System admins can insert system-wide prompts
        (organization_id IS NULL AND EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND system_role IN ('master_admin', 'admin')
        )) OR
        -- Organization admins can insert for their org
        (organization_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM user_roles ur
            JOIN roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid() 
            AND ur.organization_id = organization_prompts.organization_id
            AND r.name = 'organization_admin'
        ))
    );

-- UPDATE: Only service role and admins can update
CREATE POLICY "organization_prompts_update_policy" ON organization_prompts
    FOR UPDATE
    USING (
        -- Service role can do anything
        auth.role() = 'service_role' OR
        -- System admins can update system-wide prompts
        (organization_id IS NULL AND EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND system_role IN ('master_admin', 'admin')
        )) OR
        -- Organization admins can update their org's prompts
        (organization_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM user_roles ur
            JOIN roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid() 
            AND ur.organization_id = organization_prompts.organization_id
            AND r.name = 'organization_admin'
        ))
    )
    WITH CHECK (
        -- Service role can do anything
        auth.role() = 'service_role' OR
        -- System admins can update system-wide prompts
        (organization_id IS NULL AND EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND system_role IN ('master_admin', 'admin')
        )) OR
        -- Organization admins can update their org's prompts
        (organization_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM user_roles ur
            JOIN roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid() 
            AND ur.organization_id = organization_prompts.organization_id
            AND r.name = 'organization_admin'
        ))
    );

-- DELETE: Only service role and admins can delete
CREATE POLICY "organization_prompts_delete_policy" ON organization_prompts
    FOR DELETE
    USING (
        -- Service role can do anything
        auth.role() = 'service_role' OR
        -- System admins can delete system-wide prompts
        (organization_id IS NULL AND EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND system_role IN ('master_admin', 'admin')
        )) OR
        -- Organization admins can delete their org's prompts
        (organization_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM user_roles ur
            JOIN roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid() 
            AND ur.organization_id = organization_prompts.organization_id
            AND r.name = 'organization_admin'
        ))
    );

-- Grant necessary permissions to authenticated and service_role
GRANT ALL ON organization_prompts TO service_role;
GRANT SELECT ON organization_prompts TO authenticated;
GRANT INSERT, UPDATE, DELETE ON organization_prompts TO authenticated; -- RLS will control actual access

-- Verify the prompts exist (for debugging)
DO $$
BEGIN
    RAISE NOTICE 'Checking existing prompts...';
    
    -- Check for system-wide MANUAL_DIALER_PROMPT
    IF EXISTS (
        SELECT 1 FROM organization_prompts 
        WHERE organization_id IS NULL 
        AND prompt_name = 'MANUAL_DIALER_PROMPT' 
        AND agent_type = 'MANUAL_DIALER_AGENT'
    ) THEN
        RAISE NOTICE 'System-wide MANUAL_DIALER_PROMPT exists';
    ELSE
        RAISE NOTICE 'System-wide MANUAL_DIALER_PROMPT NOT found';
    END IF;
    
    -- Check for Zoom Mortgage's MANUAL_DIALER_PROMPT
    IF EXISTS (
        SELECT 1 FROM organization_prompts 
        WHERE organization_id = '557ae7df-4d6a-44c8-b69b-abcff23a2a88'
        AND prompt_name = 'MANUAL_DIALER_PROMPT' 
        AND agent_type = 'MANUAL_DIALER_AGENT'
    ) THEN
        RAISE NOTICE 'Zoom Mortgage MANUAL_DIALER_PROMPT exists';
    ELSE
        RAISE NOTICE 'Zoom Mortgage MANUAL_DIALER_PROMPT NOT found';
    END IF;
END $$;