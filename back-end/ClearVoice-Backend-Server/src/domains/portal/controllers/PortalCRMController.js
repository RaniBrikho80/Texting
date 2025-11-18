import { PortalCRMService } from '../services/PortalCRMService.js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

const crmService = new PortalCRMService();

export class PortalCRMController {
  /**
   * Get all clients (internal Lojiq CRM - no organization context needed)
   */
  async getClients(req, res) {
    try {
      logDebug('PortalCRMController', `GET /clients - User: ${req.user?.id}`);
      
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }
      
      const filters = {
        status: req.query.status,
        priority: req.query.priority,
        action_owner: req.query.action_owner,
        revenue_status: req.query.revenue_status,
        search: req.query.search,
        sort_by: req.query.sort_by,
        sort_order: req.query.sort_order
      };

      const clients = await crmService.getClients(filters, userToken);

      return res.status(200).json({
        success: true,
        data: clients,
        count: clients.length
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting clients: ${error.message}`);
      
      // If RLS blocks access, return 403
      if (error.message?.includes('row-level security') || error.message?.includes('permission denied')) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to access the CRM'
        });
      }
      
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
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }

      const client = await crmService.getClientById(id, userToken);

      return res.status(200).json({
        success: true,
        data: client
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting client: ${error.message}`);
      
      if (error.message?.includes('row-level security') || error.message?.includes('permission denied')) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to access the CRM'
        });
      }
      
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
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }
      
      const clientData = req.body;

      const newClient = await crmService.createClient(clientData, userToken);

      return res.status(201).json({
        success: true,
        data: newClient,
        message: 'Client created successfully'
      });
    } catch (error) {
      logError('PortalCRMController', `Error creating client: ${error.message}`);
      
      if (error.message?.includes('row-level security') || error.message?.includes('permission denied')) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to access the CRM'
        });
      }
      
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
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }
      
      const updates = req.body;
      const userId = req.user.id;
      const userEmail = req.user.email;

      const updatedClient = await crmService.updateClient(id, updates, userToken, userId, userEmail);

      return res.status(200).json({
        success: true,
        data: updatedClient,
        message: 'Client updated successfully'
      });
    } catch (error) {
      logError('PortalCRMController', `Error updating client: ${error.message}`);
      
      if (error.message?.includes('row-level security') || error.message?.includes('permission denied')) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to access the CRM'
        });
      }
      
      const statusCode = error.message.includes('not found') || error.message.includes('denied') ? 404 : 500;
      return res.status(statusCode).json({
        success: false,
        error: 'Failed to update client',
        message: error.message
      });
    }
  }

  /**
   * Get audit log for a client
   */
  async getAuditLog(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      const { id } = req.params;
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }

      const auditLog = await crmService.getAuditLog(id, userToken);

      return res.status(200).json({
        success: true,
        data: auditLog,
        count: auditLog.length
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting audit log: ${error.message}`);
      
      if (error.message?.includes('row-level security') || error.message?.includes('permission denied')) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to access the CRM'
        });
      }
      
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch audit log',
        message: error.message
      });
    }
  }

  /**
   * Get all organizations (for linking dropdown)
   */
  async getAllOrganizations(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }

      const { search } = req.query;
      const organizations = await crmService.getAllOrganizations(userToken, search);

      return res.status(200).json({
        success: true,
        data: organizations,
        count: organizations.length
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting organizations: ${error.message}`);
      
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch organizations',
        message: error.message
      });
    }
  }

  /**
   * Get organization details
   */
  async getOrganizationDetails(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'User not authenticated'
        });
      }

      const { organizationId } = req.params;
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }

      const organization = await crmService.getOrganizationDetails(organizationId, userToken);

      return res.status(200).json({
        success: true,
        data: organization
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting organization details: ${error.message}`);
      
      const statusCode = error.message.includes('not found') ? 404 : 500;
      return res.status(statusCode).json({
        success: false,
        error: 'Failed to fetch organization details',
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
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }

      const deletedClient = await crmService.deleteClient(id, userToken);

      return res.status(200).json({
        success: true,
        data: deletedClient,
        message: 'Client deleted successfully'
      });
    } catch (error) {
      logError('PortalCRMController', `Error deleting client: ${error.message}`);
      
      if (error.message?.includes('row-level security') || error.message?.includes('permission denied')) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to access the CRM'
        });
      }
      
      const statusCode = error.message.includes('not found') || error.message?.includes('denied') ? 404 : 500;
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
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }
      
      const metrics = await crmService.getCRMMetrics(userToken);

      return res.status(200).json({
        success: true,
        data: metrics
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting metrics: ${error.message}`);
      
      if (error.message?.includes('row-level security') || error.message?.includes('permission denied')) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to access the CRM'
        });
      }
      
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
      
      const authHeader = req.headers.authorization;
      const userToken = authHeader && authHeader.split(' ')[1];
      
      if (!userToken) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
          message: 'No authorization token found'
        });
      }
      
      const options = await crmService.getFilterOptions(userToken);

      return res.status(200).json({
        success: true,
        data: options
      });
    } catch (error) {
      logError('PortalCRMController', `Error getting filter options: ${error.message}`);
      
      if (error.message?.includes('row-level security') || error.message?.includes('permission denied')) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
          message: 'You do not have permission to access the CRM'
        });
      }
      
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch filter options',
        message: error.message
      });
    }
  }
}

export default PortalCRMController;
