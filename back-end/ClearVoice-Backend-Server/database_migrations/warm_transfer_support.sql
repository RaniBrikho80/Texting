-- Warm Transfer (Whisper Mode) Support Migration
-- This adds columns to call_transfers to support the multi-step warm transfer workflow
-- where the AI agent briefly briefs the human representative before connecting the lead

-- Add transfer_phase enum type to track the multi-step warm transfer workflow
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'transfer_phase') THEN
        CREATE TYPE transfer_phase AS ENUM (
            'initiated',           -- Transfer requested, initial setup
            'lead_on_hold',        -- Lead has been placed in conference with hold music
            'dialing_rep',         -- Calling the human representative
            'rep_answered',        -- Rep picked up, about to start whisper briefing
            'whisper_briefing',    -- Whisper AI agent is briefing the rep
            'briefing_complete',   -- Rep has been briefed, ready for handoff
            'awaiting_handoff',    -- Waiting for rep to confirm ready
            'handoff_in_progress', -- Lead is being connected to rep
            'completed',           -- Transfer successfully completed
            'failed'               -- Transfer failed at some stage
        );
    END IF;
END $$;

-- Add whisper_status enum type to track the whisper AI call status
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'whisper_status') THEN
        CREATE TYPE whisper_status AS ENUM (
            'pending',             -- Not yet started
            'calling',             -- Dialing the rep
            'briefing',            -- Whisper agent is speaking
            'completed',           -- Briefing finished successfully
            'failed',              -- Whisper call failed
            'skipped'              -- Rep opted to skip briefing
        );
    END IF;
END $$;

-- Add warm transfer columns to call_transfers table
ALTER TABLE call_transfers 
ADD COLUMN IF NOT EXISTS transfer_mode VARCHAR(20) DEFAULT 'blind',
ADD COLUMN IF NOT EXISTS phase transfer_phase DEFAULT 'initiated',
ADD COLUMN IF NOT EXISTS conference_sid VARCHAR(64),
ADD COLUMN IF NOT EXISTS conference_name VARCHAR(128),
ADD COLUMN IF NOT EXISTS lead_participant_sid VARCHAR(64),
ADD COLUMN IF NOT EXISTS rep_participant_sid VARCHAR(64),
ADD COLUMN IF NOT EXISTS whisper_call_id VARCHAR(64),
ADD COLUMN IF NOT EXISTS whisper_ultravox_call_id VARCHAR(64),
ADD COLUMN IF NOT EXISTS whisper_status whisper_status DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS briefing_started_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS briefing_completed_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS handoff_started_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS handoff_completed_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS failure_reason TEXT,
ADD COLUMN IF NOT EXISTS failure_phase transfer_phase,
ADD COLUMN IF NOT EXISTS rep_ready_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS lead_connected_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS whisper_prompt_used TEXT,
ADD COLUMN IF NOT EXISTS agent_voice_config JSONB,
ADD COLUMN IF NOT EXISTS conversation_summary TEXT,
ADD COLUMN IF NOT EXISTS lead_context JSONB;

-- Create index for faster conference lookups
CREATE INDEX IF NOT EXISTS idx_call_transfers_conference_sid ON call_transfers(conference_sid) WHERE conference_sid IS NOT NULL;

-- Create index for warm transfer phase tracking
CREATE INDEX IF NOT EXISTS idx_call_transfers_phase ON call_transfers(phase) WHERE phase IS NOT NULL;

-- Create index for whisper call lookups
CREATE INDEX IF NOT EXISTS idx_call_transfers_whisper_call_id ON call_transfers(whisper_call_id) WHERE whisper_call_id IS NOT NULL;

-- Create index for transfer mode filtering
CREATE INDEX IF NOT EXISTS idx_call_transfers_transfer_mode ON call_transfers(transfer_mode) WHERE transfer_mode IS NOT NULL;

-- Add comment explaining the warm transfer workflow
COMMENT ON COLUMN call_transfers.transfer_mode IS 'Type of transfer: blind (immediate) or warm (with AI briefing)';
COMMENT ON COLUMN call_transfers.phase IS 'Current phase in the warm transfer workflow state machine';
COMMENT ON COLUMN call_transfers.conference_sid IS 'Twilio Conference SID used for warm transfer';
COMMENT ON COLUMN call_transfers.conference_name IS 'Human-readable conference room name';
COMMENT ON COLUMN call_transfers.lead_participant_sid IS 'Twilio Participant SID for the lead in the conference';
COMMENT ON COLUMN call_transfers.rep_participant_sid IS 'Twilio Participant SID for the human representative';
COMMENT ON COLUMN call_transfers.whisper_call_id IS 'Twilio Call SID for the whisper AI briefing call';
COMMENT ON COLUMN call_transfers.whisper_ultravox_call_id IS 'Ultravox Call ID for the whisper AI agent';
COMMENT ON COLUMN call_transfers.whisper_status IS 'Status of the whisper AI briefing call';
COMMENT ON COLUMN call_transfers.briefing_started_at IS 'When the whisper AI started briefing the rep';
COMMENT ON COLUMN call_transfers.briefing_completed_at IS 'When the whisper AI finished briefing the rep';
COMMENT ON COLUMN call_transfers.handoff_started_at IS 'When the lead started being connected to the rep';
COMMENT ON COLUMN call_transfers.handoff_completed_at IS 'When the lead was fully connected to the rep';
COMMENT ON COLUMN call_transfers.failure_reason IS 'Detailed error message if transfer failed';
COMMENT ON COLUMN call_transfers.failure_phase IS 'Which phase the transfer was in when it failed';
COMMENT ON COLUMN call_transfers.rep_ready_at IS 'When the rep confirmed they were ready for the lead';
COMMENT ON COLUMN call_transfers.lead_connected_at IS 'When the lead was unmuted and connected to the rep';
COMMENT ON COLUMN call_transfers.whisper_prompt_used IS 'The actual prompt used for the whisper AI agent';
COMMENT ON COLUMN call_transfers.agent_voice_config IS 'Voice configuration used for the whisper agent (inherited from campaign)';
COMMENT ON COLUMN call_transfers.conversation_summary IS 'AI-generated summary of the lead conversation for briefing';
COMMENT ON COLUMN call_transfers.lead_context IS 'Structured lead data passed to whisper agent (name, intent, key points)';

-- Update campaigns table to support warm transfer mode
-- The transfer_mode column already exists with values: 'softphone', 'phone', 'zoom'
-- We're adding 'warm_phone' as a new valid option for warm transfers

-- Add whisper-specific configuration to campaigns
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS warm_transfer_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS whisper_briefing_template TEXT;

COMMENT ON COLUMN campaigns.warm_transfer_enabled IS 'When true, transfers use warm/whisper mode with AI briefing';
COMMENT ON COLUMN campaigns.whisper_briefing_template IS 'Custom template for the whisper agent briefing script';
