-- Migration: Add billing category to balance_transactions and usage_records
-- Date: 2026-01-14
-- Purpose: Enable billing breakdown by category (outbound_calling, inbound_calling, cps_capacity, sms, did_rental)

-- Step 1: Add category column to balance_transactions table
ALTER TABLE balance_transactions
ADD COLUMN IF NOT EXISTS category VARCHAR(50);

-- Step 2: Add category column to usage_records table  
ALTER TABLE usage_records
ADD COLUMN IF NOT EXISTS category VARCHAR(50);

-- Step 3: Create index for efficient category-based queries
CREATE INDEX IF NOT EXISTS idx_balance_transactions_category 
ON balance_transactions(category);

CREATE INDEX IF NOT EXISTS idx_usage_records_category
ON usage_records(category);

CREATE INDEX IF NOT EXISTS idx_balance_transactions_org_category
ON balance_transactions(organization_id, category);

CREATE INDEX IF NOT EXISTS idx_usage_records_org_category
ON usage_records(organization_id, category);

-- Step 4: Backfill balance_transactions based on reference_type and description patterns
-- CPS capacity charges
UPDATE balance_transactions
SET category = 'cps_capacity'
WHERE category IS NULL
  AND (
    reference_type = 'cps_charge'
    OR reference_type = 'cps_billing'
    OR description ILIKE '%cps%'
    OR description ILIKE '%calls per second%'
  );

-- DID rental charges
UPDATE balance_transactions
SET category = 'did_rental'
WHERE category IS NULL
  AND (
    reference_type IN ('did_purchase', 'did_rental', 'did_renewal', 'phone_number')
    OR description ILIKE '%did%rental%'
    OR description ILIKE '%did%purchase%'
    OR description ILIKE '%phone number%'
    OR description ILIKE '%monthly fee%'
  );

-- SMS charges
UPDATE balance_transactions
SET category = 'sms'
WHERE category IS NULL
  AND (
    reference_type IN ('sms', 'sms_usage', 'sms_campaign')
    OR description ILIKE '%sms%'
    OR description ILIKE '%text%message%'
  );

-- Inbound calling charges (receptionist/AI agent calls - no campaign_id)
-- Check metadata for campaign_id to determine if inbound
UPDATE balance_transactions bt
SET category = 'inbound_calling'
WHERE bt.category IS NULL
  AND bt.reference_type = 'fee'
  AND (
    bt.description ILIKE '%ultravox%'
    OR bt.description ILIKE '%twilio%'
    OR bt.description ILIKE '%call%'
  )
  AND (
    bt.metadata->>'call_type' = 'inbound'
    OR bt.metadata->>'service_type' = 'receptionist'
    OR bt.metadata->>'is_receptionist' = 'true'
    OR (bt.metadata->>'campaign_id') IS NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM usage_records ur 
    WHERE ur.balance_transaction_id = bt.id 
    AND ur.campaign_id IS NOT NULL
  );

-- Outbound calling charges (campaign calls - has campaign_id)
UPDATE balance_transactions bt
SET category = 'outbound_calling'
WHERE bt.category IS NULL
  AND bt.reference_type = 'fee'
  AND (
    bt.description ILIKE '%ultravox%'
    OR bt.description ILIKE '%twilio%'
    OR bt.description ILIKE '%call%'
  )
  AND (
    bt.metadata->>'campaign_id' IS NOT NULL
    OR bt.metadata->>'call_type' = 'outbound'
    OR EXISTS (
      SELECT 1 FROM usage_records ur 
      WHERE ur.balance_transaction_id = bt.id 
      AND ur.campaign_id IS NOT NULL
    )
  );

-- Step 5: Backfill usage_records based on usage_type and campaign_id
-- Inbound calling (receptionist/AI agent calls - no campaign_id)
UPDATE usage_records
SET category = 'inbound_calling'
WHERE category IS NULL
  AND campaign_id IS NULL
  AND usage_type IN ('ultravox_call', 'twilio_call', 'twilio_connection_fee');

-- Outbound calling (campaign calls - has campaign_id)
UPDATE usage_records
SET category = 'outbound_calling'
WHERE category IS NULL
  AND campaign_id IS NOT NULL
  AND usage_type IN ('ultravox_call', 'twilio_call', 'twilio_connection_fee');

-- SMS usage
UPDATE usage_records
SET category = 'sms'
WHERE category IS NULL
  AND (
    usage_type ILIKE '%sms%'
    OR usage_type ILIKE '%text%'
    OR usage_type = 'sms_message'
  );

-- DID usage
UPDATE usage_records
SET category = 'did_rental'
WHERE category IS NULL
  AND (
    usage_type IN ('did_rental', 'did_purchase', 'did_monthly', 'phone_number_rental')
    OR usage_type ILIKE '%did%'
    OR usage_type ILIKE '%phone%number%'
  );

-- CPS capacity usage
UPDATE usage_records
SET category = 'cps_capacity'
WHERE category IS NULL
  AND (
    usage_type ILIKE '%cps%'
    OR usage_type = 'cps_charge'
  );

-- Step 6: Set remaining call-related transactions without campaign to inbound
-- (These are likely receptionist calls that didn't match earlier patterns)
UPDATE balance_transactions
SET category = 'inbound_calling'
WHERE category IS NULL
  AND transaction_type = 'debit'
  AND reference_type = 'fee'
  AND (
    description ILIKE '%call%'
    OR description ILIKE '%usage%'
  );

-- Step 7: Create a comment to document the category values
COMMENT ON COLUMN balance_transactions.category IS 'Billing category: outbound_calling, inbound_calling, cps_capacity, sms, did_rental';
COMMENT ON COLUMN usage_records.category IS 'Billing category: outbound_calling, inbound_calling, cps_capacity, sms, did_rental';
