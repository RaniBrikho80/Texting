import { createClient } from '@supabase/supabase-js';
import { billingLog } from '../../../shared/logging-config.js';
import notificationService from '../../organizations/services/NotificationService.js';
import orgAdminEmailService from '../../notifications/services/OrgAdminEmailService.js';
import UniversalCallValidationService from './UniversalCallValidationService.js';
import OrganizationQuotaManagerService from './OrganizationQuotaManagerService.js';
import StripeService from './StripeService.js';

/**
 * Billing Service - Comprehensive billing management service
 * Handles usage-based billing, balance tracking, cost calculations, and billing operations
 * Replaces both subscription and usage billing systems with unified usage-based approach
 */
class BillingService {
    constructor() {
        // Validate required environment variables
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
        }
        
        // Initialize Supabase client with service role key for backend operations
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
        
        // Balance threshold for notifications
        this.LOW_BALANCE_THRESHOLD = 10.00; // $10
        this.CRITICAL_BALANCE_THRESHOLD = 5.00; // $5
        
        // Track notification state to avoid spamming
        this.notificationState = new Map();
    }

    // ============================================================================
    // USAGE-BASED BILLING METHODS
    // ============================================================================

    /**
     * Record usage for billing
     * @param {string} organizationId - Organization ID
     * @param {string} usageType - Type of usage (ultravox_call, twilio_call)
     * @param {number} durationSeconds - Duration in seconds
     * @param {number} unitPriceCents - Price per unit in cents
     * @param {Object} metadata - Additional metadata
     * @returns {Promise<Object>} Usage record result
     */
    async recordUsage(organizationId, usageType, durationSeconds, unitPriceCents, metadata = {}) {
        const maxRetries = 3;
        let lastError;

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                // Check if this is the Lojiq internal organization (bypass billing)
                const { data: orgCheck } = await this.supabase
                    .from('organizations')
                    .select('is_lojiq_internal, bypass_payment')
                    .eq('id', organizationId)
                    .single();
                
                const isInternalOrg = orgCheck?.is_lojiq_internal || false;
                
                // Get current billing period with retry logic
                const billingPeriod = await this.getCurrentBillingPeriod(organizationId);
                
                // Calculate billable duration and cost based on usage type rules
                const { billableDuration, quantity, totalCostCents } = this.calculateUsageCost(usageType, durationSeconds, unitPriceCents);
                
                // Check for duplicate usage record to prevent double billing
                if (metadata.call_id) {
                    const { data: existingRecord } = await this.supabase
                        .from('usage_records')
                        .select('id')
                        .eq('call_id', metadata.call_id)
                        .eq('usage_type', usageType)
                        .single();
                    
                    if (existingRecord) {
                        console.log(`[BillingService] ⚠️ Usage record already exists for call ${metadata.call_id}, type ${usageType}`);
                        return {
                            success: true,
                            usageRecord: existingRecord,
                            totalCostCents,
                            totalCostDollars: totalCostCents / 100,
                            duplicate: true
                        };
                    }
                }
                
                // Determine billing category based on usage type and context
                const category = this.determineBillingCategory(usageType, metadata);
                
                // Insert usage record with enhanced metadata
                const usageRecordData = {
                    organization_id: organizationId,
                    call_id: metadata.call_id || null,
                    campaign_id: metadata.campaign_id || null,
                    usage_type: usageType,
                    category: category,
                    description: metadata.description || `${usageType} usage`,
                    started_at: metadata.started_at || new Date().toISOString(),
                    ended_at: metadata.ended_at || new Date().toISOString(),
                    duration_seconds: durationSeconds,
                    billable_duration_seconds: billableDuration,
                    unit_price_cents: unitPriceCents,
                    quantity: quantity,
                    total_cost_cents: totalCostCents,
                    billing_period_id: billingPeriod.id,
                    metadata: {
                        ...metadata,
                        creation_attempt: attempt,
                        creation_timestamp: new Date().toISOString()
                    }
                };

                const { data, error } = await this.supabase
                    .from('usage_records')
                    .insert(usageRecordData)
                    .select()
                    .single();

                if (error) {
                    throw new Error(`Failed to record usage: ${error.message}`);
                }

                // Removed verbose logging for performance - this was logging for every single call
                
                // Automatic balance deduction
                let balanceDeducted = false;
                let transactionId = null;
                let paymentWaived = false;
                
                // Handle Lojiq internal organization - skip balance deduction but continue normal processing
                if (isInternalOrg) {
                    console.log(`[BillingService] 💜 Skipping balance deduction for Lojiq internal org ${organizationId} - usage recorded for analytics`);
                    paymentWaived = true;
                    
                    // Mark as internal usage with waived payment
                    await this.supabase
                        .from('usage_records')
                        .update({
                            payment_status: 'waived',
                            metadata: {
                                ...usageRecordData.metadata,
                                is_internal_usage: true,
                                billing_bypass_reason: 'lojiq_internal_org'
                            }
                        })
                        .eq('id', data.id);
                }
                
                // Process balance deduction for non-internal orgs
                // CRITICAL: Always allow negative balances for usage charges to ensure billing is never waived
                if (!isInternalOrg && metadata.autoDeduct !== false) {  // Allow opt-out for special cases
                    try {
                        const totalCostDollars = totalCostCents / 100;
                        
                        // Deduct from balance - ALWAYS allow negative balance to ensure charges are recorded
                        // This prevents billing from being silently waived when balance is insufficient
                        const deductionResult = await this.debitBalance(
                            organizationId,
                            totalCostDollars,
                            `${usageType} usage - ${durationSeconds}s`,
                            'fee',  // Changed from 'call_usage' to 'fee' which is an allowed reference_type
                            data.id,  // Reference the usage record ID
                            {
                                ...metadata,
                                usage_record_id: data.id,
                                usage_type: usageType,  // Explicitly include for category inference
                                duration_seconds: durationSeconds,
                                billable_duration_seconds: billableDuration
                            },
                            { allowNegativeBalance: true, category: category }  // CRITICAL: Pass the category explicitly
                        );
                        
                        transactionId = deductionResult.transactionId;
                        balanceDeducted = true;
                        
                        // Update usage record with transaction reference
                        await this.supabase
                            .from('usage_records')
                            .update({
                                balance_transaction_id: transactionId,
                                payment_status: 'paid'
                            })
                            .eq('id', data.id);
                            
                        billingLog(`✅ Auto-deducted $${totalCostDollars.toFixed(4)} from org ${organizationId} balance for ${usageType}`);
                    } catch (deductError) {
                        console.error(`[BillingService] ⚠️ Failed to auto-deduct balance for org ${organizationId}:`, deductError.message);
                        // Don't throw - usage is recorded, just balance deduction failed
                        // This should only happen for actual errors, not insufficient balance (which now creates negative balance)
                        
                        // Update usage record to show payment pending
                        await this.supabase
                            .from('usage_records')
                            .update({
                                payment_status: 'failed',
                                metadata: {
                                    ...data.metadata,
                                    balance_deduction_error: deductError.message,
                                    balance_deduction_failed_at: new Date().toISOString()
                                }
                            })
                            .eq('id', data.id);
                    }
                }
                
                return {
                    success: true,
                    usageRecord: data,
                    totalCostCents,
                    totalCostDollars: totalCostCents / 100,
                    attempt,
                    balanceDeducted,
                    transactionId,
                    internalUsage: isInternalOrg,
                    paymentWaived
                };
            } catch (error) {
                lastError = error;
                console.error(`[BillingService] ❌ Attempt ${attempt}/${maxRetries} failed to record ${usageType} usage for org ${organizationId}:`, error.message);
                
                if (attempt < maxRetries) {
                    // Exponential backoff: 1s, 2s, 4s
                    const delay = Math.pow(2, attempt - 1) * 1000;
                    console.log(`[BillingService] Retrying in ${delay}ms...`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                } else {
                    console.error(`[BillingService] 💥 All ${maxRetries} attempts failed for ${usageType} usage recording`);
                }
            }
        }

        // If we get here, all retries failed
        throw new Error(`Failed to record ${usageType} usage after ${maxRetries} attempts. Last error: ${lastError.message}`);
    }

    /**
     * Record Ultravox usage with 1-minute minimum billing
     * @param {string} organizationId - Organization ID
     * @param {number} durationSeconds - Call duration in seconds
     * @param {Object} metadata - Additional metadata (call_id, etc.)
     * @returns {Promise<Object>} Usage record result
     */
    async recordUltravoxUsage(organizationId, durationSeconds, metadata = {}) {
        try {
            // Ultravox pricing: $0.25/minute = 25 cents/minute
            const unitPriceCents = 25;
            
            return await this.recordUsage(
                organizationId,
                'ultravox_call',
                durationSeconds,
                unitPriceCents,
                {
                    ...metadata,
                    description: 'Ultravox AI call time'
                }
            );
        } catch (error) {
            console.error(`Failed to record Ultravox usage for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Record Twilio usage with per-second accuracy
     * @param {string} organizationId - Organization ID
     * @param {number} durationSeconds - Call duration in seconds
     * @param {Object} metadata - Additional metadata (call_id, etc.)
     * @returns {Promise<Object>} Usage record result
     */
    async recordTwilioUsage(organizationId, durationSeconds, metadata = {}) {
        try {
            // Twilio pricing: $0.03/minute = 3 cents/minute
            const unitPriceCents = 3;
            
            return await this.recordUsage(
                organizationId,
                'twilio_call',
                durationSeconds,
                unitPriceCents,
                {
                    ...metadata,
                    description: 'Twilio call time'
                }
            );
        } catch (error) {
            console.error(`Failed to record Twilio usage for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Record Twilio connection fee (charged once per call attempt)
     * This covers AMD detection, connection overhead, and per-call infrastructure costs
     * @param {string} organizationId - Organization ID
     * @param {Object} metadata - Additional metadata (call_id, call_sid, etc.)
     * @returns {Promise<Object>} Usage record result
     */
    async recordTwilioConnectionFee(organizationId, metadata = {}) {
        try {
            // Connection fee: $0.01 per call = 1 cent per call
            const connectionFeeCents = 1;
            
            return await this.recordUsage(
                organizationId,
                'twilio_connection_fee',
                1, // 1 unit = 1 call
                connectionFeeCents,
                {
                    ...metadata,
                    description: 'Twilio call connection fee (AMD + overhead)'
                }
            );
        } catch (error) {
            console.error(`Failed to record Twilio connection fee for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Calculate usage cost based on usage type and billing rules
     * @param {string} usageType - Type of usage
     * @param {number} durationSeconds - Duration in seconds
     * @param {number} unitPriceCents - Price per minute in cents
     * @returns {Object} Billing calculation result
     */
    calculateUsageCost(usageType, durationSeconds, unitPriceCents) {
        let billableDuration = durationSeconds;
        let quantity = durationSeconds / 60; // Convert to minutes
        
        // Apply usage-specific billing rules
        switch (usageType) {
            case 'ultravox_call':
                // Minimum 30 second billing, but no rounding up beyond minimum
                billableDuration = Math.max(30, durationSeconds);
                quantity = billableDuration / 60;
                break;
            case 'twilio_call':
                // Per-second accuracy with minimum 1 cent billing
                billableDuration = durationSeconds;
                quantity = durationSeconds / 60;
                break;
            case 'twilio_connection_fee':
                // Fixed per-call fee - no duration-based calculation
                billableDuration = 1; // 1 unit = 1 call
                quantity = 1;
                break;
            default:
                // Default: per-second accuracy
                billableDuration = durationSeconds;
                quantity = durationSeconds / 60;
        }
        
        // Calculate cost with proper precision and minimum billing
        const exactCostCents = quantity * unitPriceCents;
        let totalCostCents;
        
        if (usageType === 'twilio_call') {
            // For Twilio calls: minimum 3 cents for any call duration > 0 (matches $0.03/min rate floor)
            totalCostCents = durationSeconds > 0 ? Math.max(3, Math.round(exactCostCents)) : 0;
        } else if (usageType === 'twilio_connection_fee') {
            // For connection fee: exact amount, no rounding needed
            totalCostCents = unitPriceCents;
        } else {
            // For other types: round normally
            totalCostCents = Math.round(exactCostCents);
        }
        
        billingLog(`Cost calculation for ${usageType}: ${durationSeconds}s = ${quantity.toFixed(4)} min * ${unitPriceCents} cents = ${exactCostCents.toFixed(4)} cents (rounded to ${totalCostCents} cents)`);
        
        return {
            billableDuration,
            quantity,
            totalCostCents
        };
    }

    /**
     * Determine billing category based on usage type and metadata
     * Categories: outbound_calling, inbound_calling, cps_capacity, sms, did_rental
     * @param {string} usageType - Type of usage
     * @param {Object} metadata - Usage metadata
     * @returns {string} Billing category
     */
    determineBillingCategory(usageType, metadata = {}) {
        // SMS-related usage
        if (usageType.toLowerCase().includes('sms') || usageType.toLowerCase().includes('text')) {
            return 'sms';
        }
        
        // DID-related usage (phone number rentals)
        if (usageType.toLowerCase().includes('did') || 
            usageType.toLowerCase().includes('phone_number') ||
            usageType === 'did_rental' || 
            usageType === 'did_purchase' ||
            usageType === 'did_monthly') {
            return 'did_rental';
        }
        
        // CPS capacity charges
        if (usageType.toLowerCase().includes('cps') || usageType === 'cps_charge') {
            return 'cps_capacity';
        }
        
        // Call-related usage - determine inbound vs outbound
        if (usageType === 'ultravox_call' || usageType === 'twilio_call' || usageType === 'twilio_connection_fee') {
            // If campaign_id is present, it's an outbound (campaign) call
            if (metadata.campaign_id) {
                return 'outbound_calling';
            }
            // If service_type is receptionist or no campaign_id, it's inbound
            if (metadata.service_type === 'receptionist' || 
                metadata.is_receptionist === true || 
                metadata.call_type === 'inbound') {
                return 'inbound_calling';
            }
            // Default to inbound for calls without campaign_id
            return 'inbound_calling';
        }
        
        // Default: try to infer from metadata
        if (metadata.campaign_id) {
            return 'outbound_calling';
        }
        
        // Fallback - return null for unknown categories
        return null;
    }

    /**
     * Get current billing period for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Current billing period
     */
    async getCurrentBillingPeriod(organizationId) {
        try {
            const now = new Date();
            const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
            
            billingLog(`getCurrentBillingPeriod for org ${organizationId}, looking for period starting ${currentMonthStart.toISOString().split('T')[0]}`);
            
            // Try to get existing billing period for current month
            let { data: period, error } = await this.supabase
                .from('billing_periods')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('period_start', currentMonthStart.toISOString().split('T')[0])
                .single();
                
            billingLog(`billing_periods query result:`, { period, error });

            if (error && error.code !== 'PGRST116') {
                throw new Error(`Failed to get billing period: ${error.message}`);
            }

            // Create billing period if it doesn't exist
            if (!period) {
                const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
                const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                
                const { data: newPeriod, error: createError } = await this.supabase
                    .from('billing_periods')
                    .insert({
                        organization_id: organizationId,
                        period_start: startDate.toISOString().split('T')[0],
                        period_end: endDate.toISOString().split('T')[0],
                        status: 'active'
                    })
                    .select()
                    .single();

                if (createError) {
                    throw new Error(`Failed to create billing period: ${createError.message}`);
                }

                period = newPeriod;
                console.log(`Created new billing period for organization ${organizationId}: ${startDate.toISOString().split('T')[0]}`);
            }

            return period;
        } catch (error) {
            console.error(`Failed to get current billing period for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get usage summary for organization
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Object>} Usage summary
     */
    async getUsageSummary(organizationId, filters = {}) {
        try {
            // Determine date range for filtering
            let startDate, endDate;
            
            if (filters.startDate && filters.endDate) {
                // Use provided date range
                startDate = filters.startDate;
                endDate = filters.endDate;
                billingLog(`Using provided date range: ${startDate} to ${endDate}`);
            } else {
                // Default to current month
                const now = new Date();
                const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
                const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
                
                startDate = currentMonthStart.toISOString();
                endDate = currentMonthEnd.toISOString();
                billingLog(`Using current month range: ${startDate} to ${endDate}`);
            }

            // Get billing period info for metadata (but don't filter by it)
            let billingPeriod;
            try {
                billingPeriod = await this.getCurrentBillingPeriod(organizationId);
            } catch (error) {
                billingLog(`Could not get billing period, continuing without it:`, error.message);
                billingPeriod = {
                    period_start: startDate.split('T')[0],
                    period_end: endDate.split('T')[0]
                };
            }

            billingLog(`Retrieved billing period for metadata:`, {
                id: billingPeriod?.id,
                start: billingPeriod?.period_start,
                end: billingPeriod?.period_end,
                status: billingPeriod?.status
            });

            // Get ALL usage records for the date range with pagination
            billingLog(`Building usage_records query for org ${organizationId}, date range ${startDate} to ${endDate}`);
            billingLog(`Filters received:`, filters);
            
            let allUsageRecords = [];
            let hasMore = true;
            let offset = 0;
            const limit = 1000; // Supabase limit

            while (hasMore) {
                billingLog(`Building usage_records query - filtering by created_at timestamp`);
                let query = this.supabase
                    .from('usage_records')
                    .select('*')
                    .eq('organization_id', organizationId)
                    .gte('created_at', startDate)
                    .lte('created_at', endDate)
                    .range(offset, offset + limit - 1);

                if (filters.campaignId) {
                    query = query.eq('campaign_id', filters.campaignId);
                    billingLog(`Added campaign_id filter: ${filters.campaignId}`);
                }

                if (filters.usageType) {
                    query = query.eq('usage_type', filters.usageType);
                    billingLog(`Added usage_type filter: ${filters.usageType}`);
                }
                
                // Filter by payment status if specified, otherwise only count paid records for totals
                if (filters.paymentStatus) {
                    query = query.eq('payment_status', filters.paymentStatus);
                    billingLog(`Added payment_status filter: ${filters.paymentStatus}`);
                }

                billingLog(`Fetching records ${offset} to ${offset + limit - 1}...`);
                const { data: batchRecords, error } = await query.order('created_at', { ascending: false });

                if (error) {
                    billingLog(`Error fetching usage records:`, error);
                    throw new Error(`Failed to get usage records: ${error.message}`);
                }

                billingLog(`Batch result: ${batchRecords ? batchRecords.length : 0} records`);
                
                if (batchRecords && batchRecords.length > 0) {
                    allUsageRecords = allUsageRecords.concat(batchRecords);
                    
                    // Check if we got fewer records than the limit (means we're done)
                    if (batchRecords.length < limit) {
                        hasMore = false;
                    } else {
                        offset += limit;
                    }
                } else {
                    hasMore = false;
                }
            }

            billingLog(`Total usage records retrieved: ${allUsageRecords.length}`);

            // Calculate summary with proper initialization
            const summary = {
                billingPeriod,
                totalCostCents: 0,
                totalCostDollars: 0,
                totalRecords: allUsageRecords.length,
                totalMinutes: 0,
                byUsageType: {},
                byPaymentStatus: {
                    paid: { count: 0, totalCostCents: 0, totalCostDollars: 0 },
                    failed: { count: 0, totalCostCents: 0, totalCostDollars: 0 },
                    pending: { count: 0, totalCostCents: 0, totalCostDollars: 0 },
                    waived: { count: 0, totalCostCents: 0, totalCostDollars: 0 }
                },
                records: allUsageRecords
            };

            billingLog(`Initial summary object:`, {
                totalCostCents: summary.totalCostCents,
                totalMinutes: summary.totalMinutes,
                totalRecords: summary.totalRecords
            });

            allUsageRecords.forEach(record => {
                const costCents = parseInt(record.total_cost_cents) || parseInt(record.cost_cents) || 0;
                const minutes = parseFloat(record.quantity) || 0;
                const paymentStatus = record.payment_status || 'pending';
                
                // Only count 'paid' records in the main totals for accurate billing display
                if (paymentStatus === 'paid') {
                    summary.totalCostCents += costCents;
                    summary.totalMinutes += minutes;
                }
                
                // Track by payment status for transparency
                if (summary.byPaymentStatus[paymentStatus]) {
                    summary.byPaymentStatus[paymentStatus].count++;
                    summary.byPaymentStatus[paymentStatus].totalCostCents += costCents;
                    summary.byPaymentStatus[paymentStatus].totalCostDollars = summary.byPaymentStatus[paymentStatus].totalCostCents / 100;
                }

                if (!summary.byUsageType[record.usage_type]) {
                    summary.byUsageType[record.usage_type] = {
                        count: 0,
                        totalMinutes: 0,
                        totalCostCents: 0,
                        totalCostDollars: 0,
                        paidCount: 0,
                        failedCount: 0,
                        records: []
                    };
                }

                summary.byUsageType[record.usage_type].count++;
                if (paymentStatus === 'paid') {
                    summary.byUsageType[record.usage_type].paidCount++;
                    summary.byUsageType[record.usage_type].totalMinutes += minutes;
                    summary.byUsageType[record.usage_type].totalCostCents += costCents;
                    summary.byUsageType[record.usage_type].totalCostDollars = summary.byUsageType[record.usage_type].totalCostCents / 100;
                } else if (paymentStatus === 'failed') {
                    summary.byUsageType[record.usage_type].failedCount++;
                }
                summary.byUsageType[record.usage_type].records.push(record);
            });

            // Ensure totals are properly set even with no records
            summary.totalCostCents = summary.totalCostCents || 0;
            summary.totalMinutes = summary.totalMinutes || 0;
            summary.totalCostDollars = summary.totalCostCents / 100;

            billingLog(`After processing - totalCostCents: ${summary.totalCostCents}, totalMinutes: ${summary.totalMinutes}`);

            billingLog(`Final summary:`, {
                totalRecords: summary.totalRecords,
                totalCostCents: summary.totalCostCents,
                totalCostDollars: summary.totalCostDollars,
                totalMinutes: summary.totalMinutes
            });

            return summary;
        } catch (error) {
            console.error(`Failed to get usage summary for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get current costs for organization (real-time)
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Current costs breakdown
     */
    async getCurrentCosts(organizationId) {
        try {
            const summary = await this.getUsageSummary(organizationId);
            
            return {
                currentPeriod: `${summary.billingPeriod.period_start} to ${summary.billingPeriod.period_end}`,
                totalCostCents: summary.totalCostCents,
                totalCostDollars: summary.totalCostDollars,
                totalMinutes: summary.totalMinutes,
                breakdown: summary.byUsageType,
                lastUpdated: new Date().toISOString()
            };
        } catch (error) {
            console.error(`Failed to get current costs for organization ${organizationId}:`, error);
            throw error;
        }
    }
// ============================================================================
    // FRONTEND-FRIENDLY CALL-BASED BILLING METHODS
    // ============================================================================

    /**
     * Get call-based usage summary for frontend (hides service details)
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Object>} Call-based usage summary
     */
    async getCallBasedUsageSummary(organizationId, filters = {}) {
        try {
            billingLog(`CALL-BASED SUMMARY: Starting for org ${organizationId}`);
            billingLog(`CALL-BASED SUMMARY: Received filters:`, filters);
            
            // Get the raw usage summary first
            const rawSummary = await this.getUsageSummary(organizationId, filters);
            
            billingLog(`CALL-BASED SUMMARY: Raw summary from getUsageSummary:`, {
                totalRecords: rawSummary.totalRecords,
                totalCostCents: rawSummary.totalCostCents,
                totalMinutes: rawSummary.totalMinutes,
                recordsLength: rawSummary.records ? rawSummary.records.length : 0
            });
            
            // Get call data to determine connected vs voicemail
            let callQuery = this.supabase
                .from('calls')
                .select('id, disposition, answered_by, status, duration, campaign_id')
                .eq('organization_id', organizationId);
            
            // If filtering by campaign, add that filter to call data too
            if (filters.campaignId) {
                callQuery = callQuery.eq('campaign_id', filters.campaignId);
                billingLog(`CALL-BASED SUMMARY: Filtering calls by campaign_id: ${filters.campaignId}`);
            }
            
            const { data: callData, error: callError } = await callQuery;
            
            if (callError) {
                console.warn('Could not fetch call data for disposition analysis:', callError.message);
            }
            
            billingLog(`CALL-BASED SUMMARY: Retrieved ${callData ? callData.length : 0} calls for disposition analysis`);
            
            // Debug: Log sample call data to understand the structure
            if (callData && callData.length > 0) {
                billingLog(`CALL-BASED SUMMARY: Sample call data:`, {
                    sampleCall: {
                        id: callData[0].id,
                        answered_by: callData[0].answered_by,
                        status: callData[0].status,
                        disposition: callData[0].disposition
                    },
                    totalCalls: callData.length
                });
            }
            
            // Create call disposition lookup using answered_by and status fields
            const callDispositions = {};
            const categorizationDebug = { answered: 0, voicemail: 0, other: 0 };
            
            if (callData) {
                // Track null answered_by for warning
                let nullAnsweredByCount = 0;
                
                callData.forEach(call => {
                    // Enhanced categorization logic with better handling of edge cases
                    let callType = 'unknown';
                    
                    // Log call details for debugging
                    billingLog(`CATEGORIZING CALL ${call.call_sid}:`, {
                        answered_by: call.answered_by,
                        status: call.status,
                        duration: call.duration,
                        campaign_id: call.campaign_id
                    });
                    
                    // Track null answered_by
                    if (call.answered_by === null) {
                        nullAnsweredByCount++;
                    }
                    
                    // Primary categorization based on answered_by field
                    if (call.answered_by === 'human') {
                        callType = 'answered'; // Human answered = connected call
                        categorizationDebug.answered++;
                    } else if (call.answered_by === 'machine_start' ||
                               call.answered_by === 'machine_end_beep' ||
                               call.answered_by === 'machine_end_silence' ||
                               call.status === 'voicemail') {
                        callType = 'voicemail'; // Machine/voicemail detected
                        categorizationDebug.voicemail++;
                    } else if (call.answered_by === 'fax') {
                        callType = 'fax';
                        categorizationDebug.other++;
                    } else if (call.answered_by === 'no_answer' || call.status === 'no-answer') {
                        callType = 'no-answer';
                        categorizationDebug.other++;
                    } else if (call.answered_by === 'busy' || call.status === 'busy') {
                        callType = 'busy';
                        categorizationDebug.other++;
                    } else if (call.status === 'failed') {
                        // Failed calls - check duration to determine if invalid number
                        callType = 'failed';
                        categorizationDebug.other++;
                        if (call.duration < 5) {
                            billingLog(`Call ${call.call_sid} failed quickly (${call.duration}s) - likely invalid number`);
                        }
                    } else if (call.answered_by === null) {
                        // Handle null answered_by with intelligent fallbacks
                        if (call.status === 'completed' && call.duration > 30) {
                            // Completed calls with significant duration but no AMD data
                            // are likely human answered (AMD webhook may have failed)
                            callType = 'answered';
                            categorizationDebug.answered++;
                            billingLog(`WARNING: Call ${call.call_sid} categorized as answered based on duration (${call.duration}s) despite null answered_by`);
                        } else if (call.status === 'completed' && call.duration <= 30) {
                            // Short completed calls might be voicemail
                            callType = 'voicemail';
                            categorizationDebug.voicemail++;
                            billingLog(`WARNING: Call ${call.call_sid} categorized as voicemail based on short duration (${call.duration}s) with null answered_by`);
                        } else {
                            callType = 'other';
                            categorizationDebug.other++;
                            billingLog(`WARNING: Call ${call.call_sid} has null answered_by and status ${call.status} - categorized as other`);
                        }
                    } else {
                        callType = 'other';
                        categorizationDebug.other++;
                        billingLog(`Call ${call.call_sid} with answered_by='${call.answered_by}' categorized as other`);
                    }
                    
                    // Log categorization for analysis
                    if (process.env.ENABLE_BILLING_LOGGING === 'true') {
                        try {
                            logBillingCategorization(call.call_sid, callType, call);
                        } catch (e) {
                            // Enhanced logging not available, continue without it
                        }
                    }
                    
                    billingLog(`Call ${call.call_sid} final category: ${callType}`);
                    callDispositions[call.id] = callType;
                });
                
                // Log warning for high percentage of null answered_by
                const nullAnsweredByPercentage = (nullAnsweredByCount / callData.length) * 100;
                if (nullAnsweredByPercentage > 20) {
                    billingLog(`WARNING: High percentage of calls with null answered_by: ${nullAnsweredByPercentage.toFixed(2)}% for org ${organizationId}`, {
                        totalCalls: callData.length,
                        nullCount: nullAnsweredByCount,
                        percentage: nullAnsweredByPercentage
                    });
                }
                
                
            }
            
            // Aggregate costs by call type instead of service type
            const callTypeSummary = {
                connectedCalls: {
                    count: 0,
                    totalMinutes: 0,
                    totalCostCents: 0,
                    totalCostDollars: 0
                },
                voicemailCalls: {
                    count: 0,
                    totalMinutes: 0,
                    totalCostCents: 0,
                    totalCostDollars: 0
                },
                otherCalls: {
                    count: 0,
                    totalMinutes: 0,
                    totalCostCents: 0,
                    totalCostDollars: 0
                }
            };
            
            // Process each usage record and categorize by call type
            // Removed verbose logging for performance
            
            rawSummary.records.forEach(record => {
                const callId = record.call_id;
                const disposition = callDispositions[callId] || 'unknown';
                const costCents = parseInt(record.total_cost_cents) || 0;
                const minutes = parseFloat(record.quantity) || 0;
                
                
                let category;
                if (disposition === 'answered') {
                    category = 'connectedCalls';
                } else if (disposition === 'voicemail') {
                    category = 'voicemailCalls';
                } else {
                    category = 'otherCalls';
                }
                
                callTypeSummary[category].count++;
                callTypeSummary[category].totalMinutes += minutes;
                callTypeSummary[category].totalCostCents += costCents;
                callTypeSummary[category].totalCostDollars = callTypeSummary[category].totalCostCents / 100;
            });
            
            // Calculate totals from call type summary
            const totalCallsFromTypes = Object.values(callTypeSummary).reduce((sum, type) => sum + type.count, 0);
            const totalCostFromTypes = Object.values(callTypeSummary).reduce((sum, type) => sum + type.totalCostCents, 0);
            const totalMinutesFromTypes = Object.values(callTypeSummary).reduce((sum, type) => sum + type.totalMinutes, 0);
            
            // Final categorization summary
            console.log(`[BillingService] 📈 FINAL CALL TYPE SUMMARY:`, {
                connectedCalls: {
                    count: callTypeSummary.connectedCalls.count,
                    percentage: ((callTypeSummary.connectedCalls.count / totalCallsFromTypes) * 100).toFixed(1) + '%'
                },
                voicemailCalls: {
                    count: callTypeSummary.voicemailCalls.count,
                    percentage: ((callTypeSummary.voicemailCalls.count / totalCallsFromTypes) * 100).toFixed(1) + '%'
                },
                otherCalls: {
                    count: callTypeSummary.otherCalls.count,
                    percentage: ((callTypeSummary.otherCalls.count / totalCallsFromTypes) * 100).toFixed(1) + '%'
                },
                totalProcessed: totalCallsFromTypes
            });
            
            billingLog(`CALL-BASED SUMMARY: Call type breakdown:`, {
                connectedCalls: callTypeSummary.connectedCalls,
                voicemailCalls: callTypeSummary.voicemailCalls,
                otherCalls: callTypeSummary.otherCalls
            });
            
            billingLog(`CALL-BASED SUMMARY: Totals comparison:`, {
                rawSummaryTotals: {
                    totalRecords: rawSummary.totalRecords,
                    totalCostCents: rawSummary.totalCostCents,
                    totalMinutes: rawSummary.totalMinutes
                },
                callTypeTotals: {
                    totalCalls: totalCallsFromTypes,
                    totalCostCents: totalCostFromTypes,
                    totalMinutes: totalMinutesFromTypes
                }
            });
            
            const finalSummary = {
                billingPeriod: rawSummary.billingPeriod ? {
                    start: rawSummary.billingPeriod.period_start,
                    end: rawSummary.billingPeriod.period_end
                } : {
                    start: new Date().toISOString().split('T')[0],
                    end: new Date().toISOString().split('T')[0]
                },
                totalCostCents: rawSummary.totalCostCents,
                totalCostDollars: rawSummary.totalCostDollars,
                totalMinutes: rawSummary.totalMinutes,
                totalCalls: rawSummary.totalRecords,
                callTypes: callTypeSummary,
                lastUpdated: new Date().toISOString()
            };
            
            billingLog(`CALL-BASED SUMMARY: Final summary being returned:`, {
                totalCalls: finalSummary.totalCalls,
                totalCostDollars: finalSummary.totalCostDollars,
                totalMinutes: finalSummary.totalMinutes,
                billingPeriod: finalSummary.billingPeriod
            });
            
            // Return frontend-friendly summary
            return finalSummary;
        } catch (error) {
            console.error(`Failed to get call-based usage summary for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get call-based pricing information for frontend
     * @returns {Object} Call-based pricing structure
     */
    getCallBasedPricing() {
        // Per-minute rates: Ultravox $0.25/min + Twilio $0.025/min = $0.275/min
        // Plus connection fee: $0.01 per call (covers AMD detection + connection overhead)
        const combinedPricePerMinute = 0.275;
        const connectionFeePerCall = 0.01;
        
        return {
            connectedCalls: {
                pricePerMinute: combinedPricePerMinute,
                pricePerMinuteCents: Math.round(combinedPricePerMinute * 100),
                description: "Calls answered by a person",
                minimumBilling: "1 minute minimum"
            },
            voicemailCalls: {
                pricePerMinute: combinedPricePerMinute,
                pricePerMinuteCents: Math.round(combinedPricePerMinute * 100),
                description: "Calls that go to voicemail",
                minimumBilling: "1 minute minimum"
            },
            connectionFee: {
                pricePerCall: connectionFeePerCall,
                pricePerCallCents: Math.round(connectionFeePerCall * 100),
                description: "Connection fee per call (AMD detection + overhead)"
            },
            currency: "USD",
            breakdown: {
                ultravoxPerMinute: 0.25,
                twilioPerMinute: 0.025,
                connectionPerCall: connectionFeePerCall
            }
        };
    }

    /**
     * Get current call-based costs for organization (frontend-friendly)
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Current call-based costs
     */
    async getCallBasedCurrentCosts(organizationId) {
        try {
            const summary = await this.getCallBasedUsageSummary(organizationId);
            const pricing = this.getCallBasedPricing();
            
            return {
                currentPeriod: `${summary.billingPeriod.start} to ${summary.billingPeriod.end}`,
                totalCostCents: summary.totalCostCents,
                totalCostDollars: summary.totalCostDollars,
                totalMinutes: summary.totalMinutes,
                totalCalls: summary.totalCalls,
                callTypes: summary.callTypes,
                pricing: pricing,
                lastUpdated: summary.lastUpdated
            };
        } catch (error) {
            console.error(`Failed to get call-based current costs for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get billing settings for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Billing settings
     */
    async getBillingSettings(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('organization_billing_settings')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            if (error && error.code !== 'PGRST116') {
                throw new Error(`Failed to get billing settings: ${error.message}`);
            }

            // Return default settings if none exist
            if (!data) {
                return {
                    organization_id: organizationId,
                    billing_cycle: 'monthly',
                    auto_pay_enabled: false,
                    billing_threshold_cents: 10000, // $100
                    billing_email: null,
                    default_payment_method_id: null,
                    send_usage_alerts: true,
                    usage_alert_threshold_cents: 5000 // $50
                };
            }

            return data;
        } catch (error) {
            console.error(`Failed to get billing settings for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Update billing settings for organization
     * @param {string} organizationId - Organization ID
     * @param {Object} settings - Settings to update
     * @returns {Promise<Object>} Updated settings
     */
    async updateBillingSettings(organizationId, settings) {
        try {
            const { data, error } = await this.supabase
                .from('organization_billing_settings')
                .upsert({
                    organization_id: organizationId,
                    ...settings,
                    updated_at: new Date().toISOString()
                })
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to update billing settings: ${error.message}`);
            }

            console.log(`Updated billing settings for organization ${organizationId}`);
            return data;
        } catch (error) {
            console.error(`Failed to update billing settings for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get all pricing rules
     * @returns {Promise<Array>} Pricing rules
     */
    async getPricingRules() {
        try {
            const { data, error } = await this.supabase
                .from('pricing_rules')
                .select('*')
                .eq('active', true)
                .order('usage_type');

            if (error) {
                throw new Error(`Failed to get pricing rules: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            console.error('Failed to get pricing rules:', error);
            throw error;
        }
    }

    // ============================================================================
    // EXISTING DID BILLING METHODS (PRESERVED)
    // ============================================================================

    /**
     * Get organization balance
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Balance information
     */
    async getOrganizationBalance(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('organization_balances')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            if (error && error.code !== 'PGRST116') { // Not found error
                throw new Error(`Failed to get balance: ${error.message}`);
            }

            // If no balance record exists, create one with zero balance
            if (!data) {
                const { data: newBalance, error: createError } = await this.supabase
                    .from('organization_balances')
                    .insert({
                        organization_id: organizationId,
                        balance: 0.00,
                        currency: 'USD'
                    })
                    .select()
                    .single();

                if (createError) {
                    throw new Error(`Failed to create balance record: ${createError.message}`);
                }

                return newBalance;
            }

            return data;
        } catch (error) {
            console.error(`Failed to get organization balance for ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Check if organization has sufficient balance for an operation
     * If insufficient, attempts auto-recharge before returning failure
     * @param {string} organizationId - Organization ID
     * @param {number} estimatedCostDollars - Estimated cost in dollars
     * @param {number} buffer - Buffer percentage (default 10%)
     * @param {Object} options - Additional options
     * @param {boolean} options.attemptAutoRecharge - Whether to attempt auto-recharge if balance is low (default true)
     * @returns {Promise<Object>} Balance check result
     */
    async checkSufficientBalance(organizationId, estimatedCostDollars, buffer = 0.10, options = {}) {
        const { attemptAutoRecharge = true } = options;
        
        try {
            let balance = await this.getOrganizationBalance(organizationId);
            const requiredBalance = estimatedCostDollars * (1 + buffer); // Add buffer
            
            let hasSufficientBalance = balance.balance >= requiredBalance;
            let autoRechargeAttempted = false;
            let autoRechargeResult = null;
            
            // If insufficient balance and auto-recharge is enabled, attempt to charge
            if (!hasSufficientBalance && attemptAutoRecharge) {
                try {
                    // Check if we've recently attempted auto-recharge (debounce - 60 seconds)
                    // Do this BEFORE logging to avoid log spam
                    const recentAttemptKey = `auto_recharge_${organizationId}`;
                    const now = Date.now();
                    
                    if (!this._autoRechargeAttempts) {
                        this._autoRechargeAttempts = new Map();
                    }
                    
                    const lastAttempt = this._autoRechargeAttempts.get(recentAttemptKey);
                    const DEBOUNCE_MS = 60000; // 60 seconds between attempts
                    
                    if (lastAttempt && (now - lastAttempt) < DEBOUNCE_MS) {
                        // Silently skip - no log spam for debounced attempts
                        autoRechargeAttempted = true;
                        autoRechargeResult = { success: false, reason: 'debounced' };
                    } else {
                        // Only log when we're actually going to attempt auto-recharge
                        console.log(`[BillingService] ⚠️ Insufficient balance for org ${organizationId}: $${balance.balance.toFixed(2)} < $${requiredBalance.toFixed(2)}, attempting auto-recharge...`);
                        // Record this attempt
                        this._autoRechargeAttempts.set(recentAttemptKey, now);
                        
                        // Use the already-imported StripeService to avoid circular dependency
                        // Create instance without passing BillingService to avoid infinite loop
                        const stripeService = new StripeService();
                        
                        // Call checkAutoRecharge directly on StripeService
                        // Note: checkAutoRecharge doesn't call back to BillingService.checkSufficientBalance,
                        // it only calls addCredit which doesn't create a loop
                        autoRechargeResult = await stripeService.checkAutoRecharge(organizationId, requiredBalance);
                        autoRechargeAttempted = true;
                        
                        if (autoRechargeResult?.success) {
                            console.log(`[BillingService] ✅ Auto-recharge successful for org ${organizationId}: $${autoRechargeResult.chargedAmount}`);
                            
                            // Re-fetch balance after successful recharge
                            balance = await this.getOrganizationBalance(organizationId);
                            hasSufficientBalance = balance.balance >= requiredBalance;
                            
                            console.log(`[BillingService] 💰 Updated balance for org ${organizationId}: $${balance.balance.toFixed(2)}, sufficient: ${hasSufficientBalance}`);
                        } else if (autoRechargeResult) {
                            console.log(`[BillingService] ❌ Auto-recharge failed for org ${organizationId}: ${autoRechargeResult.error || 'Unknown error'}`);
                        } else {
                            console.log(`[BillingService] ℹ️ Auto-recharge not available for org ${organizationId} (not enabled or no payment method)`);
                        }
                    }
                } catch (rechargeError) {
                    console.error(`[BillingService] ❌ Error during auto-recharge attempt for org ${organizationId}:`, rechargeError);
                    autoRechargeAttempted = true;
                    autoRechargeResult = { success: false, error: rechargeError.message };
                }
            } else if (!hasSufficientBalance) {
                console.log(`[BillingService] ⚠️ Insufficient balance for org ${organizationId}: $${balance.balance.toFixed(2)} < $${requiredBalance.toFixed(2)} (auto-recharge disabled in options)`);
            }
            
            const result = {
                hasSufficientBalance,
                currentBalance: balance.balance,
                requiredAmount: requiredBalance,
                estimatedCost: estimatedCostDollars,
                bufferAmount: estimatedCostDollars * buffer,
                shortfall: Math.max(0, requiredBalance - balance.balance),
                autoRechargeAttempted,
                autoRechargeResult
            };
            
            return result;
        } catch (error) {
            console.error(`[BillingService] Failed to check balance for org ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Add credit to organization balance
     * @param {string} organizationId - Organization ID
     * @param {number} amount - Credit amount
     * @param {string} description - Transaction description
     * @param {string} referenceType - Reference type (e.g., 'stripe_payment')
     * @param {string} referenceId - Reference ID
     * @param {string} processedBy - User ID who processed the transaction
     * @param {Object} metadata - Additional metadata
     * @returns {Promise<Object>} Transaction result
     */
    async addCredit(organizationId, amount, description, referenceType = 'manual_adjustment', referenceId = null, processedBy = null, metadata = {}) {
        try {
            if (amount <= 0) {
                throw new Error('Credit amount must be positive');
            }

            // Use the database function to create the transaction
            const { data, error } = await this.supabase.rpc('create_balance_transaction', {
                p_organization_id: organizationId,
                p_transaction_type: 'credit',
                p_amount: amount,
                p_currency: 'USD',
                p_description: description,
                p_reference_type: referenceType,
                p_reference_id: referenceId,
                p_processed_by: processedBy,
                p_stripe_payment_intent_id: metadata.stripePaymentIntentId || null,
                p_metadata: metadata
            });

            if (error) {
                throw new Error(`Failed to add credit: ${error.message}`);
            }

            console.log(`Added credit of $${amount} to organization ${organizationId}`);
            return {
                success: true,
                transactionId: data,
                amount,
                organizationId
            };
        } catch (error) {
            console.error(`Failed to add credit for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Debit from organization balance
     * @param {string} organizationId - Organization ID
     * @param {number} amount - Debit amount
     * @param {string} description - Transaction description
     * @param {string} referenceType - Reference type (e.g., 'did_purchase')
     * @param {string} referenceId - Reference ID
     * @param {Object} metadata - Additional metadata
     * @param {Object} options - Additional options
     * @param {boolean} options.allowNegativeBalance - Allow this charge to create a negative balance (use for essential charges like DID billing)
     * @param {string} options.category - Billing category (outbound_calling, inbound_calling, cps_capacity, sms, did_rental)
     * @returns {Promise<Object>} Transaction result
     */
    async debitBalance(organizationId, amount, description, referenceType = 'did_purchase', referenceId = null, metadata = {}, options = {}) {
        try {
            if (amount <= 0) {
                throw new Error('Debit amount must be positive');
            }

            // Essential charges (like DID purchases/renewals) can be explicitly marked to allow negative balances
            // This ensures phone numbers aren't released due to temporary balance issues
            // Callers must explicitly opt-in via options.allowNegativeBalance
            const allowNegativeBalance = options.allowNegativeBalance === true;
            
            // Determine billing category from options or infer from context
            const category = options.category || this.inferCategoryFromContext(referenceType, description, metadata);
            
            // Check if organization has sufficient balance (skip if allowNegativeBalance is set)
            if (!allowNegativeBalance) {
                const balance = await this.getOrganizationBalance(organizationId);
                if (balance.balance < amount) {
                    throw new Error('Insufficient balance');
                }
            }

            // Include category in metadata for tracking
            const enhancedMetadata = {
                ...metadata,
                billing_category: category
            };

            // Use the database function to create the transaction (negative amount for debit)
            const { data, error } = await this.supabase.rpc('create_balance_transaction', {
                p_organization_id: organizationId,
                p_transaction_type: 'debit',
                p_amount: -amount, // Negative for debit
                p_currency: 'USD',
                p_description: description,
                p_reference_type: referenceType,
                p_reference_id: referenceId,
                p_processed_by: null,
                p_stripe_payment_intent_id: null,
                p_metadata: enhancedMetadata
            });

            if (error) {
                throw new Error(`Failed to debit balance: ${error.message}`);
            }

            // Update the transaction with the category column (if column exists)
            if (category && data) {
                await this.supabase
                    .from('balance_transactions')
                    .update({ category })
                    .eq('id', data)
                    .then(() => {})
                    .catch(() => {}); // Silently fail if column doesn't exist yet
            }

            billingLog(`Debited $${amount} from organization ${organizationId} (category: ${category})`);
            
            // Check balance after deduction and send notifications if needed (don't await to avoid slowing down)
            this.checkBalanceAndNotify(organizationId).catch(e => 
                console.warn(`[BillingService] Non-critical: Failed to check balance notifications:`, e.message)
            );
            
            return {
                success: true,
                transactionId: data,
                amount,
                organizationId,
                category
            };
        } catch (error) {
            console.error(`Failed to debit balance for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Infer billing category from context when not explicitly provided
     * @param {string} referenceType - Reference type
     * @param {string} description - Transaction description
     * @param {Object} metadata - Transaction metadata
     * @returns {string|null} Inferred category
     */
    inferCategoryFromContext(referenceType, description, metadata = {}) {
        const descLower = (description || '').toLowerCase();
        const refLower = (referenceType || '').toLowerCase();
        const usageType = (metadata.usage_type || '').toLowerCase();
        
        // CPS capacity
        if (refLower.includes('cps') || descLower.includes('cps') || descLower.includes('calls per second')) {
            return 'cps_capacity';
        }
        
        // DID rental
        if (refLower.includes('did') || refLower.includes('phone') || 
            descLower.includes('did') || descLower.includes('phone number') ||
            refLower === 'did_purchase' || refLower === 'did_rental') {
            return 'did_rental';
        }
        
        // SMS
        if (refLower.includes('sms') || descLower.includes('sms') || descLower.includes('text') ||
            usageType.includes('sms')) {
            return 'sms';
        }
        
        // Call-related - check for explicit usage types first
        const isCallRelated = descLower.includes('call') || 
            descLower.includes('ultravox') || 
            descLower.includes('twilio') ||
            usageType.includes('call') ||
            usageType.includes('ultravox') ||
            usageType.includes('twilio') ||
            refLower.includes('call');
            
        if (isCallRelated || metadata.call_id) {
            // Outbound: has campaign_id
            if (metadata.campaign_id) {
                return 'outbound_calling';
            }
            // Inbound: no campaign_id (receptionist, custom agents)
            return 'inbound_calling';
        }
        
        // Check metadata for campaign hints (outbound calling)
        if (metadata.campaign_id) {
            return 'outbound_calling';
        }
        
        return null;
    }

    /**
     * Check organization balance and send notifications if low
     * @param {string} organizationId - Organization ID
     * @returns {Promise<void>}
     */
    async checkBalanceAndNotify(organizationId) {
        try {
            // Get current balance
            const balanceInfo = await this.getOrganizationBalance(organizationId);
            const currentBalance = balanceInfo.balance;
            
            // Get organization details
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('name')
                .eq('id', organizationId)
                .single();
                
            if (orgError || !org) {
                console.error(`Failed to get organization details for notifications:`, orgError);
                return;
            }
            
            // Get notification state for this org
            const lastNotification = this.notificationState.get(organizationId) || {};
            const now = Date.now();
            const notificationCooldown = 3600000; // 1 hour cooldown between same notifications
            
            // Check if balance is exhausted
            if (currentBalance <= 0) {
                if (!lastNotification.exhaustedSentAt ||
                    (now - lastNotification.exhaustedSentAt) > notificationCooldown) {
                    
                    console.log(`[BillingService] 🚨 Sending balance exhausted notification for org ${organizationId}`);
                    
                    // Send email notification to all org admins
                    try {
                        await orgAdminEmailService.sendLowBalanceNotification(organizationId, {
                            currentBalance,
                            threshold: 0,
                            severity: 'exhausted'
                        });
                    } catch (emailError) {
                        console.error(`Failed to send balance exhausted email to admins:`, emailError);
                    }
                    
                    // Update notification state
                    this.notificationState.set(organizationId, {
                        ...lastNotification,
                        exhaustedSentAt: now
                    });
                }
            }
            // Check if balance is critically low
            else if (currentBalance <= this.CRITICAL_BALANCE_THRESHOLD) {
                if (!lastNotification.criticalSentAt ||
                    (now - lastNotification.criticalSentAt) > notificationCooldown) {
                    
                    console.log(`[BillingService] ⚠️ Sending critical balance notification for org ${organizationId}`);
                    
                    // Send email notification to all org admins
                    try {
                        await orgAdminEmailService.sendLowBalanceNotification(organizationId, {
                            currentBalance,
                            threshold: this.CRITICAL_BALANCE_THRESHOLD,
                            severity: 'critical'
                        });
                    } catch (emailError) {
                        console.error(`Failed to send critical balance email to admins:`, emailError);
                    }
                    
                    // Update notification state
                    this.notificationState.set(organizationId, {
                        ...lastNotification,
                        criticalSentAt: now
                    });
                }
            }
            // Check if balance is low
            else if (currentBalance <= this.LOW_BALANCE_THRESHOLD) {
                if (!lastNotification.lowSentAt ||
                    (now - lastNotification.lowSentAt) > (notificationCooldown * 4)) { // 4 hour cooldown for low balance
                    
                    console.log(`[BillingService] 💡 Sending low balance notification for org ${organizationId}`);
                    
                    // Send email notification to all org admins
                    try {
                        await orgAdminEmailService.sendLowBalanceNotification(organizationId, {
                            currentBalance,
                            threshold: this.LOW_BALANCE_THRESHOLD,
                            severity: 'low'
                        });
                    } catch (emailError) {
                        console.error(`Failed to send low balance email to admins:`, emailError);
                    }
                    
                    // Update notification state
                    this.notificationState.set(organizationId, {
                        ...lastNotification,
                        lowSentAt: now
                    });
                }
            }
        } catch (error) {
            console.error(`Failed to check balance and notify for organization ${organizationId}:`, error);
            // Don't throw - this is a non-critical operation
        }
    }

    /**
     * Create DID usage record and bill organization
     * @param {string} organizationId - Organization ID
     * @param {string} phoneNumberId - Phone number ID
     * @param {string} usageType - Usage type (setup_fee, monthly_fee, usage_fee)
     * @param {number} quantity - Quantity (default 1)
     * @param {number} unitCost - Cost per unit
     * @param {string} currency - Currency code
     * @param {Object} metadata - Additional metadata
     * @param {boolean} autoBill - Whether to automatically bill the organization
     * @returns {Promise<Object>} Usage record result
     */
    async createUsageRecord(organizationId, phoneNumberId, usageType, quantity = 1, unitCost, currency = 'USD', metadata = {}, autoBill = true) {
        try {
            const totalCost = quantity * unitCost;
            let balanceTransactionId = null;

            // If autoBill is true, deduct from balance first
            if (autoBill) {
                const balanceResult = await this.deductBalance(
                    organizationId,
                    totalCost,
                    `DID ${usageType.replace(/_/g, ' ')}`,
                    'did_charge',
                    phoneNumberId
                );

                if (!balanceResult.success) {
                    throw new Error('Failed to deduct balance for DID usage');
                }

                balanceTransactionId = balanceResult.transactionId;
            }

            // Insert directly into did_usage_records table
            const { data, error } = await this.supabase
                .from('did_usage_records')
                .insert({
                    organization_id: organizationId,
                    phone_number_id: phoneNumberId,
                    usage_type: usageType,
                    usage_period_start: metadata.periodStart || null,
                    usage_period_end: metadata.periodEnd || null,
                    quantity: quantity,
                    unit_cost: unitCost,
                    total_cost: totalCost,
                    currency: currency,
                    billed_at: autoBill ? new Date().toISOString() : null,
                    balance_transaction_id: balanceTransactionId,
                    carrier_invoice_id: metadata.carrierInvoiceId || null,
                    metadata: metadata || {}
                })
                .select('id')
                .single();

            if (error) {
                throw new Error(`Failed to create usage record: ${error.message}`);
            }

            console.log(`✅ Created DID usage record for ${usageType}: $${totalCost.toFixed(2)} for organization ${organizationId}`);
            
            // For non-autoBill (subscription) orgs, check if pending charges exceed threshold
            if (!autoBill) {
                await this.checkAndProcessPendingDIDCharges(organizationId);
            }
            
            return {
                success: true,
                usageRecordId: data.id,
                totalCost: totalCost,
                organizationId,
                phoneNumberId,
                balanceTransactionId
            };
        } catch (error) {
            console.error(`Failed to create usage record for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get pending DID charges for a subscription organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Pending charges total and records
     */
    async getPendingDIDCharges(organizationId) {
        try {
            const { data: records, error } = await this.supabase
                .from('did_usage_records')
                .select('id, total_cost, usage_type, phone_number_id, created_at')
                .eq('organization_id', organizationId)
                .is('billed_at', null);

            if (error) {
                throw new Error(`Failed to get pending DID charges: ${error.message}`);
            }

            const totalPending = (records || []).reduce((sum, r) => sum + (r.total_cost || 0), 0);
            return {
                records: records || [],
                totalPending,
                count: (records || []).length
            };
        } catch (error) {
            console.error(`Failed to get pending DID charges for org ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Check and process pending DID charges if they exceed the threshold
     * Auto-charges the customer's card when pending charges exceed $50
     * @param {string} organizationId - Organization ID
     * @param {number} threshold - Threshold in dollars (default $50)
     * @returns {Promise<Object|null>} Charge result or null if not triggered
     */
    async checkAndProcessPendingDIDCharges(organizationId, threshold = 50) {
        try {
            const pending = await this.getPendingDIDCharges(organizationId);
            
            if (pending.totalPending < threshold) {
                return null; // Not enough to trigger auto-charge
            }

            console.log(`[BillingService] 💳 Pending DID charges ($${pending.totalPending.toFixed(2)}) exceed threshold ($${threshold}), triggering auto-charge for org ${organizationId}`);

            // Get organization to check if it's a subscription org with Stripe customer
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, billing_model, stripe_customer_id_live, stripe_customer_id_test')
                .eq('id', organizationId)
                .single();

            if (orgError || !org) {
                console.warn(`[BillingService] Cannot find org ${organizationId} for auto-charge`);
                return null;
            }

            // Only process subscription organizations
            if (org.billing_model !== 'subscription') {
                console.log(`[BillingService] Org ${organizationId} is not subscription model, skipping auto-charge`);
                return null;
            }

            // Get the appropriate Stripe customer ID
            const stripeSecretKey = process.env.STRIPE_SECRET_KEY || '';
            const isLiveMode = stripeSecretKey.startsWith('sk_live_');
            const stripeCustomerId = isLiveMode ? org.stripe_customer_id_live : org.stripe_customer_id_test;

            if (!stripeCustomerId) {
                console.warn(`[BillingService] No Stripe customer ID for subscription org ${organizationId}`);
                return null;
            }

            // Use the static import from top of file
            const stripeService = new StripeService();

            // Execute subscription DID charge (doesn't add credits, just charges for DID costs)
            const chargeResult = await stripeService.chargeSubscriptionDIDCosts(
                organizationId,
                pending.totalPending,
                stripeCustomerId,
                { recordCount: pending.records.length }
            );

            if (chargeResult.success) {
                // Mark all pending records as billed
                const recordIds = pending.records.map(r => r.id);
                const now = new Date().toISOString();

                const { error: updateError } = await this.supabase
                    .from('did_usage_records')
                    .update({ billed_at: now })
                    .in('id', recordIds);

                if (updateError) {
                    console.error(`[BillingService] Failed to mark DID records as billed:`, updateError);
                } else {
                    console.log(`[BillingService] ✅ Marked ${recordIds.length} DID usage records as billed`);
                }

                return {
                    success: true,
                    chargedAmount: pending.totalPending,
                    recordsBilled: recordIds.length,
                    paymentIntentId: chargeResult.paymentIntentId
                };
            } else {
                console.error(`[BillingService] Auto-charge failed for org ${organizationId}:`, chargeResult.error);
                return {
                    success: false,
                    error: chargeResult.error,
                    pendingAmount: pending.totalPending
                };
            }
        } catch (error) {
            console.error(`[BillingService] Error processing pending DID charges for org ${organizationId}:`, error);
            return null;
        }
    }

    /**
     * Check if a subscription organization is eligible for their first free DID
     * First phone number is free for subscription accounts
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} { isFirstNumberFree, existingDIDCount, isSubscriptionOrg }
     */
    async checkFirstNumberFreeEligibility(organizationId) {
        try {
            // Get organization to check billing model
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, billing_model')
                .eq('id', organizationId)
                .single();

            if (orgError || !org) {
                console.warn(`[BillingService] Cannot find org ${organizationId} for first number check`);
                return { isFirstNumberFree: false, existingDIDCount: 0, isSubscriptionOrg: false };
            }

            const isSubscriptionOrg = org.billing_model === 'subscription';

            // Count existing active phone numbers for this organization
            const { count, error: countError } = await this.supabase
                .from('phone_numbers')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (countError) {
                console.error(`[BillingService] Error counting DIDs for org ${organizationId}:`, countError);
                return { isFirstNumberFree: false, existingDIDCount: 0, isSubscriptionOrg };
            }

            const existingDIDCount = count || 0;
            const isFirstNumberFree = isSubscriptionOrg && existingDIDCount === 0;

            console.log(`[BillingService] First number check for org ${organizationId}: isSubscription=${isSubscriptionOrg}, existingDIDs=${existingDIDCount}, firstFree=${isFirstNumberFree}`);

            return {
                isFirstNumberFree,
                existingDIDCount,
                isSubscriptionOrg,
                pricePerMonth: isFirstNumberFree ? 0 : 1.50
            };
        } catch (error) {
            console.error(`[BillingService] Error checking first number eligibility for org ${organizationId}:`, error);
            return { isFirstNumberFree: false, existingDIDCount: 0, isSubscriptionOrg: false };
        }
    }

    /**
     * Charge a subscription organization upfront for DID provisioning
     * First number is free, subsequent numbers cost $1.50
     * @param {string} organizationId - Organization ID
     * @param {number} numberOfDIDs - Number of DIDs being provisioned
     * @returns {Promise<Object>} Charge result
     */
    async chargeSubscriptionDIDUpfront(organizationId, numberOfDIDs = 1) {
        try {
            const eligibility = await this.checkFirstNumberFreeEligibility(organizationId);

            if (!eligibility.isSubscriptionOrg) {
                // Non-subscription orgs use balance-based billing, no upfront charge
                return { 
                    success: true, 
                    charged: false, 
                    reason: 'not_subscription_org',
                    message: 'Organization uses balance-based billing'
                };
            }

            // Calculate how many DIDs need to be charged
            let freeNumbers = eligibility.isFirstNumberFree ? 1 : 0;
            let chargeableNumbers = Math.max(0, numberOfDIDs - freeNumbers);
            let totalCharge = chargeableNumbers * 1.50;

            if (totalCharge === 0) {
                return {
                    success: true,
                    charged: false,
                    reason: 'first_number_free',
                    message: 'First phone number is free for your subscription!',
                    freeNumbers,
                    chargeableNumbers: 0,
                    totalCharge: 0
                };
            }

            // Get Stripe customer ID
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('stripe_customer_id_live, stripe_customer_id_test')
                .eq('id', organizationId)
                .single();

            if (orgError || !org) {
                return { 
                    success: false, 
                    error: 'Organization not found',
                    requiresPaymentMethod: true
                };
            }

            const stripeSecretKey = process.env.STRIPE_SECRET_KEY || '';
            const isLiveMode = stripeSecretKey.startsWith('sk_live_');
            const stripeCustomerId = isLiveMode ? org.stripe_customer_id_live : org.stripe_customer_id_test;

            if (!stripeCustomerId) {
                return { 
                    success: false, 
                    error: 'No payment method on file. Please add a payment method to continue.',
                    requiresPaymentMethod: true
                };
            }

            // Charge via Stripe
            const stripeService = new StripeService();
            const chargeResult = await stripeService.chargeSubscriptionDIDCosts(
                organizationId,
                totalCharge,
                stripeCustomerId,
                { 
                    type: 'did_provisioning_upfront',
                    numberOfDIDs: chargeableNumbers,
                    freeNumbers
                }
            );

            if (chargeResult.success) {
                // Create a one-time payment token for provisioning verification
                const paymentToken = `didpay_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
                
                // Store payment token in stripe_payments for server-side verification
                const { error: insertError } = await this.supabase
                    .from('stripe_payments')
                    .insert({
                        organization_id: organizationId,
                        stripe_payment_id: chargeResult.paymentIntentId,
                        amount: totalCharge,
                        status: 'succeeded',
                        payment_type: 'did_upfront',
                        metadata: {
                            payment_token: paymentToken,
                            did_count: chargeableNumbers,
                            consumed: false,
                            expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString()
                        },
                        created_at: new Date().toISOString()
                    });
                
                if (insertError) {
                    console.error(`[BillingService] Failed to store payment token:`, insertError);
                    return {
                        success: false,
                        error: 'Failed to record payment. Please try again.',
                        requiresRetry: true
                    };
                }
                
                console.log(`[BillingService] ✅ Charged subscription org ${organizationId} $${totalCharge.toFixed(2)} for ${chargeableNumbers} DID(s), token: ${paymentToken}`);
                return {
                    success: true,
                    charged: true,
                    freeNumbers,
                    chargeableNumbers,
                    totalCharge,
                    paymentIntentId: chargeResult.paymentIntentId,
                    paymentToken,
                    message: `Successfully charged $${totalCharge.toFixed(2)} for ${chargeableNumbers} phone number(s)`
                };
            } else {
                return {
                    success: false,
                    error: chargeResult.error || 'Payment failed',
                    requiresPaymentMethod: chargeResult.error?.includes('payment method')
                };
            }
        } catch (error) {
            console.error(`[BillingService] Error charging subscription DID upfront for org ${organizationId}:`, error);
            return { 
                success: false, 
                error: error.message || 'Payment processing failed'
            };
        }
    }

    /**
     * Verify and consume a DID payment token for provisioning (truly atomic operation)
     * Uses single UPDATE with all validation in WHERE clause for race-condition safety
     * @param {string} organizationId - Organization ID
     * @param {string} paymentToken - Payment token from chargeSubscriptionDIDUpfront
     * @param {number} requestedDIDs - Number of DIDs being provisioned
     * @returns {Promise<Object>} { valid, error, paidDIDCount }
     */
    async verifyAndConsumeDIDPaymentToken(organizationId, paymentToken, requestedDIDs) {
        try {
            if (!paymentToken) {
                return { valid: false, error: 'No payment token provided' };
            }

            const now = new Date().toISOString();
            
            // TRULY ATOMIC: Single UPDATE that validates and consumes in one operation
            // All conditions (token match, not consumed, not expired, sufficient count) 
            // are checked in the WHERE clause so concurrent requests cannot both succeed
            const { data: updateResult, error: updateError } = await this.supabase
                .rpc('consume_did_payment_token', {
                    p_organization_id: organizationId,
                    p_payment_token: paymentToken,
                    p_requested_dids: requestedDIDs,
                    p_consumed_at: now
                });

            // If RPC doesn't exist, fall back to conditional update approach
            if (updateError && updateError.message?.includes('function') && updateError.message?.includes('does not exist')) {
                console.log(`[BillingService] RPC not available, using fallback atomic update`);
                return await this._fallbackAtomicTokenConsume(organizationId, paymentToken, requestedDIDs, now);
            }

            if (updateError) {
                console.error(`[BillingService] Token consumption error:`, updateError);
                return { valid: false, error: 'Payment verification failed' };
            }

            // RPC returns the result of consumption attempt
            if (!updateResult || !updateResult.success) {
                const errorMsg = updateResult?.error || 'Payment token invalid, expired, or already used';
                console.warn(`[BillingService] Token ${paymentToken} failed: ${errorMsg}`);
                return { valid: false, error: errorMsg };
            }

            console.log(`[BillingService] ✅ Payment token ${paymentToken} atomically consumed for org ${organizationId}`);
            return { 
                valid: true, 
                paidDIDCount: updateResult.did_count,
                paymentId: updateResult.payment_id
            };
        } catch (error) {
            console.error(`[BillingService] Error verifying payment token:`, error);
            return { valid: false, error: error.message };
        }
    }

    /**
     * Fallback atomic token consumption using conditional UPDATE
     * Used when RPC function doesn't exist in database
     */
    async _fallbackAtomicTokenConsume(organizationId, paymentToken, requestedDIDs, consumedAt) {
        // Find matching payment first to get metadata
        const { data: payments, error: fetchError } = await this.supabase
            .from('stripe_payments')
            .select('*')
            .eq('organization_id', organizationId)
            .eq('payment_type', 'did_upfront')
            .eq('status', 'succeeded')
            .order('created_at', { ascending: false })
            .limit(10);

        if (fetchError || !payments || payments.length === 0) {
            return { valid: false, error: 'No valid payment found' };
        }

        // Find the payment with matching token that hasn't been consumed
        const payment = payments.find(p => 
            p.metadata?.payment_token === paymentToken && 
            p.metadata?.consumed !== true
        );

        if (!payment) {
            return { valid: false, error: 'Payment token invalid or already used' };
        }

        // Check expiration (10 minute window)
        const expiresAt = new Date(payment.metadata.expires_at);
        if (new Date() > expiresAt) {
            return { valid: false, error: 'Payment token expired' };
        }

        // Verify DID count - allow payment to cover >= requested DIDs
        const paidDIDCount = payment.metadata.did_count;
        if (paidDIDCount < requestedDIDs) {
            return { 
                valid: false, 
                error: `Payment covers ${paidDIDCount} DIDs but ${requestedDIDs} requested` 
            };
        }

        // ATOMIC UPDATE: Update only if not yet consumed
        // Check both boolean false and absence of consumed key
        const { data: updateResult, error: updateError, count } = await this.supabase
            .from('stripe_payments')
            .update({
                metadata: {
                    ...payment.metadata,
                    consumed: true,
                    consumed_at: consumedAt,
                    actual_dids_provisioned: requestedDIDs
                }
            })
            .eq('id', payment.id)
            .or('metadata->>consumed.is.null,metadata->>consumed.eq.false')
            .select();

        // If no rows updated, token was already consumed by concurrent request
        if (updateError || !updateResult || updateResult.length === 0) {
            console.warn(`[BillingService] Token ${paymentToken} already consumed by concurrent request (fallback)`);
            return { valid: false, error: 'Payment token already used by another request' };
        }

        console.log(`[BillingService] ✅ Token ${paymentToken} consumed via fallback method`);
        return { 
            valid: true, 
            paidDIDCount,
            paymentId: payment.id
        };
    }

    /**
     * Get subscription DID pricing info for display in UI
     * @param {string} organizationId - Organization ID
     * @param {number} numberOfDIDs - Number of DIDs to price
     * @returns {Promise<Object>} Pricing breakdown
     */
    async getSubscriptionDIDPricing(organizationId, numberOfDIDs = 1) {
        try {
            const eligibility = await this.checkFirstNumberFreeEligibility(organizationId);

            if (!eligibility.isSubscriptionOrg) {
                return {
                    isSubscriptionOrg: false,
                    message: 'Enterprise billing - DIDs billed through balance'
                };
            }

            let freeNumbers = eligibility.isFirstNumberFree ? Math.min(1, numberOfDIDs) : 0;
            let chargeableNumbers = Math.max(0, numberOfDIDs - freeNumbers);
            let upfrontCharge = chargeableNumbers * 1.50;
            let monthlyRecurring = numberOfDIDs * 1.50; // All numbers have monthly fee after first month

            return {
                isSubscriptionOrg: true,
                existingDIDCount: eligibility.existingDIDCount,
                isFirstNumberFree: eligibility.isFirstNumberFree,
                numberOfDIDs,
                freeNumbers,
                chargeableNumbers,
                pricePerNumber: 1.50,
                upfrontCharge,
                monthlyRecurring,
                gracePeriodDays: 30,
                messages: {
                    pricing: freeNumbers > 0 
                        ? `Your first number is FREE! Additional numbers are $1.50/month each.`
                        : `Each phone number costs $1.50/month.`,
                    monthlyFee: `This is a monthly fee to keep your number(s) active and maintained.`,
                    paymentWarning: `Please keep a valid payment method on file. If payment fails, your number(s) may be released after 30 days.`
                }
            };
        } catch (error) {
            console.error(`[BillingService] Error getting subscription DID pricing:`, error);
            throw error;
        }
    }

    /**
     * Get balance transaction history
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @param {number} limit - Number of records to return
     * @param {number} offset - Offset for pagination
     * @returns {Promise<Array>} Transaction history
     */
    async getTransactionHistory(organizationId, filters = {}, limit = 50, offset = 0) {
        try {
            let query = this.supabase
                .from('balance_transactions')
                .select('*')
                .eq('organization_id', organizationId);

            // Apply filters
            if (filters.transactionType) {
                query = query.eq('transaction_type', filters.transactionType);
            }
            if (filters.referenceType) {
                query = query.eq('reference_type', filters.referenceType);
            }
            if (filters.startDate) {
                query = query.gte('created_at', filters.startDate);
            }
            if (filters.endDate) {
                query = query.lte('created_at', filters.endDate);
            }

            const { data, error } = await query
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1);

            if (error) {
                throw new Error(`Failed to get transaction history: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            console.error(`Failed to get transaction history for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get usage records for organization
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @param {number} limit - Number of records to return
     * @param {number} offset - Offset for pagination
     * @returns {Promise<Array>} Usage records
     */
    async getUsageRecords(organizationId, filters = {}, limit = 50, offset = 0) {
        try {
            let query = this.supabase
                .from('did_usage_records')
                .select(`
                    *,
                    phone_numbers (
                        phone_number,
                        area_code,
                        number_type
                    )
                `)
                .eq('organization_id', organizationId);

            // Apply filters
            if (filters.usageType) {
                query = query.eq('usage_type', filters.usageType);
            }
            if (filters.phoneNumberId) {
                query = query.eq('phone_number_id', filters.phoneNumberId);
            }
            if (filters.startDate) {
                query = query.gte('created_at', filters.startDate);
            }
            if (filters.endDate) {
                query = query.lte('created_at', filters.endDate);
            }
            if (filters.billed !== undefined) {
                if (filters.billed) {
                    query = query.not('billed_at', 'is', null);
                } else {
                    query = query.is('billed_at', null);
                }
            }

            const { data, error } = await query
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1);

            if (error) {
                throw new Error(`Failed to get usage records: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            console.error(`Failed to get usage records for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Calculate monthly DID costs for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Monthly cost breakdown
     */
    async calculateMonthlyCosts(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('phone_numbers')
                .select('monthly_cost, currency, number_type')
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (error) {
                throw new Error(`Failed to calculate monthly costs: ${error.message}`);
            }

            const costBreakdown = {
                total: 0,
                currency: 'USD',
                byType: {},
                numberOfDIDs: data.length
            };

            data.forEach(number => {
                const cost = parseFloat(number.monthly_cost) || 0;
                const type = number.number_type || 'local';
                
                costBreakdown.total += cost;
                
                if (!costBreakdown.byType[type]) {
                    costBreakdown.byType[type] = {
                        count: 0,
                        totalCost: 0
                    };
                }
                
                costBreakdown.byType[type].count += 1;
                costBreakdown.byType[type].totalCost += cost;
            });

            return costBreakdown;
        } catch (error) {
            console.error(`Failed to calculate monthly costs for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Process monthly billing for all organizations
     * @returns {Promise<Object>} Billing results
     */
    async processMonthlyBilling() {
        try {
            console.log('Starting monthly billing process...');
            
            // Get all active DIDs with their monthly costs
            const { data: activeDIDs, error } = await this.supabase
                .from('phone_numbers')
                .select(`
                    id,
                    organization_id,
                    phone_number,
                    monthly_cost,
                    currency,
                    number_type
                `)
                .eq('is_active', true)
                .gt('monthly_cost', 0);

            if (error) {
                throw new Error(`Failed to get active DIDs: ${error.message}`);
            }

            const results = {
                processed: 0,
                successful: 0,
                failed: 0,
                totalAmount: 0,
                errors: []
            };

            // Process each DID
            for (const did of activeDIDs) {
                try {
                    results.processed++;
                    
                    // Create usage record for monthly fee
                    const periodStart = new Date();
                    periodStart.setDate(1); // First day of current month
                    
                    const periodEnd = new Date(periodStart);
                    periodEnd.setMonth(periodEnd.getMonth() + 1);
                    periodEnd.setDate(0); // Last day of current month

                    await this.createUsageRecord(
                        did.organization_id,
                        did.id,
                        'monthly_fee',
                        1,
                        did.monthly_cost,
                        did.currency || 'USD',
                        {
                            periodStart: periodStart.toISOString().split('T')[0],
                            periodEnd: periodEnd.toISOString().split('T')[0],
                            phoneNumber: did.phone_number,
                            numberType: did.number_type
                        },
                        true // Auto-bill
                    );

                    results.successful++;
                    results.totalAmount += parseFloat(did.monthly_cost);
                    
                } catch (error) {
                    results.failed++;
                    results.errors.push({
                        phoneNumberId: did.id,
                        organizationId: did.organization_id,
                        error: error.message
                    });
                    console.error(`Failed to bill DID ${did.phone_number}:`, error);
                }
            }

            console.log(`Monthly billing completed. Processed: ${results.processed}, Successful: ${results.successful}, Failed: ${results.failed}`);
            return results;
        } catch (error) {
            console.error('Monthly billing process failed:', error);
            throw error;
        }
    }

    /**
     * Get billing summary for organization
     * @param {string} organizationId - Organization ID
     * @param {string} startDate - Start date (YYYY-MM-DD)
     * @param {string} endDate - End date (YYYY-MM-DD)
     * @returns {Promise<Object>} Billing summary
     */
    async getBillingSummary(organizationId, startDate, endDate) {
        try {
            // Get balance transactions for the period
            const transactions = await this.getTransactionHistory(organizationId, {
                startDate,
                endDate
            }, 1000, 0);

            // Get usage records for the period
            const usageRecords = await this.getUsageRecords(organizationId, {
                startDate,
                endDate
            }, 1000, 0);

            // Calculate summary
            const summary = {
                period: { startDate, endDate },
                balance: {
                    starting: 0,
                    ending: 0,
                    credits: 0,
                    debits: 0
                },
                usage: {
                    setupFees: 0,
                    monthlyFees: 0,
                    usageFees: 0,
                    total: 0
                },
                transactions: {
                    count: transactions.length,
                    totalCredits: 0,
                    totalDebits: 0
                }
            };

            // Process transactions
            transactions.forEach(transaction => {
                if (transaction.transaction_type === 'credit') {
                    summary.transactions.totalCredits += parseFloat(transaction.amount);
                    summary.balance.credits += parseFloat(transaction.amount);
                } else if (transaction.transaction_type === 'debit') {
                    summary.transactions.totalDebits += Math.abs(parseFloat(transaction.amount));
                    summary.balance.debits += Math.abs(parseFloat(transaction.amount));
                }
            });

            // Process usage records
            usageRecords.forEach(record => {
                const cost = parseFloat(record.total_cost);
                summary.usage.total += cost;
                
                switch (record.usage_type) {
                    case 'setup_fee':
                        summary.usage.setupFees += cost;
                        break;
                    case 'monthly_fee':
                        summary.usage.monthlyFees += cost;
                        break;
                    case 'usage_fee':
                        summary.usage.usageFees += cost;
                        break;
                }
            });

            // Get current balance
            const currentBalance = await this.getOrganizationBalance(organizationId);
            summary.balance.ending = currentBalance.balance;

            return summary;
        } catch (error) {
            console.error(`Failed to get billing summary for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Add funds to organization balance (alias for addCredit)
     * @param {string} organizationId - Organization ID
     * @param {number} amount - Amount to add
     * @param {string} description - Transaction description
     * @param {string} referenceType - Reference type
     * @param {string} referenceId - Reference ID
     * @param {string} processedBy - User ID who processed the transaction
     * @param {Object} metadata - Additional metadata
     * @returns {Promise<Object>} Transaction result
     */
    async addFunds(organizationId, amount, description, referenceType = 'manual_adjustment', referenceId = null, processedBy = null, metadata = {}) {
        return this.addCredit(organizationId, amount, description, referenceType, referenceId, processedBy, metadata);
    }

    /**
     * Deduct funds from organization balance (alias for debitBalance)
     * @param {string} organizationId - Organization ID
     * @param {number} amount - Amount to deduct
     * @param {string} description - Transaction description
     * @param {string} referenceType - Reference type
     * @param {string} referenceId - Reference ID
     * @param {Object} metadata - Additional metadata
     * @param {Object} options - Additional options (e.g., allowNegativeBalance)
     * @returns {Promise<Object>} Transaction result
     */
    async deductFunds(organizationId, amount, description, referenceType = 'did_purchase', referenceId = null, metadata = {}, options = {}) {
        return this.debitBalance(organizationId, amount, description, referenceType, referenceId, metadata, options);
    }


    /**
     * Configure auto-recharge settings for organization
     * @param {string} organizationId - Organization ID
     * @param {boolean} enabled - Whether auto-recharge is enabled
     * @param {number} threshold - Balance threshold to trigger recharge
     * @param {number} amount - Amount to recharge
     * @param {string} paymentMethodId - Payment method ID to use
     * @returns {Promise<Object>} Configuration result
     */
    async configureAutoRecharge(organizationId, enabled, threshold, amount, paymentMethodId) {
        try {
            // Check if auto-recharge config exists
            const { data: existingConfig, error: fetchError } = await this.supabase
                .from('organization_auto_recharge')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            let result;
            if (existingConfig) {
                // Update existing config
                const { data, error } = await this.supabase
                    .from('organization_auto_recharge')
                    .update({
                        enabled,
                        threshold_amount: threshold,
                        recharge_amount: amount,
                        payment_method_id: paymentMethodId,
                        updated_at: new Date().toISOString()
                    })
                    .eq('organization_id', organizationId)
                    .select()
                    .single();

                if (error) {
                    throw new Error(`Failed to update auto-recharge config: ${error.message}`);
                }
                result = data;
            } else {
                // Create new config
                const { data, error } = await this.supabase
                    .from('organization_auto_recharge')
                    .insert({
                        organization_id: organizationId,
                        enabled,
                        threshold_amount: threshold,
                        recharge_amount: amount,
                        payment_method_id: paymentMethodId
                    })
                    .select()
                    .single();

                if (error) {
                    throw new Error(`Failed to create auto-recharge config: ${error.message}`);
                }
                result = data;
            }

            console.log(`Auto-recharge configured for organization ${organizationId}: enabled=${enabled}`);
            
            // Transform database field names to frontend-expected names
            const transformedConfig = {
                enabled: result.enabled || false,
                threshold: result.threshold_amount || 0,
                amount: result.recharge_amount || 0,
                payment_method_id: result.payment_method_id,
                last_recharge_at: result.last_recharge_at
            };
            
            return {
                success: true,
                config: transformedConfig
            };
        } catch (error) {
            console.error(`Failed to configure auto-recharge for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get auto-recharge configuration for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Auto-recharge configuration
     */
    async getAutoRechargeConfig(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('organization_auto_recharge')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            if (error && error.code !== 'PGRST116') { // Not found error
                throw new Error(`Failed to get auto-recharge config: ${error.message}`);
            }

            // Return default config if none exists
            if (!data) {
                return {
                    enabled: false,
                    threshold: 10.00,
                    amount: 50.00,
                    payment_method_id: null,
                    last_recharge_at: null
                };
            }

            // Transform database field names to frontend-expected names
            return {
                enabled: data.enabled || false,
                threshold: data.threshold_amount || 10.00,
                amount: data.recharge_amount || 50.00,
                payment_method_id: data.payment_method_id,
                last_recharge_at: data.last_recharge_at
            };
        } catch (error) {
            console.error(`Failed to get auto-recharge config for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Generate invoice for organization
     * @param {string} organizationId - Organization ID
     * @param {string} transactionId - Transaction ID (optional)
     * @returns {Promise<Object>} Invoice data
     */
    async generateInvoice(organizationId, transactionId = null) {
        try {
            const invoice = {
                invoiceId: `INV-${Date.now()}-${organizationId.substring(0, 8)}`,
                organizationId,
                generatedAt: new Date().toISOString(),
                items: [],
                subtotal: 0,
                tax: 0,
                total: 0
            };

            if (transactionId) {
                // Generate invoice for specific transaction
                const { data: transaction, error } = await this.supabase
                    .from('balance_transactions')
                    .select('*')
                    .eq('id', transactionId)
                    .eq('organization_id', organizationId)
                    .single();

                if (error) {
                    throw new Error(`Failed to get transaction: ${error.message}`);
                }

                invoice.items.push({
                    description: transaction.description,
                    amount: Math.abs(parseFloat(transaction.amount)),
                    type: transaction.transaction_type,
                    date: transaction.created_at
                });
                invoice.subtotal = Math.abs(parseFloat(transaction.amount));
            } else {
                // Generate invoice for recent unbilled usage
                const thirtyDaysAgo = new Date();
                thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

                const usageRecords = await this.getUsageRecords(organizationId, {
                    startDate: thirtyDaysAgo.toISOString().split('T')[0],
                    billed: false
                }, 1000, 0);

                usageRecords.forEach(record => {
                    invoice.items.push({
                        description: `${record.usage_type} - ${record.phone_numbers?.phone_number || 'Unknown'}`,
                        amount: parseFloat(record.total_cost),
                        quantity: record.quantity,
                        unitCost: parseFloat(record.unit_cost),
                        date: record.created_at
                    });
                    invoice.subtotal += parseFloat(record.total_cost);
                });
            }

            // Calculate tax (0% for now)
            invoice.tax = 0;
            invoice.total = invoice.subtotal + invoice.tax;

            return invoice;
        } catch (error) {
            console.error(`Failed to generate invoice for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get cost estimate for DID operations
     * @param {string} organizationId - Organization ID
     * @param {string} operation - Operation type (purchase, monthly, etc.)
     * @param {Object} parameters - Operation parameters
     * @returns {Promise<Object>} Cost estimate
     */
    async getCostEstimate(organizationId, operation, parameters = {}) {
        try {
            const estimate = {
                operation,
                parameters,
                costs: [],
                total: 0,
                currency: 'USD'
            };

            switch (operation) {
                case 'did_purchase':
                    // Setup fee
                    estimate.costs.push({
                        type: 'setup_fee',
                        description: 'DID Setup Fee',
                        amount: 1.00
                    });
                    
                    // First month fee
                    estimate.costs.push({
                        type: 'monthly_fee',
                        description: 'First Month Fee',
                        amount: 2.00
                    });
                    break;

                case 'monthly_billing':
                    const monthlyCosts = await this.calculateMonthlyCosts(organizationId);
                    estimate.costs.push({
                        type: 'monthly_fees',
                        description: `Monthly fees for ${monthlyCosts.numberOfDIDs} DIDs`,
                        amount: monthlyCosts.total
                    });
                    break;

                case 'bulk_purchase':
                    const quantity = parameters.quantity || 1;
                    estimate.costs.push({
                        type: 'setup_fees',
                        description: `Setup fees for ${quantity} DIDs`,
                        amount: quantity * 1.00
                    });
                    estimate.costs.push({
                        type: 'monthly_fees',
                        description: `First month fees for ${quantity} DIDs`,
                        amount: quantity * 2.00
                    });
                    break;

                default:
                    throw new Error(`Unknown operation: ${operation}`);
            }

            estimate.total = estimate.costs.reduce((sum, cost) => sum + cost.amount, 0);
            return estimate;
        } catch (error) {
            console.error(`Failed to get cost estimate for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get payment methods for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} Payment methods
     */
    async getPaymentMethods(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('organization_payment_methods')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .order('is_default', { ascending: false });

            if (error) {
                throw new Error(`Failed to get payment methods: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            console.error(`Failed to get payment methods for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Add payment method for organization
     * @param {string} organizationId - Organization ID
     * @param {string} type - Payment method type (card, bank_account, etc.)
     * @param {Object} details - Payment method details
     * @param {boolean} isDefault - Whether this should be the default payment method
     * @returns {Promise<Object>} Payment method result
     */
    async addPaymentMethod(organizationId, type, details, isDefault = false) {
        try {
            // If this is set as default, unset other defaults
            if (isDefault) {
                await this.supabase
                    .from('organization_payment_methods')
                    .update({ is_default: false })
                    .eq('organization_id', organizationId);
            }

            const { data, error } = await this.supabase
                .from('organization_payment_methods')
                .insert({
                    organization_id: organizationId,
                    type,
                    details,
                    is_default: isDefault,
                    is_active: true
                })
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to add payment method: ${error.message}`);
            }

            console.log(`Added payment method for organization ${organizationId}`);
            return {
                success: true,
                paymentMethod: data
            };
        } catch (error) {
            console.error(`Failed to add payment method for organization ${organizationId}:`, error);
            throw error;
        }
    }

    // ============================================================================
    // BALANCE MONITORING SYSTEM
    // ============================================================================

    /**
     * Monitor all organization balances and return those needing attention
     * @returns {Promise<Object>} Monitoring results
     */
    async monitorAllBalances() {
        try {
            console.log(`[BillingService] 🔍 Starting balance monitoring...`);
            
            const results = {
                timestamp: new Date().toISOString(),
                totalOrganizations: 0,
                balanceExhausted: [],
                criticalBalance: [],
                lowBalance: [],
                healthyBalance: [],
                errors: []
            };
            
            // Get all active organizations
            const { data: organizations, error } = await this.supabase
                .from('organizations')
                .select('id, name')
                .eq('is_active', true);
                
            if (error) {
                throw new Error(`Failed to fetch organizations: ${error.message}`);
            }
            
            results.totalOrganizations = organizations.length;
            
            // Check each organization's balance
            for (const org of organizations) {
                try {
                    const balanceInfo = await this.getOrganizationBalance(org.id);
                    const balance = balanceInfo.balance;
                    
                    const orgInfo = {
                        id: org.id,
                        name: org.name,
                        balance: balance,
                        estimatedCallsRemaining: Math.floor(balance / 0.17) // $0.17 per minute avg
                    };
                    
                    if (balance <= 0) {
                        results.balanceExhausted.push(orgInfo);
                    } else if (balance <= this.CRITICAL_BALANCE_THRESHOLD) {
                        results.criticalBalance.push(orgInfo);
                    } else if (balance <= this.LOW_BALANCE_THRESHOLD) {
                        results.lowBalance.push(orgInfo);
                    } else {
                        results.healthyBalance.push(orgInfo);
                    }
                    
                } catch (balanceError) {
                    console.error(`Failed to check balance for org ${org.id}:`, balanceError);
                    results.errors.push({
                        organizationId: org.id,
                        organizationName: org.name,
                        error: balanceError.message
                    });
                }
            }
            
            // Log summary
            console.log(`[BillingService] ✅ Balance monitoring complete:`, {
                total: results.totalOrganizations,
                exhausted: results.balanceExhausted.length,
                critical: results.criticalBalance.length,
                low: results.lowBalance.length,
                healthy: results.healthyBalance.length,
                errors: results.errors.length
            });
            
            return results;
        } catch (error) {
            console.error(`[BillingService] ❌ Balance monitoring failed:`, error);
            throw error;
        }
    }

    /**
     * Send balance alerts for organizations that need them
     * @param {boolean} forceResend - Force resend even if recently sent
     * @returns {Promise<Object>} Alert results
     */
    async sendBalanceAlerts(forceResend = false) {
        try {
            const monitoringResults = await this.monitorAllBalances();
            const alertResults = {
                timestamp: new Date().toISOString(),
                exhaustedAlerts: { sent: 0, failed: 0 },
                criticalAlerts: { sent: 0, failed: 0 },
                lowAlerts: { sent: 0, failed: 0 }
            };
            
            // Process exhausted balances
            for (const org of monitoringResults.balanceExhausted) {
                if (org.billingEmail) {
                    try {
                        const lastNotification = this.notificationState.get(org.id) || {};
                        const now = Date.now();
                        const shouldSend = forceResend ||
                            !lastNotification.exhaustedSentAt ||
                            (now - lastNotification.exhaustedSentAt) > 3600000; // 1 hour
                        
                        if (shouldSend) {
                            await notificationService.sendBalanceExhaustedAlert({
                                organizationId: org.id,
                                to: org.billingEmail
                            });
                            
                            this.notificationState.set(org.id, {
                                ...lastNotification,
                                exhaustedSentAt: now
                            });
                            
                            alertResults.exhaustedAlerts.sent++;
                        }
                    } catch (error) {
                        console.error(`Failed to send exhausted alert for org ${org.id}:`, error);
                        alertResults.exhaustedAlerts.failed++;
                    }
                }
            }
            
            // Process critical balances
            for (const org of monitoringResults.criticalBalance) {
                if (org.billingEmail) {
                    try {
                        const lastNotification = this.notificationState.get(org.id) || {};
                        const now = Date.now();
                        const shouldSend = forceResend ||
                            !lastNotification.criticalSentAt ||
                            (now - lastNotification.criticalSentAt) > 3600000; // 1 hour
                        
                        if (shouldSend) {
                            await notificationService.sendLowBalanceAlert({
                                organizationId: org.id,
                                to: org.billingEmail,
                                balanceInfo: {
                                    currentBalance: org.balance,
                                    minimumBalance: this.CRITICAL_BALANCE_THRESHOLD,
                                    estimatedCallsRemaining: org.estimatedCallsRemaining
                                }
                            });
                            
                            this.notificationState.set(org.id, {
                                ...lastNotification,
                                criticalSentAt: now
                            });
                            
                            alertResults.criticalAlerts.sent++;
                        }
                    } catch (error) {
                        console.error(`Failed to send critical alert for org ${org.id}:`, error);
                        alertResults.criticalAlerts.failed++;
                    }
                }
            }
            
            // Process low balances
            for (const org of monitoringResults.lowBalance) {
                if (org.billingEmail) {
                    try {
                        const lastNotification = this.notificationState.get(org.id) || {};
                        const now = Date.now();
                        const shouldSend = forceResend ||
                            !lastNotification.lowSentAt ||
                            (now - lastNotification.lowSentAt) > 14400000; // 4 hours
                        
                        if (shouldSend) {
                            await notificationService.sendLowBalanceAlert({
                                organizationId: org.id,
                                to: org.billingEmail,
                                balanceInfo: {
                                    currentBalance: org.balance,
                                    minimumBalance: this.LOW_BALANCE_THRESHOLD,
                                    estimatedCallsRemaining: org.estimatedCallsRemaining
                                }
                            });
                            
                            this.notificationState.set(org.id, {
                                ...lastNotification,
                                lowSentAt: now
                            });
                            
                            alertResults.lowAlerts.sent++;
                        }
                    } catch (error) {
                        console.error(`Failed to send low balance alert for org ${org.id}:`, error);
                        alertResults.lowAlerts.failed++;
                    }
                }
            }
            
            console.log(`[BillingService] 📧 Balance alerts complete:`, alertResults);
            
            return {
                monitoring: monitoringResults,
                alerts: alertResults
            };
        } catch (error) {
            console.error(`[BillingService] ❌ Failed to send balance alerts:`, error);
            throw error;
        }
    }

    /**
     * Get balance summary for admin dashboard
     * @returns {Promise<Object>} Balance summary
     */
    async getBalanceSummary() {
        try {
            const monitoring = await this.monitorAllBalances();
            
            // Calculate total balances
            let totalBalance = 0;
            let totalExhausted = 0;
            let totalCritical = 0;
            let totalLow = 0;
            let totalHealthy = 0;
            
            monitoring.balanceExhausted.forEach(org => totalExhausted += Math.max(0, org.balance));
            monitoring.criticalBalance.forEach(org => totalCritical += org.balance);
            monitoring.lowBalance.forEach(org => totalLow += org.balance);
            monitoring.healthyBalance.forEach(org => totalHealthy += org.balance);
            
            totalBalance = totalExhausted + totalCritical + totalLow + totalHealthy;
            
            return {
                timestamp: monitoring.timestamp,
                summary: {
                    totalOrganizations: monitoring.totalOrganizations,
                    totalBalance: totalBalance,
                    averageBalance: monitoring.totalOrganizations > 0 ?
                        totalBalance / monitoring.totalOrganizations : 0
                },
                distribution: {
                    exhausted: {
                        count: monitoring.balanceExhausted.length,
                        percentage: monitoring.totalOrganizations > 0 ?
                            (monitoring.balanceExhausted.length / monitoring.totalOrganizations * 100).toFixed(1) : 0,
                        totalBalance: totalExhausted
                    },
                    critical: {
                        count: monitoring.criticalBalance.length,
                        percentage: monitoring.totalOrganizations > 0 ?
                            (monitoring.criticalBalance.length / monitoring.totalOrganizations * 100).toFixed(1) : 0,
                        totalBalance: totalCritical
                    },
                    low: {
                        count: monitoring.lowBalance.length,
                        percentage: monitoring.totalOrganizations > 0 ?
                            (monitoring.lowBalance.length / monitoring.totalOrganizations * 100).toFixed(1) : 0,
                        totalBalance: totalLow
                    },
                    healthy: {
                        count: monitoring.healthyBalance.length,
                        percentage: monitoring.totalOrganizations > 0 ?
                            (monitoring.healthyBalance.length / monitoring.totalOrganizations * 100).toFixed(1) : 0,
                        totalBalance: totalHealthy
                    }
                },
                thresholds: {
                    critical: this.CRITICAL_BALANCE_THRESHOLD,
                    low: this.LOW_BALANCE_THRESHOLD
                }
            };
        } catch (error) {
            console.error(`[BillingService] ❌ Failed to get balance summary:`, error);
            throw error;
        }
    }

    /**
     * Check and trigger auto-recharge after balance deduction
     * @param {string} organizationId - Organization ID
     */
    async checkAndTriggerAutoRecharge(organizationId) {
        try {
            const StripeService = require('./StripeService');
            const stripeService = new StripeService();
            const rechargeResult = await stripeService.checkAutoRecharge(organizationId);
            
            if (rechargeResult) {
                console.log(`Auto-recharge initiated for organization ${organizationId}`);
            }
        } catch (error) {
            console.error('Error checking auto-recharge:', error);
            // Don't throw - auto-recharge failure shouldn't break usage recording
        }
    }

    /**
     * Attempt auto-refill for immediate purchases (DIDs, etc)
     * Simpler wrapper around chargeThresholdAmount for use in purchase flows
     * @param {string} organizationId - Organization ID
     * @param {number} minimumRequired - Minimum amount needed in dollars
     * @returns {Promise<Object>} Refill result
     */
    async attemptAutoRefill(organizationId, minimumRequired = 0) {
        try {
            billingLog('💳 Attempting auto-refill for purchase', { organizationId, minimumRequired });
            
            // Use existing threshold charging logic
            const result = await this.chargeThresholdAmount(organizationId);
            
            if (result.success) {
                return {
                    success: true,
                    newBalance: result.newBalance,
                    chargedAmount: result.chargeAmount
                };
            } else {
                return {
                    success: false,
                    error: result.message || result.reason || 'Auto-refill failed',
                    reason: result.reason
                };
            }
        } catch (error) {
            console.error('[BillingService] Auto-refill failed:', error);
            return {
                success: false,
                error: error.message || 'Auto-refill failed'
            };
        }
    }

    /**
     * Charge organization when balance hits threshold
     * Charges for abs(current_balance) + $100 buffer to restore positive balance
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Charge result with payment intent details
     */
    async chargeThresholdAmount(organizationId) {
        try {
            billingLog('💳 Attempting threshold charge', { organizationId });

            // Get organization details from organizations table
            const { data: org, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, auto_billing_enabled, payment_retry_count')
                .eq('id', organizationId)
                .single();

            if (orgError || !org) {
                throw new Error(`Organization not found: ${orgError?.message || 'Unknown error'}`);
            }

            // Check if auto-billing is enabled
            if (!org.auto_billing_enabled) {
                billingLog('⚠️ Auto-billing disabled for organization', { organizationId });
                return {
                    success: false,
                    reason: 'auto_billing_disabled',
                    message: 'Auto-billing is disabled for this organization'
                };
            }

            // Get balance and Stripe customer ID from organization_balances table
            const { data: balanceData, error: balanceError } = await this.supabase
                .from('organization_balances')
                .select('balance, stripe_customer_id')
                .eq('organization_id', organizationId)
                .single();

            if (balanceError || !balanceData) {
                throw new Error(`Organization balance not found: ${balanceError?.message || 'Unknown error'}`);
            }

            const currentBalanceDollars = balanceData.balance || 0;
            const currentBalanceCents = Math.round(currentBalanceDollars * 100);
            const stripeCustomerId = balanceData.stripe_customer_id;

            // Calculate charge amount: abs(balance) + $100 buffer
            const bufferCents = 10000; // $100
            const chargeAmountCents = Math.abs(currentBalanceCents) + bufferCents;
            const chargeAmountDollars = chargeAmountCents / 100;

            billingLog('💰 Calculated charge amount', {
                organizationId,
                currentBalance: currentBalanceDollars,
                chargeAmount: chargeAmountDollars,
                buffer: bufferCents / 100
            });

            // Initialize Stripe service (imported at top of file)
            const stripeService = new StripeService();

            if (!stripeCustomerId) {
                throw new Error('No Stripe customer ID found for organization');
            }

            // Get default payment method
            const customer = await stripeService.stripe.customers.retrieve(stripeCustomerId);
            const defaultPaymentMethodId = customer.invoice_settings?.default_payment_method;

            if (!defaultPaymentMethodId) {
                throw new Error('No default payment method found');
            }

            // Create payment intent with Stripe
            billingLog('🔄 Creating Stripe payment intent', {
                organizationId,
                amount: chargeAmountDollars,
                customerId: stripeCustomerId
            });

            const paymentIntent = await stripeService.stripe.paymentIntents.create({
                amount: chargeAmountCents,
                currency: 'usd',
                customer: stripeCustomerId,
                payment_method: defaultPaymentMethodId,
                confirm: true,
                automatic_payment_methods: {
                    enabled: true,
                    allow_redirects: 'never'
                },
                metadata: {
                    organization_id: organizationId,
                    organization_name: org.name,
                    charge_type: 'threshold_auto_billing',
                    previous_balance: currentBalanceDollars.toString(),
                    charge_amount: chargeAmountDollars.toString()
                },
                description: `Auto-billing threshold charge for ${org.name} (Balance restoration)`
            });

            if (paymentIntent.status === 'succeeded') {
                // Credit the organization's balance
                await this.creditBalance(
                    organizationId,
                    chargeAmountDollars,
                    'Auto-billing threshold charge',
                    'threshold_charge',
                    paymentIntent.id,
                    {
                        stripe_payment_intent_id: paymentIntent.id,
                        previous_balance_cents: currentBalanceCents,
                        charge_amount_cents: chargeAmountCents,
                        payment_method_id: defaultPaymentMethodId
                    }
                );

                // Reset payment retry count on success
                await this.supabase
                    .from('organizations')
                    .update({
                        payment_retry_count: 0,
                        last_auto_billing_at: new Date().toISOString()
                    })
                    .eq('id', organizationId);

                billingLog('✅ Threshold charge succeeded', {
                    organizationId,
                    paymentIntentId: paymentIntent.id,
                    amount: chargeAmountDollars,
                    newBalance: (currentBalanceCents + chargeAmountCents) / 100
                });

                // Send success notification
                await notificationService.sendNotification(organizationId, {
                    type: 'payment_success',
                    title: 'Payment Successful',
                    message: `Your account has been charged $${chargeAmountDollars.toFixed(2)}. New balance: $${((currentBalanceCents + chargeAmountCents) / 100).toFixed(2)}`,
                    priority: 'medium'
                });

                return {
                    success: true,
                    paymentIntentId: paymentIntent.id,
                    chargeAmount: chargeAmountDollars,
                    previousBalance: currentBalanceDollars,
                    newBalance: (currentBalanceCents + chargeAmountCents) / 100,
                    status: 'succeeded'
                };
            } else {
                throw new Error(`Payment intent status: ${paymentIntent.status}`);
            }

        } catch (error) {
            console.error('[BillingService] ❌ Threshold charge failed:', error);
            
            // Update retry count
            try {
                const { data: org } = await this.supabase
                    .from('organizations')
                    .select('payment_retry_count')
                    .eq('id', organizationId)
                    .single();

                const retryCount = (org?.payment_retry_count || 0) + 1;

                await this.supabase
                    .from('organizations')
                    .update({
                        payment_retry_count: retryCount,
                        last_auto_billing_at: new Date().toISOString()
                    })
                    .eq('id', organizationId);

            } catch (updateError) {
                console.error('[BillingService] Failed to update retry count:', updateError);
            }

            return {
                success: false,
                error: error.message,
                errorCode: error.code,
                status: 'failed'
            };
        }
    }

    // ============================================================================
    // UNIVERSAL AI SERVICE BILLING METHODS
    // ============================================================================

    /**
     * Process call with universal validation and billing
     * @param {Object} callData - Call data
     * @param {string} serviceType - Service type (receptionist, outbound, inbound)
     * @returns {Promise<Object>} Processing result
     */
    async processUniversalCallBilling(callData, serviceType = 'receptionist') {
        try {
            billingLog('🎯 Processing universal call billing', {
                callId: callData.call_id || callData.ultravox_call_id,
                organizationId: callData.organization_id,
                serviceType
            });

            // Use the Universal Call Validation Service
            const validationResult = await UniversalCallValidationService.validateAndProcessCall(
                callData,
                serviceType
            );

            if (!validationResult.success) {
                console.error('[BillingService] Call validation failed:', validationResult.details);
                return {
                    success: false,
                    error: 'Call validation failed',
                    details: validationResult.details
                };
            }

            // Additional billing integration if needed (e.g., for balance deduction on Enterprise)
            if (validationResult.billingResult.status === 'counted' &&
                validationResult.billingResult.cost > 0) {
                
                try {
                    // Deduct from balance for Enterprise plans
                    // CRITICAL: Always allow negative balance to ensure charges are never silently waived
                    await this.debitBalance(
                        callData.organization_id,
                        validationResult.billingResult.cost,
                        `${serviceType} call - ${validationResult.billingResult.reason}`,
                        'ai_call_usage',
                        validationResult.callEvent.id,
                        {
                            service_type: serviceType,
                            call_validation_id: validationResult.callEvent.id,
                            ai_validation_method: validationResult.validationResult.method,
                            legitimacy_confidence: validationResult.validationResult.confidence
                        },
                        { allowNegativeBalance: true }  // CRITICAL: Record the charge even if it creates debt
                    );

                    billingLog('💰 Balance deducted for Enterprise call', {
                        organizationId: callData.organization_id,
                        cost: validationResult.billingResult.cost,
                        serviceType
                    });
                } catch (balanceError) {
                    console.warn('[BillingService] Failed to deduct balance for call:', balanceError.message);
                    // Don't fail the entire process if balance deduction fails
                }
            }

            return {
                success: true,
                serviceType,
                validationResult: validationResult.validationResult,
                billingResult: validationResult.billingResult,
                callEvent: validationResult.callEvent,
                quotaStatus: validationResult.quotaStatus
            };

        } catch (error) {
            console.error('[BillingService] Error processing universal call billing:', error);
            throw error;
        }
    }

    /**
     * Get service-specific billing summary
     * @param {string} organizationId - Organization ID
     * @param {string} serviceType - Service type
     * @param {Object} filters - Date and other filters
     * @returns {Promise<Object>} Service billing summary
     */
    async getServiceBillingSummary(organizationId, serviceType, filters = {}) {
        try {
            billingLog('📊 Getting service billing summary', {
                organizationId,
                serviceType,
                filters
            });

            // Get quota information
            const quota = await OrganizationQuotaManagerService.getCurrentQuota(organizationId);
            const overageCalc = OrganizationQuotaManagerService.calculateOverageCharges(quota);

            // Get call events for this service type
            let query = this.supabase
                .from('receptionist_call_events')
                .select('*')
                .eq('organization_id', organizationId);

            // Apply service type filter if call_context contains service_type
            if (serviceType) {
                query = query.contains('call_context', { service_type: serviceType });
            }

            // Apply date filters
            if (filters.startDate) {
                query = query.gte('call_start_time', filters.startDate);
            }
            if (filters.endDate) {
                query = query.lte('call_start_time', filters.endDate);
            }

            const { data: callEvents, error } = await query
                .order('call_start_time', { ascending: false })
                .limit(1000);

            if (error) {
                throw new Error(`Failed to get call events: ${error.message}`);
            }

            // Calculate service-specific statistics
            const stats = this._calculateServiceStats(callEvents || [], serviceType);

            const summary = {
                organizationId,
                serviceType,
                currentQuota: quota,
                overageCalculation: overageCalc,
                billingPeriod: {
                    start: quota.billing_period_start,
                    end: quota.billing_period_end
                },
                callStatistics: stats,
                totalEvents: callEvents?.length || 0,
                filters,
                timestamp: new Date().toISOString()
            };

            billingLog('✅ Service billing summary calculated', {
                organizationId,
                serviceType,
                totalEvents: summary.totalEvents,
                legitimateCalls: stats.legitimateCalls,
                totalCost: summary.overageCalculation.totalUsageChargeDollars
            });

            return summary;

        } catch (error) {
            console.error('[BillingService] Error getting service billing summary:', error);
            throw error;
        }
    }

    /**
     * Get comprehensive billing dashboard data for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Dashboard billing data
     */
    async getBillingDashboardData(organizationId) {
        try {
            billingLog('📈 Getting billing dashboard data', { organizationId });

            // Get quota information
            const quota = await OrganizationQuotaManagerService.getCurrentQuota(organizationId);
            const billingPeriod = await OrganizationQuotaManagerService.getBillingPeriodInfo(organizationId);

            // Get service summaries for all active services
            const serviceSummaries = {};
            const serviceTypes = ['receptionist', 'outbound', 'inbound'];

            for (const serviceType of serviceTypes) {
                try {
                    serviceSummaries[serviceType] = await this.getServiceBillingSummary(
                        organizationId,
                        serviceType,
                        {
                            startDate: billingPeriod.current.start,
                            endDate: billingPeriod.current.end
                        }
                    );
                } catch (serviceError) {
                    console.warn(`[BillingService] Failed to get ${serviceType} summary:`, serviceError.message);
                    serviceSummaries[serviceType] = {
                        error: serviceError.message,
                        serviceType
                    };
                }
            }

            // Get current balance
            const balance = await this.getOrganizationBalance(organizationId);

            // Calculate total usage across all services
            const totalUsage = this._calculateTotalUsage(serviceSummaries);

            const dashboardData = {
                organizationId,
                currentQuota: quota,
                billingPeriod,
                currentBalance: balance,
                serviceSummaries,
                totalUsage,
                timestamp: new Date().toISOString(),
                generatedAt: new Date().toISOString()
            };

            billingLog('✅ Billing dashboard data generated', {
                organizationId,
                servicesAnalyzed: Object.keys(serviceSummaries).length,
                totalCallsThisPeriod: totalUsage.totalCalls,
                currentBalance: balance.balance
            });

            return dashboardData;

        } catch (error) {
            console.error('[BillingService] Error getting billing dashboard data:', error);
            throw error;
        }
    }

    /**
     * Calculate service-specific statistics from call events
     * @param {Array} callEvents - Array of call events
     * @param {string} serviceType - Service type
     * @returns {Object} Calculated statistics
     */
    _calculateServiceStats(callEvents, serviceType) {
        const stats = {
            totalCalls: callEvents.length,
            legitimateCalls: 0,
            illegitimateCalls: 0,
            totalDurationSeconds: 0,
            totalCostCents: 0,
            averageConfidence: 0,
            averageDuration: 0,
            spamFilterRate: 0,
            categorization: {},
            flagDistribution: {},
            validationMethods: {}
        };

        if (callEvents.length === 0) {
            return stats;
        }

        let totalConfidence = 0;
        let totalDuration = 0;

        callEvents.forEach(event => {
            // Count legitimate vs illegitimate
            if (event.is_legitimate_call) {
                stats.legitimateCalls++;
            } else {
                stats.illegitimateCalls++;
            }

            // Duration tracking
            const duration = event.call_duration_seconds || 0;
            totalDuration += duration;
            stats.totalDurationSeconds += duration;

            // Cost tracking
            stats.totalCostCents += event.overage_charge_cents || 0;

            // Confidence tracking
            if (event.legitimacy_confidence) {
                totalConfidence += event.legitimacy_confidence;
            }

            // Category tracking
            const category = event.call_category || 'unknown';
            stats.categorization[category] = (stats.categorization[category] || 0) + 1;

            // Flag tracking
            if (event.validation_flags && Array.isArray(event.validation_flags)) {
                event.validation_flags.forEach(flag => {
                    stats.flagDistribution[flag] = (stats.flagDistribution[flag] || 0) + 1;
                });
            }

            // Validation method tracking
            const method = event.validation_metadata?.method || 'unknown';
            stats.validationMethods[method] = (stats.validationMethods[method] || 0) + 1;
        });

        // Calculate averages
        stats.averageConfidence = totalConfidence / callEvents.length;
        stats.averageDuration = totalDuration / callEvents.length;
        stats.spamFilterRate = (stats.illegitimateCalls / stats.totalCalls) * 100;
        stats.totalCostDollars = stats.totalCostCents / 100;

        return stats;
    }

    /**
     * Calculate total usage across all services
     * @param {Object} serviceSummaries - Service summaries object
     * @returns {Object} Total usage calculation
     */
    _calculateTotalUsage(serviceSummaries) {
        const totalUsage = {
            totalCalls: 0,
            totalLegitimateCallsAllServices: 0,
            totalCostCents: 0,
            totalCostDollars: 0,
            serviceBreakdown: {}
        };

        Object.entries(serviceSummaries).forEach(([serviceType, summary]) => {
            if (summary.error) {
                totalUsage.serviceBreakdown[serviceType] = { error: summary.error };
                return;
            }

            const stats = summary.callStatistics || {};
            const overageCalc = summary.overageCalculation || {};

            totalUsage.totalCalls += stats.totalCalls || 0;
            totalUsage.totalLegitimateCallsAllServices += stats.legitimateCalls || 0;
            totalUsage.totalCostCents += overageCalc.totalUsageChargeCents || 0;

            totalUsage.serviceBreakdown[serviceType] = {
                calls: stats.totalCalls || 0,
                legitimateCalls: stats.legitimateCalls || 0,
                costCents: overageCalc.totalUsageChargeCents || 0,
                costDollars: (overageCalc.totalUsageChargeCents || 0) / 100
            };
        });

        totalUsage.totalCostDollars = totalUsage.totalCostCents / 100;

        return totalUsage;
    }

    /**
     * Get receptionist billing metrics for organization
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Object>} Receptionist billing metrics
     */
    async getReceptionistBillingMetrics(organizationId, filters = {}) {
        try {
            return await this.getServiceBillingSummary(organizationId, 'receptionist', filters);
        } catch (error) {
            console.error('[BillingService] Error getting receptionist billing metrics:', error);
            throw error;
        }
    }

    /**
     * Get outbound campaign billing metrics for organization
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Object>} Outbound billing metrics
     */
    async getOutboundBillingMetrics(organizationId, filters = {}) {
        try {
            return await this.getServiceBillingSummary(organizationId, 'outbound', filters);
        } catch (error) {
            console.error('[BillingService] Error getting outbound billing metrics:', error);
            throw error;
        }
    }

    /**
     * Get custom agent billing metrics for organization
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Object>} Custom agent billing metrics
     */
    async getCustomAgentBillingMetrics(organizationId, filters = {}) {
        try {
            return await this.getServiceBillingSummary(organizationId, 'inbound', filters);
        } catch (error) {
            console.error('[BillingService] Error getting custom agent billing metrics:', error);
            throw error;
        }
    }

    /**
     * Validate call before processing (pre-call validation)
     * @param {string} organizationId - Organization ID
     * @param {string} serviceType - Service type
     * @returns {Promise<Object>} Validation result
     */
    async validateCallAllowance(organizationId, serviceType) {
        try {
            const quotaStatus = await UniversalCallValidationService.checkOrganizationQuotaStatus(
                organizationId,
                serviceType
            );

            return {
                canMakeCall: quotaStatus.canProcessCall,
                reason: quotaStatus.canProcessCall ? 'quota_available' : 'quota_exceeded',
                quotaDetails: quotaStatus,
                serviceType
            };
        } catch (error) {
            console.error('[BillingService] Error validating call allowance:', error);
            return {
                canMakeCall: false,
                reason: 'validation_error',
                error: error.message,
                serviceType
            };
        }
    }

    /**
     * Get organization quota status across all services
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Multi-service quota status
     */
    async getOrganizationQuotaStatus(organizationId) {
        try {
            const quota = await OrganizationQuotaManagerService.getCurrentQuota(organizationId);
            const billingPeriod = await OrganizationQuotaManagerService.getBillingPeriodInfo(organizationId);
            const notifications = await OrganizationQuotaManagerService.checkQuotaNotifications(organizationId);

            return {
                organizationId,
                quota,
                billingPeriod,
                notifications: notifications.notifications,
                requiresAttention: notifications.requiresAttention,
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            console.error('[BillingService] Error getting organization quota status:', error);
            throw error;
        }
    }
}

// Export singleton instance
const billingService = new BillingService();
export default billingService;

// Also export the class for testing
export { BillingService };