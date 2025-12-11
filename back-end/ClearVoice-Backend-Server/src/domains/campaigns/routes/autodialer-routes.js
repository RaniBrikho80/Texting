import express from 'express';
import cors from 'cors';
// Import the default export and specific functions from autodialer.js, and the middleware
import autodialer, { getAutodialerStatus, getAutodialerActiveCalls, getAutodialerMetrics } from '../services/autodialer.js';
import { authenticateToken, requireAnyPermission } from '../../../shared/middleware/auth.js';
import tcpaComplianceService from '../../telephony/services/TCPAComplianceService.js';

const router = express.Router();

// Add CORS middleware for autodialer routes
router.use(cors({
    origin: ['https://brilliant-bublanina-ad8817.netlify.app', 'https://clearaivoice.com'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Content-Length',
        'X-Requested-With',
        'Origin',
        'Accept',
        'Cache-Control',
        'X-Api-Key',
        'Pragma',
        'If-None-Match',
        'If-Modified-Since'
    ],
    credentials: true,
    preflightContinue: false,
    optionsSuccessStatus: 204
}));

// Start autodialer for a specific organization
router.post('/start', authenticateToken, requireAnyPermission(['autodialer:manage', 'autodialer:manage_own']), async (req, res) => {
    const organization_id = req.organization_id;
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }
    try {
        const success = await autodialer.start(organization_id);
        if (success) {
            res.json({
                success: true,
                message: `Autodialer started successfully for organization ${organization_id}`,
                status: autodialer.getStatus(organization_id)
            });
        } else {
            res.status(400).json({
                success: false,
                message: `Autodialer is already running for organization ${organization_id}`
            });
        }
    } catch (error) {
        console.error(`Error starting autodialer for organization ${organization_id}:`, error);
        res.status(500).json({
            success: false,
            message: `Failed to start autodialer for organization ${organization_id}`,
            error: error.message
        });
    }
});

// Stop autodialer for a specific organization
router.post('/stop', authenticateToken, requireAnyPermission(['autodialer:manage', 'autodialer:manage_own']), async (req, res) => {
    const organization_id = req.organization_id;
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }
    try {
        const success = await autodialer.stop(organization_id);
        if (success) {
            res.json({
                success: true,
                message: `Autodialer stopped successfully for organization ${organization_id}`,
                status: autodialer.getStatus(organization_id)
            });
        } else {
            res.status(400).json({
                success: false,
                message: `Autodialer is already stopped for organization ${organization_id}`
            });
        }
    } catch (error) {
        console.error(`Error stopping autodialer for organization ${organization_id}:`, error);
        res.status(500).json({
            success: false,
            message: `Failed to stop autodialer for organization ${organization_id}`,
            error: error.message
        });
    }
});

// Update dialing rate for a specific organization
router.post('/rate', authenticateToken, requireAnyPermission(['autodialer:manage', 'autodialer:manage_own']), async (req, res) => {
    const organization_id = req.organization_id;
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }
    try {
        const { rate } = req.body;
        if (typeof rate !== 'number') {
            return res.status(400).json({
                success: false,
                message: 'Rate must be a number'
            });
        }

        autodialer.setDialingRate(organization_id, rate);
        res.json({
            success: true,
            message: `Dialing rate updated successfully for organization ${organization_id}`,
            status: autodialer.getStatus(organization_id)
        });
    } catch (error) {
        console.error(`Error updating dialing rate for organization ${organization_id}:`, error);
        res.status(500).json({
            success: false,
            message: `Failed to update dialing rate for organization ${organization_id}`,
            error: error.message
        });
    }
});

// Update max concurrent calls for a specific organization
router.post('/concurrent', authenticateToken, requireAnyPermission(['autodialer:manage', 'autodialer:manage_own']), async (req, res) => {
    const organization_id = req.organization_id;
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }
    try {
        const { max } = req.body;
        if (typeof max !== 'number') {
            return res.status(400).json({
                success: false,
                message: 'Max concurrent calls must be a number'
            });
        }

        autodialer.setMaxConcurrentCalls(organization_id, max);
        res.json({
            success: true,
            message: `Max concurrent calls updated successfully for organization ${organization_id}`,
            status: autodialer.getStatus(organization_id)
        });
    } catch (error) {
        console.error(`Error updating max concurrent calls for organization ${organization_id}:`, error);
        res.status(500).json({
            success: false,
            message: `Failed to update max concurrent calls for organization ${organization_id}`,
            error: error.message
        });
    }
});

// Get autodialer status for a specific organization
// Protected by isMasterAdminOrOrgMember, uses organization_id from header
router.get('/status', requireAnyPermission(['autodialer:read', 'autodialer:read_own']), async (req, res) => {
    const organization_id = req.organization_id; // From X-Organization-ID header (set by upstream middleware)
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required and was not found.' });
    }
    try {
        const status = await getAutodialerStatus(organization_id);
        if (status && status.error) { // Check if status itself is an error object
            return res.status(404).json({ success: false, message: status.error });
        }
        res.json({
            success: true,
            status: status
        });
    } catch (error) {
        console.error(`Error getting autodialer status for organization ${organization_id}:`, error);
        res.status(500).json({
            success: false,
            message: `Failed to get autodialer status for organization ${organization_id}`,
            error: error.message
        });
    }
});

