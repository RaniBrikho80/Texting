import express from 'express';
import { PortalCRMController } from '../controllers/PortalCRMController.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { logInfo, logDebug } from '../../../shared/logger.js';

const router = express.Router();
const crmController = new PortalCRMController();

// ============================================================================
// PORTAL CRM ROUTES (for Client Success Portal)
// All routes require authentication
// ============================================================================

/**
 * GET /api/v1/portal/crm/clients
 * Get all clients for the authenticated user's organization
 * Query params: status, priority, action_owner, revenue_status, search, sort_by, sort_order
 */
router.get('/clients', authenticateToken, async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /clients - User: ${req.user?.id}, Org: ${req.user?.organizationId}`);
  await crmController.getClients(req, res);
});

/**
 * GET /api/v1/portal/crm/clients/:id
 * Get a single client by ID
 */
router.get('/clients/:id', authenticateToken, async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /clients/${req.params.id} - User: ${req.user?.id}`);
  await crmController.getClientById(req, res);
});

/**
 * POST /api/v1/portal/crm/clients
 * Create a new client
 */
router.post('/clients', authenticateToken, async (req, res) => {
  logDebug('PortalCRMRoutes', `POST /clients - User: ${req.user?.id}`);
  await crmController.createClient(req, res);
});

/**
 * PUT /api/v1/portal/crm/clients/:id
 * Update a client
 */
router.put('/clients/:id', authenticateToken, async (req, res) => {
  logDebug('PortalCRMRoutes', `PUT /clients/${req.params.id} - User: ${req.user?.id}`);
  await crmController.updateClient(req, res);
});

/**
 * PATCH /api/v1/portal/crm/clients/:id
 * Partial update of a client (same as PUT for this implementation)
 */
router.patch('/clients/:id', authenticateToken, async (req, res) => {
  logDebug('PortalCRMRoutes', `PATCH /clients/${req.params.id} - User: ${req.user?.id}`);
  await crmController.updateClient(req, res);
});

/**
 * DELETE /api/v1/portal/crm/clients/:id
 * Delete a client
 */
router.delete('/clients/:id', authenticateToken, async (req, res) => {
  logDebug('PortalCRMRoutes', `DELETE /clients/${req.params.id} - User: ${req.user?.id}`);
  await crmController.deleteClient(req, res);
});

/**
 * GET /api/v1/portal/crm/metrics
 * Get CRM summary metrics
 */
router.get('/metrics', authenticateToken, async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /metrics - User: ${req.user?.id}`);
  await crmController.getMetrics(req, res);
});

/**
 * GET /api/v1/portal/crm/filter-options
 * Get available filter options (statuses, priorities, action owners, revenue statuses)
 */
router.get('/filter-options', authenticateToken, async (req, res) => {
  logDebug('PortalCRMRoutes', `GET /filter-options - User: ${req.user?.id}`);
  await crmController.getFilterOptions(req, res);
});

export default router;
