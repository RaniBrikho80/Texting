-- Migration: Create enterprise_interest table for tracking enterprise leads
-- Date: 2026-01-15
-- Execute manually in Supabase SQL Editor
-- NOTE: If you experience timeouts, run each statement separately

-- Step 1: Create the table
CREATE TABLE IF NOT EXISTS enterprise_interest (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID,
    organization_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    company_size TEXT NOT NULL,
    expected_call_volume TEXT NOT NULL,
    use_case TEXT NOT NULL,
    additional_notes TEXT,
    status TEXT DEFAULT 'pending',
    assigned_to UUID,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 2: Create indexes
CREATE INDEX IF NOT EXISTS idx_enterprise_interest_status ON enterprise_interest(status);
CREATE INDEX IF NOT EXISTS idx_enterprise_interest_created_at ON enterprise_interest(created_at DESC);

-- Step 3: Enable RLS
ALTER TABLE enterprise_interest ENABLE ROW LEVEL SECURITY;

-- Step 4: Allow inserts from authenticated users
DROP POLICY IF EXISTS "Allow inserts" ON enterprise_interest;
CREATE POLICY "Allow inserts" ON enterprise_interest
    FOR INSERT
    WITH CHECK (true);

-- Step 5: Allow users to view their own records
DROP POLICY IF EXISTS "Users view own" ON enterprise_interest;
CREATE POLICY "Users view own" ON enterprise_interest
    FOR SELECT
    USING (user_id = auth.uid());

-- Step 6: Allow all operations for service role (backend)
DROP POLICY IF EXISTS "Service role access" ON enterprise_interest;
CREATE POLICY "Service role access" ON enterprise_interest
    FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role');
