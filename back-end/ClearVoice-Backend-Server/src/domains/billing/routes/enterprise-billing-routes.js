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

        // Check if organization has enterprise billing enabled (itemized or legacy per_minute)
        const billingModel = org?.enterprise_billing_config?.billing_model;
        const isEnterprise = billingModel === 'per_minute' || billingModel === 'itemized' || billingModel === 'enterprise';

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
            billing_model: isEnterprise ? 'itemized' : 'subscription',
            pricing: {
                model: 'itemized',
                ultravox_per_minute: '$0.25',
                twilio_per_minute: '$0.03',
                connection_fee_per_call: '$0.01'
            },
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

        // Validate enterprise/itemized billing (accepts 'per_minute', 'itemized', or 'enterprise')
        const billingModel = org?.enterprise_billing_config?.billing_model;
        const isEnterprise = ['per_minute', 'itemized', 'enterprise'].includes(billingModel);
        if (!isEnterprise) {
            return res.status(400).json({ error: 'Organization not configured for enterprise billing' });
        }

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

        // CRITICAL FIX: Fetch ACTUAL usage records instead of recalculating from calls table
        // The usage_records table contains the TRUE itemized charges (Ultravox + Twilio) that were deducted from balance
        const PAGE_SIZE = 1000;
        let allUsageRecords = [];
        let page = 0;
        let hasMoreData = true;

        while (hasMoreData) {
            const from = page * PAGE_SIZE;
            const to = from + PAGE_SIZE - 1;

            const { data: pageData, error: pageError} = await supabase
                .from('usage_records')
                .select(`
                    id,
                    organization_id,
                    call_id,
                    campaign_id,
                    usage_type,
                    description,
                    created_at,
                    started_at,
                    ended_at,
                    duration_seconds,
                    billable_duration_seconds,
                    unit_price_cents,
                    quantity,
                    total_cost_cents
                `)
                .eq('organization_id', organizationId)
                .gte('created_at', rangeStart.toISOString())
                .lte('created_at', rangeEnd.toISOString())
                .order('created_at', { ascending: false })
                .range(from, to);

            if (pageError) {
                logError('EnterpriseBilling', `Failed to get usage records (page ${page}): ${pageError.message}`);
                return res.status(500).json({ error: 'Failed to fetch usage data' });
            }

            if (pageData && pageData.length > 0) {
                allUsageRecords = allUsageRecords.concat(pageData);
                page++;
                
                // If we got less than PAGE_SIZE rows, we've reached the end
                if (pageData.length < PAGE_SIZE) {
                    hasMoreData = false;
                }
            } else {
                hasMoreData = false;
            }
        }

        const usageRecords = allUsageRecords;

        // ALSO fetch DID usage records (phone number provisioning and monthly fees)
        let allDIDUsageRecords = [];
        let didPage = 0;
        let hasMoreDIDData = true;

        while (hasMoreDIDData) {
            const from = didPage * PAGE_SIZE;
            const to = from + PAGE_SIZE - 1;

            const { data: didPageData, error: didPageError } = await supabase
                .from('did_usage_records')
                .select(`
                    id,
                    organization_id,
                    phone_number_id,
                    usage_type,
                    created_at,
                    total_cost,
                    billed_at
                `)
                .eq('organization_id', organizationId)
                .gte('created_at', rangeStart.toISOString())
                .lte('created_at', rangeEnd.toISOString())
                .not('billed_at', 'is', null) // Only include billed charges
                .order('created_at', { ascending: false })
                .range(from, to);

            if (didPageError) {
                logError('EnterpriseBilling', `Failed to get DID usage records (page ${didPage}): ${didPageError.message}`);
                // Don't fail the entire request, just skip DID charges
                hasMoreDIDData = false;
            } else if (didPageData && didPageData.length > 0) {
                allDIDUsageRecords = allDIDUsageRecords.concat(didPageData);
                didPage++;
                
                if (didPageData.length < PAGE_SIZE) {
                    hasMoreDIDData = false;
                }
            } else {
                hasMoreDIDData = false;
            }
        }

        const didUsageRecords = allDIDUsageRecords;

        // Calculate DID charges total (total_cost is stored in dollars, convert to cents)
        const didTotalChargesCents = didUsageRecords.reduce((sum, record) => {
            return sum + (parseFloat(record.total_cost) * 100 || 0);
        }, 0);

        logInfo('EnterpriseBilling', 
            `Found ${didUsageRecords.length} DID usage records totaling $${(didTotalChargesCents / 100).toFixed(2)}`
        );

        // Build call_id → service mapping FIRST to handle cases where only one usage record has campaign_id
        // This ensures both ultravox_call and twilio_call records for the same call map to the same service
        const callIdToService = {};
        for (const record of usageRecords) {
            if (record.call_id && !callIdToService[record.call_id]) {
                // Determine service based on campaign_id presence
                callIdToService[record.call_id] = record.campaign_id ? 'outbound_campaigns' : 'ai_receptionist';
            }
            // If we encounter a campaign_id for a call we've already seen, update the mapping
            // This handles the case where twilio_call record comes before ultravox_call record
            if (record.call_id && record.campaign_id && callIdToService[record.call_id] === 'ai_receptionist') {
                callIdToService[record.call_id] = 'outbound_campaigns';
            }
        }

        // Track unique call IDs per service to ensure accurate counts
        const callIdsByService = {
            ai_receptionist: new Set(),
            outbound_campaigns: new Set(),
            custom_agents: new Set()
        };

        // Calculate totals from ACTUAL usage records (source of truth)
        // Itemized billing: Ultravox ($0.25/min) + Twilio ($0.025/min) + connection fee ($0.01/call)
        const totals = usageRecords.reduce((acc, record) => {
            const costCents = parseInt(record.total_cost_cents) || 0;
            const minutes = parseFloat(record.quantity) || 0;
            const seconds = parseInt(record.duration_seconds) || 0;
            
            // Track totals
            acc.total_charges_cents += costCents;
            acc.total_minutes += minutes;
            acc.total_seconds += seconds;
            
            // Track by usage type (Ultravox vs Twilio)
            if (!acc.by_usage_type[record.usage_type]) {
                acc.by_usage_type[record.usage_type] = {
                    count: 0,
                    total_minutes: 0,
                    total_seconds: 0,
                    total_charges_cents: 0,
                    unit_price_cents: record.unit_price_cents
                };
            }
            acc.by_usage_type[record.usage_type].count++;
            acc.by_usage_type[record.usage_type].total_minutes += minutes;
            acc.by_usage_type[record.usage_type].total_seconds += seconds;
            acc.by_usage_type[record.usage_type].total_charges_cents += costCents;
            
            // Use pre-built call → service mapping to ensure consistent classification
            const serviceKey = record.call_id ? callIdToService[record.call_id] : 'ai_receptionist';
            
            if (!acc.by_service[serviceKey]) {
                acc.by_service[serviceKey] = {
                    total_seconds: 0,
                    total_minutes: 0,
                    total_charges_cents: 0
                };
            }
            
            // Track unique call_id per service (avoiding duplicates from multiple usage records per call)
            if (record.call_id && callIdsByService[serviceKey]) {
                callIdsByService[serviceKey].add(record.call_id);
            }
            
            acc.by_service[serviceKey].total_seconds += seconds;
            acc.by_service[serviceKey].total_minutes += minutes;
            acc.by_service[serviceKey].total_charges_cents += costCents;
            
            return acc;
        }, {
            total_charges_cents: 0,
            total_minutes: 0,
            total_seconds: 0,
            by_usage_type: {},
            by_service: {}
        });
        
        // Count unique calls from usage records
        const uniqueCallIds = new Set(usageRecords.map(r => r.call_id).filter(Boolean));
        const total_calls = uniqueCallIds.size;

        // Calculate effective rate from actual charges
        const effectiveRateCents = totals.total_minutes > 0 
            ? Math.round(totals.total_charges_cents / totals.total_minutes)
            : 0;

        // Calculate success rate (assume 100% for paid usage records)
        const successRate = 100;

        // Format service breakdown using unique call counts from Sets
        const formattedByService = {
            ai_receptionist: null,
            outbound_campaigns: null,
            custom_agents: null
        };

        Object.entries(totals.by_service).forEach(([serviceKey, data]) => {
            if (formattedByService.hasOwnProperty(serviceKey)) {
                const uniqueCallCount = callIdsByService[serviceKey].size;
                formattedByService[serviceKey] = {
                    total_calls: uniqueCallCount,
                    total_minutes: Math.round(data.total_minutes),
                    total_cost: data.total_charges_cents / 100,
                    success_rate: successRate,
                    average_call_duration_seconds: uniqueCallCount > 0 
                        ? Math.round(data.total_seconds / uniqueCallCount) 
                        : 0
                };
            }
        });

        // Recent activity (last 10 unique calls from usage records)
        const uniqueCallRecords = [];
        const seenCallIds = new Set();
        
        for (const record of usageRecords) {
            if (record.call_id && !seenCallIds.has(record.call_id)) {
                seenCallIds.add(record.call_id);
                
                // Find both usage records for this call
                const callUsageRecords = usageRecords.filter(r => r.call_id === record.call_id);
                const totalCallCost = callUsageRecords.reduce((sum, r) => sum + (r.total_cost_cents || 0), 0);
                
                const serviceType = record.campaign_id ? 'outbound_campaigns' : 'ai_receptionist';
                
                uniqueCallRecords.push({
                    id: record.call_id,
                    service: serviceType,
                    timestamp: record.created_at,
                    duration: record.duration_seconds || 0,
                    status: 'completed',
                    cost: totalCallCost / 100
                });
                
                if (uniqueCallRecords.length >= 10) break;
            }
        }

        const response = {
            organization_id: organizationId,
            billing_period: {
                start_date: rangeStart.toISOString(),
                end_date: rangeEnd.toISOString()
            },
            summary: {
                total_calls: total_calls,
                total_seconds: Math.round(totals.total_seconds),
                total_billed_minutes: Math.round(totals.total_minutes),
                total_charges_dollars: (totals.total_charges_cents + didTotalChargesCents) / 100, // Include DID charges
                call_charges_dollars: totals.total_charges_cents / 100,
                did_charges_dollars: didTotalChargesCents / 100,
                average_call_duration_seconds: total_calls > 0 
                    ? Math.round(totals.total_seconds / total_calls)
                    : 0,
                success_rate: successRate
            },
            by_service: formattedByService,
            recent_activity: uniqueCallRecords,
            // New: breakdown by usage type (Ultravox vs Twilio)
            by_usage_type: Object.entries(totals.by_usage_type).reduce((acc, [type, data]) => {
                acc[type] = {
                    count: data.count,
                    total_minutes: Math.round(data.total_minutes * 100) / 100,
                    total_cost: data.total_charges_cents / 100,
                    rate_per_minute: `$${(data.unit_price_cents / 100).toFixed(2)}`
                };
                return acc;
            }, {})
        };

        logInfo('EnterpriseBilling', 
            `Usage overview fetched for org ${organizationId}: ${total_calls} calls, ` +
            `${Math.round(totals.total_minutes)} billed minutes, ` +
            `$${(totals.total_charges_cents / 100).toFixed(2)} calls + $${(didTotalChargesCents / 100).toFixed(2)} DIDs = ` +
            `$${((totals.total_charges_cents + didTotalChargesCents) / 100).toFixed(2)} total`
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

        const billingModel = org?.enterprise_billing_config?.billing_model;
        const isEnterprise = billingModel === 'per_minute' || billingModel === 'itemized' || billingModel === 'enterprise';
        if (!isEnterprise) {
            return res.status(400).json({ error: 'Organization not configured for enterprise billing' });
        }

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
                    last_call_at: null,
                    call_dates: []
                };
            }

            const metrics = receptionistMetrics[receptionistId];
            const seconds = call.duration_seconds || 0;
            const billedMinutes = Math.ceil(seconds / 60);

            metrics.total_calls++;
            metrics.total_seconds += seconds;
            metrics.total_billed_minutes += billedMinutes;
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
            average_call_duration_seconds: metrics.total_calls > 0 
                ? Math.round(metrics.total_seconds / metrics.total_calls)
                : 0,
            success_rate: 100, // All legitimate calls are successful
            last_call_at: metrics.last_call_at
        }));

        // Sort by total minutes descending
        receptionists.sort((a, b) => b.total_billed_minutes - a.total_billed_minutes);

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
            pricing: {
                model: 'itemized',
                ultravox_per_minute: '$0.25',
                twilio_per_minute: '$0.025',
                connection_fee_per_call: '$0.01'
            }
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
                    legitimate_calls: summary?.legitimate_calls || 0,
                    spam_filtered: summary?.spam_calls_filtered || 0
                },
                pricing: {
                    model: 'itemized',
                    ultravox_per_minute: '$0.25',
                    twilio_per_minute: '$0.025',
                    connection_fee_per_call: '$0.01'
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

        res.json({
            success: true,
            message: 'Organization successfully converted to enterprise billing (itemized: Ultravox + Twilio + connection fee)',
            organization_id,
            billing_model: 'itemized',
            pricing: {
                ultravox_per_minute: '$0.25',
                twilio_per_minute: '$0.025',
                connection_fee_per_call: '$0.01'
            }
        });

    } catch (error) {
        logError('EnterpriseBilling', `Error converting to enterprise: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * GET /api/v1/billing/enterprise/usage/category-breakdown
 * Get billing breakdown by category for the organization
 * Categories: outbound_calling, inbound_calling, cps_capacity, sms, did_rental
 * 
 * FIXED: Uses paginated fetching and streaming aggregation to handle large orgs
 * with 100k+ usage records without timeouts. Follows same pattern as getEnterpriseUsageOverview.
 */
router.get('/usage/category-breakdown', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.headers['x-organization-id'];
        const { startDate, endDate, month, year } = req.query;
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID required' });
        }

        // Calculate date range - DEFAULT TO LAST 30 DAYS (matching overview endpoint)
        let queryStartDate, queryEndDate;
        
        if (startDate && endDate) {
            queryStartDate = new Date(startDate);
            queryEndDate = new Date(endDate);
        } else if (month && year) {
            queryStartDate = new Date(parseInt(year), parseInt(month) - 1, 1);
            queryEndDate = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59, 999);
        } else {
            // Default to last 30 days (matching overview endpoint behavior)
            queryEndDate = new Date();
            queryStartDate = new Date();
            queryStartDate.setDate(queryStartDate.getDate() - 30);
        }

        // Get organization info and CPS settings
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select('name, twilio_cps_limit, cps_billing_enabled')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            logError('EnterpriseBilling', `Failed to get organization: ${orgError.message}`);
            return res.status(500).json({ error: 'Organization not found' });
        }

        // Get CPS pricing tier for this organization
        let cpsEstimatedMonthlyCost = 0;
        let cpsLimit = org?.twilio_cps_limit || 1;
        if (org?.twilio_cps_limit && org?.cps_billing_enabled !== false) {
            const { data: pricingTier } = await supabase
                .from('cps_pricing_tiers')
                .select('monthly_rate_cents')
                .eq('is_active', true)
                .lte('min_cps', org.twilio_cps_limit)
                .gte('max_cps', org.twilio_cps_limit)
                .maybeSingle();
            
            if (pricingTier) {
                cpsEstimatedMonthlyCost = pricingTier.monthly_rate_cents;
            } else {
                const { data: closestTier } = await supabase
                    .from('cps_pricing_tiers')
                    .select('monthly_rate_cents, max_cps, min_cps')
                    .eq('is_active', true)
                    .gte('max_cps', org.twilio_cps_limit)
                    .order('min_cps', { ascending: true })
                    .limit(1)
                    .maybeSingle();
                
                if (closestTier) {
                    cpsEstimatedMonthlyCost = closestTier.monthly_rate_cents;
                } else {
                    const { data: highestTier } = await supabase
                        .from('cps_pricing_tiers')
                        .select('monthly_rate_cents')
                        .eq('is_active', true)
                        .order('max_cps', { ascending: false })
                        .limit(1)
                        .maybeSingle();
                    
                    if (highestTier) {
                        cpsEstimatedMonthlyCost = highestTier.monthly_rate_cents;
                    }
                }
            }
        }

        // Initialize category totals for streaming aggregation
        const categoryBreakdown = {
            outbound_calling: { total_cents: 0, total_seconds: 0, call_ids: new Set() },
            inbound_calling: { total_cents: 0, total_seconds: 0, call_ids: new Set() },
            cps_capacity: { total_cents: 0, estimated_monthly_rate_cents: cpsEstimatedMonthlyCost, cps_limit: cpsLimit },
            sms: { total_cents: 0, message_count: 0 },
            did_rental: { total_cents: 0, phone_count: 0 }
        };

        // Track processed usage record IDs to avoid double-counting with balance_transactions
        const processedUsageRecordIds = new Set();

        // TWO-PASS APPROACH (matching getEnterpriseUsageOverview):
        // Pass 1: Collect all records and build call_id→category mapping
        // Pass 2: Aggregate with consistent category assignment per call_id
        
        const PAGE_SIZE = 1000;
        let allUsageRecords = [];
        let page = 0;
        let hasMoreData = true;

        logInfo('EnterpriseBilling', `Starting category breakdown for org ${organizationId}`, {
            period: `${queryStartDate.toISOString().split('T')[0]} to ${queryEndDate.toISOString().split('T')[0]}`
        });

        // PASS 1: Paginated fetch of ALL usage_records
        while (hasMoreData) {
            const from = page * PAGE_SIZE;
            const to = from + PAGE_SIZE - 1;

            const { data: pageData, error: pageError } = await supabase
                .from('usage_records')
                .select('id, usage_type, total_cost_cents, duration_seconds, campaign_id, call_id')
                .eq('organization_id', organizationId)
                .gte('created_at', queryStartDate.toISOString())
                .lte('created_at', queryEndDate.toISOString())
                .order('created_at', { ascending: false })
                .range(from, to);

            if (pageError) {
                logError('EnterpriseBilling', `Failed to get usage records (page ${page}): ${pageError.message}`);
                return res.status(500).json({ error: 'Failed to fetch usage data' });
            }

            if (pageData && pageData.length > 0) {
                allUsageRecords = allUsageRecords.concat(pageData);
                page++;
                
                if (pageData.length < PAGE_SIZE) {
                    hasMoreData = false;
                }
            } else {
                hasMoreData = false;
            }
        }

        const totalRecordsProcessed = allUsageRecords.length;
        logInfo('EnterpriseBilling', `Fetched ${totalRecordsProcessed} usage records from ${page} pages`);

        // Build call_id → category mapping FIRST (like getEnterpriseUsageOverview)
        // This ensures both ultravox_call and twilio_call records for the same call
        // are categorized consistently (outbound if ANY record has campaign_id)
        const callIdToCategory = {};
        for (const record of allUsageRecords) {
            if (record.call_id) {
                // If this call has a campaign_id, it's outbound
                if (record.campaign_id) {
                    callIdToCategory[record.call_id] = 'outbound_calling';
                } else if (!callIdToCategory[record.call_id]) {
                    // Only set to inbound if not already set
                    callIdToCategory[record.call_id] = 'inbound_calling';
                }
            }
        }

        // PASS 2: Aggregate with consistent category assignment
        for (const record of allUsageRecords) {
            // Track processed ID for deduplication with balance_transactions
            if (record.id) {
                processedUsageRecordIds.add(record.id);
            }
            
            // Categorize based on usage_type first, then use call_id mapping for calls
            if (record.usage_type?.toLowerCase().includes('sms')) {
                categoryBreakdown.sms.total_cents += record.total_cost_cents || 0;
                categoryBreakdown.sms.message_count += 1;
            } else if (['ultravox_call', 'twilio_call', 'twilio_connection_fee'].includes(record.usage_type)) {
                // Use pre-built call→category mapping for consistent classification
                const category = record.call_id 
                    ? callIdToCategory[record.call_id] || 'inbound_calling'
                    : (record.campaign_id ? 'outbound_calling' : 'inbound_calling');
                
                categoryBreakdown[category].total_cents += record.total_cost_cents || 0;
                categoryBreakdown[category].total_seconds += record.duration_seconds || 0;
                if (record.call_id) {
                    categoryBreakdown[category].call_ids.add(record.call_id);
                }
            }
            // NOTE: DID charges from usage_records are SKIPPED here - we get them from did_usage_records only
            // This prevents double-counting between the two tables
        }

        logInfo('EnterpriseBilling', `Aggregated ${totalRecordsProcessed} usage records`);

        // Fetch DID usage records ONLY from did_usage_records table (primary source for DID charges)
        // This avoids double-counting with any DID-related entries in usage_records
        let didPage = 0;
        let hasMoreDIDData = true;
        let didRecordsProcessed = 0;

        while (hasMoreDIDData) {
            const from = didPage * PAGE_SIZE;
            const to = from + PAGE_SIZE - 1;

            const { data: didPageData, error: didPageError } = await supabase
                .from('did_usage_records')
                .select('id, organization_id, phone_number_id, usage_type, created_at, total_cost, billed_at')
                .eq('organization_id', organizationId)
                .gte('created_at', queryStartDate.toISOString())
                .lte('created_at', queryEndDate.toISOString())
                .not('billed_at', 'is', null)
                .order('created_at', { ascending: false })
                .range(from, to);

            if (didPageError) {
                logError('EnterpriseBilling', `Failed to get DID usage records (page ${didPage}): ${didPageError.message}`);
                hasMoreDIDData = false;
            } else if (didPageData && didPageData.length > 0) {
                for (const record of didPageData) {
                    // DID charges are stored in dollars, convert to cents
                    const costCents = Math.round((parseFloat(record.total_cost) || 0) * 100);
                    categoryBreakdown.did_rental.total_cents += costCents;
                    categoryBreakdown.did_rental.phone_count += 1;
                }
                
                didRecordsProcessed += didPageData.length;
                didPage++;
                
                if (didPageData.length < PAGE_SIZE) {
                    hasMoreDIDData = false;
                }
            } else {
                hasMoreDIDData = false;
            }
        }

        logInfo('EnterpriseBilling', `Processed ${didRecordsProcessed} DID usage records`);

        // Fetch CPS charges from balance_transactions (these aren't in usage_records)
        // Only fetch transactions that have CPS-related metadata
        try {
            const { data: cpsTransactions, error: cpsError } = await supabase
                .from('balance_transactions')
                .select('amount, metadata')
                .eq('organization_id', organizationId)
                .eq('transaction_type', 'debit')
                .gte('created_at', queryStartDate.toISOString())
                .lte('created_at', queryEndDate.toISOString())
                .limit(1000); // Limit CPS transaction fetch

            if (!cpsError && cpsTransactions) {
                for (const tx of cpsTransactions) {
                    // Skip if linked to already-processed usage record
                    const usageRecordId = tx.metadata?.usage_record_id;
                    if (usageRecordId && processedUsageRecordIds.has(usageRecordId)) {
                        continue;
                    }
                    
                    // Only process CPS-related transactions
                    const billingCategory = tx.metadata?.billing_category;
                    const desc = (tx.metadata?.description || '').toLowerCase();
                    
                    if (billingCategory === 'cps_capacity' || desc.includes('cps')) {
                        const amountCents = Math.round(Math.abs(tx.amount) * 100);
                        categoryBreakdown.cps_capacity.total_cents += amountCents;
                    }
                }
            }
        } catch (err) {
            logError('EnterpriseBilling', `Failed to query CPS transactions: ${err.message}`);
        }

        // Calculate totals and format response
        const totalCents = 
            categoryBreakdown.outbound_calling.total_cents +
            categoryBreakdown.inbound_calling.total_cents +
            categoryBreakdown.cps_capacity.total_cents +
            categoryBreakdown.sms.total_cents +
            categoryBreakdown.did_rental.total_cents;

        const response = {
            organization_id: organizationId,
            organization_name: org?.name,
            period: {
                start: queryStartDate.toISOString(),
                end: queryEndDate.toISOString()
            },
            categories: {
                outbound_calling: {
                    label: 'Outbound Calling',
                    description: 'AI-powered outbound campaign calls',
                    total_dollars: categoryBreakdown.outbound_calling.total_cents / 100,
                    total_display: `$${(categoryBreakdown.outbound_calling.total_cents / 100).toFixed(2)}`,
                    total_minutes: Math.round(categoryBreakdown.outbound_calling.total_seconds / 60),
                    call_count: categoryBreakdown.outbound_calling.call_ids.size
                },
                inbound_calling: {
                    label: 'Inbound Calling',
                    description: 'AI Receptionist and Custom Agent calls',
                    total_dollars: categoryBreakdown.inbound_calling.total_cents / 100,
                    total_display: `$${(categoryBreakdown.inbound_calling.total_cents / 100).toFixed(2)}`,
                    total_minutes: Math.round(categoryBreakdown.inbound_calling.total_seconds / 60),
                    call_count: categoryBreakdown.inbound_calling.call_ids.size
                },
                cps_capacity: {
                    label: 'CPS Capacity',
                    description: `Calls-per-second capacity (${categoryBreakdown.cps_capacity.cps_limit} CPS)`,
                    total_dollars: categoryBreakdown.cps_capacity.total_cents / 100,
                    total_display: `$${(categoryBreakdown.cps_capacity.total_cents / 100).toFixed(2)}`,
                    estimated_monthly_rate_display: `$${(categoryBreakdown.cps_capacity.estimated_monthly_rate_cents / 100).toFixed(2)}/mo`,
                    cps_limit: categoryBreakdown.cps_capacity.cps_limit
                },
                sms: {
                    label: 'SMS Messaging',
                    description: 'Text message campaigns and communications',
                    total_dollars: categoryBreakdown.sms.total_cents / 100,
                    total_display: `$${(categoryBreakdown.sms.total_cents / 100).toFixed(2)}`,
                    message_count: categoryBreakdown.sms.message_count
                },
                did_rental: {
                    label: 'Phone Number Rental',
                    description: 'Monthly DID rental fees',
                    total_dollars: categoryBreakdown.did_rental.total_cents / 100,
                    total_display: `$${(categoryBreakdown.did_rental.total_cents / 100).toFixed(2)}`,
                    phone_count: categoryBreakdown.did_rental.phone_count
                }
            },
            totals: {
                total_cents: totalCents,
                total_dollars: totalCents / 100,
                total_display: `$${(totalCents / 100).toFixed(2)}`
            },
            _debug: {
                records_processed: totalRecordsProcessed,
                did_records_processed: didRecordsProcessed,
                pages_fetched: page
            }
        };

        logInfo('EnterpriseBilling', `Category breakdown fetched for org ${organizationId}`, {
            period: `${queryStartDate.toISOString().split('T')[0]} to ${queryEndDate.toISOString().split('T')[0]}`,
            totalDollars: response.totals.total_dollars,
            recordsProcessed: totalRecordsProcessed
        });

        res.json(response);

    } catch (error) {
        logError('EnterpriseBilling', `Error getting category breakdown: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;