// Transform raw database call record to frontend-expected format
function transformCallForFrontend(call) {
    // Support both snake_case (database) and camelCase (upstream) field names
    // Priority: created_at (DB field) > startTime (camelCase) > current time
    const startTimeValue = call.created_at || call.startTime;
    const startTime = startTimeValue ? new Date(startTimeValue) : new Date();
    const now = new Date();
    const durationSeconds = Math.floor((now - startTime) / 1000);
    
    // Get lead name from: direct field -> joined leads table -> to_number fallback -> Unknown
    const leadName = call.lead_name || call.leadName || call.leads?.full_name || 'Unknown';
    
    return {
        callSid: call.call_sid || call.callSid || '',
        phoneNumber: call.phone_number || call.phoneNumber || call.to_number || '',
        leadName: leadName,
        status: call.status || 'unknown',
        startTime: startTimeValue || new Date().toISOString(),
        duration: durationSeconds
    };
}

// Get active calls for a specific organization
// Protected by isMasterAdminOrOrgMember, uses organization_id from header
router.get('/active-calls', requireAnyPermission(['autodialer:read', 'autodialer:read_own']), async (req, res) => {
    const organization_id = req.organization_id; // From X-Organization-ID header
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required and was not found.' });
    }
    try {
        const calls = await getAutodialerActiveCalls(organization_id);
        
        // Debug logging for the API endpoint - only log warnings for excessive calls
        const callCount = calls?.length || 0;
        if (callCount > 50) {
            console.warn(`[WARNING] /active-calls endpoint for org ${organization_id}: Returning ${callCount} calls - this may indicate orphaned calls`);
        }
        
        // Remove repetitive debug logging to prevent log spam
        // Only log call details in development or when specifically needed
        
        // Assuming getAutodialerActiveCalls might return an object with an error key if config not found, or throw.
        // If it returns an array directly, an error property check might not be applicable unless it's structured that way.
        // For consistency with getStatus/getMetrics, we can check for an error property.
        if (calls && calls.error) {
             return res.status(404).json({ success: false, message: calls.error });
        }
        
        // Transform raw database records to frontend-expected format
        const transformedCalls = Array.isArray(calls) 
            ? calls.map(call => transformCallForFrontend(call))
            : [];
        
        res.json({
            success: true,
            calls: transformedCalls
        });
    } catch (error) {
        console.error(`Error getting active calls for organization ${organization_id}:`, error);
        res.status(500).json({
            success: false,
            message: `Failed to get active calls for organization ${organization_id}`,
            error: error.message
        });
    }
});

// Get autodialer metrics for a specific organization
// Protected by isMasterAdminOrOrgMember, uses organization_id from header
router.get('/metrics', requireAnyPermission(['autodialer:read', 'autodialer:read_own']), async (req, res) => {
    const organization_id = req.organization_id; // From X-Organization-ID header
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required and was not found.' });
    }
    try {
        const metrics = await getAutodialerMetrics(organization_id);
        if (metrics && metrics.error) { // Check if metrics itself is an error object
            return res.status(404).json({ success: false, message: metrics.error });
        }
        res.json({
            success: true,
            metrics: metrics
        });
    } catch (error) {
        console.error(`Error getting autodialer metrics for organization ${organization_id}:`, error);
        res.status(500).json({
            success: false,
            message: `Failed to get autodialer metrics for organization ${organization_id}`,
            error: error.message
        });
    }
});

// Get current TCPA compliance calling windows across all US timezones
// Shows which timezones are currently within legal calling hours (8am-9pm local time)
router.get('/tcpa/windows', authenticateToken, requireAnyPermission(['autodialer:read', 'autodialer:read_own']), async (req, res) => {
    try {
        const windows = tcpaComplianceService.getCurrentCallingWindows();
        const stats = tcpaComplianceService.getStats();
        
        res.json({
            success: true,
            description: 'TCPA requires calls be made only between 8:00 AM and 9:00 PM in the recipient\'s local time',
            windows,
            stats,
            serverTime: new Date().toISOString()
        });
    } catch (error) {
        console.error('Error getting TCPA calling windows:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get TCPA calling windows',
            error: error.message
        });
    }
});

// Check TCPA compliance for a specific phone number
router.post('/tcpa/check', authenticateToken, requireAnyPermission(['autodialer:read', 'autodialer:read_own']), async (req, res) => {
    try {
        const { phoneNumber, phoneNumbers } = req.body;
        
        if (phoneNumbers && Array.isArray(phoneNumbers)) {
            // Batch check
            const results = tcpaComplianceService.batchCheckNumbers(phoneNumbers);
            return res.json({
                success: true,
                ...results
            });
        }
        
        if (!phoneNumber) {
            return res.status(400).json({
                success: false,
                message: 'phoneNumber or phoneNumbers array is required'
            });
        }
        
        const result = tcpaComplianceService.canCallNumber(phoneNumber);
        res.json({
            success: true,
            phoneNumber,
            ...result
        });
    } catch (error) {
        console.error('Error checking TCPA compliance:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to check TCPA compliance',
            error: error.message
        });
    }
});

export default router;