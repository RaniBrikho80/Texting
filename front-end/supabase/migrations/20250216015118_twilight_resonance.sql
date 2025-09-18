/*
  # Add default value for client_name

  1. Changes
    - Add default value for client_name column in softphone_extensions table
    - Update existing null values to use the default pattern

  2. Reason
    - Prevents null value constraint violations when registering agents
    - Ensures consistent client name format for all agents
*/

-- Add default value for client_name using a function
CREATE OR REPLACE FUNCTION generate_default_client_name()
RETURNS trigger AS $$
BEGIN
  IF NEW.client_name IS NULL THEN
    NEW.client_name := 'extension_' || NEW.extension || '_' || split_part(NEW.user_email, '@', 1);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to set default client_name
DROP TRIGGER IF EXISTS set_default_client_name ON softphone_extensions;
CREATE TRIGGER set_default_client_name
  BEFORE INSERT OR UPDATE ON softphone_extensions
  FOR EACH ROW
  EXECUTE FUNCTION generate_default_client_name();

-- Update any existing rows with null client_name
UPDATE softphone_extensions
SET client_name = 'extension_' || extension || '_' || split_part(user_email, '@', 1)
WHERE client_name IS NULL;