-- Migration: Create FREEMONTH promotional code for first month free on receptionist plans
-- Date: 2026-01-15
-- Purpose: Offer 30-day free trial for new AI Receptionist customers

-- Insert the promotional code (uses UPSERT to avoid duplicates if run multiple times)
INSERT INTO promotional_codes (
  code,
  description,
  promotion_type,
  trial_days,
  discount_percent,
  credit_amount_cents,
  applicable_service_types,
  applicable_plan_tiers,
  max_redemptions,
  current_redemptions,
  starts_at,
  expires_at,
  is_active,
  created_at,
  updated_at
) VALUES (
  'FREEMONTH',
  'First month free for AI Receptionist - 30 day trial',
  'trial',
  30,
  NULL,
  NULL,
  ARRAY['receptionist'],
  ARRAY['starter', 'basic', 'professional'],
  NULL,  -- Unlimited redemptions
  0,
  NOW(),
  NULL,  -- No expiration
  true,
  NOW(),
  NOW()
)
ON CONFLICT (code) DO UPDATE SET
  description = EXCLUDED.description,
  promotion_type = EXCLUDED.promotion_type,
  trial_days = EXCLUDED.trial_days,
  applicable_service_types = EXCLUDED.applicable_service_types,
  applicable_plan_tiers = EXCLUDED.applicable_plan_tiers,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();
