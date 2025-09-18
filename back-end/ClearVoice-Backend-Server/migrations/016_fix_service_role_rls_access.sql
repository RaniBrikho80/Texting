-- Fix RLS for Service Role Access
-- This migration ensures backend services using SERVICE_ROLE_KEY can bypass RLS

-- Create a simplified service role check function
CREATE OR REPLACE FUNCTION auth.is_service_role()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT current_setting('request.jwt.claim.role', true) = 'service_role'
        OR current_setting('role', true) = 'service_role';
$$;

-- Update RLS policies for key tables to allow service role access

-- Organizations table
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable service role access" ON organizations;
CREATE POLICY "Enable service role access" ON organizations
    FOR ALL 
    USING (auth.is_service_role() OR auth.uid() IS NOT NULL);

-- Phone Numbers table  
ALTER TABLE phone_numbers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable service role access" ON phone_numbers;
CREATE POLICY "Enable service role access" ON phone_numbers
    FOR ALL 
    USING (auth.is_service_role() OR auth.uid() IS NOT NULL);

-- Users table
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable service role access" ON users;
CREATE POLICY "Enable service role access" ON users
    FOR ALL 
    USING (auth.is_service_role() OR id = auth.uid() OR auth.uid() IS NOT NULL);

-- Organization Carrier Configs
ALTER TABLE organization_carrier_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable service role access" ON organization_carrier_configs;
CREATE POLICY "Enable service role access" ON organization_carrier_configs
    FOR ALL 
    USING (auth.is_service_role() OR auth.uid() IS NOT NULL);

-- Calls table
ALTER TABLE calls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable service role access" ON calls;
CREATE POLICY "Enable service role access" ON calls
    FOR ALL 
    USING (auth.is_service_role() OR auth.uid() IS NOT NULL);

-- Campaigns table
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable service role access" ON campaigns;
CREATE POLICY "Enable service role access" ON campaigns
    FOR ALL 
    USING (auth.is_service_role() OR auth.uid() IS NOT NULL);

-- Leads table
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable service role access" ON leads;
CREATE POLICY "Enable service role access" ON leads
    FOR ALL 
    USING (auth.is_service_role() OR auth.uid() IS NOT NULL);

-- AI Agents table
ALTER TABLE ai_agents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable service role access" ON ai_agents;
CREATE POLICY "Enable service role access" ON ai_agents
    FOR ALL 
    USING (auth.is_service_role() OR auth.uid() IS NOT NULL);

-- Grant necessary permissions to service role
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Comment explaining the approach
COMMENT ON FUNCTION auth.is_service_role() IS 'Checks if the current session is using the service_role key for backend operations';