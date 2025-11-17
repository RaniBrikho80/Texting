-- User Profile Preferences Tables
-- This migration adds tables to support user profile settings, notification preferences, and communication preferences

-- Add profile picture URL column to profiles table if it doesn't exist
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS profile_picture_url TEXT;

-- Add phone number column to profiles table if it doesn't exist
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS phone_number VARCHAR(50);

-- Create user_preferences table for general user preferences
CREATE TABLE IF NOT EXISTS user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  timezone VARCHAR(100) DEFAULT 'America/New_York',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id)
);

-- Create user_notification_preferences table
CREATE TABLE IF NOT EXISTS user_notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  campaign_notifications BOOLEAN DEFAULT true,
  lead_alerts BOOLEAN DEFAULT true,
  call_transfer_notifications BOOLEAN DEFAULT true,
  voicemail_alerts BOOLEAN DEFAULT true,
  sms_reply_notifications BOOLEAN DEFAULT true,
  system_alerts BOOLEAN DEFAULT true,
  delivery_method VARCHAR(20) DEFAULT 'both' CHECK (delivery_method IN ('email', 'sms', 'both')),
  frequency VARCHAR(20) DEFAULT 'realtime' CHECK (frequency IN ('realtime', 'hourly', 'daily')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id)
);

-- Create user_communication_preferences table
CREATE TABLE IF NOT EXISTS user_communication_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  language VARCHAR(10) DEFAULT 'en',
  date_format VARCHAR(20) DEFAULT 'MM/DD/YYYY',
  time_format VARCHAR(5) DEFAULT '12h' CHECK (time_format IN ('12h', '24h')),
  default_caller_id VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id)
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON user_preferences(user_id);
CREATE INDEX IF NOT EXISTS idx_user_notification_preferences_user_id ON user_notification_preferences(user_id);
CREATE INDEX IF NOT EXISTS idx_user_communication_preferences_user_id ON user_communication_preferences(user_id);

-- Add comments for documentation
COMMENT ON TABLE user_preferences IS 'Stores general user preferences including timezone settings';
COMMENT ON TABLE user_notification_preferences IS 'Stores user notification preferences for campaigns, leads, calls, etc.';
COMMENT ON TABLE user_communication_preferences IS 'Stores user communication preferences including language and date/time formats';

-- Grant appropriate permissions (adjust based on your RLS setup)
-- This assumes you have RLS enabled and users can only access their own preferences
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_communication_preferences ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only access their own preferences
CREATE POLICY IF NOT EXISTS user_preferences_user_policy ON user_preferences
  FOR ALL
  USING (user_id = auth.uid());

CREATE POLICY IF NOT EXISTS user_notification_preferences_user_policy ON user_notification_preferences
  FOR ALL
  USING (user_id = auth.uid());

CREATE POLICY IF NOT EXISTS user_communication_preferences_user_policy ON user_communication_preferences
  FOR ALL
  USING (user_id = auth.uid());
