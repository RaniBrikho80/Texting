import express from 'express';
import DIDManagementService from '../services/DIDManagementService.js';
import { requireMasterAdmin } from '../../../shared/middleware/auth.js';

const router = express.Router();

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

export default router;
