import express from 'express';
import callTracker from '../../telephony/services/transfers.js';
import unifiedConcurrencyManager from '../../telephony/services/UnifiedConcurrencyManager.js';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { requireMasterAdmin } from '../../../shared/middleware/auth.js';

dotenv.config();

const router = express.Router();

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

router.get('/live-campaign-stats', requireMasterAdmin, async (req, res) => {
    try {
        const allCalls = await callTracker.getActiveCalls();
        
        const organizationStats = new Map();
        let totalActiveCalls = 0;
        let totalInQueue = 0;
        
        for (const [callSid, call] of allCalls) {
            const orgId = call.organization_id;
            if (!orgId) continue;
            
            totalActiveCalls++;
            
            if (!organizationStats.has(orgId)) {
                organizationStats.set(orgId, {
                    organization_id: orgId,
                    organization_name: null,
                    active_calls: 0,
                    queue_depth: 0,
                    concurrency_used: 0,
                    concurrency_limit: 0,
                    call_states: {
                        ringing: 0,
                        in_progress: 0,
                        connecting: 0,
                        transferred: 0
                    },
                    calls: []
                });
            }
            
            const orgStats = organizationStats.get(orgId);
            orgStats.active_calls++;
            
            const callState = call.status || 'unknown';
            if (orgStats.call_states[callState] !== undefined) {
                orgStats.call_states[callState]++;
            }
            
            orgStats.calls.push({
                call_sid: callSid,
                phone_number: call.to || call.phoneNumber || 'Unknown',
                lead_name: call.leadName || 'Unknown',
                campaign_id: call.campaign_id || null,
                status: callState,
                started_at: call.startTime || call.created_at || new Date().toISOString(),
                duration_seconds: call.duration || 0
            });
        }
        
        const orgIds = Array.from(organizationStats.keys());
        if (orgIds.length > 0) {
            const { data: orgs } = await supabase
                .from('organizations')
                .select('id, name')
                .in('id', orgIds);
            
            if (orgs) {
                orgs.forEach(org => {
                    const stats = organizationStats.get(org.id);
                    if (stats) {
                        stats.organization_name = org.name;
                    }
                });
            }
        }
        
        const concurrencyStats = unifiedConcurrencyManager.getAllOrganizationStats();
        concurrencyStats.forEach(stats => {
            if (organizationStats.has(stats.organization_id)) {
                const orgStats = organizationStats.get(stats.organization_id);
                orgStats.concurrency_used = stats.currentConcurrency || 0;
                orgStats.concurrency_limit = stats.maxConcurrency || 0;
                orgStats.queue_depth = stats.queueSize || 0;
                totalInQueue += stats.queueSize || 0;
            }
        });
        
        const organizationsArray = Array.from(organizationStats.values()).sort((a, b) => 
            b.active_calls - a.active_calls
        );
        
        const globalStats = {
            total_active_calls: totalActiveCalls,
            total_organizations_with_calls: organizationStats.size,
            total_queue_depth: totalInQueue,
            system_health: totalActiveCalls < 1000 ? 'healthy' : (totalActiveCalls < 2000 ? 'warning' : 'critical'),
            timestamp: new Date().toISOString()
        };
        
        res.json({
            success: true,
            global_stats: globalStats,
            organizations: organizationsArray
        });
        
    } catch (error) {
        console.error('[Master Admin] Error fetching live campaign stats:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch live campaign statistics',
            message: error.message
        });
    }
});

export default router;
