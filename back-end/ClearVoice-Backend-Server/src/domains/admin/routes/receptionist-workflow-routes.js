import express from 'express';
import { authenticateToken, requireSystemRole } from '../../../shared/middleware/auth.js';
import { ReceptionistWorkflowService } from '../../receptionists/services/ReceptionistWorkflowService.js';
import { ReceptionistLibraryService } from '../../receptionists/services/ReceptionistLibraryService.js';
import { logInfo, logError } from '../../../shared/logger.js';

const router = express.Router();

// Initialize services
const workflowService = new ReceptionistWorkflowService();
const libraryService = new ReceptionistLibraryService();

/**
 * @route GET /api/v1/admin/receptionist-workflow/pending-reviews
 * @desc Get all receptionists pending prompt engineer review
 * @access Protected - Requires prompt_engineer or master_admin role
 */
router.get('/pending-reviews', authenticateToken, requireSystemRole(['prompt_engineer', 'master_admin']), async (req, res) => {
    try {
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const pendingReceptionists = await workflowService.getPendingReviews(
            organizationId,
            req.user.id // Filter by assigned prompt engineer
        );

        res.json({
            success: true,
            receptionists: pendingReceptionists
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error getting pending reviews: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route POST /api/v1/admin/receptionist-workflow/:agentId/submit-review
 * @desc Submit receptionist for prompt engineer review
 * @access Protected - Requires authentication
 */
router.post('/:agentId/submit-review', authenticateToken, async (req, res) => {
    try {
        const { agentId } = req.params;
        const { organizationId } = req.body;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const result = await workflowService.submitForReview(agentId, organizationId, req.user.id);

        res.json({
            success: true,
            receptionist: result
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error submitting for review: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route POST /api/v1/admin/receptionist-workflow/:agentId/approve
 * @desc Approve receptionist prompt
 * @access Protected - Requires prompt_engineer or master_admin role
 */
router.post('/:agentId/approve', authenticateToken, requireSystemRole(['prompt_engineer', 'master_admin']), async (req, res) => {
    try {
        const { agentId } = req.params;
        const { organizationId, notes } = req.body;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const result = await workflowService.approvePrompt(agentId, organizationId, req.user.id, notes);

        res.json({
            success: true,
            receptionist: result
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error approving prompt: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route POST /api/v1/admin/receptionist-workflow/:agentId/request-changes
 * @desc Request changes to receptionist prompt
 * @access Protected - Requires prompt_engineer or master_admin role
 */
router.post('/:agentId/request-changes', authenticateToken, requireSystemRole(['prompt_engineer', 'master_admin']), async (req, res) => {
    try {
        const { agentId } = req.params;
        const { organizationId, notes } = req.body;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        if (!notes) {
            return res.status(400).json({ error: 'Notes are required when requesting changes' });
        }

        const result = await workflowService.requestChanges(agentId, organizationId, req.user.id, notes);

        res.json({
            success: true,
            receptionist: result
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error requesting changes: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route POST /api/v1/admin/receptionist-workflow/:agentId/save-to-library
 * @desc Save approved receptionist to library
 * @access Protected - Requires prompt_engineer or master_admin role
 */
router.post('/:agentId/save-to-library', authenticateToken, requireSystemRole(['prompt_engineer', 'master_admin']), async (req, res) => {
    try {
        const { agentId } = req.params;
        const { organizationId, name, description } = req.body;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const result = await workflowService.saveToLibrary(
            agentId,
            organizationId,
            req.user.id,
            { name, description }
        );

        res.json({
            success: true,
            libraryAgent: result
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error saving to library: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route GET /api/v1/admin/receptionist-workflow/:agentId/status
 * @desc Get workflow status for receptionist
 * @access Protected - Requires authentication
 */
router.get('/:agentId/status', authenticateToken, async (req, res) => {
    try {
        const { agentId } = req.params;
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const status = await workflowService.getWorkflowStatus(agentId, organizationId);

        res.json({
            success: true,
            status
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error getting workflow status: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route GET /api/v1/admin/receptionist-workflow/:agentId/audit-trail
 * @desc Get audit trail for receptionist workflow
 * @access Protected - Requires prompt_engineer or master_admin role
 */
router.get('/:agentId/audit-trail', authenticateToken, requireSystemRole(['prompt_engineer', 'master_admin']), async (req, res) => {
    try {
        const { agentId } = req.params;

        const auditTrail = await workflowService.getAuditTrail(agentId);

        res.json({
            success: true,
            auditTrail
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error getting audit trail: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * LIBRARY MANAGEMENT ROUTES
 */

/**
 * @route GET /api/v1/admin/receptionist-workflow/library
 * @desc Get all library agents for organization
 * @access Protected - Requires authentication
 */
router.get('/library', authenticateToken, async (req, res) => {
    try {
        const { organizationId, includeUnapproved } = req.query;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const libraryAgents = await libraryService.getLibraryAgents(
            organizationId,
            includeUnapproved !== 'true' // Default to approved only
        );

        res.json({
            success: true,
            libraryAgents
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error getting library agents: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route GET /api/v1/admin/receptionist-workflow/library/:libraryId
 * @desc Get single library agent by ID
 * @access Protected - Requires authentication
 */
router.get('/library/:libraryId', authenticateToken, async (req, res) => {
    try {
        const { libraryId } = req.params;
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const libraryAgent = await libraryService.getLibraryAgent(libraryId, organizationId);

        res.json({
            success: true,
            libraryAgent
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error getting library agent: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route POST /api/v1/admin/receptionist-workflow/library
 * @desc Create new library agent
 * @access Protected - Requires prompt_engineer or master_admin role
 */
router.post('/library', authenticateToken, requireSystemRole(['prompt_engineer', 'master_admin']), async (req, res) => {
    try {
        const { organizationId, ...agentData } = req.body;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const libraryAgent = await libraryService.createLibraryAgent(
            organizationId,
            req.user.id,
            agentData
        );

        res.json({
            success: true,
            libraryAgent
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error creating library agent: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route PUT /api/v1/admin/receptionist-workflow/library/:libraryId
 * @desc Update library agent
 * @access Protected - Requires prompt_engineer or master_admin role
 */
router.put('/library/:libraryId', authenticateToken, requireSystemRole(['prompt_engineer', 'master_admin']), async (req, res) => {
    try {
        const { libraryId } = req.params;
        const { organizationId, ...agentData } = req.body;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const libraryAgent = await libraryService.updateLibraryAgent(
            libraryId,
            organizationId,
            agentData
        );

        res.json({
            success: true,
            libraryAgent
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error updating library agent: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route DELETE /api/v1/admin/receptionist-workflow/library/:libraryId
 * @desc Delete library agent
 * @access Protected - Requires prompt_engineer or master_admin role
 */
router.delete('/library/:libraryId', authenticateToken, requireSystemRole(['prompt_engineer', 'master_admin']), async (req, res) => {
    try {
        const { libraryId } = req.params;
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        await libraryService.deleteLibraryAgent(libraryId, organizationId);

        res.json({
            success: true,
            message: 'Library agent deleted successfully'
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error deleting library agent: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route POST /api/v1/admin/receptionist-workflow/library/:libraryId/approve
 * @desc Approve library agent
 * @access Protected - Requires prompt_engineer or master_admin role
 */
router.post('/library/:libraryId/approve', authenticateToken, requireSystemRole(['prompt_engineer', 'master_admin']), async (req, res) => {
    try {
        const { libraryId } = req.params;
        const { organizationId, notes } = req.body;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        const libraryAgent = await libraryService.approveLibraryAgent(
            libraryId,
            organizationId,
            req.user.id,
            notes
        );

        res.json({
            success: true,
            libraryAgent
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error approving library agent: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

/**
 * @route GET /api/v1/admin/receptionist-workflow/library/search
 * @desc Search library agents
 * @access Protected - Requires authentication
 */
router.get('/library/search', authenticateToken, async (req, res) => {
    try {
        const { organizationId, q } = req.query;

        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }

        if (!q) {
            return res.status(400).json({ error: 'Search term is required' });
        }

        const results = await libraryService.searchLibraryAgents(organizationId, q);

        res.json({
            success: true,
            results
        });
    } catch (error) {
        logError('receptionist-workflow-routes', `Error searching library agents: ${error.message}`);
        res.status(500).json({ error: error.message });
    }
});

export default router;
