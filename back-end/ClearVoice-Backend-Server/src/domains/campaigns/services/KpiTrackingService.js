import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
);

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

export class KpiTrackingService {
    
    static async evaluateKpiAchievement(callId, organizationId) {
        try {
            const { data: call, error: callError } = await supabaseServiceRole
                .from('calls')
                .select(`
                    id,
                    call_sid,
                    campaign_id,
                    campaign_agent_id,
                    transfer_status,
                    transfer_completed_at,
                    interest_expressed,
                    appointment_set,
                    sentiment_analysis,
                    call_connected,
                    call_outcome
                `)
                .eq('id', callId)
                .eq('organization_id', organizationId)
                .single();
            
            if (callError || !call) {
                console.error(`[KPI Tracking] Failed to fetch call ${callId}:`, callError);
                return { success: false, error: 'Call not found' };
            }

            if (!call.call_connected) {
                console.log(`[KPI Tracking] Call ${call.call_sid} was not connected (${call.call_outcome}) - marking kpi_achieved=false`);
                await supabaseServiceRole
                    .from('calls')
                    .update({ kpi_achieved: false })
                    .eq('id', callId)
                    .eq('organization_id', organizationId);
                
                return { 
                    success: true, 
                    kpiAchieved: false, 
                    reason: 'Call not connected to human',
                    outcome: call.call_outcome
                };
            }

            if (!call.campaign_agent_id) {
                console.log(`[KPI Tracking] Call ${call.call_sid} has no campaign_agent_id - skipping KPI evaluation`);
                return { 
                    success: true, 
                    kpiAchieved: null, 
                    reason: 'No campaign agent associated with call' 
                };
            }

            const { data: agent, error: agentError } = await supabaseServiceRole
                .from('campaign_agent_library')
                .select('id, name, success_kpi_type')
                .eq('id', call.campaign_agent_id)
                .eq('organization_id', organizationId)
                .single();
            
            if (agentError || !agent) {
                console.error(`[KPI Tracking] Failed to fetch agent ${call.campaign_agent_id}:`, agentError);
                return { success: false, error: 'Campaign agent not found' };
            }

            if (!agent.success_kpi_type) {
                console.log(`[KPI Tracking] Agent ${agent.name} has no success_kpi_type configured - defaulting to null`);
                return { 
                    success: true, 
                    kpiAchieved: null, 
                    reason: 'No KPI type configured for agent' 
                };
            }

            let kpiAchieved = false;
            let reason = '';

            switch (agent.success_kpi_type) {
                case 'transfers_completed':
                    kpiAchieved = call.transfer_status === 'completed' && !!call.transfer_completed_at;
                    reason = kpiAchieved 
                        ? `Transfer completed at ${call.transfer_completed_at}` 
                        : `Transfer status: ${call.transfer_status || 'not attempted'}`;
                    break;

                case 'interest_expressed':
                    kpiAchieved = call.interest_expressed === true;
                    reason = kpiAchieved 
                        ? 'Interest expressed during call' 
                        : 'No interest expressed';
                    break;

                case 'appointments_set':
                    kpiAchieved = call.appointment_set === true;
                    reason = kpiAchieved 
                        ? 'Appointment scheduled' 
                        : 'No appointment scheduled';
                    break;

                case 'information_captured':
                    kpiAchieved = !!(call.sentiment_analysis || call.interest_expressed || call.appointment_set);
                    reason = kpiAchieved 
                        ? 'Valuable information captured' 
                        : 'No meaningful information captured';
                    break;

                case 'positive_sentiment':
                    const sentiment = call.sentiment_analysis;
                    kpiAchieved = sentiment && (sentiment.overall === 'positive' || sentiment.score > 0.6);
                    reason = kpiAchieved 
                        ? `Positive sentiment detected (${sentiment?.overall || sentiment?.score})` 
                        : `Sentiment: ${sentiment?.overall || 'unknown'}`;
                    break;

                default:
                    console.warn(`[KPI Tracking] Unknown success_kpi_type: ${agent.success_kpi_type}`);
                    return { 
                        success: true, 
                        kpiAchieved: null, 
                        reason: `Unknown KPI type: ${agent.success_kpi_type}` 
                    };
            }

            console.log(`[KPI Tracking] Call ${call.call_sid} evaluated:`, {
                agent: agent.name,
                kpiType: agent.success_kpi_type,
                kpiAchieved,
                reason
            });

            await supabaseServiceRole
                .from('calls')
                .update({ kpi_achieved: kpiAchieved })
                .eq('id', callId)
                .eq('organization_id', organizationId);

            return {
                success: true,
                kpiAchieved,
                kpiType: agent.success_kpi_type,
                agentName: agent.name,
                reason
            };

        } catch (error) {
            console.error(`[KPI Tracking] Error evaluating KPI for call ${callId}:`, error);
            return { success: false, error: error.message };
        }
    }

    static async calculateAgentPerformance(campaignAgentId, organizationId) {
        try {
            const { data: calls, error } = await supabaseServiceRole
                .from('calls')
                .select('id, call_connected, kpi_achieved, campaign_id')
                .eq('campaign_agent_id', campaignAgentId)
                .eq('organization_id', organizationId);
            
            if (error) {
                console.error(`[KPI Tracking] Failed to fetch calls for agent ${campaignAgentId}:`, error);
                return null;
            }

            const totalCalls = calls.length;
            const connectedCalls = calls.filter(c => c.call_connected).length;
            const kpiAchievedCalls = calls.filter(c => c.kpi_achieved === true).length;

            const successRate = connectedCalls > 0 
                ? ((kpiAchievedCalls / connectedCalls) * 100).toFixed(1)
                : 0;

            const metrics = {
                total_calls: totalCalls,
                connected_calls: connectedCalls,
                kpi_achieved_calls: kpiAchievedCalls,
                success_rate: parseFloat(successRate),
                connection_rate: totalCalls > 0 ? ((connectedCalls / totalCalls) * 100).toFixed(1) : 0
            };

            console.log(`[KPI Tracking] Agent ${campaignAgentId} performance:`, metrics);

            await supabaseServiceRole
                .from('campaign_agent_library')
                .update({ 
                    performance_metrics: metrics,
                    usage_count: totalCalls
                })
                .eq('id', campaignAgentId)
                .eq('organization_id', organizationId);

            return metrics;

        } catch (error) {
            console.error(`[KPI Tracking] Error calculating agent performance:`, error);
            return null;
        }
    }

    static async bulkRecalculatePerformance(organizationId, campaignAgentIds = null) {
        try {
            let query = supabaseServiceRole
                .from('campaign_agent_library')
                .select('id, organization_id')
                .eq('organization_id', organizationId);
            
            if (campaignAgentIds && campaignAgentIds.length > 0) {
                query = query.in('id', campaignAgentIds);
            }

            const { data: agents, error } = await query;

            if (error) {
                console.error(`[KPI Tracking] Failed to fetch agents:`, error);
                return { success: false, error: error.message };
            }

            const results = [];
            for (const agent of agents) {
                const metrics = await this.calculateAgentPerformance(agent.id, agent.organization_id);
                results.push({ agentId: agent.id, metrics });
            }

            console.log(`[KPI Tracking] Bulk recalculation complete: ${results.length} agents updated`);

            return {
                success: true,
                agentsUpdated: results.length,
                results
            };

        } catch (error) {
            console.error(`[KPI Tracking] Error in bulk recalculation:`, error);
            return { success: false, error: error.message };
        }
    }
}

export default KpiTrackingService;
