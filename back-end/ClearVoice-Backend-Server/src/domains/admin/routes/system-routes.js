import express from 'express';
import { authenticateToken, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import AdminSystemService from '../services/AdminSystemService.js';

const router = express.Router();
const systemService = new AdminSystemService();

// Get system-wide metrics for master admin dashboard
router.get('/metrics', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const metrics = await systemService.getSystemMetrics();
    res.json(metrics);
  } catch (error) {
    console.error('Error fetching system metrics:', error);
    res.status(500).json({ error: 'Failed to fetch system metrics' });
  }
});

// Get system health status
router.get('/health', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const health = await systemService.getSystemHealth();
    res.json(health);
  } catch (error) {
    console.error('Error fetching system health:', error);
    res.status(500).json({ error: 'Failed to fetch system health' });
  }
});

// Get server performance metrics
router.get('/performance', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const performance = await systemService.getPerformanceMetrics();
    res.json(performance);
  } catch (error) {
    console.error('Error fetching performance metrics:', error);
    res.status(500).json({ error: 'Failed to fetch performance metrics' });
  }
});

// Get error logs and alerts
router.get('/alerts', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const alerts = await systemService.getSystemAlerts(parseInt(page), parseInt(limit));
    res.json(alerts);
  } catch (error) {
    console.error('Error fetching system alerts:', error);
    res.status(500).json({ error: 'Failed to fetch system alerts' });
  }
});

// Update system configuration
router.put('/config', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const config = await systemService.updateSystemConfig(req.body, req.user.id);
    res.json(config);
  } catch (error) {
    console.error('Error updating system config:', error);
    res.status(500).json({ error: 'Failed to update system configuration' });
  }
});

export default router;