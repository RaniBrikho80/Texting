-- Migration: Add 4 new voices (Brittney, Josh, Lauren, Michael)
-- Date: 2026-01-09
-- Description: Adds 4 new Ultravox voices to the voices table

-- Insert new voices (Brittney, Josh, Lauren, Michael)
INSERT INTO voices (name, voice_id, description, gender, age, is_active, personality_traits, created_at, updated_at)
VALUES 
  (
    'Brittney',
    'ab3f416d-d9c7-4267-9780-b95a8c740556',
    'Friendly and engaging female voice with natural warmth',
    'female',
    '30',
    true,
    '{"traits": ["Friendly", "Engaging", "Warm"]}',
    NOW(),
    NOW()
  ),
  (
    'Josh',
    'ad0f70b5-ae32-4a61-bf7e-9463b10daecb',
    'Confident male voice with clear, professional delivery',
    'male',
    '30',
    true,
    '{"traits": ["Confident", "Professional", "Clear"]}',
    NOW(),
    NOW()
  ),
  (
    'Lauren',
    '0ba5c646-f511-4eb8-bc14-f09807b5e424',
    'Mature and authoritative female voice with polished tone',
    'female',
    '40',
    true,
    '{"traits": ["Authoritative", "Polished", "Mature"]}',
    NOW(),
    NOW()
  ),
  (
    'Michael',
    'e64bd6f6-6172-40ea-ba4c-3b05fde4e96e',
    'Energetic young male voice with approachable style',
    'male',
    '27',
    true,
    '{"traits": ["Energetic", "Approachable", "Youthful"]}',
    NOW(),
    NOW()
  )
ON CONFLICT (voice_id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  gender = EXCLUDED.gender,
  age = EXCLUDED.age,
  is_active = EXCLUDED.is_active,
  personality_traits = EXCLUDED.personality_traits,
  updated_at = NOW();
