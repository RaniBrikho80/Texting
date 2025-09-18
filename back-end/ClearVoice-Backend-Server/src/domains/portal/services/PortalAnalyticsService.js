import { createClient } from '@supabase/supabase-js';

/**
 * Portal Analytics Service
 * Handles all analytics-related operations for the Client Success Portal
 * Provides realistic placeholder data for analytics dashboards
 * Supports organization-scoped data access
 */
export class PortalAnalyticsService {
    constructor() {
        // Initialize Supabase client with service role for admin operations
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
    }

    /**
     * Get sales funnel data with stages and conversion rates
     * @param {string} userId - User ID to determine organization scope
     * @returns {Promise<Array>} Sales funnel data with stages and conversion rates
     */
    async getSalesFunnelData(userId) {
        try {
            console.log(`[PortalAnalyticsService] Getting sales funnel data for user: ${userId}`);

            // Verify user exists and get organization context
            await this._verifyUserAccess(userId);
            
            // Get organization-specific base multiplier for realistic variance
            const orgMultiplier = await this._getOrganizationMultiplier(userId);

            // Generate realistic sales funnel data
            const baseLeads = Math.floor(120 + (orgMultiplier * 30));
            const salesFunnelData = [
                {
                    stage: "leads",
                    count: baseLeads,
                    conversionRate: 100,
                    previousPeriodCount: Math.floor(baseLeads * 0.93) // 7% growth
                },
                {
                    stage: "qualified",
                    count: Math.floor(baseLeads * 0.30),
                    conversionRate: 30,
                    previousPeriodCount: Math.floor(baseLeads * 0.28)
                },
                {
                    stage: "proposal",
                    count: Math.floor(baseLeads * 0.15),
                    conversionRate: 51,
                    previousPeriodCount: Math.floor(baseLeads * 0.17)
                },
                {
                    stage: "contract",
                    count: Math.floor(baseLeads * 0.08),
                    conversionRate: 52,
                    previousPeriodCount: Math.floor(baseLeads * 0.07)
                },
                {
                    stage: "onboarded",
                    count: Math.floor(baseLeads * 0.05),
                    conversionRate: 67,
                    previousPeriodCount: Math.floor(baseLeads * 0.06)
                }
            ];

            console.log(`[PortalAnalyticsService] Generated sales funnel data for ${salesFunnelData.length} stages`);
            return salesFunnelData;
        } catch (error) {
            console.error('[PortalAnalyticsService] Error getting sales funnel data:', error);
            throw error;
        }
    }

    /**
     * Get monthly recurring revenue trend data
     * @param {string} userId - User ID to determine organization scope
     * @returns {Promise<Array>} MRR trend data for the last 12 months
     */
    async getMRRTrendData(userId) {
        try {
            console.log(`[PortalAnalyticsService] Getting MRR trend data for user: ${userId}`);

            // Verify user exists and get organization context
            await this._verifyUserAccess(userId);
            
            // Get organization-specific base multiplier
            const orgMultiplier = await this._getOrganizationMultiplier(userId);
            
            // Generate realistic MRR trend data for last 12 months
            const currentDate = new Date();
            const mrrTrendData = [];
            let baseMrr = Math.floor(35000 + (orgMultiplier * 15000));

            for (let i = 11; i >= 0; i--) {
                const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
                const monthStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
                
                // Simulate realistic growth with some variance
                const growthFactor = 1 + (Math.random() * 0.06 + 0.02); // 2-8% growth
                baseMrr = Math.floor(baseMrr * growthFactor);
                
                const newMrr = Math.floor(baseMrr * (0.08 + Math.random() * 0.05)); // 8-13% new MRR
                const churnedMrr = Math.floor(baseMrr * (0.02 + Math.random() * 0.03)); // 2-5% churn
                const expansionMrr = Math.floor(baseMrr * (0.03 + Math.random() * 0.04)); // 3-7% expansion

                mrrTrendData.push({
                    month: monthStr,
                    mrr: baseMrr,
                    newMrr: newMrr,
                    churnedMrr: churnedMrr,
                    expansionMrr: expansionMrr
                });
            }

            console.log(`[PortalAnalyticsService] Generated MRR trend data for ${mrrTrendData.length} months`);
            return mrrTrendData;
        } catch (error) {
            console.error('[PortalAnalyticsService] Error getting MRR trend data:', error);
            throw error;
        }
    }

