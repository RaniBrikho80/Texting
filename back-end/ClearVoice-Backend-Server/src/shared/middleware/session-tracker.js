/**
 * Session Tracking Middleware
 * Tracks user activity to properly count online users
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

// Clean up inactive sessions periodically
async function cleanupInactiveSessions() {
    try {
        const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        
        const { error } = await supabase
            .from('user_sessions')
            .update({ is_active: false })
            .eq('is_active', true)
            .lt('last_activity', thirtyMinutesAgo);
            
        if (error) {
            console.error('[SessionTracker] Error cleaning up inactive sessions:', error);
        }
    } catch (error) {
        console.error('[SessionTracker] Cleanup error:', error);
    }
}

// Run cleanup every 5 minutes
setInterval(cleanupInactiveSessions, 5 * 60 * 1000);

/**
 * Middleware to track user sessions
 * Records user activity for online user counting
 */
export async function trackUserSession(req, res, next) {
    // Skip if no user is authenticated
    if (!req.user || !req.user.id) {
        return next();
    }
    
    // Skip for certain endpoints to avoid excessive updates
    const skipPaths = ['/health', '/metrics', '/favicon.ico'];
    if (skipPaths.some(path => req.path.includes(path))) {
        return next();
    }
    
    try {
        const userId = req.user.id;
        const userEmail = req.user.email;
        const organizationId = req.headers['x-organization-id'] || req.user.organization_id;
        
        // Skip if no organization ID
        if (!organizationId) {
            return next();
        }
        
        const sessionData = {
            user_id: userId,
            user_email: userEmail,
            organization_id: organizationId,
            last_activity: new Date().toISOString(),
            ip_address: req.ip || req.connection.remoteAddress,
            user_agent: req.headers['user-agent'],
            is_active: true,
            updated_at: new Date().toISOString()
        };
        
        // First, try to update existing session
        const { data: existingSession, error: fetchError } = await supabase
            .from('user_sessions')
            .select('id')
            .eq('user_id', userId)
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .single();
            
        if (existingSession) {
            // Update existing session
            const { error: updateError } = await supabase
                .from('user_sessions')
                .update({
                    last_activity: sessionData.last_activity,
                    ip_address: sessionData.ip_address,
                    user_agent: sessionData.user_agent,
                    updated_at: sessionData.updated_at
                })
                .eq('id', existingSession.id);
                
            if (updateError) {
                console.error('[SessionTracker] Error updating session:', updateError);
            }
        } else {
            // Create new session
            const { error: insertError } = await supabase
                .from('user_sessions')
                .insert([sessionData]);
                
            if (insertError) {
                // Ignore duplicate key errors
                if (!insertError.message?.includes('duplicate')) {
                    console.error('[SessionTracker] Error creating session:', insertError);
                }
            }
        }
        
    } catch (error) {
        // Don't block the request if session tracking fails
        console.error('[SessionTracker] Unexpected error:', error);
    }
    
    next();
}

/**
 * Get online users count for an organization
 * @param {string} organizationId 
 * @returns {Promise<number>}
 */
export async function getOnlineUsersCount(organizationId) {
    try {
        const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        
        const { data, error } = await supabase
            .from('user_sessions')
            .select('user_id')
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .gte('last_activity', thirtyMinutesAgo);
            
        if (error) {
            console.error('[SessionTracker] Error fetching online users:', error);
            return 0;
        }
        
        // Return unique user count
        const uniqueUsers = new Set(data.map(session => session.user_id));
        return uniqueUsers.size;
        
    } catch (error) {
        console.error('[SessionTracker] Error counting online users:', error);
        return 0;
    }
}