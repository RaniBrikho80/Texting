-- Add transfer configuration fields to campaigns table
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS transfer_mode VARCHAR(20) DEFAULT 'softphone' CHECK (transfer_mode IN ('softphone', 'phone')),
ADD COLUMN IF NOT EXISTS transfer_phone_number VARCHAR(20);

-- Add comment to explain the fields
COMMENT ON COLUMN campaigns.transfer_mode IS 'Transfer mode: softphone (default) for agent softphone transfers, phone for direct phone number transfers';
COMMENT ON COLUMN campaigns.transfer_phone_number IS 'Phone number to transfer to when transfer_mode is set to phone';

-- Create index for transfer_mode for better query performance
CREATE INDEX IF NOT EXISTS idx_campaigns_transfer_mode ON campaigns(transfer_mode);