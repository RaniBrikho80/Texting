-- ============================================================================
-- LEGAL DOCUMENTS & COMPLIANCE SYSTEM
-- Migration for Terms & Conditions and Campaign Launch Disclaimers
-- ============================================================================
-- This migration creates the tables and policies needed for:
-- 1. Storing versioned legal documents (T&C, disclaimers)
-- 2. Tracking user acceptance of account-level terms with IP logging
-- 3. Tracking campaign-specific acknowledgements with IP logging
-- ============================================================================

-- ============================================================================
-- TABLE: legal_documents
-- Stores versioned legal documents (Terms & Conditions, Disclaimers, etc.)
-- ============================================================================

CREATE TABLE IF NOT EXISTS legal_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_type VARCHAR(50) NOT NULL,
    version VARCHAR(20) NOT NULL,
    title VARCHAR(255) NOT NULL,
    summary TEXT,
    content TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    effective_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id),
    
    CONSTRAINT valid_document_type CHECK (document_type IN ('account_terms', 'campaign_disclaimer', 'privacy_policy')),
    CONSTRAINT valid_status CHECK (status IN ('draft', 'active', 'archived')),
    CONSTRAINT unique_active_document UNIQUE (document_type, status) 
        DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX IF NOT EXISTS idx_legal_documents_type_status 
    ON legal_documents (document_type, status);

CREATE INDEX IF NOT EXISTS idx_legal_documents_effective 
    ON legal_documents (effective_at);

-- ============================================================================
-- TABLE: user_legal_acceptances
-- Tracks when users accept legal documents (account-level T&C)
-- Includes IP address and user agent for audit/compliance
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_legal_acceptances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    document_id UUID NOT NULL REFERENCES legal_documents(id) ON DELETE RESTRICT,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    
    CONSTRAINT unique_user_document_acceptance UNIQUE (user_id, document_id)
);

CREATE INDEX IF NOT EXISTS idx_user_acceptances_user 
    ON user_legal_acceptances (user_id);

CREATE INDEX IF NOT EXISTS idx_user_acceptances_document 
    ON user_legal_acceptances (document_id);

CREATE INDEX IF NOT EXISTS idx_user_acceptances_accepted_at 
    ON user_legal_acceptances (accepted_at);

-- ============================================================================
-- TABLE: campaign_launch_acknowledgements
-- Tracks when users acknowledge campaign-specific disclaimers before launch
-- Includes IP address for compliance tracking
-- ============================================================================

CREATE TABLE IF NOT EXISTS campaign_launch_acknowledgements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL,
    document_id UUID NOT NULL REFERENCES legal_documents(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL,
    acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    
    CONSTRAINT unique_campaign_acknowledgement UNIQUE (campaign_id, document_id)
);

CREATE INDEX IF NOT EXISTS idx_campaign_acknowledgements_campaign 
    ON campaign_launch_acknowledgements (campaign_id);

CREATE INDEX IF NOT EXISTS idx_campaign_acknowledgements_user 
    ON campaign_launch_acknowledgements (user_id);

CREATE INDEX IF NOT EXISTS idx_campaign_acknowledgements_org 
    ON campaign_launch_acknowledgements (organization_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_legal_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_launch_acknowledgements ENABLE ROW LEVEL SECURITY;

-- Legal Documents: Public read for active documents
DROP POLICY IF EXISTS "legal_documents_read_active" ON legal_documents;
CREATE POLICY "legal_documents_read_active" ON legal_documents
    FOR SELECT
    USING (status = 'active');

-- Legal Documents: Admin full access
DROP POLICY IF EXISTS "legal_documents_admin_all" ON legal_documents;
CREATE POLICY "legal_documents_admin_all" ON legal_documents
    FOR ALL
    USING (
        (current_setting('request.jwt.claims', true)::json->>'system_role') IN ('super_admin', 'master_admin')
    );

-- User Legal Acceptances: Users can see/create their own acceptances
DROP POLICY IF EXISTS "user_acceptances_own" ON user_legal_acceptances;
CREATE POLICY "user_acceptances_own" ON user_legal_acceptances
    FOR ALL
    USING (user_id = auth.uid());

-- User Legal Acceptances: Admins can read all
DROP POLICY IF EXISTS "user_acceptances_admin_read" ON user_legal_acceptances;
CREATE POLICY "user_acceptances_admin_read" ON user_legal_acceptances
    FOR SELECT
    USING (
        (current_setting('request.jwt.claims', true)::json->>'system_role') IN ('super_admin', 'master_admin')
    );

-- Campaign Acknowledgements: Users in org can see their org's acknowledgements
DROP POLICY IF EXISTS "campaign_ack_org_read" ON campaign_launch_acknowledgements;
CREATE POLICY "campaign_ack_org_read" ON campaign_launch_acknowledgements
    FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM users WHERE users.id = auth.uid()
        )
    );

