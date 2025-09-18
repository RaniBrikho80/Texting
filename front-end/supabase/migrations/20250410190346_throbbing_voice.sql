/*
  # Add AI Voice Agents Management

  1. New Tables
    - `ai_agents`
      - `id` (uuid, primary key)
      - `name` (text): Agent's display name
      - `role` (text): Either CUSTOMER_SERVICE or LOAN_SPECIALIST
      - `voice_persona` (text): FRIENDLY, FORMAL, AUTHORITATIVE, or WARM_EMPATHETIC
      - `phone_number` (text): Assigned phone number
      - `calls_handled` (integer): Number of calls handled
      - `total_talk_time` (integer): Total talk time in seconds
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

  2. Security
    - Enable RLS
    - Add policies for authenticated users
*/

-- Create enum types for agent roles and voice personas
CREATE TYPE agent_role AS ENUM ('CUSTOMER_SERVICE', 'LOAN_SPECIALIST');
CREATE TYPE voice_persona AS ENUM ('FRIENDLY', 'FORMAL', 'AUTHORITATIVE', 'WARM_EMPATHETIC');

-- Create AI agents table
CREATE TABLE IF NOT EXISTS ai_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role agent_role NOT NULL,
  voice_persona voice_persona NOT NULL DEFAULT 'FRIENDLY',
  phone_number text UNIQUE NOT NULL,
  calls_handled integer DEFAULT 0,
  total_talk_time integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add phone number format check
ALTER TABLE ai_agents
  ADD CONSTRAINT valid_phone_number 
  CHECK (phone_number ~ '^\+1[0-9]{10}$');

-- Enable RLS
ALTER TABLE ai_agents ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Authenticated users can view AI agents"
  ON ai_agents
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create AI agents"
  ON ai_agents
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_ai_agent_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updating timestamp
CREATE TRIGGER update_ai_agent_timestamp
  BEFORE UPDATE ON ai_agents
  FOR EACH ROW
  EXECUTE FUNCTION update_ai_agent_timestamp();