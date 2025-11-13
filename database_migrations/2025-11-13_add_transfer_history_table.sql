-- Migration: Add transfer_history table with complete schema
-- Date: 2025-11-13
-- Description: Creates transfer_history table to track all transfer attempts with proper schema
-- NOTE: Run this in Supabase SQL Editor - DO NOT use npm run db:push

-- Check if table exists first
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'transfer_history') THEN
    CREATE TABLE transfer_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      call_sid VARCHAR(100) NOT NULL,
      from_phone VARCHAR(20),
      to_phone VARCHAR(20),
      agent_id UUID,
      transfer_reason TEXT,
      transfer_mode VARCHAR(50), -- phone, user, zoom, softphone
      transfer_number VARCHAR(100),
      transfer_type VARCHAR(50), -- screened, direct, etc
      transfer_notes TEXT,
      status VARCHAR(50) DEFAULT 'initiated', -- initiated, connected, failed, completed, rejected
      disposition VARCHAR(100),
      initiated_at TIMESTAMP DEFAULT NOW(),
      start_time TIMESTAMP,
      end_time TIMESTAMP,
      connected_at TIMESTAMP,
      completed_at TIMESTAMP,
      rejected_at TIMESTAMP,
      duration INTEGER, -- duration in seconds
      screening_accepted BOOLEAN,
      rejection_reason TEXT,
      organization_id UUID NOT NULL,
      lead_id UUID,
      lead_data JSONB,
      metadata JSONB,
      created_at TIMESTAMP DEFAULT NOW()
    );

    -- Create indexes for faster lookups
    CREATE INDEX idx_transfer_history_call_sid ON transfer_history(call_sid);
    CREATE INDEX idx_transfer_history_org_id ON transfer_history(organization_id);
    CREATE INDEX idx_transfer_history_status ON transfer_history(status);
    CREATE INDEX idx_transfer_history_agent_id ON transfer_history(agent_id);
    CREATE INDEX idx_transfer_history_end_time ON transfer_history(end_time);

    -- Add comments for documentation
    COMMENT ON TABLE transfer_history IS 'Tracks all transfer attempts including phone, user, zoom, and softphone transfers with full lifecycle data';
    COMMENT ON COLUMN transfer_history.from_phone IS 'Phone number of the original caller';
    COMMENT ON COLUMN transfer_history.to_phone IS 'Phone number being transferred to';
    COMMENT ON COLUMN transfer_history.transfer_mode IS 'Type of transfer: phone, user, zoom, or softphone';
    COMMENT ON COLUMN transfer_history.transfer_type IS 'Transfer workflow type: screened, direct, etc';
    COMMENT ON COLUMN transfer_history.screening_accepted IS 'For screened transfers - whether agent accepted the call';
  ELSE
    -- Table exists, add missing columns if needed
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS from_phone VARCHAR(20);
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS to_phone VARCHAR(20);
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS transfer_type VARCHAR(50);
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS transfer_notes TEXT;
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS disposition VARCHAR(100);
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS start_time TIMESTAMP;
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS end_time TIMESTAMP;
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP;
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS duration INTEGER;
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS screening_accepted BOOLEAN;
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS lead_data JSONB;
    ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS metadata JSONB;
    
    -- Create missing indexes
    CREATE INDEX IF NOT EXISTS idx_transfer_history_agent_id ON transfer_history(agent_id);
    CREATE INDEX IF NOT EXISTS idx_transfer_history_end_time ON transfer_history(end_time);
  END IF;
END $$;
