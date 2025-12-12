import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { BillingService } from '../services/BillingService.js';
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';
import { requireApprovedOrganization } from '../../../shared/middleware/organization.js';
import receptionistBillingRoutes from './receptionist-billing-routes.js';
import enterpriseBillingRoutes from './enterprise-billing-routes.js';

const router = express.Router();

// Initialize Supabase client with service role key to bypass RLS
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Initialize billing service
const billingService = new BillingService();

// ============================================================================
// USAGE-BASED BILLING ROUTES
// ============================================================================

/**
 * GET /api/v1/billing/organizations/:org_id/usage-summary
 * Get usage summary for organization
 */
router.get('/organizations/:org_id/usage-summary', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const filters = {};
        
        // Optional filters
        if (req.query.billing_period_id) {
            filters.billingPeriodId = req.query.billing_period_id;
        }
        if (req.query.usage_type) {
            filters.usageType = req.query.usage_type;
        }

        const summary = await billingService.getUsageSummary(organizationId, filters);
        res.json({ success: true, summary });
    } catch (error) {
        console.error('Error getting usage summary:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get usage summary',
            details: error.message 
        });
    }
});

/**
 * GET /api/v1/billing/organizations/:org_id/current-costs
 * Get current costs for organization (real-time)
 */
router.get('/organizations/:org_id/current-costs', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const costs = await billingService.getCurrentCosts(organizationId);
        res.json({ success: true, costs });
    } catch (error) {
        console.error('Error getting current costs:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get current costs',
            details: error.message
        });
    }
});

// ============================================================================
// FRONTEND-FRIENDLY CALL-BASED BILLING ROUTES
// ============================================================================

/**
 * GET /api/v1/billing/organizations/:org_id/usage-summary
 * Get usage summary for frontend (hides service details)
 */
router.get('/organizations/:org_id/usage-summary', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const filters = {};
        
        console.log(`DEBUG BILLING ROUTE: Received request for org ${organizationId}`);
        console.log(`DEBUG BILLING ROUTE: Query parameters:`, req.query);
        
        // Optional filters
        if (req.query.billing_period_id) {
            filters.billingPeriodId = req.query.billing_period_id;
            console.log(`DEBUG BILLING ROUTE: Added billing_period_id filter: ${filters.billingPeriodId}`);
        }
        if (req.query.start_date) {
            filters.startDate = req.query.start_date;
            console.log(`DEBUG BILLING ROUTE: Added start_date filter: ${filters.startDate}`);
        }
        if (req.query.end_date) {
            filters.endDate = req.query.end_date;
            console.log(`DEBUG BILLING ROUTE: Added end_date filter: ${filters.endDate}`);
        }
        if (req.query.campaign_id) {
            filters.campaignId = req.query.campaign_id;
            console.log(`DEBUG BILLING ROUTE: Added campaign_id filter: ${filters.campaignId}`);
        }

        console.log(`DEBUG BILLING ROUTE: Final filters object:`, filters);
        
        const summary = await billingService.getCallBasedUsageSummary(organizationId, filters);
        
        console.log(`DEBUG BILLING ROUTE: Received summary from service:`, {
            totalCalls: summary.totalCalls,
            totalCostDollars: summary.totalCostDollars,
            totalMinutes: summary.totalMinutes
        });
        
        res.json({ success: true, summary });
    } catch (error) {
        console.error('Error getting usage summary:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get usage summary',
            details: error.message 
        });
    }
});

/**
 * GET /api/v1/billing/organizations/:org_id/usage
 * Get current usage and costs for organization (frontend-friendly)
 */
router.get('/organizations/:org_id/usage', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const costs = await billingService.getCallBasedCurrentCosts(organizationId);
        res.json({ success: true, costs });
    } catch (error) {
        console.error('Error getting current usage:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get current usage',
            details: error.message 
        });
    }
});

/**
 * GET /api/v1/billing/organizations/:org_id/pricing
 * Get pricing information for frontend
 */
router.get('/organizations/:org_id/pricing', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const pricing = billingService.getCallBasedPricing();
        res.json({ success: true, pricing });
    } catch (error) {
        console.error('Error getting pricing:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get pricing',
            details: error.message
        });
    }
});

/**
 * GET /api/v1/billing/organizations/:org_id/usage-records
 * Get usage records for organization with filtering (supports campaign filtering)
 */
