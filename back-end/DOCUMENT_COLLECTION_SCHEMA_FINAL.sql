-- ================================================================
-- DOCUMENT COLLECTION FEATURE - DATABASE SCHEMA (FINAL - CORRECTED RLS)
-- Run these SQL statements in your Supabase SQL Editor
-- ================================================================

-- 1. CREATE document_templates TABLE FIRST (no dependencies)
CREATE TABLE IF NOT EXISTS document_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  verification_prompt TEXT NOT NULL,
  required_fields TEXT[] DEFAULT '{}',
  quality_requirements JSONB DEFAULT '{}',
  collection_hints TEXT[],
  is_system_template BOOLEAN DEFAULT FALSE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. CREATE document_requests TABLE
CREATE TABLE IF NOT EXISTS document_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  phone_number TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  document_type TEXT NOT NULL,
  document_description TEXT,
  template_id UUID REFERENCES document_templates(id) ON DELETE SET NULL,
  intensity_level TEXT NOT NULL DEFAULT 'medium' CHECK (intensity_level IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'in_progress', 'awaiting_upload', 'submitted', 'ai_rejected', 'verified', 'failed', 'cancelled'
  )),
  total_call_attempts INTEGER DEFAULT 0,
  total_sms_attempts INTEGER DEFAULT 0,
  last_contact_at TIMESTAMPTZ,
  next_contact_at TIMESTAMPTZ,
  upload_token TEXT UNIQUE,
  upload_link_expires_at TIMESTAMPTZ,
  rejection_context TEXT,
  rejection_count INTEGER DEFAULT 0,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  internal_notes TEXT
);

-- 3. CREATE document_submissions TABLE
CREATE TABLE IF NOT EXISTS document_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES document_requests(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_type TEXT NOT NULL,
  ai_verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (ai_verification_status IN (
    'pending', 'verified', 'rejected', 'needs_review'
  )),
  ai_confidence_score INTEGER,
  ai_feedback TEXT,
  ai_extracted_data JSONB DEFAULT '{}',
  ai_quality_issues TEXT[],
  human_verified BOOLEAN DEFAULT FALSE,
  human_verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  human_verified_at TIMESTAMPTZ,
  human_review_notes TEXT,
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  ip_address TEXT,
  user_agent TEXT
);

-- 4. CREATE document_collection_calls TABLE
CREATE TABLE IF NOT EXISTS document_collection_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES document_requests(id) ON DELETE CASCADE,
  interaction_type TEXT NOT NULL CHECK (interaction_type IN ('call', 'sms')),
  call_id TEXT,
  ultravox_call_id TEXT,
  call_duration INTEGER,
  call_status TEXT,
  recording_url TEXT,
  transcript TEXT,
  sms_id TEXT,
  sms_status TEXT,
  sms_body TEXT,
  outcome TEXT CHECK (outcome IN (
    'answered', 'voicemail', 'no_answer', 'busy', 'failed', 
    'sms_delivered', 'sms_failed', 'link_sent', 'document_promised'
  )),
  conversation_summary TEXT,
  next_action TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. CREATE document_collection_activity_log TABLE
CREATE TABLE IF NOT EXISTS document_collection_activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES document_requests(id) ON DELETE CASCADE,
  activity_type TEXT NOT NULL,
  activity_description TEXT NOT NULL,
  performed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  performed_by_type TEXT DEFAULT 'user' CHECK (performed_by_type IN ('user', 'system', 'ai_agent')),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ================================================================
-- INDEXES
-- ================================================================

CREATE INDEX IF NOT EXISTS idx_document_templates_org ON document_templates(organization_id);
CREATE INDEX IF NOT EXISTS idx_document_templates_system ON document_templates(is_system_template) WHERE is_system_template = true;

