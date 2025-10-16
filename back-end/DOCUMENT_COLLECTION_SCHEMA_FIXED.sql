-- ================================================================
-- DOCUMENT COLLECTION FEATURE - DATABASE SCHEMA (FIXED ORDER)
-- Run these SQL statements in your Supabase SQL Editor
-- ================================================================

-- 1. CREATE document_templates TABLE FIRST (no dependencies)
-- Pre-configured templates for common document types
CREATE TABLE IF NOT EXISTS document_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE, -- NULL = system-wide template
  
  -- Template Details
  name TEXT NOT NULL, -- e.g., "Driver's License", "Insurance Card"
  description TEXT,
  category TEXT, -- e.g., "identity", "financial", "medical", "legal"
  
  -- AI Vision Configuration
  verification_prompt TEXT NOT NULL, -- Instructions for AI Vision
  required_fields TEXT[] DEFAULT '{}', -- Fields that must be present
  quality_requirements JSONB DEFAULT '{}', -- e.g., {"min_resolution": 1000, "max_blur": 20}
  
  -- AI Voice Script Hints
  collection_hints TEXT[], -- Tips for AI agent when requesting this doc
  
  -- Metadata
  is_system_template BOOLEAN DEFAULT FALSE, -- Created by admin vs user
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. CREATE document_requests TABLE (depends on document_templates)
-- Main table for tracking all document collection requests
CREATE TABLE IF NOT EXISTS document_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Contact Information
  phone_number TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  
  -- Document Details
  document_type TEXT NOT NULL, -- e.g., "Driver's License", "Insurance Card", "Pay Stub", "W2", "Custom"
  document_description TEXT, -- Additional context about what's needed
  template_id UUID REFERENCES document_templates(id) ON DELETE SET NULL,
  
  -- Collection Strategy
  intensity_level TEXT NOT NULL DEFAULT 'medium' CHECK (intensity_level IN ('low', 'medium', 'high', 'urgent')),
  -- Low: 1 call + 1 SMS, 24hr gaps
  -- Medium: 2 calls + 2 SMS over 3 days  
  -- High: 3 calls + 3 SMS over 5 days
  -- Urgent: Multiple daily attempts
  
  -- Status Tracking
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',        -- Created, not started
    'in_progress',    -- Actively collecting
    'awaiting_upload',-- SMS sent, waiting for upload
    'submitted',      -- Document uploaded, pending verification
    'ai_rejected',    -- AI Vision rejected, awaiting human review
    'verified',       -- Successfully verified
    'failed',         -- Collection failed
    'cancelled'       -- User cancelled
  )),
  
  -- Attempt Tracking
  total_call_attempts INTEGER DEFAULT 0,
  total_sms_attempts INTEGER DEFAULT 0,
  last_contact_at TIMESTAMPTZ,
  next_contact_at TIMESTAMPTZ,
  
  -- Submission Link
  upload_token TEXT UNIQUE, -- Unique token for upload URL
  upload_link_expires_at TIMESTAMPTZ, -- 30-day expiration
  
  -- Rejection Context (for retries after AI rejection)
  rejection_context TEXT, -- What was wrong with previous submission
  rejection_count INTEGER DEFAULT 0,
  
  -- Metadata
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  
  -- Notes
  internal_notes TEXT
);

-- 3. CREATE document_submissions TABLE
-- Stores uploaded documents and AI verification results
CREATE TABLE IF NOT EXISTS document_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES document_requests(id) ON DELETE CASCADE,
  
  -- File Information
  file_url TEXT NOT NULL, -- Supabase Storage path (not public URL)
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL, -- bytes
  file_type TEXT NOT NULL, -- mime type
  
  -- AI Vision Verification
  ai_verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (ai_verification_status IN (
    'pending',
    'verified',
    'rejected',
    'needs_review'
  )),
  ai_confidence_score INTEGER, -- 0-100
  ai_feedback TEXT, -- Detailed AI analysis
  ai_extracted_data JSONB DEFAULT '{}', -- Structured data extracted from document
  ai_quality_issues TEXT[], -- e.g., ["blurry", "dark", "partial_image"]
  
  -- Human Verification Override
  human_verified BOOLEAN DEFAULT FALSE,
  human_verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  human_verified_at TIMESTAMPTZ,
  human_review_notes TEXT,
  
  -- Metadata
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  ip_address TEXT, -- For audit trail
  user_agent TEXT
);

