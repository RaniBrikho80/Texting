import express from 'express';
import DIDManagementService from '../services/DIDManagementService.js';
import { requireMasterAdmin } from '../../../shared/middleware/auth.js';
import { createClient } from '@supabase/supabase-js';

const router = express.Router();

// Initialize Supabase client for DID limit operations
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

/**
 * GET /api/v1/admin/dids
 * Get all DIDs across master and all sub-accounts
 * REQUIRES: Master Admin privileges
 */
router.get('/', requireMasterAdmin, async (req, res) => {
  try {
    const { search, organizationId, status, page, limit } = req.query;

    const result = await DIDManagementService.getAllDIDs({
      search,
      organizationId,
      status,
      page: page ? parseInt(page) : 1,
      limit: limit ? parseInt(limit) : 100
    });

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('[DIDManagement] Error in GET /dids:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/admin/dids/statistics
 * Get DID distribution statistics
 * REQUIRES: Master Admin privileges
 */
router.get('/statistics', requireMasterAdmin, async (req, res) => {
  try {
    const stats = await DIDManagementService.getDIDStatistics();

    res.json({
      success: true,
      statistics: stats
    });
  } catch (error) {
    console.error('[DIDManagement] Error in GET /dids/statistics:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/admin/dids/export/:organizationId
 * Export all phone numbers for an organization as a text file
 * REQUIRES: Master Admin privileges
 */
router.get('/export/:organizationId', requireMasterAdmin, async (req, res) => {
  try {
    const { organizationId } = req.params;

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'organizationId is required'
      });
    }

    // Fetch all DIDs for this organization (no pagination limit for export)
    const result = await DIDManagementService.getAllDIDs({
      organizationId,
      page: 1,
      limit: 10000 // High limit to get all DIDs
    });

    // Get organization name for the filename
    const { data: org } = await supabase
      .from('organizations')
      .select('name')
      .eq('id', organizationId)
      .single();

    const orgName = org?.name || 'Unknown';
    const sanitizedOrgName = orgName.replace(/[^a-zA-Z0-9]/g, '_');

    // Extract just the phone numbers
    const phoneNumbers = (result.dids || [])
      .map(did => did.phoneNumber || did.phone_number)
      .filter(Boolean);

    res.json({
      success: true,
      organizationId,
      organizationName: orgName,
      phoneNumbers,
      count: phoneNumbers.length
    });
  } catch (error) {
    console.error('[DIDManagement] Error in GET /dids/export/:organizationId:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/admin/dids/move
 * Move a DID from one account to another
 * REQUIRES: Master Admin privileges
 */
router.post('/move', requireMasterAdmin, async (req, res) => {
  try {
    const { phoneNumberSid, fromOrgId, toOrgId } = req.body;

    if (!phoneNumberSid) {
      return res.status(400).json({
        success: false,
        error: 'phoneNumberSid is required'
      });
    }

    const result = await DIDManagementService.moveDID({
      phoneNumberSid,
      fromOrgId: fromOrgId === 'master' ? null : fromOrgId,
      toOrgId: toOrgId === 'master' ? null : toOrgId
    });

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('[DIDManagement] Error in POST /dids/move:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/admin/dids/release
 * Release/deprovision a DID
 * REQUIRES: Master Admin privileges
 */
router.post('/release', requireMasterAdmin, async (req, res) => {
  try {
    const { phoneNumberSid, organizationId } = req.body;

    if (!phoneNumberSid) {
      return res.status(400).json({
        success: false,
        error: 'phoneNumberSid is required'
      });
    }

    const result = await DIDManagementService.releaseDID({
      phoneNumberSid,
      organizationId: organizationId === 'master' ? null : organizationId
    });

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('[DIDManagement] Error in POST /dids/release:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/admin/dids/bulk-move
 * Move multiple DIDs to a new organization
 * REQUIRES: Master Admin privileges
 */
router.post('/bulk-move', requireMasterAdmin, async (req, res) => {
  try {
    const { phoneNumberSids, toOrgId } = req.body;

    if (!phoneNumberSids || !Array.isArray(phoneNumberSids) || phoneNumberSids.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'phoneNumberSids array is required and must not be empty'
      });
    }

    if (!toOrgId) {
      return res.status(400).json({
        success: false,
        error: 'toOrgId is required'
      });
    }

    const result = await DIDManagementService.bulkMoveDIDs({
      phoneNumberSids,
      toOrgId: toOrgId === 'master' ? null : toOrgId
    });

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('[DIDManagement] Error in POST /dids/bulk-move:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/admin/dids/bulk-release
 * Release/deprovision multiple DIDs
 * REQUIRES: Master Admin privileges
 */
router.post('/bulk-release', requireMasterAdmin, async (req, res) => {
  try {
    const { phoneNumberSids } = req.body;

    if (!phoneNumberSids || !Array.isArray(phoneNumberSids) || phoneNumberSids.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'phoneNumberSids array is required and must not be empty'
      });
    }

    const result = await DIDManagementService.bulkReleaseDIDs({
      phoneNumberSids
    });

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('[DIDManagement] Error in POST /dids/bulk-release:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/v1/admin/dids/reset-limits
 * Reset daily DID call limits for an organization (TODAY ONLY)
 * This clears today's entries from did_daily_call_tracking for the specified org
 * REQUIRES: Master Admin privileges
 */
router.post('/reset-limits', requireMasterAdmin, async (req, res) => {
  try {
    const { organizationId } = req.body;

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'organizationId is required'
      });
    }

    // Get today's date in YYYY-MM-DD format
    const today = new Date().toISOString().split('T')[0];

    console.log(`[DIDManagement] Resetting DID limits for organization ${organizationId} (${today})`);

    // Get organization name for logging
    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .select('name')
      .eq('id', organizationId)
      .single();

    if (orgError) {
      console.error('[DIDManagement] Error fetching organization:', orgError);
      return res.status(404).json({
        success: false,
        error: 'Organization not found'
      });
    }

    // Get current tracking records for TODAY before reset
    const { data: beforeData, error: beforeError } = await supabase
      .from('did_daily_call_tracking')
      .select('did_number, call_count, call_date')
      .eq('organization_id', organizationId)
      .eq('call_date', today);

    if (beforeError) {
      console.error('[DIDManagement] Error reading current DID limits:', beforeError);
      return res.status(500).json({
        success: false,
        error: 'Failed to read current DID limits'
      });
    }

    const recordCount = beforeData?.length || 0;
    const totalCalls = beforeData?.reduce((sum, record) => sum + (record.call_count || 0), 0) || 0;

    console.log(`[DIDManagement] Found ${recordCount} tracking records with ${totalCalls} total calls for ${org.name} (${today})`);

    // Delete only TODAY's call tracking records for this organization
    const { error: deleteError } = await supabase
      .from('did_daily_call_tracking')
      .delete()
      .eq('organization_id', organizationId)
      .eq('call_date', today);

    if (deleteError) {
      throw new Error(`Failed to reset DID limits: ${deleteError.message}`);
    }

    // Get DID count for this organization
    const { data: dids, error: didError } = await supabase
      .from('phone_numbers')
      .select('phone_number')
      .eq('organization_id', organizationId)
      .eq('is_active', true);

    const didCount = dids?.length || 0;

    console.log(`[DIDManagement] Successfully reset DID limits for ${org.name} (${today}). ${didCount} DIDs now available.`);

    res.json({
      success: true,
      message: `Successfully reset DID limits for ${org.name} (${today})`,
      details: {
        organizationName: org.name,
        recordsCleared: recordCount,
        callsReset: totalCalls,
        didsAvailable: didCount,
        date: today
      }
    });
  } catch (error) {
    console.error('[DIDManagement] Error in POST /dids/reset-limits:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/admin/dids/usage/:organizationId
 * Get DID usage statistics for an organization
 * REQUIRES: Master Admin privileges
 */
router.get('/usage/:organizationId', requireMasterAdmin, async (req, res) => {
  try {
    const { organizationId } = req.params;

    // Get organization info
    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .select('name, did_daily_call_limit, did_call_limit_enabled')
      .eq('id', organizationId)
      .single();

    if (orgError) {
      return res.status(404).json({
        success: false,
        error: 'Organization not found'
      });
    }

    const dailyLimit = org.did_daily_call_limit || 200;
    const limitEnabled = org.did_call_limit_enabled !== false;

    // Get today's date
    const today = new Date().toISOString().split('T')[0];

    // Get all active DIDs for this organization
    const { data: allDIDs, error: didsError } = await supabase
      .from('phone_numbers')
      .select('id, phone_number, area_code')
      .eq('organization_id', organizationId)
      .eq('is_active', true);

    if (didsError) {
      throw new Error(`Failed to fetch DIDs: ${didsError.message}`);
    }

    // Get today's call counts
    const didNumbers = allDIDs?.map(did => did.phone_number) || [];
    const { data: callCounts, error: countsError } = await supabase
      .from('did_daily_call_tracking')
      .select('did_number, call_count')
      .in('did_number', didNumbers)
      .eq('call_date', today);

    // Create a map of call counts
    const callCountMap = new Map();
    if (!countsError && callCounts) {
      callCounts.forEach(count => {
        callCountMap.set(count.did_number, count.call_count || 0);
      });
    }

    // Build usage info for each DID
    const didUsage = allDIDs?.map(did => {
      const currentCalls = callCountMap.get(did.phone_number) || 0;
      const remainingCalls = dailyLimit - currentCalls;
      const isExhausted = remainingCalls <= 0;

      return {
        phoneNumber: did.phone_number,
        areaCode: did.area_code || did.phone_number.substring(2, 5),
        currentCalls,
        dailyLimit,
        remainingCalls: Math.max(0, remainingCalls),
        isExhausted
      };
    }) || [];

    // Calculate summary stats
    const totalDIDs = didUsage.length;
    const exhaustedDIDs = didUsage.filter(d => d.isExhausted).length;
    const availableDIDs = totalDIDs - exhaustedDIDs;
    const totalCallsToday = didUsage.reduce((sum, d) => sum + d.currentCalls, 0);

    res.json({
      success: true,
      organization: {
        id: organizationId,
        name: org.name,
        dailyLimit,
        limitEnabled
      },
      summary: {
        totalDIDs,
        availableDIDs,
        exhaustedDIDs,
        totalCallsToday,
        date: today
      },
      dids: didUsage
    });
  } catch (error) {
    console.error('[DIDManagement] Error in GET /dids/usage:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;
