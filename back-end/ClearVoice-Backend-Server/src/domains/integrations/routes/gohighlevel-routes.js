/**
 * GoHighLevel Integration API Routes
 * Manages GoHighLevel webhook configuration per organization
 * Works alongside Vicidial - organizations can have BOTH active simultaneously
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
    // Join with roles table to get actual role slug/name
    console.log('[GoHighLevelRoutes] Querying user_roles for user:', user.id, 'org:', organizationId);
    const { data: userRoles, error: roleError} = await supabaseServiceRole
      .from('user_roles')
      .select(`
        id,
        user_id,
        organization_id,
        is_active,
        roles:role_id (
          id,
          slug,
          name
        )
      `)
      .eq('user_id', user.id)
      .eq('organization_id', organizationId)
      .eq('is_active', true);

    console.log('[GoHighLevelRoutes] user_roles query result:', { userRoles, roleError });

    if (roleError || !userRoles || userRoles.length === 0) {
      console.log('[GoHighLevelRoutes] No roles found or error:', { roleError, userRolesLength: userRoles?.length });
      return { hasAccess: false, isSystemAdmin: false };
    }

    // If admin access is required, check if ANY role is admin or owner
    // Accepted role slugs: 'admin', 'owner', 'organization_admin', 'organization_owner'
    if (requireAdmin) {
      const adminRoles = ['admin', 'owner', 'organization_admin', 'organization_owner'];
      const hasAdminRole = userRoles.some(r => r.roles && adminRoles.includes(r.roles.slug));
      if (!hasAdminRole) {
        console.log('[GoHighLevelRoutes] User lacks admin role:', { 
          userRoles: userRoles.map(r => r.roles?.slug),
          requiredRoles: adminRoles
        });
        return { hasAccess: false, isSystemAdmin: false, insufficientRole: true };
      }
    }

    // User has at least one active role in the organization
    const roleSlug = userRoles[0].roles?.slug;
    return { hasAccess: true, isSystemAdmin: false, role: roleSlug };

  } catch (error) {
    logError('[GoHighLevelRoutes] Unexpected error in verifyOrganizationAccess', {
      error: error.message,
      userId: user.id,
      organizationId
    });
    return { hasAccess: false, isSystemAdmin: false };
  }
}

/**
 * GET /api/v1/integrations/gohighlevel/status
 * Get GoHighLevel integration status for organization
 */
