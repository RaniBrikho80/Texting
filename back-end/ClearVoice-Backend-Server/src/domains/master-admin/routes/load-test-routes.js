/**
 * Load Test API Routes
 * 
 * Master admin endpoints for controlling campaign load testing
 */

import express from 'express';
import { authenticateToken, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import loadTestSimulator from '../../telephony/services/load-test-simulator.js';

const router = express.Router();

/**
 * Start a new load test
 * POST /api/v1/master-admin/load-test/start
 */
router.post('/start', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        const {
            numCampaigns = 1,
            callsPerSecond = 1,
            durationMinutes = 5,
            successRate = 80,
            callDuration = { min: 30, max: 180 }
        } = req.body;

        // Validate parameters
        if (numCampaigns < 1 || numCampaigns > 50) {
            return res.status(400).json({
                success: false,
                error: 'Number of campaigns must be between 1 and 50'
            });
        }

        if (callsPerSecond < 0.1 || callsPerSecond > 100) {
            return res.status(400).json({
                success: false,
                error: 'Calls per second must be between 0.1 and 100'
            });
        }

        if (durationMinutes < 1 || durationMinutes > 120) {
            return res.status(400).json({
                success: false,
                error: 'Duration must be between 1 and 120 minutes'
            });
        }

        if (successRate < 0 || successRate > 100) {
            return res.status(400).json({
                success: false,
                error: 'Success rate must be between 0 and 100'
            });
        }

        // Check if there are already active tests
        const activeTests = loadTestSimulator.getActiveTests();
        if (activeTests.length > 0) {
            return res.status(409).json({
                success: false,
                error: 'A load test is already running. Stop it before starting a new one.',
                activeTests
            });
        }

        // Start the test
        const testId = loadTestSimulator.startTest({
            numCampaigns,
            callsPerSecond,
            durationMinutes,
            successRate,
            callDuration
        });

        console.log(`[LoadTestAPI] Test started by ${req.user.email}:`, testId);

        res.json({
            success: true,
            testId,
            message: 'Load test started successfully',
            config: {
                numCampaigns,
                callsPerSecond,
                durationMinutes,
                successRate,
                callDuration
            }
        });
    } catch (error) {
        console.error('[LoadTestAPI] Error starting load test:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to start load test',
            details: error.message
        });
    }
});

/**
 * Stop a running load test
 * POST /api/v1/master-admin/load-test/stop
 */
router.post('/stop', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        const { testId } = req.body;

        if (!testId) {
            return res.status(400).json({
                success: false,
                error: 'testId is required'
            });
        }

        const test = loadTestSimulator.getTestStatus(testId);
        if (!test) {
            return res.status(404).json({
                success: false,
                error: 'Test not found'
            });
        }

        loadTestSimulator.stopTest(testId);

        console.log(`[LoadTestAPI] Test stopped by ${req.user.email}:`, testId);

        res.json({
            success: true,
            message: 'Load test stopped successfully',
            testId
        });
    } catch (error) {
        console.error('[LoadTestAPI] Error stopping load test:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to stop load test',
            details: error.message
        });
    }
});

/**
 * Stop all running load tests
 * POST /api/v1/master-admin/load-test/stop-all
 */
router.post('/stop-all', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        loadTestSimulator.stopAllTests();

        console.log(`[LoadTestAPI] All tests stopped by ${req.user.email}`);

        res.json({
            success: true,
            message: 'All load tests stopped successfully'
        });
    } catch (error) {
        console.error('[LoadTestAPI] Error stopping all load tests:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to stop all load tests',
            details: error.message
        });
    }
});

/**
 * Get current load test status
 * GET /api/v1/master-admin/load-test/status
 */
router.get('/status', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        const activeTests = loadTestSimulator.getActiveTests();
        const metrics = loadTestSimulator.getMetrics();

        res.json({
            success: true,
            activeTests,
            metrics,
            isRunning: activeTests.length > 0
        });
    } catch (error) {
        console.error('[LoadTestAPI] Error getting load test status:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get load test status',
            details: error.message
        });
    }
});

/**
 * Get detailed metrics for a specific test
 * GET /api/v1/master-admin/load-test/:testId
 */
router.get('/:testId', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        const { testId } = req.params;

        const test = loadTestSimulator.getTestStatus(testId);
        if (!test) {
            return res.status(404).json({
                success: false,
                error: 'Test not found'
            });
        }

        res.json({
            success: true,
            test
        });
    } catch (error) {
        console.error('[LoadTestAPI] Error getting test details:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get test details',
            details: error.message
        });
    }
});

/**
 * Emergency stop - immediately halt all tests
 * POST /api/v1/master-admin/load-test/emergency-stop
 */
router.post('/emergency-stop', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        loadTestSimulator.emergencyStop();

        console.log(`[LoadTestAPI] Emergency stop triggered by ${req.user.email}`);

        res.json({
            success: true,
            message: 'Emergency stop executed successfully'
        });
    } catch (error) {
        console.error('[LoadTestAPI] Error during emergency stop:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to execute emergency stop',
            details: error.message
        });
    }
});

/**
 * Force cleanup all test data
 * POST /api/v1/master-admin/load-test/cleanup
 */
router.post('/cleanup', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        loadTestSimulator.forceCleanupAll();

        console.log(`[LoadTestAPI] Force cleanup executed by ${req.user.email}`);

        res.json({
            success: true,
            message: 'All test data cleaned up successfully'
        });
    } catch (error) {
        console.error('[LoadTestAPI] Error during cleanup:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to cleanup test data',
            details: error.message
        });
    }
});

/**
 * Get system health status
 * GET /api/v1/master-admin/load-test/health
 */
router.get('/health', authenticateToken, requireMasterAdmin, async (req, res) => {
    try {
        const health = loadTestSimulator.getHealthStatus();

        res.json({
            success: true,
            health
        });
    } catch (error) {
        console.error('[LoadTestAPI] Error getting health status:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get health status',
            details: error.message
        });
    }
});

export default router;
