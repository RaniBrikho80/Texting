-- End of Day Deals Summary Notification Type
-- This migration adds the notification type for the end-of-day deals summary feature.
-- 
-- Run this manually in the Supabase SQL Editor.
-- 
-- Created: 2026-01-19
-- Purpose: Add org_end_of_day_deals notification type for the daily deals summary feature

-- Insert the notification type for end_of_day_deals alerts
INSERT INTO notification_types (
    name, 
    display_name, 
    description, 
    severity, 
    default_channels, 
    template_subject, 
    template_body, 
    template_variables, 
    is_system_type
)
VALUES (
    'org_end_of_day_deals',
    'End of Day Deals Summary',
    'Daily summary of potential deals detected by AI, including metrics and top 10 ranked deals',
    'info',
    ARRAY['email']::delivery_channel[],
    'Daily Deals Summary - {{date}}',
    'Your daily summary of {{totalDeals}} potential deals is ready. Top campaign: {{topCampaign}}',
    '{"date": "Summary date", "totalDeals": "Total deals detected", "topCampaign": "Top performing campaign"}',
    true
)
ON CONFLICT (name) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    template_subject = EXCLUDED.template_subject,
    template_body = EXCLUDED.template_body;

-- Verify the insertion
SELECT * FROM notification_types WHERE name = 'org_end_of_day_deals';