router.get('/organizations/:org_id/usage-records', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const filters = {};
        
        console.log(`DEBUG BILLING ROUTE: Getting usage records for org ${organizationId}`);
        console.log(`DEBUG BILLING ROUTE: Query parameters:`, req.query);
        
        // Apply filters from query parameters
        if (req.query.usage_type) {
            filters.usageType = req.query.usage_type;
            console.log(`DEBUG BILLING ROUTE: Added usage_type filter: ${filters.usageType}`);
        }
        if (req.query.billing_period_id) {
            filters.billingPeriodId = req.query.billing_period_id;
            console.log(`DEBUG BILLING ROUTE: Added billing_period_id filter: ${filters.billingPeriodId}`);
        }
        if (req.query.start_date) {
            filters.startDate = req.query.start_date;
            console.log(`DEBUG BILLING ROUTE: Added start_date filter: ${filters.startDate}`);
        }
        if (req.query.end_date) {
            filters.endDate = req.query.end_date;
            console.log(`DEBUG BILLING ROUTE: Added end_date filter: ${filters.endDate}`);
        }
        if (req.query.campaign_id) {
            filters.campaignId = req.query.campaign_id;
            console.log(`DEBUG BILLING ROUTE: Added campaign_id filter: ${filters.campaignId}`);
        }

        console.log(`DEBUG BILLING ROUTE: Final filters object:`, filters);

        const summary = await billingService.getUsageSummary(organizationId, filters);
        res.json({
            success: true,
            records: summary.records,
            totalCost: summary.totalCost,
            totalRecords: summary.totalRecords,
            billingPeriod: summary.billingPeriod
        });
    } catch (error) {
        console.error('Error getting usage records:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get usage records',
            details: error.message
        });
    }
});

/**
 * GET /api/v1/billing/organizations/:org_id/billing-settings
 * Get billing settings for organization
 */
router.get('/organizations/:org_id/billing-settings', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const settings = await billingService.getBillingSettings(organizationId);
        res.json({ success: true, settings });
    } catch (error) {
        console.error('Error getting billing settings:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get billing settings',
            details: error.message 
        });
    }
});

/**
 * PUT /api/v1/billing/organizations/:org_id/billing-settings
 * Update billing settings for organization
 */
router.put('/organizations/:org_id/billing-settings', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:manage', 'billing:manage_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const settings = req.body;
        
        const updatedSettings = await billingService.updateBillingSettings(organizationId, settings);
        res.json({ success: true, settings: updatedSettings });
    } catch (error) {
        console.error('Error updating billing settings:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to update billing settings',
            details: error.message 
        });
    }
});

/**
 * GET /api/v1/billing/pricing-rules
 * Get current pricing rules
 */
router.get('/pricing-rules', authenticateToken, async (req, res) => {
    try {
        const pricingRules = await billingService.getPricingRules();
        res.json({ success: true, pricingRules });
    } catch (error) {
        console.error('Error getting pricing rules:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get pricing rules',
            details: error.message 
        });
    }
});

// ============================================================================
// BALANCE AND TRANSACTION ROUTES (EXISTING)
// ============================================================================

/**
 * GET /api/v1/billing/organizations/:org_id/balance
 * Get organization balance
 */
router.get('/organizations/:org_id/balance', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const balance = await billingService.getOrganizationBalance(organizationId);
        res.json({ success: true, balance });
    } catch (error) {
        console.error('Error getting organization balance:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get organization balance',
            details: error.message 
        });
    }
});

/**
 * POST /api/v1/billing/organizations/:org_id/add-credit
 * Add credit to organization balance
 */
router.post('/organizations/:org_id/add-credit', authenticateToken, requireApprovedOrganization, requirePermission('billing:manage_credits'), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const { amount, description, referenceType, referenceId, metadata } = req.body;
        
        if (!amount || amount <= 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'Amount must be a positive number' 
            });
        }

        const result = await billingService.addCredit(
            organizationId,
            amount,
            description || 'Manual credit adjustment',
            referenceType || 'manual_adjustment',
            referenceId,
            req.user?.id,
            metadata || {}
        );

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error adding credit:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to add credit',
            details: error.message 
        });
    }
});

/**
 * GET /api/v1/billing/organizations/:org_id/transactions
 * Get transaction history for organization
 */
