import { createClient } from '@supabase/supabase-js';
import { debugLog } from '../logging-config.js';
import OrganizationApprovalService from '../../domains/organizations/services/OrganizationApprovalService.js';

// Initialize Supabase client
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

// Initialize approval service
const approvalService = new OrganizationApprovalService();

/**
 * Middleware to require organization approval admin permissions
 * This middleware checks if the authenticated user has permission to manage organization approvals
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
export async function requireApprovalAdminPermission(req, res, next) {
  const userId = req.user?.id;

  if (!userId) {
    debugLog('requireApprovalAdminPermission: No user ID found in request. Ensure authentication middleware runs first.');
    return res.status(401).json({ 
      success: false,
      error: {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication required'
      }
    });
  }

  try {
    debugLog('requireApprovalAdminPermission: Checking approval permissions', { userId });

    // Check if user has approval permissions using the service
    const hasPermission = await approvalService.canUserApproveOrganization(userId, null);

    if (!hasPermission) {
      debugLog(`requireApprovalAdminPermission: User ${userId} lacks organization approval permissions`);
      return res.status(403).json({
        success: false,
        error: {
          code: 'INSUFFICIENT_PERMISSIONS',
          message: 'You do not have permission to manage organization approvals'
        }
      });
    }

    // Attach approval permissions to request for downstream use
    req.approvalPermissions = await approvalService.getUserApprovalPermissions(userId);
    
    debugLog(`requireApprovalAdminPermission: User ${userId} has valid approval permissions`);
    next();

  } catch (error) {
    console.error('requireApprovalAdminPermission: Unexpected error:', error.message);
    return res.status(500).json({ 
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error during permission check'
      }
    });
  }
}

/**
 * Middleware to require bulk approval permissions
 * This is a stricter permission check for bulk operations
 */
export async function requireBulkApprovalPermission(req, res, next) {
  const userId = req.user?.id;

  if (!userId) {
    debugLog('requireBulkApprovalPermission: No user ID found in request');
    return res.status(401).json({ 
      success: false,
      error: {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication required'
      }
    });
  }

  try {
    debugLog('requireBulkApprovalPermission: Checking bulk approval permissions', { userId });

    // Get user's approval permissions
    const permissions = await approvalService.getUserApprovalPermissions(userId);

    if (!permissions.can_bulk_approve) {
      debugLog(`requireBulkApprovalPermission: User ${userId} lacks bulk approval permissions`);
      return res.status(403).json({
        success: false,
        error: {
          code: 'INSUFFICIENT_PERMISSIONS',
          message: 'You do not have permission to perform bulk approval operations'
        }
      });
    }

    req.approvalPermissions = permissions;
    debugLog(`requireBulkApprovalPermission: User ${userId} has valid bulk approval permissions`);
    next();

  } catch (error) {
    console.error('requireBulkApprovalPermission: Unexpected error:', error.message);
    return res.status(500).json({ 
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error during permission check'
      }
    });
  }
}

/**
 * Middleware to require specific organization approval permissions
 * This checks if user can approve organizations of specific types/industries
 * @param {Object} options - Options for permission checking
 * @param {string} options.organizationId - Organization ID to check (from params)
 */
export function requireOrganizationApprovalPermission(options = {}) {
  return async (req, res, next) => {
    const userId = req.user?.id;
    const organizationId = options.organizationId || 
                          req.params.organizationId || 
                          req.params.orgId || 
                          req.body.organizationId ||
                          req.query.organizationId;

    if (!userId) {
      debugLog('requireOrganizationApprovalPermission: No user ID found in request');
      return res.status(401).json({ 
        success: false,
        error: {
          code: 'AUTHENTICATION_REQUIRED',
          message: 'Authentication required'
        }
      });
    }

    try {
      debugLog('requireOrganizationApprovalPermission: Checking specific organization approval permissions', { 
        userId, 
        organizationId 
      });

      // Check if user can approve this specific organization
      const hasPermission = await approvalService.canUserApproveOrganization(userId, organizationId);

      if (!hasPermission) {
        debugLog(`requireOrganizationApprovalPermission: User ${userId} lacks permission for organization ${organizationId}`);
        return res.status(403).json({
          success: false,
          error: {
            code: 'INSUFFICIENT_PERMISSIONS',
            message: 'You do not have permission to approve this organization'
          }
        });
      }

      req.approvalPermissions = await approvalService.getUserApprovalPermissions(userId);
      debugLog(`requireOrganizationApprovalPermission: User ${userId} has valid permissions for organization ${organizationId}`);
      next();

    } catch (error) {
      console.error('requireOrganizationApprovalPermission: Unexpected error:', error.message);
      return res.status(500).json({ 
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Internal server error during permission check'
        }
      });
    }
  };
}

/**
 * Rate limiting middleware for approval operations
 * Prevents rapid-fire approval/rejection actions
 */
export function rateLimitApprovalActions(options = {}) {
  const { 
    windowMs = 60 * 1000, // 1 minute window
    maxRequests = 10,     // Max 10 approval actions per minute
    keyGenerator = (req) => req.user?.id || req.ip
  } = options;

  const requestCounts = new Map();

  return (req, res, next) => {
    const key = keyGenerator(req);
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old entries
    for (const [k, requests] of requestCounts.entries()) {
      requestCounts.set(k, requests.filter(time => time > windowStart));
      if (requestCounts.get(k).length === 0) {
        requestCounts.delete(k);
      }
    }

    // Check current requests
    const userRequests = requestCounts.get(key) || [];
    
    if (userRequests.length >= maxRequests) {
      debugLog(`rateLimitApprovalActions: Rate limit exceeded for key ${key}`);
      return res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many approval actions. Please wait before trying again.',
          retryAfter: Math.ceil(windowMs / 1000)
        }
      });
    }

    // Add current request
    userRequests.push(now);
    requestCounts.set(key, userRequests);

    next();
  };
}

/**
 * Audit logging middleware for approval actions
 * Logs all approval-related actions for audit trail
 */
export function auditApprovalAction(action) {
  return (req, res, next) => {
    const originalSend = res.send;
    const startTime = Date.now();

    res.send = function(data) {
      const duration = Date.now() - startTime;
      const statusCode = res.statusCode;
      
      // Log the action
      const auditData = {
        action,
        userId: req.user?.id,
        userEmail: req.user?.email,
        requestId: req.params.requestId,
        organizationId: req.params.organizationId || req.body.organizationId,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        timestamp: new Date().toISOString(),
        statusCode,
        duration,
        success: statusCode >= 200 && statusCode < 300
      };

      // Include request body for certain actions (excluding sensitive data)
      if (['approve', 'reject', 'note'].includes(action)) {
        auditData.requestData = {
          notes: req.body.notes,
          reason: req.body.reason,
          note: req.body.note,
          priority: req.body.priority
        };
      }

      console.log(`[AUDIT] Organization Approval Action:`, JSON.stringify(auditData, null, 2));

      originalSend.call(this, data);
    };

    next();
  };
}

export default {
  requireApprovalAdminPermission,
  requireBulkApprovalPermission,
  requireOrganizationApprovalPermission,
  rateLimitApprovalActions,
  auditApprovalAction
};