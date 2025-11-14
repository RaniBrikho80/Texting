import { createClient } from '@supabase/supabase-js';
import CallTranscriptService from './CallTranscriptService.js';

class OrganizationalAnalyticsService {
    constructor() {
        try {
            this.supabase = createClient(
                process.env.SUPABASE_URL || 'https://dummy.supabase.co',
                process.env.SUPABASE_SERVICE_ROLE_KEY || 'dummy-key',
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } catch (error) {
            console.warn('OrganizationalAnalyticsService: Failed to create Supabase client:', error.message);
            this.supabase = null;
        }
        this.transcriptService = new CallTranscriptService();
    }

    /**
     * Fetch all records from Supabase, bypassing the 1000 record limit
     * Uses pagination with .range() to fetch records in batches
     * @param {Object} query - Supabase query builder
     * @param {number} batchSize - Number of records to fetch per batch (default: 1000)
     * @returns {Array} All matching records
     */
    async fetchAllRecords(query, batchSize = 1000) {
        const allRecords = [];
        let rangeStart = 0;
        let hasMore = true;

        while (hasMore) {
            const rangeEnd = rangeStart + batchSize - 1;
            
            const { data, error } = await query.range(rangeStart, rangeEnd);
            
            if (error) {
                throw error;
            }
            
            if (data && data.length > 0) {
                allRecords.push(...data);
                console.log(`[fetchAllRecords] Fetched ${data.length} records (${rangeStart}-${rangeEnd}), total so far: ${allRecords.length}`);
            }
            
            if (!data || data.length < batchSize) {
                hasMore = false;
            } else {
                rangeStart += batchSize;
            }
        }

        console.log(`[fetchAllRecords] Completed. Total records fetched: ${allRecords.length}`);
        return allRecords;
    }

    /**
     * Main dashboard data aggregation for organizational analytics
     * @param {string} organizationId - Organization UUID
     * @param {string} range - Time range (7days, 30days, 3months, 1year)
     * @returns {Object} Comprehensive organizational analytics
     */
    async getOrganizationAnalyticsDashboard(organizationId, range = '7days') {
        try {
            console.log(`[OrganizationalAnalytics] Starting dashboard generation for org ${organizationId}, range: ${range}`);
            const dateRange = this.parseDateRange(range);
            console.log(`[OrganizationalAnalytics] Date range parsed:`, dateRange);
            
            // Execute each analytics section with individual error handling
            const results = {};
            
            try {
                console.log(`[OrganizationalAnalytics] Fetching call analytics...`);
                results.callAnalytics = await this.getCallAnalytics(organizationId, dateRange);
                console.log(`[OrganizationalAnalytics] Call analytics completed`);
            } catch (error) {
                console.error(`[OrganizationalAnalytics] Error in call analytics:`, error);
                results.callAnalytics = this.getEmptyCallAnalytics();
            }
            
            try {
                console.log(`[OrganizationalAnalytics] Fetching campaign performance...`);
                results.campaignPerformance = await this.getCampaignPerformance(organizationId, dateRange);
                console.log(`[OrganizationalAnalytics] Campaign performance completed`);
            } catch (error) {
                console.error(`[OrganizationalAnalytics] Error in campaign performance:`, error);
                results.campaignPerformance = [];
            }
            
            try {
                console.log(`[OrganizationalAnalytics] Fetching agent efficiency...`);
                results.agentEfficiency = await this.getAgentEfficiency(organizationId, dateRange);
                console.log(`[OrganizationalAnalytics] Agent efficiency completed`);
            } catch (error) {
                console.error(`[OrganizationalAnalytics] Error in agent efficiency:`, error);
                results.agentEfficiency = [];
            }
            
            try {
                console.log(`[OrganizationalAnalytics] Fetching DID utilization...`);
                results.didUtilization = await this.getDIDUtilization(organizationId, dateRange);
                console.log(`[OrganizationalAnalytics] DID utilization completed`);
            } catch (error) {
                console.error(`[OrganizationalAnalytics] Error in DID utilization:`, error);
                results.didUtilization = [];
            }
            
            try {
                console.log(`[OrganizationalAnalytics] Fetching business impact...`);
                results.businessImpact = await this.getBusinessImpact(organizationId, dateRange);
                console.log(`[OrganizationalAnalytics] Business impact completed`);
            } catch (error) {
                console.error(`[OrganizationalAnalytics] Error in business impact:`, error);
                results.businessImpact = this.getEmptyBusinessImpact();
            }
            
            try {
                console.log(`[OrganizationalAnalytics] Fetching cost analysis...`);
                results.costAnalysis = await this.getCostAnalysis(organizationId, dateRange);
                console.log(`[OrganizationalAnalytics] Cost analysis completed`);
            } catch (error) {
                console.error(`[OrganizationalAnalytics] Error in cost analysis:`, error);
                results.costAnalysis = this.getEmptyCostAnalysis();
            }
            
            try {
                console.log(`[OrganizationalAnalytics] Fetching account health...`);
                results.accountHealth = await this.getAccountHealth(organizationId);
                console.log(`[OrganizationalAnalytics] Account health completed`);
            } catch (error) {
                console.error(`[OrganizationalAnalytics] Error in account health:`, error);
                results.accountHealth = this.getEmptyAccountHealth();
            }
            
            try {
                console.log(`[OrganizationalAnalytics] Fetching transcript analytics...`);
                results.transcriptAnalytics = await this.getTranscriptAnalytics(organizationId, dateRange);
                console.log(`[OrganizationalAnalytics] Transcript analytics completed`);
            } catch (error) {
                console.error(`[OrganizationalAnalytics] Error in transcript analytics:`, error);
                results.transcriptAnalytics = this.getEmptyTranscriptAnalytics();
            }

            console.log(`[OrganizationalAnalytics] Generating overview metrics...`);
            const overview = this.generateOverviewMetrics(results.callAnalytics, results.campaignPerformance, results.businessImpact);
            
            console.log(`[OrganizationalAnalytics] Generating recommendations...`);
            const recommendations = await this.generateRecommendations(organizationId, {
                callAnalytics: results.callAnalytics,
                campaignPerformance: results.campaignPerformance,
                agentEfficiency: results.agentEfficiency,
                accountHealth: results.accountHealth
            });

            const finalResult = {
                overview: overview,
                call_analytics: results.callAnalytics,
                campaign_performance: results.campaignPerformance,
                agent_efficiency: results.agentEfficiency,
                did_utilization: results.didUtilization,
                business_impact: results.businessImpact,
                cost_analysis: results.costAnalysis,
                account_health: results.accountHealth,
                transcript_analytics: results.transcriptAnalytics,
                recommendations: recommendations,
                generated_at: new Date().toISOString(),
                range: range
            };
            
            console.log(`[OrganizationalAnalytics] Dashboard generation completed successfully for org ${organizationId}`);
            return finalResult;
        } catch (error) {
            console.error(`[OrganizationalAnalytics] Critical error in dashboard generation:`, {
                error: error.message,
                stack: error.stack,
                organizationId,
                range
            });
            throw error;
        }
    }

    /**
     * Comprehensive call analytics
     */
    async getCallAnalytics(organizationId, dateRange) {
        const query = this.supabase
            .from('calls')
            .select(`
                id, call_sid, duration, status, created_at, ended_at,
                answered_by, transfer_status, campaign_id, disposition,
                to_number, ultravox_call_id, transfer_notes,
                campaign_success, campaign_confidence
            `)
            .eq('organization_id', organizationId)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end)
            .order('created_at', { ascending: false });

        const calls = await this.fetchAllRecords(query);

        return this.analyzeCallData(calls);
    }

    /**
     * Detailed call data analysis
     */
    analyzeCallData(calls) {
        const totalCalls = calls.length;
        const answeredCalls = calls.filter(c => c.answered_by && c.answered_by !== 'machine');
        // FIXED: Consider calls successful if they completed, regardless of duration
        // This includes AMD-detected calls, no-answers, and completed conversations
        const successfulCalls = calls.filter(c => c.status === 'completed');
        const transferredCalls = calls.filter(c => c.transfer_status === 'completed');
        const campaignCalls = calls.filter(c => c.campaign_id);
        
        // Time-based analysis
        const callsByHour = this.groupCallsByHour(calls);
        const callsByDay = this.groupCallsByDay(calls);
        const callsByWeek = this.groupCallsByWeek(calls);

        // Duration analysis
        const durations = calls.filter(c => c.duration > 0).map(c => c.duration);
        const avgDuration = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
        const medianDuration = this.calculateMedian(durations);

        // Success rate analysis
        const answerRate = totalCalls > 0 ? (answeredCalls.length / totalCalls) * 100 : 0;
        const successRate = answeredCalls.length > 0 ? (successfulCalls.length / answeredCalls.length) * 100 : 0;
        const transferRate = successfulCalls.length > 0 ? (transferredCalls.length / successfulCalls.length) * 100 : 0;

        // Call disposition analysis
        const dispositions = this.analyzeDispositions(calls);

        return {
            summary: {
                total_calls: totalCalls,
                answered_calls: answeredCalls.length,
                successful_calls: successfulCalls.length,
                transferred_calls: transferredCalls.length,
                campaign_calls: campaignCalls.length,
                answer_rate: Math.round(answerRate * 10) / 10,
                success_rate: Math.round(successRate * 10) / 10,
                transfer_rate: Math.round(transferRate * 10) / 10
            },
            timing: {
                avg_duration_seconds: Math.round(avgDuration),
                median_duration_seconds: Math.round(medianDuration),
                calls_by_hour: callsByHour,
                calls_by_day: callsByDay,
                calls_by_week: callsByWeek,
                peak_hours: this.identifyPeakHours(callsByHour)
            },
            quality: {
                dispositions: dispositions,
                avg_campaign_confidence: this.calculateAvgCampaignConfidence(calls),
                quality_score: this.calculateQualityScore(successRate, transferRate, avgDuration)
            },
            trends: {
                daily_trend: this.calculateTrend(callsByDay),
                success_rate_trend: this.calculateSuccessRateTrend(calls),
                duration_trend: this.calculateDurationTrend(calls)
            }
        };
    }

