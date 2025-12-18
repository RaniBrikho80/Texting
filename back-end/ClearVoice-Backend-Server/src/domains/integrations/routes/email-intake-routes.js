/**
 * Email Intake Configuration Routes
 * 
 * API endpoints for managing email intake configurations for AI Receptionists.
 * Includes end-user CRUD and prompt engineer review workflows.
 */

import express from 'express';
import { authenticateToken, requireSystemRole, validateOrganizationContext } from '../../../shared/middleware/auth.js';

// Middleware to require lojiq internal roles (prompt engineers, master admins, etc.)
const requireLojiqInternal = requireSystemRole(['master_admin', 'lojiq_internal', 'prompt_engineer']);
import EmailIntakeService from '../services/EmailIntakeService.js';
import { logInfo, logError } from '../../../../logger.js';

const router = express.Router();

// ==========================================
// END-USER ROUTES (Organization Members)
// ==========================================

/**
 * GET /api/v1/email-intake/receptionist/:receptionistConfigId
 * Get email intake config for a specific receptionist
 * Uses validateOrganizationContext to verify user belongs to the organization
 */
router.get('/receptionist/:receptionistConfigId', authenticateToken, validateOrganizationContext(), async (req, res) => {
    try {
        const { receptionistConfigId } = req.params;
        const organizationId = req.organizationContext.organizationId;

        const config = await EmailIntakeService.getConfigForReceptionist(
            receptionistConfigId,
            organizationId
        );

        res.json({ success: true, config });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error fetching config:', error);
        res.status(500).json({ error: 'Failed to fetch email intake configuration' });
    }
});

/**
 * POST /api/v1/email-intake/receptionist/:receptionistConfigId
 * Create a new email intake config for a receptionist
 * Uses validateOrganizationContext to verify user belongs to the organization
 */
router.post('/receptionist/:receptionistConfigId', authenticateToken, validateOrganizationContext(), async (req, res) => {
    try {
        const { receptionistConfigId } = req.params;
        const { recipientEmail } = req.body;
        const organizationId = req.organizationContext.organizationId;
        const userId = req.user.id;

        if (!recipientEmail) {
            return res.status(400).json({ error: 'Recipient email is required' });
        }

        const config = await EmailIntakeService.createConfig(
            receptionistConfigId,
            organizationId,
            recipientEmail,
            userId
        );

        res.status(201).json({ success: true, config });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error creating config:', error);
        
        if (error.code === '23505') { // Unique constraint violation
            return res.status(409).json({ error: 'Email intake config already exists for this receptionist' });
        }
        
        res.status(500).json({ error: 'Failed to create email intake configuration' });
    }
});

/**
 * PATCH /api/v1/email-intake/:configId/email-settings
 * Update email settings (recipient, subject template, CC)
 * Verifies config belongs to user's organization
 */
router.patch('/:configId/email-settings', authenticateToken, validateOrganizationContext(), async (req, res) => {
    try {
        const { configId } = req.params;
        const organizationId = req.organizationContext.organizationId;
        const { recipientEmail, emailSubjectTemplate, ccEmails } = req.body;

        // Verify config belongs to user's org
        const access = await EmailIntakeService.verifyConfigAccess(configId, organizationId);
        if (!access.valid) {
            return res.status(403).json({ error: 'Access denied to this configuration' });
        }

        const config = await EmailIntakeService.updateConfigEmail(
            configId,
            recipientEmail,
            emailSubjectTemplate,
            ccEmails
        );

        res.json({ success: true, config });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error updating email settings:', error);
        res.status(500).json({ error: 'Failed to update email settings' });
    }
});

/**
 * GET /api/v1/email-intake/:configId/versions
 * Get all versions for a config
 * Verifies config belongs to user's organization
 */
