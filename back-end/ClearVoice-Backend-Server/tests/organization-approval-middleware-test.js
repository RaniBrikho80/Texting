import { describe, it, beforeEach, afterEach } from 'mocha';
import { expect } from 'chai';
import sinon from 'sinon';
import { createClient } from '@supabase/supabase-js';

// Import the middleware functions
import {
  requireOrganization,
  requireApprovedOrganization,
  allowPendingOrganization,
  organizationApprovalContext,
  requirePendingOrganization
} from '../src/shared/middleware/organization.js';

describe('Organization Approval Middleware Tests', () => {
  let req, res, next, supabaseStub;

  beforeEach(() => {
    // Mock Express request and response objects
    req = {
      user: { id: 'user-123', organization_id: 'org-123' },
      params: {},
      body: {},
      query: {}
    };

    res = {
      status: sinon.stub().returnsThis(),
      json: sinon.stub().returnsThis()
    };

    next = sinon.stub();

    // Stub Supabase client
    supabaseStub = {
      from: sinon.stub().returnsThis(),
      select: sinon.stub().returnsThis(),
      eq: sinon.stub().returnsThis(),
      single: sinon.stub(),
      order: sinon.stub().returnsThis(),
      limit: sinon.stub().returnsThis()
    };

    // Mock the createClient function
    sinon.stub(createClient.prototype, 'from').returns(supabaseStub);
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('requireOrganization middleware', () => {
    it('should require authentication', async () => {
      req.user = null;

      await requireOrganization(req, res, next);

      expect(res.status.calledWith(401)).to.be.true;
      expect(res.json.calledWith({
        success: false,
        error: 'Authentication required'
      })).to.be.true;
      expect(next.called).to.be.false;
    });

    it('should handle organization not found', async () => {
      supabaseStub.single.resolves({ data: null, error: { message: 'Not found' } });

      await requireOrganization(req, res, next);

      expect(res.status.calledWith(404)).to.be.true;
      expect(res.json.calledWith({
        success: false,
        error: 'Organization not found'
      })).to.be.true;
      expect(next.called).to.be.false;
    });

    it('should reject organizations with rejected status', async () => {
      const rejectedOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'rejected',
        rejection_reason: 'Insufficient documentation'
      };

      supabaseStub.single.resolves({ data: rejectedOrg, error: null });

      await requireOrganization(req, res, next);

      expect(res.status.calledWith(403)).to.be.true;
      expect(res.json.calledWith({
        success: false,
        error: 'Organization access denied',
        code: 'ORGANIZATION_REJECTED',
        details: {
          approval_status: 'rejected',
          rejection_reason: 'Insufficient documentation',
          message: 'Your organization request was not approved. Please contact support for more information.'
        }
      })).to.be.true;
      expect(next.called).to.be.false;
    });

    it('should allow approved organizations', async () => {
      const approvedOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'approved',
        approved_at: '2024-01-15T10:30:00Z'
      };

      supabaseStub.single.resolves({ data: approvedOrg, error: null });

      await requireOrganization(req, res, next);

      expect(req.organization).to.deep.equal(approvedOrg);
      expect(next.calledOnce).to.be.true;
      expect(res.status.called).to.be.false;
    });

    it('should allow pending organizations', async () => {
      const pendingOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'pending_approval',
        approval_submitted_at: '2024-01-15T10:30:00Z'
      };

      supabaseStub.single.resolves({ data: pendingOrg, error: null });

      await requireOrganization(req, res, next);

      expect(req.organization).to.deep.equal(pendingOrg);
      expect(next.calledOnce).to.be.true;
      expect(res.status.called).to.be.false;
    });
  });

  describe('requireApprovedOrganization middleware', () => {
    it('should block pending organizations', async () => {
      const pendingOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'pending_approval',
        approval_submitted_at: '2024-01-15T10:30:00Z'
      };

      supabaseStub.single.resolves({ data: pendingOrg, error: null });
      req.organization = pendingOrg; // Simulate requireOrganization has run

      // Mock the inner requireOrganization call
      const originalRequireOrganization = requireOrganization;
      sinon.stub(originalRequireOrganization, 'call').callsFake((context, req, res, next) => {
        req.organization = pendingOrg;
        next();
      });

      await requireApprovedOrganization(req, res, next);

      expect(res.status.calledWith(403)).to.be.true;
      expect(res.json.calledWith({
        success: false,
        error: 'Organization pending approval',
        code: 'ORGANIZATION_PENDING_APPROVAL',
        details: {
          approval_status: 'pending_approval',
          message: 'Your organization is pending administrative approval. You will receive an email notification once approved.',
          submitted_at: '2024-01-15T10:30:00Z'
        }
      })).to.be.true;
      expect(next.called).to.be.false;
    });
  });

  describe('allowPendingOrganization middleware', () => {
    it('should allow pending organizations', async () => {
      const pendingOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'pending_approval',
        approval_submitted_at: '2024-01-15T10:30:00Z'
      };

      req.organization = pendingOrg;
      
      // Mock requireOrganization to simulate it has already run
      const mockRequireOrg = sinon.stub();
      mockRequireOrg.callsFake((req, res, next) => {
        req.organization = pendingOrg;
        next();
      });

      await allowPendingOrganization(req, res, next);

      expect(next.calledOnce).to.be.true;
      expect(res.status.called).to.be.false;
    });

    it('should allow approved organizations', async () => {
      const approvedOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'approved',
        approved_at: '2024-01-15T10:30:00Z'
      };

      req.organization = approvedOrg;

      await allowPendingOrganization(req, res, next);

      expect(next.calledOnce).to.be.true;
      expect(res.status.called).to.be.false;
    });
  });

  describe('organizationApprovalContext middleware', () => {
    it('should add approval context for approved organizations', async () => {
      const approvedOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'approved',
        approved_by: 'admin-123',
        approved_at: '2024-01-15T10:30:00Z',
        approval_metadata: { notes: 'Approved automatically' }
      };

      req.organization = approvedOrg;

      await organizationApprovalContext(req, res, next);

      expect(req.organizationApprovalStatus).to.deep.equal({
        status: 'approved',
        approved_by: 'admin-123',
        approved_at: '2024-01-15T10:30:00Z',
        rejection_reason: undefined,
        submitted_at: undefined,
        metadata: { notes: 'Approved automatically' }
      });
      expect(next.calledOnce).to.be.true;
    });
  });

  describe('requirePendingOrganization middleware', () => {
    it('should allow pending organizations', async () => {
      const pendingOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'pending_approval',
        approval_submitted_at: '2024-01-15T10:30:00Z'
      };

      req.organization = pendingOrg;

      await requirePendingOrganization(req, res, next);

      expect(next.calledOnce).to.be.true;
      expect(res.status.called).to.be.false;
    });

    it('should block approved organizations', async () => {
      const approvedOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'approved',
        approved_at: '2024-01-15T10:30:00Z'
      };

      req.organization = approvedOrg;

      await requirePendingOrganization(req, res, next);

      expect(res.status.calledWith(400)).to.be.true;
      expect(res.json.calledWith({
        success: false,
        error: 'Organization is not in pending approval state',
        code: 'ORGANIZATION_NOT_PENDING',
        details: {
          current_status: 'approved',
          message: 'Organization has already been approved'
        }
      })).to.be.true;
      expect(next.called).to.be.false;
    });

    it('should block rejected organizations', async () => {
      const rejectedOrg = {
        id: 'org-123',
        name: 'Test Org',
        approval_status: 'rejected',
        rejection_reason: 'Insufficient documentation'
      };

      req.organization = rejectedOrg;

      await requirePendingOrganization(req, res, next);

      expect(res.status.calledWith(400)).to.be.true;
      expect(res.json.calledWith({
        success: false,
        error: 'Organization is not in pending approval state',
        code: 'ORGANIZATION_NOT_PENDING',
        details: {
          current_status: 'rejected',
          message: 'Organization is not eligible for approval operations'
        }
      })).to.be.true;
      expect(next.called).to.be.false;
    });
  });

  describe('Error handling', () => {
    it('should handle database errors gracefully', async () => {
      supabaseStub.single.rejects(new Error('Database connection failed'));

      await requireOrganization(req, res, next);

      expect(res.status.calledWith(500)).to.be.true;
      expect(res.json.calledWith({
        success: false,
        error: 'Internal server error'
      })).to.be.true;
      expect(next.called).to.be.false;
    });
  });

  describe('Backward compatibility', () => {
    it('should work with existing approved organizations', async () => {
      const legacyOrg = {
        id: 'org-123',
        name: 'Legacy Org',
        approval_status: 'approved',
        approved_at: '2024-01-01T00:00:00Z',
        // Missing some new fields that should default appropriately
        approval_metadata: {}
      };

      supabaseStub.single.resolves({ data: legacyOrg, error: null });

      await requireOrganization(req, res, next);

      expect(req.organization).to.deep.equal(legacyOrg);
      expect(next.calledOnce).to.be.true;
      expect(res.status.called).to.be.false;
    });

    it('should handle organizations with null approval status as approved', async () => {
      const nullStatusOrg = {
        id: 'org-123',
        name: 'Null Status Org',
        approval_status: null, // This should be treated as approved for backward compatibility
        created_at: '2024-01-01T00:00:00Z'
      };

      supabaseStub.single.resolves({ data: nullStatusOrg, error: null });

      await requireOrganization(req, res, next);

      expect(req.organization).to.deep.equal(nullStatusOrg);
      expect(next.calledOnce).to.be.true;
      expect(res.status.called).to.be.false;
    });
  });
});

console.log('Organization approval middleware tests created successfully');
console.log('Tests cover:');
console.log('- Authentication requirements');
console.log('- Organization not found scenarios'); 
console.log('- Rejected organization blocking');
console.log('- Approved organization access');
console.log('- Pending organization handling');
console.log('- Context middleware functionality');
console.log('- Error handling scenarios');
console.log('- Backward compatibility with existing organizations');