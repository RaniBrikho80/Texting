-- Migration: 054_patch_zoom_function_fix.sql
-- Description: Fix ambiguous column reference in get_active_zoom_channels function
-- Date: 2025-09-15
-- Author: System Migration

BEGIN;

-- Drop and recreate the function with proper column qualifiers
DROP FUNCTION IF EXISTS get_active_zoom_channels(UUID);

-- Function to get active Zoom channels for organization
CREATE OR REPLACE FUNCTION get_active_zoom_channels(p_organization_id UUID)
RETURNS TABLE (
    channel_id UUID,
    channel_name VARCHAR(255),
    channel_display_name VARCHAR(255),
    zoom_channel_id VARCHAR(255),
    is_default BOOLEAN,
    priority INTEGER,
    member_count INTEGER,
    available_members INTEGER
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        zc.id,
        zc.channel_name,
        zc.channel_display_name,
        zc.zoom_channel_id,
        zc.is_default_channel,
        zc.priority,
        COALESCE(member_stats.total_members, 0)::INTEGER,
        COALESCE(member_stats.available_members, 0)::INTEGER
    FROM zoom_channels zc
    LEFT JOIN (
        SELECT 
            zca.zoom_channel_id,
            COUNT(*) as total_members,
            COUNT(*) FILTER (WHERE zca.availability_status = 'available' AND zca.can_receive_transfers = true) as available_members
        FROM zoom_channel_availability zca
        WHERE zca.is_active = true
        GROUP BY zca.zoom_channel_id
    ) member_stats ON zc.id = member_stats.zoom_channel_id
    WHERE zc.organization_id = p_organization_id
    AND zc.is_active = true
    ORDER BY zc.priority DESC, zc.channel_name;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_active_zoom_channels(UUID) TO service_role, authenticated;

COMMIT;