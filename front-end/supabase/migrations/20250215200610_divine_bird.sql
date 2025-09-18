/*
  # Add agent heartbeat functionality
  
  1. Changes
    - Add function to automatically mark agents as offline if heartbeat is stale
    - Add function to check agent status based on last heartbeat
  
  2. Security
    - Functions run with security definer to ensure they can update any agent status
*/

-- Function to mark stale agents as offline
CREATE OR REPLACE FUNCTION mark_stale_agents_offline()
RETURNS void AS $$
BEGIN
  UPDATE softphone_extensions
  SET status = 'offline'
  WHERE status != 'offline'
    AND last_seen < NOW() - INTERVAL '2 minutes';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if an agent is considered active based on heartbeat
CREATE OR REPLACE FUNCTION is_agent_active(agent_email text)
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM softphone_extensions
    WHERE user_email = agent_email
      AND status != 'offline'
      AND last_seen > NOW() - INTERVAL '2 minutes'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;