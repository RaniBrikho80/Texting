-- Migration: Create FREEMONTH promotional code for first month free on receptionist plans
-- Date: 2026-01-15
-- Purpose: Offer 30-day free trial for new AI Receptionist customers

-- Insert the promotional code
-- Uses UPSERT pattern - if code exists, updates it; otherwise inserts new record
INSERT INTO promotional_codes (
  code,
  name,
  description,
  promotion_type,
  trial_days,
  discount_percent,
  credit_amount_cents,
  applicable_service_types,
  applicable_plan_tiers,
  max_redemptions,
  expires_at,
  is_active
) VALUES (
  'FREEMONTH',
  'First Month Free',
  'First month free for AI Receptionist - 30 day trial',
  'trial',
  30,
  0,
  0,
  ARRAY['receptionist'],
  ARRAY['starter', 'basic', 'professional'],
  NULL,
  NULL,
  true
)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  promotion_type = EXCLUDED.promotion_type,
  trial_days = EXCLUDED.trial_days,
  applicable_service_types = EXCLUDED.applicable_service_types,
  applicable_plan_tiers = EXCLUDED.applicable_plan_tiers,
  is_active = EXCLUDED.is_active;
