-- Legal Documents and User Acceptances Migration
-- This migration creates tables for managing legal documents (Terms & Conditions, Campaign Disclaimers)
-- and tracking user acceptances with full audit trails including IP addresses

-- ============================================================================
-- TABLE: legal_documents
-- Stores all legal documents with versioning support
-- ============================================================================

CREATE TABLE IF NOT EXISTS legal_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Document type: 'account_terms' for T&C, 'campaign_launch_disclaimer' for campaign launch
    document_type VARCHAR(50) NOT NULL CHECK (document_type IN ('account_terms', 'campaign_launch_disclaimer')),
    
    -- Version tracking (semantic versioning recommended, e.g., "1.0.0")
    version VARCHAR(20) NOT NULL,
    
    -- Document metadata
    title VARCHAR(255) NOT NULL,
    summary TEXT, -- Brief description of this version's changes
    
    -- The actual legal content (supports Markdown/HTML)
    content TEXT NOT NULL,
    
    -- Status: draft (being edited), active (current version), archived (superseded)
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
    
    -- When this version becomes effective (for scheduled releases)
    effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Reference to the document this version supersedes (if any)
    supersedes_id UUID REFERENCES legal_documents(id) ON DELETE SET NULL,
    
    -- Audit fields
    created_by UUID, -- User ID of who created this version (internal staff)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Ensure only one active version per document type at a time
    CONSTRAINT unique_active_document UNIQUE (document_type, status) 
        DEFERRABLE INITIALLY DEFERRED
);

-- Drop the unique constraint as it's too restrictive (only works for active, allows multiple drafts)
-- Instead, we'll use a partial unique index
ALTER TABLE legal_documents DROP CONSTRAINT IF EXISTS unique_active_document;

-- Create partial unique index to ensure only one active document per type
CREATE UNIQUE INDEX IF NOT EXISTS idx_legal_documents_one_active_per_type 
    ON legal_documents (document_type) 
    WHERE status = 'active';

-- Index for efficient lookups
CREATE INDEX IF NOT EXISTS idx_legal_documents_type_status 
    ON legal_documents (document_type, status);

CREATE INDEX IF NOT EXISTS idx_legal_documents_effective 
    ON legal_documents (effective_at);

-- ============================================================================
-- TABLE: user_legal_acceptances
-- Tracks when users accept account-level legal documents (T&C)
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_legal_acceptances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- The user who accepted
    user_id UUID NOT NULL,
    
    -- The document that was accepted
    document_id UUID NOT NULL REFERENCES legal_documents(id) ON DELETE RESTRICT,
    
    -- Store version separately for historical reference even if document is modified
    document_version VARCHAR(20) NOT NULL,
    document_type VARCHAR(50) NOT NULL,
    
    -- When the user accepted
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Audit trail for legal compliance
    accepted_ip INET, -- IP address when accepting
    user_agent TEXT, -- Browser/client user agent
    
    -- Additional context (e.g., acceptance method, session info)
    acceptance_context JSONB DEFAULT '{}'::jsonb,
    
    -- Ensure a user only has one acceptance record per document version
    CONSTRAINT unique_user_document_acceptance UNIQUE (user_id, document_id)
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_user_legal_acceptances_user 
    ON user_legal_acceptances (user_id);

CREATE INDEX IF NOT EXISTS idx_user_legal_acceptances_document 
    ON user_legal_acceptances (document_id);

CREATE INDEX IF NOT EXISTS idx_user_legal_acceptances_type_user 
    ON user_legal_acceptances (document_type, user_id);

-- ============================================================================
-- TABLE: campaign_launch_acknowledgements
-- Tracks when users accept campaign launch disclaimers (per campaign)
-- ============================================================================

CREATE TABLE IF NOT EXISTS campaign_launch_acknowledgements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- The campaign being launched
    campaign_id UUID NOT NULL,
    
    -- The user who acknowledged
    user_id UUID NOT NULL,
    
    -- The organization context
    organization_id UUID NOT NULL,
    
    -- The disclaimer document that was accepted
    document_id UUID NOT NULL REFERENCES legal_documents(id) ON DELETE RESTRICT,
    
    -- Store version separately for historical reference
    document_version VARCHAR(20) NOT NULL,
    
    -- When the user acknowledged
    acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Audit trail for legal compliance
    acknowledged_ip INET, -- IP address when acknowledging
    user_agent TEXT, -- Browser/client user agent
    
    -- Campaign context at time of acknowledgement
    campaign_name VARCHAR(255),
    lead_count INTEGER,
    
    -- Additional context
    acknowledgement_context JSONB DEFAULT '{}'::jsonb,
    
    -- Each campaign can only be acknowledged once per document version
    CONSTRAINT unique_campaign_acknowledgement UNIQUE (campaign_id, document_id)
);

-- Indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_campaign_acknowledgements_campaign 
    ON campaign_launch_acknowledgements (campaign_id);

CREATE INDEX IF NOT EXISTS idx_campaign_acknowledgements_user 
    ON campaign_launch_acknowledgements (user_id);

CREATE INDEX IF NOT EXISTS idx_campaign_acknowledgements_org 
    ON campaign_launch_acknowledgements (organization_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_legal_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_launch_acknowledgements ENABLE ROW LEVEL SECURITY;

-- Legal Documents: Public read for active documents, admin write
DROP POLICY IF EXISTS "legal_documents_read_active" ON legal_documents;
CREATE POLICY "legal_documents_read_active" ON legal_documents
    FOR SELECT
    USING (status = 'active');

DROP POLICY IF EXISTS "legal_documents_admin_all" ON legal_documents;
CREATE POLICY "legal_documents_admin_all" ON legal_documents
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('super_admin', 'master_admin')
        )
    );

-- User Legal Acceptances: Users can see/create their own acceptances
DROP POLICY IF EXISTS "user_acceptances_own" ON user_legal_acceptances;
CREATE POLICY "user_acceptances_own" ON user_legal_acceptances
    FOR ALL
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "user_acceptances_admin_read" ON user_legal_acceptances;
CREATE POLICY "user_acceptances_admin_read" ON user_legal_acceptances
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('super_admin', 'master_admin')
        )
    );

-- Campaign Acknowledgements: Users in org can see, admins can see all
DROP POLICY IF EXISTS "campaign_ack_org_read" ON campaign_launch_acknowledgements;
CREATE POLICY "campaign_ack_org_read" ON campaign_launch_acknowledgements
    FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM users WHERE users.id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "campaign_ack_create" ON campaign_launch_acknowledgements;
CREATE POLICY "campaign_ack_create" ON campaign_launch_acknowledgements
    FOR INSERT
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "campaign_ack_admin_read" ON campaign_launch_acknowledgements;
CREATE POLICY "campaign_ack_admin_read" ON campaign_launch_acknowledgements
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.role IN ('super_admin', 'master_admin')
        )
    );

-- ============================================================================
-- TRIGGER: Update updated_at on legal_documents
-- ============================================================================

CREATE OR REPLACE FUNCTION update_legal_documents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS legal_documents_updated_at ON legal_documents;
CREATE TRIGGER legal_documents_updated_at
    BEFORE UPDATE ON legal_documents
    FOR EACH ROW
    EXECUTE FUNCTION update_legal_documents_updated_at();

-- ============================================================================
-- SEED: Initial Terms & Conditions and Campaign Disclaimer
-- ============================================================================

-- Insert initial Terms & Conditions (if not exists)
INSERT INTO legal_documents (
    document_type,
    version,
    title,
    summary,
    content,
    status,
    effective_at
)
SELECT 
    'account_terms',
    '1.0.0',
    'Terms of Service and Platform Usage Agreement',
    'Initial version of platform terms and conditions',
    E'# Terms of Service and Platform Usage Agreement

**Effective Date:** ' || TO_CHAR(NOW(), 'Month DD, YYYY') || E'

**Last Updated:** ' || TO_CHAR(NOW(), 'Month DD, YYYY') || E'

## 1. Acceptance of Terms

By accessing or using the lojiq AI platform ("Platform"), you agree to be bound by these Terms of Service ("Terms"). If you do not agree to these Terms, you may not access or use the Platform.

## 2. Platform Description

lojiq AI provides a software-as-a-service platform that enables businesses to conduct AI-powered voice communications, SMS messaging, and related services. We are a technology provider and act solely as a platform facilitating your communications.

## 3. Platform Provider Disclaimer

**IMPORTANT:** lojiq AI operates exclusively as a technology platform provider. We do not:
- Make calls or send messages on your behalf
- Control, direct, or supervise your use of the Platform
- Verify the accuracy of your calling lists or lead data
- Determine who you contact or what messages you send
- Provide legal advice regarding telecommunications regulations

You are solely responsible for:
- Compliance with all applicable laws and regulations (including but not limited to TCPA, FDCPA, state telemarketing laws, and Do-Not-Call regulations)
- Obtaining proper consent before contacting any individual
- The accuracy and legality of your calling lists and lead data
- The content and appropriateness of all communications made through the Platform
- Any consequences arising from your use of the Platform

## 4. User Responsibilities and Compliance

