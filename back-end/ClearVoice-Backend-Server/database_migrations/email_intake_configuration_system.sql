-- =====================================================
-- EMAIL INTAKE CONFIGURATION SYSTEM
-- =====================================================
-- This migration creates the tables needed for customizable email intake
-- configurations for AI Receptionists. Allows end-users to define custom
-- questions and email destinations, with prompt engineer approval workflow.
--
-- EXECUTION: Run this in Supabase SQL Editor manually per user preferences.
-- =====================================================

-- 1. Email Intake Configurations (main config per receptionist)
CREATE TABLE IF NOT EXISTS email_intake_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receptionist_config_id UUID NOT NULL REFERENCES receptionist_configs(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Feature toggle
    is_enabled BOOLEAN DEFAULT false,
    
    -- Email destination settings
    recipient_email VARCHAR(255) NOT NULL,
    email_subject_template VARCHAR(500) DEFAULT 'New Intake from {{caller_name}} - {{business_name}}',
    cc_emails TEXT[], -- Array of CC recipients
    
    -- Current approved version (null if no approved versions yet)
    current_version_id UUID,
    
    -- Metadata
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Ensure one config per receptionist
    CONSTRAINT unique_receptionist_email_config UNIQUE (receptionist_config_id)
);

-- 2. Email Intake Config Versions (versioned questions with approval workflow)
CREATE TABLE IF NOT EXISTS email_intake_config_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id UUID NOT NULL REFERENCES email_intake_configs(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL DEFAULT 1,
    
    -- Questions configuration (JSONB array)
    -- Each question: {field_key, question_text, answer_type, required, follow_up_prompt, validation_rules, ordering}
    questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    
    -- Prompt engineer's approved prompt snippet (injected into main prompt)
    prompt_snippet TEXT,
    
    -- Generated tool schema (for Ultravox dynamic parameters)
    tool_schema_json JSONB,
    
    -- Workflow status: draft -> pending_review -> approved/rejected
    status VARCHAR(50) DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'approved', 'rejected')),
    
    -- Change tracking
    change_reason TEXT,
    submission_notes TEXT, -- Notes from user when submitting for review
    
    -- User who created/submitted this version
    submitted_by UUID REFERENCES auth.users(id),
    submitted_at TIMESTAMPTZ,
    
    -- Prompt engineer review
    reviewed_by UUID REFERENCES auth.users(id),
    reviewed_at TIMESTAMPTZ,
    review_notes TEXT, -- Prompt engineer's feedback
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Ensure unique version numbers per config
    CONSTRAINT unique_config_version UNIQUE (config_id, version_number)
);

-- 3. Email Intake Submissions (log of sent emails)
CREATE TABLE IF NOT EXISTS email_intake_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id UUID NOT NULL REFERENCES email_intake_configs(id) ON DELETE CASCADE,
    config_version_id UUID REFERENCES email_intake_config_versions(id),
    call_id BIGINT REFERENCES calls(id),
    ultravox_call_id VARCHAR(255),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Collected data
    answers_json JSONB NOT NULL, -- {field_key: answer_value, ...}
    caller_phone VARCHAR(50),
    caller_name VARCHAR(255),
    
    -- Email delivery status
    email_status VARCHAR(50) DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed', 'retrying')),
    recipient_email VARCHAR(255),
    email_sent_at TIMESTAMPTZ,
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Add foreign key for current_version_id (after table exists)
ALTER TABLE email_intake_configs 
ADD CONSTRAINT fk_current_version 
FOREIGN KEY (current_version_id) REFERENCES email_intake_config_versions(id);

-- 5. Indexes for performance
CREATE INDEX IF NOT EXISTS idx_email_intake_configs_org ON email_intake_configs(organization_id);
CREATE INDEX IF NOT EXISTS idx_email_intake_configs_receptionist ON email_intake_configs(receptionist_config_id);
CREATE INDEX IF NOT EXISTS idx_email_intake_versions_config ON email_intake_config_versions(config_id);
CREATE INDEX IF NOT EXISTS idx_email_intake_versions_status ON email_intake_config_versions(status);
CREATE INDEX IF NOT EXISTS idx_email_intake_versions_pending ON email_intake_config_versions(status) WHERE status = 'pending_review';
CREATE INDEX IF NOT EXISTS idx_email_intake_submissions_call ON email_intake_submissions(call_id);
CREATE INDEX IF NOT EXISTS idx_email_intake_submissions_org ON email_intake_submissions(organization_id);
CREATE INDEX IF NOT EXISTS idx_email_intake_submissions_config ON email_intake_submissions(config_id);

