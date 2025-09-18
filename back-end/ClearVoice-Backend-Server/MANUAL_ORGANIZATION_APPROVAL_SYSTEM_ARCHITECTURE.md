# Manual Organization Approval System Architecture

## Executive Summary

This document outlines the comprehensive architecture for implementing a manual approval system that requires admin approval before organizations can be fully activated. The design integrates seamlessly with the existing ClearVoice backend infrastructure while providing robust approval workflow capabilities.

## Current System Analysis

### Current Organization Creation Flow
1. **Immediate Creation**: Organizations created with `status: 'active'`
2. **Immediate Twilio Provisioning**: Subaccounts, API keys, TwiML apps
3. **Immediate RBAC Setup**: Full permissions via `OrganizationService.setupOrganizationRBAC()`
4. **Immediate Resource Allocation**: Phone numbers, balances, extensions
5. **No Approval Workflow**: Direct activation without manual review

### Key Integration Points Identified
- [`OnboardingService.createComprehensiveOrganization()`](src/domains/onboarding/services/OnboardingService.js:219)
- [`OrganizationService.createOrganization()`](src/domains/organizations/services/OrganizationService.js:314)
- [`OrganizationService.setupOrganizationRBAC()`](src/domains/organizations/services/OrganizationService.js:230)
- [Organization middleware](src/shared/middleware/organization.js:11) for access control

## 1. Database Schema Design

### 1.1 Core Approval Tables

```sql
-- Organization approval requests tracking
CREATE TABLE organization_approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    
    -- Request details
    business_justification TEXT,
    use_case_description TEXT,
    expected_monthly_usage JSONB,
    compliance_requirements TEXT[],
    
    -- Approval workflow
    submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    approved_by UUID REFERENCES users(id),
    approved_at TIMESTAMP WITH TIME ZONE,
    rejected_by UUID REFERENCES users(id),
    rejected_at TIMESTAMP WITH TIME ZONE,
    rejection_reason TEXT,
    
    -- Metadata
    approval_metadata JSONB DEFAULT '{}',
    internal_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    CONSTRAINT unique_pending_request_per_org UNIQUE (organization_id) WHERE status = 'pending'
);

-- Approval workflow history and audit trail
CREATE TABLE organization_approval_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    approval_request_id UUID NOT NULL REFERENCES organization_approval_requests(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Action details
    action TEXT NOT NULL CHECK (action IN ('submitted', 'approved', 'rejected', 'expired', 'escalated', 'note_added')),
    performed_by UUID REFERENCES users(id),
    performed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    
    -- Action context
    previous_status TEXT,
    new_status TEXT,
    reason TEXT,
    notes TEXT,
    metadata JSONB DEFAULT '{}',
    
    -- System tracking
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Admin approval permissions and delegation
CREATE TABLE organization_approval_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    
    -- Permission scope
    can_approve_organizations BOOLEAN NOT NULL DEFAULT false,
    can_reject_organizations BOOLEAN NOT NULL DEFAULT false,
    can_view_all_requests BOOLEAN NOT NULL DEFAULT false,
    can_escalate_requests BOOLEAN NOT NULL DEFAULT false,
    can_bulk_approve BOOLEAN NOT NULL DEFAULT false,
    
    -- Approval limits
    max_approval_amount DECIMAL(10,2), -- For future billing integration
    industry_restrictions TEXT[], -- Limit to specific industries
    organization_type_restrictions TEXT[], -- Limit to specific org types
    
    -- Time-based restrictions
    approval_hours JSONB, -- When this admin can approve
    timezone TEXT DEFAULT 'UTC',
    
    -- Delegation
    delegated_by UUID REFERENCES users(id),
    delegation_expires_at TIMESTAMP WITH TIME ZONE,
    
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
```

### 1.2 Organization Status Enhancement

```sql
-- Update organizations table to support approval workflow
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'approved' 
CHECK (approval_status IN ('pending_approval', 'approved', 'rejected'));

-- Add approval-related metadata
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS approval_metadata JSONB DEFAULT '{}';

-- Add approval tracking
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS submitted_for_approval_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id);

-- Update existing organizations to approved status
UPDATE organizations 
SET approval_status = 'approved', approved_at = created_at 
WHERE approval_status IS NULL OR approval_status = 'approved';
```

### 1.3 Notification Templates for Approval Workflow

```sql
-- Add approval-specific notification types
INSERT INTO notification_types (name, display_name, description, severity, template_subject, template_body, is_active) VALUES
('organization_approval_requested', 'Organization Approval Requested', 'New organization requires approval', 'info', 
 'New Organization Approval Required: {{organization_name}}', 
 'A new organization "{{organization_name}}" has been submitted for approval by {{user_name}} ({{user_email}}). Please review and approve or reject this request.', 
 true),
 
('organization_approved', 'Organization Approved', 'Organization has been approved and activated', 'success',
 'Your Organization "{{organization_name}}" Has Been Approved',
 'Congratulations! Your organization "{{organization_name}}" has been approved and is now active. You can now access all features and services.',
 true),
 
('organization_rejected', 'Organization Rejected', 'Organization request has been rejected', 'warning',
 'Your Organization Request Has Been Rejected',
 'Unfortunately, your organization request for "{{organization_name}}" has been rejected. Reason: {{rejection_reason}}. Please contact support for more information.',
 true),
 
('organization_approval_expiring', 'Organization Approval Expiring', 'Approval request is about to expire', 'warning',
 'Organization Approval Request Expiring Soon',
 'The approval request for organization "{{organization_name}}" will expire in {{days_remaining}} days. Please review promptly.',
 true);
```

