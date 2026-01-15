-- Migration: Create enterprise_interest table for tracking enterprise leads
-- Execute manually in Supabase SQL Editor

CREATE TABLE IF NOT EXISTS enterprise_interest (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    organization_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    company_size TEXT NOT NULL,
    expected_call_volume TEXT NOT NULL,
    use_case TEXT NOT NULL,
    additional_notes TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'contacted', 'converted', 'closed')),
    assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enterprise_interest_status ON enterprise_interest(status);
CREATE INDEX IF NOT EXISTS idx_enterprise_interest_created_at ON enterprise_interest(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enterprise_interest_user_id ON enterprise_interest(user_id);

ALTER TABLE enterprise_interest ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Master admins can view all enterprise interest" ON enterprise_interest
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.system_role = 'master_admin'
        )
    );

CREATE POLICY "Master admins can manage enterprise interest" ON enterprise_interest
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.system_role = 'master_admin'
        )
    );

CREATE POLICY "Users can insert their own enterprise interest" ON enterprise_interest
    FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own enterprise interest" ON enterprise_interest
    FOR SELECT
    USING (auth.uid() = user_id);
