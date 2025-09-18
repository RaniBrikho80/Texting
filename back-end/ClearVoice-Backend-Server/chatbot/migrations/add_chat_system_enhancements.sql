-- Migration: Add Chat System Enhancements
-- Description: Extends chat system with advanced features for ChatGPT parity

-- Add new columns to chat_messages for enhanced features
ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS content_type TEXT DEFAULT 'text' CHECK (content_type IN ('text', 'code', 'image', 'file')),
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
ADD COLUMN IF NOT EXISTS parent_message_id TEXT REFERENCES chat_messages(id),
ADD COLUMN IF NOT EXISTS branch_id TEXT,
ADD COLUMN IF NOT EXISTS is_active_branch BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS original_message_id TEXT REFERENCES chat_messages(id),
ADD COLUMN IF NOT EXISTS completion_id TEXT,
ADD COLUMN IF NOT EXISTS state TEXT DEFAULT 'draft' CHECK (state IN ('draft', 'queued', 'first_token', 'streaming', 'done', 'cancelled', 'error')),
ADD COLUMN IF NOT EXISTS error_type TEXT CHECK (error_type IN ('model_error', 'network_error', 'policy_error', 'rate_limited')),
ADD COLUMN IF NOT EXISTS error_details JSONB,
ADD COLUMN IF NOT EXISTS file_metadata JSONB,
ADD COLUMN IF NOT EXISTS token_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS generation_time_ms INTEGER,
ADD COLUMN IF NOT EXISTS first_token_time_ms INTEGER;

