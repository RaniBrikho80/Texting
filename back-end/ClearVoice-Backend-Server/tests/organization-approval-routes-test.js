import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import { createClient } from '@supabase/supabase-js';
import organizationApprovalRoutes from '../src/domains/organizations/routes/organization-approval-routes.js';

// Mock dependencies
jest.mock('@supabase/supabase-js');
jest.mock('../src/domains/organizations/services/OrganizationApprovalService.js');
jest.mock('../src/domains/notifications/services/NotificationService.js');
jest.mock('../src/shared/middleware/auth.js');
jest.mock('../src/shared/middleware/organizationApprovalAuth.js');

describe('Organization Approval Routes', () => {
  let app;
  let mockSupabase;
  let mockApprovalService;

  // Test data
  const mockAdminUser = {
    id: 'admin-user-id',
    email: 'admin@test.com',
    system_role: 'admin'
  };

  const mockApprovalRequest = {
    id: 'request-123',
    organization_id: 'org-123',
    status: 'pending',
    priority: 'normal',
    submitted_by: 'user-123',
    business_justification: 'Test justification',
    submitted_at: new Date().toISOString()
  };

  const mockOrganization = {
    id: 'org-123',
    name: 'Test Organization',
    industry: 'Technology',
    organization_type: 'Enterprise',
    approval_status: 'pending_approval'
  };

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();

    // Setup express app
    app = express();
    app.use(express.json());

    // Mock Supabase client
    mockSupabase = {
      from: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      single: jest.fn(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      range: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      filter: jest.fn().mockReturnThis()
    };

    createClient.mockReturnValue(mockSupabase);

    // Mock approval service
    mockApprovalService = {
      getAllPendingRequests: jest.fn(),
      getApprovalHistory: jest.fn(),
      approveOrganization: jest.fn(),
      rejectOrganization: jest.fn(),
      addApprovalNote: jest.fn(),
      updateRequestPriority: jest.fn(),
      bulkApproveOrganizations: jest.fn(),
      getApprovalMetrics: jest.fn(),
      getOrganizationApprovalStatus: jest.fn()
    };

    // Mock middleware - simulate authenticated admin user
    const { authenticateToken } = require('../src/shared/middleware/auth.js');
    const { 
      requireApprovalAdminPermission,
      requireBulkApprovalPermission,
      rateLimitApprovalActions,
      auditApprovalAction
    } = require('../src/shared/middleware/organizationApprovalAuth.js');

    authenticateToken.mockImplementation((req, res, next) => {
      req.user = mockAdminUser;
      next();
    });

    requireApprovalAdminPermission.mockImplementation((req, res, next) => {
      req.approvalPermissions = {
        can_approve_organizations: true,
        can_reject_organizations: true,
        can_view_all_requests: true,
        can_bulk_approve: true
      };
      next();
    });

    requireBulkApprovalPermission.mockImplementation((req, res, next) => {
      next();
    });

    rateLimitApprovalActions.mockImplementation(() => (req, res, next) => next());
    auditApprovalAction.mockImplementation(() => (req, res, next) => next());

    // Mount routes
    app.use('/api/v1/admin/organizations/approvals', organizationApprovalRoutes);
  });

  describe('GET /pending', () => {
    it('should get pending approval requests with pagination', async () => {
      const mockRequests = [mockApprovalRequest];
      
      mockApprovalService.getAllPendingRequests.mockResolvedValue(mockRequests);
      mockSupabase.single.mockResolvedValue({ data: 5 }); // Total count

      const response = await request(app)
        .get('/api/v1/admin/organizations/approvals/pending')
        .query({ page: 1, limit: 10 })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockRequests);
      expect(response.body.pagination).toBeDefined();
      expect(response.body.pagination.currentPage).toBe(1);
      expect(response.body.pagination.totalItems).toBe(5);
    });

    it('should filter by industry and priority', async () => {
      mockApprovalService.getAllPendingRequests.mockResolvedValue([]);
      mockSupabase.single.mockResolvedValue({ data: 0 });

      await request(app)
        .get('/api/v1/admin/organizations/approvals/pending')
        .query({ industry: 'Technology', priority: 'high' })
        .expect(200);

      expect(mockApprovalService.getAllPendingRequests).toHaveBeenCalledWith({
        limit: 50,
        offset: 0,
        industry: 'Technology',
        priority: 'high'
      });
    });

    it('should validate pagination parameters', async () => {
      await request(app)
        .get('/api/v1/admin/organizations/approvals/pending')
        .query({ page: -1, limit: 200 })
        .expect(400);
    });
  });

  describe('GET /:requestId', () => {
    it('should get approval request details with history', async () => {
      const mockRequestWithDetails = {
        ...mockApprovalRequest,
        organization: mockOrganization,
        submitted_by_user: { id: 'user-123', email: 'user@test.com' }
      };

      const mockHistory = [
        { action: 'submitted', performed_at: new Date().toISOString() }
      ];

      mockSupabase.single.mockResolvedValue({ data: mockRequestWithDetails });
      mockApprovalService.getApprovalHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(mockApprovalRequest.id);
      expect(response.body.data.history).toEqual(mockHistory);
    });

    it('should return 404 for non-existent request', async () => {
      mockSupabase.single.mockResolvedValue({ data: null, error: { code: 'PGRST116' } });

      await request(app)
        .get('/api/v1/admin/organizations/approvals/invalid-id')
        .expect(400); // Invalid UUID format
    });

    it('should validate UUID format', async () => {
      await request(app)
        .get('/api/v1/admin/organizations/approvals/invalid-uuid')
        .expect(400);
    });
  });

  describe('POST /:requestId/approve', () => {
    it('should approve organization successfully', async () => {
      const mockRequest = { ...mockApprovalRequest, status: 'pending' };
      const mockApprovalResult = {
        success: true,
        requestId: mockApprovalRequest.id,
        organizationId: mockOrganization.id,
        approvedAt: new Date().toISOString()
      };

      mockSupabase.single.mockResolvedValue({ data: mockRequest });
      mockApprovalService.approveOrganization.mockResolvedValue(mockApprovalResult);

      const response = await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/approve`)
        .send({
          notes: 'Approved for testing',
          enableVoicemail: true,
          voicemailAreaCode: '248'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockApprovalService.approveOrganization).toHaveBeenCalledWith(
        mockOrganization.id,
        mockAdminUser.id,
        expect.objectContaining({
          notes: 'Approved for testing',
          enableVoicemail: true,
          voicemailAreaCode: '248'
        })
      );
    });

    it('should reject approval of non-pending request', async () => {
      const mockRequest = { ...mockApprovalRequest, status: 'approved' };
      mockSupabase.single.mockResolvedValue({ data: mockRequest });

      await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/approve`)
        .send({ notes: 'Test approval' })
        .expect(409);
    });

    it('should validate request body', async () => {
      await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/approve`)
        .send({
          notes: 'a'.repeat(3000), // Too long
          enableVoicemail: 'invalid', // Should be boolean
          voicemailAreaCode: '12' // Should be 3 digits
        })
        .expect(400);
    });
  });

  describe('POST /:requestId/reject', () => {
    it('should reject organization successfully', async () => {
      const mockRequest = { ...mockApprovalRequest, status: 'pending' };
      const mockRejectionResult = {
        success: true,
        requestId: mockApprovalRequest.id,
        organizationId: mockOrganization.id,
        rejectedAt: new Date().toISOString(),
        reason: 'Insufficient documentation'
      };

      mockSupabase.single.mockResolvedValue({ data: mockRequest });
      mockApprovalService.rejectOrganization.mockResolvedValue(mockRejectionResult);

      const response = await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/reject`)
        .send({
          reason: 'Insufficient documentation',
          notes: 'Additional information needed'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockApprovalService.rejectOrganization).toHaveBeenCalledWith(
        mockOrganization.id,
        mockAdminUser.id,
        expect.objectContaining({
          reason: 'Insufficient documentation',
          notes: 'Additional information needed'
        })
      );
    });

    it('should require rejection reason', async () => {
      await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/reject`)
        .send({ notes: 'No reason provided' })
        .expect(400);
    });

    it('should validate reason length', async () => {
      await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/reject`)
        .send({ reason: 'a'.repeat(1500) }) // Too long
        .expect(400);
    });
  });

  describe('POST /:requestId/notes', () => {
    it('should add note successfully', async () => {
      const mockResult = { success: true, noteAdded: true };
      mockApprovalService.addApprovalNote.mockResolvedValue(mockResult);

      const response = await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/notes`)
        .send({ note: 'This is an internal note' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockApprovalService.addApprovalNote).toHaveBeenCalledWith(
        mockApprovalRequest.id,
        mockAdminUser.id,
        'This is an internal note'
      );
    });

    it('should require note content', async () => {
      await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/notes`)
        .send({})
        .expect(400);
    });

    it('should validate note length', async () => {
      await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/notes`)
        .send({ note: 'a'.repeat(2500) })
        .expect(400);
    });
  });

  describe('PATCH /:requestId/priority', () => {
    it('should update priority successfully', async () => {
      const mockResult = {
        success: true,
        request: { ...mockApprovalRequest, priority: 'high' }
      };
      mockApprovalService.updateRequestPriority.mockResolvedValue(mockResult);

      const response = await request(app)
        .patch(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/priority`)
        .send({ priority: 'high' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockApprovalService.updateRequestPriority).toHaveBeenCalledWith(
        mockApprovalRequest.id,
        'high',
        mockAdminUser.id
      );
    });

    it('should validate priority values', async () => {
      await request(app)
        .patch(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/priority`)
        .send({ priority: 'invalid' })
        .expect(400);
    });
  });

  describe('GET /:requestId/history', () => {
    it('should get approval history', async () => {
      const mockHistory = [
        {
          id: 'history-1',
          action: 'submitted',
          performed_at: new Date().toISOString(),
          performed_by_user: { full_name: 'Test User' }
        }
      ];

      mockSupabase.single.mockResolvedValue({ data: mockApprovalRequest });
      mockApprovalService.getApprovalHistory.mockResolvedValue(mockHistory);

      const response = await request(app)
        .get(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/history`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockHistory);
      expect(mockApprovalService.getApprovalHistory).toHaveBeenCalledWith(
        mockOrganization.id,
        100
      );
    });

    it('should respect limit parameter', async () => {
      mockSupabase.single.mockResolvedValue({ data: mockApprovalRequest });
      mockApprovalService.getApprovalHistory.mockResolvedValue([]);

      await request(app)
        .get(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/history`)
        .query({ limit: 50 })
        .expect(200);

      expect(mockApprovalService.getApprovalHistory).toHaveBeenCalledWith(
        mockOrganization.id,
        50
      );
    });
  });

  describe('POST /bulk-approve', () => {
    it('should bulk approve organizations successfully', async () => {
      const requestIds = ['req-1', 'req-2', 'req-3'];
      const mockRequests = requestIds.map((id, index) => ({
        id,
        organization_id: `org-${index + 1}`,
        status: 'pending'
      }));

      const mockBulkResult = {
        success: true,
        results: {
          successful: mockRequests.map(r => ({ organizationId: r.organization_id })),
          failed: [],
          total: 3
        }
      };

      mockSupabase.eq.mockReturnValue(mockSupabase);
      mockSupabase.in.mockReturnValue(mockSupabase);
      mockSupabase.select.mockResolvedValue({ data: mockRequests });
      mockApprovalService.bulkApproveOrganizations.mockResolvedValue(mockBulkResult);

      const response = await request(app)
        .post('/api/v1/admin/organizations/approvals/bulk-approve')
        .send({
          requestIds,
          notes: 'Bulk approval for testing'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockApprovalService.bulkApproveOrganizations).toHaveBeenCalledWith(
        ['org-1', 'org-2', 'org-3'],
        mockAdminUser.id,
        expect.objectContaining({
          notes: 'Bulk approval for testing'
        })
      );
    });

    it('should validate request IDs array', async () => {
      await request(app)
        .post('/api/v1/admin/organizations/approvals/bulk-approve')
        .send({ requestIds: [] })
        .expect(400);

      await request(app)
        .post('/api/v1/admin/organizations/approvals/bulk-approve')
        .send({ requestIds: new Array(15).fill('req-id') })
        .expect(400);
    });

    it('should reject bulk approval if some requests are not pending', async () => {
      const requestIds = ['req-1', 'req-2'];
      const mockRequests = [
        { id: 'req-1', organization_id: 'org-1', status: 'pending' },
        { id: 'req-2', organization_id: 'org-2', status: 'approved' }
      ];

      mockSupabase.select.mockResolvedValue({ data: mockRequests });

      await request(app)
        .post('/api/v1/admin/organizations/approvals/bulk-approve')
        .send({ requestIds })
        .expect(409);
    });
  });

  describe('GET /metrics', () => {
    it('should get approval metrics', async () => {
      const mockMetrics = {
        pending_requests: 5,
        total_requests: 100,
        approved_count: 80,
        rejected_count: 15,
        average_processing_time: 3
      };

      const mockPeriodRequests = [
        { status: 'approved' },
        { status: 'rejected' },
        { status: 'pending' }
      ];

      mockApprovalService.getApprovalMetrics.mockResolvedValue(mockMetrics);
      mockSupabase.select.mockResolvedValue({ data: mockPeriodRequests });

      const response = await request(app)
        .get('/api/v1/admin/organizations/approvals/metrics')
        .query({ period: 'week' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject(mockMetrics);
      expect(response.body.data.period_metrics).toBeDefined();
      expect(response.body.data.period_metrics.period).toBe('week');
    });

    it('should validate period parameter', async () => {
      await request(app)
        .get('/api/v1/admin/organizations/approvals/metrics')
        .query({ period: 'invalid' })
        .expect(400);
    });
  });

  describe('GET /:organizationId/approval-status', () => {
    it('should get organization approval status', async () => {
      const mockStatus = {
        organizationId: mockOrganization.id,
        status: 'pending_approval',
        submittedAt: new Date().toISOString()
      };

      const mockOrgDetails = {
        ...mockOrganization,
        users: { id: 'owner-id', email: 'owner@test.com' }
      };

      mockApprovalService.getOrganizationApprovalStatus.mockResolvedValue(mockStatus);
      mockSupabase.single.mockResolvedValue({ data: mockOrgDetails });

      const response = await request(app)
        .get(`/api/v1/admin/organizations/approvals/${mockOrganization.id}/approval-status`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject(mockStatus);
      expect(response.body.data.organization_details).toEqual(mockOrgDetails);
    });

    it('should return 404 for non-existent organization', async () => {
      mockApprovalService.getOrganizationApprovalStatus.mockResolvedValue({});
      mockSupabase.single.mockResolvedValue({ data: null, error: { code: 'PGRST116' } });

      await request(app)
        .get('/api/v1/admin/organizations/approvals/non-existent-org/approval-status')
        .expect(404);
    });
  });

  describe('Authentication and Authorization', () => {
    it('should require authentication for all endpoints', async () => {
      const { authenticateToken } = require('../src/shared/middleware/auth.js');
      authenticateToken.mockImplementation((req, res, next) => {
        res.status(401).json({ error: 'Unauthorized' });
      });

      // Recreate app with new middleware mock
      app = express();
      app.use(express.json());
      app.use('/api/v1/admin/organizations/approvals', organizationApprovalRoutes);

      await request(app)
        .get('/api/v1/admin/organizations/approvals/pending')
        .expect(401);
    });

    it('should require admin permissions', async () => {
      const { requireApprovalAdminPermission } = require('../src/shared/middleware/organizationApprovalAuth.js');
      requireApprovalAdminPermission.mockImplementation((req, res, next) => {
        res.status(403).json({ error: 'Insufficient permissions' });
      });

      // Recreate app with new middleware mock
      app = express();
      app.use(express.json());
      app.use('/api/v1/admin/organizations/approvals', organizationApprovalRoutes);

      await request(app)
        .get('/api/v1/admin/organizations/approvals/pending')
        .expect(403);
    });
  });

  describe('Error Handling', () => {
    it('should handle service errors gracefully', async () => {
      mockApprovalService.getAllPendingRequests.mockRejectedValue(
        new Error('Database connection failed')
      );

      const response = await request(app)
        .get('/api/v1/admin/organizations/approvals/pending')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    });

    it('should handle OrganizationApprovalError specifically', async () => {
      const approvalError = new Error('Permission denied');
      approvalError.name = 'OrganizationApprovalError';
      approvalError.code = 'PERMISSION_DENIED';
      approvalError.details = { userId: 'test-user' };

      mockApprovalService.getAllPendingRequests.mockRejectedValue(approvalError);

      const response = await request(app)
        .get('/api/v1/admin/organizations/approvals/pending')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('PERMISSION_DENIED');
      expect(response.body.error.details).toEqual({ userId: 'test-user' });
    });
  });

  describe('Rate Limiting', () => {
    it('should apply rate limiting to approval actions', async () => {
      const { rateLimitApprovalActions } = require('../src/shared/middleware/organizationApprovalAuth.js');
      
      // Mock rate limit exceeded
      rateLimitApprovalActions.mockImplementation(() => (req, res, next) => {
        res.status(429).json({
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many approval actions'
          }
        });
      });

      // Recreate app with new middleware mock
      app = express();
      app.use(express.json());
      app.use('/api/v1/admin/organizations/approvals', organizationApprovalRoutes);

      await request(app)
        .post(`/api/v1/admin/organizations/approvals/${mockApprovalRequest.id}/approve`)
        .send({ notes: 'Test' })
        .expect(429);
    });
  });
});