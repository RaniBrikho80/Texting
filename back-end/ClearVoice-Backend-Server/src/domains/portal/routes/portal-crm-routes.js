import express from 'express';
import { PortalCRMController } from '../controllers/PortalCRMController.js';
import { PortalCommunicationsController } from '../controllers/PortalCommunicationsController.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requirePortalAccess } from '../middleware/portalAccessMiddleware.js';
import { logInfo, logDebug } from '../../../shared/logger.js';

const router = express.Router();
const crmController = new PortalCRMController();
const communicationsController = new PortalCommunicationsController();

// ============================================================================
// PORTAL CRM ROUTES (for Client Success Portal)
// All routes require authentication and portal access
// ============================================================================

// Apply authentication and portal access middleware to all routes
router.use(authenticateToken);
router.use(requirePortalAccess);

/**
 * GET /api/v1/portal/crm/clients
 * Get all clients for the authenticated user's organization
 * Query params: status, priority, action_owner, revenue_status, search, sort_by, sort_order
 */
router.get('/clients', async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /clients - User: ${req.user?.id}, Org: ${req.user?.organizationId}`);
  await crmController.getClients(req, res);
});

/**
 * GET /api/v1/portal/crm/clients/:id
 * Get a single client by ID
 */
router.get('/clients/:id', async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /clients/${req.params.id} - User: ${req.user?.id}`);
  await crmController.getClientById(req, res);
});

/**
 * POST /api/v1/portal/crm/clients
 * Create a new client
 */
router.post('/clients', async (req, res) => {
  logDebug('PortalCRMRoutes', `POST /clients - User: ${req.user?.id}`);
  await crmController.createClient(req, res);
});

/**
 * PUT /api/v1/portal/crm/clients/:id
 * Update a client
 */
router.put('/clients/:id', async (req, res) => {
  logDebug('PortalCRMRoutes', `PUT /clients/${req.params.id} - User: ${req.user?.id}`);
  await crmController.updateClient(req, res);
});

/**
 * PATCH /api/v1/portal/crm/clients/:id
 * Partial update of a client (same as PUT for this implementation)
 */
router.patch('/clients/:id', async (req, res) => {
  logDebug('PortalCRMRoutes', `PATCH /clients/${req.params.id} - User: ${req.user?.id}`);
  await crmController.updateClient(req, res);
});

/**
 * DELETE /api/v1/portal/crm/clients/:id
 * Delete a client
 */
router.delete('/clients/:id', async (req, res) => {
  logDebug('PortalCRMRoutes', `DELETE /clients/${req.params.id} - User: ${req.user?.id}`);
  await crmController.deleteClient(req, res);
});

/**
 * GET /api/v1/portal/crm/metrics
 * Get CRM summary metrics
 */
router.get('/metrics', async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /metrics - User: ${req.user?.id}`);
  await crmController.getMetrics(req, res);
});

/**
 * GET /api/v1/portal/crm/filter-options
 * Get available filter options (statuses, priorities, action owners, revenue statuses)
 */
router.get('/filter-options', async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /filter-options - User: ${req.user?.id}`);
  await crmController.getFilterOptions(req, res);
});

/**
 * GET /api/v1/portal/crm/clients/:id/audit
 * Get audit history for a client
 */
router.get('/clients/:id/audit', async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /clients/${req.params.id}/audit - User: ${req.user?.id}`);
  await crmController.getAuditLog(req, res);
});

/**
 * GET /api/v1/portal/crm/organizations
 * Get all organizations (for linking dropdown)
 */
router.get('/organizations', async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /organizations - User: ${req.user?.id}`);
  await crmController.getAllOrganizations(req, res);
});

/**
 * GET /api/v1/portal/crm/organizations/:organizationId
 * Get organization details
 */
router.get('/organizations/:organizationId', async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /organizations/${req.params.organizationId} - User: ${req.user?.id}`);
  await crmController.getOrganizationDetails(req, res);
});

/**
 * GET /api/v1/portal/clients/:clientId/communications
 * Get all communications (calls and SMS) for a specific client
 */
router.get('/clients/:clientId/communications', async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /clients/${req.params.clientId}/communications - User: ${req.user?.id}`);
  await communicationsController.getCommunications(req, res);
});

/**
 * POST /api/v1/portal/clients/:clientId/sms
 * Send an SMS message to a client
 */
router.post('/clients/:clientId/sms', async (req, res) => {
  logDebug('PortalCRMRoutes', `POST /clients/${req.params.clientId}/sms - User: ${req.user?.id}`);
  await communicationsController.sendSMS(req, res);
});

/**
 * POST /api/v1/portal/clients/:clientId/call
 * Initiate an AI call to a client
 */
router.post('/clients/:clientId/call', async (req, res) => {
  logDebug('PortalCRMRoutes', `POST /clients/${req.params.clientId}/call - User: ${req.user?.id}`);
  await communicationsController.initiateCall(req, res);
});

export default router;
