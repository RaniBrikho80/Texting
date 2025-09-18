import express from 'express';
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';

const router = express.Router();

// Get metering statistics
router.get('/stats', authenticateToken, requireAnyPermission(['billing:view_usage', 'billing:manage']), async (req, res) => {
    try {
        const meteringService = req.app.locals.meteringService;
        const stats = meteringService.getMeteringStats();
        
        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        console.error('[MeteringAPI] Error getting metering stats:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get metering statistics'
        });
    }
});

// DISABLED: Verify call metering route - verifyCallMetering method was creating phantom usage records
router.post('/verify', authenticateToken, requirePermission('billing:manage'), async (req, res) => {
    console.log('[MeteringAPI] ⚠️ Metering verification endpoint DISABLED to prevent phantom usage records');
    res.status(503).json({
        success: false,
        error: 'Metering verification temporarily disabled to prevent phantom usage record creation',
        message: 'This endpoint was creating fake billing records and has been disabled for system stability'
    });
});

// Verify metering for a specific call
router.get('/verify/:callSid', authenticateToken, requireAnyPermission(['billing:view_usage', 'billing:manage']), async (req, res) => {
    try {
        const { callSid } = req.params;
        const meteringService = req.app.locals.meteringService;
        
        console.log(`[MeteringAPI] Verifying metering for call: ${callSid}`);
        
        const verification = await meteringService.verifySpecificCall(callSid);
        
        res.json({
            success: true,
            data: verification
        });
    } catch (error) {
        console.error(`[MeteringAPI] Error verifying call ${req.params.callSid}:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to verify call metering'
        });
    }
});

// Get metering health status
router.get('/health', authenticateToken, requireAnyPermission(['billing:view_usage', 'billing:manage']), async (req, res) => {
    try {
        const meteringService = req.app.locals.meteringService;
        const stats = meteringService.getMeteringStats();
        
        // Calculate health metrics
        const totalCalls = stats.callsProcessed.total;
        const failureRate = totalCalls > 0 ? (stats.failures / totalCalls * 100).toFixed(2) : 0;
        
        let status = 'healthy';
        let issues = [];
        
        if (parseFloat(failureRate) > 5) {
            status = 'critical';
            issues.push(`High failure rate: ${failureRate}%`);
        } else if (parseFloat(failureRate) > 1) {
            status = 'warning';
            issues.push(`Moderate failure rate: ${failureRate}%`);
        }
        
        // Check if verification is recent (within last hour)
        const lastVerification = stats.lastVerification;
        if (lastVerification) {
            const timeSinceVerification = Date.now() - new Date(lastVerification).getTime();
            if (timeSinceVerification > 60 * 60 * 1000) { // 1 hour
                status = status === 'healthy' ? 'warning' : status;
                issues.push('Verification overdue');
            }
        } else {
            status = 'warning';
            issues.push('No verification performed yet');
        }
        
        res.json({
            success: true,
            data: {
                status,
                failureRate: parseFloat(failureRate),
                totalCalls,
                failures: stats.failures,
                lastVerification,
                issues,
                uptime: stats.uptime
            }
        });
    } catch (error) {
        console.error('[MeteringAPI] Error getting health status:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get metering health status'
        });
    }
});

// Get campaign-specific usage summary
router.get('/campaign/:campaignId/summary', authenticateToken, requireAnyPermission(['billing:view_usage', 'campaigns:view']), async (req, res) => {
    try {
        const { campaignId } = req.params;
        const { startDate, endDate } = req.query;
        const organizationId = req.user.organization_id;
        
        console.log(`[MeteringAPI] Getting campaign usage summary for campaign: ${campaignId}`);
        
        // Get campaign usage summary using the database function
        const { data, error } = await req.app.locals.supabase
            .rpc('get_campaign_usage_summary', {
                p_organization_id: organizationId,
                p_campaign_id: campaignId,
                p_start_date: startDate || null,
                p_end_date: endDate || null
            });
        
        if (error) throw error;
        
        res.json({
            success: true,
            data: data[0] || {
                campaign_id: campaignId,
                total_calls: 0,
                total_duration_minutes: 0,
                ultravox_minutes: 0,
                twilio_minutes: 0,
                total_cost_dollars: 0,
                ultravox_cost_dollars: 0,
                twilio_cost_dollars: 0,
                average_call_duration_seconds: 0
            }
        });
    } catch (error) {
        console.error(`[MeteringAPI] Error getting campaign usage summary:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to get campaign usage summary'
        });
    }
});

// Get time-period usage summary with campaign breakdown
router.get('/time-period/summary', authenticateToken, requireAnyPermission(['billing:view_usage', 'billing:manage']), async (req, res) => {
    try {
        const { startDate, endDate, groupBy = 'day' } = req.query;
        const organizationId = req.user.organization_id;
        
        if (!startDate || !endDate) {
            return res.status(400).json({
                success: false,
                error: 'startDate and endDate are required'
            });
        }
        
        console.log(`[MeteringAPI] Getting time-period usage summary: ${startDate} to ${endDate}, grouped by ${groupBy}`);
        
        // Get time-period usage summary using the database function
        const { data, error } = await req.app.locals.supabase
            .rpc('get_time_period_usage_summary', {
                p_organization_id: organizationId,
                p_start_date: startDate,
                p_end_date: endDate,
                p_group_by: groupBy
            });
        
        if (error) throw error;
        
        res.json({
            success: true,
            data: data || []
        });
    } catch (error) {
        console.error(`[MeteringAPI] Error getting time-period usage summary:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to get time-period usage summary'
        });
    }
});

// Get all campaigns usage summary
router.get('/campaigns/summary', authenticateToken, requireAnyPermission(['billing:view_usage', 'campaigns:view']), async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const organizationId = req.user.organization_id;
        
        console.log(`[MeteringAPI] Getting all campaigns usage summary for organization: ${organizationId}`);
        
        // Get campaign usage summary for all campaigns
        const { data, error } = await req.app.locals.supabase
            .rpc('get_campaign_usage_summary', {
                p_organization_id: organizationId,
                p_campaign_id: null, // null means all campaigns
                p_start_date: startDate || null,
                p_end_date: endDate || null
            });
        
        if (error) throw error;
        
        res.json({
            success: true,
            data: data || []
        });
    } catch (error) {
        console.error(`[MeteringAPI] Error getting campaigns usage summary:`, error);
        res.status(500).json({
            success: false,
            error: 'Failed to get campaigns usage summary'
        });
    }
});

export default router;