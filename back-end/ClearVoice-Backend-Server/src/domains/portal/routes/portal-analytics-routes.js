import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { PortalAnalyticsService } from '../services/PortalAnalyticsService.js';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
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

// Initialize portal analytics service
const portalAnalyticsService = new PortalAnalyticsService();

// Apply authentication and portal access middleware to all routes
router.use(authenticateToken);
router.use(requirePortalAccess);

// Error handling utility function
const handleError = (res, error, message = 'An error occurred') => {
    console.error(`[PortalAnalyticsRoutes] ${message}:`, error);
    
    // Determine status code based on error type
    let statusCode = 500;
    if (error.message.includes('not found') || error.message.includes('User not found')) {
        statusCode = 404;
    } else if (error.message.includes('User not associated') || 
               error.message.includes('access denied') ||
               error.message.includes('permission denied')) {
        statusCode = 403;
    } else if (error.message.includes('Authentication required')) {
        statusCode = 401;
    }
    
    return res.status(statusCode).json({
        success: false,
        error: message,
        message: error.message || error,
        timestamp: new Date().toISOString()
    });
};

/**
 * GET /api/v1/portal/analytics/sales-funnel
 * Get sales funnel data with stages and conversion rates
 */
router.get('/sales-funnel', 
    authenticateToken, 
    requirePermission('portal:analytics:view'),
    async (req, res) => {
        try {
            console.log(`[PortalAnalyticsRoutes] GET /sales-funnel - User: ${req.user?.id}`);

            if (!req.user?.id) {
                return res.status(401).json({
                    success: false,
                    error: 'Authentication required',
                    message: 'User ID not found in request'
                });
            }

            const salesFunnelData = await portalAnalyticsService.getSalesFunnelData(req.user.id);

            console.log(`[PortalAnalyticsRoutes] Successfully retrieved ${salesFunnelData.length} sales funnel stages`);

            return res.status(200).json({
                success: true,
                data: salesFunnelData,
                message: 'Sales funnel data retrieved successfully',
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            return handleError(res, error, 'Failed to retrieve sales funnel data');
        }
    }
);

/**
 * GET /api/v1/portal/analytics/mrr-trend
 * Get monthly recurring revenue trend data
 */
router.get('/mrr-trend', 
    authenticateToken, 
    requirePermission('portal:analytics:view'),
    async (req, res) => {
        try {
            console.log(`[PortalAnalyticsRoutes] GET /mrr-trend - User: ${req.user?.id}`);

            if (!req.user?.id) {
                return res.status(401).json({
                    success: false,
                    error: 'Authentication required',
                    message: 'User ID not found in request'
                });
            }

            const mrrTrendData = await portalAnalyticsService.getMRRTrendData(req.user.id);

            console.log(`[PortalAnalyticsRoutes] Successfully retrieved ${mrrTrendData.length} months of MRR trend data`);

            return res.status(200).json({
                success: true,
                data: mrrTrendData,
                message: 'MRR trend data retrieved successfully',
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            return handleError(res, error, 'Failed to retrieve MRR trend data');
        }
    }
);

/**
 * GET /api/v1/portal/analytics/customer-acquisition
 * Get customer acquisition and churn data over time
 */
router.get('/customer-acquisition', 
    authenticateToken, 
    requirePermission('portal:analytics:view'),
    async (req, res) => {
        try {
            console.log(`[PortalAnalyticsRoutes] GET /customer-acquisition - User: ${req.user?.id}`);

            if (!req.user?.id) {
                return res.status(401).json({
                    success: false,
                    error: 'Authentication required',
                    message: 'User ID not found in request'
                });
            }

            const acquisitionData = await portalAnalyticsService.getCustomerAcquisitionData(req.user.id);

            console.log(`[PortalAnalyticsRoutes] Successfully retrieved ${acquisitionData.length} months of customer acquisition data`);

            return res.status(200).json({
                success: true,
                data: acquisitionData,
                message: 'Customer acquisition data retrieved successfully',
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            return handleError(res, error, 'Failed to retrieve customer acquisition data');
        }
    }
);

/**
 * GET /api/v1/portal/analytics/kpis
 * Get key performance indicators
 */
router.get('/kpis', 
    authenticateToken, 
    requirePermission('portal:analytics:view'),
    async (req, res) => {
        try {
            console.log(`[PortalAnalyticsRoutes] GET /kpis - User: ${req.user?.id}`);

            if (!req.user?.id) {
                return res.status(401).json({
                    success: false,
                    error: 'Authentication required',
                    message: 'User ID not found in request'
                });
            }

            const kpiData = await portalAnalyticsService.getKPIData(req.user.id);

            console.log(`[PortalAnalyticsRoutes] Successfully retrieved ${Object.keys(kpiData).length} KPI metrics`);

            return res.status(200).json({
                success: true,
                data: kpiData,
                message: 'KPI data retrieved successfully',
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            return handleError(res, error, 'Failed to retrieve KPI data');
        }
    }
);

// Health check endpoint for analytics
router.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Portal analytics API is healthy',
        service: 'portal-analytics',
        timestamp: new Date().toISOString()
    });
});

console.log('[PortalAnalyticsRoutes] Analytics routes initialized successfully');

export default router;