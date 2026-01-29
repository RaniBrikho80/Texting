-- Migration: Add Receptionist Operation Hours
-- Purpose: Add separate column for AI receptionist operation hours (grid format)
-- Date: 2026-01-09
-- 
-- Business Hours = When the business is open to public
-- Receptionist Operation Hours = When the AI receptionist should answer calls
-- After-Hours behavior kicks in outside of receptionist operation hours

-- Add receptionist_operation_hours column to receptionist_configs
-- This stores a 7x32 boolean grid (7 days, 32 half-hour slots from 7am-11pm)
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS receptionist_operation_hours JSONB DEFAULT NULL;

-- Add business_hours_grid column for the new grid-based business hours format
-- (optional, for frontend use - legacy business_hours JSONB still supported)
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS business_hours_grid JSONB DEFAULT NULL;

-- Add comment explaining the columns
COMMENT ON COLUMN receptionist_configs.receptionist_operation_hours IS 'Grid-based AI receptionist operation hours. 7x32 boolean array (7 days, 32 half-hour slots from 7am-11pm). After-hours behavior applies outside these times.';
COMMENT ON COLUMN receptionist_configs.business_hours_grid IS 'Grid-based business hours format (7x32 boolean array, 7am-11pm). Frontend display format; legacy business_hours JSONB still authoritative.';