## 2. Service Layer Architecture

### 2.1 OrganizationApprovalService

```javascript
/**
 * OrganizationApprovalService - Core approval workflow management
 * Handles the complete approval lifecycle for organizations
 */
class OrganizationApprovalService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: { autoRefreshToken: false, persistSession: false }
            }
        );
        this.notificationService = new NotificationService();
        this.organizationService = new OrganizationService();
    }

    /**
     * Submit organization for approval
     * @param {string} organizationId - Organization ID
     * @param {string} userId - Submitting user ID
     * @param {Object} approvalData - Approval request data
     * @returns {Promise<Object>} Approval request
     */
    async submitForApproval(organizationId, userId, approvalData) {
        const {
            businessJustification,
            useCaseDescription,
            expectedMonthlyUsage,
            complianceRequirements = []
        } = approvalData;

        // Validate organization exists and is in pending status
        const { data: organization } = await this.supabase
            .from('organizations')
            .select('id, name, status, approval_status')
            .eq('id', organizationId)
            .single();

        if (!organization || organization.approval_status !== 'pending_approval') {
            throw new Error('Organization not found or not in pending approval status');
        }

        // Create approval request
        const { data: approvalRequest, error } = await this.supabase
            .from('organization_approval_requests')
            .insert({
                organization_id: organizationId,
                user_id: userId,
                business_justification: businessJustification,
                use_case_description: useCaseDescription,
                expected_monthly_usage: expectedMonthlyUsage,
                compliance_requirements: complianceRequirements,
                expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
            })
            .select()
            .single();

        if (error) throw error;

        // Log submission in history
        await this._addApprovalHistory(approvalRequest.id, organizationId, 'submitted', userId);

        // Notify admins
        await this._notifyAdminsOfPendingApproval(approvalRequest, organization);

        return approvalRequest;
    }

    /**
     * Approve organization and activate resources
     * @param {string} approvalRequestId - Approval request ID
     * @param {string} adminUserId - Admin user ID
     * @param {Object} approvalData - Approval details
     * @returns {Promise<Object>} Approval result
     */
    async approveOrganization(approvalRequestId, adminUserId, approvalData = {}) {
        const { notes, activateImmediately = true } = approvalData;

        // Validate admin permissions
        await this._validateApprovalPermissions(adminUserId, 'approve');

        // Get approval request
        const { data: approvalRequest } = await this.supabase
            .from('organization_approval_requests')
            .select(`
                *,
                organizations(id, name, status, approval_status)
            `)
            .eq('id', approvalRequestId)
            .eq('status', 'pending')
            .single();

        if (!approvalRequest) {
            throw new Error('Approval request not found or already processed');
        }

        // Update approval request
        await this.supabase
            .from('organization_approval_requests')
            .update({
                status: 'approved',
                approved_by: adminUserId,
                approved_at: new Date().toISOString(),
                internal_notes: notes
            })
            .eq('id', approvalRequestId);

        // Update organization status
        await this.supabase
            .from('organizations')
            .update({
                approval_status: 'approved',
                status: activateImmediately ? 'active' : 'pending_setup',
                approved_by: adminUserId,
                approved_at: new Date().toISOString()
            })
            .eq('id', approvalRequest.organization_id);

        // Log approval in history
        await this._addApprovalHistory(
            approvalRequestId, 
            approvalRequest.organization_id, 
            'approved', 
            adminUserId,
            { notes, activateImmediately }
        );

        // Activate organization resources if requested
        if (activateImmediately) {
            await this._activateOrganizationResources(approvalRequest.organization_id);
        }

        // Notify user of approval
        await this._notifyUserOfApproval(approvalRequest);

        return {
            success: true,
            approvalRequestId,
            organizationId: approvalRequest.organization_id,
            activatedImmediately: activateImmediately
        };
    }

    /**
     * Reject organization request
     * @param {string} approvalRequestId - Approval request ID
     * @param {string} adminUserId - Admin user ID
     * @param {Object} rejectionData - Rejection details
     * @returns {Promise<Object>} Rejection result
     */
    async rejectOrganization(approvalRequestId, adminUserId, rejectionData) {
        const { reason, notes, allowResubmission = true } = rejectionData;

        // Validate admin permissions
        await this._validateApprovalPermissions(adminUserId, 'reject');

        // Get approval request
        const { data: approvalRequest } = await this.supabase
            .from('organization_approval_requests')
            .select(`
                *,
                organizations(id, name, status, approval_status)
            `)
            .eq('id', approvalRequestId)
            .eq('status', 'pending')
            .single();

        if (!approvalRequest) {
            throw new Error('Approval request not found or already processed');
        }

        // Update approval request
        await this.supabase
            .from('organization_approval_requests')
            .update({
                status: 'rejected',
                rejected_by: adminUserId,
                rejected_at: new Date().toISOString(),
                rejection_reason: reason,
                internal_notes: notes
            })
            .eq('id', approvalRequestId);

        // Update organization status
        const newOrgStatus = allowResubmission ? 'pending_approval' : 'rejected';
        await this.supabase
            .from('organizations')
            .update({
                approval_status: 'rejected',
                status: newOrgStatus
            })
            .eq('id', approvalRequest.organization_id);

        // Log rejection in history
        await this._addApprovalHistory(
            approvalRequestId,
            approvalRequest.organization_id,
            'rejected',
            adminUserId,
            { reason, notes, allowResubmission }
        );

        // Notify user of rejection
        await this._notifyUserOfRejection(approvalRequest, reason);

        return {
            success: true,
            approvalRequestId,
            organizationId: approvalRequest.organization_id,
            allowResubmission
        };
    }

    /**
     * Get pending approval requests for admin dashboard
     * @param {Object} filters - Filter criteria
     * @returns {Promise<Array>} Pending requests
     */
    async getPendingApprovals(filters = {}) {
        const {
            limit = 50,
            offset = 0,
            priority,
            industryFilter,
            organizationType,
            sortBy = 'submitted_at',
            sortOrder = 'desc'
        } = filters;

        let query = this.supabase
            .from('organization_approval_requests')
            .select(`
                *,
                organizations(
                    id, name, industry, organization_type, 
                    company_size, annual_revenue, created_at
                ),
                users(id, full_name, email)
            `)
            .eq('status', 'pending');

        // Apply filters
        if (priority) query = query.eq('priority', priority);
        if (industryFilter) query = query.eq('organizations.industry', industryFilter);
        if (organizationType) query = query.eq('organizations.organization_type', organizationType);

        // Apply sorting and pagination
        query = query
            .order(sortBy, { ascending: sortOrder === 'asc' })
            .range(offset, offset + limit - 1);

        const { data, error } = await query;
        if (error) throw error;

        return data || [];
    }

    /**
     * Get approval status for a specific organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Approval status
     */
    async getApprovalStatus(organizationId) {
        const { data: approvalRequest } = await this.supabase
            .from('organization_approval_requests')
            .select(`
                *,
                organizations(name, status, approval_status)
            `)
            .eq('organization_id', organizationId)
            .order('created_at', { ascending: false })
            .limit(1)
            .single();

        if (!approvalRequest) {
            return { status: 'not_found', message: 'No approval request found' };
        }

        return {
            status: approvalRequest.status,
            submittedAt: approvalRequest.submitted_at,
            expiresAt: approvalRequest.expires_at,
            approvedBy: approvalRequest.approved_by,
            approvedAt: approvalRequest.approved_at,
            rejectedBy: approvalRequest.rejected_by,
            rejectedAt: approvalRequest.rejected_at,
            rejectionReason: approvalRequest.rejection_reason,
            organization: approvalRequest.organizations
        };
    }

    // Private helper methods
    async _validateApprovalPermissions(userId, action) {
        const { data: permissions } = await this.supabase
            .from('organization_approval_permissions')
            .select('*')
            .eq('user_id', userId)
            .eq('is_active', true)
            .single();

        if (!permissions) {
            throw new Error('User does not have approval permissions');
        }

        const permissionField = `can_${action}_organizations`;
        if (!permissions[permissionField]) {
            throw new Error(`User does not have permission to ${action} organizations`);
        }

        return permissions;
    }

    async _activateOrganizationResources(organizationId) {
        // Provision Twilio resources
        await this.organizationService.setupOrganizationRBAC(organizationId, null, {
            enableVoicemail: true
        });

        // Additional resource provisioning logic here
        return true;
    }

    async _addApprovalHistory(approvalRequestId, organizationId, action, userId, metadata = {}) {
        await this.supabase
            .from('organization_approval_history')
            .insert({
                approval_request_id: approvalRequestId,
                organization_id: organizationId,
                action,
                performed_by: userId,
                metadata
            });
    }

    async _notifyAdminsOfPendingApproval(approvalRequest, organization) {
        // Get admin users with approval permissions
        const { data: adminUsers } = await this.supabase
            .from('organization_approval_permissions')
            .select('users(*)')
            .eq('can_approve_organizations', true)
            .eq('is_active', true);

        for (const admin of adminUsers || []) {
            await this.notificationService.createFromTemplate(
                'organization_approval_requested',
                null, // System-wide notification
                {
                    organization_name: organization.name,
                    user_name: approvalRequest.user_name || 'Unknown',
                    user_email: approvalRequest.user_email || 'Unknown'
                },
                admin.users.id
            );
        }
    }

    async _notifyUserOfApproval(approvalRequest) {
        await this.notificationService.createFromTemplate(
            'organization_approved',
            approvalRequest.organization_id,
            {
                organization_name: approvalRequest.organizations.name
            },
            approvalRequest.user_id
        );
    }

    async _notifyUserOfRejection(approvalRequest, reason) {
        await this.notificationService.createFromTemplate(
            'organization_rejected',
            approvalRequest.organization_id,
            {
                organization_name: approvalRequest.organizations.name,
                rejection_reason: reason
            },
            approvalRequest.user_id
        );
    }
}

export default OrganizationApprovalService;
```

