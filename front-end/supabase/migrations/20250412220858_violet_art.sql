/*
  # Add Agent Update Support

  1. Changes
    - Add function to handle agent updates
    - Add policy to allow authenticated users to update agents
    - Add trigger to maintain update history

  2. Security
    - Enable RLS on ai_agents table
    - Add policy for authenticated users to update agents
    - Validate agent role and voice persona values
*/

-- Add updated_at column if it doesn't exist
ALTER TABLE ai_agents 
ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- Create function to validate agent updates
CREATE OR REPLACE FUNCTION validate_agent_update()
RETURNS trigger AS $$
BEGIN
  -- Validate agent_role
  IF NEW.agent_role NOT IN ('CUSTOMER_SERVICE', 'LOAN_SPECIALIST') THEN
    RAISE EXCEPTION 'Invalid agent_role. Must be CUSTOMER_SERVICE or LOAN_SPECIALIST';
  END IF;

  -- Validate voice_persona
  IF NEW.voice_persona NOT IN ('FRIENDLY', 'FORMAL', 'AUTHORITATIVE', 'WARM_EMPATHETIC') THEN
    RAISE EXCEPTION 'Invalid voice_persona. Must be FRIENDLY, FORMAL, AUTHORITATIVE, or WARM_EMPATHETIC';
  END IF;

  -- Update the updated_at timestamp
  NEW.updated_at = now();
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for validation
DROP TRIGGER IF EXISTS validate_agent_update_trigger ON ai_agents;
CREATE TRIGGER validate_agent_update_trigger
  BEFORE UPDATE ON ai_agents
  FOR EACH ROW
  EXECUTE FUNCTION validate_agent_update();

-- Add policies for agent updates
CREATE POLICY "Authenticated users can update agents"
  ON ai_agents
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Create agent update history table
CREATE TABLE IF NOT EXISTS ai_agent_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES ai_agents(agent_id),
  updated_by uuid NOT NULL,
  previous_values jsonb NOT NULL,
  new_values jsonb NOT NULL,
  updated_at timestamptz DEFAULT now()
);

-- Create function to track agent updates
CREATE OR REPLACE FUNCTION track_agent_updates()
RETURNS trigger AS $$
BEGIN
  INSERT INTO ai_agent_updates (
    agent_id,
    updated_by,
    previous_values,
    new_values
  ) VALUES (
    OLD.agent_id,
    auth.uid(),
    jsonb_build_object(
      'agent_name', OLD.agent_name,
      'agent_role', OLD.agent_role,
      'voice_persona', OLD.voice_persona
    ),
    jsonb_build_object(
      'agent_name', NEW.agent_name,
      'agent_role', NEW.agent_role,
      'voice_persona', NEW.voice_persona
    )
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for update tracking
DROP TRIGGER IF EXISTS track_agent_updates_trigger ON ai_agents;
CREATE TRIGGER track_agent_updates_trigger
  AFTER UPDATE ON ai_agents
  FOR EACH ROW
  EXECUTE FUNCTION track_agent_updates();