CREATE INDEX IF NOT EXISTS idx_document_requests_org ON document_requests(organization_id);
CREATE INDEX IF NOT EXISTS idx_document_requests_status ON document_requests(status);
CREATE INDEX IF NOT EXISTS idx_document_requests_phone ON document_requests(phone_number);
CREATE INDEX IF NOT EXISTS idx_document_requests_upload_token ON document_requests(upload_token) WHERE upload_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_document_requests_next_contact ON document_requests(next_contact_at) WHERE next_contact_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_document_requests_created_by ON document_requests(created_by);
CREATE INDEX IF NOT EXISTS idx_document_requests_dashboard ON document_requests(organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_document_submissions_request ON document_submissions(request_id);
CREATE INDEX IF NOT EXISTS idx_document_submissions_ai_status ON document_submissions(ai_verification_status);
CREATE INDEX IF NOT EXISTS idx_document_submissions_needs_review ON document_submissions(ai_verification_status) WHERE ai_verification_status = 'needs_review';

CREATE INDEX IF NOT EXISTS idx_document_collection_calls_request ON document_collection_calls(request_id);
CREATE INDEX IF NOT EXISTS idx_document_collection_calls_type ON document_collection_calls(interaction_type);
CREATE INDEX IF NOT EXISTS idx_document_collection_calls_created ON document_collection_calls(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_document_activity_log_request ON document_collection_activity_log(request_id);
CREATE INDEX IF NOT EXISTS idx_document_activity_log_created ON document_collection_activity_log(created_at DESC);

-- ================================================================
-- FUNCTIONS
-- ================================================================

CREATE OR REPLACE FUNCTION generate_upload_token()
RETURNS TEXT AS $$
BEGIN
  RETURN encode(gen_random_bytes(32), 'hex');
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION expire_old_upload_links()
RETURNS void AS $$
BEGIN
  UPDATE document_requests
  SET status = 'failed', completed_at = NOW()
  WHERE upload_link_expires_at IS NOT NULL 
    AND upload_link_expires_at < NOW()
    AND status IN ('pending', 'in_progress', 'awaiting_upload')
    AND completed_at IS NULL;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION schedule_next_contact(p_request_id UUID, p_intensity_level TEXT, p_attempt_number INTEGER)
RETURNS TIMESTAMPTZ AS $$
DECLARE v_next_contact TIMESTAMPTZ;
BEGIN
  IF p_intensity_level = 'low' THEN v_next_contact = NOW() + INTERVAL '24 hours';
  ELSIF p_intensity_level = 'medium' THEN v_next_contact = NOW() + INTERVAL '36 hours';
  ELSIF p_intensity_level = 'high' THEN v_next_contact = NOW() + INTERVAL '20 hours';
  ELSIF p_intensity_level = 'urgent' THEN v_next_contact = NOW() + INTERVAL '4 hours';
  ELSE v_next_contact = NOW() + INTERVAL '24 hours';
  END IF;
  RETURN v_next_contact;
END;
$$ LANGUAGE plpgsql;

-- ================================================================
-- TRIGGERS
-- ================================================================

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
  FOR EACH ROW EXECUTE FUNCTION update_document_requests_timestamp();

CREATE OR REPLACE FUNCTION log_document_request_status_change()
RETURNS TRIGGER AS $$
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO document_collection_activity_log (request_id, activity_type, activity_description, performed_by_type, metadata)
    VALUES (NEW.id, 'status_change', 'Status changed from ' || OLD.status || ' to ' || NEW.status, 'system',
      jsonb_build_object('old_status', OLD.status, 'new_status', NEW.status));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS log_status_change ON document_requests;
CREATE TRIGGER log_status_change AFTER UPDATE ON document_requests FOR EACH ROW EXECUTE FUNCTION log_document_request_status_change();

-- ================================================================
-- ROW LEVEL SECURITY (CORRECTED - uses user_roles table)
-- ================================================================

ALTER TABLE document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_collection_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_collection_activity_log ENABLE ROW LEVEL SECURITY;

-- document_templates policies
DROP POLICY IF EXISTS "Users can view templates" ON document_templates;
CREATE POLICY "Users can view templates" ON document_templates FOR SELECT
  USING (is_system_template = true OR organization_id IN (
    SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Service role full access templates" ON document_templates;
CREATE POLICY "Service role full access templates" ON document_templates FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- document_requests policies
DROP POLICY IF EXISTS "Users view requests from org" ON document_requests;
CREATE POLICY "Users view requests from org" ON document_requests FOR SELECT
  USING (organization_id IN (
    SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Users create requests for org" ON document_requests;
CREATE POLICY "Users create requests for org" ON document_requests FOR INSERT
  WITH CHECK (organization_id IN (
    SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Users update requests from org" ON document_requests;
CREATE POLICY "Users update requests from org" ON document_requests FOR UPDATE
  USING (organization_id IN (
    SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Service role full access requests" ON document_requests;
CREATE POLICY "Service role full access requests" ON document_requests FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- document_submissions policies
DROP POLICY IF EXISTS "Users view submissions from org" ON document_submissions;
CREATE POLICY "Users view submissions from org" ON document_submissions FOR SELECT
  USING (request_id IN (
    SELECT id FROM document_requests WHERE organization_id IN (
      SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
    )
  ));

DROP POLICY IF EXISTS "Service role full access submissions" ON document_submissions;
CREATE POLICY "Service role full access submissions" ON document_submissions FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

DROP POLICY IF EXISTS "Public uploads via token" ON document_submissions;
CREATE POLICY "Public uploads via token" ON document_submissions FOR INSERT
  WITH CHECK (true);

-- document_collection_calls policies
DROP POLICY IF EXISTS "Users view calls from org" ON document_collection_calls;
CREATE POLICY "Users view calls from org" ON document_collection_calls FOR SELECT
  USING (request_id IN (
    SELECT id FROM document_requests WHERE organization_id IN (
      SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
    )
  ));

DROP POLICY IF EXISTS "Service role full access calls" ON document_collection_calls;
CREATE POLICY "Service role full access calls" ON document_collection_calls FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- document_collection_activity_log policies
DROP POLICY IF EXISTS "Users view activity from org" ON document_collection_activity_log;
CREATE POLICY "Users view activity from org" ON document_collection_activity_log FOR SELECT
  USING (request_id IN (
    SELECT id FROM document_requests WHERE organization_id IN (
      SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
    )
  ));

DROP POLICY IF EXISTS "Service role full access activity" ON document_collection_activity_log;
CREATE POLICY "Service role full access activity" ON document_collection_activity_log FOR ALL
  USING (auth.jwt()->>'role' = 'service_role');

-- ================================================================
-- SEED DATA
-- ================================================================

INSERT INTO document_templates (name, description, category, verification_prompt, required_fields, quality_requirements, collection_hints, is_system_template)
VALUES 
('Driver''s License', 'Government-issued driver''s license or state ID', 'identity',
  'Verify this is a valid driver''s license. Check for: clear photo of license holder, visible license number, expiration date not passed, all text is legible. Reject if: blurry, expired, partial image, wrong document type.',
  ARRAY['license_number', 'full_name', 'date_of_birth', 'expiration_date', 'photo'],
  '{"min_resolution": 800, "max_blur_score": 30, "requires_color": true}'::jsonb,
  ARRAY['Make sure the entire license is visible', 'Check that it''s not expired', 'Ensure all text is clear and readable'], true),
('Insurance Card', 'Health or auto insurance card', 'insurance',
  'Verify this is a valid insurance card. Check for: insurance company name, policy number, policyholder name, coverage dates. Reject if: blurry, expired coverage, partial image, wrong document.',
  ARRAY['insurance_company', 'policy_number', 'policyholder_name', 'coverage_dates'],
  '{"min_resolution": 800, "max_blur_score": 30}'::jsonb,
  ARRAY['Front and back of card if applicable', 'Make sure policy number is visible', 'Verify coverage is current'], true),
('Pay Stub', 'Recent pay stub or earnings statement', 'financial',
  'Verify this is a valid pay stub. Check for: employer name, employee name, pay period dates, gross/net pay amounts, YTD totals. Reject if: older than 90 days, partial image, altered/edited.',
  ARRAY['employer_name', 'employee_name', 'pay_period', 'gross_pay', 'net_pay'],
  '{"min_resolution": 800, "max_age_days": 90}'::jsonb,
  ARRAY['Should be from the last 3 months', 'Must show employer and employee names clearly', 'All amounts should be visible'], true),
('W2 Tax Form', 'IRS W2 wage and tax statement', 'financial',
  'Verify this is a valid W2 form. Check for: employer EIN, employee SSN (may be partially redacted), wage amounts in boxes 1-6, tax year. Reject if: wrong tax year, partial image, not a W2.',
  ARRAY['tax_year', 'employer_ein', 'wages', 'federal_tax_withheld'],
  '{"min_resolution": 1000, "requires_official_form": true}'::jsonb,
  ARRAY['Must be official IRS W2 form', 'Tax year should match request', 'SSN can be partially redacted for privacy'], true),
('Bank Statement', 'Recent bank statement', 'financial',
  'Verify this is a valid bank statement. Check for: bank name/logo, account holder name, account number (may be partially redacted), statement period, transactions or balance visible. Reject if: older than 90 days, partial, altered.',
  ARRAY['bank_name', 'account_holder', 'statement_period', 'account_number'],
  '{"min_resolution": 800, "max_age_days": 90}'::jsonb,
  ARRAY['Should be from the last 3 months', 'Must show bank name and account holder', 'Account numbers can be partially hidden'], true);

-- ================================================================
-- ✅ SCHEMA COMPLETE - Next: Create storage bucket & configure policies
-- ================================================================
