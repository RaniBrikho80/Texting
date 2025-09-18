-- Add transfer settings columns to calls table
ALTER TABLE calls 
ADD COLUMN IF NOT EXISTS transfer_mode VARCHAR(20) DEFAULT 'softphone' CHECK (transfer_mode IN ('softphone', 'phone')),
ADD COLUMN IF NOT EXISTS transfer_number VARCHAR(20);

-- Add index for performance when looking up calls by ID
CREATE INDEX IF NOT EXISTS idx_calls_ultravox_call_id ON calls(ultravox_call_id);
CREATE INDEX IF NOT EXISTS idx_calls_call_sid ON calls(call_sid);

-- Comment on new columns
COMMENT ON COLUMN calls.transfer_mode IS 'Transfer mode for this call: softphone or phone';
COMMENT ON COLUMN calls.transfer_number IS 'Phone number to transfer to when using phone mode';