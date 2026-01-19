import express from 'express';
import { createClient } from '@supabase/supabase-js';
import {
    getMatchingDID, addDID, removeDID, listActiveDIDs, checkDIDCoverage,
    purchaseNewDID, autoProvisionDIDs, getDIDsAreaCodes, getMissingAreaCodes,
    searchAvailableDIDs, purchaseDIDEnhanced, releaseDIDEnhanced,
    getOrganizationBalance, getDIDUsageRecords, getOrganizationQuotas,
    getDIDRotationState, resetDIDRotationState,
    clearTwilioOwnershipCache, clearDIDAvailabilityCache,
    clearCallLimitCache, clearAllDIDCaches, getDIDCacheStats
} from '../services/dids.js';
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';
import DIDCallLimitService from '../services/DIDCallLimitService.js';
import DIDDailyResetService from '../services/DIDDailyResetService.js';
import autodialer from '../../campaigns/services/autodialer.js';
import provisioningJobManager from '../services/ProvisioningJobManager.js';
import { BillingService } from '../../billing/services/BillingService.js';

// Initialize Supabase for org checks
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
);

/**
 * Check if subscription org needs upfront charge before DID provisioning
 * Returns { requiresCharge: boolean, numberOfPaidDIDs: number }
 */
async function checkSubscriptionDIDBilling(organizationId, numberOfDIDs) {
    try {
        // Check if org is subscription-based (use billing_model to match BillingService)
        const { data: org, error: orgError } = await supabase
            .from('organizations')
            .select('billing_model, stripe_customer_id_live, stripe_customer_id_test')
            .eq('id', organizationId)
            .single();
        
        if (orgError || !org) {
            return { requiresCharge: false, numberOfPaidDIDs: 0 };
        }
        
        if (org.billing_model !== 'subscription') {
            return { requiresCharge: false, numberOfPaidDIDs: 0 };
        }
        
        // Check existing active DIDs count (use is_active to match BillingService)
        const { count: activeDIDCount, error: countError } = await supabase
            .from('phone_numbers')
            .select('*', { count: 'exact', head: true })
            .eq('organization_id', organizationId)
            .eq('is_active', true);
        
        if (countError) {
            console.error('[DIDRoutes] Error counting DIDs:', countError);
            return { requiresCharge: false, numberOfPaidDIDs: 0 };
        }
        
        const currentCount = activeDIDCount || 0;
        
        // First number is free
        if (currentCount === 0 && numberOfDIDs === 1) {
            return { requiresCharge: false, numberOfPaidDIDs: 0 };
        }
        
        // Calculate how many DIDs need payment
        const freeRemaining = Math.max(0, 1 - currentCount);
        const paidDIDs = Math.max(0, numberOfDIDs - freeRemaining);
        
        if (paidDIDs === 0) {
            return { requiresCharge: false, numberOfPaidDIDs: 0 };
        }
        
        return { 
            requiresCharge: true, 
            numberOfPaidDIDs: paidDIDs,
            stripeCustomerId: org.stripe_customer_id_live || org.stripe_customer_id_test
        };
    } catch (error) {
        console.error('[DIDRoutes] Error checking DID billing:', error);
        return { requiresCharge: false, numberOfPaidDIDs: 0, error: error.message };
    }
}

const router = express.Router();


// Apply authentication to all routes
router.use(authenticateToken);

// Legacy DID Management Routes (maintaining backward compatibility)

/**
 * @route GET /api/v1/dids/list/:organization_id
 * @desc Get all DIDs for an organization
 * @access Private (Organization members)
 */
router.get('/list/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const dids = await listActiveDIDs(req.params.organization_id);
        res.json({ success: true, dids });
    } catch (error) {
        console.error('Error fetching DIDs:', error);
        res.status(500).json({ error: 'Failed to fetch DIDs', details: error.message });
    }
});

/**
 * @route GET /api/v1/dids/coverage/:organization_id
 * @desc Check DID coverage for an organization
 * @access Private (Organization members)
 */
router.get('/coverage/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const coverage = await checkDIDCoverage(req.params.organization_id);
        res.json({ success: true, coverage });
    } catch (error) {
        console.error('Error checking DID coverage:', error);
        res.status(500).json({ error: 'Failed to check coverage', details: error.message });
    }
});

/**
 * @route GET /api/v1/dids/area-codes/:organization_id
 * @desc Get area codes covered by organization's DIDs
 * @access Private (Organization members)
 */
router.get('/area-codes/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const areaCodes = await getDIDsAreaCodes(req.params.organization_id);
        res.json({ success: true, areaCodes });
    } catch (error) {
        console.error('Error fetching area codes:', error);
        res.status(500).json({ error: 'Failed to fetch area codes', details: error.message });
    }
});

/**
 * @route GET /api/v1/dids/missing-coverage/:organization_id
 * @desc Get missing area code coverage for an organization
 * @access Private (Organization members)
 */
router.get('/missing-coverage/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const missingCodes = await getMissingAreaCodes(req.params.organization_id);
        res.json({ success: true, missingAreaCodes: missingCodes });
    } catch (error) {
        console.error('Error fetching missing coverage:', error);
        res.status(500).json({ error: 'Failed to fetch missing coverage', details: error.message });
    }
});

/**
 * @route POST /api/v1/dids/purchase
 * @desc Purchase a new DID (legacy method)
 * @access Private (Organization members)
 */