### 2.2 Enhanced OnboardingService Integration

```javascript
// Modification to OnboardingService.createComprehensiveOrganization()
// Replace lines 358-381 with pending approval flow

async createComprehensiveOrganization(userId, organizationData) {
    try {
        // ... existing validation code ...

        // Create organization in pending approval status
        const { data: newOrg, error: createError } = await this.supabase
            .from('organizations')
            .insert({
                name,
                organization_type: type,
                industry,
                company_size,
                annual_revenue,
                website_url,
                headquarters_location,
                target_market,
                company_description: company_description || null,
                status: 'pending_approval',        // Changed from 'active'
                approval_status: 'pending_approval', // New field
                owner_user_id: userId,
                submitted_for_approval_at: new Date().toISOString()
            })
            .select()
            .single();

        if (createError) {
            throw new Error(`Failed to create organization: ${createError.message}`);
        }

        organization = newOrg;

        // Create customer and marketing profiles as before
        // ... existing profile creation code ...

        // DO NOT set up RBAC or provision resources yet
        // These will be done upon approval

        // Create approval request
        const approvalService = new OrganizationApprovalService();
        await approvalService.submitForApproval(organization.id, userId, {
            businessJustification: organizationData.business_justification,
            useCaseDescription: organizationData.use_case_description,
            expectedMonthlyUsage: organizationData.expected_monthly_usage,
            complianceRequirements: organizationData.compliance_requirements || []
        });

        // Update user onboarding status to pending approval
        await this.supabase
            .from('users')
            .update({
                onboarding_status: 'pending_approval'
            })
            .eq('id', userId);

        // Return organization in pending state
        return {
            organization,
            customer_profile: customerProfileResult,
            marketing_profile: marketingProfileResult,
            approval_status: 'pending_approval',
            message: 'Organization submitted for approval. You will be notified when approved.',
            user_profile: {
                id: user.id,
                email: user.email,
                full_name: user.full_name,
                onboarding_completed: false
            }
        };

    } catch (error) {
        // ... error handling ...
    }
}
```

