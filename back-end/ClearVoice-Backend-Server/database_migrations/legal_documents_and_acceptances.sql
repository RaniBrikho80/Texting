-- ============================================================================
-- Legal Documents and Compliance System Migration
-- Created: 2025-12-08
-- Purpose: Create tables for Terms & Conditions and Campaign Launch Disclaimers
--          with IP tracking for legal compliance
-- ============================================================================

-- ============================================================================
-- TABLE: legal_documents
-- Stores versioned legal documents (T&C, Campaign Disclaimers)
-- ============================================================================

CREATE TABLE IF NOT EXISTS legal_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_type VARCHAR(50) NOT NULL,
    version VARCHAR(20) NOT NULL,
    title VARCHAR(255) NOT NULL,
    summary TEXT,
    content TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    supersedes_id UUID REFERENCES legal_documents(id) ON DELETE SET NULL,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT legal_documents_type_check CHECK (document_type IN ('account_terms', 'campaign_launch_disclaimer')),
    CONSTRAINT legal_documents_status_check CHECK (status IN ('draft', 'active', 'archived'))
);

-- Partial unique index: only one active document per type
CREATE UNIQUE INDEX IF NOT EXISTS idx_legal_documents_one_active_per_type 
    ON legal_documents (document_type) 
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_legal_documents_type_status 
    ON legal_documents (document_type, status);

-- ============================================================================
-- TABLE: user_legal_acceptances
-- Tracks when users accept account-level legal documents (T&C)
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_legal_acceptances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    document_id UUID NOT NULL REFERENCES legal_documents(id) ON DELETE RESTRICT,
    document_version VARCHAR(20) NOT NULL,
    document_type VARCHAR(50) NOT NULL,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    accepted_ip INET,
    user_agent TEXT,
    acceptance_context JSONB DEFAULT '{}'::jsonb,
    CONSTRAINT unique_user_document_acceptance UNIQUE (user_id, document_id)
);

CREATE INDEX IF NOT EXISTS idx_user_legal_acceptances_user 
    ON user_legal_acceptances (user_id);

CREATE INDEX IF NOT EXISTS idx_user_legal_acceptances_document 
    ON user_legal_acceptances (document_id);

-- ============================================================================
-- TABLE: campaign_launch_acknowledgements
-- Tracks when users acknowledge campaign disclaimers before launch
-- ============================================================================

CREATE TABLE IF NOT EXISTS campaign_launch_acknowledgements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL,
    user_id UUID NOT NULL,
    organization_id UUID NOT NULL,
    document_id UUID NOT NULL REFERENCES legal_documents(id) ON DELETE RESTRICT,
    document_version VARCHAR(20) NOT NULL,
    acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acknowledged_ip INET,
    user_agent TEXT,
    campaign_name VARCHAR(255),
    lead_count INTEGER,
    acknowledgement_context JSONB DEFAULT '{}'::jsonb,
    CONSTRAINT unique_campaign_acknowledgement UNIQUE (campaign_id, document_id)
);

CREATE INDEX IF NOT EXISTS idx_campaign_acknowledgements_campaign 
    ON campaign_launch_acknowledgements (campaign_id);

CREATE INDEX IF NOT EXISTS idx_campaign_acknowledgements_user 
    ON campaign_launch_acknowledgements (user_id);

CREATE INDEX IF NOT EXISTS idx_campaign_acknowledgements_org 
    ON campaign_launch_acknowledgements (organization_id);

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================

ALTER TABLE legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_legal_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_launch_acknowledgements ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if re-running
DROP POLICY IF EXISTS "Anyone can read active legal documents" ON legal_documents;
DROP POLICY IF EXISTS "Admins can manage legal documents" ON legal_documents;
DROP POLICY IF EXISTS "Users can view own acceptances" ON user_legal_acceptances;
DROP POLICY IF EXISTS "Users can create own acceptances" ON user_legal_acceptances;
DROP POLICY IF EXISTS "Admins can view all acceptances" ON user_legal_acceptances;
DROP POLICY IF EXISTS "Users can view org acknowledgements" ON campaign_launch_acknowledgements;
DROP POLICY IF EXISTS "Users can create own acknowledgements" ON campaign_launch_acknowledgements;
DROP POLICY IF EXISTS "Admins can view all acknowledgements" ON campaign_launch_acknowledgements;

-- Legal Documents Policies
CREATE POLICY "Anyone can read active legal documents"
ON legal_documents
FOR SELECT
TO authenticated
USING (status = 'active');

CREATE POLICY "Admins can manage legal documents"
ON legal_documents
FOR ALL
TO authenticated
USING (
    (current_setting('request.jwt.claims', true)::json->>'system_role') IN ('super_admin', 'master_admin', 'lojiq_internal')
);