router.post('/purchase', authenticateToken, requireAnyPermission(['dids:manage', 'dids:manage_own']), async (req, res) => {
    try {
        const { organization_id, area_code, payment_token } = req.body;
        
        if (!organization_id || !area_code) {
            return res.status(400).json({ error: 'organization_id and area_code are required' });
        }
        
        // SERVER-SIDE BILLING ENFORCEMENT: Check if subscription org needs upfront charge
        const billingCheck = await checkSubscriptionDIDBilling(organization_id, 1);
        
        if (billingCheck.requiresCharge) {
            const billingService = new BillingService();
            const tokenVerification = await billingService.verifyAndConsumeDIDPaymentToken(
                organization_id, 
                payment_token, 
                billingCheck.numberOfPaidDIDs
            );
            
            if (!tokenVerification.valid) {
                console.log(`[DIDRoutes] Blocking legacy purchase - payment token invalid: ${tokenVerification.error}`);
                return res.status(402).json({ 
                    error: 'Payment required',
                    message: tokenVerification.error || `Upfront payment of $1.50 required before provisioning this phone number`,
                    requires_payment: true,
                    paid_dids_count: 1,
                    amount_due: 1.50
                });
            }
            console.log(`[DIDRoutes] Legacy purchase - payment token verified for org ${organization_id}`);
        }
        
        const phoneNumber = await purchaseNewDID(area_code, organization_id, req.userId);
        
        if (!phoneNumber) {
            return res.status(404).json({ error: 'No available numbers found for the specified area code' });
        }
        
        // CRITICAL FIX: Clear all DID caches so new numbers are immediately available
        console.log(`🔄 Clearing DID caches for org ${organization_id} after legacy DID purchase`);
        clearAllDIDCaches(organization_id);
        
        // Refresh autodialer DID cache so new numbers are immediately available
        console.log(`🔄 Refreshing autodialer DID cache for org ${organization_id} after DID purchase`);
        await autodialer.loadOrganizationConfig(organization_id);
        
        res.json({ 
            success: true, 
            phoneNumber,
            message: `Successfully purchased DID: ${phoneNumber}` 
        });
    } catch (error) {
        console.error('Error purchasing DID:', error);
        res.status(500).json({ error: 'Failed to purchase DID', details: error.message });
    }
});

/**
 * @route POST /api/v1/dids/auto-provision
 * @desc Auto-provision DIDs for missing coverage
 * @access Private (Organization members)
 */
router.post('/auto-provision', authenticateToken, requirePermission('dids:manage'), async (req, res) => {
    try {
        const { organization_id } = req.body;
        
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }
        
        // Block subscription orgs from auto-provision (requires upfront payment)
        const billingCheck = await checkSubscriptionDIDBilling(organization_id, 1);
        if (billingCheck.requiresCharge) {
            console.log(`[DIDRoutes] Blocking auto-provision for subscription org ${organization_id}`);
            return res.status(402).json({ 
                error: 'Auto-provision not available for subscription accounts',
                message: 'Please use the phone number search to provision numbers with upfront payment',
                requires_payment: true
            });
        }
        
        const result = await autoProvisionDIDs(organization_id);
        
        // CRITICAL FIX: Clear all DID caches so new numbers are immediately available
        console.log(`🔄 Clearing DID caches for org ${organization_id} after auto-provision`);
        clearAllDIDCaches(organization_id);
        
        // Refresh autodialer DID cache so new numbers are immediately available
        console.log(`🔄 Refreshing autodialer DID cache for org ${organization_id} after auto-provision`);
        await autodialer.loadOrganizationConfig(organization_id);
        
        res.json({ success: true, result });
    } catch (error) {
        console.error('Error auto-provisioning DIDs:', error);
        res.status(500).json({ error: 'Failed to auto-provision DIDs', details: error.message });
    }
});

/**
 * @route POST /api/v1/dids/bulk-provision-by-area-code
 * @desc Bulk provision one DID per area code from a list of area codes (as background job)
 * @access Private (Organization members with dids:manage permission)
 */
router.post('/bulk-provision-by-area-code', authenticateToken, requireAnyPermission(['dids:manage', 'dids:manage_own']), async (req, res) => {
    try {
        const { organization_id, area_codes, payment_token } = req.body;
        
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }
        
        if (!area_codes || !Array.isArray(area_codes) || area_codes.length === 0) {
            return res.status(400).json({ error: 'area_codes array is required and must not be empty' });
        }
        
        // SERVER-SIDE BILLING ENFORCEMENT: Check if subscription org needs upfront charge
        const billingCheck = await checkSubscriptionDIDBilling(organization_id, area_codes.length);
        
        if (billingCheck.requiresCharge) {
            const billingService = new BillingService();
            const tokenVerification = await billingService.verifyAndConsumeDIDPaymentToken(
                organization_id, 
                payment_token, 
                billingCheck.numberOfPaidDIDs
            );
            
            if (!tokenVerification.valid) {
                console.log(`[DIDRoutes] Blocking bulk-provision-by-area-code - payment token invalid: ${tokenVerification.error}`);
                return res.status(402).json({ 
                    error: 'Payment required',
                    message: tokenVerification.error || `Upfront payment of $${(billingCheck.numberOfPaidDIDs * 1.50).toFixed(2)} required before provisioning ${area_codes.length} phone numbers`,
                    requires_payment: true,
                    paid_dids_count: billingCheck.numberOfPaidDIDs,
                    amount_due: billingCheck.numberOfPaidDIDs * 1.50
                });
            }
            console.log(`[DIDRoutes] Bulk-provision-by-area-code - payment token verified for org ${organization_id}`);
        }
        
        // Check if there's already an active job for this organization
        const existingJob = provisioningJobManager.getActiveJobForOrganization(organization_id);
        if (existingJob) {
            return res.status(409).json({ 
                error: 'A provisioning job is already running for this organization',
                jobId: existingJob.jobId,
                progress: {
                    current: existingJob.processedCount,
                    total: existingJob.totalCount
                }
            });
        }
        
        // Create job and return immediately
        const job = provisioningJobManager.createJob(organization_id, area_codes);
        
        console.log(`\n📞 Starting background bulk provisioning job ${job.jobId} for ${area_codes.length} area codes for org ${organization_id}`);
        
        // Return job ID immediately (don't await the background process)
        res.json({ 
            success: true, 
            jobId: job.jobId,
            totalCount: job.totalCount,
            message: 'Provisioning job started successfully' 
        });
        
        // Run provisioning in background (fire and forget)
        processBulkProvisioningJob(job.jobId, organization_id, area_codes).catch(error => {
            console.error(`[BulkProvision] Fatal error in job ${job.jobId}:`, error);
            provisioningJobManager.completeJob(job.jobId, 'failed');
        });
        
    } catch (error) {
        console.error('Error starting bulk DID provisioning:', error);
        res.status(500).json({ error: 'Failed to start provisioning job', details: error.message });
    }
});

/**
 * Background worker for processing bulk provisioning jobs
 * Processes 5 area codes in parallel for maximum speed
 */
