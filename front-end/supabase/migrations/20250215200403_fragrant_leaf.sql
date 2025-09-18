/*
  # Add agent status tracking
  
  1. Changes
    - Add status column to softphone_extensions table
    - Add last_seen column to track agent activity
    - Add policies for status updates
  
  2. Security
    - Maintain existing RLS policies
    - Add policy for agents to update their own status
*/

-- Add new columns to softphone_extensions
ALTER TABLE softphone_extensions 
ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'offline',
ADD COLUMN IF NOT EXISTS last_seen timestamptz DEFAULT now();

-- Add policy for agents to update their own status
CREATE POLICY "Agents can update own status"
  ON softphone_extensions
  FOR UPDATE
  TO authenticated
  USING (user_email = auth.jwt() ->> 'email')
  WITH CHECK (user_email = auth.jwt() ->> 'email');

-- Create function to automatically update last_seen
CREATE OR REPLACE FUNCTION update_last_seen()
RETURNS trigger AS $$
BEGIN
  NEW.last_seen = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to update last_seen on status change
CREATE TRIGGER update_last_seen_on_status_change
  BEFORE UPDATE OF status
  ON softphone_extensions
  FOR EACH ROW
  EXECUTE FUNCTION update_last_seen();