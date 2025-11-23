/**
 * Vicidial Integration API Routes
 * Manages Vicidial webhook configuration per organization
 */

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError } from '../../../../logger.js';

const router = express.Router();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

const supabaseServiceRole = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Helper: Check if user has access to organization
 * Checks system_role (from req.user) first, then user_roles table
 * @param {Object} user - req.user object with id and system_role (already validated by authenticateToken)
 * @param {string} organizationId - Organization UUID to check access for
 * @param {boolean} requireAdmin - Whether admin/owner role is required
 */
async function verifyOrganizationAccess(user, organizationId, requireAdmin = false) {
  try {
    // First check if user is a system admin (master_admin or super_admin)
    // req.user.system_role is already securely validated by authenticateToken middleware
    if (user.system_role === 'master_admin' || user.system_role === 'super_admin') {
      return { hasAccess: true, isSystemAdmin: true, role: user.system_role };
    }

    // Check organization-specific role(s)
    // Use service-role client since user is already authenticated via JWT by authenticateToken middleware
    // Use array query to handle users with multiple roles
    const { data: userRoles, error: roleError} = await supabaseServiceRole
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .eq('organization_id', organizationId);

    if (roleError || !userRoles || userRoles.length === 0) {
      return { hasAccess: false, isSystemAdmin: false };
    }

    // If admin access is required, check if ANY role is admin or owner
    if (requireAdmin) {
      const hasAdminRole = userRoles.some(r => r.role === 'admin' || r.role === 'owner');
      if (!hasAdminRole) {
        return { hasAccess: false, isSystemAdmin: false, insufficientRole: true };
      }
    }

    // User has at least one role in the organization
    return { hasAccess: true, isSystemAdmin: false, role: userRoles[0].role };

  } catch (error) {
    logError('[VicidialRoutes] Unexpected error in verifyOrganizationAccess', {
      error: error.message,
      userId: user.id,
      organizationId
    });
    return { hasAccess: false, isSystemAdmin: false };
  }
}

/**
 * GET /api/v1/integrations/vicidial/status
 * Get Vicidial integration status for organization
 */