router.get('/:configId/versions', authenticateToken, validateOrganizationContext(), async (req, res) => {
    try {
        const { configId } = req.params;
        const organizationId = req.organizationContext.organizationId;

        // Verify config belongs to user's org
        const access = await EmailIntakeService.verifyConfigAccess(configId, organizationId);
        if (!access.valid) {
            return res.status(403).json({ error: 'Access denied to this configuration' });
        }

        const versions = await EmailIntakeService.getVersionsForConfig(configId);
        res.json({ success: true, versions });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error fetching versions:', error);
        res.status(500).json({ error: 'Failed to fetch versions' });
    }
});

/**
 * GET /api/v1/email-intake/:configId/draft
 * Get or create draft version for editing
 * Verifies config belongs to user's organization
 */
router.get('/:configId/draft', authenticateToken, validateOrganizationContext(), async (req, res) => {
    try {
        const { configId } = req.params;
        const userId = req.user.id;
        const organizationId = req.organizationContext.organizationId;

        // Verify config belongs to user's org
        const access = await EmailIntakeService.verifyConfigAccess(configId, organizationId);
        if (!access.valid) {
            return res.status(403).json({ error: 'Access denied to this configuration' });
        }

        const draft = await EmailIntakeService.getOrCreateDraftVersion(configId, userId);
        res.json({ success: true, draft });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error getting draft:', error);
        res.status(500).json({ error: 'Failed to get or create draft' });
    }
});

/**
 * PATCH /api/v1/email-intake/version/:versionId/questions
 * Update questions in a draft version
 * Verifies version belongs to user's organization
 */
router.patch('/version/:versionId/questions', authenticateToken, validateOrganizationContext(), async (req, res) => {
    try {
        const { versionId } = req.params;
        const { questions } = req.body;
        const organizationId = req.organizationContext.organizationId;

        // Verify version belongs to user's org
        const access = await EmailIntakeService.verifyVersionAccess(versionId, organizationId);
        if (!access.valid) {
            return res.status(403).json({ error: 'Access denied to this version' });
        }

        if (!questions || !Array.isArray(questions)) {
            return res.status(400).json({ error: 'Questions array is required' });
        }

        const version = await EmailIntakeService.updateDraftQuestions(versionId, questions);
        res.json({ success: true, version });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error updating questions:', error);
        
        if (error.message && error.message.includes('Question')) {
            return res.status(400).json({ error: error.message });
        }
        
        res.status(500).json({ error: 'Failed to update questions' });
    }
});

/**
 * POST /api/v1/email-intake/version/:versionId/submit
 * Submit a draft version for prompt engineer review
 * Verifies version belongs to user's organization
 */
router.post('/version/:versionId/submit', authenticateToken, validateOrganizationContext(), async (req, res) => {
    try {
        const { versionId } = req.params;
        const { submissionNotes } = req.body;
        const userId = req.user.id;
        const organizationId = req.organizationContext.organizationId;

        // Verify version belongs to user's org
        const access = await EmailIntakeService.verifyVersionAccess(versionId, organizationId);
        if (!access.valid) {
            return res.status(403).json({ error: 'Access denied to this version' });
        }

        const version = await EmailIntakeService.submitForReview(
            versionId,
            submissionNotes || '',
            userId
        );

        res.json({ 
            success: true, 
            version,
            message: 'Submitted for prompt engineer review. You will be notified when approved.'
        });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error submitting for review:', error);
        res.status(500).json({ error: 'Failed to submit for review' });
    }
});

/**
 * GET /api/v1/email-intake/version/:versionId/default-snippet
 * Generate a default prompt snippet preview (before approval)
 * Verifies version belongs to user's organization
 */
