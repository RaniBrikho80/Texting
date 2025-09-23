-- Create user_sessions table to track active user sessions
-- This table will track all logged-in users, not just phone agents

CREATE TABLE IF NOT EXISTS user_sessions (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    user_email VARCHAR(255) NOT NULL,
    organization_id VARCHAR(255) NOT NULL,
    last_activity TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    session_token VARCHAR(255),
    ip_address VARCHAR(45),
    user_agent TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_organization_id ON user_sessions(organization_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_last_activity ON user_sessions(last_activity);
CREATE INDEX IF NOT EXISTS idx_user_sessions_active ON user_sessions(is_active);

-- Create composite index for finding active sessions
CREATE INDEX IF NOT EXISTS idx_user_sessions_active_org 
    ON user_sessions(organization_id, is_active, last_activity);

-- Add RLS policies (Row Level Security)
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;

-- Policy for users to see their own sessions
CREATE POLICY "Users can view their own sessions" ON user_sessions
    FOR SELECT USING (auth.uid()::text = user_id);

-- Policy for admins to view all sessions in their organization
CREATE POLICY "Admins can view organization sessions" ON user_sessions
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM v_organization_memberships
            WHERE user_id = auth.uid()::text
            AND organization_id = user_sessions.organization_id
            AND role IN ('owner', 'admin')
        )
    );

-- Function to clean up inactive sessions (sessions older than 30 minutes)
CREATE OR REPLACE FUNCTION cleanup_inactive_sessions()
RETURNS void AS $$
BEGIN
    UPDATE user_sessions 
    SET is_active = false 
    WHERE last_activity < NOW() - INTERVAL '30 minutes' 
    AND is_active = true;
END;
$$ LANGUAGE plpgsql;

-- Add comment to table
COMMENT ON TABLE user_sessions IS 'Tracks active user sessions for online user counting';