    /**
     * Campaign performance analysis
     */
    async getCampaignPerformance(organizationId, dateRange) {
        const { data: campaigns, error: campaignError } = await this.supabase
            .from('campaigns')
            .select('*')
            .eq('organization_id', organizationId);

        if (campaignError) throw campaignError;

        const query = this.supabase
            .from('calls')
            .select(`
                campaign_id, status, duration, created_at, 
                campaign_success, campaign_confidence, disposition,
                lead_id
            `)
            .eq('organization_id', organizationId)
            .not('campaign_id', 'is', null)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end);

        const campaignCalls = await this.fetchAllRecords(query);

        return this.analyzeCampaignData(campaigns, campaignCalls);
    }

    /**
     * Campaign data analysis
     */
    analyzeCampaignData(campaigns, calls) {
        return campaigns.map(campaign => {
            const campaignCalls = calls.filter(c => c.campaign_id === campaign.id);
            const successfulCalls = campaignCalls.filter(c => c.campaign_success === true);
            const totalLeads = new Set(campaignCalls.map(c => c.lead_id).filter(Boolean)).size;

            const avgConfidence = campaignCalls.length > 0 
                ? campaignCalls.reduce((sum, c) => sum + (c.campaign_confidence || 0), 0) / campaignCalls.length
                : 0;

            const avgDuration = campaignCalls.length > 0
                ? campaignCalls.reduce((sum, c) => sum + (c.duration || 0), 0) / campaignCalls.length
                : 0;

            const successRate = campaignCalls.length > 0 
                ? (successfulCalls.length / campaignCalls.length) * 100 
                : 0;

            const costPerCall = this.calculateCampaignCostPerCall(campaign, campaignCalls.length);

            return {
                id: campaign.id,
                name: campaign.name,
                status: campaign.status,
                description: campaign.description,
                created_at: campaign.created_at,
                performance: {
                    total_calls: campaignCalls.length,
                    successful_calls: successfulCalls.length,
                    leads_contacted: totalLeads,
                    success_rate: Math.round(successRate * 10) / 10,
                    avg_confidence: Math.round(avgConfidence * 10) / 10,
                    avg_duration: Math.round(avgDuration),
                    cost_per_call: costPerCall
                },
                trending: this.calculateCampaignTrend(campaignCalls),
                efficiency_score: this.calculateCampaignEfficiency(successRate, avgConfidence, avgDuration)
            };
        });
    }

    /**
     * AI Agent efficiency analysis
     */
    async getAgentEfficiency(organizationId, dateRange) {
        const { data: agents, error: agentError } = await this.supabase
            .from('legacy_ai_agents')
            .select('*')
            .eq('organization_id', organizationId);

        if (agentError) throw agentError;

        const query = this.supabase
            .from('calls')
            .select(`
                answered_by, status, duration, created_at, transfer_status,
                disposition, ultravox_call_id, to_number
            `)
            .eq('organization_id', organizationId)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end);

        const agentCalls = await this.fetchAllRecords(query);

        return this.analyzeAgentEfficiency(agents, agentCalls);
    }

    /**
     * Agent efficiency analysis
     */
    analyzeAgentEfficiency(agents, calls) {
        return agents.map(agent => {
            // Match calls to agent by phone number or agent configuration
            const agentCalls = calls.filter(call => 
                this.isCallHandledByAgent(call, agent)
            );

            const successfulCalls = agentCalls.filter(c => 
                c.status === 'completed' && c.duration > 30
            );
            const transferredCalls = agentCalls.filter(c => 
                c.transfer_status === 'completed'
            );

            const avgDuration = agentCalls.length > 0
                ? agentCalls.reduce((sum, c) => sum + (c.duration || 0), 0) / agentCalls.length
                : 0;

            const successRate = agentCalls.length > 0
                ? (successfulCalls.length / agentCalls.length) * 100
                : 0;

            const transferRate = successfulCalls.length > 0
                ? (transferredCalls.length / successfulCalls.length) * 100
                : 0;

            return {
                agent_id: agent.agent_id,
                agent_name: agent.agent_name,
                agent_type: agent.agent_type,
                phone_number: agent.phone_number,
                performance: {
                    total_calls: agentCalls.length,
                    successful_calls: successfulCalls.length,
                    transferred_calls: transferredCalls.length,
                    success_rate: Math.round(successRate * 10) / 10,
                    transfer_rate: Math.round(transferRate * 10) / 10,
                    avg_duration: Math.round(avgDuration),
                    calls_per_day: this.calculateCallsPerDay(agentCalls)
                },
                efficiency_score: this.calculateAgentEfficiencyScore(successRate, transferRate, avgDuration),
                utilization: this.calculateAgentUtilization(agentCalls, dateRange),
                areas_for_improvement: this.identifyImprovementAreas(agentCalls, successRate, transferRate)
            };
        });
    }

    /**
     * DID (Phone Number) utilization analysis
     */
    async getDIDUtilization(organizationId, dateRange) {
        const { data: phoneNumbers, error: phoneError } = await this.supabase
            .from('phone_numbers')
            .select('*')
            .eq('organization_id', organizationId);

        if (phoneError) throw phoneError;

        const { data: callsByNumber, error: callError } = await this.supabase
            .from('calls')
            .select('to_number, status, duration, created_at')
            .eq('organization_id', organizationId)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end);

        if (callError) throw callError;

        return this.analyzeDIDUtilization(phoneNumbers, callsByNumber);
    }

    /**
     * DID utilization analysis
     */
    analyzeDIDUtilization(phoneNumbers, calls) {
        return phoneNumbers.map(phoneNumber => {
            const numberCalls = calls.filter(call => call.to_number === phoneNumber.phone_number);
            const successfulCalls = numberCalls.filter(call => call.status === 'completed' && call.duration > 30);
            
            const totalDuration = numberCalls.reduce((sum, call) => sum + (call.duration || 0), 0);
            const avgDuration = numberCalls.length > 0 ? totalDuration / numberCalls.length : 0;
            const successRate = numberCalls.length > 0 ? (successfulCalls.length / numberCalls.length) * 100 : 0;

            return {
                phone_number: phoneNumber.phone_number,
                friendly_name: phoneNumber.friendly_name,
                area_code: phoneNumber.phone_number?.substring(2, 5),
                performance: {
                    total_calls: numberCalls.length,
                    successful_calls: successfulCalls.length,
                    success_rate: Math.round(successRate * 10) / 10,
                    total_duration: totalDuration,
                    avg_duration: Math.round(avgDuration),
                    calls_per_day: this.calculateCallsPerDay(numberCalls)
                },
                utilization_score: this.calculateDIDUtilization(numberCalls.length, successRate),
                cost_efficiency: this.calculateDIDCostEfficiency(phoneNumber, numberCalls.length, totalDuration)
            };
        });
    }

    /**
     * Business impact analysis
     */
    async getBusinessImpact(organizationId, dateRange) {
        const [dealsData, leadsData, voicemailData] = await Promise.all([
            this.supabase
                .from('potential_deals')
                .select('*')
                .eq('organization_id', organizationId)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end),
            this.supabase
                .from('leads')
                .select('*')
                .eq('organization_id', organizationId)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end),
            this.supabase
                .from('voicemails')
                .select('*')
                .eq('organization_id', organizationId)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end)
        ]);

        return this.analyzeBusinessImpact(dealsData.data, leadsData.data, voicemailData.data);
    }

    /**
     * Business impact analysis
     */
    analyzeBusinessImpact(deals, leads, voicemails) {
        const totalDeals = deals?.length || 0;
        const convertedDeals = deals?.filter(d => d.contacted && d.interested)?.length || 0;
        const totalLeads = leads?.length || 0;
        const qualifiedLeads = leads?.filter(l => l.status === 'qualified')?.length || 0;
        const totalVoicemails = voicemails?.length || 0;
        const processedVoicemails = voicemails?.filter(v => v.transcript_processed)?.length || 0;

        const conversionRate = totalLeads > 0 ? (qualifiedLeads / totalLeads) * 100 : 0;
        const dealConversionRate = totalDeals > 0 ? (convertedDeals / totalDeals) * 100 : 0;
        const voicemailProcessingRate = totalVoicemails > 0 ? (processedVoicemails / totalVoicemails) * 100 : 0;

        return {
            deals_summary: {
                total_deals: totalDeals,
                converted_deals: convertedDeals,
                conversion_rate: Math.round(dealConversionRate * 10) / 10,
                potential_revenue: this.estimatePotentialRevenue(deals)
            },
            leads_summary: {
                total_leads: totalLeads,
                qualified_leads: qualifiedLeads,
                conversion_rate: Math.round(conversionRate * 10) / 10,
                lead_quality_score: this.calculateLeadQualityScore(leads)
            },
            voicemail_summary: {
                total_voicemails: totalVoicemails,
                processed_voicemails: processedVoicemails,
                processing_rate: Math.round(voicemailProcessingRate * 10) / 10,
                avg_response_time: this.calculateAvgResponseTime(voicemails)
            },
            conversion_rate: Math.round(conversionRate * 10) / 10,
            business_value_score: this.calculateBusinessValueScore(totalDeals, convertedDeals, totalLeads, qualifiedLeads)
        };
    }

    /**
     * Cost analysis
     */
    async getCostAnalysis(organizationId, dateRange) {
        const { data: transactions, error } = await this.supabase
            .from('balance_transactions')
            .select('*')
            .eq('organization_id', organizationId)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end);

        if (error) throw error;

        const { data: usage, error: usageError } = await this.supabase
            .from('usage_records')
            .select('*')
            .eq('organization_id', organizationId)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end);

        if (usageError) throw usageError;

        return this.analyzeCosts(transactions, usage);
    }

    /**
     * Cost analysis
     */
    analyzeCosts(transactions, usage) {
        const totalSpend = transactions?.reduce((sum, t) => sum + Math.abs(t.amount || 0), 0) || 0;
        const callCosts = usage?.filter(u => u.usage_type === 'call')?.reduce((sum, u) => sum + (u.cost || 0), 0) || 0;
        const messageCosts = usage?.filter(u => u.usage_type === 'message')?.reduce((sum, u) => sum + (u.cost || 0), 0) || 0;
        const totalUsage = usage?.reduce((sum, u) => sum + (u.quantity || 0), 0) || 0;

        const avgCostPerCall = usage?.filter(u => u.usage_type === 'call').length > 0 
            ? callCosts / usage.filter(u => u.usage_type === 'call').length 
            : 0;

        return {
            total_spend: totalSpend,
            call_costs: callCosts,
            message_costs: messageCosts,
            other_costs: totalSpend - callCosts - messageCosts,
            avg_cost_per_call: Math.round(avgCostPerCall * 100) / 100,
            total_usage_units: totalUsage,
            cost_trend: this.calculateCostTrend(transactions),
            efficiency_ratio: this.calculateCostEfficiencyRatio(totalSpend, totalUsage),
            monthly_projected_spend: this.projectMonthlyCost(transactions)
        };
    }

    /**
     * Account health assessment
     */
    async getAccountHealth(organizationId) {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        
        const [orgData, recentActivity, configHealth] = await Promise.all([
            this.supabase
                .from('organizations')
                .select('*')
                .eq('id', organizationId)
                .single(),
            this.getRecentActivityIndicators(organizationId, thirtyDaysAgo),
            this.assessConfigurationHealth(organizationId)
        ]);

        return this.calculateAccountHealth(orgData.data, recentActivity, configHealth);
    }

    /**
     * Get recent activity indicators
     */
    async getRecentActivityIndicators(organizationId, sinceDate) {
        const [callActivity, agentActivity, configActivity] = await Promise.all([
            this.supabase
                .from('calls')
                .select('id, created_at, status')
                .eq('organization_id', organizationId)
                .gte('created_at', sinceDate.toISOString()),
            this.supabase
                .from('legacy_ai_agents')
                .select('id, updated_at')
                .eq('organization_id', organizationId)
                .gte('updated_at', sinceDate.toISOString()),
            this.supabase
                .from('organization_prompts')
                .select('id, updated_at')
                .eq('organization_id', organizationId)
                .gte('updated_at', sinceDate.toISOString())
        ]);

        return {
            recent_calls: callActivity.data?.length || 0,
            recent_agent_updates: agentActivity.data?.length || 0,
            recent_config_changes: configActivity.data?.length || 0,
            last_call_date: callActivity.data?.[0]?.created_at,
            activity_score: this.calculateActivityScore(callActivity.data, agentActivity.data, configActivity.data)
        };
    }

    /**
     * Assess configuration health
     */
    async assessConfigurationHealth(organizationId) {
        const [agents, phoneNumbers, prompts] = await Promise.all([
            this.supabase
                .from('legacy_ai_agents')
                .select('*')
                .eq('organization_id', organizationId),
            this.supabase
                .from('phone_numbers')
                .select('*')
                .eq('organization_id', organizationId),
            this.supabase
                .from('organization_prompts')
                .select('*')
                .eq('organization_id', organizationId)
        ]);

        const hasAgents = agents.data && agents.data.length > 0;
        const hasPhoneNumbers = phoneNumbers.data && phoneNumbers.data.length > 0;
        const hasPrompts = prompts.data && prompts.data.length > 0;
        const agentsConfigured = agents.data?.filter(a => a.agent_name && a.agent_type).length || 0;

        return {
            has_agents: hasAgents,
            has_phone_numbers: hasPhoneNumbers,
            has_prompts: hasPrompts,
            agents_configured: agentsConfigured,
            total_agents: agents.data?.length || 0,
            total_phone_numbers: phoneNumbers.data?.length || 0,
            configuration_score: this.calculateConfigurationScore(hasAgents, hasPhoneNumbers, hasPrompts, agentsConfigured)
        };
    }

    /**
     * Calculate account health
     */
    calculateAccountHealth(orgData, recentActivity, configHealth) {
        const healthFactors = {
            configuration: configHealth.configuration_score,
            activity: recentActivity.activity_score,
            setup_completeness: this.calculateSetupCompleteness(orgData, configHealth),
            engagement: this.calculateEngagementScore(recentActivity)
        };

        const overallHealth = Object.values(healthFactors).reduce((sum, score) => sum + score, 0) / Object.keys(healthFactors).length;

        return {
            overall_health_score: Math.round(overallHealth),
            health_factors: healthFactors,
            recommendations: this.generateHealthRecommendations(healthFactors),
            risk_factors: this.identifyRiskFactors(orgData, recentActivity, configHealth),
            next_actions: this.suggestNextActions(healthFactors)
        };
    }

    /**
     * Generate intelligent recommendations
     */
    async generateRecommendations(organizationId, analytics) {
        const recommendations = [];

        // Analyze call performance
        if (analytics.callAnalytics.summary.success_rate < 70) {
            recommendations.push({
                type: 'performance',
                priority: 'high',
                title: 'Improve Call Success Rate',
                description: `Current success rate is ${analytics.callAnalytics.summary.success_rate}%. Consider optimizing AI agent prompts or phone book entries.`,
                action_items: [
                    'Review call recordings for common failure patterns',
                    'Update AI agent prompts for better customer engagement',
                    'Verify phone book entries for accuracy'
                ],
                potential_impact: '15-25% improvement in call success rate'
            });
        }

        // Analyze campaign efficiency
        const lowPerformingCampaigns = analytics.campaignPerformance.filter(c => c.performance.success_rate < 50);
        if (lowPerformingCampaigns.length > 0) {
            recommendations.push({
                type: 'campaign',
                priority: 'medium',
                title: 'Optimize Underperforming Campaigns',
                description: `${lowPerformingCampaigns.length} campaigns have success rates below 50%.`,
                action_items: [
                    'Review campaign targeting and timing',
                    'A/B test different agent approaches',
                    'Analyze lead quality and sources'
                ],
                potential_impact: 'Improve campaign ROI by 20-40%'
            });
        }

        // Agent efficiency recommendations
        const inefficientAgents = analytics.agentEfficiency.filter(a => a.efficiency_score < 60);
        if (inefficientAgents.length > 0) {
            recommendations.push({
                type: 'agent_optimization',
                priority: 'medium',
                title: 'Enhance AI Agent Performance',
                description: `${inefficientAgents.length} agents scoring below efficiency threshold.`,
                action_items: [
                    'Review agent-specific performance metrics',
                    'Update agent prompts and responses',
                    'Consider agent retraining or reconfiguration'
                ],
                potential_impact: 'Increase overall system efficiency by 10-20%'
            });
        }

        // Account health recommendations
        if (analytics.accountHealth.overall_health_score < 70) {
            recommendations.push({
                type: 'account_health',
                priority: 'high',
                title: 'Improve Account Configuration',
                description: 'Account setup and configuration need attention for optimal performance.',
                action_items: analytics.accountHealth.next_actions,
                potential_impact: 'Improve overall system reliability and performance'
            });
        }

        return recommendations;
    }

    /**
     * Transcript analytics for organization
     */
    async getTranscriptAnalytics(organizationId, dateRange) {
        try {
            return await this.transcriptService.getTranscriptAnalytics(organizationId, dateRange);
        } catch (error) {
            console.error(`[OrganizationalAnalytics] Error in transcript analytics:`, error);
            return this.getEmptyTranscriptAnalytics();
        }
    }

    // Utility methods
    parseDateRange(range) {
        const end = new Date();
        const start = new Date();

        switch (range) {
            case '7days':
                start.setDate(end.getDate() - 7);
                break;
            case '30days':
                start.setDate(end.getDate() - 30);
                break;
            case '3months':
                start.setMonth(end.getMonth() - 3);
                break;
            case '1year':
                start.setFullYear(end.getFullYear() - 1);
                break;
            default:
                start.setDate(end.getDate() - 7);
        }

        return {
            start: start.toISOString(),
            end: end.toISOString()
        };
    }

    generateOverviewMetrics(callAnalytics, campaignPerformance, businessImpact) {
        return {
            total_calls: callAnalytics.summary.total_calls,
            success_rate: callAnalytics.summary.success_rate,
            avg_duration: this.formatDuration(callAnalytics.timing.avg_duration_seconds),
            active_campaigns: campaignPerformance.filter(c => c.status === 'active').length,
            total_campaigns: campaignPerformance.length,
            leads_generated: businessImpact.leads_summary.total_leads,
            deals_identified: businessImpact.deals_summary.total_deals,
            conversion_rate: businessImpact.conversion_rate
        };
    }

    formatDuration(seconds) {
        if (seconds < 60) return `${Math.round(seconds)}s`;
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = Math.round(seconds % 60);
        return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
    }

    // Helper methods for data analysis
    groupCallsByHour(calls) {
        const hourGroups = {};
        calls.forEach(call => {
            const hour = new Date(call.created_at).getHours();
            if (!hourGroups[hour]) {
                hourGroups[hour] = { hour, total_calls: 0, successful_calls: 0 };
            }
            hourGroups[hour].total_calls++;
            if (call.status === 'completed' && call.duration > 30) {
                hourGroups[hour].successful_calls++;
            }
        });
        return Object.values(hourGroups).sort((a, b) => a.hour - b.hour);
    }

    groupCallsByDay(calls) {
        const dayGroups = {};
        calls.forEach(call => {
            const date = new Date(call.created_at).toISOString().split('T')[0];
            if (!dayGroups[date]) {
                dayGroups[date] = { date, total_calls: 0, successful_calls: 0 };
            }
            dayGroups[date].total_calls++;
            if (call.status === 'completed' && call.duration > 30) {
                dayGroups[date].successful_calls++;
            }
        });
        return Object.values(dayGroups).sort((a, b) => new Date(a.date) - new Date(b.date));
    }

    groupCallsByWeek(calls) {
        const weekGroups = {};
        calls.forEach(call => {
            const date = new Date(call.created_at);
            const weekStart = new Date(date.setDate(date.getDate() - date.getDay()));
            const weekKey = weekStart.toISOString().split('T')[0];
            if (!weekGroups[weekKey]) {
                weekGroups[weekKey] = { week_start: weekKey, total_calls: 0, successful_calls: 0 };
            }
            weekGroups[weekKey].total_calls++;
            if (call.status === 'completed' && call.duration > 30) {
                weekGroups[weekKey].successful_calls++;
            }
        });
        return Object.values(weekGroups).sort((a, b) => new Date(a.week_start) - new Date(b.week_start));
    }

    calculateMedian(values) {
        if (values.length === 0) return 0;
        const sorted = [...values].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }

    identifyPeakHours(hourlyData) {
        if (hourlyData.length === 0) return [];
        const maxCalls = Math.max(...hourlyData.map(h => h.total_calls));
        return hourlyData.filter(h => h.total_calls === maxCalls).map(h => h.hour);
    }

    analyzeDispositions(calls) {
        const dispositions = {};
        calls.forEach(call => {
            const disposition = call.disposition || 'unknown';
            if (!dispositions[disposition]) {
                dispositions[disposition] = 0;
            }
            dispositions[disposition]++;
        });
        return dispositions;
    }

    calculateAvgCampaignConfidence(calls) {
        const campaignCalls = calls.filter(c => c.campaign_confidence !== null && c.campaign_confidence !== undefined);
        if (campaignCalls.length === 0) return 0;
        return campaignCalls.reduce((sum, c) => sum + c.campaign_confidence, 0) / campaignCalls.length;
    }

    calculateQualityScore(successRate, transferRate, avgDuration) {
        // Weight factors: success rate (40%), transfer rate (30%), optimal duration (30%)
        const optimalDuration = 120; // 2 minutes
        const durationScore = Math.min(avgDuration / optimalDuration, 1) * 100;
        return Math.round((successRate * 0.4 + transferRate * 0.3 + durationScore * 0.3));
    }

    calculateTrend(dailyData) {
        if (dailyData.length < 2) return 0;
        const recent = dailyData.slice(-3);
        const older = dailyData.slice(-6, -3);
        const recentAvg = recent.reduce((sum, d) => sum + d.total_calls, 0) / recent.length;
        const olderAvg = older.length > 0 ? older.reduce((sum, d) => sum + d.total_calls, 0) / older.length : recentAvg;
        return olderAvg > 0 ? ((recentAvg - olderAvg) / olderAvg) * 100 : 0;
    }

    calculateSuccessRateTrend(calls) {
        // Implement success rate trend calculation
        const recentCalls = calls.slice(0, Math.floor(calls.length / 2));
        const olderCalls = calls.slice(Math.floor(calls.length / 2));
        
        const recentSuccess = recentCalls.filter(c => c.status === 'completed' && c.duration > 30).length;
        const olderSuccess = olderCalls.filter(c => c.status === 'completed' && c.duration > 30).length;
        
        const recentRate = recentCalls.length > 0 ? (recentSuccess / recentCalls.length) * 100 : 0;
        const olderRate = olderCalls.length > 0 ? (olderSuccess / olderCalls.length) * 100 : 0;
        
        return olderRate > 0 ? recentRate - olderRate : 0;
    }

    calculateDurationTrend(calls) {
        // Implement duration trend calculation
        const recentCalls = calls.slice(0, Math.floor(calls.length / 2));
        const olderCalls = calls.slice(Math.floor(calls.length / 2));
        
        const recentAvg = recentCalls.length > 0 
            ? recentCalls.reduce((sum, c) => sum + (c.duration || 0), 0) / recentCalls.length 
            : 0;
        const olderAvg = olderCalls.length > 0 
            ? olderCalls.reduce((sum, c) => sum + (c.duration || 0), 0) / olderCalls.length 
            : 0;
        
        return olderAvg > 0 ? ((recentAvg - olderAvg) / olderAvg) * 100 : 0;
    }

    calculateCampaignCostPerCall(campaign, totalCalls) {
        // Estimate cost per call based on campaign data
        // This would need to be implemented based on your pricing model
        const baseCostPerCall = 0.50; // Default estimate
        return totalCalls > 0 ? baseCostPerCall : 0;
    }

    calculateCampaignTrend(campaignCalls) {
        // Implement campaign trend analysis
        const dailyGroups = this.groupCallsByDay(campaignCalls);
        return this.calculateTrend(dailyGroups);
    }

    calculateCampaignEfficiency(successRate, avgConfidence, avgDuration) {
        // Campaign efficiency score based on multiple factors
        const optimalDuration = 90; // 1.5 minutes for campaigns
        const durationScore = Math.min(avgDuration / optimalDuration, 1) * 100;
        return Math.round((successRate * 0.4 + avgConfidence * 0.3 + durationScore * 0.3));
    }

    isCallHandledByAgent(call, agent) {
        // Logic to determine if a call was handled by a specific agent
        // This would depend on how calls are associated with agents in your system
        return call.to_number === agent.phone_number || 
               call.answered_by === agent.agent_name ||
               call.ultravox_call_id; // Ultravox calls are handled by AI agents
    }

    calculateCallsPerDay(calls) {
        if (calls.length === 0) return 0;
        const days = new Set(calls.map(c => new Date(c.created_at).toDateString())).size;
        return Math.round((calls.length / Math.max(days, 1)) * 10) / 10;
    }

    calculateAgentEfficiencyScore(successRate, transferRate, avgDuration) {
        // Agent efficiency score calculation
        const optimalDuration = 100; // 1:40 minutes
        const durationScore = Math.min(avgDuration / optimalDuration, 1) * 100;
        return Math.round((successRate * 0.5 + transferRate * 0.3 + durationScore * 0.2));
    }

    calculateAgentUtilization(agentCalls, dateRange) {
        // Calculate agent utilization based on call volume and time range
        const startDate = new Date(dateRange.start);
        const endDate = new Date(dateRange.end);
        const daysDiff = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
        const totalPossibleHours = daysDiff * 24;
        const totalCallHours = agentCalls.reduce((sum, call) => sum + (call.duration || 0), 0) / 3600;
        
        return totalPossibleHours > 0 ? Math.round((totalCallHours / totalPossibleHours) * 100) : 0;
    }

    identifyImprovementAreas(agentCalls, successRate, transferRate) {
        const areas = [];
        
        if (successRate < 70) {
            areas.push('Call success rate needs improvement');
        }
        if (transferRate < 20) {
            areas.push('Transfer rate could be optimized');
        }
        if (agentCalls.length < 10) {
            areas.push('Low call volume - check agent configuration');
        }
        
        return areas;
    }

    calculateDIDUtilization(callCount, successRate) {
        // DID utilization score based on call volume and success rate
        const volumeScore = Math.min(callCount / 100, 1) * 100; // Normalize to 100 calls as optimal
        return Math.round((volumeScore * 0.6 + successRate * 0.4));
    }

    calculateDIDCostEfficiency(phoneNumber, callCount, totalDuration) {
        // Calculate cost efficiency for a DID
        const monthlyCost = 5.00; // Estimated monthly DID cost
        const totalMinutes = totalDuration / 60;
        const costPerMinute = totalMinutes > 0 ? monthlyCost / totalMinutes : monthlyCost;
        
        return {
            monthly_cost: monthlyCost,
            cost_per_minute: Math.round(costPerMinute * 100) / 100,
            efficiency_rating: callCount > 50 ? 'high' : callCount > 20 ? 'medium' : 'low'
        };
    }

    estimatePotentialRevenue(deals) {
        // Estimate potential revenue from deals
        if (!deals || deals.length === 0) return 0;
        
        const avgDealValue = 5000; // Estimated average deal value
        const convertedDeals = deals.filter(d => d.contacted && d.interested).length;
        
        return convertedDeals * avgDealValue;
    }

    calculateLeadQualityScore(leads) {
        // Calculate lead quality score based on various factors
        if (!leads || leads.length === 0) return 0;
        
        const qualifiedLeads = leads.filter(l => l.status === 'qualified').length;
        const totalLeads = leads.length;
        
        return totalLeads > 0 ? Math.round((qualifiedLeads / totalLeads) * 100) : 0;
    }

    calculateAvgResponseTime(voicemails) {
        // Calculate average response time for voicemails
        if (!voicemails || voicemails.length === 0) return 0;
        
        const processedVoicemails = voicemails.filter(v => v.transcript_processed && v.created_at);
        if (processedVoicemails.length === 0) return 0;
        
        // This would need actual response time data
        // For now, return a placeholder
        return 15; // 15 minutes average
    }

    calculateBusinessValueScore(totalDeals, convertedDeals, totalLeads, qualifiedLeads) {
        // Overall business value score
        const dealScore = totalDeals > 0 ? (convertedDeals / totalDeals) * 100 : 0;
        const leadScore = totalLeads > 0 ? (qualifiedLeads / totalLeads) * 100 : 0;
        
        return Math.round((dealScore + leadScore) / 2);
    }

    calculateCostTrend(transactions) {
        // Calculate cost trend over time
        if (!transactions || transactions.length < 2) return 0;
        
        const sortedTransactions = transactions.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        const mid = Math.floor(sortedTransactions.length / 2);
        
        const recentCosts = sortedTransactions.slice(mid).reduce((sum, t) => sum + Math.abs(t.amount || 0), 0);
        const olderCosts = sortedTransactions.slice(0, mid).reduce((sum, t) => sum + Math.abs(t.amount || 0), 0);
        
        return olderCosts > 0 ? ((recentCosts - olderCosts) / olderCosts) * 100 : 0;
    }

    calculateCostEfficiencyRatio(totalSpend, totalUsage) {
        // Calculate cost efficiency ratio
        return totalUsage > 0 ? Math.round((totalSpend / totalUsage) * 100) / 100 : 0;
    }

    projectMonthlyCost(transactions) {
        // Project monthly cost based on recent spending
        if (!transactions || transactions.length === 0) return 0;
        
        const totalSpend = transactions.reduce((sum, t) => sum + Math.abs(t.amount || 0), 0);
        const oldestTransaction = new Date(Math.min(...transactions.map(t => new Date(t.created_at))));
        const daysCovered = Math.ceil((new Date() - oldestTransaction) / (1000 * 60 * 60 * 24));
        
        const dailyAverage = daysCovered > 0 ? totalSpend / daysCovered : 0;
        return Math.round(dailyAverage * 30 * 100) / 100; // Project to 30 days
    }

    calculateActivityScore(callActivity, agentActivity, configActivity) {
        // Calculate activity score based on recent activity
        const callScore = Math.min((callActivity?.length || 0) / 100, 1) * 40; // 40% weight
        const agentScore = Math.min((agentActivity?.length || 0) / 10, 1) * 30; // 30% weight
        const configScore = Math.min((configActivity?.length || 0) / 5, 1) * 30; // 30% weight
        
        return Math.round(callScore + agentScore + configScore);
    }

    calculateConfigurationScore(hasAgents, hasPhoneNumbers, hasPrompts, agentsConfigured) {
        // Calculate configuration completeness score
        let score = 0;
        
        if (hasAgents) score += 30;
        if (hasPhoneNumbers) score += 30;
        if (hasPrompts) score += 20;
        if (agentsConfigured > 0) score += 20;
        
        return score;
    }

    calculateSetupCompleteness(orgData, configHealth) {
        // Calculate setup completeness score
        let completeness = 0;
        
        if (orgData?.name) completeness += 20;
        if (configHealth.has_agents) completeness += 30;
        if (configHealth.has_phone_numbers) completeness += 30;
        if (configHealth.has_prompts) completeness += 20;
        
        return completeness;
    }

    calculateEngagementScore(recentActivity) {
        // Calculate engagement score based on activity
        const callScore = Math.min(recentActivity.recent_calls / 50, 1) * 60;
        const updateScore = Math.min(recentActivity.recent_agent_updates / 5, 1) * 40;
        
        return Math.round(callScore + updateScore);
    }

    generateHealthRecommendations(healthFactors) {
        const recommendations = [];
        
        if (healthFactors.configuration < 70) {
            recommendations.push('Complete system configuration setup');
        }
        if (healthFactors.activity < 50) {
            recommendations.push('Increase system usage and activity');
        }
        if (healthFactors.setup_completeness < 80) {
            recommendations.push('Finish account setup and configuration');
        }
        
        return recommendations;
    }

    identifyRiskFactors(orgData, recentActivity, configHealth) {
        const risks = [];
        
        if (recentActivity.recent_calls < 5) {
            risks.push('Low call volume - system underutilized');
        }
        if (!configHealth.has_agents) {
            risks.push('No AI agents configured');
        }
        if (!configHealth.has_phone_numbers) {
            risks.push('No phone numbers assigned');
        }
        
        return risks;
    }

    suggestNextActions(healthFactors) {
        const actions = [];
        
        if (healthFactors.configuration < 70) {
            actions.push('Configure AI agents and phone numbers');
        }
        if (healthFactors.activity < 50) {
            actions.push('Start making calls to test system');
        }
        if (healthFactors.setup_completeness < 80) {
            actions.push('Complete account profile and preferences');
        }
        
        return actions;
    }

    // Empty/fallback methods for error handling
    getEmptyCallAnalytics() {
        return {
            summary: {
                total_calls: 0,
                answered_calls: 0,
                successful_calls: 0,
                transferred_calls: 0,
                campaign_calls: 0,
                answer_rate: 0,
                success_rate: 0,
                transfer_rate: 0
            },
            timing: {
                avg_duration_seconds: 0,
                median_duration_seconds: 0,
                calls_by_hour: [],
                calls_by_day: [],
                calls_by_week: [],
                peak_hours: []
            },
            quality: {
                dispositions: {},
                avg_campaign_confidence: 0,
                quality_score: 0
            },
            trends: {
                daily_trend: 0,
                success_rate_trend: 0,
                duration_trend: 0
            }
        };
    }

    getEmptyBusinessImpact() {
        return {
            deals_summary: {
                total_deals: 0,
                converted_deals: 0,
                conversion_rate: 0,
                potential_revenue: 0
            },
            leads_summary: {
                total_leads: 0,
                qualified_leads: 0,
                conversion_rate: 0,
                lead_quality_score: 0
            },
            voicemail_summary: {
                total_voicemails: 0,
                processed_voicemails: 0,
                processing_rate: 0,
                avg_response_time: 0
            },
            conversion_rate: 0,
            business_value_score: 0
        };
    }

    getEmptyCostAnalysis() {
        return {
            total_spend: 0,
            call_costs: 0,
            message_costs: 0,
            other_costs: 0,
            avg_cost_per_call: 0,
            total_usage_units: 0,
            cost_trend: 0,
            efficiency_ratio: 0,
            monthly_projected_spend: 0
        };
    }

    getEmptyAccountHealth() {
        return {
            overall_health_score: 50,
            health_factors: {
                configuration: 50,
                activity: 50,
                setup_completeness: 50,
                engagement: 50
            },
            recommendations: ['Complete system setup'],
            risk_factors: ['No recent activity'],
            next_actions: ['Configure AI agents and phone numbers']
        };
    }

    /**
     * Get comprehensive analytics for a specific agent/receptionist
     * @param {string} organizationId - Organization UUID
     * @param {string} agentId - Agent UUID
     * @param {string} range - Time range (7days, 30days, 3months, 1year)
     * @returns {Object} Comprehensive agent-specific analytics
     */
    async getAgentSpecificAnalytics(organizationId, agentId, range = '7days') {
        try {
            console.log(`[AgentAnalytics] Starting analytics generation for agent ${agentId} in org ${organizationId}, range: ${range}`);
            const dateRange = this.parseDateRange(range);
            
            // Get agent details with receptionist config if applicable
            const agentDetails = await this.getAgentDetails(organizationId, agentId);
            if (!agentDetails) {
                throw new Error('Agent not found or does not belong to this organization');
            }
            
            // Execute analytics sections specific to this agent
            const results = {};
            
            try {
                console.log(`[AgentAnalytics] Fetching call analytics for agent ${agentId}...`);
                results.callAnalytics = await this.getAgentCallAnalytics(organizationId, agentId, dateRange);
                console.log(`[AgentAnalytics] Agent call analytics completed`);
            } catch (error) {
                console.error(`[AgentAnalytics] Error in agent call analytics:`, error);
                results.callAnalytics = this.getEmptyCallAnalytics();
            }
            
            try {
                console.log(`[AgentAnalytics] Fetching performance metrics for agent ${agentId}...`);
                results.performanceMetrics = await this.getAgentPerformanceMetrics(organizationId, agentId, dateRange);
                console.log(`[AgentAnalytics] Agent performance metrics completed`);
            } catch (error) {
                console.error(`[AgentAnalytics] Error in agent performance metrics:`, error);
                results.performanceMetrics = this.getEmptyPerformanceMetrics();
            }
            
            try {
                console.log(`[AgentAnalytics] Fetching utilization data for agent ${agentId}...`);
                results.utilizationData = await this.getAgentUtilizationData(organizationId, agentId, dateRange);
                console.log(`[AgentAnalytics] Agent utilization data completed`);
            } catch (error) {
                console.error(`[AgentAnalytics] Error in agent utilization:`, error);
                results.utilizationData = this.getEmptyUtilizationData();
            }
            
            try {
                console.log(`[AgentAnalytics] Fetching phone number analytics for agent ${agentId}...`);
                results.phoneNumberAnalytics = await this.getAgentPhoneNumberAnalytics(organizationId, agentId, dateRange);
                console.log(`[AgentAnalytics] Agent phone number analytics completed`);
            } catch (error) {
                console.error(`[AgentAnalytics] Error in phone number analytics:`, error);
                results.phoneNumberAnalytics = this.getEmptyPhoneNumberAnalytics();
            }
            
            try {
                console.log(`[AgentAnalytics] Generating agent-specific recommendations...`);
                results.recommendations = await this.generateAgentRecommendations(organizationId, agentId, results);
                console.log(`[AgentAnalytics] Agent recommendations completed`);
            } catch (error) {
                console.error(`[AgentAnalytics] Error in agent recommendations:`, error);
                results.recommendations = [];
            }
            
            // Generate overview metrics specific to this agent
            const overview = this.generateAgentOverviewMetrics(results.callAnalytics, results.performanceMetrics, results.utilizationData);
            
            const finalResult = {
                agent_details: agentDetails,
                overview: overview,
                call_analytics: results.callAnalytics,
                performance_metrics: results.performanceMetrics,
                utilization_data: results.utilizationData,
                phone_number_analytics: results.phoneNumberAnalytics,
                recommendations: results.recommendations,
                generated_at: new Date().toISOString(),
                range: range
            };
            
            console.log(`[AgentAnalytics] Agent analytics generation completed successfully for agent ${agentId}`);
            return finalResult;
        } catch (error) {
            console.error(`[AgentAnalytics] Critical error in agent analytics generation:`, {
                error: error.message,
                stack: error.stack,
                organizationId,
                agentId,
                range
            });
            throw error;
        }
    }

    /**
     * Get agent details including receptionist configuration
     */
    async getAgentDetails(organizationId, agentId) {
        try {
            const { data: agent, error: agentError } = await this.supabase
                .from('legacy_ai_agents')
                .select('*')
                .eq('agent_id', agentId)
                .eq('organization_id', organizationId)
                .single();

            if (agentError || !agent) {
                return null;
            }

            // If it's a receptionist, get the receptionist config
            let receptionistConfig = null;
            if (agent.agent_type === 'receptionist') {
                const { data: config, error: configError } = await this.supabase
                    .from('receptionist_configs')
                    .select('*')
                    .eq('agent_id', agentId)
                    .single();

                if (!configError && config) {
                    receptionistConfig = config;
                }
            }

            return {
                ...agent,
                receptionist_config: receptionistConfig
            };
        } catch (error) {
            console.error('Error fetching agent details:', error);
            return null;
        }
    }

    /**
     * Get call analytics specific to an agent
     */
    async getAgentCallAnalytics(organizationId, agentId, dateRange) {
        // Get agent details to determine phone number
        const agent = await this.getAgentDetails(organizationId, agentId);
        if (!agent) {
            throw new Error('Agent not found');
        }

        const { data: calls, error } = await this.supabase
            .from('calls')
            .select(`
                id, call_sid, duration, status, created_at, ended_at,
                answered_by, transfer_status, campaign_id, disposition,
                to_number, ultravox_call_id, transfer_notes,
                campaign_success, campaign_confidence
            `)
            .eq('organization_id', organizationId)
            .eq('to_number', agent.phone_number)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end)
            .order('created_at', { ascending: false });

        if (error) throw error;

        return this.analyzeCallData(calls);
    }

    /**
     * Get performance metrics specific to an agent
     */
    async getAgentPerformanceMetrics(organizationId, agentId, dateRange) {
        const agent = await this.getAgentDetails(organizationId, agentId);
        if (!agent) {
            throw new Error('Agent not found');
        }

        // Get calls for this specific agent
        const { data: agentCalls, error } = await this.supabase
            .from('calls')
            .select(`
                answered_by, status, duration, created_at, transfer_status,
                disposition, ultravox_call_id, to_number, campaign_id,
                campaign_success, campaign_confidence
            `)
            .eq('organization_id', organizationId)
            .eq('to_number', agent.phone_number)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end);

        if (error) throw error;

        const successfulCalls = agentCalls.filter(c =>
            c.status === 'completed' && c.duration > 30
        );
        const transferredCalls = agentCalls.filter(c =>
            c.transfer_status === 'completed'
        );
        const campaignCalls = agentCalls.filter(c => c.campaign_id);

        const avgDuration = agentCalls.length > 0
            ? agentCalls.reduce((sum, c) => sum + (c.duration || 0), 0) / agentCalls.length
            : 0;

        const successRate = agentCalls.length > 0
            ? (successfulCalls.length / agentCalls.length) * 100
            : 0;

        const transferRate = successfulCalls.length > 0
            ? (transferredCalls.length / successfulCalls.length) * 100
            : 0;

        const avgCampaignConfidence = campaignCalls.length > 0
            ? campaignCalls.reduce((sum, c) => sum + (c.campaign_confidence || 0), 0) / campaignCalls.length
            : 0;

        return {
            agent_id: agentId,
            agent_name: agent.agent_name,
            agent_type: agent.agent_type,
            phone_number: agent.phone_number,
            performance: {
                total_calls: agentCalls.length,
                successful_calls: successfulCalls.length,
                transferred_calls: transferredCalls.length,
                campaign_calls: campaignCalls.length,
                success_rate: Math.round(successRate * 10) / 10,
                transfer_rate: Math.round(transferRate * 10) / 10,
                avg_duration: Math.round(avgDuration),
                avg_campaign_confidence: Math.round(avgCampaignConfidence * 10) / 10,
                calls_per_day: this.calculateCallsPerDay(agentCalls)
            },
            efficiency_score: this.calculateAgentEfficiencyScore(successRate, transferRate, avgDuration),
            utilization: this.calculateAgentUtilization(agentCalls, dateRange),
            quality_indicators: {
                disposition_breakdown: this.analyzeDispositions(agentCalls),
                peak_performance_hours: this.identifyAgentPeakHours(agentCalls),
                call_duration_distribution: this.analyzeCallDurationDistribution(agentCalls)
            },
            trends: {
                daily_call_trend: this.calculateAgentDailyTrend(agentCalls),
                success_rate_trend: this.calculateAgentSuccessRateTrend(agentCalls),
                efficiency_trend: this.calculateAgentEfficiencyTrend(agentCalls)
            }
        };
    }

    /**
     * Get utilization data specific to an agent
     */
    async getAgentUtilizationData(organizationId, agentId, dateRange) {
        const agent = await this.getAgentDetails(organizationId, agentId);
        if (!agent) {
            throw new Error('Agent not found');
        }

        const { data: calls, error } = await this.supabase
            .from('calls')
            .select('created_at, duration, status')
            .eq('organization_id', organizationId)
            .eq('to_number', agent.phone_number)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end);

        if (error) throw error;

        const totalMinutes = calls.reduce((sum, call) => sum + (call.duration || 0), 0) / 60;
        const businessDays = this.calculateBusinessDays(dateRange);
        const utilizationPercentage = businessDays > 0 ? (totalMinutes / (businessDays * 8 * 60)) * 100 : 0; // 8-hour workday

        return {
            total_call_minutes: Math.round(totalMinutes),
            business_days_in_period: businessDays,
            utilization_percentage: Math.round(utilizationPercentage * 10) / 10,
            avg_minutes_per_day: businessDays > 0 ? Math.round(totalMinutes / businessDays) : 0,
            busiest_day: this.findBusiestDay(calls),
            call_distribution: this.analyzeCallDistribution(calls),
            availability_score: this.calculateAvailabilityScore(calls, dateRange)
        };
    }

    /**
     * Get phone number analytics for an agent
     */
    async getAgentPhoneNumberAnalytics(organizationId, agentId, dateRange) {
        const agent = await this.getAgentDetails(organizationId, agentId);
        if (!agent) {
            throw new Error('Agent not found');
        }

        // Get phone number details
        const { data: phoneNumberData, error: phoneError } = await this.supabase
            .from('phone_numbers')
            .select('*')
            .eq('organization_id', organizationId)
            .eq('phone_number', agent.phone_number)
            .single();

        if (phoneError) {
            console.warn('Could not fetch phone number details:', phoneError);
        }

        // Get calls for this phone number
        const { data: calls, error: callError } = await this.supabase
            .from('calls')
            .select('created_at, duration, status, disposition')
            .eq('organization_id', organizationId)
            .eq('to_number', agent.phone_number)
            .gte('created_at', dateRange.start)
            .lte('created_at', dateRange.end);

        if (callError) throw callError;

        const totalCalls = calls.length;
        const successfulCalls = calls.filter(c => c.status === 'completed' && c.duration > 30);
        const totalDuration = calls.reduce((sum, c) => sum + (c.duration || 0), 0);

        return {
            phone_number: agent.phone_number,
            phone_number_details: phoneNumberData || null,
            performance: {
                total_calls: totalCalls,
                successful_calls: successfulCalls.length,
                success_rate: totalCalls > 0 ? Math.round((successfulCalls.length / totalCalls) * 100 * 10) / 10 : 0,
                total_duration_minutes: Math.round(totalDuration / 60),
                avg_call_duration: totalCalls > 0 ? Math.round(totalDuration / totalCalls) : 0,
                calls_per_day: this.calculateCallsPerDay(calls)
            },
            cost_analysis: this.calculatePhoneNumberCostAnalysis(phoneNumberData, calls),
            usage_patterns: {
                hourly_distribution: this.groupCallsByHour(calls),
                daily_distribution: this.groupCallsByDay(calls),
                peak_usage_times: this.identifyPeakHours(this.groupCallsByHour(calls))
            }
        };
    }

    /**
     * Generate agent-specific recommendations
     */
    async generateAgentRecommendations(organizationId, agentId, analytics) {
        const recommendations = [];
        const performanceMetrics = analytics.performanceMetrics;

        // Performance-based recommendations
        if (performanceMetrics.performance.success_rate < 70) {
            recommendations.push({
                type: 'performance_improvement',
                priority: 'high',
                title: 'Improve Call Success Rate',
                description: `This agent's success rate is ${performanceMetrics.performance.success_rate}%. Consider prompt optimization or additional training.`,
                action_items: [
                    'Review recent call recordings for failure patterns',
                    'Update agent prompts for better engagement',
                    'Analyze peak performance times for optimization'
                ],
                potential_impact: '15-30% improvement in call success rate'
            });
        }

        if (performanceMetrics.performance.transfer_rate < 20) {
            recommendations.push({
                type: 'transfer_optimization',
                priority: 'medium',
                title: 'Optimize Transfer Rate',
                description: `Transfer rate is ${performanceMetrics.performance.transfer_rate}%. Consider improving routing logic.`,
                action_items: [
                    'Review phone book entries for accuracy',
                    'Update transfer criteria and timing',
                    'Train agent on when to transfer calls'
                ],
                potential_impact: '10-20% improvement in transfer efficiency'
            });
        }

        // Utilization recommendations
        if (analytics.utilizationData.utilization_percentage < 30) {
            recommendations.push({
                type: 'utilization',
                priority: 'medium',
                title: 'Increase Agent Utilization',
                description: `Agent utilization is ${analytics.utilizationData.utilization_percentage}%. Consider marketing or configuration changes.`,
                action_items: [
                    'Review marketing campaigns for this phone number',
                    'Check agent availability settings',
                    'Consider additional use cases for this agent'
                ],
                potential_impact: 'Better ROI on agent infrastructure'
            });
        }

        // Phone number specific recommendations
        if (analytics.phoneNumberAnalytics.performance.calls_per_day < 5) {
            recommendations.push({
                type: 'phone_number_optimization',
                priority: 'low',
                title: 'Optimize Phone Number Usage',
                description: 'This phone number receives low call volume. Consider consolidation or reallocation.',
                action_items: [
                    'Analyze marketing attribution for this number',
                    'Consider using number for different campaigns',
                    'Review local area code effectiveness'
                ],
                potential_impact: 'Improved cost efficiency'
            });
        }

        return recommendations;
    }

    /**
     * Generate overview metrics for a specific agent
     */
    generateAgentOverviewMetrics(callAnalytics, performanceMetrics, utilizationData) {
        return {
            total_calls: callAnalytics.summary.total_calls,
            success_rate: performanceMetrics.performance.success_rate,
            avg_duration: this.formatDuration(performanceMetrics.performance.avg_duration),
            transfer_rate: performanceMetrics.performance.transfer_rate,
            efficiency_score: performanceMetrics.efficiency_score,
            utilization_percentage: utilizationData.utilization_percentage,
            calls_per_day: performanceMetrics.performance.calls_per_day,
            total_talk_time: this.formatDuration(utilizationData.total_call_minutes * 60)
        };
    }

    /**
     * Specialized receptionist dashboard combining config and analytics
     */
    async getReceptionistDashboard(organizationId, agentId, range = '7days') {
        try {
            console.log(`[ReceptionistDashboard] Starting dashboard generation for receptionist ${agentId}`);
            
            // Get agent details with receptionist config
            const agentDetails = await this.getAgentDetails(organizationId, agentId);
            if (!agentDetails || agentDetails.agent_type !== 'receptionist') {
                throw new Error('Receptionist not found or agent is not a receptionist type');
            }

            // Get comprehensive analytics
            const analytics = await this.getAgentSpecificAnalytics(organizationId, agentId, range);

            // Get receptionist-specific metrics
            const receptionistMetrics = await this.getReceptionistSpecificMetrics(organizationId, agentId, this.parseDateRange(range));

            // Get phone book analytics if receptionist has phone book
            let phoneBookAnalytics = null;
            if (agentDetails.receptionist_config) {
                phoneBookAnalytics = await this.getPhoneBookAnalytics(organizationId, agentDetails.receptionist_config.id);
            }

            return {
                ...analytics,
                receptionist_metrics: receptionistMetrics,
                phone_book_analytics: phoneBookAnalytics,
                configuration_health: this.assessReceptionistConfigHealth(agentDetails),
                business_integration: this.analyzeBusinessIntegration(agentDetails, analytics)
            };
        } catch (error) {
            console.error('Error generating receptionist dashboard:', error);
            throw error;
        }
    }

    /**
     * Get receptionist-specific metrics
     */
    async getReceptionistSpecificMetrics(organizationId, agentId, dateRange) {
        try {
            const agent = await this.getAgentDetails(organizationId, agentId);
            if (!agent) throw new Error('Agent not found');

            // Get voicemail data if applicable
            const { data: voicemails, error: vmError } = await this.supabase
                .from('voicemails')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('to_number', agent.phone_number)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end);

            if (vmError) console.warn('Error fetching voicemails:', vmError);

            // Get transfer data
            const { data: transfers, error: transferError } = await this.supabase
                .from('call_transfers')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('from_number', agent.phone_number)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end);

            if (transferError) console.warn('Error fetching transfers:', transferError);

            const totalVoicemails = voicemails?.length || 0;
            const processedVoicemails = voicemails?.filter(v => v.transcript_processed)?.length || 0;
            const totalTransfers = transfers?.length || 0;
            const successfulTransfers = transfers?.filter(t => t.status === 'completed')?.length || 0;

            return {
                voicemail_handling: {
                    total_voicemails: totalVoicemails,
                    processed_voicemails: processedVoicemails,
                    processing_rate: totalVoicemails > 0 ? Math.round((processedVoicemails / totalVoicemails) * 100) : 0,
                    avg_response_time: this.calculateAvgResponseTime(voicemails)
                },
                transfer_performance: {
                    total_transfers: totalTransfers,
                    successful_transfers: successfulTransfers,
                    transfer_success_rate: totalTransfers > 0 ? Math.round((successfulTransfers / totalTransfers) * 100) : 0,
                    avg_transfer_time: this.calculateAvgTransferTime(transfers)
                },
                receptionist_specific_score: this.calculateReceptionistScore(
                    totalVoicemails, processedVoicemails, totalTransfers, successfulTransfers
                )
            };
        } catch (error) {
            console.error('Error getting receptionist specific metrics:', error);
            return this.getEmptyReceptionistMetrics();
        }
    }

    /**
     * Get phone book analytics for a receptionist
     */
    async getPhoneBookAnalytics(organizationId, receptionistConfigId) {
        try {
            // Get phone book entries
            const { data: entries, error: entriesError } = await this.supabase
                .from('phone_book_entries')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('receptionist_config_id', receptionistConfigId);

            if (entriesError) throw entriesError;

            // Get phone book usage logs
            const { data: usageLogs, error: usageError } = await this.supabase
                .from('phone_book_usage_logs')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('receptionist_config_id', receptionistConfigId);

            if (usageError) console.warn('Error fetching phone book usage:', usageError);

            const totalEntries = entries?.length || 0;
            const totalUsage = usageLogs?.length || 0;
            const successfulTransfers = usageLogs?.filter(log => log.transfer_successful)?.length || 0;

            // Analyze most used entries
            const entryUsage = {};
            usageLogs?.forEach(log => {
                if (log.entry_id) {
                    entryUsage[log.entry_id] = (entryUsage[log.entry_id] || 0) + 1;
                }
            });

            const mostUsedEntries = Object.entries(entryUsage)
                .sort(([,a], [,b]) => b - a)
                .slice(0, 5)
                .map(([entryId, count]) => {
                    const entry = entries?.find(e => e.id === entryId);
                    return {
                        name: entry?.name || 'Unknown',
                        phone_number: entry?.phone_number,
                        usage_count: count,
                        success_rate: this.calculateEntrySuccessRate(entryId, usageLogs)
                    };
                });

            return {
                total_entries: totalEntries,
                total_usage: totalUsage,
                transfer_success_rate: totalUsage > 0 ? Math.round((successfulTransfers / totalUsage) * 100) : 0,
                most_used_entries: mostUsedEntries,
                usage_frequency: totalEntries > 0 ? Math.round(totalUsage / totalEntries * 10) / 10 : 0,
                phone_book_health_score: this.calculatePhoneBookHealthScore(totalEntries, totalUsage, successfulTransfers)
            };
        } catch (error) {
            console.error('Error getting phone book analytics:', error);
            return this.getEmptyPhoneBookAnalytics();
        }
    }

    // Helper methods for agent analytics
    identifyAgentPeakHours(calls) {
        const hourlyData = this.groupCallsByHour(calls);
        return this.identifyPeakHours(hourlyData);
    }

    analyzeCallDurationDistribution(calls) {
        const durations = calls.filter(c => c.duration > 0).map(c => c.duration);
        if (durations.length === 0) return { short: 0, medium: 0, long: 0 };

        const short = durations.filter(d => d < 60).length; // < 1 minute
        const medium = durations.filter(d => d >= 60 && d <= 300).length; // 1-5 minutes
        const long = durations.filter(d => d > 300).length; // > 5 minutes

        return {
            short_calls: short,
            medium_calls: medium,
            long_calls: long,
            short_percentage: Math.round((short / durations.length) * 100),
            medium_percentage: Math.round((medium / durations.length) * 100),
            long_percentage: Math.round((long / durations.length) * 100)
        };
    }

    calculateAgentDailyTrend(calls) {
        const dailyData = this.groupCallsByDay(calls);
        return this.calculateTrend(dailyData);
    }

    calculateAgentSuccessRateTrend(calls) {
        return this.calculateSuccessRateTrend(calls);
    }

    calculateAgentEfficiencyTrend(calls) {
        if (calls.length < 4) return 0;
        
        const recentCalls = calls.slice(0, Math.floor(calls.length / 2));
        const olderCalls = calls.slice(Math.floor(calls.length / 2));
        
        const recentEfficiency = this.calculateCallSetEfficiency(recentCalls);
        const olderEfficiency = this.calculateCallSetEfficiency(olderCalls);
        
        return olderEfficiency > 0 ? ((recentEfficiency - olderEfficiency) / olderEfficiency) * 100 : 0;
    }

    calculateCallSetEfficiency(calls) {
        if (calls.length === 0) return 0;
        const successfulCalls = calls.filter(c => c.status === 'completed' && c.duration > 30);
        const avgDuration = calls.reduce((sum, c) => sum + (c.duration || 0), 0) / calls.length;
        const successRate = (successfulCalls.length / calls.length) * 100;
        
        // Efficiency score based on success rate and optimal duration
        const optimalDuration = 120; // 2 minutes
        const durationScore = Math.min(avgDuration / optimalDuration, 1) * 100;
        return Math.round((successRate * 0.7 + durationScore * 0.3));
    }

    calculateBusinessDays(dateRange) {
        const start = new Date(dateRange.start);
        const end = new Date(dateRange.end);
        let businessDays = 0;
        
        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            const dayOfWeek = d.getDay();
            if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Not Sunday (0) or Saturday (6)
                businessDays++;
            }
        }
        
        return businessDays;
    }

    findBusiestDay(calls) {
        const dailyData = this.groupCallsByDay(calls);
        if (dailyData.length === 0) return null;
        
        const busiestDay = dailyData.reduce((max, day) =>
            day.total_calls > max.total_calls ? day : max
        );
        
        return {
            date: busiestDay.date,
            total_calls: busiestDay.total_calls,
            day_of_week: new Date(busiestDay.date).toLocaleDateString('en-US', { weekday: 'long' })
        };
    }

    analyzeCallDistribution(calls) {
        const hourlyData = this.groupCallsByHour(calls);
        const morningCalls = hourlyData.filter(h => h.hour >= 6 && h.hour < 12).reduce((sum, h) => sum + h.total_calls, 0);
        const afternoonCalls = hourlyData.filter(h => h.hour >= 12 && h.hour < 18).reduce((sum, h) => sum + h.total_calls, 0);
        const eveningCalls = hourlyData.filter(h => h.hour >= 18 && h.hour < 22).reduce((sum, h) => sum + h.total_calls, 0);
        const nightCalls = hourlyData.filter(h => h.hour >= 22 || h.hour < 6).reduce((sum, h) => sum + h.total_calls, 0);

        const totalCalls = calls.length;

        return {
            morning: { calls: morningCalls, percentage: totalCalls > 0 ? Math.round((morningCalls / totalCalls) * 100) : 0 },
            afternoon: { calls: afternoonCalls, percentage: totalCalls > 0 ? Math.round((afternoonCalls / totalCalls) * 100) : 0 },
            evening: { calls: eveningCalls, percentage: totalCalls > 0 ? Math.round((eveningCalls / totalCalls) * 100) : 0 },
            night: { calls: nightCalls, percentage: totalCalls > 0 ? Math.round((nightCalls / totalCalls) * 100) : 0 }
        };
    }

    calculateAvailabilityScore(calls, dateRange) {
        // Calculate availability score based on response patterns and call handling
        const businessDays = this.calculateBusinessDays(dateRange);
        const daysWithCalls = new Set(calls.map(c => new Date(c.created_at).toDateString())).size;
        const consistencyScore = businessDays > 0 ? (daysWithCalls / businessDays) * 100 : 0;
        
        return Math.round(consistencyScore);
    }

    calculatePhoneNumberCostAnalysis(phoneNumberData, calls) {
        const monthlyCost = 5.00; // Standard DID cost
        const totalMinutes = calls.reduce((sum, c) => sum + (c.duration || 0), 0) / 60;
        const costPerCall = calls.length > 0 ? monthlyCost / calls.length : monthlyCost;
        const costPerMinute = totalMinutes > 0 ? monthlyCost / totalMinutes : monthlyCost;

        return {
            monthly_cost: monthlyCost,
            cost_per_call: Math.round(costPerCall * 100) / 100,
            cost_per_minute: Math.round(costPerMinute * 100) / 100,
            efficiency_rating: calls.length > 100 ? 'excellent' : calls.length > 50 ? 'good' : calls.length > 20 ? 'fair' : 'poor',
            total_minutes_used: Math.round(totalMinutes)
        };
    }

    calculateAvgTransferTime(transfers) {
        if (!transfers || transfers.length === 0) return 0;
        const transferTimes = transfers.filter(t => t.transfer_duration).map(t => t.transfer_duration);
        return transferTimes.length > 0 ? Math.round(transferTimes.reduce((sum, time) => sum + time, 0) / transferTimes.length) : 0;
    }

    calculateReceptionistScore(totalVoicemails, processedVoicemails, totalTransfers, successfulTransfers) {
        let score = 70; // Base score
        
        // Voicemail handling score
        if (totalVoicemails > 0) {
            const processingRate = (processedVoicemails / totalVoicemails) * 100;
            score += (processingRate - 70) * 0.2; // Adjust based on processing rate
        }
        
        // Transfer performance score
        if (totalTransfers > 0) {
            const transferRate = (successfulTransfers / totalTransfers) * 100;
            score += (transferRate - 70) * 0.3; // Higher weight for transfer success
        }
        
        return Math.max(0, Math.min(100, Math.round(score)));
    }

    calculateEntrySuccessRate(entryId, usageLogs) {
        const entryLogs = usageLogs.filter(log => log.entry_id === entryId);
        if (entryLogs.length === 0) return 0;
        
        const successful = entryLogs.filter(log => log.transfer_successful).length;
        return Math.round((successful / entryLogs.length) * 100);
    }

    calculatePhoneBookHealthScore(totalEntries, totalUsage, successfulTransfers) {
        if (totalEntries === 0) return 0;
        
        const usageScore = Math.min((totalUsage / totalEntries) * 10, 100); // Usage frequency
        const successScore = totalUsage > 0 ? (successfulTransfers / totalUsage) * 100 : 0;
        
        return Math.round((usageScore * 0.4 + successScore * 0.6));
    }

    assessReceptionistConfigHealth(agentDetails) {
        const config = agentDetails.receptionist_config;
        if (!config) return { score: 0, issues: ['No receptionist configuration found'] };

        const issues = [];
        let score = 100;

        if (!config.business_name) {
            issues.push('Business name not configured');
            score -= 20;
        }
        if (!config.business_hours) {
            issues.push('Business hours not configured');
            score -= 25;
        }
        if (!config.phone_number_id) {
            issues.push('No phone number assigned');
            score -= 30;
        }
        if (!config.emergency_keywords || config.emergency_keywords.length === 0) {
            issues.push('No emergency keywords configured');
            score -= 15;
        }
        if (!config.voice_id) {
            issues.push('No voice selected');
            score -= 10;
        }

        return {
            score: Math.max(0, score),
            issues: issues,
            configuration_completeness: Math.round((score / 100) * 100),
            recommendations: this.generateConfigRecommendations(issues)
        };
    }

    analyzeBusinessIntegration(agentDetails, analytics) {
        const config = agentDetails.receptionist_config;
        if (!config) return null;

        return {
            business_alignment: {
                has_business_hours: !!config.business_hours,
                has_after_hours_handling: !!config.after_hours_action,
                emergency_handling_configured: !!(config.emergency_keywords && config.emergency_transfer_number)
            },
            operational_efficiency: {
                calls_within_business_hours: this.calculateBusinessHoursCalls(analytics.call_analytics, config.business_hours),
                after_hours_call_handling: this.calculateAfterHoursHandling(analytics.call_analytics, config.business_hours),
                emergency_response_readiness: !!config.emergency_transfer_number
            },
            integration_score: this.calculateIntegrationScore(config, analytics)
        };
    }

    calculateBusinessHoursCalls(callAnalytics, businessHours) {
        if (!businessHours || !callAnalytics.timing.calls_by_hour) return 0;
        
        // Simplified calculation - would need more complex logic for actual business hours
        const businessHourCalls = callAnalytics.timing.calls_by_hour.filter(h => h.hour >= 9 && h.hour <= 17);
        return businessHourCalls.reduce((sum, h) => sum + h.total_calls, 0);
    }

    calculateAfterHoursHandling(callAnalytics, businessHours) {
        if (!businessHours || !callAnalytics.timing.calls_by_hour) return 0;
        
        const afterHourCalls = callAnalytics.timing.calls_by_hour.filter(h => h.hour < 9 || h.hour > 17);
        return afterHourCalls.reduce((sum, h) => sum + h.total_calls, 0);
    }

    calculateIntegrationScore(config, analytics) {
        let score = 50; // Base score
        
        if (config.business_hours) score += 20;
        if (config.emergency_transfer_number) score += 15;
        if (config.phone_number_id) score += 15;
        
        return Math.min(100, score);
    }

    generateConfigRecommendations(issues) {
        const recommendations = [];
        
        if (issues.includes('Business name not configured')) {
            recommendations.push('Set a professional business name for customer recognition');
        }
        if (issues.includes('Business hours not configured')) {
            recommendations.push('Configure business hours for proper after-hours handling');
        }
        if (issues.includes('No phone number assigned')) {
            recommendations.push('Assign a dedicated phone number to this receptionist');
        }
        if (issues.includes('No emergency keywords configured')) {
            recommendations.push('Set up emergency keywords for urgent call handling');
        }
        
        return recommendations;
    }

    // Empty/fallback methods for agent analytics
    getEmptyPerformanceMetrics() {
        return {
            agent_id: null,
            agent_name: 'Unknown',
            agent_type: 'unknown',
            phone_number: null,
            performance: {
                total_calls: 0,
                successful_calls: 0,
                transferred_calls: 0,
                campaign_calls: 0,
                success_rate: 0,
                transfer_rate: 0,
                avg_duration: 0,
                avg_campaign_confidence: 0,
                calls_per_day: 0
            },
            efficiency_score: 0,
            utilization: 0,
            quality_indicators: {
                disposition_breakdown: {},
                peak_performance_hours: [],
                call_duration_distribution: { short: 0, medium: 0, long: 0 }
            },
            trends: {
                daily_call_trend: 0,
                success_rate_trend: 0,
                efficiency_trend: 0
            }
        };
    }

    getEmptyUtilizationData() {
        return {
            total_call_minutes: 0,
            business_days_in_period: 0,
            utilization_percentage: 0,
            avg_minutes_per_day: 0,
            busiest_day: null,
            call_distribution: {
                morning: { calls: 0, percentage: 0 },
                afternoon: { calls: 0, percentage: 0 },
                evening: { calls: 0, percentage: 0 },
                night: { calls: 0, percentage: 0 }
            },
            availability_score: 0
        };
    }

    getEmptyPhoneNumberAnalytics() {
        return {
            phone_number: null,
            phone_number_details: null,
            performance: {
                total_calls: 0,
                successful_calls: 0,
                success_rate: 0,
                total_duration_minutes: 0,
                avg_call_duration: 0,
                calls_per_day: 0
            },
            cost_analysis: {
                monthly_cost: 0,
                cost_per_call: 0,
                cost_per_minute: 0,
                efficiency_rating: 'unknown',
                total_minutes_used: 0
            },
            usage_patterns: {
                hourly_distribution: [],
                daily_distribution: [],
                peak_usage_times: []
            }
        };
    }

    getEmptyReceptionistMetrics() {
        return {
            voicemail_handling: {
                total_voicemails: 0,
                processed_voicemails: 0,
                processing_rate: 0,
                avg_response_time: 0
            },
            transfer_performance: {
                total_transfers: 0,
                successful_transfers: 0,
                transfer_success_rate: 0,
                avg_transfer_time: 0
            },
            receptionist_specific_score: 0
        };
    }

    getEmptyPhoneBookAnalytics() {
        return {
            total_entries: 0,
            total_usage: 0,
            transfer_success_rate: 0,
            most_used_entries: [],
            usage_frequency: 0,
            phone_book_health_score: 0
        };
    }

    getEmptyTranscriptAnalytics() {
        return {
            summary: {
                total_calls_with_transcripts: 0,
                transcript_availability_rate: 0,
                avg_call_duration: 0,
                campaign_calls_with_transcripts: 0,
                successful_campaign_transcripts: 0
            },
            distribution: {
                by_day: [],
                by_hour: []
            },
            campaign_metrics: {
                total_campaign_transcripts: 0,
                successful_campaign_transcripts: 0,
                campaign_success_rate: 0
            },
            quality_indicators: {
                calls_with_analysis: 0,
                avg_confidence_score: 0,
                disposition_breakdown: {}
            }
        };
    }
}

export default OrganizationalAnalyticsService;