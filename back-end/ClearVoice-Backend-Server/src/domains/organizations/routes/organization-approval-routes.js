import express from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { validateRequest } from '../../../shared/middleware/validation.js';
import {
  requireApprovalAdminPermission,
  requireBulkApprovalPermission,
  rateLimitApprovalActions,
  auditApprovalAction
} from '../../../shared/middleware/organizationApprovalAuth.js';
import OrganizationApprovalService from '../services/OrganizationApprovalService.js';
import NotificationService from '../../notifications/services/NotificationService.js';
import { debugLog } from '../../../shared/logging-config.js';

const router = express.Router();

// Initialize services
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

const approvalService = new OrganizationApprovalService(supabase);
const notificationService = new NotificationService();

// Apply auth middleware to all routes
router.use(authenticateToken);

// Helper function for consistent error responses
const handleError = (res, error, defaultMessage = 'An error occurred', statusCode = 500) => {
  console.error(defaultMessage, error);
  
  if (error.name === 'OrganizationApprovalError') {
    return res.status(statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details
      }
    });
  }
  
  return res.status(statusCode).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: defaultMessage,
      details: error.message
    }
  });
};

// Validation schemas
const paginationValidation = [
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
];

const priorityValidation = [
  body('priority').optional().isIn(['low', 'normal', 'high', 'urgent']).withMessage('Priority must be one of: low, normal, high, urgent')
];

const requestIdValidation = [
  param('requestId').isUUID().withMessage('Request ID must be a valid UUID')
];

const organizationIdValidation = [
  param('organizationId').isUUID().withMessage('Organization ID must be a valid UUID')
];

// =====================================================
// 1. GET PENDING APPROVAL REQUESTS
// =====================================================

/**
 * @route GET /api/v1/admin/organizations/approvals/pending
 * @description Get all pending approval requests with filtering and pagination
 * @access Admin permission required
 */
router.get('/pending',
  requireApprovalAdminPermission,
  auditApprovalAction('list_pending'),
  [
    ...paginationValidation,
    query('industry').optional().isLength({ min: 1 }).withMessage('Industry must not be empty'),
    query('priority').optional().isIn(['low', 'normal', 'high', 'urgent']).withMessage('Priority must be valid'),
    query('submitted_since').optional().isISO8601().withMessage('submitted_since must be a valid ISO 8601 date'),
  ],
  validateRequest,
  async (req, res) => {
    try {
      debugLog('Getting pending approval requests', { 
        query: req.query, 
        userId: req.user.id 
      });

      const {
        page = 1,
        limit = 50,
        industry,
        priority,
        submitted_since
      } = req.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      
      const filters = {
        limit: parseInt(limit),
        offset,
        ...(industry && { industry }),
        ...(priority && { priority }),
        ...(submitted_since && { submitted_since })
      };

      const requests = await approvalService.getAllPendingRequests(filters);

      // Get total count for pagination
      const { data: totalCount } = await supabase
        .from('organization_approval_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending');

      const pagination = {
        currentPage: parseInt(page),
        totalPages: Math.ceil((totalCount || 0) / parseInt(limit)),
        totalItems: totalCount || 0,
        itemsPerPage: parseInt(limit),
        hasNextPage: parseInt(page) * parseInt(limit) < (totalCount || 0),
        hasPreviousPage: parseInt(page) > 1
      };

      res.json({
        success: true,
        data: requests,
        pagination
      });

    } catch (error) {
      handleError(res, error, 'Failed to get pending approval requests');
    }
  }
);

// =====================================================
// 2. GET APPROVAL REQUEST DETAILS
// =====================================================

/**
 * @route GET /api/v1/admin/organizations/approvals/:requestId
 * @description Get detailed information about a specific approval request
 * @access Admin permission required
 */
