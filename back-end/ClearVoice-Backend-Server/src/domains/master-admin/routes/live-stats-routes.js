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
        
        // allCalls is an array of call objects from Supabase, not a Map
        for (const call of allCalls) {
            const callSid = call.call_sid;
            const orgId = call.organization_id;
            if (!orgId) continue;
            
            totalActiveCalls++;
            
            if (!organizationStats.has(orgId)) {
                organizationStats.set(orgId, {
                    organization_id: orgId,
                    organization_name: null,
                    balance_cents: 0,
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
                    calls: [],
                    intent_identified: 0,
                    transfers_completed: 0,
                    connected_calls: 0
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
            // Fetch organization names and balances in parallel
            const [orgsResult, balancesResult] = await Promise.all([
                supabase
                    .from('organizations')
                    .select('id, name')
                    .in('id', orgIds),
                supabase
                    .from('organization_balances')
                    .select('organization_id, balance')
                    .in('organization_id', orgIds)
            ]);
            
            const orgs = orgsResult.data;
            const balances = balancesResult.data;
            
            // Create a balance lookup map
            const balanceMap = new Map();
            if (balances) {
                balances.forEach(b => {
                    // Convert dollars to cents for consistency
                    balanceMap.set(b.organization_id, Math.round((b.balance || 0) * 100));
                });
            }
            
            if (orgs) {
                orgs.forEach(org => {
                    const stats = organizationStats.get(org.id);
                    if (stats) {
                        stats.organization_name = org.name;
                        stats.balance_cents = balanceMap.get(org.id) || 0;
                    }
                });
            }
        }
        
        // Get queue and concurrency info from active campaigns
        const { data: activeCampaigns } = await supabase
            .from('outbound_campaigns')
            .select('id, organization_id, status')
            .eq('status', 'active');
        
        if (activeCampaigns && activeCampaigns.length > 0) {
            const campaignIds = activeCampaigns.map(c => c.id);
            
            // Get queue depth from leads table
            const { data: queueData } = await supabase
                .from('leads')
                .select('campaign_id, status')
                .in('campaign_id', campaignIds)
                .in('status', ['queued', 'pending']);
            
            if (queueData) {
                const queueByCampaign = queueData.reduce((acc, lead) => {
                    acc[lead.campaign_id] = (acc[lead.campaign_id] || 0) + 1;
                    return acc;
                }, {});
                
                // Map queue data to organizations
                activeCampaigns.forEach(campaign => {
                    const queueSize = queueByCampaign[campaign.id] || 0;
                    if (organizationStats.has(campaign.organization_id)) {
                        const orgStats = organizationStats.get(campaign.organization_id);
                        orgStats.queue_depth += queueSize;
                        totalInQueue += queueSize;
                    }
                });
            }
            
            // Get concurrency limits from organizations table
            const campaignOrgIds = [...new Set(activeCampaigns.map(c => c.organization_id))];
            const { data: orgData } = await supabase
                .from('organizations')
                .select('id, autodialer_max_concurrent_calls')
                .in('id', campaignOrgIds);
            
            if (orgData) {
                orgData.forEach(org => {
                    if (organizationStats.has(org.id)) {
                        const orgStats = organizationStats.get(org.id);
                        orgStats.concurrency_used = orgStats.active_calls;
                        orgStats.concurrency_limit = org.autodialer_max_concurrent_calls || 5;
                    }
                });
            }
        }
        
        // Get unique campaign IDs from the active calls themselves
        // This ensures we get metrics for campaigns that actually have active calls right now
        const activeCampaignsByOrg = new Map();
        for (const call of allCalls) {
            const orgId = call.organization_id;
            const campaignId = call.campaign_id;
            if (!orgId || !campaignId) continue;
            
            if (!activeCampaignsByOrg.has(orgId)) {
                activeCampaignsByOrg.set(orgId, new Set());
            }
            activeCampaignsByOrg.get(orgId).add(campaignId);
        }
        
        // Convert Sets to Arrays for the queries
        activeCampaignsByOrg.forEach((campaigns, orgId) => {
            activeCampaignsByOrg.set(orgId, Array.from(campaigns));
        });
        
        // Use individual count queries per org, filtered by campaign IDs from active calls
        const metricsOrgIds = Array.from(organizationStats.keys());
        
        if (metricsOrgIds.length > 0) {
            // Query metrics for each organization in parallel
            const metricsPromises = metricsOrgIds.map(async (orgId) => {
                const campaignIds = activeCampaignsByOrg.get(orgId) || [];
                
                // If no campaigns found for this org, skip counting
                if (campaignIds.length === 0) {
                    return {
                        orgId,
                        connected_calls: 0,
                        intent_identified: 0,
                        transfers_completed: 0
                    };
                }
                
                // Count connected calls (human answered) for these campaigns
                // Match Campaign Analytics logic: answered_by = 'human'
                const { count: connectedCount } = await supabase
                    .from('calls')
                    .select('*', { count: 'exact', head: true })
                    .eq('organization_id', orgId)
                    .in('campaign_id', campaignIds)
                    .eq('answered_by', 'human');
                
                // Count intent identified for these campaigns
                const { count: intentCount } = await supabase
                    .from('calls')
                    .select('*', { count: 'exact', head: true })
                    .eq('organization_id', orgId)
                    .in('campaign_id', campaignIds)
                    .eq('intent_identified', true);
                
                // Count completed transfers for these campaigns
                const { count: transferCount } = await supabase
                    .from('call_transfers')
                    .select('*', { count: 'exact', head: true })
                    .eq('organization_id', orgId)
                    .in('campaign_id', campaignIds)
                    .eq('transfer_status', 'completed');
                
                return {
                    orgId,
                    connected_calls: connectedCount || 0,
                    intent_identified: intentCount || 0,
                    transfers_completed: transferCount || 0
                };
            });
            
            const metricsResults = await Promise.all(metricsPromises);
            
            // Apply metrics to organization stats
            metricsResults.forEach(metrics => {
                const orgStats = organizationStats.get(metrics.orgId);
                if (orgStats) {
                    orgStats.connected_calls = metrics.connected_calls;
                    orgStats.intent_identified = metrics.intent_identified;
                    orgStats.transfers_completed = metrics.transfers_completed;
                }
            });
        }
        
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
