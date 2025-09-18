-- Add chat system tables with support for anonymous users
-- Migration: add_chat_system_tables.sql

-- Chat sessions table - supports both authenticated and anonymous users
CREATE TABLE IF NOT EXISTS chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE, -- Allow NULL for anonymous users
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
    metadata JSONB DEFAULT '{}',
    message_count INTEGER DEFAULT 0,
    last_activity TIMESTAMPTZ DEFAULT NOW()
);

-- Chat messages table
CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    parent_id UUID REFERENCES chat_messages(id) ON DELETE SET NULL, -- For conversation branching
    is_edited BOOLEAN DEFAULT FALSE,
    is_deleted BOOLEAN DEFAULT FALSE,
    token_count INTEGER DEFAULT 0,
    processing_time_ms INTEGER DEFAULT 0
);

-- Chat message tools table - for function calling
CREATE TABLE IF NOT EXISTS chat_message_tools (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    tool_name VARCHAR(100) NOT NULL,
    tool_arguments JSONB DEFAULT '{}',
    tool_result JSONB DEFAULT '{}',
    execution_time_ms INTEGER DEFAULT 0,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'error', 'timeout')),
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Chat session memory - for context awareness
CREATE TABLE IF NOT EXISTS chat_session_memory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    memory_type VARCHAR(50) NOT NULL CHECK (memory_type IN ('short_term', 'long_term', 'context', 'user_profile')),
    key VARCHAR(200) NOT NULL,
    value JSONB NOT NULL,
    importance_score DECIMAL(3,2) DEFAULT 0.5,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);

-- Chat metrics for analytics
CREATE TABLE IF NOT EXISTS chat_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE,
    message_id UUID REFERENCES chat_messages(id) ON DELETE CASCADE,
    metric_name VARCHAR(100) NOT NULL,
    metric_value DECIMAL(10,4) NOT NULL,
    metric_unit VARCHAR(50),
    metadata JSONB DEFAULT '{}',
    recorded_at TIMESTAMPTZ DEFAULT NOW()
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_created_at ON chat_sessions(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_status ON chat_sessions(status);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_last_activity ON chat_sessions(last_activity);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_role ON chat_messages(role);
CREATE INDEX IF NOT EXISTS idx_chat_messages_parent_id ON chat_messages(parent_id);

CREATE INDEX IF NOT EXISTS idx_chat_message_tools_message_id ON chat_message_tools(message_id);
CREATE INDEX IF NOT EXISTS idx_chat_message_tools_tool_name ON chat_message_tools(tool_name);
CREATE INDEX IF NOT EXISTS idx_chat_message_tools_status ON chat_message_tools(status);

CREATE INDEX IF NOT EXISTS idx_chat_session_memory_session_id ON chat_session_memory(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_session_memory_type ON chat_session_memory(memory_type);
CREATE INDEX IF NOT EXISTS idx_chat_session_memory_key ON chat_session_memory(key);
CREATE INDEX IF NOT EXISTS idx_chat_session_memory_expires_at ON chat_session_memory(expires_at);

CREATE INDEX IF NOT EXISTS idx_chat_metrics_session_id ON chat_metrics(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_metrics_metric_name ON chat_metrics(metric_name);
CREATE INDEX IF NOT EXISTS idx_chat_metrics_recorded_at ON chat_metrics(recorded_at);

-- Update triggers for updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_chat_sessions_updated_at BEFORE UPDATE ON chat_sessions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_chat_messages_updated_at BEFORE UPDATE ON chat_messages FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_chat_session_memory_updated_at BEFORE UPDATE ON chat_session_memory FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comments for documentation
COMMENT ON TABLE chat_sessions IS 'Chat sessions supporting both authenticated and anonymous users';
COMMENT ON COLUMN chat_sessions.user_id IS 'NULL for anonymous users, references auth.users for authenticated users';
COMMENT ON TABLE chat_messages IS 'Individual messages within chat sessions with support for branching conversations';
COMMENT ON TABLE chat_message_tools IS 'Tool/function calls made during chat conversations';
COMMENT ON TABLE chat_session_memory IS 'Context and memory storage for chat sessions';
COMMENT ON TABLE chat_metrics IS 'Performance and analytics metrics for chat system';

-- Grant permissions (adjust based on your RLS policies)
-- ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE chat_message_tools ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE chat_session_memory ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE chat_metrics ENABLE ROW LEVEL SECURITY;