-- 4. CREATE document_collection_calls TABLE
-- Track all phone/SMS interactions for document collection
CREATE TABLE IF NOT EXISTS document_collection_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES document_requests(id) ON DELETE CASCADE,
  
  -- Call/SMS Details
  interaction_type TEXT NOT NULL CHECK (interaction_type IN ('call', 'sms')),
  
  -- For calls
  call_id TEXT, -- Twilio/Ultravox call ID
  ultravox_call_id TEXT,
  call_duration INTEGER, -- seconds
  call_status TEXT, -- completed, no-answer, busy, failed
  recording_url TEXT,
  transcript TEXT,
  
  -- For SMS
  sms_id TEXT, -- Twilio SMS ID
  sms_status TEXT, -- sent, delivered, failed, undelivered
  sms_body TEXT,
  
  -- Outcome
  outcome TEXT CHECK (outcome IN (
    'answered',           -- Person answered call
    'voicemail',          -- Went to voicemail
    'no_answer',          -- No answer
    'busy',               -- Line busy
    'failed',             -- Technical failure
    'sms_delivered',      -- SMS successfully delivered
    'sms_failed',         -- SMS failed
    'link_sent',          -- Upload link sent successfully
    'document_promised'   -- Person committed to uploading
  )),
  
  -- AI Agent Notes
  conversation_summary TEXT,
  next_action TEXT, -- What should happen next
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. CREATE document_collection_activity_log TABLE
-- Comprehensive audit trail for all document collection activities
CREATE TABLE IF NOT EXISTS document_collection_activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES document_requests(id) ON DELETE CASCADE,
  
  -- Activity Details
  activity_type TEXT NOT NULL, -- 'status_change', 'call_made', 'sms_sent', 'document_uploaded', 'ai_verified', 'human_reviewed', etc.
  activity_description TEXT NOT NULL,
  
  -- Actor
  performed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL, -- NULL for system actions
  performed_by_type TEXT DEFAULT 'user' CHECK (performed_by_type IN ('user', 'system', 'ai_agent')),
  
  -- Context
  metadata JSONB DEFAULT '{}', -- Additional context
  
  -- Timestamp
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ================================================================
-- INDEXES FOR PERFORMANCE
-- ================================================================

-- document_templates indexes
CREATE INDEX IF NOT EXISTS idx_document_templates_org 
ON document_templates(organization_id);

CREATE INDEX IF NOT EXISTS idx_document_templates_system 
ON document_templates(is_system_template) WHERE is_system_template = true;

-- document_requests indexes
CREATE INDEX IF NOT EXISTS idx_document_requests_org 
ON document_requests(organization_id);

CREATE INDEX IF NOT EXISTS idx_document_requests_status 
ON document_requests(status);

CREATE INDEX IF NOT EXISTS idx_document_requests_phone 
ON document_requests(phone_number);

CREATE INDEX IF NOT EXISTS idx_document_requests_upload_token 
ON document_requests(upload_token) WHERE upload_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_document_requests_next_contact 
ON document_requests(next_contact_at) WHERE next_contact_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_document_requests_created_by 
ON document_requests(created_by);

-- Composite index for dashboard queries
CREATE INDEX IF NOT EXISTS idx_document_requests_dashboard 
ON document_requests(organization_id, status, created_at DESC);

-- document_submissions indexes
CREATE INDEX IF NOT EXISTS idx_document_submissions_request 
ON document_submissions(request_id);

CREATE INDEX IF NOT EXISTS idx_document_submissions_ai_status 
ON document_submissions(ai_verification_status);

CREATE INDEX IF NOT EXISTS idx_document_submissions_needs_review 
ON document_submissions(ai_verification_status) 
WHERE ai_verification_status = 'needs_review';

-- document_collection_calls indexes
CREATE INDEX IF NOT EXISTS idx_document_collection_calls_request 
ON document_collection_calls(request_id);

CREATE INDEX IF NOT EXISTS idx_document_collection_calls_type 
ON document_collection_calls(interaction_type);

CREATE INDEX IF NOT EXISTS idx_document_collection_calls_created 
ON document_collection_calls(created_at DESC);

-- document_collection_activity_log indexes
CREATE INDEX IF NOT EXISTS idx_document_activity_log_request 
ON document_collection_activity_log(request_id);

CREATE INDEX IF NOT EXISTS idx_document_activity_log_created 
ON document_collection_activity_log(created_at DESC);

-- ================================================================
-- FUNCTIONS
-- ================================================================

-- Function to generate unique upload token
CREATE OR REPLACE FUNCTION generate_upload_token()
RETURNS TEXT AS $$
BEGIN
  RETURN encode(gen_random_bytes(32), 'hex');
END;
$$ LANGUAGE plpgsql;