## 3. API Endpoints Design

### 3.1 Admin Approval Management Endpoints

```javascript
// src/domains/organizations/routes/approval-routes.js

import express from 'express';
import { requirePermission } from '../../../shared/middleware/auth.js';
import OrganizationApprovalService from '../services/OrganizationApprovalService.js';

const router = express.Router();
const approvalService = new OrganizationApprovalService();

/**
 * @route GET /api/v1/organizations/approvals/pending
 * @description Get all pending organization approval requests
 * @access Admin with approval permissions
 */
router.get('/pending', requirePermission('organizations:approve'), async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            priority,
            industry,
            organizationType,
            sortBy = 'submitted_at',
            sortOrder = 'desc'
        } = req.query;

        const offset = (parseInt(page) - 1) * parseInt(limit);
        
        const pendingRequests = await approvalService.getPendingApprovals({
            limit: parseInt(limit),
            offset,
            priority,
            industryFilter: industry,
            organizationType,
            sortBy,
            sortOrder
        });

        res.json({
            success: true,
            data: pendingRequests,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: pendingRequests.length
            }
        });
    } catch (error) {
        console.error('Error fetching pending approvals:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch pending approvals',
            details: error.message
        });
    }
});

/**
 * @route POST /api/v1/organizations/approvals/:requestId/approve
 * @description Approve an organization request
 * @access Admin with approval permissions
 */
router.post('/:requestId/approve', requirePermission('organizations:approve'), async (req, res) => {
    try {
        const { requestId } = req.params;
        const { notes, activateImmediately = true } = req.body;
        const adminUserId = req.user.id;

        const result = await approvalService.approveOrganization(requestId, adminUserId, {
            notes,
            activateImmediately
        });

        res.json({
            success: true,
            message: 'Organization approved successfully',
            data: result
        });
    } catch (error) {
        console.error('Error approving organization:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to approve organization',
            details: error.message
        });
    }
});

/**
 * @route POST /api/v1/organizations/approvals/:requestId/reject
 * @description Reject an organization request
 * @access Admin with approval permissions
 */
router.post('/:requestId/reject', requirePermission('organizations:approve'), async (req, res) => {
    try {
        const { requestId } = req.params;
        const { reason, notes, allowResubmission = true } = req.body;
        const adminUserId = req.user.id;

        if (!reason) {
            return res.status(400).json({
                success: false,
                error: 'Rejection reason is required'
            });
        }

        const result = await approvalService.rejectOrganization(requestId, adminUserId, {
            reason,
            notes,
            allowResubmission
        });

        res.json({
            success: true,
            message: 'Organization rejected successfully',
            data: result
        });
    } catch (error) {
        console.error('Error rejecting organization:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to reject organization',
            details: error.message
        });
    }
});

/**
 * @route GET /api/v1/organizations/approvals/:requestId
 * @description Get specific approval request details
 * @access Admin with approval permissions
 */
router.get('/:requestId', requirePermission('organizations:approve'), async (req, res) => {
    try {
        const { requestId } = req.params;
        
        const { data: approvalRequest } = await approvalService.supabase
            .from('organization_approval_requests')
            .select(`
                *,
                organizations(*),
                users(id, full_name, email),
                approval_history:organization_approval_history(
                    action, performed_at, reason, notes,
                    performed_by_user:users!organization_approval_history_performed_by_fkey(full_name, email)
                )
            `)
            .eq('id', requestId)
            .single();

        if (!approvalRequest) {
            return res.status(404).json({
                success: false,
                error: 'Approval request not found'
            });
        }

        res.json({
            success: true,
            data: approvalRequest
        });
    } catch (error) {
        console.error('Error fetching approval request:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch approval request',
            details: error.message
        });
    }
});

/**
 * @route POST /api/v1/organizations/approvals/bulk-approve
 * @description Bulk approve multiple organization requests
 * @access Admin with bulk approval permissions
 */
router.post('/bulk-approve', requirePermission('organizations:bulk_approve'), async (req, res) => {
    try {
        const { requestIds, notes, activateImmediately = true } = req.body;
        const adminUserId = req.user.id;

        if (!Array.isArray(requestIds) || requestIds.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Request IDs array is required'
            });
        }

        const results = [];
        const errors = [];

        for (const requestId of requestIds) {
            try {
                const result = await approvalService.approveOrganization(requestId, adminUserId, {
                    notes,
                    activateImmediately
                });
                results.push({ requestId, ...result });
            } catch (error) {
                errors.push({ requestId, error: error.message });
            }
        }

        res.json({
            success: true,
            message: `Bulk approval completed: ${results.length} approved, ${errors.length} failed`,
            data: {
                approved: results,
                failed: errors
            }
        });
    } catch (error) {
        console.error('Error in bulk approval:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to process bulk approval',
            details: error.message
        });
    }
});

export default router;
```

