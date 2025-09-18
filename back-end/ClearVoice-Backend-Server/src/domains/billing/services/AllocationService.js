import { createClient } from '@supabase/supabase-js';

/**
 * Allocation Service - Manages campaign allocation tracking and validation
 * Handles lead allocation, usage tracking, and cost calculations
 */
class AllocationService {
    constructor(supabase = null) {
        // Initialize Supabase client if not provided
        if (!supabase) {
            // Validate required environment variables
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
            }
            
            this.supabase = createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } else {
            this.supabase = supabase;
        }
    }

    /**
     * Validate campaign allocation before creating/updating a campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID (optional for new campaigns)
     * @param {number} leadCount - Number of leads to allocate
     * @param {string} allocationType - 'included', 'additional', or 'reblast'
     * @returns {Promise<Object>} Validation result
     */
    async validateCampaignAllocation(organizationId, campaignId, leadCount, allocationType = 'included') {
        try {
            const { data, error } = await this.supabase
                .rpc('validate_campaign_allocation', {
                    p_organization_id: organizationId,
                    p_campaign_id: campaignId,
                    p_lead_count: leadCount,
                    p_allocation_type: allocationType
                });

            if (error) {
                throw new Error(`Failed to validate allocation: ${error.message}`);
            }

            const result = data[0]; // RPC returns array
            return {
                allowed: result.allowed,
                reason: result.reason,
                additionalCost: parseFloat(result.additional_cost || 0),
                requiresPayment: result.requires_payment,
                allocationType: result.allowed ? allocationType : null
            };
        } catch (error) {
            console.error('Error validating campaign allocation:', error);
            throw error;
        }
    }

    /**
     * Allocate leads to a campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @param {number} leadCount - Number of leads to allocate
     * @param {string} allocationType - 'included', 'additional', or 'reblast'
     * @returns {Promise<Object>} Allocation result
     */
    async allocateCampaignLeads(organizationId, campaignId, leadCount, allocationType = 'included') {
        try {
            // First validate the allocation
            const validation = await this.validateCampaignAllocation(organizationId, campaignId, leadCount, allocationType);
            
            if (!validation.allowed) {
                throw new Error(validation.reason);
            }

            // Get current subscription and period
            const subscription = await this._getCurrentSubscription(organizationId);
            const currentPeriod = await this._getCurrentPeriod(subscription.id);
            const plan = await this._getPlan(subscription.subscription_plan_id);

            // Determine cost per lead based on allocation type
            let costPerLead = 0;
            if (allocationType === 'additional') {
                costPerLead = plan.additional_lead_price;
            } else if (allocationType === 'reblast') {
                costPerLead = plan.reblast_lead_price;
            }

            // Check if allocation already exists for this campaign and type
            const { data: existingAllocation, error: checkError } = await this.supabase
                .from('campaign_allocations')
                .select('*')
                .eq('subscription_period_id', currentPeriod.id)
                .eq('campaign_id', campaignId)
                .eq('allocation_type', allocationType)
                .single();

            let allocation;
            
            if (existingAllocation) {
                // Update existing allocation
                const { data, error } = await this.supabase
                    .from('campaign_allocations')
                    .update({
                        allocated_leads: existingAllocation.allocated_leads + leadCount,
                        total_cost: existingAllocation.total_cost + (leadCount * costPerLead)
                    })
                    .eq('id', existingAllocation.id)
                    .select()
                    .single();

                if (error) {
                    throw new Error(`Failed to update allocation: ${error.message}`);
                }
                allocation = data;
            } else {
                // Create new allocation
                const { data, error } = await this.supabase
                    .from('campaign_allocations')
                    .insert({
                        subscription_period_id: currentPeriod.id,
                        campaign_id: campaignId,
                        allocated_leads: leadCount,
                        cost_per_lead: costPerLead,
                        allocation_type: allocationType,
                        total_cost: leadCount * costPerLead
                    })
                    .select()
                    .single();

                if (error) {
                    throw new Error(`Failed to create allocation: ${error.message}`);
                }
                allocation = data;
            }

            // Record usage if there's a cost
            if (allocation.total_cost > 0) {
                await this._recordUsage(
                    currentPeriod.id,
                    allocationType === 'reblast' ? 'reblast_leads' : 'additional_leads',
                    leadCount,
                    costPerLead,
                    `${allocationType} leads for campaign ${campaignId}`,
                    'campaign',
                    campaignId
                );
            }

            console.log(`Allocated ${leadCount} ${allocationType} leads to campaign ${campaignId}`);
            return {
                allocation,
                requiresAdditionalPayment: allocation.total_cost > 0,
                additionalCost: allocation.total_cost,
                validation
            };
        } catch (error) {
            console.error('Error allocating campaign leads:', error);
            throw error;
        }
    }

    /**
     * Update lead usage for a campaign allocation
     * @param {string} campaignId - Campaign ID
     * @param {number} leadsUsed - Number of leads used
     * @param {string} allocationType - Allocation type
     * @returns {Promise<Object>} Updated allocation
     */
    async updateLeadUsage(campaignId, leadsUsed, allocationType = 'included') {
        try {
            // Get the allocation
            const { data: allocation, error: fetchError } = await this.supabase
                .from('campaign_allocations')
                .select(`
                    *,
                    subscription_period:subscription_periods(*)
                `)
                .eq('campaign_id', campaignId)
                .eq('allocation_type', allocationType)
                .single();

            if (fetchError) {
                throw new Error(`Failed to get allocation: ${fetchError.message}`);
            }

            // Update used leads
            const { data, error } = await this.supabase
                .from('campaign_allocations')
                .update({
                    used_leads: Math.min(leadsUsed, allocation.allocated_leads)
                })
                .eq('id', allocation.id)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to update lead usage: ${error.message}`);
            }

            console.log(`Updated lead usage for campaign ${campaignId}: ${leadsUsed} leads used`);
            return data;
        } catch (error) {
            console.error('Error updating lead usage:', error);
            throw error;
        }
    }

    /**
     * Get campaign allocations for a specific period
     * @param {string} organizationId - Organization ID
     * @param {string} periodId - Optional period ID (defaults to current)
     * @returns {Promise<Array>} Campaign allocations
     */
    async getCampaignAllocations(organizationId, periodId = null) {
        try {
            let targetPeriodId = periodId;
            
            if (!targetPeriodId) {
                const subscription = await this._getCurrentSubscription(organizationId);
                const currentPeriod = await this._getCurrentPeriod(subscription.id);
                targetPeriodId = currentPeriod.id;
            }

            const { data, error } = await this.supabase
                .from('campaign_allocations')
                .select(`
                    *,
                    campaign:campaigns(id, name, status),
                    subscription_period:subscription_periods(*)
                `)
                .eq('subscription_period_id', targetPeriodId)
                .order('created_at', { ascending: false });

            if (error) {
                throw new Error(`Failed to get campaign allocations: ${error.message}`);
            }

            return data;
        } catch (error) {
            console.error('Error getting campaign allocations:', error);
            throw error;
        }
    }

    /**
     * Process reblast request for a campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @param {number} leadCount - Number of leads to reblast
     * @returns {Promise<Object>} Reblast allocation
     */
    async processReblastRequest(organizationId, campaignId, leadCount) {
        try {
            // Validate that the campaign exists and has previous allocations
            const existingAllocations = await this.supabase
                .from('campaign_allocations')
                .select('*')
                .eq('campaign_id', campaignId)
                .in('allocation_type', ['included', 'additional']);

            if (!existingAllocations.data || existingAllocations.data.length === 0) {
                throw new Error('Cannot reblast campaign without existing allocations');
            }

            // Allocate reblast leads
            return await this.allocateCampaignLeads(organizationId, campaignId, leadCount, 'reblast');
        } catch (error) {
            console.error('Error processing reblast request:', error);
            throw error;
        }
    }

    /**
     * Get allocation summary for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Allocation summary
     */
    async getAllocationSummary(organizationId) {
        try {
            const subscription = await this._getCurrentSubscription(organizationId);
            const currentPeriod = await this._getCurrentPeriod(subscription.id);
            
            // Get all allocations for current period
            const allocations = await this.getCampaignAllocations(organizationId);
            
            // Calculate totals by allocation type
            const summary = {
                period: currentPeriod,
                totals: {
                    included: {
                        allocated: 0,
                        used: 0,
                        cost: 0
                    },
                    additional: {
                        allocated: 0,
                        used: 0,
                        cost: 0
                    },
                    reblast: {
                        allocated: 0,
                        used: 0,
                        cost: 0
                    }
                },
                campaigns: allocations.length,
                total_cost: 0
            };

            allocations.forEach(allocation => {
                const type = allocation.allocation_type;
                summary.totals[type].allocated += allocation.allocated_leads;
                summary.totals[type].used += allocation.used_leads;
                summary.totals[type].cost += parseFloat(allocation.total_cost);
                summary.total_cost += parseFloat(allocation.total_cost);
            });

            return summary;
        } catch (error) {
            console.error('Error getting allocation summary:', error);
            throw error;
        }
    }

    /**
     * Rollover unused allocations for annual plans
     * @param {string} subscriptionPeriodId - Subscription period ID
     * @returns {Promise<Object>} Rollover result
     */
    async rolloverUnusedAllocations(subscriptionPeriodId) {
        try {
            // Get period details
            const { data: period, error: periodError } = await this.supabase
                .from('subscription_periods')
                .select(`
                    *,
                    organization_subscription:organization_subscriptions(*)
                `)
                .eq('id', subscriptionPeriodId)
                .single();

            if (periodError) {
                throw new Error(`Failed to get period: ${periodError.message}`);
            }

            // Only process rollover for annual plans
            if (period.organization_subscription.billing_cycle !== 'annual') {
                return { rollover_campaigns: 0, rollover_leads: 0 };
            }

            const unusedCampaigns = Math.max(0, period.allocated_campaigns - period.used_campaigns);
            const unusedLeads = Math.max(0, period.allocated_leads - period.used_leads);

            // Limit rollover amounts (max 12 months for campaigns)
            const rolloverCampaigns = Math.min(unusedCampaigns, 12);
            const rolloverLeads = unusedLeads;

            console.log(`Rolling over ${rolloverCampaigns} campaigns and ${rolloverLeads} leads for period ${subscriptionPeriodId}`);
            
            return {
                rollover_campaigns: rolloverCampaigns,
                rollover_leads: rolloverLeads,
                original_unused_campaigns: unusedCampaigns,
                original_unused_leads: unusedLeads
            };
        } catch (error) {
            console.error('Error processing rollover:', error);
            throw error;
        }
    }

    // Private helper methods

    async _getCurrentSubscription(organizationId) {
        const { data, error } = await this.supabase
            .from('organization_subscriptions')
            .select('*')
            .eq('organization_id', organizationId)
            .eq('status', 'active')
            .single();

        if (error) {
            throw new Error(`Failed to get subscription: ${error.message}`);
        }
        return data;
    }

    async _getCurrentPeriod(subscriptionId) {
        const { data, error } = await this.supabase
            .from('subscription_periods')
            .select('*')
            .eq('organization_subscription_id', subscriptionId)
            .eq('status', 'active')
            .gte('period_end', new Date().toISOString())
            .order('period_start', { ascending: false })
            .limit(1)
            .single();

        if (error) {
            throw new Error(`Failed to get current period: ${error.message}`);
        }
        return data;
    }

    async _getPlan(planId) {
        const { data, error } = await this.supabase
            .from('subscription_plans')
            .select('*')
            .eq('id', planId)
            .single();

        if (error) {
            throw new Error(`Failed to get plan: ${error.message}`);
        }
        return data;
    }

    async _recordUsage(periodId, usageType, quantity, unitCost, description, referenceType = null, referenceId = null) {
        const { data, error } = await this.supabase
            .rpc('record_subscription_usage', {
                p_subscription_period_id: periodId,
                p_usage_type: usageType,
                p_quantity: quantity,
                p_unit_cost: unitCost,
                p_description: description,
                p_reference_type: referenceType,
                p_reference_id: referenceId
            });

        if (error) {
            throw new Error(`Failed to record usage: ${error.message}`);
        }
        return data;
    }
}

export default AllocationService;