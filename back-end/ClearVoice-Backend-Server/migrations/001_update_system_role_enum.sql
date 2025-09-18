-- Migration: Update system role enum to new structure
-- This migration updates the system_role enum from (agent, org_admin, master_admin) 
-- to (user, beta_tester, developer, admin, master_admin)

-- Step 1: Drop dependent policies temporarily
DROP POLICY IF EXISTS "Admins can view all chat sessions" ON chat_sessions;
DROP POLICY IF EXISTS "Admins can view all chat messages" ON chat_messages;
DROP POLICY IF EXISTS "Admins can manage memories" ON user_memories;
DROP POLICY IF EXISTS "Admins can view all metrics" ON chat_metrics;
DROP POLICY IF EXISTS "Admins can manage content flags" ON content_flags;
DROP POLICY IF EXISTS "Admins can manage tool registry" ON tool_registry;

-- Step 2: Create new enum type
CREATE TYPE system_role_enum_new AS ENUM (
    'master_admin',
    'admin', 
    'developer',
    'beta_tester',
    'user'
);

-- Step 3: Add temporary column with new enum type
ALTER TABLE users ADD COLUMN system_role_new system_role_enum_new;

-- Step 4: Migrate existing data
UPDATE users SET system_role_new = 
    CASE 
        WHEN system_role::text = 'master_admin' THEN 'master_admin'::system_role_enum_new
        WHEN system_role::text = 'org_admin' THEN 'user'::system_role_enum_new
        WHEN system_role::text = 'agent' THEN 'user'::system_role_enum_new
        ELSE 'user'::system_role_enum_new
    END;

-- Step 5: Drop old column
ALTER TABLE users DROP COLUMN system_role;

-- Step 6: Rename new column to system_role
ALTER TABLE users RENAME COLUMN system_role_new TO system_role;

-- Step 7: Set NOT NULL constraint
ALTER TABLE users ALTER COLUMN system_role SET NOT NULL;

-- Step 8: Set default value
ALTER TABLE users ALTER COLUMN system_role SET DEFAULT 'user'::system_role_enum_new;

-- Step 9: Drop old enum type
DROP TYPE IF EXISTS system_role_enum;

-- Step 10: Rename new enum type to system_role_enum
ALTER TYPE system_role_enum_new RENAME TO system_role_enum;

-- Step 11: Recreate policies with new enum values
-- Policy for chat_sessions
CREATE POLICY "Admins can view all chat sessions" ON chat_sessions
    FOR ALL
    TO authenticated
    USING (
        auth.uid() IN (
            SELECT id FROM users 
            WHERE system_role IN ('master_admin', 'admin')
        )
    );

-- Policy for chat_messages
CREATE POLICY "Admins can view all chat messages" ON chat_messages
    FOR ALL
    TO authenticated
    USING (
        auth.uid() IN (
            SELECT id FROM users 
            WHERE system_role IN ('master_admin', 'admin')
        )
    );

-- Policy for user_memories
CREATE POLICY "Admins can manage memories" ON user_memories
    FOR ALL
    TO authenticated
    USING (
        auth.uid() IN (
            SELECT id FROM users 
            WHERE system_role IN ('master_admin', 'admin')
        )
    );

-- Policy for chat_metrics
CREATE POLICY "Admins can view all metrics" ON chat_metrics
    FOR ALL
    TO authenticated
    USING (
        auth.uid() IN (
            SELECT id FROM users 
            WHERE system_role IN ('master_admin', 'admin')
        )
    );

-- Policy for content_flags
CREATE POLICY "Admins can manage content flags" ON content_flags
    FOR ALL
    TO authenticated
    USING (
        auth.uid() IN (
            SELECT id FROM users 
            WHERE system_role IN ('master_admin', 'admin')
        )
    );

-- Policy for tool_registry
CREATE POLICY "Admins can manage tool registry" ON tool_registry
    FOR ALL
    TO authenticated
    USING (
        auth.uid() IN (
            SELECT id FROM users 
            WHERE system_role = 'master_admin'
        )
    );

-- Step 12: Add comments for documentation
COMMENT ON TYPE system_role_enum IS 'System-level roles that determine platform-wide permissions';
COMMENT ON COLUMN users.system_role IS 'System role determining platform access level: master_admin (full system), admin (customer success portal), developer (dev tools), beta_tester (beta features), user (standard)';