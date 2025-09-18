import express from 'express';
import { authenticateToken, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import AdminAnalyticsService from '../services/AdminAnalyticsService.js';

const router = express.Router();
const analyticsService = new AdminAnalyticsService();

// Get comprehensive server analytics (for Master Admin Panel)
router.get('/server', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { range = '7d' } = req.query;
    const serverAnalytics = await analyticsService.getServerAnalytics(range);
    res.json(serverAnalytics);
  } catch (error) {
    console.error('Error fetching server analytics:', error);
    res.status(500).json({ error: 'Failed to fetch server analytics' });
  }
});

// Get server-wide analytics dashboard
router.get('/dashboard', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { dateRange = '7d' } = req.query;
    const dashboard = await analyticsService.getDashboardMetrics(dateRange);
    res.json(dashboard);
  } catch (error) {
    console.error('Error fetching dashboard metrics:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard metrics' });
  }
});

// Get call analytics
router.get('/calls', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { startDate, endDate, groupBy = 'day' } = req.query;
    const callAnalytics = await analyticsService.getCallAnalytics({
      startDate,
      endDate,
      groupBy
    });
    res.json(callAnalytics);
  } catch (error) {
    console.error('Error fetching call analytics:', error);
    res.status(500).json({ error: 'Failed to fetch call analytics' });
  }
});

// Get user activity analytics
router.get('/users', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { dateRange = '30d' } = req.query;
    const userActivity = await analyticsService.getUserActivityAnalytics(dateRange);
    res.json(userActivity);
  } catch (error) {
    console.error('Error fetching user activity:', error);
    res.status(500).json({ error: 'Failed to fetch user activity analytics' });
  }
});

// Get organization growth analytics
router.get('/growth', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { period = '6m' } = req.query;
    const growth = await analyticsService.getGrowthAnalytics(period);
    res.json(growth);
  } catch (error) {
    console.error('Error fetching growth analytics:', error);
    res.status(500).json({ error: 'Failed to fetch growth analytics' });
  }
});

// Get industry distribution
router.get('/industries', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const industries = await analyticsService.getIndustryDistribution();
    res.json(industries);
  } catch (error) {
    console.error('Error fetching industry distribution:', error);
    res.status(500).json({ error: 'Failed to fetch industry distribution' });
  }
});

// Get top performing organizations
router.get('/top-organizations', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { metric = 'calls', limit = 10 } = req.query;
    const topOrgs = await analyticsService.getTopOrganizations(metric, parseInt(limit));
    res.json(topOrgs);
  } catch (error) {
    console.error('Error fetching top organizations:', error);
    res.status(500).json({ error: 'Failed to fetch top organizations' });
  }
});

// Get system usage patterns
router.get('/usage-patterns', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const patterns = await analyticsService.getUsagePatterns();
    res.json(patterns);
  } catch (error) {
    console.error('Error fetching usage patterns:', error);
    res.status(500).json({ error: 'Failed to fetch usage patterns' });
  }
});

// Export analytics report
router.post('/export', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { type, dateRange, format = 'csv' } = req.body;
    const report = await analyticsService.exportReport({
      type,
      dateRange,
      format,
      requestedBy: req.user.id
    });
    res.json(report);
  } catch (error) {
    console.error('Error exporting report:', error);
    res.status(500).json({ error: 'Failed to export analytics report' });
  }
});

export default router;