-- 6. RLS Policies

-- Enable RLS
ALTER TABLE email_intake_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_intake_config_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_intake_submissions ENABLE ROW LEVEL SECURITY;

-- Configs: Org members can view/manage their own configs
CREATE POLICY "email_intake_configs_select_policy" ON email_intake_configs
    FOR SELECT USING (
        organization_id IN (
            SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
        )
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND system_role IN ('super_admin', 'master_admin', 'lojiq_internal'))
    );

CREATE POLICY "email_intake_configs_insert_policy" ON email_intake_configs
    FOR INSERT WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "email_intake_configs_update_policy" ON email_intake_configs
    FOR UPDATE USING (
        organization_id IN (
            SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
        )
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND system_role IN ('super_admin', 'master_admin', 'lojiq_internal'))
    );

CREATE POLICY "email_intake_configs_delete_policy" ON email_intake_configs
    FOR DELETE USING (
        organization_id IN (
            SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
        )
    );

-- Versions: Similar policies plus prompt engineers can view all pending
CREATE POLICY "email_intake_versions_select_policy" ON email_intake_config_versions
    FOR SELECT USING (
        config_id IN (
            SELECT id FROM email_intake_configs WHERE organization_id IN (
                SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
            )
        )
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND system_role IN ('super_admin', 'master_admin', 'lojiq_internal'))
    );

CREATE POLICY "email_intake_versions_insert_policy" ON email_intake_config_versions
    FOR INSERT WITH CHECK (
        config_id IN (
            SELECT id FROM email_intake_configs WHERE organization_id IN (
                SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
            )
        )
    );

CREATE POLICY "email_intake_versions_update_policy" ON email_intake_config_versions
    FOR UPDATE USING (
        config_id IN (
            SELECT id FROM email_intake_configs WHERE organization_id IN (
                SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
            )
        )
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND system_role IN ('super_admin', 'master_admin', 'lojiq_internal'))
    );

-- Submissions: Org members can view their own, lojiq internal can view all
CREATE POLICY "email_intake_submissions_select_policy" ON email_intake_submissions
    FOR SELECT USING (
        organization_id IN (
            SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
        )
        OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND system_role IN ('super_admin', 'master_admin', 'lojiq_internal'))
    );

CREATE POLICY "email_intake_submissions_insert_policy" ON email_intake_submissions
    FOR INSERT WITH CHECK (true); -- Service role only for tool submissions

-- 7. Updated_at trigger function (if not exists)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 8. Add updated_at triggers
DROP TRIGGER IF EXISTS update_email_intake_configs_updated_at ON email_intake_configs;
CREATE TRIGGER update_email_intake_configs_updated_at
    BEFORE UPDATE ON email_intake_configs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_email_intake_versions_updated_at ON email_intake_config_versions;
CREATE TRIGGER update_email_intake_versions_updated_at
    BEFORE UPDATE ON email_intake_config_versions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_email_intake_submissions_updated_at ON email_intake_submissions;
CREATE TRIGGER update_email_intake_submissions_updated_at
    BEFORE UPDATE ON email_intake_submissions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 9. Comments for documentation
COMMENT ON TABLE email_intake_configs IS 'Main configuration for email intake feature per receptionist. Stores recipient email and links to approved version.';
COMMENT ON TABLE email_intake_config_versions IS 'Versioned question sets with prompt engineer approval workflow. Each version contains questions and the approved prompt snippet to inject.';
COMMENT ON TABLE email_intake_submissions IS 'Audit log of all email intakes sent during calls. Tracks delivery status and retry attempts.';

COMMENT ON COLUMN email_intake_config_versions.questions_json IS 'Array of question objects: [{field_key, question_text, answer_type, required, follow_up_prompt, validation_rules, ordering}]. answer_type: text, email, phone, choice, date, boolean, number';
COMMENT ON COLUMN email_intake_config_versions.prompt_snippet IS 'The approved prompt text that gets injected into the receptionist prompt. Written/edited by prompt engineers.';
COMMENT ON COLUMN email_intake_config_versions.tool_schema_json IS 'Auto-generated Ultravox tool schema based on questions. Used for dynamic parameter validation.';
