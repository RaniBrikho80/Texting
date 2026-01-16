import express from 'express';
import { authenticateToken, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import MasterOrganizationService from '../services/MasterOrganizationService.js';

const router = express.Router();
const orgService = new MasterOrganizationService();

// Get pending approval organizations
router.get('/pending-approvals', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const organizations = await orgService.getPendingApprovals();
    res.json({ organizations });
  } catch (error) {
    console.error('Error fetching pending approvals:', error);
    res.status(500).json({ error: 'Failed to fetch pending approvals' });
  }
});

// Get enterprise inquiries
router.get('/enterprise-inquiries', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const inquiries = await orgService.getEnterpriseInquiries();
    res.json({ inquiries });
  } catch (error) {
    console.error('Error fetching enterprise inquiries:', error);
    res.status(500).json({ error: 'Failed to fetch enterprise inquiries' });
  }
});

// Update enterprise inquiry status
router.patch('/enterprise-inquiries/:id/status', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const result = await orgService.updateEnterpriseInquiryStatus(req.params.id, status, req.user.id);
    res.json(result);
  } catch (error) {
    console.error('Error updating enterprise inquiry:', error);
    res.status(500).json({ error: 'Failed to update enterprise inquiry' });
  }
});

// Get all organizations with detailed info
router.get('/', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 50, status, search } = req.query;
    const organizations = await orgService.getAllOrganizations({
      page: parseInt(page),
      limit: parseInt(limit),
      status,
      search
    });
    res.json(organizations);
  } catch (error) {
    console.error('Error fetching organizations:', error);
    res.status(500).json({ error: 'Failed to fetch organizations' });
  }
});

// Get single organization details
router.get('/:id', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const organization = await orgService.getOrganizationById(req.params.id);
    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }
    res.json(organization);
  } catch (error) {
    console.error('Error fetching organization:', error);
    res.status(500).json({ error: 'Failed to fetch organization' });
  }
});

// Create new organization
router.post('/', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const organization = await orgService.createOrganization(req.body, req.user.id);
    res.status(201).json(organization);
  } catch (error) {
    console.error('Error creating organization:', error);
    res.status(500).json({ error: 'Failed to create organization' });
  }
});

// Update organization
router.put('/:id', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const organization = await orgService.updateOrganization(
      req.params.id, 
      req.body, 
      req.user.id
    );
    res.json(organization);
  } catch (error) {
    console.error('Error updating organization:', error);
    res.status(500).json({ error: 'Failed to update organization' });
  }
});

// Delete organization
router.delete('/:id', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    await orgService.deleteOrganization(req.params.id, req.user.id);
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting organization:', error);
    res.status(500).json({ error: 'Failed to delete organization' });
  }
});

// Approve pending organization
router.post('/:id/approve', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const result = await orgService.approveOrganization(req.params.id, req.user.id);
    res.json(result);
  } catch (error) {
    console.error('Error approving organization:', error);
    res.status(500).json({ error: 'Failed to approve organization' });
  }
});

// Reject pending organization
router.post('/:id/reject', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { reason } = req.body;
    const result = await orgService.rejectOrganization(req.params.id, reason, req.user.id);
    res.json(result);
  } catch (error) {
    console.error('Error rejecting organization:', error);
    res.status(500).json({ error: 'Failed to reject organization' });
  }
});

// Suspend organization
router.post('/:id/suspend', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { reason } = req.body;
    const result = await orgService.suspendOrganization(req.params.id, reason, req.user.id);
    res.json(result);
  } catch (error) {
    console.error('Error suspending organization:', error);
    res.status(500).json({ error: 'Failed to suspend organization' });
  }
});

// Reactivate organization
router.post('/:id/reactivate', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const result = await orgService.reactivateOrganization(req.params.id, req.user.id);
    res.json(result);
  } catch (error) {
    console.error('Error reactivating organization:', error);
    res.status(500).json({ error: 'Failed to reactivate organization' });
  }
});

// Update organization plan/billing
router.put('/:id/billing', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const result = await orgService.updateOrganizationBilling(
      req.params.id,
      req.body,
      req.user.id
    );
    res.json(result);
  } catch (error) {
    console.error('Error updating organization billing:', error);
    res.status(500).json({ error: 'Failed to update organization billing' });
  }
});

// Convert organization to Enterprise billing
router.post('/:id/convert-to-enterprise', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const result = await orgService.convertToEnterprise(req.params.id, req.user.id);
    res.json(result);
  } catch (error) {
    console.error('Error converting organization to enterprise:', error);
    res.status(500).json({ error: error.message || 'Failed to convert organization to enterprise' });
  }
});

export default router;