-- =====================================================
-- SALESFORCE INTEGRATION SCHEMA
-- Organization-scoped Salesforce integration for ClearVoice AI
-- =====================================================

-- Table 1: Organization-level Salesforce credentials
-- Each organization connects their own Salesforce instance
CREATE TABLE IF NOT EXISTS salesforce_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Salesforce OAuth credentials (encrypted)
  salesforce_instance_url TEXT NOT NULL, -- e.g., https://mikemorse.my.salesforce.com
  salesforce_client_id TEXT NOT NULL, -- OAuth Consumer Key (encrypted)
  salesforce_client_secret TEXT NOT NULL, -- OAuth Consumer Secret (encrypted)
  salesforce_access_token TEXT, -- Current access token (encrypted)
  salesforce_refresh_token TEXT, -- Refresh token (encrypted)
  token_expires_at TIMESTAMPTZ, -- When current access token expires
  
  -- Connection status
  is_active BOOLEAN DEFAULT true,
  last_connection_test_at TIMESTAMPTZ,
  last_connection_test_status TEXT, -- 'success', 'failed', 'pending'
  connection_error_message TEXT,
  
  -- Audit fields
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID,
  
  -- Ensure one Salesforce connection per organization
  CONSTRAINT unique_org_salesforce UNIQUE(organization_id)
);

-- Index for fast organization lookup
CREATE INDEX IF NOT EXISTS idx_salesforce_credentials_org ON salesforce_credentials(organization_id);


-- Table 2: Per-receptionist Salesforce integration configuration
-- Defines which receptionists submit to Salesforce and how
CREATE TABLE IF NOT EXISTS salesforce_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  ai_agent_id INTEGER NOT NULL REFERENCES ai_agents(agent_id) ON DELETE CASCADE,
  
  -- Salesforce object configuration
  salesforce_object_type TEXT NOT NULL, -- 'Lead', 'Case', 'Contact', 'Custom_Object__c'
  
  -- Field mapping: maps intake fields to Salesforce fields
  -- Example: {"caller_name": "FirstName", "caller_phone": "Phone", "case_type": "Case_Type__c"}
  field_mappings JSONB DEFAULT '{}'::jsonb,
  
  -- Integration behavior
  is_active BOOLEAN DEFAULT true,
  enable_real_time_submission BOOLEAN DEFAULT true, -- Submit during call via Ultravox tool
  enable_post_call_qa BOOLEAN DEFAULT true, -- Run QA after call to validate/correct submission
  
  -- Additional Salesforce settings
  salesforce_owner_id TEXT, -- Optional: assign created records to specific Salesforce user
  salesforce_record_type_id TEXT, -- Optional: specify record type for object
  additional_fields JSONB DEFAULT '{}'::jsonb, -- Static fields to add to every submission
  
  -- Audit fields
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID,
  
  -- Ensure one integration config per AI agent/receptionist
  CONSTRAINT unique_agent_salesforce UNIQUE(ai_agent_id)
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_salesforce_integrations_org ON salesforce_integrations(organization_id);
CREATE INDEX IF NOT EXISTS idx_salesforce_integrations_agent ON salesforce_integrations(ai_agent_id);
CREATE INDEX IF NOT EXISTS idx_salesforce_integrations_active ON salesforce_integrations(organization_id, is_active) WHERE is_active = true;