As a user of the Platform, you agree to:
- Comply with all applicable federal, state, and local laws and regulations
- Maintain accurate and up-to-date Do-Not-Call lists
- Honor all opt-out requests within the legally required timeframe
- Use the Platform only for lawful business purposes
- Not engage in harassment, fraud, or deceptive practices
- Properly train all users who access the Platform on your behalf

## 5. Indemnification

You agree to indemnify, defend, and hold harmless lojiq AI, its officers, directors, employees, agents, and affiliates from and against any and all claims, damages, losses, liabilities, costs, and expenses (including reasonable attorneys\'' fees) arising out of or related to:
- Your use of the Platform
- Your violation of these Terms
- Your violation of any applicable laws or regulations
- Any communications made through the Platform by you or on your behalf
- Any claims from third parties related to your use of the Platform

## 6. Limitation of Liability

TO THE MAXIMUM EXTENT PERMITTED BY LAW, LOJIQ AI SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS OR REVENUES, WHETHER INCURRED DIRECTLY OR INDIRECTLY.

IN NO EVENT SHALL LOJIQ AI''S TOTAL LIABILITY TO YOU FOR ALL CLAIMS ARISING OUT OF OR RELATED TO THESE TERMS OR YOUR USE OF THE PLATFORM EXCEED THE AMOUNTS PAID BY YOU TO LOJIQ AI DURING THE TWELVE (12) MONTHS IMMEDIATELY PRECEDING THE CLAIM.

## 7. Modifications to Terms

We reserve the right to modify these Terms at any time. We will notify you of any material changes by posting the updated Terms on the Platform and updating the "Last Updated" date. Your continued use of the Platform after such modifications constitutes your acceptance of the updated Terms.

## 8. Termination

We may terminate or suspend your access to the Platform immediately, without prior notice or liability, for any reason, including if you breach these Terms.

## 9. Governing Law

These Terms shall be governed by and construed in accordance with the laws of the State of Delaware, without regard to its conflict of law provisions.

## 10. Contact Information

If you have questions about these Terms, please contact us at legal@lojiq.ai.

---

**By clicking "I Accept" or by using the Platform, you acknowledge that you have read, understood, and agree to be bound by these Terms of Service.**',
    'active',
    NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM legal_documents 
    WHERE document_type = 'account_terms' AND status = 'active'
);

-- Insert initial Campaign Launch Disclaimer (if not exists)
INSERT INTO legal_documents (
    document_type,
    version,
    title,
    summary,
    content,
    status,
    effective_at
)
SELECT 
    'campaign_launch_disclaimer',
    '1.0.0',
    'Campaign Launch Compliance Acknowledgement',
    'Initial version of campaign launch disclaimer',
    E'# Campaign Launch Compliance Acknowledgement

By launching this campaign, you confirm and acknowledge the following:

## Calling List Compliance

- [ ] I have verified that all leads in this campaign have provided proper consent to be contacted
- [ ] I have scrubbed this calling list against the National Do-Not-Call Registry
- [ ] I have scrubbed this calling list against my organization''s internal Do-Not-Call list
- [ ] I have verified that no leads in this campaign are subject to pending litigation or regulatory restrictions

## Regulatory Compliance

- [ ] I understand that calls will only be placed during legally permitted hours (8:00 AM - 9:00 PM in the recipient''s local time zone)
- [ ] I have reviewed and approved the AI agent''s script and behavior for compliance with applicable regulations
- [ ] I understand that I am solely responsible for the content and conduct of all calls made through this campaign

## Acknowledgement of Responsibility

**I understand and agree that:**

1. **lojiq AI is a platform provider** and does not verify my calling lists or ensure my regulatory compliance
2. **I am solely responsible** for any violations of federal, state, or local telecommunications laws resulting from this campaign
3. **I agree to indemnify lojiq AI** against any claims, damages, or penalties arising from this campaign
4. **I have the authority** to launch this campaign on behalf of my organization

## Consent to Proceed

By clicking "Launch Campaign," I confirm that I have read, understood, and agree to the above acknowledgements. I accept full responsibility for this campaign and its compliance with all applicable laws and regulations.',
    'active',
    NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM legal_documents 
    WHERE document_type = 'campaign_launch_disclaimer' AND status = 'active'
);

-- ============================================================================
-- VERIFICATION QUERIES (for testing after migration)
-- ============================================================================

-- Uncomment these to verify the migration was successful:

-- SELECT * FROM legal_documents;
-- SELECT * FROM information_schema.tables WHERE table_name IN ('legal_documents', 'user_legal_acceptances', 'campaign_launch_acknowledgements');
-- SELECT tablename, rowsecurity FROM pg_tables WHERE tablename IN ('legal_documents', 'user_legal_acceptances', 'campaign_launch_acknowledgements');
