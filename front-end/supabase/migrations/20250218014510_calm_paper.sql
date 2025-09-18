/*
  # Add Comprehensive Lead Information Fields

  1. New Fields
    - `credit_score` (integer): Credit score of the lead
    - `annual_income` (bigint): Annual income in dollars
    - `property_address` (text): Property address for mortgage
    - `email_address` (text): Contact email address
    - `notes` (text): Additional notes about the lead

  2. Validation
    - Credit score must be between 300 and 850
    - Annual income must be positive
    - Email address must be properly formatted

  3. Security
    - Maintain existing RLS policies
    - Add policy for agents to view lead information
*/

-- Add new columns to leads table
ALTER TABLE leads
ADD COLUMN IF NOT EXISTS credit_score integer,
ADD COLUMN IF NOT EXISTS annual_income bigint,
ADD COLUMN IF NOT EXISTS property_address text,
ADD COLUMN IF NOT EXISTS email_address text,
ADD COLUMN IF NOT EXISTS notes text;

-- Add constraints
ALTER TABLE leads
ADD CONSTRAINT credit_score_range 
  CHECK (credit_score IS NULL OR (credit_score >= 300 AND credit_score <= 850)),
ADD CONSTRAINT positive_income
  CHECK (annual_income IS NULL OR annual_income > 0),
ADD CONSTRAINT valid_email
  CHECK (email_address IS NULL OR email_address ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');

-- Create index for phone number lookups (commonly used in call routing)
CREATE INDEX IF NOT EXISTS leads_phone_number_idx ON leads (phone_number);

-- Create policy for agents to view lead information
CREATE POLICY "Agents can view lead information"
  ON leads
  FOR SELECT
  TO authenticated
  USING (true);

-- Update any existing rows with default values
UPDATE leads
SET 
  credit_score = NULL,
  annual_income = NULL,
  property_address = NULL,
  email_address = NULL,
  notes = NULL
WHERE 
  credit_score IS NULL AND
  annual_income IS NULL AND
  property_address IS NULL AND
  email_address IS NULL AND
  notes IS NULL;