-- Campaign Acknowledgements: Users can create their own
DROP POLICY IF EXISTS "campaign_ack_create" ON campaign_launch_acknowledgements;
CREATE POLICY "campaign_ack_create" ON campaign_launch_acknowledgements
    FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- Campaign Acknowledgements: Admins can read all
DROP POLICY IF EXISTS "campaign_ack_admin_read" ON campaign_launch_acknowledgements;
CREATE POLICY "campaign_ack_admin_read" ON campaign_launch_acknowledgements
    FOR SELECT
    USING (
        (current_setting('request.jwt.claims', true)::json->>'system_role') IN ('super_admin', 'master_admin')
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
-- SEED: Initial Terms & Conditions
-- ============================================================================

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
    '# lojiq AI Terms of Service

**Last Updated: December 2024**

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

You agree to indemnify, defend, and hold harmless lojiq AI, its officers, directors, employees, agents, and affiliates from and against any and all claims, damages, losses, liabilities, costs, and expenses (including reasonable attorneys'' fees) arising out of or related to:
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

-- ============================================================================
-- SEED: Initial Campaign Launch Disclaimer
-- ============================================================================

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
    'campaign_disclaimer',
    '1.0.0',
    'Campaign Launch Compliance Acknowledgement',
    'Required acknowledgement before launching any campaign',
    '# Campaign Launch Compliance Acknowledgement

By launching this campaign, I acknowledge and confirm that:

## Compliance Responsibilities

1. **Lead Data Compliance**: I have obtained all necessary consents and permissions for the leads included in this campaign, in accordance with applicable laws including the Telephone Consumer Protection Act (TCPA) and state telemarketing regulations.

2. **Do-Not-Call Compliance**: I have scrubbed this campaign''s calling list against the National Do-Not-Call Registry, my organization''s internal DNC list, and any applicable state DNC lists within the required timeframe.

3. **Content Compliance**: The content, scripts, and messaging used in this campaign comply with all applicable laws, regulations, and industry standards.

4. **Time Restrictions**: This campaign is configured to operate within legally permitted calling hours in the recipients'' time zones.

5. **Opt-Out Mechanisms**: Proper opt-out mechanisms are in place and will be honored immediately upon request.

## Liability Acknowledgement

I understand that:
- lojiq AI is a technology platform provider and does not verify or validate my compliance
- I am solely responsible for ensuring my campaign complies with all applicable laws
- Any violations of telecommunications laws or regulations are my responsibility
- I will indemnify lojiq AI against any claims arising from this campaign

## Confirmation

By proceeding, I confirm that I have reviewed and understand these requirements, and I accept full responsibility for this campaign''s compliance with all applicable laws and regulations.',
    'active',
    NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM legal_documents 
    WHERE document_type = 'campaign_disclaimer' AND status = 'active'
);

-- ============================================================================
-- COMPLETION MESSAGE
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE 'Legal Documents & Compliance System migration completed successfully.';
    RAISE NOTICE 'Tables created: legal_documents, user_legal_acceptances, campaign_launch_acknowledgements';
    RAISE NOTICE 'Initial Terms & Conditions and Campaign Disclaimer have been seeded.';
END $$;