async function processBulkProvisioningJob(jobId, organizationId, areaCodes) {
    const PARALLEL_BATCH_SIZE = 5; // Process 5 area codes simultaneously
    const DELAY_BETWEEN_BATCHES = 500; // 500ms delay between batches
    
    console.log(`[BulkProvision] Job ${jobId} started - processing ${areaCodes.length} area codes with parallelism of ${PARALLEL_BATCH_SIZE}`);
    
    try {
        // Process area codes in batches
        for (let i = 0; i < areaCodes.length; i += PARALLEL_BATCH_SIZE) {
            const batch = areaCodes.slice(i, i + PARALLEL_BATCH_SIZE);
            
            // Process batch in parallel
            await Promise.all(batch.map(async (areaCode) => {
                try {
                    const trimmedAreaCode = String(areaCode).trim();
                    
                    // Validate area code format
                    if (!/^\d{3}$/.test(trimmedAreaCode)) {
                        provisioningJobManager.updateProgress(
                            jobId,
                            trimmedAreaCode,
                            false,
                            null,
                            'Invalid area code format (must be 3 digits)'
                        );
                        return;
                    }
                    
                    console.log(`[BulkProvision] Job ${jobId} - Attempting area code ${trimmedAreaCode}...`);
                    const phoneNumber = await purchaseNewDID(trimmedAreaCode, organizationId);
                    
                    if (phoneNumber) {
                        provisioningJobManager.updateProgress(jobId, trimmedAreaCode, true, phoneNumber);
                        console.log(`[BulkProvision] Job ${jobId} - ✅ ${trimmedAreaCode}: ${phoneNumber}`);
                    } else {
                        provisioningJobManager.updateProgress(
                            jobId,
                            trimmedAreaCode,
                            false,
                            null,
                            'No available numbers found for this area code'
                        );
                        console.log(`[BulkProvision] Job ${jobId} - ❌ ${trimmedAreaCode}: No numbers available`);
                    }
                    
                } catch (error) {
                    provisioningJobManager.updateProgress(
                        jobId,
                        areaCode,
                        false,
                        null,
                        error.message || 'Unknown error'
                    );
                    console.log(`[BulkProvision] Job ${jobId} - ❌ ${areaCode}: ${error.message}`);
                }
            }));
            
            // Small delay between batches to avoid overwhelming Twilio API
            if (i + PARALLEL_BATCH_SIZE < areaCodes.length) {
                await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
            }
        }
        
        // Job complete - get final stats
        const job = provisioningJobManager.getJob(jobId);
        if (job) {
            // Clear caches if any numbers were provisioned
            if (job.successfulNumbers.length > 0) {
                console.log(`[BulkProvision] Job ${jobId} - Clearing DID caches for org ${organizationId}`);
                clearAllDIDCaches(organizationId);
                
                console.log(`[BulkProvision] Job ${jobId} - Refreshing autodialer DID cache`);
                await autodialer.loadOrganizationConfig(organizationId);
            }
            
            // Mark job as completed
            provisioningJobManager.completeJob(jobId, 'completed');
            
            console.log(`[BulkProvision] Job ${jobId} COMPLETED - ${job.successfulNumbers.length} successful, ${job.failedAreaCodes.length} failed`);
        }
        
    } catch (error) {
        console.error(`[BulkProvision] Job ${jobId} - Fatal error:`, error);
        provisioningJobManager.completeJob(jobId, 'failed');
        throw error;
    }
}

// Enhanced DID Management Routes (New Architecture)

/**
 * @route POST /api/v1/dids/search-enhanced
 * @desc Search for available DIDs with advanced filters
 * @access Private (Organization members)
 */
router.post('/search-enhanced', authenticateToken, requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { organization_id, ...rawFilters } = req.body;
        
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }
        
        // Convert snake_case parameters from frontend to camelCase for backend
        const filters = {
            ...rawFilters,
            // Convert snake_case to camelCase
            ...(rawFilters.area_code && { areaCode: rawFilters.area_code }),
            ...(rawFilters.number_type && { numberType: rawFilters.number_type }),
            ...(rawFilters.max_results && { maxResults: rawFilters.max_results }),
            // Remove snake_case versions
            area_code: undefined,
            number_type: undefined,
            max_results: undefined
        };
        
        // Clean up undefined properties
        Object.keys(filters).forEach(key => {
            if (filters[key] === undefined) {
                delete filters[key];
            }
        });
        
        console.log(`🔍 DID Search Request for org ${organization_id}:`);
        console.log(`   Raw filters:`, rawFilters);
        console.log(`   Converted filters:`, filters);
        
        const searchResult = await searchAvailableDIDs(organization_id, filters, req.userId);
        
        // Log successful results
        if (searchResult.success && searchResult.numbers) {
            console.log(`✅ DID Search successful! Found ${searchResult.numbers.length} available numbers:`);
            searchResult.numbers.forEach((number, index) => {
                const location = [number.locality || 'N/A', number.region || 'N/A'].join(', ');
                const price = number.monthlyPrice !== undefined ? `$${number.monthlyPrice}` : 'N/A';
                console.log(`   ${index + 1}. ${number.phoneNumber} - ${location}`);
                console.log(`      Capabilities: ${JSON.stringify(number.capabilities)}`);
                console.log(`      Monthly Price: ${price}`);
            });
            
            if (searchResult.metadata) {
                console.log(`\n📊 Search Metadata:`, searchResult.metadata);
            }
        } else if (!searchResult.success) {
            console.log(`❌ DID Search failed:`, searchResult.error);
        } else {
            console.log(`⚠️  DID Search returned no results`);
        }
        
        res.json(searchResult);
    } catch (error) {
        console.error('Error searching available DIDs:', error);
        res.status(500).json({ error: 'Failed to search DIDs', details: error.message });
    }
});

/**
 * @route POST /api/v1/dids/purchase-enhanced
 * @desc Purchase a DID with enhanced features and billing integration
 * @access Private (Organization members)
 */
