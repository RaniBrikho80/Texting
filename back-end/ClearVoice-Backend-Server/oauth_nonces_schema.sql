-- OAuth Nonces Table for Secure Calendar Integration State Validation
-- This table provides production-ready, multi-instance compatible OAuth state validation
-- for Google Calendar, Outlook, and Calendly integrations

-- Create oauth_nonces table for storing OAuth state nonces
CREATE TABLE oauth_nonces (
    nonce VARCHAR(255) PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create indexes for efficient queries
CREATE INDEX idx_oauth_nonces_org_user ON oauth_nonces(organization_id, user_id);
CREATE INDEX idx_oauth_nonces_expires_at ON oauth_nonces(expires_at);

-- Add Row Level Security (RLS) to ensure proper tenant isolation
ALTER TABLE oauth_nonces ENABLE ROW LEVEL SECURITY;

-- RLS policy: Users can only access nonces for their own organization
CREATE POLICY oauth_nonces_org_isolation ON oauth_nonces
    FOR ALL
    TO authenticated
    USING (
        organization_id IN (
            SELECT organization_id 
            FROM user_roles 
            WHERE user_id = auth.uid() 
            AND is_active = true
        )
    );

-- Create function to automatically clean up expired nonces
CREATE OR REPLACE FUNCTION cleanup_expired_oauth_nonces()
RETURNS void AS $$
BEGIN
    DELETE FROM oauth_nonces 
    WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Schedule automatic cleanup of expired nonces (run every 5 minutes)
-- Note: For Supabase, use Supabase Dashboard > Database > Scheduled Jobs instead
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- SELECT extensions.cron.schedule(
--     'cleanup-oauth-nonces',
--     '*/5 * * * *',
--     'SELECT cleanup_expired_oauth_nonces();'
-- );

-- Alternative: Use Supabase Edge Functions with cron triggers
-- 1. Create an Edge Function that calls: SELECT cleanup_expired_oauth_nonces();
-- 2. Set up a cron trigger in Supabase Dashboard

-- Grant necessary permissions for service role
GRANT SELECT, INSERT, DELETE ON oauth_nonces TO service_role;
GRANT USAGE ON SCHEMA public TO service_role;

-- Add comment for documentation
COMMENT ON TABLE oauth_nonces IS 'Stores OAuth state nonces for secure CSRF protection in calendar integrations. Nonces expire after 10 minutes and are consumed after single use to prevent replay attacks.';