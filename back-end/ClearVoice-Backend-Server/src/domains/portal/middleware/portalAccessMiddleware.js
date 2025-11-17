/**
 * Portal Access Control Middleware
 * 
 * Enforces role-based access control for the Client Success Portal routes.
 * Only users with master_admin, lojiq_internal, or super_admin roles can access portal endpoints.
 */

import { logInfo, logWarn, logError } from '../../../shared/logger.js';

const PORTAL_ACCESSIBLE_ROLES = ['master_admin', 'lojiq_internal', 'super_admin'];

/**
 * Middleware to check if the authenticated user has permission to access portal routes
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * @returns {void}
 * 
 * Usage:
 * router.get('/portal/some-route', authenticateToken, requirePortalAccess, handlerFunction);
 */
export function requirePortalAccess(req, res, next) {
  try {
    // Ensure user is authenticated first (should be handled by authenticateToken middleware)
    if (!req.user) {
      logWarn('PortalAccessMiddleware', 'Access attempt without authentication');
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
        message: 'You must be authenticated to access the portal'
      });
    }

    const userId = req.user.id;
    const userEmail = req.user.email;
    const systemRole = req.user.system_role;

    // Check if user has a valid system role
    if (!systemRole) {
      logWarn('PortalAccessMiddleware', `Portal access denied for user ${userId} (${userEmail}) - no system role assigned`);
      return res.status(403).json({
        success: false,
        error: 'Access denied',
        message: 'The Client Success Portal is only accessible to Lojiq internal team members'
      });
    }

    // Check if user's role is in the allowed roles list
    if (!PORTAL_ACCESSIBLE_ROLES.includes(systemRole)) {
      logWarn('PortalAccessMiddleware', `Portal access denied for user ${userId} (${userEmail}) - insufficient role: ${systemRole}`);
      return res.status(403).json({
        success: false,
        error: 'Access denied',
        message: 'The Client Success Portal is only accessible to Lojiq internal team members',
        details: {
          required_roles: PORTAL_ACCESSIBLE_ROLES,
          user_role: systemRole
        }
      });
    }

    // User has valid access - log and proceed
    logInfo('PortalAccessMiddleware', `Portal access granted to user ${userId} (${userEmail}) with role ${systemRole}`);
    next();

  } catch (error) {
    logError('PortalAccessMiddleware', 'Error checking portal access', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: 'An error occurred while checking portal access permissions'
    });
  }
}

/**
 * Get the list of roles that have access to the portal
 * Useful for documentation and debugging
 * 
 * @returns {Array<string>} Array of role names that can access the portal
 */
export function getPortalAccessibleRoles() {
  return [...PORTAL_ACCESSIBLE_ROLES];
}

/**
 * Check if a specific role has portal access
 * Utility function for service-level checks
 * 
 * @param {string} role - The role to check
 * @returns {boolean} True if role has portal access, false otherwise
 */
export function hasPortalAccess(role) {
  return PORTAL_ACCESSIBLE_ROLES.includes(role);
}

export default requirePortalAccess;