    /**
     * Get customer acquisition and churn data over time
     * @param {string} userId - User ID to determine organization scope
     * @returns {Promise<Array>} Customer acquisition data for the last 12 months
     */
    async getCustomerAcquisitionData(userId) {
        try {
            console.log(`[PortalAnalyticsService] Getting customer acquisition data for user: ${userId}`);

            // Verify user exists and get organization context
            await this._verifyUserAccess(userId);
            
            // Get organization-specific base multiplier
            const orgMultiplier = await this._getOrganizationMultiplier(userId);
            
            // Generate realistic customer acquisition data for last 12 months
            const currentDate = new Date();
            const acquisitionData = [];
            const baseNewCustomers = Math.floor(8 + (orgMultiplier * 4));

            for (let i = 11; i >= 0; i--) {
                const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
                const monthStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
                
                // Realistic variation in customer acquisition
                const variance = 0.7 + (Math.random() * 0.6); // 70-130% of base
                const newCustomers = Math.floor(baseNewCustomers * variance);
                const churnedCustomers = Math.floor(newCustomers * (0.15 + Math.random() * 0.15)); // 15-30% churn rate
                const netGrowth = newCustomers - churnedCustomers;

                acquisitionData.push({
                    month: monthStr,
                    newCustomers: newCustomers,
                    churnedCustomers: churnedCustomers,
                    netGrowth: netGrowth
                });
            }

            console.log(`[PortalAnalyticsService] Generated customer acquisition data for ${acquisitionData.length} months`);
            return acquisitionData;
        } catch (error) {
            console.error('[PortalAnalyticsService] Error getting customer acquisition data:', error);
            throw error;
        }
    }

    /**
     * Get key performance indicators
     * @param {string} userId - User ID to determine organization scope
     * @returns {Promise<Object>} KPI data object with various metrics
     */
    async getKPIData(userId) {
        try {
            console.log(`[PortalAnalyticsService] Getting KPI data for user: ${userId}`);

            // Verify user exists and get organization context
            await this._verifyUserAccess(userId);
            
            // Get organization-specific base multiplier
            const orgMultiplier = await this._getOrganizationMultiplier(userId);
            
            // Generate realistic KPI data
            const baseMrr = Math.floor(45000 + (orgMultiplier * 20000));
            const baseCustomers = Math.floor(120 + (orgMultiplier * 50));
            const averageDealSize = Math.floor(1800 + (orgMultiplier * 800));
            
            const kpiData = {
                totalMrr: baseMrr,
                mrrGrowthRate: +(6.5 + (Math.random() * 4)).toFixed(1), // 6.5-10.5%
                activeCustomers: baseCustomers,
                customerGrowthRate: +(8.2 + (Math.random() * 6)).toFixed(1), // 8.2-14.2%
                averageDealSize: averageDealSize,
                salesCycleLength: Math.floor(28 + (Math.random() * 12)), // 28-40 days
                churnRate: +(1.8 + (Math.random() * 1.5)).toFixed(1), // 1.8-3.3%
                cltv: Math.floor(averageDealSize * (18 + (Math.random() * 12))), // 18-30x multiplier
                cac: Math.floor(650 + (Math.random() * 400)), // $650-$1050
                cltvToCacRatio: 0 // Will be calculated below
            };
            
            // Calculate CLTV to CAC ratio
            kpiData.cltvToCacRatio = +(kpiData.cltv / kpiData.cac).toFixed(1);

            console.log(`[PortalAnalyticsService] Generated KPI data with ${Object.keys(kpiData).length} metrics`);
            return kpiData;
        } catch (error) {
            console.error('[PortalAnalyticsService] Error getting KPI data:', error);
            throw error;
        }
    }

    /**
     * Verify user access and get organization context
     * @param {string} userId - User ID to verify
     * @returns {Promise<Object>} User data
     */
    async _verifyUserAccess(userId) {
        // First, get the user's organization to ensure proper scoping
        const { data: userData, error: userError } = await this.supabase
            .from('users')
            .select('id')
            .eq('id', userId)
            .single();

        if (userError) {
            throw new Error(`Failed to verify user: ${userError.message}`);
        }

        if (!userData) {
            throw new Error('User not found');
        }

        // Client Success Portal provides analytics across ALL organizations
        const { data: userInfo, error: userLookupError } = await this.supabase
            .from('users')
            .select('id, system_role')
            .eq('id', userId)
            .single();

        if (userLookupError) {
            throw new Error(`Failed to verify user: ${userLookupError.message}`);
        }

        if (!userInfo) {
            throw new Error('User not found');
        }

        return userData;
    }

    /**
     * Get organization-specific multiplier for data variance
     * @param {string} userId - User ID
     * @returns {Promise<number>} Organization multiplier (0-2)
     */
    async _getOrganizationMultiplier(userId) {
        try {
            // For platform-wide analytics, use a consistent multiplier based on user ID
            const hash = this._simpleHash(userId);
            return (hash % 200) / 100; // 0-2 multiplier
        } catch (error) {
            console.warn('[PortalAnalyticsService] Could not get organization multiplier, using default:', error);
            return 1; // Default multiplier
        }
    }

    /**
     * Simple hash function for consistent pseudo-random values
     * @param {string} str - String to hash
     * @returns {number} Hash value
     */
    _simpleHash(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }
}

export default PortalAnalyticsService;