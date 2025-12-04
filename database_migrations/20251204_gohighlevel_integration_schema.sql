-- =====================================================
-- GOHIGHLEVEL INTEGRATION SCHEMA
-- Organization-scoped GoHighLevel integration for lojiq AI
-- Sends lead data to configured endpoint on transfer
-- Works alongside Vicidial - organizations can have BOTH active
-- =====================================================

-- Table: Organization-level GoHighLevel integration configuration
CREATE TABLE IF NOT EXISTS gohighlevel_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- GoHighLevel webhook endpoint
  endpoint_url TEXT NOT NULL, -- URL to send POST requests to
  
  -- Integration status
  is_active BOOLEAN DEFAULT true,
  last_webhook_sent_at TIMESTAMPTZ,
  last_webhook_status TEXT, -- 'success', 'failed'
  last_webhook_error TEXT,
  
  -- Audit fields
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID,
  
  -- Ensure one GoHighLevel integration per organization
  CONSTRAINT unique_org_gohighlevel UNIQUE(organization_id)
);

-- Index for fast organization lookup
CREATE INDEX IF NOT EXISTS idx_gohighlevel_integrations_org ON gohighlevel_integrations(organization_id);
CREATE INDEX IF NOT EXISTS idx_gohighlevel_integrations_active ON gohighlevel_integrations(organization_id, is_active) WHERE is_active = true;


-- Table: GoHighLevel webhook delivery log
-- Tracks every webhook attempt for debugging and audit
CREATE TABLE IF NOT EXISTS gohighlevel_webhook_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gohighlevel_integration_id UUID NOT NULL REFERENCES gohighlevel_integrations(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Related call info
  call_id INTEGER REFERENCES calls(id) ON DELETE SET NULL,
  ultravox_call_id TEXT,
  
  -- Webhook request details
  endpoint_url TEXT NOT NULL,
  payload JSONB NOT NULL, -- Complete payload sent (all 11 fields)
  
  -- Response tracking
  http_status INTEGER, -- HTTP response code
  response_body TEXT, -- Response from endpoint
  delivery_status TEXT NOT NULL DEFAULT 'pending', -- 'success', 'failed', 'retrying'
  error_message TEXT,
  
  -- Timing
  sent_at TIMESTAMPTZ DEFAULT NOW(),
  response_received_at TIMESTAMPTZ,
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for webhook log queries
CREATE INDEX IF NOT EXISTS idx_gohighlevel_webhook_log_org ON gohighlevel_webhook_log(organization_id);
CREATE INDEX IF NOT EXISTS idx_gohighlevel_webhook_log_integration ON gohighlevel_webhook_log(gohighlevel_integration_id);
CREATE INDEX IF NOT EXISTS idx_gohighlevel_webhook_log_call ON gohighlevel_webhook_log(call_id);
CREATE INDEX IF NOT EXISTS idx_gohighlevel_webhook_log_status ON gohighlevel_webhook_log(delivery_status);
CREATE INDEX IF NOT EXISTS idx_gohighlevel_webhook_log_date ON gohighlevel_webhook_log(sent_at DESC);


-- =====================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Ensure organizations can only access their own data
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE gohighlevel_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gohighlevel_webhook_log ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only view and modify their organization's GoHighLevel integration
CREATE POLICY gohighlevel_integrations_org_isolation ON gohighlevel_integrations
  FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id FROM user_roles 
      WHERE user_id = auth.uid()
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM user_roles 
      WHERE user_id = auth.uid()
    )
  );

-- Policy: Users can only view their organization's webhook logs
CREATE POLICY gohighlevel_webhook_log_org_isolation ON gohighlevel_webhook_log
  FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id FROM user_roles 
      WHERE user_id = auth.uid()
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM user_roles 
      WHERE user_id = auth.uid()
    )
  );


-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function: Update updated_at timestamp automatically
CREATE OR REPLACE FUNCTION update_gohighlevel_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger: Auto-update updated_at on gohighlevel_integrations
CREATE TRIGGER gohighlevel_integrations_updated_at
  BEFORE UPDATE ON gohighlevel_integrations
  FOR EACH ROW EXECUTE FUNCTION update_gohighlevel_updated_at();


-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

-- Grant service role full access (for backend operations)
GRANT ALL ON gohighlevel_integrations TO service_role;
GRANT ALL ON gohighlevel_webhook_log TO service_role;

-- Grant authenticated users access through RLS policies
GRANT SELECT, INSERT, UPDATE, DELETE ON gohighlevel_integrations TO authenticated;
GRANT SELECT ON gohighlevel_webhook_log TO authenticated;


-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE gohighlevel_integrations IS 'Organization-level GoHighLevel integration configuration with webhook endpoint';
COMMENT ON TABLE gohighlevel_webhook_log IS 'Audit log of all GoHighLevel webhook delivery attempts';

COMMENT ON COLUMN gohighlevel_integrations.endpoint_url IS 'Customer GoHighLevel webhook endpoint URL for receiving call transfer data';
COMMENT ON COLUMN gohighlevel_webhook_log.payload IS 'Complete JSON payload sent including first_name, last_name, phone_number, email, property_address, city, state, postal_code, credit_score, ssn, ai_summary';
