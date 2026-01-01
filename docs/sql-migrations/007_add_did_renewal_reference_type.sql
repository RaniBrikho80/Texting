-- Migration: 007_add_did_renewal_reference_type
-- Description: OPTIONAL - Add 'did_renewal' to the allowed reference_types in balance_transactions
-- Purpose: Allow DID billing to use the more descriptive 'did_renewal' reference_type
-- Author: lojiq AI Agent
-- Date: 2026-01-01
--
-- IMPORTANT: This migration is OPTIONAL
-- The current code uses 'fee' as the reference_type for phone number renewals,
-- which is already allowed by the database constraint.
-- Only run this if you want to use the more descriptive 'did_renewal' type.
--
-- CURRENT STRATEGY:
-- - Phone number purchases: reference_type = 'did_purchase' (already allowed)
-- - Phone number renewals: reference_type = 'fee' (already allowed, generic but functional)
--
-- FUTURE STRATEGY (if this migration is run):
-- - Phone number purchases: reference_type = 'did_purchase'
-- - Phone number renewals: reference_type = 'did_renewal' (more descriptive)
--
-- NOTE: If you run this migration, you must ALSO update the code in
-- PhoneNumberBillingService.js to use 'did_renewal' instead of 'fee'

-- First, let's see what the current constraint allows
SELECT 
    conname as constraint_name,
    pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint 
WHERE conname = 'chk_balance_transactions_reference_type';

-- OPTIONAL: Drop and recreate the constraint with 'did_renewal' added
-- Uncomment the below if you want to use 'did_renewal' instead of 'fee'
/*
ALTER TABLE balance_transactions
DROP CONSTRAINT IF EXISTS chk_balance_transactions_reference_type;

ALTER TABLE balance_transactions
ADD CONSTRAINT chk_balance_transactions_reference_type 
CHECK (reference_type IN (
    'top_up',
    'stripe_payment', 
    'auto_recharge',
    'manual_credit',
    'refund',
    'ai_call_usage',
    'call_usage',
    'did_purchase',
    'did_renewal',          -- ADDED: For phone number monthly renewals
    'fee',
    'adjustment',
    'subscription',
    'campaign_usage',
    'sms_usage',
    'transfer',
    'bonus',
    'promo_credit'
));

-- Verify the new constraint
SELECT 
    conname as constraint_name,
    pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint 
WHERE conname = 'chk_balance_transactions_reference_type';
*/