router.get('/organizations/:org_id/transactions', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const filters = {};
        
        // Apply filters from query parameters
        if (req.query.transaction_type) {
            filters.transactionType = req.query.transaction_type;
        }
        if (req.query.reference_type) {
            filters.referenceType = req.query.reference_type;
        }
        if (req.query.start_date) {
            filters.startDate = req.query.start_date;
        }
        if (req.query.end_date) {
            filters.endDate = req.query.end_date;
        }

        const limit = parseInt(req.query.limit) || 50;
        const offset = parseInt(req.query.offset) || 0;

        const transactions = await billingService.getTransactionHistory(organizationId, filters, limit, offset);
        res.json({ success: true, transactions });
    } catch (error) {
        console.error('Error getting transaction history:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get transaction history',
            details: error.message 
        });
    }
});

/**
 * GET /api/v1/billing/organizations/:org_id/billing-summary
 * Get billing summary for organization
 */
router.get('/organizations/:org_id/billing-summary', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const startDate = req.query.start_date;
        const endDate = req.query.end_date;
        
        if (!startDate || !endDate) {
            return res.status(400).json({ 
                success: false, 
                error: 'start_date and end_date are required' 
            });
        }

        const summary = await billingService.getBillingSummary(organizationId, startDate, endDate);
        res.json({ success: true, summary });
    } catch (error) {
        console.error('Error getting billing summary:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get billing summary',
            details: error.message 
        });
    }
});

// ============================================================================
// MASTER ADMIN ROUTES
// ============================================================================

/**
 * POST /api/v1/billing/master-admin/record-usage
 * Master admin endpoint to manually record usage
 */
router.post('/master-admin/record-usage', authenticateToken, requirePermission('billing:record_usage'), async (req, res) => {
    try {
        const { organizationId, usageType, quantity, unitCost, metadata } = req.body;
        
        if (!organizationId || !usageType || !quantity || !unitCost) {
            return res.status(400).json({ 
                success: false, 
                error: 'organizationId, usageType, quantity, and unitCost are required' 
            });
        }

        const result = await billingService.recordUsage(
            organizationId,
            usageType,
            quantity,
            unitCost,
            { ...metadata, recorded_by: req.user?.id, manual_entry: true }
        );

        res.json({ success: true, result });
    } catch (error) {
        console.error('Error recording usage:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to record usage',
            details: error.message 
        });
    }
});

/**
 * GET /api/v1/billing/master-admin/organizations/:org_id/full-summary
 * Master admin endpoint to get comprehensive billing information
 */
router.get('/master-admin/organizations/:org_id/full-summary', authenticateToken, requirePermission('billing:read'), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        
        // Get all billing information
        const [balance, usageSummary, currentCosts, settings] = await Promise.all([
            billingService.getOrganizationBalance(organizationId),
            billingService.getUsageSummary(organizationId),
            billingService.getCurrentCosts(organizationId),
            billingService.getBillingSettings(organizationId)
        ]);

        res.json({ 
            success: true, 
            summary: {
                balance,
                usage: usageSummary,
                currentCosts,
                settings
            }
        });
    } catch (error) {
        console.error('Error getting full billing summary:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to get full billing summary',
            details: error.message 
        });
    }
});

/**
 * GET /api/v1/billing/organizations/:org_id/overview
 * Get unified billing overview for organization (intelligent billing panel)
 */