### 3.2 User Status Checking Endpoints

```javascript
// src/domains/organizations/routes/user-approval-routes.js

/**
 * @route GET /api/v1/organizations/my-approval-status
 * @description Get approval status for current user's organization
 * @access Authenticated user
 */
router.get('/my-approval-status', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Get user's organization
        const { data: userOrganization } = await supabase
            .from('organizations')
            .select('id, name, status, approval_status')
            .eq('owner_user_id', userId)
            .single();

        if (!userOrganization) {
            return res.status(404).json({
                success: false,
                error: 'No organization found for user'
            });
        }

        const approvalStatus = await approvalService.getApprovalStatus(userOrganization.id);

        res.json({
            success: true,
            data: {
                organization: userOrganization,
                approval: approvalStatus
            }
        });
    } catch (error) {
        console.error('Error fetching user approval status:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch approval status',
            details: error.message
        });
    }
});
```

## 4. Middleware Enhancements

### 4.1 Enhanced Organization Middleware

```javascript
// src/shared/middleware/organization.js - Enhanced version

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Middleware to require organization context with approval status check
 */
export const requireOrganization = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    // Get organization from user context
    if (req.user.organization_id) {
      const { data: organization, error } = await supabase
        .from('organizations')
        .select('*, approval_status')
        .eq('id', req.user.organization_id)
        .single();

      if (error || !organization) {
        return res.status(404).json({
          success: false,
          error: 'Organization not found'
        });
      }

      // Check approval status
      if (organization.approval_status === 'pending_approval') {
        return res.status(403).json({
          success: false,
          error: 'Organization is pending approval',
          details: {
            status: 'pending_approval',
            message: 'Your organization is currently under review. You will be notified when approved.',
            organization_id: organization.id,
            organization_name: organization.name
          }
        });
      }

      if (organization.approval_status === 'rejected') {
        return res.status(403).json({
          success: false,
          error: 'Organization has been rejected',
          details: {
            status: 'rejected',
            message: 'Your organization request has been rejected. Please contact support for more information.',
            organization_id: organization.id,
            organization_name: organization.name
          }
        });
      }

      req.organization = organization;
      return next();
    }

    return res.status(400).json({
      success: false,
      error: 'No organization associated with user'
    });
  } catch (error) {
    console.error('Error in requireOrganization middleware:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
};

/**
 * Middleware to allow access to pending organizations (for status checking)
 */
export const allowPendingOrganization = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    if (req.user.organization_id) {
      const { data: organization, error } = await supabase
        .from('organizations')
        .select('*, approval_status')
        .eq('id', req.user.organization_id)
        .single();

      if (error || !organization) {
        return res.status(404).json({
          success: false,
          error: 'Organization not found'
        });
      }

      req.organization = organization;
      req.isPendingApproval = organization.approval_status === 'pending_approval';
      req.isRejected = organization.approval_status === 'rejected';
      
      return next();
    }

    return res.status(400).json({
      success: false,
      error: 'No organization associated with user'
    });
  } catch (error) {
    console.error('Error in allowPendingOrganization middleware:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
};
```

## 5. Notification Workflow Design

### 5.1 Notification Service Integration