router.post('/purchase-enhanced', authenticateToken, requireAnyPermission(['dids:manage', 'dids:manage_own']), async (req, res) => {
    try {
        const { organization_id, phone_number, payment_token, ...config } = req.body;
        
        if (!organization_id || !phone_number) {
            return res.status(400).json({ error: 'organization_id and phone_number are required' });
        }
        
        // SERVER-SIDE BILLING ENFORCEMENT: Check if subscription org needs upfront charge
        const billingCheck = await checkSubscriptionDIDBilling(organization_id, 1);
        
        if (billingCheck.requiresCharge) {
            // Verify payment token server-side (one-time use token)
            const billingService = new BillingService();
            const tokenVerification = await billingService.verifyAndConsumeDIDPaymentToken(
                organization_id, 
                payment_token, 
                billingCheck.numberOfPaidDIDs
            );
            
            if (!tokenVerification.valid) {
                console.log(`[DIDRoutes] Blocking single purchase - payment token invalid: ${tokenVerification.error}`);
                return res.status(402).json({ 
                    error: 'Payment required',
                    message: tokenVerification.error || `Upfront payment of $1.50 required before provisioning this phone number`,
                    requires_payment: true,
                    paid_dids_count: 1,
                    amount_due: 1.50
                });
            }
            console.log(`[DIDRoutes] Single purchase - payment token verified for org ${organization_id}`);
        }
        
        const purchaseResult = await purchaseDIDEnhanced(organization_id, phone_number, config, req.userId);
        
        // CRITICAL FIX: Clear all DID caches so new numbers are immediately available
        if (purchaseResult.success) {
            console.log(`🔄 Clearing DID caches for org ${organization_id} after enhanced DID purchase`);
            clearAllDIDCaches(organization_id);
            
            console.log(`🔄 Refreshing autodialer DID cache for org ${organization_id} after enhanced DID purchase`);
            await autodialer.loadOrganizationConfig(organization_id);
        }
        
        res.json(purchaseResult);
    } catch (error) {
        console.error('Error purchasing DID (enhanced):', error);
        res.status(500).json({ error: 'Failed to purchase DID', details: error.message });
    }
});

/**
 * @route POST /api/v1/dids/purchase-bulk
 * @desc Purchase multiple DIDs in a single transaction
 * @access Private (Organization members)
 */
router.post('/purchase-bulk', authenticateToken, requireAnyPermission(['dids:manage', 'dids:manage_own']), async (req, res) => {
    try {
        const { organization_id, phone_numbers, payment_token, ...config } = req.body;
        
        if (!organization_id || !phone_numbers || !Array.isArray(phone_numbers) || phone_numbers.length === 0) {
            return res.status(400).json({ error: 'organization_id and phone_numbers array are required' });
        }
        
        if (phone_numbers.length > 50) {
            return res.status(400).json({ error: 'Maximum 50 numbers can be purchased at once' });
        }
        
        // SERVER-SIDE BILLING ENFORCEMENT: Check if subscription org needs upfront charge
        const billingCheck = await checkSubscriptionDIDBilling(organization_id, phone_numbers.length);
        
        if (billingCheck.requiresCharge) {
            // Verify payment token server-side (one-time use token)
            const billingService = new BillingService();
            const tokenVerification = await billingService.verifyAndConsumeDIDPaymentToken(
                organization_id, 
                payment_token, 
                billingCheck.numberOfPaidDIDs
            );
            
            if (!tokenVerification.valid) {
                console.log(`[DIDRoutes] Blocking bulk purchase - payment token invalid: ${tokenVerification.error}`);
                return res.status(402).json({ 
                    error: 'Payment required',
                    message: tokenVerification.error || `Upfront payment of $${(billingCheck.numberOfPaidDIDs * 1.50).toFixed(2)} required before provisioning ${phone_numbers.length} phone numbers`,
                    requires_payment: true,
                    paid_dids_count: billingCheck.numberOfPaidDIDs,
                    amount_due: billingCheck.numberOfPaidDIDs * 1.50
                });
            }
            console.log(`[DIDRoutes] Bulk purchase - payment token verified for org ${organization_id}`);
        }
        
        console.log(`📦 Bulk Purchase Request for org ${organization_id}:`);
        console.log(`   Purchasing ${phone_numbers.length} numbers...`);
        if (billingCheck.requiresCharge) {
            console.log(`   💳 Payment token verified for ${billingCheck.numberOfPaidDIDs} DIDs`);
        }
        
        const results = [];
        let successCount = 0;
        let failureCount = 0;
        
        for (const phone_number of phone_numbers) {
            try {
                const purchaseResult = await purchaseDIDEnhanced(organization_id, phone_number, config, req.userId);
                
                if (purchaseResult.success) {
                    results.push({
                        phone_number,
                        success: true,
                        did: purchaseResult.did
                    });
                    successCount++;
                    console.log(`   ✅ ${phone_number} - Success`);
                } else {
                    results.push({
                        phone_number,
                        success: false,
                        error: purchaseResult.error || 'Purchase failed'
                    });
                    failureCount++;
                    console.log(`   ❌ ${phone_number} - Failed: ${purchaseResult.error}`);
                }
            } catch (error) {
                results.push({
                    phone_number,
                    success: false,
                    error: error.message || 'Purchase failed'
                });
                failureCount++;
                console.log(`   ❌ ${phone_number} - Error: ${error.message}`);
            }
        }
        
        console.log(`\n📊 Bulk Purchase Summary:`);
        console.log(`   Total: ${phone_numbers.length}`);
        console.log(`   Success: ${successCount}`);
        console.log(`   Failed: ${failureCount}`);
        
        // CRITICAL FIX: Clear all DID caches so new numbers are immediately available
        if (successCount > 0) {
            console.log(`🔄 Clearing DID caches for org ${organization_id} after bulk DID purchase`);
            clearAllDIDCaches(organization_id);
            
            console.log(`🔄 Refreshing autodialer DID cache for org ${organization_id} after bulk DID purchase`);
            await autodialer.loadOrganizationConfig(organization_id);
        }
        
        res.json({
            success: successCount > 0,
            results,
            summary: {
                total: phone_numbers.length,
                success: successCount,
                failed: failureCount
            }
        });
    } catch (error) {
        console.error('Error in bulk purchase:', error);
        res.status(500).json({ error: 'Failed to process bulk purchase', details: error.message });
    }
});

/**
 * @route DELETE /api/v1/dids/release-enhanced/:did_id
 * @desc Release a DID with enhanced audit logging
 * @access Private (Organization members)
 */
