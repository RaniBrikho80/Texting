import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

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

class SystemMetricsService {
    async getSystemMetrics() {
        try {
            const [
                organizationMetrics,
                userMetrics,
                callMetrics,
                revenueMetrics,
                healthMetrics,
                recentActivity
            ] = await Promise.all([
                this.getOrganizationMetrics(),
                this.getUserMetrics(),
                this.getCallMetrics(),
                this.getRevenueMetrics(),
                this.getHealthMetrics(),
                this.getRecentActivity()
            ]);

            return {
                ...organizationMetrics,
                ...userMetrics,
                ...callMetrics,
                ...revenueMetrics,
                ...healthMetrics,
                recentActivity,
                trends: {
                    organizations: await this.calculateTrend('organizations'),
                    users: await this.calculateTrend('users'),
                    calls: await this.calculateTrend('calls'),
                    revenue: await this.calculateTrend('revenue')
                }
            };
        } catch (error) {
            console.error('[SystemMetricsService] Error getting system metrics:', error);
            throw error;
        }
    }

    async getOrganizationMetrics() {
        try {
            const { count: totalOrganizations, error: countError } = await supabase
                .from('organizations')
                .select('*', { count: 'exact', head: true });

            if (countError) {
                console.error('[SystemMetricsService] Error counting organizations:', countError);
            }

            const { count: activeOrganizations, error: activeError } = await supabase
                .from('organizations')
                .select('*', { count: 'exact', head: true })
                .eq('status', 'active');

            if (activeError) {
                console.error('[SystemMetricsService] Error counting active organizations:', activeError);
            }

            return {
                totalOrganizations: totalOrganizations || 0,
                activeOrganizations: activeOrganizations || 0
            };
        } catch (error) {
            console.error('[SystemMetricsService] Error getting organization metrics:', error);
            return { totalOrganizations: 0, activeOrganizations: 0 };
        }
    }

    async getUserMetrics() {
        try {
            const { count: totalUsers, error: countError } = await supabase
                .from('users')
                .select('*', { count: 'exact', head: true });

            if (countError) {
                console.error('[SystemMetricsService] Error counting users:', countError);
            }

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const { count: activeUsers, error: activeError } = await supabase
                .from('users')
                .select('*', { count: 'exact', head: true })
                .gte('last_sign_in_at', today.toISOString());

            if (activeError) {
                console.error('[SystemMetricsService] Error counting active users:', activeError);
            }

            return {
                totalUsers: totalUsers || 0,
                activeUsers: activeUsers || 0
            };
        } catch (error) {
            console.error('[SystemMetricsService] Error getting user metrics:', error);
            return { totalUsers: 0, activeUsers: 0 };
        }
    }

    async getCallMetrics() {
        try {
            const { count: totalCalls, error: countError } = await supabase
                .from('calls')
                .select('*', { count: 'exact', head: true });

            if (countError) {
                console.error('[SystemMetricsService] Error counting calls:', countError);
            }

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const { count: callsToday, error: todayError } = await supabase
                .from('calls')
                .select('*', { count: 'exact', head: true })
                .gte('created_at', today.toISOString());

            if (todayError) {
                console.error('[SystemMetricsService] Error counting calls today:', todayError);
            }

            return {
                totalCalls: totalCalls || 0,
                callsToday: callsToday || 0
            };
        } catch (error) {
            console.error('[SystemMetricsService] Error getting call metrics:', error);
            return { totalCalls: 0, callsToday: 0 };
        }
    }