```javascript
// src/domains/notifications/services/OrganizationApprovalNotificationService.js

class OrganizationApprovalNotificationService {
    constructor() {
        this.notificationService = new NotificationService();
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
    }

    /**
     * Send approval request notification to admins
     */
    async notifyAdminsOfPendingRequest(approvalRequest, organization, user) {
        // Get all users with approval permissions
        const { data: approvalAdmins } = await this.supabase
            .from('organization_approval_permissions')
            .select('user_id, users(id, email, full_name)')
            .eq('can_approve_organizations', true)
            .eq('is_active', true);

        const notifications = [];
        
        for (const admin of approvalAdmins || []) {
            const notification = await this.notificationService.createFromTemplate(
                'organization_approval_requested',
                null, // System-wide notification
                {
                    organization_name: organization.name,
                    user_name: user.full_name || user.email,
                    user_email: user.email,
                    industry: organization.industry,
                    organization_type: organization.organization_type,
                    submitted_date: new Date(approvalRequest.submitted_at).toLocaleDateString(),
                    request_id: approvalRequest.id
                },
                admin.users.id,
                {
                    actionUrl: `/admin/approvals/${approvalRequest.id}`,
                    actionLabel: 'Review Request'
                }
            );
            notifications.push(notification);
        }

        return notifications;
    }

    /**
     * Send approval confirmation to user
     */
    async notifyUserOfApproval(approvalRequest, organization, approvedBy) {
        return await this.notificationService.createFromTemplate(
            'organization_approved',
            organization.id,
            {
                organization_name: organization.name,
                approved_date: new Date().toLocaleDateString(),
                approved_by_name: approvedBy.full_name || 'System Administrator'
            },
            approvalRequest.user_id,
            {
                actionUrl: `/dashboard`,
                actionLabel: 'Access Dashboard'
            }
        );
    }

    /**
     * Send rejection notification to user
     */
    async notifyUserOfRejection(approvalRequest, organization, rejectionReason, rejectedBy) {
        return await this.notificationService.createFromTemplate(
            'organization_rejected',
            organization.id,
            {
                organization_name: organization.name,
                rejection_reason: rejectionReason,
                rejected_date: new Date().toLocaleDateString(),
                rejected_by_name: rejectedBy.full_name || 'System Administrator'
            },
            approvalRequest.user_id,
            {
                actionUrl: `/support`,
                actionLabel: 'Contact Support'
            }
        );
    }

    /**
     * Send expiration warning notifications
     */
    async notifyExpiringRequests() {
        const threeDaysFromNow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
        
        // Get requests expiring in 3 days
        const { data: expiringRequests } = await this.supabase
            .from('organization_approval_requests')
            .select(`
                *,
                organizations(name),
                users(email, full_name)
            `)
            .eq('status', 'pending')
            .lt('expires_at', threeDaysFromNow.toISOString())
            .gt('expires_at', new Date().toISOString());

        const notifications = [];
        
        for (const request of expiringRequests || []) {
            const daysRemaining = Math.ceil(
                (new Date(request.expires_at) - new Date()) / (1000 * 60 * 60 * 24)
            );

            // Notify admins
            const adminNotification = await this.notificationService.createFromTemplate(
                'organization_approval_expiring',
                null,
                {
                    organization_name: request.organizations.name,
                    days_remaining: daysRemaining,
                    user_name: request.users.full_name || request.users.email
                },
                null, // Admin notification
                {
                    actionUrl: `/admin/approvals/${request.id}`,
                    actionLabel: 'Review Now'
                }
            );
            notifications.push(adminNotification);
        }

        return notifications;
    }
}
```

## 6. Implementation Sequence and Migration Strategy

### 6.1 Phase 1: Database Schema Setup

```sql
-- Migration 052: Create organization approval system
-- File: migrations/052_create_organization_approval_system.sql

-- 1. Create approval tables
CREATE TABLE IF NOT EXISTS organization_approval_requests (
    -- [Complete table definition from section 1.1]
);

CREATE TABLE IF NOT EXISTS organization_approval_history (
    -- [Complete table definition from section 1.1]
);

CREATE TABLE IF NOT EXISTS organization_approval_permissions (
    -- [Complete table definition from section 1.1]
);

-- 2. Update organizations table
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'approved' 
CHECK (approval_status IN ('pending_approval', 'approved', 'rejected'));

-- 3. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_approval_requests_status ON organization_approval_requests(status);
CREATE INDEX IF NOT EXISTS idx_approval_requests_org_id ON organization_approval_requests(organization_id);
CREATE INDEX IF NOT EXISTS idx_approval_history_request_id ON organization_approval_history(approval_request_id);
CREATE INDEX IF NOT EXISTS idx_approval_permissions_user_id ON organization_approval_permissions(user_id);

-- 4. Create RLS policies
ALTER TABLE organization_approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_approval_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_approval_permissions ENABLE ROW LEVEL SECURITY;

-- 5. Grant initial approval permissions to master admins
INSERT INTO organization_approval_permissions (user_id, can_approve_organizations, can_reject_organizations, can_view_all_requests)
SELECT id, true, true, true 
FROM users 
WHERE system_role = 'master_admin'
ON CONFLICT DO NOTHING;

-- 6. Add notification types
INSERT INTO notification_types (name, display_name, description, severity, template_subject, template_body, is_active) VALUES
-- [Complete notification types from section 1.3]
ON CONFLICT (name) DO NOTHING;
```

### 6.2 Phase 2: Service Layer Implementation

**Week 1-2**: 
- Implement [`OrganizationApprovalService`](src/domains/organizations/services/OrganizationApprovalService.js)
- Create unit tests for core approval functionality
- Implement notification service integration

**Week 3**: 
- Modify [`OnboardingService.createComprehensiveOrganization()`](src/domains/onboarding/services/OnboardingService.js:219)
- Update [`OrganizationService.createOrganization()`](src/domains/organizations/services/OrganizationService.js:314)
- Implement backward compatibility for existing organizations

### 6.3 Phase 3: API and Middleware Updates

**Week 4**:
- Implement approval API endpoints
- Update organization middleware
- Create admin dashboard endpoints