router.delete('/release-enhanced/:did_id', authenticateToken, requireAnyPermission(['dids:manage', 'dids:manage_own']), async (req, res) => {
    try {
        const { did_id } = req.params;
        const { organization_id } = req.body;
        
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required in request body' });
        }
        
        
        const releaseResult = await releaseDIDEnhanced(organization_id, did_id, req.userId);
        res.json(releaseResult);
    } catch (error) {
        console.error('Error releasing DID (enhanced):', error);
        res.status(500).json({ error: 'Failed to release DID', details: error.message });
    }
});

/**
 * @route GET /api/v1/dids/balance/:organization_id
 * @desc Get organization balance and billing information
 * @access Private (Organization members)
 */
router.get('/balance/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const balance = await getOrganizationBalance(req.params.organization_id);
        res.json({ success: true, balance });
    } catch (error) {
        console.error('Error fetching organization balance:', error);
        res.status(500).json({ error: 'Failed to fetch balance', details: error.message });
    }
});

/**
 * @route GET /api/v1/dids/usage/:organization_id
 * @desc Get DID usage records and billing history
 * @access Private (Organization members)
 */
router.get('/usage/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { start_date, end_date, limit = 50, offset = 0 } = req.query;
        
        const filters = {};
        if (start_date) filters.start_date = start_date;
        if (end_date) filters.end_date = end_date;
        if (limit) filters.limit = parseInt(limit);
        if (offset) filters.offset = parseInt(offset);
        
        const usageRecords = await getDIDUsageRecords(req.params.organization_id, filters);
        res.json({ success: true, usage: usageRecords });
    } catch (error) {
        console.error('Error fetching usage records:', error);
        res.status(500).json({ error: 'Failed to fetch usage records', details: error.message });
    }
});

/**
 * @route GET /api/v1/dids/quotas/:organization_id
 * @desc Get organization DID quotas and limits
 * @access Private (Organization members)
 */
router.get('/quotas/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const quotas = await getOrganizationQuotas(req.params.organization_id);
        res.json({ success: true, quotas });
    } catch (error) {
        console.error('Error fetching quotas:', error);
        res.status(500).json({ error: 'Failed to fetch quotas', details: error.message });
    }
});

/**
 * @route POST /api/v1/dids/add
 * @desc Add an existing DID to the organization (legacy)
 * @access Private (Organization members)
 */
router.post('/add', requireAnyPermission(['dids:manage', 'dids:manage_own']), async (req, res) => {
    try {
        const { organization_id, phone_number, area_code } = req.body;
        
        if (!organization_id || !phone_number) {
            return res.status(400).json({ error: 'organization_id and phone_number are required' });
        }
        
        const result = await addDID(phone_number, area_code, organization_id);
        res.json({ success: true, result });
    } catch (error) {
        console.error('Error adding DID:', error);
        res.status(500).json({ error: 'Failed to add DID', details: error.message });
    }
});

/**
 * @route DELETE /api/v1/dids/remove/:phone_number
 * @desc Remove a DID from the organization (legacy)
 * @access Private (Organization members)
 */
router.delete('/remove/:phone_number', requireAnyPermission(['dids:manage', 'dids:manage_own']), async (req, res) => {
    try {
        const { phone_number } = req.params;
        const { organization_id } = req.body;
        
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required in request body' });
        }
        
        const result = await removeDID(phone_number, organization_id);
        res.json({ success: true, result });
    } catch (error) {
        console.error('Error removing DID:', error);
        res.status(500).json({ error: 'Failed to remove DID', details: error.message });
    }
});

// DID Call Limit Monitoring Routes

/**
 * @route GET /api/v1/dids/call-limits/:organization_id
 * @desc Get DID call limit statistics for an organization
 * @access Private (Organization members)
 */
router.get('/call-limits/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { organization_id } = req.params;
        const { date } = req.query; // Optional date parameter (YYYY-MM-DD format)
        
        const targetDate = date ? new Date(date) : new Date();
        
        // Get all DIDs for the organization
        const dids = await listActiveDIDs(organization_id);
        
        // Get call limit statistics for each DID
        const didStats = await Promise.all(
            dids.map(async (did) => {
                const canMakeCall = await DIDCallLimitService.canDIDMakeCall(did.phone_number, organization_id);
                const availableDIDs = await DIDCallLimitService.getAvailableDIDsForCalling(organization_id);
                const isAvailable = availableDIDs.some(availableDID => availableDID.phone_number === did.phone_number);
                
                // Get current call count for the day
                const callCount = await DIDCallLimitService.getDIDCallCount(did.phone_number, targetDate);
                
                return {
                    phone_number: did.phone_number,
                    area_code: did.area_code,
                    calls_today: callCount,
                    daily_limit: 200, // Default limit
                    can_make_call: canMakeCall,
                    is_available: isAvailable,
                    usage_percentage: Math.round((callCount / 200) * 100),
                    calls_remaining: Math.max(0, 200 - callCount)
                };
            })
        );
        
        // Calculate summary statistics
        const totalDIDs = didStats.length;
        const availableDIDs = didStats.filter(stat => stat.can_make_call).length;
        const atLimitDIDs = didStats.filter(stat => stat.calls_today >= 200).length;
        const totalCallsToday = didStats.reduce((sum, stat) => sum + stat.calls_today, 0);
        const averageUsage = totalDIDs > 0 ? Math.round((totalCallsToday / (totalDIDs * 200)) * 100) : 0;
        
        res.json({
            success: true,
            date: targetDate.toISOString().split('T')[0],
            organization_id,
            summary: {
                total_dids: totalDIDs,
                available_dids: availableDIDs,
                at_limit_dids: atLimitDIDs,
                total_calls_today: totalCallsToday,
                average_usage_percentage: averageUsage
            },
            dids: didStats.sort((a, b) => b.calls_today - a.calls_today) // Sort by usage descending
        });
    } catch (error) {
        console.error('Error getting DID call limits:', error);
        res.status(500).json({ error: 'Failed to get DID call limits', details: error.message });
    }
});

/**
 * @route GET /api/v1/dids/call-limits/:organization_id/available
 * @desc Get available DIDs for calling (under daily limit)
 * @access Private (Organization members)
 */