router.get('/status', async (req, res) => {
  try {
    // User is already authenticated by authenticateToken middleware
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized: User not authenticated' });
    }

    const organizationId = req.query.organization_id;
    if (!organizationId) {
      return res.status(400).json({ error: 'organization_id is required' });
    }

    // Verify user has access to this organization (system admins or org members)
    const accessCheck = await verifyOrganizationAccess(req.user, organizationId);
    if (!accessCheck.hasAccess) {
      return res.status(403).json({ error: 'Access denied to this organization' });
    }

    // Get Vicidial integration status
    const { data: integration, error: integrationError } = await supabase
      .from('vicidial_integrations')
      .select('*')
      .eq('organization_id', organizationId)
      .single();

    if (integrationError) {
      if (integrationError.code === 'PGRST116') {
        // No integration configured
        return res.json({
          connected: false,
          endpointUrl: null,
          isActive: false,
          lastWebhookSent: null,
          lastWebhookStatus: null
        });
      }
      throw integrationError;
    }

    return res.json({
      connected: true,
      endpointUrl: integration.endpoint_url,
      isActive: integration.is_active,
      lastWebhookSent: integration.last_webhook_sent_at,
      lastWebhookStatus: integration.last_webhook_status,
      lastWebhookError: integration.last_webhook_error
    });

  } catch (error) {
    logError('[VicidialRoutes] Error getting status', { error: error.message });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/v1/integrations/vicidial/configure
 * Enable and configure Vicidial integration
 */
router.post('/configure', async (req, res) => {
  try {
    // User is already authenticated by authenticateToken middleware
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized: User not authenticated' });
    }

    const { organization_id, endpoint_url } = req.body;

    // Validate inputs
    if (!organization_id || !endpoint_url) {
      return res.status(400).json({ 
        error: 'organization_id and endpoint_url are required' 
      });
    }

    // Validate URL format
    try {
      new URL(endpoint_url);
    } catch (urlError) {
      return res.status(400).json({ 
        error: 'Invalid endpoint URL format' 
      });
    }

    // Verify user has admin access to this organization (system admins or org admins/owners)
    const accessCheck = await verifyOrganizationAccess(req.user, organization_id, true);
    if (!accessCheck.hasAccess) {
      if (accessCheck.insufficientRole) {
        return res.status(403).json({ error: 'Admin access required' });
      }
      return res.status(403).json({ error: 'Access denied to this organization' });
    }

    logInfo('[VicidialRoutes] Configuring Vicidial integration', {
      organizationId: organization_id,
      endpointUrl: endpoint_url,
      userId: req.user.id
    });

    // Upsert Vicidial integration (create or update)
    const { data: integration, error: upsertError } = await supabaseServiceRole
      .from('vicidial_integrations')
      .upsert({
        organization_id,
        endpoint_url,
        is_active: true,
        created_by: req.user.id,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'organization_id'
      })
      .select()
      .single();

    if (upsertError) {
      logError('[VicidialRoutes] Error upserting integration', { 
        error: upsertError.message 
      });
      return res.status(500).json({ error: 'Failed to configure integration' });
    }

    logInfo('[VicidialRoutes] Vicidial integration configured successfully', {
      organizationId: organization_id,
      integrationId: integration.id
    });

    return res.json({
      success: true,
      integration: {
        id: integration.id,
        endpointUrl: integration.endpoint_url,
        isActive: integration.is_active
      }
    });

  } catch (error) {
    logError('[VicidialRoutes] Error configuring integration', { 
      error: error.message 
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/v1/integrations/vicidial/disable
 * Disable Vicidial integration
 */
router.delete('/disable', async (req, res) => {
  try {
    // User is already authenticated by authenticateToken middleware
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized: User not authenticated' });
    }

    const organizationId = req.query.organization_id;
    if (!organizationId) {
      return res.status(400).json({ error: 'organization_id is required' });
    }

    // Verify user has admin access to this organization (system admins or org admins/owners)
    const accessCheck = await verifyOrganizationAccess(req.user, organizationId, true);
    if (!accessCheck.hasAccess) {
      if (accessCheck.insufficientRole) {
        return res.status(403).json({ error: 'Admin access required' });
      }
      return res.status(403).json({ error: 'Access denied to this organization' });
    }

    logInfo('[VicidialRoutes] Disabling Vicidial integration', {
      organizationId,
      userId: req.user.id
    });

    // Set is_active to false instead of deleting
    const { error: updateError } = await supabaseServiceRole
      .from('vicidial_integrations')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('organization_id', organizationId);

    if (updateError) {
      logError('[VicidialRoutes] Error disabling integration', { 
        error: updateError.message 
      });
      return res.status(500).json({ error: 'Failed to disable integration' });
    }

    logInfo('[VicidialRoutes] Vicidial integration disabled successfully', {
      organizationId
    });

    return res.json({ success: true });

  } catch (error) {
    logError('[VicidialRoutes] Error disabling integration', { 
      error: error.message 
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/v1/integrations/vicidial/webhook-logs
 * Get recent webhook delivery logs for debugging
 */
router.get('/webhook-logs', async (req, res) => {
  try {
    // User is already authenticated by authenticateToken middleware
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized: User not authenticated' });
    }

    const organizationId = req.query.organization_id;
    const limit = parseInt(req.query.limit) || 50;

    if (!organizationId) {
      return res.status(400).json({ error: 'organization_id is required' });
    }

    // Verify user has access to this organization (system admins or org members)
    const accessCheck = await verifyOrganizationAccess(req.user, organizationId);
    if (!accessCheck.hasAccess) {
      return res.status(403).json({ error: 'Access denied to this organization' });
    }

    // Get recent webhook logs
    const { data: logs, error: logsError } = await supabase
      .from('vicidial_webhook_log')
      .select('*')
      .eq('organization_id', organizationId)
      .order('sent_at', { ascending: false })
      .limit(limit);

    if (logsError) {
      throw logsError;
    }

    return res.json({ logs: logs || [] });

  } catch (error) {
    logError('[VicidialRoutes] Error fetching webhook logs', { 
      error: error.message 
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
