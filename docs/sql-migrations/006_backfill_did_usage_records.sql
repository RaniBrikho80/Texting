-- Migration: 006_backfill_did_usage_records
-- Description: Backfill usage_records for historical DID billing charges
-- Purpose: This populates usage_records from balance_transactions for DID renewals
--          so they appear in billing summaries (fixing the invisible DID charge issue)
-- Author: lojiq AI Agent
-- Date: 2026-01-01
--
-- IMPORTANT: Run this migration in Supabase SQL Editor AFTER deploying the code changes

-- Insert usage_records for all historical DID-related balance_transactions
-- that don't already have a corresponding usage_record
-- NOTE: balance_transaction_id is stored in metadata (column doesn't exist on table)
INSERT INTO usage_records (
    organization_id,
    usage_type,
    cost_cents,
    cost_dollars,
    description,
    payment_status,
    created_at,
    metadata
)
SELECT 
    bt.organization_id,
    'did_monthly_fee' as usage_type,
    ROUND(ABS(bt.amount) * 100)::integer as cost_cents,
    ABS(bt.amount) as cost_dollars,
    bt.description,
    'paid' as payment_status,
    bt.created_at,
    jsonb_build_object(
        'billing_type', bt.reference_type,
        'backfilled', true,
        'backfill_date', NOW(),
        'balance_transaction_id', bt.id
    ) as metadata
FROM balance_transactions bt
WHERE bt.reference_type IN ('did_renewal', 'did_purchase', 'fee')
    AND bt.transaction_type = 'debit'
    AND bt.description LIKE '%phone%'
    AND NOT EXISTS (
        SELECT 1 FROM usage_records ur 
        WHERE ur.metadata->>'balance_transaction_id' = bt.id::text
    );

-- Show how many records were backfilled
SELECT 
    'Backfill complete' as status,
    COUNT(*) as total_backfilled_records
FROM usage_records 
WHERE metadata->>'backfilled' = 'true';

-- Show summary by organization
SELECT 
    o.name as organization_name,
    COUNT(*) as backfilled_count,
    SUM(ur.cost_dollars) as total_did_charges
FROM usage_records ur
JOIN organizations o ON o.id = ur.organization_id
WHERE ur.metadata->>'backfilled' = 'true'
GROUP BY o.id, o.name
ORDER BY backfilled_count DESC;
