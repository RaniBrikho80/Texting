-- Migration: Add Chat System Tables
-- Description: Creates tables for AI chat functionality with OpenRouter integration

-- Create chat_sessions table
CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    ended_at TIMESTAMP WITH TIME ZONE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended', 'expired')),
    metadata JSONB DEFAULT '{}',
    message_count INTEGER DEFAULT 0,
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
);

-- Create chat_messages table
CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    tool_calls JSONB,
    tool_call_id TEXT,
    CONSTRAINT fk_session FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_organization_id ON chat_sessions(organization_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_status ON chat_sessions(status);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_created_at ON chat_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_metadata_context_key ON chat_sessions((metadata->>'contextKey'));

CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_role ON chat_messages(role);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_chat_session_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically update updated_at
CREATE TRIGGER update_chat_sessions_updated_at
BEFORE UPDATE ON chat_sessions
FOR EACH ROW
EXECUTE FUNCTION update_chat_session_updated_at();

-- Create function to increment message count
CREATE OR REPLACE FUNCTION increment_session_message_count()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE chat_sessions 
    SET message_count = message_count + 1
    WHERE id = NEW.session_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically increment message count
CREATE TRIGGER increment_message_count
AFTER INSERT ON chat_messages
FOR EACH ROW
EXECUTE FUNCTION increment_session_message_count();

-- Grant permissions (adjust based on your RLS policies)
GRANT ALL ON chat_sessions TO authenticated;
GRANT ALL ON chat_messages TO authenticated;

-- Add RLS (Row Level Security) policies
ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own sessions
CREATE POLICY "Users can view own chat sessions" ON chat_sessions
    FOR SELECT
    USING (auth.uid() = user_id);

-- Policy: Users can create their own sessions
CREATE POLICY "Users can create own chat sessions" ON chat_sessions
    FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own sessions
CREATE POLICY "Users can update own chat sessions" ON chat_sessions
    FOR UPDATE
    USING (auth.uid() = user_id);

-- Policy: Users can view messages from their sessions
CREATE POLICY "Users can view messages from own sessions" ON chat_messages
    FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM chat_sessions 
        WHERE chat_sessions.id = chat_messages.session_id 
        AND chat_sessions.user_id = auth.uid()
    ));

-- Policy: Users can create messages in their sessions
CREATE POLICY "Users can create messages in own sessions" ON chat_messages
    FOR INSERT
    WITH CHECK (EXISTS (
        SELECT 1 FROM chat_sessions 
        WHERE chat_sessions.id = chat_messages.session_id 
        AND chat_sessions.user_id = auth.uid()
    ));

-- Admin policies (users with master_admin or admin system role can see all)
CREATE POLICY "Admins can view all chat sessions" ON chat_sessions
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM users
        WHERE users.id = auth.uid()
        AND users.system_role IN ('master_admin', 'admin')
    ));

CREATE POLICY "Admins can view all chat messages" ON chat_messages
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM users
        WHERE users.id = auth.uid()
        AND users.system_role IN ('master_admin', 'admin')
    ));

-- Create view for session analytics
CREATE OR REPLACE VIEW chat_session_analytics AS
SELECT 
    cs.id,
    cs.user_id,
    cs.organization_id,
    cs.created_at,
    cs.ended_at,
    cs.status,
    cs.message_count,
    cs.metadata,
    EXTRACT(EPOCH FROM (COALESCE(cs.ended_at, NOW()) - cs.created_at)) AS duration_seconds,
    COUNT(CASE WHEN cm.role = 'user' THEN 1 END) AS user_message_count,
    COUNT(CASE WHEN cm.role = 'assistant' THEN 1 END) AS assistant_message_count,
    COUNT(CASE WHEN cm.tool_calls IS NOT NULL THEN 1 END) AS tool_call_count
FROM chat_sessions cs
LEFT JOIN chat_messages cm ON cs.id = cm.session_id
GROUP BY cs.id;

-- Grant access to the analytics view
GRANT SELECT ON chat_session_analytics TO authenticated;

-- Add comments for documentation
COMMENT ON TABLE chat_sessions IS 'Stores chat sessions for AI conversations';
COMMENT ON TABLE chat_messages IS 'Stores individual messages within chat sessions';
COMMENT ON COLUMN chat_sessions.metadata IS 'JSON data including model, temperature, systemPrompt, availableTools, contextType, contextKey';
COMMENT ON COLUMN chat_messages.tool_calls IS 'Array of tool calls made by the assistant';
COMMENT ON COLUMN chat_messages.tool_call_id IS 'ID linking tool response to tool call';