router.get('/:requestId',
  requireApprovalAdminPermission,
  auditApprovalAction('view_details'),
  requestIdValidation,
  validateRequest,
  async (req, res) => {
    try {
      const { requestId } = req.params;
      
      debugLog('Getting approval request details', { 
        requestId, 
        userId: req.user.id 
      });

      // Get request details with extended information
      const { data: request, error } = await supabase
        .from('organization_approval_requests')
        .select(`
          *,
          submitted_by_user:users!organization_approval_requests_submitted_by_fkey(id, email, full_name),
          reviewed_by_user:users!organization_approval_requests_reviewed_by_fkey(id, email, full_name),
          organization:organizations(
            id, name, industry, organization_type, created_at,
            owner_user_id, status, status
          )
        `)
        .eq('id', requestId)
        .single();

      if (error || !request) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'REQUEST_NOT_FOUND',
            message: 'Approval request not found'
          }
        });
      }

      // Get approval history for this request
      const history = await approvalService.getApprovalHistory(request.organization_id, 50);

      res.json({
        success: true,
        data: {
          ...request,
          history
        }
      });

    } catch (error) {
      handleError(res, error, 'Failed to get approval request details');
    }
  }
);

// =====================================================
// 3. APPROVE ORGANIZATION
// =====================================================

/**
 * @route POST /api/v1/admin/organizations/approvals/:requestId/approve
 * @description Approve an organization and trigger resource provisioning
 * @access Admin permission required
 */
router.post('/:requestId/approve',
  requireApprovalAdminPermission,
  rateLimitApprovalActions({ maxRequests: 5 }),
  auditApprovalAction('approve'),
  [
    ...requestIdValidation,
    body('notes').optional().isLength({ max: 2000 }).withMessage('Notes must not exceed 2000 characters'),
    body('enableVoicemail').optional().isBoolean().withMessage('enableVoicemail must be a boolean'),
    body('voicemailAreaCode').optional().isLength({ min: 3, max: 3 }).withMessage('voicemailAreaCode must be 3 digits')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { requestId } = req.params;
      const { notes, enableVoicemail = false, voicemailAreaCode } = req.body;
      const adminUserId = req.user.id;

      debugLog('Approving organization', { 
        requestId, 
        adminUserId, 
        enableVoicemail 
      });

      // Get the organization ID from the request
      const { data: request, error: requestError } = await supabase
        .from('organization_approval_requests')
        .select('organization_id, status')
        .eq('id', requestId)
        .single();

      if (requestError || !request) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'REQUEST_NOT_FOUND',
            message: 'Approval request not found'
          }
        });
      }

      if (request.status !== 'pending') {
        return res.status(409).json({
          success: false,
          error: {
            code: 'INVALID_STATUS',
            message: 'Only pending requests can be approved'
          }
        });
      }

      const approvalData = {
        notes,
        enableVoicemail,
        voicemailAreaCode,
        metadata: {
          approved_by_admin: adminUserId,
          approval_timestamp: new Date().toISOString()
        }
      };

      const result = await approvalService.approveOrganization(
        request.organization_id,
        adminUserId,
        approvalData
      );

      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      handleError(res, error, 'Failed to approve organization', 500);
    }
  }
);

// =====================================================
// 4. REJECT ORGANIZATION
// =====================================================

/**
 * @route POST /api/v1/admin/organizations/approvals/:requestId/reject
 * @description Reject an organization with reason
 * @access Admin permission required
 */
router.post('/:requestId/reject',
  requireApprovalAdminPermission,
  rateLimitApprovalActions({ maxRequests: 10 }),
  auditApprovalAction('reject'),
  [
    ...requestIdValidation,
    body('reason').notEmpty().isLength({ max: 1000 }).withMessage('Reason is required and must not exceed 1000 characters'),
    body('notes').optional().isLength({ max: 2000 }).withMessage('Notes must not exceed 2000 characters')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { requestId } = req.params;
      const { reason, notes } = req.body;
      const adminUserId = req.user.id;

      debugLog('Rejecting organization', { 
        requestId, 
        adminUserId, 
        reason: reason.substring(0, 50) + '...' 
      });

      // Get the organization ID from the request
      const { data: request, error: requestError } = await supabase
        .from('organization_approval_requests')
        .select('organization_id, status')
        .eq('id', requestId)
        .single();

      if (requestError || !request) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'REQUEST_NOT_FOUND',
            message: 'Approval request not found'
          }
        });
      }

      if (request.status !== 'pending') {
        return res.status(409).json({
          success: false,
          error: {
            code: 'INVALID_STATUS',
            message: 'Only pending requests can be rejected'
          }
        });
      }

      const rejectionData = {
        reason,
        notes,
        metadata: {
          rejected_by_admin: adminUserId,
          rejection_timestamp: new Date().toISOString()
        }
      };

      const result = await approvalService.rejectOrganization(
        request.organization_id,
        adminUserId,
        rejectionData
      );

      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      handleError(res, error, 'Failed to reject organization', 500);
    }
  }
);