-- User Legal Acceptances Policies
CREATE POLICY "Users can view own acceptances"
ON user_legal_acceptances
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Users can create own acceptances"
ON user_legal_acceptances
FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can view all acceptances"
ON user_legal_acceptances
FOR SELECT
TO authenticated
USING (
    (current_setting('request.jwt.claims', true)::json->>'system_role') IN ('super_admin', 'master_admin', 'lojiq_internal')
);

-- Campaign Acknowledgements Policies
CREATE POLICY "Users can view org acknowledgements"
ON campaign_launch_acknowledgements
FOR SELECT
TO authenticated
USING (
    organization_id IN (
        SELECT organization_id FROM users WHERE id = auth.uid()
    )
);

CREATE POLICY "Users can create own acknowledgements"
ON campaign_launch_acknowledgements
FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can view all acknowledgements"
ON campaign_launch_acknowledgements
FOR SELECT
TO authenticated
USING (
    (current_setting('request.jwt.claims', true)::json->>'system_role') IN ('super_admin', 'master_admin', 'lojiq_internal')
);

-- ============================================================================
-- TRIGGER: Auto-update updated_at
-- ============================================================================

CREATE OR REPLACE FUNCTION update_legal_documents_timestamp()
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
    EXECUTE FUNCTION update_legal_documents_timestamp();

-- ============================================================================
-- SEED DATA: Initial Terms of Service
-- ============================================================================

INSERT INTO legal_documents (document_type, version, title, summary, content, status, effective_at)
VALUES (
    'account_terms',
    '1.0.0',
    'Terms of Service and Platform Usage Agreement',
    'Initial version of platform terms and conditions',
    '# Terms of Service and Platform Usage Agreement

**Effective Date:** December 2024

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

You agree to indemnify, defend, and hold harmless lojiq AI, its officers, directors, employees, agents, and affiliates from and against any and all claims, damages, losses, liabilities, costs, and expenses (including reasonable attorneys fees) arising out of or related to:
- Your use of the Platform
- Your violation of these Terms
- Your violation of any applicable laws or regulations
- Any communications made through the Platform by you or on your behalf
- Any claims from third parties related to your use of the Platform

## 6. Limitation of Liability

TO THE MAXIMUM EXTENT PERMITTED BY LAW, LOJIQ AI SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS OR REVENUES, WHETHER INCURRED DIRECTLY OR INDIRECTLY.

IN NO EVENT SHALL LOJIQ AI TOTAL LIABILITY TO YOU FOR ALL CLAIMS ARISING OUT OF OR RELATED TO THESE TERMS OR YOUR USE OF THE PLATFORM EXCEED THE AMOUNTS PAID BY YOU TO LOJIQ AI DURING THE TWELVE (12) MONTHS IMMEDIATELY PRECEDING THE CLAIM.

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
)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- SEED DATA: Initial Campaign Launch Disclaimer
-- ============================================================================

INSERT INTO legal_documents (document_type, version, title, summary, content, status, effective_at)
VALUES (
    'campaign_launch_disclaimer',
    '1.0.0',
    'Campaign Launch Compliance Acknowledgement',
    'Required acknowledgement before launching any campaign',
    '# Campaign Launch Compliance Acknowledgement

By launching this campaign, I acknowledge and confirm the following:

## 1. Lead Data Compliance

I confirm that:
- All leads in this campaign have provided proper consent to be contacted
- The lead data has been obtained through lawful means
- I have the legal right to contact these individuals for the stated purpose

## 2. Do-Not-Call Compliance

I confirm that:
- This campaign calling list has been scrubbed against the National Do-Not-Call Registry
- This campaign calling list has been scrubbed against our internal Do-Not-Call list
- All state-specific DNC requirements have been met

## 3. Content Compliance

I confirm that:
- The campaign script and messaging comply with all applicable regulations
- No false, misleading, or deceptive statements are included
- Required disclosures are properly included

## 4. Calling Time Compliance

I confirm that:
- This campaign is configured to call only during legally permitted hours
- Time zone restrictions are properly configured

## 5. Assumption of Responsibility

I understand and acknowledge that:
- lojiq AI is a technology platform provider only
- I am solely responsible for ensuring this campaign complies with all applicable laws
- Any violations or resulting penalties are my responsibility
- I will indemnify lojiq AI against any claims arising from this campaign

---

**By proceeding with this campaign launch, I confirm that I have read, understood, and agree to the above acknowledgements.**',
    'active',
    NOW()
)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- DONE
-- ============================================================================
