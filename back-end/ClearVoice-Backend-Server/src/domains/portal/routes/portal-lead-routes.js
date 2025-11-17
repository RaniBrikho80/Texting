import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { PortalLeadService } from '../services/PortalLeadService.js';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import { requirePortalAccess } from '../middleware/portalAccessMiddleware.js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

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

// Initialize portal lead service
const portalLeadService = new PortalLeadService();

// Apply authentication and portal access middleware to all routes
router.use(authenticateToken);
router.use(requirePortalAccess);

// Error handling utility function
const handleError = (res, error, message = 'An error occurred') => {
    console.error(`[PortalLeadRoutes] ${message}:`, error);
    
    // Determine status code based on error type
    let statusCode = 500;
    if (error.message.includes('not found') || error.message.includes('access denied')) {
        statusCode = 404;
    } else if (error.message.includes('Invalid stage value') || error.message.includes('required')) {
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
// PORTAL LEAD ROUTES
// ============================================================================

/**
 * POST /api/portal/leads
 * Create a new lead
 * Requires authentication, portal access, and portal_leads:create permission
 */
router.post('/leads', authenticateToken, requirePortalAccess, requirePermission('portal_leads:create'), async (req, res) => {
    try {
        // Validate authentication
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'User not authenticated'
            });
        }

        const leadData = req.body;

        // DEBUG: Log the received data to understand the assignedTo issue
        logDebug('PortalLeadRoutes', `Received lead data: ${JSON.stringify(leadData, null, 2)}`);
        logDebug('PortalLeadRoutes', `assignedTo value: ${leadData.assignedTo}, type: ${typeof leadData.assignedTo}`);

        // Validate required fields
        if (!leadData.organizationName || !leadData.contactName) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                message: 'organizationName and contactName are required'
            });
        }

        // Note: organizationId is not required - this is ClearVoice's internal lead management system

        // Validate email format if provided
        if (leadData.email) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(leadData.email)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid email format',
                    message: 'Please provide a valid email address'
                });
            }
        }

        // Clean up assignedTo field - completely optional for ClearVoice internal lead management
        if (leadData.assignedTo !== undefined && leadData.assignedTo !== null) {
            const assignedToStr = leadData.assignedTo.toString().trim();
            if (assignedToStr === '' || assignedToStr === 'null' || assignedToStr === 'undefined') {
                // Remove empty/null values
                delete leadData.assignedTo;
                logDebug('PortalLeadRoutes', 'Removed empty assignedTo field');
            }
            // Note: No UUID validation - assignedTo is completely optional for this use case
        }

        logInfo('PortalLeadRoutes', `Creating lead for user ${req.user.id}`);

        const newLead = await portalLeadService.createLead(leadData, req.user.id);
        
        res.status(201).json({
            success: true,
            data: newLead,
            message: 'Lead created successfully'
        });

    } catch (error) {
        handleError(res, error, 'Failed to create lead');
    }
});

/**
 * GET /api/portal/leads
 * Get all leads with optional search and stage filtering
 * Requires authentication, portal access, and portal_leads:read permission
 */
router.get('/leads', authenticateToken, requirePortalAccess, requirePermission('portal_leads:read'), async (req, res) => {
    try {
        // Validate authentication
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'User not authenticated'
            });
        }

        const filters = {};
        
        // Optional filters from query parameters
        if (req.query.search) {
            filters.search = req.query.search.trim();
        }
        
        if (req.query.stage) {
            // Validate stage value
            const validStages = ['lead', 'qualified', 'proposal', 'contract', 'onboarded', 'live'];
            if (!validStages.includes(req.query.stage)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid stage parameter',
                    message: `Stage must be one of: ${validStages.join(', ')}`
                });
            }
            filters.stage = req.query.stage;
        }

        console.log(`[PortalLeadRoutes] Getting leads for user ${req.user.id} with filters:`, filters);

        const leads = await portalLeadService.getAllLeads(req.user.id, filters);
        
        res.json({ 
            success: true, 
            data: leads,
            count: leads.length,
            message: `Found ${leads.length} lead${leads.length !== 1 ? 's' : ''}`
        });

    } catch (error) {
        handleError(res, error, 'Failed to get leads');
    }
});

/**
 * PUT /api/portal/leads/:leadId/stage
 * Update lead stage
 * Requires authentication, portal access, and portal_leads:update permission
 */
router.put('/leads/:leadId/stage', authenticateToken, requirePortalAccess, requirePermission('portal_leads:update'), async (req, res) => {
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
        const { stage } = req.body;

        // Validate required fields
        if (!stage) {
            return res.status(400).json({
                success: false,
                error: 'Missing required field',
                message: 'Stage is required'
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

        console.log(`[PortalLeadRoutes] Updating lead ${leadId} stage to ${stage} by user ${req.user.id}`);

        const updatedLead = await portalLeadService.updateLeadStage(leadId, stage, req.user.id);
        
        res.json({ 
            success: true, 
            data: updatedLead,
            message: `Lead stage updated to ${stage} successfully`
        });

    } catch (error) {
        handleError(res, error, 'Failed to update lead stage');
    }
});

/**
 * PUT /api/portal/leads/:leadId/notes
 * Update lead notes
 * Requires authentication, portal access, and portal_leads:update permission
 */
router.put('/leads/:leadId/notes', authenticateToken, requirePortalAccess, requirePermission('portal_leads:update'), async (req, res) => {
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
        const { notes } = req.body;

        // Validate required fields
        if (notes === undefined || notes === null) {
            return res.status(400).json({
                success: false,
                error: 'Missing required field',
                message: 'Notes field is required (can be empty string)'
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

        // Validate notes length (reasonable limit)
        if (typeof notes !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'Invalid notes format',
                message: 'Notes must be a string'
            });
        }

        if (notes.length > 10000) {
            return res.status(400).json({
                success: false,
                error: 'Notes too long',
                message: 'Notes cannot exceed 10,000 characters'
            });
        }

        console.log(`[PortalLeadRoutes] Updating lead ${leadId} notes by user ${req.user.id}`);

        const updatedLead = await portalLeadService.updateLeadNotes(leadId, notes, req.user.id);
        
        res.json({ 
            success: true, 
            data: updatedLead,
            message: 'Lead notes updated successfully'
        });

    } catch (error) {
        handleError(res, error, 'Failed to update lead notes');
    }
});

/**
 * GET /api/portal/leads/:leadId
 * Get specific lead by ID
 * Requires authentication, portal access, and portal_leads:read permission
 */
router.get('/leads/:leadId', authenticateToken, requirePortalAccess, requirePermission('portal_leads:read'), async (req, res) => {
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

        console.log(`[PortalLeadRoutes] Getting lead ${leadId} for user ${req.user.id}`);

        const lead = await portalLeadService.getLeadById(leadId, req.user.id);
        
        if (!lead) {
            return res.status(404).json({
                success: false,
                error: 'Lead not found',
                message: 'Lead not found or access denied'
            });
        }

        res.json({ 
            success: true, 
            data: lead,
            message: 'Lead retrieved successfully'
        });

    } catch (error) {
        handleError(res, error, 'Failed to get lead');
    }
});

export default router;