**Week 5**:
- Integration testing
- Performance optimization
- Security audit

### 6.4 Phase 4: Frontend Integration Support

**Week 6**:
- API documentation
- Frontend integration guides
- Admin dashboard specifications

## 7. Error Handling and Edge Cases

### 7.1 Comprehensive Error Scenarios

```javascript
// Error handling patterns for approval system

class ApprovalSystemErrorHandler {
    static handleApprovalErrors(error, context) {
        const errorMap = {
            'ORGANIZATION_NOT_FOUND': {
                status: 404,
                message: 'Organization not found',
                userMessage: 'The organization you are looking for does not exist.'
            },
            'APPROVAL_REQUEST_NOT_FOUND': {
                status: 404,
                message: 'Approval request not found',
                userMessage: 'This approval request no longer exists or has been processed.'
            },
            'INSUFFICIENT_PERMISSIONS': {
                status: 403,
                message: 'Insufficient approval permissions',
                userMessage: 'You do not have permission to perform this approval action.'
            },
            'REQUEST_ALREADY_PROCESSED': {
                status: 409,
                message: 'Request already processed',
                userMessage: 'This approval request has already been approved or rejected.'
            },
            'REQUEST_EXPIRED': {
                status: 410,
                message: 'Request has expired',
                userMessage: 'This approval request has expired. Please submit a new request.'
            },
            'ORGANIZATION_PENDING_APPROVAL': {
                status: 403,
                message: 'Organization pending approval',
                userMessage: 'Your organization is currently under review. Please wait for approval.',
                retryAfter: '24 hours'
            },
            'ORGANIZATION_REJECTED': {
                status: 403,
                message: 'Organization has been rejected',
                userMessage: 'Your organization request has been rejected. Please contact support.',
                supportContact: true
            },
            'RESOURCE_PROVISIONING_FAILED': {
                status: 500,
                message: 'Failed to provision organization resources',
                userMessage: 'Organization was approved but resource setup failed. Support has been notified.'
            }
        };

        const errorInfo = errorMap[error.code] || {
            status: 500,
            message: 'Internal server error',
            userMessage: 'An unexpected error occurred. Please try again later.'
        };

        return {
            ...errorInfo,
            context,
            timestamp: new Date().toISOString(),
            errorId: crypto.randomUUID()
        };
    }

    static async handleResourceProvisioningFailure(organizationId, approvalRequestId, error) {
        // Log failure for admin attention
        await this.logCriticalError({
            type: 'RESOURCE_PROVISIONING_FAILED',
            organizationId,
            approvalRequestId,
            error: error.message,
            requiresManualIntervention: true
        });

        // Revert organization to pending state
        await supabase
            .from('organizations')
            .update({
                status: 'pending_setup',
                approval_status: 'approved' // Keep approved status
            })
            .eq('id', organizationId);

        // Notify admins of provisioning failure
        await this.notifyAdminsOfProvisioningFailure(organizationId, error);
    }
}
```

### 7.2 Cleanup and Rollback Procedures

```javascript
class ApprovalSystemCleanup {
    /**
     * Clean up expired approval requests
     */
    static async cleanupExpiredRequests() {
        const now = new Date().toISOString();
        
        // Find expired requests
        const { data: expiredRequests } = await supabase
            .from('organization_approval_requests')
            .select('id, organization_id')
            .eq('status', 'pending')
            .lt('expires_at', now);

        for (const request of expiredRequests || []) {
            // Update request status
            await supabase
                .from('organization_approval_requests')
                .update({ status: 'expired' })
                .eq('id', request.id);

            // Update organization status
            await supabase
                .from('organizations')
                .update({ 
                    status: 'expired',
                    approval_status: 'expired'
                })
                .eq('id', request.organization_id);

            // Log expiration
            await supabase
                .from('organization_approval_history')
                .insert({
                    approval_request_id: request.id,
                    organization_id: request.organization_id,
                    action: 'expired',
                    performed_by: null // System action
                });
        }

        return expiredRequests?.length || 0;
    }

    /**
     * Rollback failed approval
     */
    static async rollbackFailedApproval(organizationId, approvalRequestId) {
        try {
            // Revert organization status
            await supabase
                .from('organizations')
                .update({
                    status: 'pending_approval',
                    approval_status: 'pending_approval',
                    approved_by: null,
                    approved_at: null
                })
                .eq('id', organizationId);

            // Revert approval request
            await supabase
                .from('organization_approval_requests')
                .update({
                    status: 'pending',
                    approved_by: null,
                    approved_at: null
                })
                .eq('id', approvalRequestId);

            // Clean up any partially provisioned resources
            await this.cleanupPartialResources(organizationId);

            return { success: true };
        } catch (error) {
            console.error('Rollback failed:', error);
            throw error;
        }
    }
}
```

## 8. Security Considerations

### 8.1 Access Control and Permissions