    async getRevenueMetrics() {
        try {
            const now = new Date();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

            const { data: monthlyTopUps, error: topUpError } = await supabase
                .from('balance_transactions')
                .select('amount, reference_type')
                .eq('transaction_type', 'credit')
                .gte('created_at', startOfMonth.toISOString())
                .not('reference_type', 'eq', 'promotional_credit');

            if (topUpError) {
                console.error('[SystemMetricsService] Error fetching monthly top-ups:', topUpError);
            }

            let monthlyTopUpRevenue = 0;
            if (monthlyTopUps) {
                monthlyTopUpRevenue = monthlyTopUps.reduce((sum, tx) => sum + Math.abs(parseFloat(tx.amount) || 0), 0);
            }

            const { data: subscriptions, error: subError } = await supabase
                .from('organization_subscriptions')
                .select('subscription_plan_id, status')
                .in('status', ['active', 'trialing']);

            if (subError) {
                console.error('[SystemMetricsService] Error fetching subscriptions:', subError);
            }

            let monthlySubscriptionRevenue = 0;
            if (subscriptions && subscriptions.length > 0) {
                const planIds = [...new Set(subscriptions.map(s => s.subscription_plan_id).filter(Boolean))];
                
                if (planIds.length > 0) {
                    const { data: plans, error: planError } = await supabase
                        .from('subscription_plans')
                        .select('id, price_monthly')
                        .in('id', planIds);

                    if (!planError && plans) {
                        const planPriceMap = {};
                        plans.forEach(p => {
                            planPriceMap[p.id] = parseFloat(p.price_monthly) || 0;
                        });

                        subscriptions.forEach(sub => {
                            if (sub.subscription_plan_id && planPriceMap[sub.subscription_plan_id]) {
                                monthlySubscriptionRevenue += planPriceMap[sub.subscription_plan_id];
                            }
                        });
                    }
                }
            }

            const monthlyRevenue = monthlyTopUpRevenue + monthlySubscriptionRevenue;

            const { data: allTopUps, error: allTopUpError } = await supabase
                .from('balance_transactions')
                .select('amount')
                .eq('transaction_type', 'credit')
                .not('reference_type', 'eq', 'promotional_credit');

            let totalTopUpRevenue = 0;
            if (!allTopUpError && allTopUps) {
                totalTopUpRevenue = allTopUps.reduce((sum, tx) => sum + Math.abs(parseFloat(tx.amount) || 0), 0);
            }

            return {
                monthlyRecurringRevenue: Math.round(monthlySubscriptionRevenue * 100) / 100,
                monthlyTopUpRevenue: Math.round(monthlyTopUpRevenue * 100) / 100,
                monthlyRevenue: Math.round(monthlyRevenue * 100) / 100,
                totalRevenue: Math.round(totalTopUpRevenue * 100) / 100
            };
        } catch (error) {
            console.error('[SystemMetricsService] Error getting revenue metrics:', error);
            return { monthlyRecurringRevenue: 0, monthlyTopUpRevenue: 0, monthlyRevenue: 0, totalRevenue: 0 };
        }
    }

    async getHealthMetrics() {
        try {
            const startTime = Date.now();
            const { data, error } = await supabase
                .from('organizations')
                .select('id')
                .limit(1);
            const apiResponseTime = Date.now() - startTime;

            const databaseStatus = error ? 'critical' : 'healthy';
            const serverStatus = 'healthy';

            const { count: errorCount } = await supabase
                .from('error_logs')
                .select('*', { count: 'exact', head: true })
                .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

            const { count: totalRequests } = await supabase
                .from('api_logs')
                .select('*', { count: 'exact', head: true })
                .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

            let errorRate = 0;
            if (totalRequests && totalRequests > 0) {
                errorRate = Math.round(((errorCount || 0) / totalRequests) * 100 * 100) / 100;
            }

            return {
                serverStatus,
                databaseStatus,
                apiResponseTime,
                errorRate
            };
        } catch (error) {
            console.error('[SystemMetricsService] Error getting health metrics:', error);
            return {
                serverStatus: 'warning',
                databaseStatus: 'warning',
                apiResponseTime: 0,
                errorRate: 0
            };
        }
    }

