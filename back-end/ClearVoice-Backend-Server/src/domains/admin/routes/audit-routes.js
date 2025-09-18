import express from 'express';
import { authenticateToken, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import AuditLogService from '../services/AuditLogService.js';

const router = express.Router();
const auditService = new AuditLogService();

// Get audit logs
router.get('/', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 50,
      actionType,
      targetType,
      userId,
      startDate,
      endDate
    } = req.query;
    
    const logs = await auditService.getAuditLogs({
      page: parseInt(page),
      limit: parseInt(limit),
      actionType,
      targetType,
      userId,
      startDate,
      endDate
    });
    res.json(logs);
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

// Get audit log by ID
router.get('/:id', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const log = await auditService.getAuditLogById(req.params.id);
    if (!log) {
      return res.status(404).json({ error: 'Audit log not found' });
    }
    res.json(log);
  } catch (error) {
    console.error('Error fetching audit log:', error);
    res.status(500).json({ error: 'Failed to fetch audit log' });
  }
});

// Get security events
router.get('/security', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 50, severity } = req.query;
    const events = await auditService.getSecurityEvents({
      page: parseInt(page),
      limit: parseInt(limit),
      severity
    });
    res.json(events);
  } catch (error) {
    console.error('Error fetching security events:', error);
    res.status(500).json({ error: 'Failed to fetch security events' });
  }
});

// Get admin activity summary
router.get('/activity-summary', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { dateRange = '30d' } = req.query;
    const summary = await auditService.getAdminActivitySummary(dateRange);
    res.json(summary);
  } catch (error) {
    console.error('Error fetching activity summary:', error);
    res.status(500).json({ error: 'Failed to fetch activity summary' });
  }
});

// Export audit logs
router.post('/export', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { startDate, endDate, format = 'csv' } = req.body;
    const exportData = await auditService.exportAuditLogs({
      startDate,
      endDate,
      format,
      requestedBy: req.user.id
    });
    res.json(exportData);
  } catch (error) {
    console.error('Error exporting audit logs:', error);
    res.status(500).json({ error: 'Failed to export audit logs' });
  }
});

export default router;