```javascript
// Enhanced permission validation
class ApprovalSecurityService {
    static async validateApprovalAccess(userId, action, organizationId = null) {
        // Check user system role
        const { data: user } = await supabase
            .from('users')
            .select('system_role')
            .eq('id', userId)
            .single();

        if (!user) throw new Error('User not found');

        // Master admins have all permissions
        if (user.system_role === 'master_admin') {
            return { allowed: true, level: 'master_admin' };
        }

        // Check specific approval permissions
        const { data: permissions } = await supabase
            .from('organization_approval_permissions')
            .select('*')
            .eq('user_id', userId)
            .eq('is_active', true)
            .single();

        if (!permissions) {
            throw new Error('No approval permissions found');
        }

        // Validate specific action
        const actionPermissions = {
            'approve': permissions.can_approve_organizations,
            'reject': permissions.can_reject_organizations,
            'view': permissions.can_view_all_requests,
            'bulk_approve': permissions.can_bulk_approve
        };

        if (!actionPermissions[action]) {
            throw new Error(`Insufficient permissions for action: ${action}`);
        }

        // Check industry/type restrictions
        if (organizationId && (permissions.industry_restrictions?.length > 0 || permissions.organization_type_restrictions?.length > 0)) {
            const { data: org } = await supabase
                .from('organizations')
                .select('industry, organization_type')
                .eq('id', organizationId)
                .single();

            if (permissions.industry_restrictions?.length > 0 && 
                !permissions.industry_restrictions.includes(org.industry)) {
                throw new Error('Industry restriction violation');
            }

            if (permissions.organization_type_restrictions?.length > 0 && 
                !permissions.organization_type_restrictions.includes(org.organization_type)) {
                throw new Error('Organization type restriction violation');
            }
        }

        return { allowed: true, level: 'admin', restrictions: permissions };
    }

    static async auditApprovalAction(userId, action, targetId, metadata = {}) {
        // Log all approval actions for audit trail
        await supabase
            .from('approval_audit_log')
            .insert({
                user_id: userId,
                action,
                target_id: targetId,
                metadata,
                ip_address: metadata.ipAddress,
                user_agent: metadata.userAgent,
                timestamp: new Date().toISOString()
            });
    }
}
```

## 9. Performance Optimization

### 9.1 Database Optimization

```sql
-- Optimized indexes for approval system performance
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_approval_requests_status_priority 
ON organization_approval_requests(status, priority) 
WHERE status = 'pending';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_approval_requests_expires_at 
ON organization_approval_requests(expires_at) 
WHERE status = 'pending';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_organizations_approval_status 
ON organizations(approval_status, created_at);

-- Partial indexes for common queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_pending_approvals_by_industry 
ON organization_approval_requests(status) 
INCLUDE (organization_id, submitted_at, priority)
WHERE status = 'pending';
```

### 9.2 Caching Strategy

```javascript
// Redis caching for approval data
class ApprovalCacheService {
    constructor() {
        this.redis = new Redis(process.env.REDIS_URL);
        this.TTL = {
            PENDING_COUNT: 300, // 5 minutes
            APPROVAL_PERMISSIONS: 3600, // 1 hour
            ORGANIZATION_STATUS: 1800 // 30 minutes
        };
    }

    async cachePendingApprovalCount() {
        const count = await this.supabase
            .from('organization_approval_requests')
            .select('id', { count: 'exact' })
            .eq('status', 'pending');

        await this.redis.setex('pending_approval_count', this.TTL.PENDING_COUNT, count.count);
        return count.count;
    }

    async getCachedPendingCount() {
        const cached = await this.redis.get('pending_approval_count');
        if (cached) return parseInt(cached);
        
        return await this.cachePendingApprovalCount();
    }
}
```

## 10. Monitoring and Analytics

### 10.1 Approval Metrics Dashboard

```javascript
class ApprovalAnalyticsService {
    async getApprovalMetrics(timeRange = '7d') {
        const since = new Date(Date.now() - this.parseTimeRange(timeRange));
        
        const metrics = await Promise.all([
            this.getPendingRequestsCount(),
            this.getApprovalRate(since),
            this.getAverageApprovalTime(since),
            this.getTopRejectionReasons(since),
            this.getApprovalsByAdmin(since)
        ]);

        return {
            pending_requests: metrics[0],
            approval_rate: metrics[1],
            average_approval_time_hours: metrics[2],
            top_rejection_reasons: metrics[3],
            approvals_by_admin: metrics[4],
            generated_at: new Date().toISOString()
        };
    }

    async generateApprovalReport(startDate, endDate) {
        // Generate comprehensive approval activity report
        const report = {
            period: { start: startDate, end: endDate },
            summary: await this.getApprovalSummary(startDate, endDate),
            trends: await this.getApprovalTrends(startDate, endDate),
            performance: await this.getAdminPerformance(startDate, endDate),
            issues: await this.getApprovalIssues(startDate, endDate)
        };

        return report;
    }
}
```

## Conclusion

This comprehensive manual approval system architecture provides:

1. **Seamless Integration**: Works with existing organization creation workflows
2. **Robust Approval Workflow**: Complete lifecycle management from submission to activation
3. **Admin Dashboard Support**: Rich APIs for building admin interfaces
4. **Security & Audit**: Comprehensive logging and permission management
5. **Performance Optimized**: Efficient database design and caching strategies
6. **Scalable Design**: Supports bulk operations and high-volume approval workflows
7. **User Experience**: Clear status communication and notification system
8. **Backward Compatibility**: Existing organizations remain unaffected

The system can be implemented in phases, allowing for gradual rollout and testing while maintaining existing functionality. All components are designed to integrate seamlessly with the current ClearVoice backend infrastructure.