router.get('/status', async (req, res) => {
  console.log('[GoHighLevelRoutes] /status endpoint hit:', {
    path: req.path,
    query: req.query,
    hasUser: !!req.user,
    userId: req.user?.id
  });
  
  try {
    // User is already authenticated by authenticateToken middleware
    if (!req.user) {
      console.log('[GoHighLevelRoutes] No user found in request');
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

    // Get GoHighLevel integration status
    // Use supabaseServiceRole since we already verified access via verifyOrganizationAccess()
    // The anon client with RLS won't work because auth.uid() requires Supabase Auth, not JWT
    const { data: integration, error: integrationError } = await supabaseServiceRole
      .from('gohighlevel_integrations')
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
    logError('[GoHighLevelRoutes] Error getting status', { error: error.message });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/v1/integrations/gohighlevel/configure
 * Enable and configure GoHighLevel integration
 */
router.post('/configure', async (req, res) => {
  console.log('[GoHighLevelRoutes] /configure endpoint hit:', {
    path: req.path,
    body: req.body,
    hasUser: !!req.user,
    userId: req.user?.id
  });
  
  try {
    // User is already authenticated by authenticateToken middleware
    if (!req.user) {
      console.log('[GoHighLevelRoutes] No user found in request');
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
    console.log('[GoHighLevelRoutes] Checking access for user:', req.user.id, 'org:', organization_id);
    const accessCheck = await verifyOrganizationAccess(req.user, organization_id, true);
    console.log('[GoHighLevelRoutes] Access check result:', accessCheck);
    
    if (!accessCheck.hasAccess) {
      console.log('[GoHighLevelRoutes] Access denied:', accessCheck);
      if (accessCheck.insufficientRole) {
        return res.status(403).json({ error: 'Admin access required' });
      }
      return res.status(403).json({ error: 'Access denied to this organization' });
    }

    console.log('[GoHighLevelRoutes] Access granted, proceeding with upsert');
    logInfo('[GoHighLevelRoutes] Configuring GoHighLevel integration', {
      organizationId: organization_id,
      endpointUrl: endpoint_url,
      userId: req.user.id
    });

    // Upsert GoHighLevel integration (create or update)
    console.log('[GoHighLevelRoutes] About to upsert integration...');
    const { data: integration, error: upsertError } = await supabaseServiceRole
      .from('gohighlevel_integrations')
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

    console.log('[GoHighLevelRoutes] Upsert result:', { data: integration, error: upsertError });

    if (upsertError) {
      console.log('[GoHighLevelRoutes] Upsert error:', upsertError);
      logError('[GoHighLevelRoutes] Error upserting integration', { 
        error: upsertError.message 
      });
      return res.status(500).json({ error: 'Failed to configure integration' });
    }

    logInfo('[GoHighLevelRoutes] GoHighLevel integration configured successfully', {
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
    logError('[GoHighLevelRoutes] Error configuring integration', { 
      error: error.message 
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/v1/integrations/gohighlevel/disable
 * Disable GoHighLevel integration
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

    logInfo('[GoHighLevelRoutes] Disabling GoHighLevel integration', {
      organizationId,
      userId: req.user.id
    });

    // Set is_active to false instead of deleting
    const { error: updateError } = await supabaseServiceRole
      .from('gohighlevel_integrations')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('organization_id', organizationId);

    if (updateError) {
      logError('[GoHighLevelRoutes] Error disabling integration', { 
        error: updateError.message 
      });
      return res.status(500).json({ error: 'Failed to disable integration' });
    }

    logInfo('[GoHighLevelRoutes] GoHighLevel integration disabled successfully', {
      organizationId
    });

    return res.json({ success: true });

  } catch (error) {
    logError('[GoHighLevelRoutes] Error disabling integration', { 
      error: error.message 
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/v1/integrations/gohighlevel/webhook-logs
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
      .from('gohighlevel_webhook_log')
      .select('*')
      .eq('organization_id', organizationId)
      .order('sent_at', { ascending: false })
      .limit(limit);

    if (logsError) {
      throw logsError;
    }

    return res.json({ logs: logs || [] });

  } catch (error) {
    logError('[GoHighLevelRoutes] Error fetching webhook logs', { 
      error: error.message 
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/v1/integrations/gohighlevel/test
 * Send a test webhook to verify integration is working
 * 
 * Request body:
 * - organization_id: string (required)
 * - test_data: object (optional) - Custom test data to send
 *   - first_name, last_name, phone_number, email, etc.
 */
router.post('/test', async (req, res) => {
  try {
    // User is already authenticated by authenticateToken middleware
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized: User not authenticated' });
    }

    const { organization_id, test_data = {} } = req.body;

    if (!organization_id) {
      return res.status(400).json({ error: 'organization_id is required' });
    }

    // Verify user has admin access to this organization (system admins or org admins/owners)
    const accessCheck = await verifyOrganizationAccess(req.user, organization_id, true);
    if (!accessCheck.hasAccess) {
      if (accessCheck.insufficientRole) {
        return res.status(403).json({ error: 'Admin access required to run test webhook' });
      }
      return res.status(403).json({ error: 'Access denied to this organization' });
    }

    logInfo('GOHIGHLEVEL', `🧪 Test webhook requested by user ${req.user.id} for org ${organization_id.substring(0, 8)}...`);

    // Import the service and run test
    const { GoHighLevelWebhookService } = await import('../services/GoHighLevelWebhookService.js');
    
    const result = await GoHighLevelWebhookService.testWebhookDelivery(organization_id, test_data);

    if (result.success) {
      logInfo('GOHIGHLEVEL', `✅ Test webhook succeeded for org ${organization_id.substring(0, 8)}...`);
      return res.json({
        success: true,
        message: 'Test webhook delivered successfully',
        httpStatus: result.httpStatus,
        fieldsPopulated: result.fieldsPopulated,
        totalFields: result.totalFields,
        logId: result.logId
      });
    } else {
      logInfo('GOHIGHLEVEL', `❌ Test webhook failed for org ${organization_id.substring(0, 8)}...: ${result.errorMessage || result.reason}`);
      return res.json({
        success: false,
        message: result.errorMessage || result.message || 'Webhook delivery failed',
        reason: result.reason,
        httpStatus: result.httpStatus
      });
    }

  } catch (error) {
    logError('GOHIGHLEVEL', `Test webhook error: ${error.message}`);
    return res.status(500).json({ 
      success: false,
      error: 'Internal server error',
      details: error.message
    });
  }
});

/**
 * POST /api/v1/integrations/gohighlevel/test-with-lead
 * Send a test webhook using actual lead data from the database
 * 
 * Request body:
 * - organization_id: string (required)
 * - lead_id: string (required) - UUID of lead to use for test
 * - ai_summary: string (optional) - Custom AI summary to send
 */
router.post('/test-with-lead', async (req, res) => {
  try {
    // User is already authenticated by authenticateToken middleware
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized: User not authenticated' });
    }

    const { organization_id, lead_id, ai_summary } = req.body;

    if (!organization_id || !lead_id) {
      return res.status(400).json({ error: 'organization_id and lead_id are required' });
    }

    // Verify user has admin access to this organization
    const accessCheck = await verifyOrganizationAccess(req.user, organization_id, true);
    if (!accessCheck.hasAccess) {
      if (accessCheck.insufficientRole) {
        return res.status(403).json({ error: 'Admin access required to run test webhook' });
      }
      return res.status(403).json({ error: 'Access denied to this organization' });
    }

    logInfo('GOHIGHLEVEL', `🧪 Test webhook with lead ${lead_id} requested by user ${req.user.id}`);

    // Fetch actual lead data
    const { data: leadData, error: leadError } = await supabaseServiceRole
      .from('leads')
      .select('first_name, last_name, phone_number, email_address, property_address, city, state, postal_code, credit_score, ssn')
      .eq('id', lead_id)
      .eq('organization_id', organization_id)
      .single();

    if (leadError || !leadData) {
      return res.status(404).json({ 
        error: 'Lead not found',
        details: leadError?.message 
      });
    }

    // Import the service and send webhook
    const { GoHighLevelWebhookService } = await import('../services/GoHighLevelWebhookService.js');
    
    const testSummary = ai_summary || `TEST WEBHOOK with real lead data - Lead ID: ${lead_id} - Timestamp: ${new Date().toISOString()}`;
    
    const result = await GoHighLevelWebhookService.sendTransferWebhook({
      organizationId: organization_id,
      leadData: leadData,
      phoneNumber: leadData.phone_number,
      aiSummary: testSummary,
      callId: null,
      ultravoxCallId: 'test-lead-' + Date.now()
    });

    if (result.success) {
      logInfo('GOHIGHLEVEL', `✅ Test webhook with lead succeeded`);
      return res.json({
        success: true,
        message: 'Test webhook with real lead data delivered successfully',
        httpStatus: result.httpStatus,
        fieldsPopulated: result.fieldsPopulated,
        totalFields: result.totalFields,
        logId: result.logId,
        leadUsed: {
          id: lead_id,
          name: `${leadData.first_name || ''} ${leadData.last_name || ''}`.trim() || '[no name]',
          hasPhone: !!leadData.phone_number,
          hasEmail: !!leadData.email_address
        }
      });
    } else {
      return res.json({
        success: false,
        message: result.errorMessage || result.message || 'Webhook delivery failed',
        reason: result.reason,
        httpStatus: result.httpStatus
      });
    }

  } catch (error) {
    logError('GOHIGHLEVEL', `Test webhook with lead error: ${error.message}`);
    return res.status(500).json({ 
      success: false,
      error: 'Internal server error',
      details: error.message
    });
  }
});

export default router;