// =====================================================
// 5. ADD APPROVAL NOTE
// =====================================================

/**
 * @route POST /api/v1/admin/organizations/approvals/:requestId/notes
 * @description Add internal notes to an approval request
 * @access Admin permission required
 */
router.post('/:requestId/notes',
  requireApprovalAdminPermission,
  auditApprovalAction('add_note'),
  [
    ...requestIdValidation,
    body('note').notEmpty().isLength({ max: 2000 }).withMessage('Note is required and must not exceed 2000 characters')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { requestId } = req.params;
      const { note } = req.body;
      const adminUserId = req.user.id;

      debugLog('Adding approval note', { 
        requestId, 
        adminUserId 
      });

      const result = await approvalService.addApprovalNote(requestId, adminUserId, note);

      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      handleError(res, error, 'Failed to add approval note');
    }
  }
);

// =====================================================
// 6. UPDATE REQUEST PRIORITY
// =====================================================

/**
 * @route PATCH /api/v1/admin/organizations/approvals/:requestId/priority
 * @description Update the priority of an approval request
 * @access Admin permission required
 */
router.patch('/:requestId/priority',
  requireApprovalAdminPermission,
  auditApprovalAction('update_priority'),
  [
    ...requestIdValidation,
    ...priorityValidation
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { requestId } = req.params;
      const { priority } = req.body;
      const adminUserId = req.user.id;

      debugLog('Updating request priority', { 
        requestId, 
        priority, 
        adminUserId 
      });

      const result = await approvalService.updateRequestPriority(requestId, priority, adminUserId);

      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      handleError(res, error, 'Failed to update request priority');
    }
  }
);

// =====================================================
// 7. GET APPROVAL HISTORY
// =====================================================

/**
 * @route GET /api/v1/admin/organizations/approvals/:requestId/history
 * @description Get complete approval history for a request
 * @access Admin permission required
 */
router.get('/:requestId/history',
  requireApprovalAdminPermission,
  auditApprovalAction('view_history'),
  [
    ...requestIdValidation,
    query('limit').optional().isInt({ min: 1, max: 200 }).withMessage('Limit must be between 1 and 200')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { requestId } = req.params;
      const { limit = 100 } = req.query;

      debugLog('Getting approval history', { 
        requestId, 
        userId: req.user.id 
      });

      // Get the organization ID from the request
      const { data: request, error: requestError } = await supabase
        .from('organization_approval_requests')
        .select('organization_id')
        .eq('id', requestId)
        .single();

      if (requestError || !request) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'REQUEST_NOT_FOUND',
            message: 'Approval request not found'
          }
        });
      }

      const history = await approvalService.getApprovalHistory(request.organization_id, parseInt(limit));

      res.json({
        success: true,
        data: history
      });

    } catch (error) {
      handleError(res, error, 'Failed to get approval history');
    }
  }
);

// =====================================================
// 8. BULK APPROVE ORGANIZATIONS
// =====================================================

/**
 * @route POST /api/v1/admin/organizations/approvals/bulk-approve
 * @description Approve multiple organizations at once
 * @access Bulk approval permission required
 */