router.get('/call-limits/:organization_id/available', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { organization_id } = req.params;
        const { area_code } = req.query; // Optional area code filter
        
        let availableDIDs = await DIDCallLimitService.getAvailableDIDsForCalling(organization_id);
        
        // Filter by area code if provided
        if (area_code) {
            availableDIDs = availableDIDs.filter(did => did.area_code === area_code);
        }
        
        // Add call count information
        const didsWithStats = await Promise.all(
            availableDIDs.map(async (did) => {
                const callCount = await DIDCallLimitService.getDIDCallCount(did.phone_number, new Date());
                return {
                    ...did,
                    calls_today: callCount,
                    calls_remaining: Math.max(0, 200 - callCount),
                    usage_percentage: Math.round((callCount / 200) * 100)
                };
            })
        );
        
        res.json({
            success: true,
            organization_id,
            area_code_filter: area_code || null,
            available_count: didsWithStats.length,
            dids: didsWithStats
        });
    } catch (error) {
        console.error('Error getting available DIDs:', error);
        res.status(500).json({ error: 'Failed to get available DIDs', details: error.message });
    }
});

/**
 * @route GET /api/v1/dids/call-limits/:organization_id/settings
 * @desc Get DID call limit settings for an organization
 * @access Private (Organization members)
 */
router.get('/call-limits/:organization_id/settings', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { organization_id } = req.params;
        
        const settings = await DIDCallLimitService.getOrganizationCallLimitSettings(organization_id);
        
        res.json({
            success: true,
            organization_id,
            settings
        });
    } catch (error) {
        console.error('Error getting call limit settings:', error);
        res.status(500).json({ error: 'Failed to get call limit settings', details: error.message });
    }
});

/**
 * @route PUT /api/v1/dids/call-limits/:organization_id/settings
 * @desc Update DID call limit settings for an organization
 * @access Private (Organization members)
 */
router.put('/call-limits/:organization_id/settings', requireAnyPermission(['dids:manage', 'dids:manage_own']), async (req, res) => {
    try {
        const { organization_id } = req.params;
        const { daily_call_limit, call_limit_enabled } = req.body;
        
        if (daily_call_limit !== undefined && (daily_call_limit < 1 || daily_call_limit > 1000)) {
            return res.status(400).json({
                error: 'Daily call limit must be between 1 and 1000'
            });
        }
        
        const updatedSettings = await DIDCallLimitService.updateOrganizationCallLimitSettings(
            organization_id,
            { daily_call_limit, call_limit_enabled }
        );
        
        res.json({
            success: true,
            organization_id,
            settings: updatedSettings
        });
    } catch (error) {
        console.error('Error updating call limit settings:', error);
        res.status(500).json({ error: 'Failed to update call limit settings', details: error.message });
    }
});

/**
 * @route GET /api/v1/dids/call-limits/:organization_id/history
 * @desc Get DID call history for an organization
 * @access Private (Organization members)
 */
router.get('/call-limits/:organization_id/history', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { organization_id } = req.params;
        const { days = 7, phone_number } = req.query;
        
        const daysInt = parseInt(days);
        if (daysInt < 1 || daysInt > 30) {
            return res.status(400).json({
                error: 'Days parameter must be between 1 and 30'
            });
        }
        
        const history = await DIDCallLimitService.getDIDCallHistory(
            organization_id,
            daysInt,
            phone_number
        );
        
        res.json({
            success: true,
            organization_id,
            days: daysInt,
            phone_number_filter: phone_number || null,
            history
        });
    } catch (error) {
        console.error('Error getting DID call history:', error);
        res.status(500).json({ error: 'Failed to get DID call history', details: error.message });
    }
});

// Local Presence Testing Routes

/**
 * @route POST /api/v1/dids/test-local-presence/:organization_id
 * @desc Test local presence DID matching for a given phone number
 * @access Private (Organization members)
 */
router.post('/test-local-presence/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { organization_id } = req.params;
        const { phone_number, suppress_logs = false } = req.body;
        
        if (!phone_number) {
            return res.status(400).json({
                error: 'phone_number is required in request body'
            });
        }
        
        // Normalize the phone number for area code extraction
        const normalizedNumber = phone_number.replace(/\D/g, '');
        const targetAreaCode = normalizedNumber.startsWith('1') ?
            normalizedNumber.substring(1, 4) :
            normalizedNumber.substring(0, 3);
        
        console.log(`\n=== Local Presence Test ===`);
        console.log(`Testing local presence for: ${phone_number}`);
        console.log(`Target area code: ${targetAreaCode}`);
        console.log(`Organization ID: ${organization_id}`);
        
        // Test the local presence matching
        const startTime = Date.now();
        const matchedDID = await getMatchingDID(phone_number, organization_id, suppress_logs);
        const endTime = Date.now();
        const processingTime = endTime - startTime;
        
        // Get all available DIDs for context
        const allDIDs = await listActiveDIDs(organization_id);
        const didsByAreaCode = {};
        
        allDIDs.forEach(did => {
            if (!didsByAreaCode[did.area_code]) {
                didsByAreaCode[did.area_code] = [];
            }
            didsByAreaCode[did.area_code].push(did.phone_number);
        });
        
        // Check if we have any DIDs for the target area code
        const targetAreaCodeDIDs = didsByAreaCode[targetAreaCode] || [];
        
        // Get call limit information for the matched DID if found
        let callLimitInfo = null;
        if (matchedDID) {
            try {
                const callCount = await DIDCallLimitService.getDIDCallCount(matchedDID, new Date());
                const canMakeCall = await DIDCallLimitService.canDIDMakeCall(matchedDID, organization_id);
                
                callLimitInfo = {
                    calls_today: callCount,
                    daily_limit: 800,
                    can_make_call: canMakeCall,
                    calls_remaining: Math.max(0, 800 - callCount),
                    usage_percentage: Math.round((callCount / 800) * 100)
                };
            } catch (error) {
                console.warn('Could not get call limit info:', error.message);
                callLimitInfo = { error: 'Call limit info unavailable' };
            }
        }
        
        const result = {
            success: true,
            test_details: {
                input_phone_number: phone_number,
                normalized_number: normalizedNumber,
                target_area_code: targetAreaCode,
                organization_id: organization_id,
                processing_time_ms: processingTime
            },
            matching_result: {
                matched_did: matchedDID,
                match_found: !!matchedDID,
                call_limit_info: callLimitInfo
            },
            organization_context: {
                total_dids: allDIDs.length,
                target_area_code_dids: targetAreaCodeDIDs,
                target_area_code_count: targetAreaCodeDIDs.length,
                all_area_codes: Object.keys(didsByAreaCode).sort(),
                dids_by_area_code: didsByAreaCode
            },
            recommendations: []
        };
        
        // Add recommendations based on the result
        if (!matchedDID) {
            result.recommendations.push('No DID found for local presence');
            if (targetAreaCodeDIDs.length === 0) {
                result.recommendations.push(`Consider purchasing a DID for area code ${targetAreaCode}`);
            } else {
                result.recommendations.push('Check if DIDs are properly configured in Twilio');
                result.recommendations.push('Verify DID call limits are not exceeded');
            }
        } else {
            result.recommendations.push('Local presence match successful');
            if (callLimitInfo && !callLimitInfo.can_make_call) {
                result.recommendations.push('Matched DID has reached daily call limit');
            }
        }
        
        console.log(`Local presence test completed in ${processingTime}ms`);
        console.log(`Result: ${matchedDID ? `Matched ${matchedDID}` : 'No match found'}`);
        
        res.json(result);
    } catch (error) {
        console.error('Error testing local presence:', error);
        res.status(500).json({
            error: 'Failed to test local presence',
            details: error.message
        });
    }
});

