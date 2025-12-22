import express from 'express';
import { requireMasterAdmin } from '../../../shared/middleware/auth.js';
import systemMetricsService from '../services/SystemMetricsService.js';

const router = express.Router();

router.get('/system-metrics', requireMasterAdmin, async (req, res) => {
    try {
        console.log('[SystemMetrics] Fetching system metrics...');
        const metrics = await systemMetricsService.getSystemMetrics();
        
        console.log('[SystemMetrics] Metrics fetched successfully:', {
            totalOrganizations: metrics.totalOrganizations,
            totalUsers: metrics.totalUsers,
            totalCalls: metrics.totalCalls
        });
        
        res.json(metrics);
    } catch (error) {
        console.error('[SystemMetrics] Error fetching system metrics:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch system metrics',
            message: error.message
        });
    }
});

router.get('/system-metrics/health', requireMasterAdmin, async (req, res) => {
    try {
        const healthMetrics = await systemMetricsService.getHealthMetrics();
        res.json({
            success: true,
            ...healthMetrics
        });
    } catch (error) {
        console.error('[SystemMetrics] Error fetching health metrics:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch health metrics'
        });
    }
});

router.get('/system-metrics/activity', requireMasterAdmin, async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const activity = await systemMetricsService.getRecentActivity(limit);
        res.json({
            success: true,
            activity
        });
    } catch (error) {
        console.error('[SystemMetrics] Error fetching recent activity:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch recent activity'
        });
    }
});

export default router;
