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
    description,
    started_at,
    ended_at,
    duration_seconds,
    billable_duration_seconds,
    unit_price_cents,
    quantity,
    total_cost_cents,
    payment_status,
    created_at,
    metadata
)
SELECT 
    bt.organization_id,
    'did_monthly_fee' as usage_type,
    bt.description,
    bt.created_at as started_at,
    bt.created_at as ended_at,
    0 as duration_seconds,
    0 as billable_duration_seconds,
    ROUND(ABS(bt.amount) * 100)::integer as unit_price_cents,
    1 as quantity,
    ROUND(ABS(bt.amount) * 100)::integer as total_cost_cents,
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
    SUM(ur.total_cost_cents / 100.0) as total_did_charges_dollars
FROM usage_records ur
JOIN organizations o ON o.id = ur.organization_id
WHERE ur.metadata->>'backfilled' = 'true'
GROUP BY o.id, o.name
ORDER BY backfilled_count DESC;