-- Function to auto-expire upload links (run via cron job)
CREATE OR REPLACE FUNCTION expire_old_upload_links()
RETURNS void AS $$
BEGIN
  UPDATE document_requests
  SET 
    status = 'failed',
    completed_at = NOW()
  WHERE 
    upload_link_expires_at IS NOT NULL 
    AND upload_link_expires_at < NOW()
    AND status IN ('pending', 'in_progress', 'awaiting_upload')
    AND completed_at IS NULL;
END;
$$ LANGUAGE plpgsql;

-- Function to schedule next contact based on intensity level
CREATE OR REPLACE FUNCTION schedule_next_contact(
  p_request_id UUID,
  p_intensity_level TEXT,
  p_attempt_number INTEGER
)
RETURNS TIMESTAMPTZ AS $$
DECLARE
  v_next_contact TIMESTAMPTZ;
BEGIN
  -- Low: 1 call + 1 SMS, 24hr wait
  IF p_intensity_level = 'low' THEN
    v_next_contact = NOW() + INTERVAL '24 hours';
  
  -- Medium: 2 calls + 2 SMS over 3 days (contacts every 36 hours)
  ELSIF p_intensity_level = 'medium' THEN
    v_next_contact = NOW() + INTERVAL '36 hours';
  
  -- High: 3 calls + 3 SMS over 5 days (contacts every 20 hours)
  ELSIF p_intensity_level = 'high' THEN
    v_next_contact = NOW() + INTERVAL '20 hours';
  
  -- Urgent: Multiple daily attempts (every 4 hours)
  ELSIF p_intensity_level = 'urgent' THEN
    v_next_contact = NOW() + INTERVAL '4 hours';
  
  ELSE
    v_next_contact = NOW() + INTERVAL '24 hours';
  END IF;
  
  RETURN v_next_contact;
END;
$$ LANGUAGE plpgsql;

-- ================================================================
-- TRIGGERS
-- ================================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_document_requests_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS document_requests_updated_at ON document_requests;
CREATE TRIGGER document_requests_updated_at
  BEFORE UPDATE ON document_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_document_requests_timestamp();

