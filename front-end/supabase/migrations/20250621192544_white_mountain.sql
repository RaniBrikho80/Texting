/*
  # Add unique constraint to softphone_extensions
  
  1. Changes
    - Remove duplicate entries from softphone_extensions table
    - Add unique constraint on user_email column
  
  2. Security
    - Maintain existing RLS policies
*/

-- First, remove duplicate entries, keeping only the most recent one for each user_email
DELETE FROM softphone_extensions 
WHERE id NOT IN (
  SELECT DISTINCT ON (user_email) id
  FROM softphone_extensions
  ORDER BY user_email, created_at DESC
);

-- Add unique constraint to prevent future duplicates
ALTER TABLE softphone_extensions 
ADD CONSTRAINT unique_user_email UNIQUE (user_email);