    async getRecentActivity(limit = 10) {
        try {
            const activities = [];

            const { data: recentOrgs, error: orgError } = await supabase
                .from('organizations')
                .select('id, name, created_at')
                .order('created_at', { ascending: false })
                .limit(5);

            if (!orgError && recentOrgs) {
                recentOrgs.forEach(org => {
                    activities.push({
                        type: 'organization_created',
                        message: `New organization "${org.name}" created`,
                        timestamp: org.created_at,
                        color: 'green'
                    });
                });
            }

            const { data: recentUsers, error: userError } = await supabase
                .from('users')
                .select('id, email, created_at')
                .order('created_at', { ascending: false })
                .limit(5);

            if (!userError && recentUsers) {
                recentUsers.forEach(user => {
                    const username = user.email ? user.email.split('@')[0] : 'User';
                    activities.push({
                        type: 'user_created',
                        message: `New user "${username}" registered`,
                        timestamp: user.created_at,
                        color: 'blue'
                    });
                });
            }

            const { data: recentCampaigns, error: campError } = await supabase
                .from('outbound_campaigns')
                .select('id, name, created_at, status')
                .order('created_at', { ascending: false })
                .limit(5);

            if (!campError && recentCampaigns) {
                recentCampaigns.forEach(campaign => {
                    activities.push({
                        type: 'campaign_created',
                        message: `Campaign "${campaign.name}" created`,
                        timestamp: campaign.created_at,
                        color: 'purple'
                    });
                });
            }

            activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

            return activities.slice(0, limit);
        } catch (error) {
            console.error('[SystemMetricsService] Error getting recent activity:', error);
            return [];
        }
    }

    async calculateTrend(metricType) {
        try {
            const now = new Date();
            const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

            let tableName, dateField;
            switch (metricType) {
                case 'organizations':
                    tableName = 'organizations';
                    dateField = 'created_at';
                    break;
                case 'users':
                    tableName = 'users';
                    dateField = 'created_at';
                    break;
                case 'calls':
                    tableName = 'calls';
                    dateField = 'created_at';
                    break;
                case 'revenue':
                    return await this.calculateRevenueTrend(thirtyDaysAgo, sixtyDaysAgo);
                default:
                    return 0;
            }

            const { count: currentPeriod } = await supabase
                .from(tableName)
                .select('*', { count: 'exact', head: true })
                .gte(dateField, thirtyDaysAgo.toISOString());

            const { count: previousPeriod } = await supabase
                .from(tableName)
                .select('*', { count: 'exact', head: true })
                .gte(dateField, sixtyDaysAgo.toISOString())
                .lt(dateField, thirtyDaysAgo.toISOString());

            if (!previousPeriod || previousPeriod === 0) {
                return currentPeriod > 0 ? 100 : 0;
            }

            const trend = Math.round(((currentPeriod - previousPeriod) / previousPeriod) * 100);
            return trend;
        } catch (error) {
            console.error(`[SystemMetricsService] Error calculating trend for ${metricType}:`, error);
            return 0;
        }
    }

    async calculateRevenueTrend(thirtyDaysAgo, sixtyDaysAgo) {
        try {
            const { data: currentPeriodTx, error: currentError } = await supabase
                .from('balance_transactions')
                .select('amount')
                .eq('transaction_type', 'credit')
                .not('reference_type', 'eq', 'promotional_credit')
                .gte('created_at', thirtyDaysAgo.toISOString());

            const { data: previousPeriodTx, error: prevError } = await supabase
                .from('balance_transactions')
                .select('amount')
                .eq('transaction_type', 'credit')
                .not('reference_type', 'eq', 'promotional_credit')
                .gte('created_at', sixtyDaysAgo.toISOString())
                .lt('created_at', thirtyDaysAgo.toISOString());

            if (currentError || prevError) {
                console.error('[SystemMetricsService] Error calculating revenue trend');
                return 0;
            }

            const currentRevenue = currentPeriodTx ? 
                currentPeriodTx.reduce((sum, tx) => sum + Math.abs(parseFloat(tx.amount) || 0), 0) : 0;
            const previousRevenue = previousPeriodTx ? 
                previousPeriodTx.reduce((sum, tx) => sum + Math.abs(parseFloat(tx.amount) || 0), 0) : 0;

            if (previousRevenue === 0) {
                return currentRevenue > 0 ? 100 : 0;
            }

            return Math.round(((currentRevenue - previousRevenue) / previousRevenue) * 100);
        } catch (error) {
            console.error('[SystemMetricsService] Error calculating revenue trend:', error);
            return 0;
        }
    }
}

export default new SystemMetricsService();