router.get('/organizations/:org_id/overview', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const userId = req.user?.id;
        
        console.log(`[BillingOverview] Processing request for organization ${organizationId} by user ${userId}`);

        // Import the SubscriptionService
        const { default: SubscriptionService } = await import('../services/SubscriptionService.js');

        // 1. Get organization details
        const { data: organization, error: orgError } = await supabase
            .from('organizations')
            .select('id, name, stripe_customer_id, billing_model, per_minute_rate_cents, enterprise_info, bypass_payment')
            .eq('id', organizationId)
            .single();

        if (orgError || !organization) {
            console.error(`[BillingOverview] Organization not found: ${orgError?.message}`);
            return res.status(404).json({
                success: false,
                error: 'Organization not found'
            });
        }

        // 2. Get user's active subscriptions for this organization
        const { data: orgSubscriptions, error: orgSubError } = await supabase
            .from('organization_subscriptions')
            .select(`
                user_subscription_id,
                is_primary,
                user_subscriptions!inner (
                    id,
                    status,
                    current_period_start,
                    current_period_end,
                    calls_used_this_period,
                    stripe_subscription_id,
                    subscription_plans!inner (
                        id,
                        name,
                        service_type,
                        monthly_price_cents,
                        monthly_calls_included,
                        metadata
                    )
                )
            `)
            .eq('organization_id', organizationId)
            .eq('user_subscriptions.status', 'active');

        if (orgSubError) {
            console.error(`[BillingOverview] Error fetching organization subscriptions: ${orgSubError.message}`);
            return res.status(500).json({
                success: false,
                error: 'Failed to fetch subscription data'
            });
        }

        // 3. Process active subscriptions
        const activeSubscriptions = [];
        let totalMonthlyRecurring = 0;
        let nextBillingDate = null;
        let standardSubscriptions = 0;
        let enterpriseSubscriptions = 0;

        if (orgSubscriptions && orgSubscriptions.length > 0) {
            for (const orgSub of orgSubscriptions) {
                const subscription = orgSub.user_subscriptions;
                const plan = subscription.subscription_plans;
                
                // Determine if this is an Enterprise plan
                const isEnterprise = SubscriptionService.isEnterprisePlan(plan);
                
                if (isEnterprise) {
                    enterpriseSubscriptions++;
                } else {
                    standardSubscriptions++;
                }

                // Convert price from cents to dollars
                const monthlyPrice = plan.monthly_price_cents / 100;
                totalMonthlyRecurring += monthlyPrice;

                // Determine plan tier from plan name
                const planName = plan.name.toLowerCase();
                let planTier = 'custom';
                if (planName.includes('starter')) planTier = 'starter';
                else if (planName.includes('basic')) planTier = 'basic';
                else if (planName.includes('professional') || planName.includes('pro')) planTier = 'pro';
                else if (planName.includes('enterprise')) planTier = 'enterprise';

                // Calculate usage data
                const callsUsed = subscription.calls_used_this_period || 0;
                const callsIncluded = plan.monthly_calls_included || 0;
                const callsRemaining = Math.max(0, callsIncluded - callsUsed);
                const usagePercentage = callsIncluded > 0 ? Math.min(100, (callsUsed / callsIncluded) * 100) : 0;

                // Track next billing date (use the earliest upcoming date)
                const periodEnd = new Date(subscription.current_period_end);
                if (!nextBillingDate || periodEnd < nextBillingDate) {
                    nextBillingDate = periodEnd;
                }

                activeSubscriptions.push({
                    id: subscription.id,
                    service_type: plan.service_type,
                    plan_tier: planTier,
                    plan_name: plan.name,
                    monthly_cost: monthlyPrice,
                    status: subscription.status,
                    current_period_end: subscription.current_period_end,
                    usage: {
                        calls_used: callsUsed,
                        calls_included: callsIncluded,
                        calls_remaining: callsRemaining,
                        usage_percentage: Math.round(usagePercentage)
                    },
                    stripe_subscription_id: subscription.stripe_subscription_id
                });
            }
        }

        // 4. Get organization balance
        const { data: balanceData, error: balanceError } = await supabase
            .from('organization_balances')
            .select('balance, currency, updated_at')
            .eq('organization_id', organizationId)
            .maybeSingle();

        const balance = {
            current: balanceData?.balance || 0.00,
            currency: balanceData?.currency || 'USD',
            last_updated: balanceData?.updated_at || new Date().toISOString()
        };

        // 5. Check for enterprise billing configuration
        // Enterprise billing is stored directly in the organizations table via new columns
        // billing_model: 'enterprise' | 'subscription'
        // enterprise_info: JSONB with enterprise config
            
        // 6. Determine billing model
        let billingModel = organization.billing_model || 'balance'; // Use database value or default
        let isEnterprise = false;
        let enterpriseInfo = null;
        
        // Check if organization has enterprise billing configured
        if (organization.billing_model === 'enterprise') {
            billingModel = 'enterprise';
            isEnterprise = true;
            // Use the enterprise_info from database, or construct default
            enterpriseInfo = organization.enterprise_info || {
                per_minute_rate_cents: organization.per_minute_rate_cents || 22,
                per_minute_rate_display: `$${((organization.per_minute_rate_cents || 22) / 100).toFixed(2)}`,
                services_available: ['ai_receptionist', 'outbound_campaigns', 'custom_agents'],
                includes_all_services: true,
                no_call_limits: true
            };
        } else if (activeSubscriptions.length > 0) {
            if (enterpriseSubscriptions > 0 && standardSubscriptions > 0) {
                billingModel = 'hybrid';
            } else if (standardSubscriptions > 0) {
                billingModel = 'subscription';
            } else {
                billingModel = 'balance'; // Enterprise-only is balance-based
            }
        }

        // 7. Construct response
        const response = {
            success: true,
            data: {
                organization: {
                    id: organization.id,
                    name: organization.name,
                    stripe_customer_id: organization.stripe_customer_id
                },
                billing_model: billingModel,
                is_enterprise: isEnterprise,
                enterprise_info: enterpriseInfo,
                active_subscriptions: activeSubscriptions,
                balance: balance,
                monthly_recurring_total: Math.round(totalMonthlyRecurring * 100) / 100, // Round to 2 decimal places
                next_billing_date: nextBillingDate ? nextBillingDate.toISOString() : null,
                billing_summary: {
                    total_subscriptions: activeSubscriptions.length,
                    enterprise_subscriptions: enterpriseSubscriptions,
                    standard_subscriptions: standardSubscriptions
                }
            }
        };

        console.log(`[BillingOverview] Successfully processed overview for organization ${organizationId}:`, {
            billingModel,
            subscriptionCount: activeSubscriptions.length,
            monthlyTotal: totalMonthlyRecurring
        });

        res.json(response);

    } catch (error) {
        console.error(`[BillingOverview] Error processing billing overview:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch billing overview',
            details: error.message
        });
    }
});

// ============================================================================
// USAGE SUMMARY BY CATEGORY (DIDs, Outbound Calling, etc.)
// ============================================================================

/**
 * GET /api/v1/billing/organizations/:org_id/usage-by-category
 * Get usage totals grouped by category (DIDs, Outbound Calling, SMS, etc.)
 */
router.get('/organizations/:org_id/usage-by-category', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const { start_date, end_date, period = 'month' } = req.query;
        
        // Default to current month if no dates provided
        let startDate, endDate;
        if (start_date && end_date) {
            startDate = new Date(start_date);
            endDate = new Date(end_date);
        } else {
            // Default to current month
            const now = new Date();
            startDate = new Date(now.getFullYear(), now.getMonth(), 1);
            endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
        }

        // Get usage records grouped by category
        const { data: usageRecords, error: usageError } = await supabase
            .from('usage_records')
            .select('usage_type, total_cost_cents, duration_seconds, billable_duration_seconds, created_at')
            .eq('organization_id', organizationId)
            .gte('created_at', startDate.toISOString())
            .lte('created_at', endDate.toISOString());

        if (usageError) {
            throw new Error(`Failed to fetch usage records: ${usageError.message}`);
        }

        // Get DID billing from balance_transactions
        const { data: didTransactions, error: didError } = await supabase
            .from('balance_transactions')
            .select('amount, description, reference_type, created_at')
            .eq('organization_id', organizationId)
            .in('reference_type', ['did_purchase', 'did_renewal', 'phone_number_billing'])
            .gte('created_at', startDate.toISOString())
            .lte('created_at', endDate.toISOString());

        if (didError) {
            console.error('Error fetching DID transactions:', didError);
            // Continue without DID data - the frontend will show partial data
            // but won't fail completely
        }

        // Category mapping for usage types
        const categoryMap = {
            'ultravox_call': 'Outbound Calling',
            'twilio_call': 'Outbound Calling',
            'ai_call': 'Outbound Calling',
            'receptionist_call': 'Receptionist',
            'sms_outbound': 'SMS',
            'sms_inbound': 'SMS',
            'connection_fee': 'Outbound Calling'
        };

        // Aggregate by category
        const categories = {};

        // Process usage records
        (usageRecords || []).forEach(record => {
            const category = categoryMap[record.usage_type] || 'Other';
            if (!categories[category]) {
                categories[category] = {
                    category,
                    totalCostCents: 0,
                    totalCostDollars: 0,
                    count: 0,
                    totalDurationSeconds: 0,
                    billableDurationSeconds: 0
                };
            }
            categories[category].totalCostCents += record.total_cost_cents || 0;
            categories[category].count += 1;
            categories[category].totalDurationSeconds += record.duration_seconds || 0;
            categories[category].billableDurationSeconds += record.billable_duration_seconds || 0;
        });

        // Process DID transactions - debits are stored as NEGATIVE amounts in balance_transactions
        // We use Math.abs() to convert to positive cost values for display
        const didTotalDollars = (didTransactions || []).reduce((sum, tx) => {
            // Debits are negative, so we take absolute value to get the actual charge amount
            return sum + Math.abs(tx.amount || 0);
        }, 0);
        const didTotalCents = Math.round(didTotalDollars * 100);
        
        if (didTotalCents > 0 || (didTransactions && didTransactions.length > 0)) {
            categories['Phone Numbers (DIDs)'] = {
                category: 'Phone Numbers (DIDs)',
                totalCostCents: didTotalCents,
                totalCostDollars: didTotalDollars,
                count: (didTransactions || []).length,
                totalDurationSeconds: 0,
                billableDurationSeconds: 0
            };
        }

        // Calculate totals for all categories
        Object.keys(categories).forEach(key => {
            categories[key].totalCostDollars = categories[key].totalCostCents / 100;
        });

        // Sort by cost descending
        const sortedCategories = Object.values(categories).sort((a, b) => b.totalCostCents - a.totalCostCents);

        // Calculate grand total
        const grandTotal = sortedCategories.reduce((sum, cat) => sum + cat.totalCostCents, 0);

        res.json({
            success: true,
            data: {
                categories: sortedCategories,
                grandTotalCents: grandTotal,
                grandTotalDollars: grandTotal / 100,
                period: {
                    startDate: startDate.toISOString(),
                    endDate: endDate.toISOString()
                }
            }
        });

    } catch (error) {
        console.error('Error getting usage by category:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get usage by category',
            details: error.message
        });
    }
});

// ============================================================================
// CARD CHARGE HISTORY (Stripe payments, top-ups, auto-refills)
// ============================================================================

/**
 * GET /api/v1/billing/organizations/:org_id/card-charges
 * Get history of charges to the organization's card
 */
router.get('/organizations/:org_id/card-charges', authenticateToken, requireApprovedOrganization, requireAnyPermission(['billing:read', 'billing:read_own']), async (req, res) => {
    try {
        const organizationId = req.params.org_id;
        const { limit = 50, offset = 0 } = req.query;

        // Get credit transactions (top-ups) from balance_transactions
        const { data: creditTransactions, error: creditError } = await supabase
            .from('balance_transactions')
            .select('id, amount, description, reference_type, stripe_payment_intent_id, created_at, metadata')
            .eq('organization_id', organizationId)
            .eq('transaction_type', 'credit')
            .order('created_at', { ascending: false })
            .range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);

        if (creditError) {
            throw new Error(`Failed to fetch card charges: ${creditError.message}`);
        }

        // Format the transactions
        const cardCharges = (creditTransactions || []).map(tx => {
            // Determine charge type
            let chargeType = 'Manual Top-Up';
            if (tx.description?.toLowerCase().includes('auto') || tx.reference_type === 'auto_refill') {
                chargeType = 'Auto-Recharge';
            } else if (tx.reference_type === 'initial_balance') {
                chargeType = 'Initial Balance';
            } else if (tx.reference_type === 'promotional_credit') {
                chargeType = 'Promotional Credit';
            }

            return {
                id: tx.id,
                amount: tx.amount,
                amountFormatted: `$${Math.abs(tx.amount).toFixed(2)}`,
                chargeType,
                description: tx.description,
                stripePaymentIntentId: tx.stripe_payment_intent_id,
                date: tx.created_at,
                status: 'completed' // All recorded transactions are completed
            };
        });

        // Get total count for pagination
        const { count, error: countError } = await supabase
            .from('balance_transactions')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', organizationId)
            .eq('transaction_type', 'credit');

        res.json({
            success: true,
            data: {
                charges: cardCharges,
                pagination: {
                    total: count || cardCharges.length,
                    limit: parseInt(limit),
                    offset: parseInt(offset),
                    hasMore: (parseInt(offset) + cardCharges.length) < (count || 0)
                }
            }
        });

    } catch (error) {
        console.error('Error getting card charges:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get card charge history',
            details: error.message
        });
    }
});

// ============================================================================
// RECEPTIONIST BILLING ROUTES
// ============================================================================

// Mount receptionist billing routes
router.use('/receptionist', receptionistBillingRoutes);

// ============================================================================
// ENTERPRISE BILLING ROUTES
// ============================================================================

// Mount enterprise billing routes
router.use('/enterprise', enterpriseBillingRoutes);

// Also mount balance endpoints directly for easier access
router.use('/', enterpriseBillingRoutes);

export default router;