/**
 * @route GET /api/v1/dids/test-local-presence/:organization_id/bulk
 * @desc Test local presence for multiple phone numbers at once
 * @access Private (Organization members)
 */
router.post('/test-local-presence/:organization_id/bulk', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { organization_id } = req.params;
        const { phone_numbers, suppress_logs = true } = req.body;
        
        if (!phone_numbers || !Array.isArray(phone_numbers) || phone_numbers.length === 0) {
            return res.status(400).json({
                error: 'phone_numbers array is required in request body'
            });
        }
        
        if (phone_numbers.length > 50) {
            return res.status(400).json({
                error: 'Maximum 50 phone numbers allowed per bulk test'
            });
        }
        
        console.log(`\n=== Bulk Local Presence Test ===`);
        console.log(`Testing ${phone_numbers.length} phone numbers for organization ${organization_id}`);
        
        const startTime = Date.now();
        const results = [];
        
        // Test each phone number
        for (const phoneNumber of phone_numbers) {
            try {
                const normalizedNumber = phoneNumber.replace(/\D/g, '');
                const targetAreaCode = normalizedNumber.startsWith('1') ?
                    normalizedNumber.substring(1, 4) :
                    normalizedNumber.substring(0, 3);
                
                const testStart = Date.now();
                const matchedDID = await getMatchingDID(phoneNumber, organization_id, suppress_logs);
                const testEnd = Date.now();
                
                results.push({
                    phone_number: phoneNumber,
                    target_area_code: targetAreaCode,
                    matched_did: matchedDID,
                    match_found: !!matchedDID,
                    processing_time_ms: testEnd - testStart
                });
            } catch (error) {
                results.push({
                    phone_number: phoneNumber,
                    error: error.message,
                    match_found: false,
                    processing_time_ms: 0
                });
            }
        }
        
        const endTime = Date.now();
        const totalProcessingTime = endTime - startTime;
        
        // Calculate statistics
        const successfulMatches = results.filter(r => r.match_found).length;
        const failedMatches = results.length - successfulMatches;
        const averageProcessingTime = results.reduce((sum, r) => sum + r.processing_time_ms, 0) / results.length;
        
        // Group by area code
        const resultsByAreaCode = {};
        results.forEach(result => {
            if (result.target_area_code) {
                if (!resultsByAreaCode[result.target_area_code]) {
                    resultsByAreaCode[result.target_area_code] = {
                        total: 0,
                        matched: 0,
                        failed: 0
                    };
                }
                resultsByAreaCode[result.target_area_code].total++;
                if (result.match_found) {
                    resultsByAreaCode[result.target_area_code].matched++;
                } else {
                    resultsByAreaCode[result.target_area_code].failed++;
                }
            }
        });
        
        console.log(`Bulk test completed in ${totalProcessingTime}ms`);
        console.log(`Results: ${successfulMatches} matches, ${failedMatches} failures`);
        
        res.json({
            success: true,
            test_summary: {
                total_numbers_tested: phone_numbers.length,
                successful_matches: successfulMatches,
                failed_matches: failedMatches,
                success_rate: Math.round((successfulMatches / phone_numbers.length) * 100),
                total_processing_time_ms: totalProcessingTime,
                average_processing_time_ms: Math.round(averageProcessingTime)
            },
            results_by_area_code: resultsByAreaCode,
            detailed_results: results
        });
    } catch (error) {
        console.error('Error in bulk local presence test:', error);
        res.status(500).json({
            error: 'Failed to perform bulk local presence test',
            details: error.message
        });
    }
});

/**
 * @route POST /api/v1/dids/admin/reset-daily-limits
 * @desc Manually reset daily call limits (Master Admin only)
 * @access Private (Master Admin)
 */
