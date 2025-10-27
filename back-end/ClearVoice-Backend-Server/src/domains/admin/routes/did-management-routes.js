import express from 'express';
import DIDManagementService from '../services/DIDManagementService.js';

const router = express.Router();

/**
 * GET /api/v1/admin/dids
 * Get all DIDs across master and all sub-accounts
 */
router.get('/', async (req, res) => {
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
 */
router.get('/statistics', async (req, res) => {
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
 */
router.post('/move', async (req, res) => {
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
 */
router.post('/release', async (req, res) => {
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

export default router;
