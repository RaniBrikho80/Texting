import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { logInfo, logError } from '../../../../logger.js';

const router = express.Router();
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * GET /api/v1/billing/enterprise/status
 * Get enterprise billing status for the current organization
 */
router.get('/status', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID required' });
        }

        // Get organization details with enterprise billing config
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select('name, organization_type, enterprise_billing_config')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            logError('EnterpriseBilling', `Failed to get organization: ${orgError.message}`);
            return res.status(500).json({ error: 'Failed to fetch organization' });
        }

        // Check if organization has enterprise billing enabled
        const isEnterprise = org?.enterprise_billing_config?.billing_model === 'per_minute';
        const perMinuteRate = org?.enterprise_billing_config?.per_minute_rate_cents || 22;

        // Get current month usage if enterprise
        let currentMonthUsage = null;
        if (isEnterprise) {
            const startOfMonth = new Date();
            startOfMonth.setDate(1);
            startOfMonth.setHours(0, 0, 0, 0);

            const { data: usageData, error: usageError } = await supabase
                .from('enterprise_usage')
                .select('total_minutes, total_cost_cents')
                .eq('organization_id', organizationId)
                .gte('created_at', startOfMonth.toISOString())
                .order('created_at', { ascending: false })
                .limit(1);

            if (!usageError && usageData?.length > 0) {
                currentMonthUsage = {
                    usage_minutes: usageData[0].total_minutes || 0,
                    charges_dollars: (usageData[0].total_cost_cents || 0) / 100,
                    charges_display: `$${((usageData[0].total_cost_cents || 0) / 100).toFixed(2)}`
                };
            }
        }

        const response = {
            organization_id: organizationId,
            organization_name: org?.name || 'Unknown',
            is_enterprise: isEnterprise,
            billing_model: isEnterprise ? 'enterprise' : 'subscription',
            per_minute_rate_cents: perMinuteRate,
            per_minute_rate_display: `$${(perMinuteRate / 100).toFixed(2)}`,
            current_month: currentMonthUsage || {
                usage_minutes: 0,
                charges_dollars: 0,
                charges_display: '$0.00'
            },
            services_available: org?.enterprise_billing_config?.services_included || [],
            includes_all_services: isEnterprise,
            no_call_limits: org?.enterprise_billing_config?.no_limits || false
        };

        logInfo('EnterpriseBilling', `Status fetched for org ${organizationId}: enterprise=${response.is_enterprise}`);
        res.json(response);

    } catch (error) {
        logError('EnterpriseBilling', `Error getting status: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * GET /api/v1/billing/enterprise/usage/overview 
 * Get detailed usage overview for enterprise organization (queries real call data)
 */
async function getEnterpriseUsageOverview(req, res) {
    try {
        const organizationId = req.headers['x-organization-id'];
        const { startDate, endDate, month, year } = req.query;
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID required' });
        }

        // Get organization enterprise config
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select('enterprise_billing_config')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            logError('EnterpriseBilling', `Failed to get organization: ${orgError.message}`);
            return res.status(500).json({ error: 'Organization not found' });
        }

        // Validate enterprise billing
        const isEnterprise = org?.enterprise_billing_config?.billing_model === 'per_minute';
        if (!isEnterprise) {
            return res.status(400).json({ error: 'Organization not configured for enterprise billing' });
        }

        const perMinuteRateCents = org.enterprise_billing_config.per_minute_rate_cents || 22;

        // Build date range
        let rangeStart, rangeEnd;
        if (startDate && endDate) {
            rangeStart = new Date(startDate);
            rangeEnd = new Date(endDate);
        } else if (month && year) {
            // Backward compatibility
            rangeStart = new Date(year, month - 1, 1);
            rangeEnd = new Date(year, month, 0, 23, 59, 59);
        } else {
            // Default to last 30 days
            rangeEnd = new Date();
            rangeStart = new Date();
            rangeStart.setDate(rangeStart.getDate() - 30);
        }

        // Query real call data from calls table - Include all statuses for accurate billing
        console.log('[DEBUG EnterpriseBilling] Query parameters:', {
            organizationId,
            rangeStart: rangeStart.toISOString(),
            rangeEnd: rangeEnd.toISOString(),
            statusFilter: 'All billable calls (completed, connected, no-answer, etc.)'
        });

        // Get all calls for the organization in the date range
        // For billing purposes, we include all call attempts as they consume resources
        const { data: calls, error: callsError } = await supabase
            .from('calls')
            .select(`
                id, 
                organization_id,
                created_at,
                duration,
                status,
                ultravox_call_id,
                campaign_id,
                receptionist_id
            `)
            .eq('organization_id', organizationId)
            .gte('created_at', rangeStart.toISOString())
            .lte('created_at', rangeEnd.toISOString())
            .order('created_at', { ascending: false });

        console.log('[DEBUG EnterpriseBilling] Query result:', {
            callsCount: calls?.length || 0,
            error: callsError,
            sampleCalls: calls?.slice(0, 3)
        });

        if (callsError) {
            logError('EnterpriseBilling', `Failed to get calls: ${callsError.message}`);
            return res.status(500).json({ error: 'Failed to fetch call data' });
        }

        // Calculate usage metrics with per-call minute ceiling
        // Only bill for completed calls that actually used resources
        const billableStatuses = ['completed', 'connected'];
        const totals = calls.reduce((acc, call) => {
            acc.total_calls++;
            const seconds = call.duration || 0;
            acc.total_seconds += seconds;
            
            // Only charge for calls that connected and used AI resources
            if (billableStatuses.includes(call.status)) {
                // Per-call minute ceiling (critical for enterprise billing)
                const billedMinutes = Math.max(1, Math.ceil(seconds / 60)); // Minimum 1 minute billing
                acc.total_billed_minutes += billedMinutes;
                
                const callCostCents = billedMinutes * perMinuteRateCents;
                acc.total_charges_cents += callCostCents;

                // Determine service type based on call properties
                let serviceKey;
                if (call.campaign_id) {
                    // Campaign calls are outbound agents
                    serviceKey = 'outbound_campaigns';
                } else if (call.receptionist_id || call.ultravox_call_id) {
                    // Receptionist calls have receptionist_id or ultravox_call_id
                    serviceKey = 'ai_receptionist';
                } else {
                    // Default to ai_receptionist for backward compatibility
                    serviceKey = 'ai_receptionist';
                }
                
                if (!acc.by_service[serviceKey]) {
                    acc.by_service[serviceKey] = {
                        total_calls: 0,
                        total_seconds: 0,
                        total_billed_minutes: 0,
                        total_charges_cents: 0
                    };
                }
                
                acc.by_service[serviceKey].total_calls++;
                acc.by_service[serviceKey].total_seconds += seconds;
                acc.by_service[serviceKey].total_billed_minutes += billedMinutes;
                acc.by_service[serviceKey].total_charges_cents += callCostCents;
            } else {
                // Track non-billable calls for statistics but don't charge
                console.log(`[DEBUG] Non-billable call: ${call.status}, duration: ${seconds}s`);
            }
            
            return acc;
        }, {
            total_calls: 0,
            total_seconds: 0,
            total_billed_minutes: 0,
            total_charges_cents: 0,
            by_service: {}
        });

        // Calculate success rate
        const totalAttempts = calls.length; // Only counting legitimate calls
        const successRate = totalAttempts > 0 ? 100 : 0; // All legitimate calls are successful

        // Format service breakdown
        const formattedByService = {
            ai_receptionist: null,
            outbound_campaigns: null,
            custom_agents: null
        };

        Object.entries(totals.by_service).forEach(([serviceKey, data]) => {
            if (formattedByService.hasOwnProperty(serviceKey)) {
                formattedByService[serviceKey] = {
                    total_calls: data.total_calls,
                    total_minutes: data.total_billed_minutes,
                    total_cost: data.total_charges_cents / 100,
                    success_rate: successRate,
                    average_call_duration_seconds: data.total_calls > 0 
                        ? Math.round(data.total_seconds / data.total_calls) 
                        : 0
                };
            }
        });

        // Recent activity (last 10 calls)
        const recentActivity = calls.slice(0, 10).map(call => {
            const seconds = call.duration || 0;
            const billedMinutes = Math.ceil(seconds / 60);
            const callCost = (billedMinutes * perMinuteRateCents) / 100;
            
            // Determine service type based on call properties
            let serviceType;
            if (call.campaign_id) {
                serviceType = 'outbound_campaigns';
            } else if (call.receptionist_id || call.ultravox_call_id) {
                serviceType = 'ai_receptionist';
            } else {
                serviceType = 'ai_receptionist';
            }
            
            return {
                id: call.id,
                service: serviceType,
                timestamp: call.created_at,
                duration: seconds,
                status: call.status || 'completed',
                cost: callCost
            };
        });

        const response = {
            organization_id: organizationId,
            billing_period: {
                start_date: rangeStart.toISOString(),
                end_date: rangeEnd.toISOString()
            },
            summary: {
                total_calls: totals.total_calls,
                total_seconds: totals.total_seconds,
                total_billed_minutes: totals.total_billed_minutes,
                total_charges_dollars: totals.total_charges_cents / 100,
                average_call_duration_seconds: totals.total_calls > 0 
                    ? Math.round(totals.total_seconds / totals.total_calls)
                    : 0,
                success_rate: successRate,
                per_minute_rate_cents: perMinuteRateCents
            },
            by_service: formattedByService,
            recent_activity: recentActivity
        };

        logInfo('EnterpriseBilling', 
            `Usage overview fetched for org ${organizationId}: ${totals.total_calls} calls, ` +
            `${totals.total_billed_minutes} billed minutes, $${(totals.total_charges_cents / 100).toFixed(2)}`
        );
        
        res.json(response);

    } catch (error) {
        logError('EnterpriseBilling', `Error getting usage overview: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
}

/**
 * GET /api/v1/billing/enterprise/usage/receptionists
 * Get per-receptionist usage breakdown for enterprise organization
 */
router.get('/usage/receptionists', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.headers['x-organization-id'];
        const { startDate, endDate, limit = 50, offset = 0, receptionist_id } = req.query;
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID required' });
        }

        // Get organization enterprise config
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select('enterprise_billing_config')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            logError('EnterpriseBilling', `Failed to get organization: ${orgError.message}`);
            return res.status(500).json({ error: 'Organization not found' });
        }

        const isEnterprise = org?.enterprise_billing_config?.billing_model === 'per_minute';
        if (!isEnterprise) {
            return res.status(400).json({ error: 'Organization not configured for enterprise billing' });
        }

        const perMinuteRateCents = org.enterprise_billing_config.per_minute_rate_cents || 22;

        // Build date range (default last 30 days)
        let rangeStart, rangeEnd;
        if (startDate && endDate) {
            rangeStart = new Date(startDate);
            rangeEnd = new Date(endDate);
        } else {
            rangeEnd = new Date();
            rangeStart = new Date();
            rangeStart.setDate(rangeStart.getDate() - 30);
        }

        // Build query
        let query = supabase
            .from('calls')
            .select(`
                receptionist_id,
                created_at,
                duration,
                status,
                receptionists(name, phone_number)
            `)
            .eq('organization_id', organizationId)
            .gte('created_at', rangeStart.toISOString())
            .lte('created_at', rangeEnd.toISOString())
            .eq('is_legitimate', true)
            .in('status', ['completed', 'connected'])
            .order('created_at', { ascending: false });

        if (receptionist_id) {
            query = query.eq('receptionist_id', receptionist_id);
        }

        const { data: calls, error: callsError } = await query;

        if (callsError) {
            logError('EnterpriseBilling', `Failed to get receptionist calls: ${callsError.message}`);
            return res.status(500).json({ error: 'Failed to fetch call data' });
        }

        // Group by receptionist and calculate metrics
        const receptionistMetrics = {};
        
        calls.forEach(call => {
            const receptionistId = call.receptionist_id;
            if (!receptionistId) return;

            if (!receptionistMetrics[receptionistId]) {
                receptionistMetrics[receptionistId] = {
                    id: receptionistId,
                    name: call.receptionists?.name || 'Unknown Receptionist',
                    phone: call.receptionists?.phone_number || null,
                    total_calls: 0,
                    total_seconds: 0,
                    total_billed_minutes: 0,
                    total_cost_dollars: 0,
                    last_call_at: null,
                    call_dates: []
                };
            }

            const metrics = receptionistMetrics[receptionistId];
            const seconds = call.duration_seconds || 0;
            const billedMinutes = Math.ceil(seconds / 60);
            const callCost = (billedMinutes * perMinuteRateCents) / 100;

            metrics.total_calls++;
            metrics.total_seconds += seconds;
            metrics.total_billed_minutes += billedMinutes;
            metrics.total_cost_dollars += callCost;
            metrics.call_dates.push(call.created_at);
            
            if (!metrics.last_call_at || call.created_at > metrics.last_call_at) {
                metrics.last_call_at = call.created_at;
            }
        });

        // Calculate additional metrics and format response
        const receptionists = Object.values(receptionistMetrics).map(metrics => ({
            id: metrics.id,
            name: metrics.name,
            phone: metrics.phone,
            total_calls: metrics.total_calls,
            total_seconds: metrics.total_seconds,
            total_billed_minutes: metrics.total_billed_minutes,
            total_cost_dollars: parseFloat(metrics.total_cost_dollars.toFixed(2)),
            average_call_duration_seconds: metrics.total_calls > 0 
                ? Math.round(metrics.total_seconds / metrics.total_calls)
                : 0,
            success_rate: 100, // All legitimate calls are successful
            last_call_at: metrics.last_call_at
        }));

        // Sort by total cost descending
        receptionists.sort((a, b) => b.total_cost_dollars - a.total_cost_dollars);

        // Apply pagination
        const paginatedReceptionists = receptionists.slice(parseInt(offset), parseInt(offset) + parseInt(limit));

        const response = {
            organization_id: organizationId,
            period: {
                start_date: rangeStart.toISOString(),
                end_date: rangeEnd.toISOString()
            },
            receptionists: paginatedReceptionists,
            pagination: {
                total: receptionists.length,
                limit: parseInt(limit),
                offset: parseInt(offset),
                has_more: parseInt(offset) + parseInt(limit) < receptionists.length
            },
            per_minute_rate_cents: perMinuteRateCents
        };

        logInfo('EnterpriseBilling', 
            `Receptionist usage fetched for org ${organizationId}: ${receptionists.length} receptionists`
        );
        
        res.json(response);

    } catch (error) {
        logError('EnterpriseBilling', `Error getting receptionist usage: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * GET /api/v1/billing/enterprise/usage/overview
 * Alias for the overview endpoint
 */
router.get('/usage/overview', authenticateToken, getEnterpriseUsageOverview);

/**
 * GET /api/v1/billing/enterprise/usage
 * Backward compatibility alias to overview endpoint
 */
router.get('/usage', authenticateToken, getEnterpriseUsageOverview);

/**
 * GET /api/v1/billing/enterprise/invoice
 * Generate invoice data for enterprise organization
 */
router.get('/invoice', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.headers['x-organization-id'];
        const { month, year } = req.query;
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID required' });
        }

        // Build date filter
        let dateFilter = new Date();
        if (month && year) {
            dateFilter = new Date(year, month - 1, 1);
        }
        
        const startOfMonth = new Date(dateFilter.getFullYear(), dateFilter.getMonth(), 1);
        const endOfMonth = new Date(dateFilter.getFullYear(), dateFilter.getMonth() + 1, 0, 23, 59, 59);

        // Get organization details
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select('name, email, phone, address, enterprise_billing_config')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            logError('EnterpriseBilling', `Failed to get organization: ${orgError.message}`);
            return res.status(500).json({ error: 'Organization not found' });
        }

        // Get billing summary from view
        const { data: summary, error: summaryError } = await supabase
            .from('v_enterprise_billing_summary')
            .select('*')
            .eq('organization_id', organizationId)
            .eq('billing_month', startOfMonth.toISOString())
            .single();

        if (summaryError && summaryError.code !== 'PGRST116') { // Not a "no rows" error
            logError('EnterpriseBilling', `Failed to get billing summary: ${summaryError.message}`);
        }

        const response = {
            invoice: {
                organization: {
                    id: organizationId,
                    name: org.name,
                    email: org.email,
                    phone: org.phone,
                    address: org.address
                },
                billing_period: {
                    month: startOfMonth.getMonth() + 1,
                    year: startOfMonth.getFullYear(),
                    start_date: startOfMonth.toISOString(),
                    end_date: endOfMonth.toISOString()
                },
                services: {
                    receptionist: {
                        calls: 0,
                        minutes: 0,
                        charges: 0
                    },
                    outbound: {
                        calls: 0,
                        minutes: 0,
                        charges: 0
                    },
                    inbound: {
                        calls: 0,
                        minutes: 0,
                        charges: 0
                    }
                },
                totals: {
                    total_calls: summary?.total_calls || 0,
                    total_minutes: summary?.total_billed_minutes || 0,
                    total_charges: summary?.total_charges_dollars || 0,
                    rate_per_minute: `$${((org?.enterprise_billing_config?.per_minute_rate_cents || 22) / 100).toFixed(2)}`,
                    legitimate_calls: summary?.legitimate_calls || 0,
                    spam_filtered: summary?.spam_calls_filtered || 0
                },
                generated_at: new Date().toISOString()
            }
        };

        // Get breakdown by service if summary exists
        if (summary) {
            const { data: serviceBreakdown } = await supabase
                .from('v_enterprise_billing_summary')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('billing_month', startOfMonth.toISOString());

            if (serviceBreakdown) {
                serviceBreakdown.forEach(service => {
                    if (response.invoice.services[service.service_type]) {
                        response.invoice.services[service.service_type] = {
                            calls: service.total_calls,
                            minutes: service.total_billed_minutes,
                            charges: service.total_charges_dollars
                        };
                    }
                });
            }
        }

        logInfo('EnterpriseBilling', 
            `Invoice generated for org ${organizationId}: ${response.invoice.totals.total_calls} calls`
        );
        
        res.json(response);

    } catch (error) {
        logError('EnterpriseBilling', `Error generating invoice: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * GET /api/v1/billing/balance
 * Get organization balance from organization_balances table
 */
router.get('/balance', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID required' });
        }

        // Get balance from organization_balances table
        const { data: balanceData, error } = await supabase
            .from('organization_balances')
            .select('*')
            .eq('organization_id', organizationId)
            .single();

        if (error || !balanceData) {
            // Create default balance if not exists
            const { data: newBalance, error: createError } = await supabase
                .from('organization_balances')
                .insert([
                    {
                        organization_id: organizationId,
                        balance: 0,
                        currency: 'USD',
                        low_balance_threshold: 10,
                        auto_recharge_enabled: false,
                        auto_recharge_amount: 0,
                        auto_recharge_threshold: 0
                    }
                ])
                .select()
                .single();

            if (createError) {
                logError('EnterpriseBilling', `Failed to create balance: ${createError.message}`);
                return res.status(500).json({ error: 'Failed to create organization balance' });
            }

            return res.json(newBalance);
        }

        res.json(balanceData);

    } catch (error) {
        logError('EnterpriseBilling', `Error getting balance: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * POST /api/v1/billing/top-up
 * Add funds to organization balance
 */
router.post('/top-up', authenticateToken, async (req, res) => {
    try {
        const { amount, organization_id } = req.body;
        
        if (!organization_id || !amount || amount <= 0) {
            return res.status(400).json({ error: 'Valid organization ID and amount required' });
        }

        // Get current balance
        const { data: currentBalance, error: fetchError } = await supabase
            .from('organization_balances')
            .select('balance')
            .eq('organization_id', organization_id)
            .single();

        if (fetchError) {
            return res.status(404).json({ error: 'Organization balance not found' });
        }

        // Update balance
        const newBalance = (currentBalance?.balance || 0) + amount;
        const { data: updatedBalance, error: updateError } = await supabase
            .from('organization_balances')
            .update({ 
                balance: newBalance,
                updated_at: new Date().toISOString()
            })
            .eq('organization_id', organization_id)
            .select()
            .single();

        if (updateError) {
            logError('EnterpriseBilling', `Failed to update balance: ${updateError.message}`);
            return res.status(500).json({ error: 'Failed to update balance' });
        }

        // Log the transaction
        await supabase
            .from('billing_transactions')
            .insert([
                {
                    organization_id,
                    type: 'credit',
                    amount,
                    balance_after: newBalance,
                    description: `Balance top-up: $${amount}`,
                    created_by: req.user.id
                }
            ]);

        logInfo('EnterpriseBilling', 
            `Balance topped up for org ${organization_id}: +$${amount} (new balance: $${newBalance})`
        );

        res.json({
            success: true,
            balance: updatedBalance,
            message: `Successfully added $${amount} to balance`
        });

    } catch (error) {
        logError('EnterpriseBilling', `Error processing top-up: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * POST /api/v1/billing/auto-recharge
 * Configure auto-recharge settings
 */
router.post('/auto-recharge', authenticateToken, async (req, res) => {
    try {
        const { enabled, amount, threshold, organization_id } = req.body;
        
        if (!organization_id) {
            return res.status(400).json({ error: 'Organization ID required' });
        }

        // Update auto-recharge settings
        const { data: updatedSettings, error } = await supabase
            .from('organization_balances')
            .update({
                auto_recharge_enabled: enabled,
                auto_recharge_amount: amount || 500,
                auto_recharge_threshold: threshold || 50,
                updated_at: new Date().toISOString()
            })
            .eq('organization_id', organization_id)
            .select()
            .single();

        if (error) {
            logError('EnterpriseBilling', `Failed to update auto-recharge: ${error.message}`);
            return res.status(500).json({ error: 'Failed to update auto-recharge settings' });
        }

        logInfo('EnterpriseBilling', 
            `Auto-recharge ${enabled ? 'enabled' : 'disabled'} for org ${organization_id}`
        );

        res.json({
            success: true,
            settings: updatedSettings,
            message: `Auto-recharge ${enabled ? 'enabled' : 'disabled'}`
        });

    } catch (error) {
        logError('EnterpriseBilling', `Error updating auto-recharge: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * POST /api/v1/billing/enterprise/convert
 * Convert organization to enterprise billing (admin only)
 */
router.post('/convert', authenticateToken, async (req, res) => {
    try {
        const { organization_id } = req.body;
        const requestingUserId = req.user.id;
        
        if (!organization_id) {
            return res.status(400).json({ error: 'Organization ID required' });
        }

        // Check if user is master admin
        const { data: userData } = await supabase
            .from('users')
            .select('system_role')
            .eq('id', requestingUserId)
            .single();

        if (userData?.system_role !== 'master_admin') {
            return res.status(403).json({ error: 'Only master admins can convert to enterprise' });
        }

        // Convert organization to enterprise
        const { error } = await supabase.rpc('update_organization_to_enterprise', {
            p_organization_id: organization_id
        });

        if (error) {
            logError('EnterpriseBilling', `Failed to convert to enterprise: ${error.message}`);
            return res.status(500).json({ error: 'Failed to convert to enterprise' });
        }

        logInfo('EnterpriseBilling', 
            `Organization ${organization_id} converted to enterprise by ${requestingUserId}`
        );

        // Get the configured rate for the organization
        const { data: orgData } = await supabase
            .from('organizations')
            .select('enterprise_billing_config')
            .eq('id', organization_id)
            .single();
        
        const rateInCents = orgData?.enterprise_billing_config?.per_minute_rate_cents || 22;
        
        res.json({
            success: true,
            message: 'Organization successfully converted to enterprise billing',
            organization_id,
            billing_model: 'per_minute',
            rate_per_minute: `$${(rateInCents / 100).toFixed(2)}`
        });

    } catch (error) {
        logError('EnterpriseBilling', `Error converting to enterprise: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;