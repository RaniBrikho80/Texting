import { createClient } from '@supabase/supabase-js';
import { debugLog } from '../logging-config.js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Enhanced middleware to require organization context with approval status checking
 * This replaces the basic requireOrganization to include approval status validation
 */
export const requireOrganization = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    // Get organization from user context, params, or header
    const organizationId = req.user.organization_id || 
                         req.params.organizationId || 
                         req.params.orgId ||  // Check for orgId parameter (used in routes)
                         req.params.org_id ||  // Also check for org_id parameter
                         req.headers['x-organization-id'] ||
                         req.get('X-Organization-ID');
    
    // Debug logging disabled to reduce log noise
    // console.log('[requireOrganization] Organization ID resolution:', {
    //   fromUser: req.user.organization_id,
    //   fromParamsOrganizationId: req.params.organizationId,
    //   fromParamsOrgId: req.params.orgId,
    //   fromParamsOrg_id: req.params.org_id,
    //   fromHeaderLowercase: req.headers['x-organization-id'],
    //   fromHeaderUppercase: req.get('X-Organization-ID'),
    //   finalOrganizationId: organizationId,
    //   userId: req.user.id,
    //   email: req.user.email
    // });
    
    // CRITICAL: Master admin handling
    if (req.user.system_role === 'master_admin') {
      // console.log('[requireOrganization] Master admin detected', {
      //   userId: req.user.id,
      //   email: req.user.email,
      //   requestedOrgId: organizationId
      // });
      
      // If master admin is accessing a specific organization endpoint, load that organization
      if (organizationId) {
        const { data: organization, error } = await supabase
          .from('organizations')
          .select('*')
          .eq('id', organizationId)
          .single();
          
        if (error || !organization) {
          return res.status(404).json({
            success: false,
            error: 'Organization not found'
          });
        }
        
        // Add organization to request context for master admin
        req.organization = organization;
        // console.log('[requireOrganization] Master admin accessing organization', {
        //   organizationId: organization.id,
        //   organizationName: organization.name,
        //   status: organization.status
        // });
      }
      
      return next(); // Master admin can access regardless of organization status
    }
    
    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'No organization associated with user'
      });
    }

    // Get organization with status information
    const { data: organization, error } = await supabase
      .from('organizations')
      .select(`
        *,
        approved_at,
        approved_by,
        rejection_reason,
        approval_submitted_at
      `)
      .eq('id', organizationId)
      .single();

    if (error || !organization) {
      return res.status(404).json({
        success: false,
        error: 'Organization not found'
      });
    }

    // Check organization status - requireOrganization now only allows active organizations
    if (organization.status === 'rejected') {
      return res.status(403).json({
        success: false,
        error: 'Organization access denied',
        code: 'ORGANIZATION_REJECTED',
        details: {
          status: 'rejected',
          rejection_reason: organization.rejection_reason,
          message: 'Your organization request was not approved. Please contact support for more information.'
        }
      });
    }

    // Block pending organizations by default - use allowPendingOrganization for endpoints that should allow pending
    if (organization.status === 'pending_approval') {
      return res.status(403).json({
        success: false,
        error: 'Organization pending approval',
        code: 'ORGANIZATION_PENDING_APPROVAL',
        details: {
          status: 'pending_approval',
          message: 'Your organization is pending administrative approval. You will receive an email notification once approved.',
          submitted_at: organization.approval_submitted_at
        }
      });
    }

    // Only allow active organizations by default
    if (organization.status !== 'active') {
      return res.status(403).json({
        success: false,
        error: 'Organization access requires approval',
        code: 'ORGANIZATION_NOT_APPROVED',
        details: {
          status: organization.status || 'unknown',
          message: 'Organization must be active to access this feature.'
        }
      });
    }

    // Add organization to request context
    req.organization = organization;
    debugLog('Organization context added to request', {
      organizationId: organization.id,
      status: organization.status
    });

    next();
  } catch (error) {
    console.error('Error in requireOrganization middleware:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
};

/**
 * Middleware to validate organization access
 */
export const validateOrganizationAccess = (requiredPermissions = []) => {
  return async (req, res, next) => {
    try {
      if (!req.organization) {
        return res.status(400).json({
          success: false,
          error: 'Organization context required'
        });
      }

      // Additional permission checks can be added here
      if (requiredPermissions.length > 0) {
        // Check if user has required permissions
        const userPermissions = req.user?.permissions || [];
        const hasPermission = requiredPermissions.some(permission => 
          userPermissions.includes(permission)
        );

        if (!hasPermission) {
          return res.status(403).json({
            success: false,
            error: 'Insufficient permissions'
          });
        }
      }

      next();
    } catch (error) {
      console.error('Error in validateOrganizationAccess middleware:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  };
};

/**
 * Middleware to require approved organization status
 * Ensures the organization has approved status for full system access
 */
export const requireApprovedOrganization = requireOrganization;

/**
 * Middleware for endpoints that should work for pending organizations
 * Allows access to approval status checking and basic organization information
 */
export const allowPendingOrganization = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    // Get organization from user context, params, or header
    const organizationId = req.user.organization_id || 
                         req.params.organizationId || 
                         req.params.orgId ||  // Check for orgId parameter (used in routes)
                         req.params.org_id ||  // Also check for org_id parameter
                         req.headers['x-organization-id'] ||
                         req.get('X-Organization-ID');
    
    // Debug logging to see what we're getting
    console.log('[requireOrganization] Organization ID resolution:', {
      fromUser: req.user.organization_id,
      fromParamsOrganizationId: req.params.organizationId,
      fromParamsOrgId: req.params.orgId,
      fromParamsOrg_id: req.params.org_id,
      fromHeaderLowercase: req.headers['x-organization-id'],
      fromHeaderUppercase: req.get('X-Organization-ID'),
      finalOrganizationId: organizationId,
      userId: req.user.id,
      email: req.user.email
    });
    
    // CRITICAL: Master admin handling
    if (req.user.system_role === 'master_admin') {
      console.log('[allowPendingOrganization] Master admin detected', {
        userId: req.user.id,
        email: req.user.email,
        requestedOrgId: organizationId
      });
      
      // If master admin is accessing a specific organization endpoint, load that organization
      if (organizationId) {
        const { data: organization, error } = await supabase
          .from('organizations')
          .select('*')
          .eq('id', organizationId)
          .single();
          
        if (error || !organization) {
          return res.status(404).json({
            success: false,
            error: 'Organization not found'
          });
        }
        
        // Add organization to request context for master admin
        req.organization = organization;
        console.log('[allowPendingOrganization] Master admin accessing organization', {
          organizationId: organization.id,
          organizationName: organization.name,
          status: organization.status
        });
      }
      
      return next(); // Master admin can access regardless of organization status
    }
    
    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'No organization associated with user'
      });
    }

    // Get organization with status information
    const { data: organization, error } = await supabase
      .from('organizations')
      .select(`
        *,
        approved_at,
        approved_by,
        rejection_reason,
        approval_submitted_at
      `)
      .eq('id', organizationId)
      .single();

    if (error || !organization) {
      return res.status(404).json({
        success: false,
        error: 'Organization not found'
      });
    }

    // Only block rejected organizations - allow both active and pending
    if (organization.status === 'rejected') {
      return res.status(403).json({
        success: false,
        error: 'Organization access denied',
        code: 'ORGANIZATION_REJECTED',
        details: {
          status: 'rejected',
          rejection_reason: organization.rejection_reason,
          message: 'Your organization request was not approved. Please contact support for more information.'
        }
      });
    }

    // Add organization to request context
    req.organization = organization;
    debugLog('Organization allowed with pending/active status', {
      organizationId: organization.id,
      status: organization.status
    });

    next();
  } catch (error) {
    console.error('Error in allowPendingOrganization middleware:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
};

/**
 * Middleware to add approval status information to request context
 * Provides approval status details for frontend to display appropriate UI
 */
export const organizationApprovalContext = async (req, res, next) => {
  try {
    // CRITICAL: Master admin handling
    if (req.user && req.user.system_role === 'master_admin') {
      console.log('[organizationApprovalContext] Master admin detected', {
        userId: req.user.id,
        email: req.user.email
      });
      
      // Master admin gets default approval context if no organization is loaded
      if (!req.organization) {
        req.organizationApprovalContext = {
          status: 'master_admin',
          is_approved: true,
          is_pending: false,
          is_rejected: false,
          can_access_full_features: true,
          can_access_limited_features: true
        };
      } else {
        // Master admin accessing specific organization - provide context
        req.organizationApprovalContext = {
          status: req.organization.status,
          is_approved: req.organization.status === 'active',
          is_pending: req.organization.status === 'pending_approval',
          is_rejected: req.organization.status === 'rejected',
          approved_by: req.organization.approved_by,
          approved_at: req.organization.approved_at,
          rejection_reason: req.organization.rejection_reason,
          submitted_at: req.organization.approval_submitted_at,
          can_access_full_features: true, // Master admin always has full access
          can_access_limited_features: true
        };
      }
      
      return next();
    }

    // Use allowPendingOrganization to get organization context without blocking pending orgs
    await allowPendingOrganization(req, res, async () => {
      // Add comprehensive approval context to request
      req.organizationApprovalContext = {
        status: req.organization.status,
        is_approved: req.organization.status === 'active',
        is_pending: req.organization.status === 'pending_approval',
        is_rejected: req.organization.status === 'rejected',
        approved_by: req.organization.approved_by,
        approved_at: req.organization.approved_at,
        rejection_reason: req.organization.rejection_reason,
        submitted_at: req.organization.approval_submitted_at,
        can_access_full_features: req.organization.status === 'active',
        can_access_limited_features: ['active', 'pending_approval'].includes(req.organization.status)
      };

      // Get current approval request if exists
      if (req.organization.status === 'pending_approval') {
        try {
          const { data: currentRequest } = await supabase
            .from('organization_approval_requests')
            .select('id, priority, expires_at, business_justification, use_case_description')
            .eq('organization_id', req.organization.id)
            .eq('status', 'pending')
            .single();

          if (currentRequest) {
            req.organizationApprovalContext.currentRequest = currentRequest;
          }
        } catch (error) {
          debugLog('Could not fetch current approval request', { error: error.message });
        }
      }

      debugLog('Organization approval context added', {
        organizationId: req.organization.id,
        status: req.organizationApprovalContext.status
      });
      next();
    });
  } catch (error) {
    console.error('Error in organizationApprovalContext middleware:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
};

/**
 * Middleware to check if organization is in pending approval state
 * Returns specific information for pending organizations
 */
export const requirePendingOrganization = async (req, res, next) => {
  try {
    // CRITICAL: Master admin bypass - they don't need organization context
    if (req.user && req.user.system_role === 'master_admin') {
      console.log('[requirePendingOrganization] Master admin detected - bypassing organization requirement', {
        userId: req.user.id,
        email: req.user.email
      });
      return next(); // Skip all organization checks for master admins
    }

    // Use allowPendingOrganization to get organization context
    await allowPendingOrganization(req, res, async () => {
      if (req.organization.status !== 'pending_approval') {
        return res.status(403).json({
          success: false,
          error: 'Organization is not in pending approval state',
          code: 'ORGANIZATION_NOT_PENDING',
          details: {
            current_status: req.organization.status,
            message: req.organization.status === 'active'
              ? 'Organization has already been approved'
              : 'Organization is not eligible for approval operations'
          }
        });
      }
      next();
    });
  } catch (error) {
    console.error('Error in requirePendingOrganization middleware:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
};

export default {
  requireOrganization,
  validateOrganizationAccess,
  requireApprovedOrganization,
  allowPendingOrganization,
  organizationApprovalContext,
  requirePendingOrganization
};