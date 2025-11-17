import { PortalCommunicationsService } from '../services/PortalCommunicationsService.js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

const communicationsService = new PortalCommunicationsService();

export class PortalCommunicationsController {
  async getCommunications(req, res) {
    try {
      logDebug('PortalCommunicationsController', `GET /communications - Client: ${req.params.clientId}`);
      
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

      const { clientId } = req.params;
      
      const communications = await communicationsService.getClientCommunications(
        clientId,
        userToken
      );

      return res.status(200).json({
        success: true,
        data: communications,
        count: communications.length
      });
    } catch (error) {
      logError('PortalCommunicationsController', `Error getting communications: ${error.message}`);
      
      if (error.message?.includes('not found') || error.message?.includes('access denied')) {
        return res.status(404).json({
          success: false,
          error: 'Client not found',
          message: error.message
        });
      }
      
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch communications',
        message: error.message
      });
    }
  }

  async sendSMS(req, res) {
    try {
      logDebug('PortalCommunicationsController', `POST /sms - Client: ${req.params.clientId}`);
      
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

      const { clientId } = req.params;
      const { message } = req.body;

      if (!message || !message.trim()) {
        return res.status(400).json({
          success: false,
          error: 'Validation error',
          message: 'Message is required'
        });
      }

      const result = await communicationsService.sendSMS(
        clientId,
        message.trim(),
        userToken
      );

      return res.status(200).json({
        success: true,
        data: result,
        message: 'SMS sent successfully'
      });
    } catch (error) {
      logError('PortalCommunicationsController', `Error sending SMS: ${error.message}`);
      
      if (error.message?.includes('not found') || error.message?.includes('access denied')) {
        return res.status(404).json({
          success: false,
          error: 'Client not found',
          message: error.message
        });
      }

      if (error.message?.includes('does not have')) {
        return res.status(400).json({
          success: false,
          error: 'Configuration error',
          message: error.message
        });
      }
      
      return res.status(500).json({
        success: false,
        error: 'Failed to send SMS',
        message: error.message
      });
    }
  }

  async initiateCall(req, res) {
    try {
      logDebug('PortalCommunicationsController', `POST /call - Client: ${req.params.clientId}`);
      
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

      const { clientId } = req.params;
      const { scriptType } = req.body;

      if (!scriptType) {
        return res.status(400).json({
          success: false,
          error: 'Validation error',
          message: 'Script type is required'
        });
      }

      const result = await communicationsService.initiateAICall(
        clientId,
        scriptType,
        userToken
      );

      return res.status(200).json({
        success: true,
        data: result,
        message: 'Call initiated successfully'
      });
    } catch (error) {
      logError('PortalCommunicationsController', `Error initiating call: ${error.message}`);
      
      if (error.message?.includes('not found') || error.message?.includes('access denied')) {
        return res.status(404).json({
          success: false,
          error: 'Client not found',
          message: error.message
        });
      }

      if (error.message?.includes('does not have')) {
        return res.status(400).json({
          success: false,
          error: 'Configuration error',
          message: error.message
        });
      }
      
      return res.status(500).json({
        success: false,
        error: 'Failed to initiate call',
        message: error.message
      });
    }
  }
}

export default PortalCommunicationsController;
