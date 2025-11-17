import { PortalCRMService } from '../services/PortalCRMService.js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

const crmService = new PortalCRMService();

export class PortalCRMController {
  /**
   * Get all clients
   */
  async getClients(req, res) {
    try {
      logDebug('PortalCRMController', `GET /clients - User: ${req.user?.id}, OrgID: ${req.user?.organizationId || req.user?.organization_id}`);
      
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      // Support both camelCase and snake_case
      const organizationId = req.user.organizationId || req.user.organization_id;
      
      if (!organizationId) {
        return res.status(401).json({
          success: false,
          error: 'Organization required',
          message: 'No organization found for user'
        });
      }
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      const filters = {
        status: req.query.status,
        priority: req.query.priority,
        action_owner: req.query.action_owner,
        revenue_status: req.query.revenue_status,
        search: req.query.search,
        sort_by: req.query.sort_by,
        sort_order: req.query.sort_order
      };

      const clients = await crmService.getClients(organizationId, filters, userToken);

      return res.status(200).json({
        success: true,
        data: clients,
        count: clients.length
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting clients: ${error.message}`);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch clients',
        message: error.message
      });
    }
  }

  /**
   * Get a single client by ID
   */
  async getClientById(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      const { id } = req.params;
      const organizationId = req.user.organizationId || req.user.organization_id;
      
      if (!organizationId) {
        return res.status(401).json({
          success: false,
          error: 'Organization required',
          message: 'No organization found for user'
        });
      }
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];

      const client = await crmService.getClientById(id, organizationId, userToken);

      return res.status(200).json({
        success: true,
        data: client
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting client: ${error.message}`);
      const statusCode = error.message.includes('not found') ? 404 : 500;
      return res.status(statusCode).json({
        success: false,
        error: 'Failed to fetch client',
        message: error.message
      });
    }
  }

  /**
   * Create a new client
   */
  async createClient(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      const organizationId = req.user.organizationId || req.user.organization_id;
      
      if (!organizationId) {
        return res.status(401).json({
          success: false,
          error: 'Organization required',
          message: 'No organization found for user'
        });
      }
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      const clientData = req.body;

      const newClient = await crmService.createClient(clientData, organizationId, userToken);

      return res.status(201).json({
        success: true,
        data: newClient,
        message: 'Client created successfully'
      });
    } catch (error) {
      logError('PortalCRMController', `Error creating client: ${error.message}`);
      const statusCode = error.message.includes('required') ? 400 : 500;
      return res.status(statusCode).json({
        success: false,
        error: 'Failed to create client',
        message: error.message
      });
    }
  }

  /**
   * Update a client
   */
  async updateClient(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      const { id } = req.params;
      const organizationId = req.user.organizationId || req.user.organization_id;
      
      if (!organizationId) {
        return res.status(401).json({
          success: false,
          error: 'Organization required',
          message: 'No organization found for user'
        });
      }
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      const updates = req.body;

      const updatedClient = await crmService.updateClient(id, updates, organizationId, userToken);

      return res.status(200).json({
        success: true,
        data: updatedClient,
        message: 'Client updated successfully'
      });
    } catch (error) {
      logError('PortalCRMController', `Error updating client: ${error.message}`);
      const statusCode = error.message.includes('not found') || error.message.includes('denied') ? 404 : 500;
      return res.status(statusCode).json({
        success: false,
        error: 'Failed to update client',
        message: error.message
      });
    }
  }

  /**
   * Delete a client
   */
  async deleteClient(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      const { id } = req.params;
      const organizationId = req.user.organizationId || req.user.organization_id;
      
      if (!organizationId) {
        return res.status(401).json({
          success: false,
          error: 'Organization required',
          message: 'No organization found for user'
        });
      }
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];

      const deletedClient = await crmService.deleteClient(id, organizationId, userToken);

      return res.status(200).json({
        success: true,
        data: deletedClient,
        message: 'Client deleted successfully'
      });
    } catch (error) {
      logError('PortalCRMController', `Error deleting client: ${error.message}`);
      const statusCode = error.message.includes('not found') || error.message.includes('denied') ? 404 : 500;
      return res.status(statusCode).json({
        success: false,
        error: 'Failed to delete client',
        message: error.message
      });
    }
  }

  /**
   * Get CRM metrics
   */
  async getMetrics(req, res) {
    try {
      logDebug('PortalCRMController', `GET /metrics - User: ${req.user?.id}`);
      
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      const organizationId = req.user.organizationId || req.user.organization_id;
      
      if (!organizationId) {
        return res.status(401).json({
          success: false,
          error: 'Organization required',
          message: 'No organization found for user'
        });
      }
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      const metrics = await crmService.getCRMMetrics(organizationId, userToken);

      return res.status(200).json({
        success: true,
        data: metrics
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting metrics: ${error.message}`);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch metrics',
        message: error.message
      });
    }
  }

  /**
   * Get filter options
   */
  async getFilterOptions(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      const organizationId = req.user.organizationId || req.user.organization_id;
      
      if (!organizationId) {
        return res.status(401).json({
          success: false,
          error: 'Organization required',
          message: 'No organization found for user'
        });
      }
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      const options = await crmService.getFilterOptions(organizationId, userToken);

      return res.status(200).json({
        success: true,
        data: options
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting filter options: ${error.message}`);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch filter options',
        message: error.message
      });
    }
  }
}

export default PortalCRMController;
