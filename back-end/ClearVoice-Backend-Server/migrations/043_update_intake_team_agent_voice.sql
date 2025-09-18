-- Migration: Update Intake Team (Megan) agent voice
-- Description: Updates the voice_persona for the intake team agent to use the specified voice ID

-- Update the voice_persona for the Megan (Intake Team) agent
UPDATE ai_agents 
SET 
    voice_persona = 'e5562b04-3d9b-401d-95de-27817ef40083',
    updated_at = NOW()
WHERE 
    agent_id = '2d12e07a-206e-4ccd-be3e-c6c1431b06b2'
    AND phone_number = '+12487827688'
    AND organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';

-- Verify the update
SELECT 
    agent_name,
    phone_number,
    voice_persona,
    updated_at
FROM ai_agents 
WHERE agent_id = '2d12e07a-206e-4ccd-be3e-c6c1431b06b2';