-- Table 3: Salesforce submission tracking and audit log
-- Tracks every submission attempt to Salesforce with full details
CREATE TABLE IF NOT EXISTS salesforce_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Related records
  salesforce_integration_id UUID NOT NULL REFERENCES salesforce_integrations(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  call_id INTEGER REFERENCES calls(id) ON DELETE SET NULL,
  ultravox_call_id TEXT, -- Ultravox call identifier
  ai_agent_id INTEGER REFERENCES ai_agents(agent_id) ON DELETE SET NULL,
  
  -- Salesforce record info
  salesforce_record_id TEXT, -- Salesforce ID of created/updated record (e.g., "00Q...")
  salesforce_object_type TEXT NOT NULL, -- 'Lead', 'Case', 'Contact', etc.
  
  -- Submission data and results
  submission_data JSONB NOT NULL, -- Complete data sent to Salesforce
  submission_status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'success', 'failed', 'retrying'
  submission_type TEXT NOT NULL, -- 'real_time' (during call), 'post_call_qa' (after call), 'manual_retry'
  
  -- Error tracking
  error_message TEXT, -- Error details if submission failed
  error_code TEXT, -- Salesforce error code
  retry_count INTEGER DEFAULT 0,
  max_retries_reached BOOLEAN DEFAULT false,
  
  -- QA validation (for post-call QA)
  qa_performed BOOLEAN DEFAULT false,
  qa_passed BOOLEAN,
  qa_discrepancies JSONB, -- Differences found between real-time and QA submissions
  qa_performed_at TIMESTAMPTZ,
  
  -- Recording attachment tracking
  recording_url TEXT, -- URL to call recording from Ultravox
  recording_attached_at TIMESTAMPTZ, -- When recording was successfully attached to Salesforce
  recording_attachment_error TEXT, -- Error details if recording attachment failed
  
  -- Timestamps
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_salesforce_submissions_org ON salesforce_submissions(organization_id);
CREATE INDEX IF NOT EXISTS idx_salesforce_submissions_integration ON salesforce_submissions(salesforce_integration_id);
CREATE INDEX IF NOT EXISTS idx_salesforce_submissions_call ON salesforce_submissions(call_id);
CREATE INDEX IF NOT EXISTS idx_salesforce_submissions_status ON salesforce_submissions(submission_status);
CREATE INDEX IF NOT EXISTS idx_salesforce_submissions_agent ON salesforce_submissions(ai_agent_id);
CREATE INDEX IF NOT EXISTS idx_salesforce_submissions_date ON salesforce_submissions(submitted_at DESC);

-- Composite index for admin dashboard queries
CREATE INDEX IF NOT EXISTS idx_salesforce_submissions_org_date_status 
  ON salesforce_submissions(organization_id, submitted_at DESC, submission_status);


-- Table 4: Salesforce retry queue for failed submissions and async jobs
-- Manages async retry processing with exponential backoff
CREATE TABLE IF NOT EXISTS salesforce_retry_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salesforce_submission_id UUID NOT NULL REFERENCES salesforce_submissions(id) ON DELETE CASCADE,
  
  -- Job type and payload
  job_type TEXT DEFAULT 'submission', -- 'submission' (SF object creation), 'recording_attachment' (attach recording to SF)
  payload JSONB DEFAULT '{}'::jsonb, -- Job-specific data (e.g., ultravox_call_id, recording_url for recording jobs)
  
  -- Retry scheduling
  retry_attempt INTEGER DEFAULT 0,
  next_retry_at TIMESTAMPTZ NOT NULL,
  last_retry_at TIMESTAMPTZ,
  
  -- Backoff strategy
  backoff_seconds INTEGER DEFAULT 60, -- Exponential: 60s, 120s, 240s, 480s, 960s
  
  -- Queue status
  queue_status TEXT DEFAULT 'pending', -- 'pending', 'processing', 'completed', 'dead_letter'
  moved_to_dead_letter_at TIMESTAMPTZ,
  
  -- Error tracking
  last_error_message TEXT,
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for retry processing
CREATE INDEX IF NOT EXISTS idx_salesforce_retry_queue_next_retry 
  ON salesforce_retry_queue(next_retry_at) WHERE queue_status = 'pending';
CREATE INDEX IF NOT EXISTS idx_salesforce_retry_queue_submission 
  ON salesforce_retry_queue(salesforce_submission_id);


-- =====================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Ensure organizations can only access their own data
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE salesforce_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE salesforce_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE salesforce_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE salesforce_retry_queue ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only view their organization's Salesforce credentials
CREATE POLICY salesforce_credentials_org_isolation ON salesforce_credentials
  FOR ALL USING (
    organization_id IN (
      SELECT organization_id FROM user_roles 
      WHERE user_id = auth.uid()
    )
  );

-- Policy: Users can only view their organization's integrations
CREATE POLICY salesforce_integrations_org_isolation ON salesforce_integrations
  FOR ALL USING (
    organization_id IN (
      SELECT organization_id FROM user_roles 
      WHERE user_id = auth.uid()
    )
  );

-- Policy: Users can only view their organization's submissions
CREATE POLICY salesforce_submissions_org_isolation ON salesforce_submissions
  FOR ALL USING (
    organization_id IN (
      SELECT organization_id FROM user_roles 
      WHERE user_id = auth.uid()
    )
  );

-- Policy: Users can only view their organization's retry queue
CREATE POLICY salesforce_retry_queue_org_isolation ON salesforce_retry_queue
  FOR ALL USING (
    salesforce_submission_id IN (
      SELECT id FROM salesforce_submissions 
      WHERE organization_id IN (
        SELECT organization_id FROM user_roles 
        WHERE user_id = auth.uid()
      )
    )
  );


-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function: Update updated_at timestamp automatically
CREATE OR REPLACE FUNCTION update_salesforce_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers: Auto-update updated_at on all tables
CREATE TRIGGER salesforce_credentials_updated_at
  BEFORE UPDATE ON salesforce_credentials
  FOR EACH ROW EXECUTE FUNCTION update_salesforce_updated_at();

CREATE TRIGGER salesforce_integrations_updated_at
  BEFORE UPDATE ON salesforce_integrations
  FOR EACH ROW EXECUTE FUNCTION update_salesforce_updated_at();

CREATE TRIGGER salesforce_submissions_updated_at
  BEFORE UPDATE ON salesforce_submissions
  FOR EACH ROW EXECUTE FUNCTION update_salesforce_updated_at();

CREATE TRIGGER salesforce_retry_queue_updated_at
  BEFORE UPDATE ON salesforce_retry_queue
  FOR EACH ROW EXECUTE FUNCTION update_salesforce_updated_at();


-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

-- Grant service role full access (for backend operations)
GRANT ALL ON salesforce_credentials TO service_role;
GRANT ALL ON salesforce_integrations TO service_role;
GRANT ALL ON salesforce_submissions TO service_role;
GRANT ALL ON salesforce_retry_queue TO service_role;

-- Grant authenticated users access through RLS policies
GRANT SELECT, INSERT, UPDATE, DELETE ON salesforce_credentials TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON salesforce_integrations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON salesforce_submissions TO authenticated;
GRANT SELECT ON salesforce_retry_queue TO authenticated;


-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE salesforce_credentials IS 'Organization-level Salesforce OAuth credentials and connection status';
COMMENT ON TABLE salesforce_integrations IS 'Per-AI-agent/receptionist Salesforce integration configuration and field mappings';
COMMENT ON TABLE salesforce_submissions IS 'Audit log of all Salesforce submission attempts with full tracking';
COMMENT ON TABLE salesforce_retry_queue IS 'Async retry queue for failed Salesforce submissions with exponential backoff';

COMMENT ON COLUMN salesforce_credentials.salesforce_client_secret IS 'Encrypted OAuth Consumer Secret';
COMMENT ON COLUMN salesforce_credentials.salesforce_access_token IS 'Encrypted current access token';
COMMENT ON COLUMN salesforce_credentials.salesforce_refresh_token IS 'Encrypted refresh token';
COMMENT ON COLUMN salesforce_integrations.field_mappings IS 'JSON mapping of intake fields to Salesforce fields';
COMMENT ON COLUMN salesforce_submissions.submission_type IS 'Type of submission: real_time (during call), post_call_qa (after call), or manual_retry';
COMMENT ON COLUMN salesforce_submissions.qa_discrepancies IS 'Differences found between real-time submission and post-call QA analysis';
