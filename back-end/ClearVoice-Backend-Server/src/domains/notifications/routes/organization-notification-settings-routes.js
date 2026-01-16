import express from 'express';
import { organizationNotificationSettingsService } from '../services/OrganizationNotificationSettingsService.js';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import { logInfo, logError } from '../../../shared/logger.js';

const router = express.Router();

router.get('/alert-types', authenticateToken, async (req, res) => {
    try {
        const alertTypes = organizationNotificationSettingsService.getAlertTypes();
        res.json({ success: true, alertTypes });
    } catch (error) {
        logError('OrgNotificationSettingsRoutes', 'Error fetching alert types', { error: error.message });
        res.status(500).json({ success: false, error: 'Failed to fetch alert types' });
    }
});

router.get('/settings', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id || req.query.organizationId || req.headers['x-organization-id'];
        
        if (!organizationId) {
            return res.status(400).json({ success: false, error: 'Organization ID is required' });
        }

        const result = await organizationNotificationSettingsService.getSettings(organizationId);
        res.json(result);
    } catch (error) {
        logError('OrgNotificationSettingsRoutes', 'Error fetching settings', { error: error.message });
        res.status(500).json({ success: false, error: 'Failed to fetch notification settings' });
    }
});

router.put('/settings/:alertType', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id || req.body.organizationId || req.headers['x-organization-id'];
        const { alertType } = req.params;
        const userId = req.user?.id;
        
        if (!organizationId) {
            return res.status(400).json({ success: false, error: 'Organization ID is required' });
        }

        const updates = {
            isEnabled: req.body.isEnabled,
            deliveryMethod: req.body.deliveryMethod,
            thresholdValue: req.body.thresholdValue,
            thresholdUnit: req.body.thresholdUnit,
            customMessage: req.body.customMessage,
            cooldownMinutes: req.body.cooldownMinutes
        };

        const result = await organizationNotificationSettingsService.updateSetting(organizationId, alertType, updates, userId);
        res.json(result);
    } catch (error) {
        logError('OrgNotificationSettingsRoutes', 'Error updating setting', { error: error.message });
        res.status(500).json({ success: false, error: 'Failed to update notification setting' });
    }
});

router.post('/settings/initialize', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id || req.body.organizationId || req.headers['x-organization-id'];
        const userId = req.user?.id;
        
        if (!organizationId) {
            return res.status(400).json({ success: false, error: 'Organization ID is required' });
        }

        const result = await organizationNotificationSettingsService.initializeSettingsForOrganization(organizationId, userId);
        res.json(result);
    } catch (error) {
        logError('OrgNotificationSettingsRoutes', 'Error initializing settings', { error: error.message });
        res.status(500).json({ success: false, error: 'Failed to initialize notification settings' });
    }
});

router.get('/settings/:settingId/recipients', authenticateToken, async (req, res) => {
    try {
        const { settingId } = req.params;
        const organizationId = req.user?.organization_id || req.query.organizationId || req.headers['x-organization-id'];

        if (!settingId) {
            return res.status(400).json({ success: false, error: 'Setting ID is required' });
        }

        const result = await organizationNotificationSettingsService.getRecipientsWithDetails(settingId, organizationId);
        res.json(result);
    } catch (error) {
        logError('OrgNotificationSettingsRoutes', 'Error fetching recipients', { error: error.message });
        res.status(500).json({ success: false, error: 'Failed to fetch recipients' });
    }
});

router.post('/settings/:settingId/recipients', authenticateToken, async (req, res) => {
    try {
        const { settingId } = req.params;
        const { recipientType, recipientId } = req.body;
        const userId = req.user?.id;

        if (!settingId) {
            return res.status(400).json({ success: false, error: 'Setting ID is required' });
        }

        if (!recipientType || !recipientId) {
            return res.status(400).json({ success: false, error: 'Recipient type and ID are required' });
        }

        if (!['user', 'role'].includes(recipientType)) {
            return res.status(400).json({ success: false, error: 'Recipient type must be "user" or "role"' });
        }

        const result = await organizationNotificationSettingsService.addRecipient(settingId, recipientType, recipientId, userId);
        res.json(result);
    } catch (error) {
        logError('OrgNotificationSettingsRoutes', 'Error adding recipient', { error: error.message });
        
        if (error.message.includes('already assigned')) {
            return res.status(409).json({ success: false, error: error.message });
        }
        
        res.status(500).json({ success: false, error: 'Failed to add recipient' });
    }
});

router.delete('/recipients/:recipientId', authenticateToken, async (req, res) => {
    try {
        const { recipientId } = req.params;

        if (!recipientId) {
            return res.status(400).json({ success: false, error: 'Recipient ID is required' });
        }

        const result = await organizationNotificationSettingsService.removeRecipient(recipientId);
        res.json(result);
    } catch (error) {
        logError('OrgNotificationSettingsRoutes', 'Error removing recipient', { error: error.message });
        res.status(500).json({ success: false, error: 'Failed to remove recipient' });
    }
});

router.get('/users-and-roles', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id || req.query.organizationId || req.headers['x-organization-id'];
        
        if (!organizationId) {
            return res.status(400).json({ success: false, error: 'Organization ID is required' });
        }

        const result = await organizationNotificationSettingsService.getOrganizationUsersAndRoles(organizationId);
        res.json(result);
    } catch (error) {
        logError('OrgNotificationSettingsRoutes', 'Error fetching users and roles', { error: error.message });
        res.status(500).json({ success: false, error: 'Failed to fetch users and roles' });
    }
});

export default router;