router.post('/admin/reset-daily-limits', authenticateToken, async (req, res) => {
    try {
        // Check if user is master admin
        if (req.user?.system_role !== 'master_admin') {
            return res.status(403).json({
                error: 'Access denied. Master admin privileges required.'
            });
        }

        console.log(`Master admin ${req.user.email} manually triggering DID daily reset`);
        
        // Get the global reset service instance
        const resetService = global.didResetService || new DIDDailyResetService();
        
        // Perform manual reset
        await resetService.manualReset();
        
        res.json({
            success: true,
            message: 'Daily call limits have been reset successfully',
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('Error resetting daily limits:', error);
        res.status(500).json({
            error: 'Failed to reset daily limits',
            details: error.message
        });
    }
});

/**
 * @route GET /api/v1/dids/admin/reset-service-status
 * @desc Get status of the daily reset service (Master Admin only)
 * @access Private (Master Admin)
 */
router.get('/admin/reset-service-status', authenticateToken, async (req, res) => {
    try {
        // Check if user is master admin
        if (req.user?.system_role !== 'master_admin') {
            return res.status(403).json({
                error: 'Access denied. Master admin privileges required.'
            });
        }

        const resetService = global.didResetService;
        
        if (!resetService) {
            return res.json({
                service_running: false,
                error: 'Reset service not initialized'
            });
        }
        
        const status = resetService.getStatus();
        
        res.json({
            service_running: status.isRunning,
            has_interval: status.hasInterval,
            next_reset: status.nextReset,
            current_time: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('Error getting reset service status:', error);
        res.status(500).json({
            error: 'Failed to get service status',
            details: error.message
        });
    }
});

/**
 * @route GET /api/v1/dids/rotation-state/:organization_id/:area_code
 * @desc Get DID rotation state for debugging campaign rotation issues
 * @access Private (Organization admins)
 */
router.get('/rotation-state/:organization_id/:area_code', requirePermission('dids:read'), async (req, res) => {
    try {
        const { organization_id, area_code } = req.params;
        const rotationState = getDIDRotationState(area_code, organization_id);
        
        if (!rotationState) {
            return res.json({
                success: true,
                message: 'No rotation state found (no calls made yet)',
                rotationState: null
            });
        }
        
        res.json({
            success: true,
            rotationState,
            areaCode: area_code,
            organizationId: organization_id
        });
    } catch (error) {
        console.error('Error fetching DID rotation state:', error);
        res.status(500).json({ error: 'Failed to fetch rotation state', details: error.message });
    }
});

/**
 * @route POST /api/v1/dids/reset-rotation/:organization_id/:area_code
 * @desc Reset DID rotation state for testing (admin only)
 * @access Private (Organization admins)
 */
router.post('/reset-rotation/:organization_id/:area_code', requirePermission('dids:manage'), async (req, res) => {
    try {
        const { organization_id, area_code } = req.params;
        resetDIDRotationState(area_code, organization_id);
        
        res.json({
            success: true,
            message: `Reset DID rotation state for area code ${area_code} in organization ${organization_id}`,
            areaCode: area_code,
            organizationId: organization_id
        });
    } catch (error) {
        console.error('Error resetting DID rotation state:', error);
        res.status(500).json({ error: 'Failed to reset rotation state', details: error.message });
    }
});

// ====================== CACHE MANAGEMENT ROUTES ======================

/**
 * @route GET /api/v1/dids/cache/stats
 * @desc Get DID cache statistics for performance monitoring
 * @access Private (Admin only)
 */
router.get('/cache/stats', requirePermission('system:admin'), async (req, res) => {
    try {
        const stats = getDIDCacheStats();
        res.json({
            success: true,
            cache_stats: stats,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('Error getting cache stats:', error);
        res.status(500).json({
            error: 'Failed to get cache statistics',
            details: error.message
        });
    }
});

/**
 * @route DELETE /api/v1/dids/cache/clear
 * @desc Clear all DID caches (for performance troubleshooting)
 * @access Private (Admin only)
 */
router.delete('/cache/clear', requirePermission('system:admin'), async (req, res) => {
    try {
        const { organization_id, cache_type } = req.query;
        
        if (cache_type) {
            switch (cache_type) {
                case 'twilio_ownership':
                    clearTwilioOwnershipCache(organization_id);
                    break;
                case 'did_availability':
                    clearDIDAvailabilityCache(organization_id);
                    break;
                case 'call_limit':
                    clearCallLimitCache(organization_id);
                    break;
                case 'all':
                default:
                    clearAllDIDCaches(organization_id);
                    break;
            }
        } else {
            clearAllDIDCaches(organization_id);
        }
        
        res.json({
            success: true,
            message: `Cleared ${cache_type || 'all'} caches${organization_id ? ` for organization ${organization_id}` : ''}`,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('Error clearing caches:', error);
        res.status(500).json({
            error: 'Failed to clear caches',
            details: error.message
        });
    }
});

/**
 * @route GET /api/v1/dids/rotation/state/:organization_id/:area_code
 * @desc Get DID rotation state for debugging campaign anti-spam
 * @access Private (Organization members with DID read permissions)
 */
router.get('/rotation/state/:organization_id/:area_code', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { organization_id, area_code } = req.params;
        const state = getDIDRotationState(area_code, organization_id);
        
        res.json({
            success: true,
            rotation_state: state,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('Error getting rotation state:', error);
        res.status(500).json({
            error: 'Failed to get rotation state',
            details: error.message
        });
    }
});

/**
 * @route GET /api/v1/dids/provisioning-status/:organization_id
 * @desc Get active provisioning job status for an organization
 * @access Private (Organization members)
 */
router.get('/provisioning-status/:organization_id', requireAnyPermission(['dids:read', 'dids:read_own']), async (req, res) => {
    try {
        const { organization_id } = req.params;
        const activeJob = provisioningJobManager.getActiveJobForOrganization(organization_id);
        
        if (!activeJob) {
            return res.json({
                success: true,
                hasActiveJob: false,
                job: null
            });
        }
        
        res.json({
            success: true,
            hasActiveJob: true,
            job: {
                jobId: activeJob.jobId,
                status: activeJob.status,
                progress: {
                    current: activeJob.processedCount,
                    total: activeJob.totalCount,
                    percentage: Math.round((activeJob.processedCount / activeJob.totalCount) * 100),
                    successCount: activeJob.successfulNumbers.length,
                    failureCount: activeJob.failedAreaCodes.length
                },
                startTime: activeJob.startTime,
                estimatedCompletionTime: activeJob.estimatedCompletionTime
            }
        });
    } catch (error) {
        console.error('Error getting provisioning status:', error);
        res.status(500).json({
            error: 'Failed to get provisioning status',
            details: error.message
        });
    }
});

/**
 * @route POST /api/v1/dids/rotation/reset/:organization_id/:area_code
 * @desc Reset DID rotation state (for testing or troubleshooting)
 * @access Private (Admin only)
 */
router.post('/rotation/reset/:organization_id/:area_code', requirePermission('system:admin'), async (req, res) => {
    try {
        const { organization_id, area_code } = req.params;
        resetDIDRotationState(area_code, organization_id);
        
        res.json({
            success: true,
            message: `Reset DID rotation state for area code ${area_code} in organization ${organization_id}`,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('Error resetting rotation state:', error);
        res.status(500).json({
            error: 'Failed to reset rotation state',
            details: error.message
        });
    }
});

export default router;