router.get('/version/:versionId/default-snippet', authenticateToken, validateOrganizationContext(), async (req, res) => {
    try {
        const { versionId } = req.params;
        const { businessName } = req.query;
        const organizationId = req.organizationContext.organizationId;

        // Verify version belongs to user's org
        const access = await EmailIntakeService.verifyVersionAccess(versionId, organizationId);
        if (!access.valid) {
            return res.status(403).json({ error: 'Access denied to this version' });
        }

        // Get the version's questions
        const { data: version, error } = await require('@supabase/supabase-js')
            .createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
            .from('email_intake_config_versions')
            .select('questions_json')
            .eq('id', versionId)
            .single();

        if (error || !version) {
            return res.status(404).json({ error: 'Version not found' });
        }

        const snippet = EmailIntakeService.generateDefaultPromptSnippet(
            version.questions_json,
            businessName || 'our company'
        );

        res.json({ success: true, snippet });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error generating snippet:', error);
        res.status(500).json({ error: 'Failed to generate prompt snippet' });
    }
});

// ==========================================
// PROMPT ENGINEER ROUTES (Lojiq Internal)
// ==========================================

/**
 * GET /api/v1/email-intake/admin/pending-reviews
 * Get all versions pending prompt engineer review
 */
router.get('/admin/pending-reviews', authenticateToken, requireLojiqInternal, async (req, res) => {
    try {
        const pending = await EmailIntakeService.getPendingReviews();
        res.json({ success: true, pending });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error fetching pending reviews:', error);
        res.status(500).json({ error: 'Failed to fetch pending reviews' });
    }
});

/**
 * POST /api/v1/email-intake/admin/version/:versionId/approve
 * Approve a version with custom prompt snippet
 */
router.post('/admin/version/:versionId/approve', authenticateToken, requireLojiqInternal, async (req, res) => {
    try {
        const { versionId } = req.params;
        const { promptSnippet, reviewNotes } = req.body;
        const reviewerId = req.user.id;

        if (!promptSnippet) {
            return res.status(400).json({ error: 'Prompt snippet is required for approval' });
        }

        const version = await EmailIntakeService.approveVersion(
            versionId,
            promptSnippet,
            reviewNotes || '',
            reviewerId
        );

        logInfo('EmailIntakeRoutes', `Version ${versionId} approved by ${reviewerId}`);
        res.json({ success: true, version, message: 'Version approved and activated' });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error approving version:', error);
        res.status(500).json({ error: 'Failed to approve version' });
    }
});

/**
 * POST /api/v1/email-intake/admin/version/:versionId/reject
 * Reject a version with feedback
 */
router.post('/admin/version/:versionId/reject', authenticateToken, requireLojiqInternal, async (req, res) => {
    try {
        const { versionId } = req.params;
        const { reviewNotes } = req.body;
        const reviewerId = req.user.id;

        if (!reviewNotes) {
            return res.status(400).json({ error: 'Review notes are required when rejecting' });
        }

        const version = await EmailIntakeService.rejectVersion(
            versionId,
            reviewNotes,
            reviewerId
        );

        logInfo('EmailIntakeRoutes', `Version ${versionId} rejected by ${reviewerId}`);
        res.json({ success: true, version, message: 'Version rejected with feedback' });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error rejecting version:', error);
        res.status(500).json({ error: 'Failed to reject version' });
    }
});

/**
 * PATCH /api/v1/email-intake/admin/version/:versionId/snippet
 * Update prompt snippet on an existing version (prompt engineer edit)
 */
router.patch('/admin/version/:versionId/snippet', authenticateToken, requireLojiqInternal, async (req, res) => {
    try {
        const { versionId } = req.params;
        const { promptSnippet } = req.body;
        const reviewerId = req.user.id;

        if (!promptSnippet) {
            return res.status(400).json({ error: 'Prompt snippet is required' });
        }

        const version = await EmailIntakeService.updatePromptSnippet(
            versionId,
            promptSnippet,
            reviewerId
        );

        res.json({ success: true, version });
    } catch (error) {
        logError('EmailIntakeRoutes', 'Error updating snippet:', error);
        res.status(500).json({ error: 'Failed to update prompt snippet' });
    }
});

export default router;