-- Create user memory tables for short and long-term memory
CREATE TABLE IF NOT EXISTS user_memories (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    memory_type TEXT NOT NULL CHECK (memory_type IN ('short_term', 'long_term')),
    content TEXT NOT NULL,
    embedding JSONB, -- Store as JSONB array, can be migrated to vector type later
    embedding_model TEXT DEFAULT 'text-embedding-ada-002',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE, -- For short-term memory expiration
    is_active BOOLEAN DEFAULT true,
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Create session memory cache table
CREATE TABLE IF NOT EXISTS session_memories (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    embedding JSONB, -- Store as JSONB array
    embedding_model TEXT DEFAULT 'text-embedding-ada-002',
    relevance_score FLOAT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_session FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
);

-- Create metrics table for observability
CREATE TABLE IF NOT EXISTS chat_metrics (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id TEXT REFERENCES chat_sessions(id) ON DELETE SET NULL,
    message_id TEXT REFERENCES chat_messages(id) ON DELETE SET NULL,
    metric_type TEXT NOT NULL CHECK (metric_type IN ('token_usage', 'latency', 'abort', 'error', 'tool_call')),
    value JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Create daily usage aggregates
CREATE TABLE IF NOT EXISTS daily_token_usage (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    total_tokens INTEGER DEFAULT 0,
    prompt_tokens INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    tool_tokens INTEGER DEFAULT 0,
    aborted_tokens INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (user_id, date),
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Create abuse detection table
CREATE TABLE IF NOT EXISTS content_flags (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id TEXT REFERENCES chat_sessions(id) ON DELETE SET NULL,
    message_id TEXT REFERENCES chat_messages(id) ON DELETE SET NULL,
    flag_type TEXT NOT NULL CHECK (flag_type IN ('profanity', 'pii', 'spam', 'abuse', 'policy_violation')),
    severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    content_sample TEXT,
    action_taken TEXT CHECK (action_taken IN ('logged', 'warned', 'blocked', 'rate_limited')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Create dynamic tool registry
CREATE TABLE IF NOT EXISTS tool_registry (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    schema JSONB NOT NULL, -- OpenAI function schema
    handler_config JSONB NOT NULL, -- {type: 'builtin'|'webhook'|'lambda', endpoint: '...'}
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert default tools
INSERT INTO tool_registry (id, name, description, schema, handler_config) VALUES
    ('validate-email', 'validateEmail', 'Validate email address format', 
     '{"type":"function","function":{"name":"validateEmail","description":"Validate email address format","parameters":{"type":"object","properties":{"email":{"type":"string","description":"Email address to validate"}},"required":["email"]}}}',
     '{"type":"builtin"}'),
    ('lookup-company', 'lookupCompany', 'Look up company information',
     '{"type":"function","function":{"name":"lookupCompany","description":"Look up company information","parameters":{"type":"object","properties":{"companyName":{"type":"string","description":"Company name to look up"}},"required":["companyName"]}}}',
     '{"type":"builtin"}'),
    ('create-account', 'createAccount', 'Create a new user account',
     '{"type":"function","function":{"name":"createAccount","description":"Create a new user account","parameters":{"type":"object","properties":{"email":{"type":"string","description":"User email address"},"companyName":{"type":"string","description":"Company name"},"fullName":{"type":"string","description":"User full name"}},"required":["email","companyName","fullName"]}}}',
     '{"type":"builtin"}')
ON CONFLICT (name) DO NOTHING;

-- Create new indexes
CREATE INDEX IF NOT EXISTS idx_chat_messages_parent_message_id ON chat_messages(parent_message_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_branch_id ON chat_messages(branch_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_original_message_id ON chat_messages(original_message_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_state ON chat_messages(state);
CREATE INDEX IF NOT EXISTS idx_chat_messages_completion_id ON chat_messages(completion_id);

CREATE INDEX IF NOT EXISTS idx_user_memories_user_id ON user_memories(user_id);
CREATE INDEX IF NOT EXISTS idx_user_memories_type ON user_memories(memory_type);
CREATE INDEX IF NOT EXISTS idx_user_memories_expires_at ON user_memories(expires_at) WHERE expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_session_memories_session_id ON session_memories(session_id);
CREATE INDEX IF NOT EXISTS idx_session_memories_relevance ON session_memories(relevance_score DESC);

CREATE INDEX IF NOT EXISTS idx_chat_metrics_user_id ON chat_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_metrics_session_id ON chat_metrics(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_metrics_created_at ON chat_metrics(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_metrics_type ON chat_metrics(metric_type);

CREATE INDEX IF NOT EXISTS idx_daily_token_usage_user_date ON daily_token_usage(user_id, date DESC);

CREATE INDEX IF NOT EXISTS idx_content_flags_user_id ON content_flags(user_id);
CREATE INDEX IF NOT EXISTS idx_content_flags_created_at ON content_flags(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_content_flags_type ON content_flags(flag_type);

-- Update trigger to track message updates
CREATE OR REPLACE FUNCTION update_chat_message_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_chat_messages_updated_at
BEFORE UPDATE ON chat_messages
FOR EACH ROW
EXECUTE FUNCTION update_chat_message_updated_at();

-- Create function to update daily token usage
CREATE OR REPLACE FUNCTION update_daily_token_usage()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.metric_type = 'token_usage' AND NEW.value->>'total_tokens' IS NOT NULL THEN
        INSERT INTO daily_token_usage (user_id, date, total_tokens, prompt_tokens, completion_tokens)
        VALUES (
            NEW.user_id,
            CURRENT_DATE,
            (NEW.value->>'total_tokens')::INTEGER,
            COALESCE((NEW.value->>'prompt_tokens')::INTEGER, 0),
            COALESCE((NEW.value->>'completion_tokens')::INTEGER, 0)
        )
        ON CONFLICT (user_id, date) DO UPDATE
        SET 
            total_tokens = daily_token_usage.total_tokens + (NEW.value->>'total_tokens')::INTEGER,
            prompt_tokens = daily_token_usage.prompt_tokens + COALESCE((NEW.value->>'prompt_tokens')::INTEGER, 0),
            completion_tokens = daily_token_usage.completion_tokens + COALESCE((NEW.value->>'completion_tokens')::INTEGER, 0),
            updated_at = NOW();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for daily token usage
CREATE TRIGGER update_token_usage_trigger
AFTER INSERT ON chat_metrics
FOR EACH ROW
EXECUTE FUNCTION update_daily_token_usage();

-- Grant permissions
GRANT ALL ON user_memories TO authenticated;
GRANT ALL ON session_memories TO authenticated;
GRANT ALL ON chat_metrics TO authenticated;
GRANT ALL ON daily_token_usage TO authenticated;
GRANT ALL ON content_flags TO authenticated;
GRANT SELECT ON tool_registry TO authenticated;

-- Enable RLS
ALTER TABLE user_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_token_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE tool_registry ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user memories
CREATE POLICY "Users can view own memories" ON user_memories
    FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create own memories" ON user_memories
    FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own memories" ON user_memories
    FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own memories" ON user_memories
    FOR DELETE
    USING (auth.uid() = user_id);

-- RLS Policy for session memories
CREATE POLICY "Users can view session memories" ON session_memories
    FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM chat_sessions 
        WHERE chat_sessions.id = session_memories.session_id 
        AND chat_sessions.user_id = auth.uid()
    ));

-- RLS Policies for metrics
CREATE POLICY "Users can view own metrics" ON chat_metrics
    FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can view own token usage" ON daily_token_usage
    FOR SELECT
    USING (auth.uid() = user_id);

-- RLS Policy for content flags
CREATE POLICY "Users can view own content flags" ON content_flags
    FOR SELECT
    USING (auth.uid() = user_id);

-- RLS Policy for tool registry
CREATE POLICY "Users can view active tools" ON tool_registry
    FOR SELECT
    USING (is_active = true);

-- Admin policies
CREATE POLICY "Admins can manage memories" ON user_memories
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM users 
        WHERE users.id = auth.uid() 
        AND users.system_role IN ('master_admin', 'admin')
    ));

CREATE POLICY "Admins can view all metrics" ON chat_metrics
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM users 
        WHERE users.id = auth.uid() 
        AND users.system_role IN ('master_admin', 'admin')
    ));

CREATE POLICY "Admins can manage content flags" ON content_flags
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM users 
        WHERE users.id = auth.uid() 
        AND users.system_role IN ('master_admin', 'admin')
    ));

CREATE POLICY "Admins can manage tool registry" ON tool_registry
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM users 
        WHERE users.id = auth.uid() 
        AND users.system_role IN ('master_admin', 'admin')
    ));

-- Create enhanced session analytics view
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
    COUNT(CASE WHEN cm.tool_calls IS NOT NULL THEN 1 END) AS tool_call_count,
    COUNT(DISTINCT cm.branch_id) AS branch_count,
    COUNT(DISTINCT cm.completion_id) AS alternate_reply_count,
    SUM(cm.token_count) AS total_tokens,
    AVG(cm.generation_time_ms) AS avg_generation_time_ms,
    COUNT(CASE WHEN cm.state = 'cancelled' THEN 1 END) AS cancelled_count,
    COUNT(CASE WHEN cm.state = 'error' THEN 1 END) AS error_count
FROM chat_sessions cs
LEFT JOIN chat_messages cm ON cs.id = cm.session_id
GROUP BY cs.id;

-- Create user token quota view (simplified without organization_memberships)
CREATE OR REPLACE VIEW user_token_quotas AS
SELECT
    u.id AS user_id,
    u.email,
    COALESCE(dtu.total_tokens, 0) AS tokens_used_today,
    100000 AS daily_token_limit, -- Default limit, can be customized later
    CASE
        WHEN COALESCE(dtu.total_tokens, 0) >= 100000
        THEN true
        ELSE false
    END AS is_rate_limited,
    GREATEST(0, 100000 - COALESCE(dtu.total_tokens, 0)) AS tokens_remaining
FROM users u
LEFT JOIN daily_token_usage dtu ON u.id = dtu.user_id AND dtu.date = CURRENT_DATE;

-- Grant access to views
GRANT SELECT ON chat_session_analytics TO authenticated;
GRANT SELECT ON user_token_quotas TO authenticated;

-- Add comments
COMMENT ON COLUMN chat_messages.parent_message_id IS 'For message branching - references the parent message';
COMMENT ON COLUMN chat_messages.branch_id IS 'Unique identifier for a conversation branch';
COMMENT ON COLUMN chat_messages.original_message_id IS 'For alternate replies - references the original message';
COMMENT ON COLUMN chat_messages.completion_id IS 'Unique identifier for a completion attempt';
COMMENT ON COLUMN chat_messages.state IS 'Current state of message generation';
COMMENT ON COLUMN chat_messages.file_metadata IS 'Metadata for attached files/images including signed URLs';
COMMENT ON TABLE user_memories IS 'Stores short and long-term memories for users';
COMMENT ON TABLE session_memories IS 'Caches relevant memories for active sessions';
COMMENT ON TABLE chat_metrics IS 'Detailed metrics and observability data';
COMMENT ON TABLE daily_token_usage IS 'Aggregated daily token usage per user';
COMMENT ON TABLE content_flags IS 'Tracks content policy violations and abuse';
COMMENT ON TABLE tool_registry IS 'Dynamic registry of available tools/functions';