-- Auto-log status changes
CREATE OR REPLACE FUNCTION log_document_request_status_change()
RETURNS TRIGGER AS $$
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO document_collection_activity_log (
      request_id,
      activity_type,
      activity_description,
      performed_by_type,
      metadata
    ) VALUES (
      NEW.id,
      'status_change',
      'Status changed from ' || OLD.status || ' to ' || NEW.status,
      'system',
      jsonb_build_object(
        'old_status', OLD.status,
        'new_status', NEW.status
      )
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS log_status_change ON document_requests;
CREATE TRIGGER log_status_change
  AFTER UPDATE ON document_requests
  FOR EACH ROW
  EXECUTE FUNCTION log_document_request_status_change();

-- ================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ================================================================

-- Enable RLS on all tables
ALTER TABLE document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_collection_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_collection_activity_log ENABLE ROW LEVEL SECURITY;

-- document_templates policies (users can view system templates + their org's templates)
DROP POLICY IF EXISTS "Users can view templates" ON document_templates;
CREATE POLICY "Users can view templates"
  ON document_templates FOR SELECT
  USING (
    is_system_template = true 
    OR organization_id IN (
      SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Service role has full access to templates" ON document_templates;
CREATE POLICY "Service role has full access to templates"
  ON document_templates FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- document_requests policies
DROP POLICY IF EXISTS "Users can view requests from their organization" ON document_requests;
CREATE POLICY "Users can view requests from their organization"
  ON document_requests FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can create requests for their organization" ON document_requests;
CREATE POLICY "Users can create requests for their organization"
  ON document_requests FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can update requests from their organization" ON document_requests;
CREATE POLICY "Users can update requests from their organization"
  ON document_requests FOR UPDATE
  USING (
    organization_id IN (
      SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Service role has full access to document_requests" ON document_requests;
CREATE POLICY "Service role has full access to document_requests"
  ON document_requests FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- document_submissions policies
DROP POLICY IF EXISTS "Users can view submissions from their org requests" ON document_submissions;
CREATE POLICY "Users can view submissions from their org requests"
  ON document_submissions FOR SELECT
  USING (
    request_id IN (
      SELECT id FROM document_requests 
      WHERE organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Service role has full access to document_submissions" ON document_submissions;
CREATE POLICY "Service role has full access to document_submissions"
  ON document_submissions FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- Allow public uploads via token (for external users submitting documents)
DROP POLICY IF EXISTS "Anyone with valid token can upload documents" ON document_submissions;
CREATE POLICY "Anyone with valid token can upload documents"
  ON document_submissions FOR INSERT
  WITH CHECK (true); -- Token validation happens in application layer

-- document_collection_calls policies
DROP POLICY IF EXISTS "Users can view calls from their org requests" ON document_collection_calls;
CREATE POLICY "Users can view calls from their org requests"
  ON document_collection_calls FOR SELECT
  USING (
    request_id IN (
      SELECT id FROM document_requests 
      WHERE organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Service role has full access to document_collection_calls" ON document_collection_calls;
CREATE POLICY "Service role has full access to document_collection_calls"
  ON document_collection_calls FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- document_collection_activity_log policies
DROP POLICY IF EXISTS "Users can view activity from their org requests" ON document_collection_activity_log;
CREATE POLICY "Users can view activity from their org requests"
  ON document_collection_activity_log FOR SELECT
  USING (
    request_id IN (
      SELECT id FROM document_requests 
      WHERE organization_id IN (
        SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Service role has full access to activity_log" ON document_collection_activity_log;
CREATE POLICY "Service role has full access to activity_log"
  ON document_collection_activity_log FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ================================================================
-- SEED DATA - System-wide document templates
-- ================================================================

INSERT INTO document_templates (
  name, 
  description, 
  category, 
  verification_prompt,
  required_fields,
  quality_requirements,
  collection_hints,
  is_system_template
) VALUES 
(
  'Driver''s License',
  'Government-issued driver''s license or state ID',
  'identity',
  'Verify this is a valid driver''s license. Check for: clear photo of license holder, visible license number, expiration date not passed, all text is legible. Reject if: blurry, expired, partial image, wrong document type.',
  ARRAY['license_number', 'full_name', 'date_of_birth', 'expiration_date', 'photo'],
  '{"min_resolution": 800, "max_blur_score": 30, "requires_color": true}'::jsonb,
  ARRAY['Make sure the entire license is visible', 'Check that it''s not expired', 'Ensure all text is clear and readable'],
  true
),
(
  'Insurance Card',
  'Health or auto insurance card',
  'insurance',
  'Verify this is a valid insurance card. Check for: insurance company name, policy number, policyholder name, coverage dates. Reject if: blurry, expired coverage, partial image, wrong document.',
  ARRAY['insurance_company', 'policy_number', 'policyholder_name', 'coverage_dates'],
  '{"min_resolution": 800, "max_blur_score": 30}'::jsonb,
  ARRAY['Front and back of card if applicable', 'Make sure policy number is visible', 'Verify coverage is current'],
  true
),
(
  'Pay Stub',
  'Recent pay stub or earnings statement',
  'financial',
  'Verify this is a valid pay stub. Check for: employer name, employee name, pay period dates, gross/net pay amounts, YTD totals. Reject if: older than 90 days, partial image, altered/edited.',
  ARRAY['employer_name', 'employee_name', 'pay_period', 'gross_pay', 'net_pay'],
  '{"min_resolution": 800, "max_age_days": 90}'::jsonb,
  ARRAY['Should be from the last 3 months', 'Must show employer and employee names clearly', 'All amounts should be visible'],
  true
),
(
  'W2 Tax Form',
  'IRS W2 wage and tax statement',
  'financial',
  'Verify this is a valid W2 form. Check for: employer EIN, employee SSN (may be partially redacted), wage amounts in boxes 1-6, tax year. Reject if: wrong tax year, partial image, not a W2.',
  ARRAY['tax_year', 'employer_ein', 'wages', 'federal_tax_withheld'],
  '{"min_resolution": 1000, "requires_official_form": true}'::jsonb,
  ARRAY['Must be official IRS W2 form', 'Tax year should match request', 'SSN can be partially redacted for privacy'],
  true
),
(
  'Bank Statement',
  'Recent bank statement',
  'financial',
  'Verify this is a valid bank statement. Check for: bank name/logo, account holder name, account number (may be partially redacted), statement period, transactions or balance visible. Reject if: older than 90 days, partial, altered.',
  ARRAY['bank_name', 'account_holder', 'statement_period', 'account_number'],
  '{"min_resolution": 800, "max_age_days": 90}'::jsonb,
  ARRAY['Should be from the last 3 months', 'Must show bank name and account holder', 'Account numbers can be partially hidden'],
  true
);

-- ================================================================
-- MIGRATION COMPLETE ✅
-- Next steps:
-- 1. Create 'document-collection' storage bucket in Supabase
-- 2. Configure bucket RLS policies (see DOCUMENT_COLLECTION_STORAGE_SETUP.md)
-- 3. Set up cron job to run expire_old_upload_links() daily
-- ================================================================
