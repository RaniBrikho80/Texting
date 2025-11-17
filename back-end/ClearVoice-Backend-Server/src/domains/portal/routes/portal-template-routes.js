import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { PortalTemplateService } from '../services/PortalTemplateService.js';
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

// Initialize portal template service
const portalTemplateService = new PortalTemplateService();

// Apply authentication and portal access middleware to all routes
router.use(authenticateToken);
router.use(requirePortalAccess);

// Error handling utility function
const handleError = (res, error, message = 'An error occurred') => {
    console.error(`[PortalTemplateRoutes] ${message}:`, error);
    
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
// PORTAL TEMPLATE ROUTES
// ============================================================================

/**
 * GET /api/v1/portal/sms-templates
 * Get all SMS templates for the organization
 * Requires authentication and portal_leads:read permission
 */
router.get('/sms-templates', authenticateToken, requirePermission('portal_leads:read'), async (req, res) => {
    try {
        // Validate authentication
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'User not authenticated'
            });
        }

        console.log(`[PortalTemplateRoutes] Getting SMS templates for user ${req.user.id}`);

        const templates = await portalTemplateService.getAllTemplates(req.user.id);
        
        res.json({
            success: true,
            data: templates,
            count: templates.length,
            message: `Found ${templates.length} SMS template${templates.length !== 1 ? 's' : ''}`
        });

    } catch (error) {
        handleError(res, error, 'Failed to get SMS templates');
    }
});

export default router;