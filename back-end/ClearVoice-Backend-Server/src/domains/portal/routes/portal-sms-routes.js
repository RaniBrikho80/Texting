import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { PortalSmsService } from '../services/PortalSmsService.js';
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';
import { requirePortalAccess } from '../middleware/portalAccessMiddleware.js';

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// Initialize portal SMS service
const portalSmsService = new PortalSmsService();

// Apply authentication and portal access middleware to all routes
router.use(authenticateToken);
router.use(requirePortalAccess);

// Error handling utility function
const handleError = (res, error, message = 'An error occurred') => {
    console.error(`[PortalSmsRoutes] ${message}:`, error);
    
    // Determine status code based on error type
    let statusCode = 500;
    if (error.message.includes('not found') || error.message.includes('access denied')) {
        statusCode = 404;
    } else if (error.message.includes('required') || error.message.includes('Invalid')) {
        statusCode = 400;
    } else if (error.message.includes('User not associated')) {
        statusCode = 403;
    }
    
    return res.status(statusCode).json({
        success: false,
        error: message,
        message: error.message || error,
        code: error.code || 'UNKNOWN_ERROR'
    });
};

// ============================================================================
// PORTAL SMS ROUTES
// ============================================================================

/**
 * GET /api/v1/portal/leads/:leadId/sms
 * Get SMS conversation history for a lead
 * Requires authentication and portal_leads:read permission
 */
router.get('/leads/:leadId/sms', authenticateToken, requirePermission('portal_leads:read'), async (req, res) => {
    try {
        // Validate authentication
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'User not authenticated'
            });
        }

        const leadId = req.params.leadId;

        // Validate leadId format (should be UUID)
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(leadId)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid lead ID format',
                message: 'Lead ID must be a valid UUID'
            });
        }

        console.log(`[PortalSmsRoutes] Getting SMS messages for lead ${leadId} by user ${req.user.id}`);

        const messages = await portalSmsService.getSMSMessagesForLead(leadId, req.user.id);
        
        res.json({
            success: true,
            data: messages,
            count: messages.length,
            message: `Found ${messages.length} SMS message${messages.length !== 1 ? 's' : ''}`
        });

    } catch (error) {
        handleError(res, error, 'Failed to get SMS conversation history');
    }
});

/**
 * POST /api/v1/portal/leads/:leadId/sms
 * Send SMS message to a lead
 * Requires authentication and portal_leads:update permission
 */
router.post('/leads/:leadId/sms', authenticateToken, requirePermission('portal_leads:update'), async (req, res) => {
    try {
        // Validate authentication
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'User not authenticated'
            });
        }

        const leadId = req.params.leadId;
        const { message } = req.body;

        // Validate required fields
        if (!message) {
            return res.status(400).json({
                success: false,
                error: 'Missing required field',
                message: 'Message is required'
            });
        }

        // Validate leadId format (should be UUID)
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(leadId)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid lead ID format',
                message: 'Lead ID must be a valid UUID'
            });
        }

        // Validate message length (reasonable limit)
        if (typeof message !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'Invalid message format',
                message: 'Message must be a string'
            });
        }

        if (message.length > 1600) { // SMS limit is typically 1600 characters
            return res.status(400).json({
                success: false,
                error: 'Message too long',
                message: 'Message cannot exceed 1600 characters'
            });
        }

        console.log(`[PortalSmsRoutes] Sending SMS to lead ${leadId} by user ${req.user.id}`);

        const sentMessage = await portalSmsService.sendSMSMessage(leadId, message, req.user.id);
        
        res.status(201).json({
            success: true,
            data: sentMessage,
            message: 'SMS sent successfully'
        });

    } catch (error) {
        handleError(res, error, 'Failed to send SMS message');
    }
});

export default router;