router.post('/bulk-approve',
  requireBulkApprovalPermission,
  rateLimitApprovalActions({ maxRequests: 2, windowMs: 5 * 60 * 1000 }), // 2 requests per 5 minutes
  auditApprovalAction('bulk_approve'),
  [
    body('requestIds').isArray({ min: 1, max: 10 }).withMessage('requestIds must be an array with 1-10 items'),
    body('requestIds.*').isUUID().withMessage('Each request ID must be a valid UUID'),
    body('notes').optional().isLength({ max: 2000 }).withMessage('Notes must not exceed 2000 characters')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { requestIds, notes } = req.body;
      const adminUserId = req.user.id;

      debugLog('Bulk approving organizations', { 
        requestIds, 
        adminUserId,
        count: requestIds.length 
      });

      // Get organization IDs for the request IDs
      const { data: requests, error: requestsError } = await supabase
        .from('organization_approval_requests')
        .select('id, organization_id, status')
        .in('id', requestIds);

      if (requestsError) {
        throw requestsError;
      }

      // Validate all requests are pending
      const invalidRequests = requests.filter(r => r.status !== 'pending');
      if (invalidRequests.length > 0) {
        return res.status(409).json({
          success: false,
          error: {
            code: 'INVALID_STATUS',
            message: 'Some requests are not in pending status',
            details: { invalidRequestIds: invalidRequests.map(r => r.id) }
          }
        });
      }

      const organizationIds = requests.map(r => r.organization_id);
      
      const approvalData = {
        notes,
        metadata: {
          bulk_approval: true,
          approved_by_admin: adminUserId,
          approval_timestamp: new Date().toISOString()
        }
      };

      const result = await approvalService.bulkApproveOrganizations(
        organizationIds,
        adminUserId,
        approvalData
      );

      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      handleError(res, error, 'Failed to bulk approve organizations');
    }
  }
);

// =====================================================
// 9. GET APPROVAL METRICS
// =====================================================

/**
 * @route GET /api/v1/admin/organizations/approvals/metrics
 * @description Get approval system metrics for dashboards
 * @access Admin permission required
 */
router.get('/metrics',
  requireApprovalAdminPermission,
  auditApprovalAction('view_metrics'),
  [
    query('period').optional().isIn(['day', 'week', 'month']).withMessage('Period must be one of: day, week, month')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const { period = 'month' } = req.query;

      debugLog('Getting approval metrics', { 
        period, 
        userId: req.user.id 
      });

      const metrics = await approvalService.getApprovalMetrics();

      // Add period-specific metrics if needed
      let periodStart = new Date();
      switch (period) {
        case 'day':
          periodStart.setDate(periodStart.getDate() - 1);
          break;
        case 'week':
          periodStart.setDate(periodStart.getDate() - 7);
          break;
        case 'month':
          periodStart.setMonth(periodStart.getMonth() - 1);
          break;
      }

      // Get period-specific counts
      const { data: periodRequests } = await supabase
        .from('organization_approval_requests')
        .select('status, approved_at, rejected_at')
        .gte('submitted_at', periodStart.toISOString());

      const periodMetrics = {
        period,
        period_start: periodStart.toISOString(),
        submitted_in_period: periodRequests?.length || 0,
        approved_in_period: periodRequests?.filter(r => r.status === 'approved').length || 0,
        rejected_in_period: periodRequests?.filter(r => r.status === 'rejected').length || 0
      };

      res.json({
        success: true,
        data: {
          ...metrics,
          period_metrics: periodMetrics
        }
      });

    } catch (error) {
      handleError(res, error, 'Failed to get approval metrics');
    }
  }
);

// =====================================================
// 10. GET ORGANIZATION APPROVAL STATUS (Admin view)
// =====================================================

/**
 * @route GET /api/v1/admin/organizations/:organizationId/approval-status
 * @description Get comprehensive approval status for any organization
 * @access Admin permission required
 */
router.get('/:organizationId/approval-status',
  requireApprovalAdminPermission,
  auditApprovalAction('view_org_status'),
  organizationIdValidation,
  validateRequest,
  async (req, res) => {
    try {
      const { organizationId } = req.params;

      debugLog('Getting organization approval status', { 
        organizationId, 
        userId: req.user.id 
      });

      const status = await approvalService.getOrganizationApprovalStatus(organizationId);

      // Get additional admin details
      const { data: organization, error: orgError } = await supabase
        .from('organizations')
        .select(`
          id, name, industry, organization_type, status, 
          created_at, status, approved_by, approved_at,
          rejection_reason, approval_submitted_at,
          owner_user_id,
          users!organizations_owner_user_id_fkey(id, email, full_name)
        `)
        .eq('id', organizationId)
        .single();

      if (orgError || !organization) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'ORGANIZATION_NOT_FOUND',
            message: 'Organization not found'
          }
        });
      }

      res.json({
        success: true,
        data: {
          ...status,
          organization_details: organization
        }
      });

    } catch (error) {
      handleError(res, error, 'Failed to get organization approval status');
    }
  }
);

export default router;