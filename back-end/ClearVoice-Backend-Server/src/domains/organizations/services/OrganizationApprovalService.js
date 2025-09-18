import { createClient } from '@supabase/supabase-js';
import { debugLog, shouldLog, LOG_LEVELS } from '../../../shared/logging-config.js';
import NotificationService from '../../notifications/services/NotificationService.js';
import OrganizationService from './OrganizationService.js';

/**
 * Organization Approval Error Class
 * Custom error class for organization approval operations
 */
class OrganizationApprovalError extends Error {
    constructor(message, code, details = {}) {
        super(message);
        this.name = 'OrganizationApprovalError';
        this.code = code;
        this.details = details;
    }
}

/**
 * OrganizationApprovalService - Core approval workflow management service
 * Handles the complete organization approval process including requests, decisions,
 * resource provisioning, notifications, and audit trail management.
 */
class OrganizationApprovalService {
    constructor(supabase = null, logger = null, notificationService = null, organizationService = null) {
        // Initialize services - allow dependency injection for testing
        this.supabase = supabase || this._initializeSupabase();
        this.logger = logger || console;
        this.notificationService = notificationService || new NotificationService();
        this.organizationService = organizationService || new OrganizationService();
        
        // Error codes for different approval scenarios
        this.ERROR_CODES = {
            INVALID_INPUT: 'INVALID_INPUT',
            PERMISSION_DENIED: 'PERMISSION_DENIED',
            ORGANIZATION_NOT_FOUND: 'ORGANIZATION_NOT_FOUND',
            REQUEST_NOT_FOUND: 'REQUEST_NOT_FOUND',
            REQUEST_ALREADY_EXISTS: 'REQUEST_ALREADY_EXISTS',
            INVALID_STATUS_TRANSITION: 'INVALID_STATUS_TRANSITION',
            PROVISIONING_FAILED: 'PROVISIONING_FAILED',
            NOTIFICATION_FAILED: 'NOTIFICATION_FAILED',
            DATABASE_ERROR: 'DATABASE_ERROR'
        };
    }

    /**
     * Initialize Supabase client
     * @private
     */
    _initializeSupabase() {
        if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
            throw new OrganizationApprovalError(
                'Missing required environment variables for Supabase connection',
                this.ERROR_CODES.DATABASE_ERROR
            );
        }

        return createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
    }

    // =====================================================
    // APPROVAL REQUEST MANAGEMENT
    // =====================================================

    /**
     * Submit approval request for an organization
     * @param {string} organizationId - Organization ID
     * @param {string} submittedByUserId - User ID submitting the request
     * @param {Object} requestData - Request data
     * @param {string} requestData.businessJustification - Business justification
     * @param {string} requestData.useCaseDescription - Use case description
     * @param {Object} requestData.expectedMonthlyUsage - Expected usage metrics
     * @param {string[]} requestData.complianceRequirements - Compliance requirements
     * @param {string} requestData.priority - Request priority (low, normal, high, urgent)
     * @param {Object} requestData.metadata - Additional metadata
     * @returns {Promise<Object>} Created approval request
     */
    async submitApprovalRequest(organizationId, submittedByUserId, requestData) {
        try {
            debugLog('Submitting approval request', { organizationId, submittedByUserId });

            // Input validation
            if (!organizationId || !submittedByUserId) {
                throw new OrganizationApprovalError(
                    'Organization ID and submitted by user ID are required',
                    this.ERROR_CODES.INVALID_INPUT
                );
            }

            // Verify organization exists
            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, status')
                .eq('id', organizationId)
                .single();

            if (orgError || !organization) {
                throw new OrganizationApprovalError(
                    'Organization not found',
                    this.ERROR_CODES.ORGANIZATION_NOT_FOUND,
                    { organizationId }
                );
            }

            // Check if there's already a pending request
            const { data: existingRequest } = await this.supabase
                .from('organization_approval_requests')
                .select('id, status')
                .eq('organization_id', organizationId)
                .eq('status', 'pending')
                .single();

            if (existingRequest) {
                throw new OrganizationApprovalError(
                    'A pending approval request already exists for this organization',
                    this.ERROR_CODES.REQUEST_ALREADY_EXISTS,
                    { existingRequestId: existingRequest.id }
                );
            }

            // Create approval request
            const requestPayload = {
                organization_id: organizationId,
                submitted_by: submittedByUserId,
                status: 'pending',
                priority: requestData.priority || 'normal',
                business_justification: requestData.businessJustification,
                use_case_description: requestData.useCaseDescription,
                expected_monthly_usage: requestData.expectedMonthlyUsage || {},
                compliance_requirements: requestData.complianceRequirements || [],
                metadata: requestData.metadata || {},
                expires_at: requestData.expiresAt || this._calculateDefaultExpiry()
            };

            const { data: approvalRequest, error: createError } = await this.supabase
                .from('organization_approval_requests')
                .insert(requestPayload)
                .select()
                .single();

            if (createError) {
                throw new OrganizationApprovalError(
                    `Failed to create approval request: ${createError.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            // Update organization status to pending approval
            await this.supabase
                .from('organizations')
                .update({
                    status: 'pending_approval',
                    approval_submitted_at: new Date().toISOString()
                })
                .eq('id', organizationId);

            // Add history entry
            await this._addApprovalHistoryEntry(
                approvalRequest.id,
                organizationId,
                'submitted',
                submittedByUserId,
                null,
                'pending',
                'Approval request submitted',
                requestData.businessJustification
            );

            // Send notification to admins
            await this._notifyAdminsOfNewRequest(approvalRequest, organization);

            debugLog('Approval request submitted successfully', { requestId: approvalRequest.id });

            return {
                success: true,
                request: approvalRequest
            };

        } catch (error) {
            this.logger.error('Failed to submit approval request:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    /**
     * Get approval request for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object|null>} Approval request or null
     */
    async getApprovalRequest(organizationId) {
        try {
            debugLog('Getting approval request', { organizationId });

            const { data, error } = await this.supabase
                .from('organization_approval_requests')
                .select(`
                    *,
                    submitted_by_user:users!organization_approval_requests_submitted_by_fkey(id, email, full_name),
                    reviewed_by_user:users!organization_approval_requests_reviewed_by_fkey(id, email, full_name),
                    organization:organizations(id, name, industry, organization_type)
                `)
                .eq('organization_id', organizationId)
                .order('created_at', { ascending: false })
                .limit(1)
                .single();

            if (error && error.code !== 'PGRST116') { // Not found
                throw new OrganizationApprovalError(
                    `Failed to get approval request: ${error.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            return data || null;

        } catch (error) {
            this.logger.error('Failed to get approval request:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    /**
     * Get all pending approval requests with filtering and pagination
     * @param {Object} filters - Filter criteria
     * @param {string} filters.priority - Priority filter
     * @param {string} filters.industry - Industry filter
     * @param {number} filters.limit - Limit results (default: 50)
     * @param {number} filters.offset - Offset for pagination (default: 0)
     * @returns {Promise<Array>} Array of approval requests
     */
    async getAllPendingRequests(filters = {}) {
        try {
            const { priority, industry, limit = 50, offset = 0 } = filters;
            
            debugLog('Getting all pending requests', { filters });

            let query = this.supabase
                .from('organization_approval_requests')
                .select(`
                    *,
                    submitted_by_user:users!organization_approval_requests_submitted_by_fkey(id, email, full_name),
                    organization:organizations(id, name, industry, organization_type, created_at)
                `)
                .eq('status', 'pending');

            if (priority) {
                query = query.eq('priority', priority);
            }

            if (industry) {
                query = query.eq('organization.industry', industry);
            }

            const { data, error } = await query
                .order('priority', { ascending: false })
                .order('submitted_at', { ascending: true })
                .range(offset, offset + limit - 1);

            if (error) {
                throw new OrganizationApprovalError(
                    `Failed to get pending requests: ${error.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            return data || [];

        } catch (error) {
            this.logger.error('Failed to get pending requests:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    /**
     * Update request priority
     * @param {string} requestId - Request ID
     * @param {string} priority - New priority (low, normal, high, urgent)
     * @param {string} adminUserId - Admin user ID
     * @returns {Promise<Object>} Update result
     */
    async updateRequestPriority(requestId, priority, adminUserId) {
        try {
            debugLog('Updating request priority', { requestId, priority, adminUserId });

            // Verify admin permissions
            if (!await this._canUserApproveOrganizations(adminUserId)) {
                throw new OrganizationApprovalError(
                    'User does not have permission to update request priority',
                    this.ERROR_CODES.PERMISSION_DENIED
                );
            }

            // Get current request
            const { data: currentRequest, error: getError } = await this.supabase
                .from('organization_approval_requests')
                .select('id, organization_id, priority, status')
                .eq('id', requestId)
                .single();

            if (getError || !currentRequest) {
                throw new OrganizationApprovalError(
                    'Approval request not found',
                    this.ERROR_CODES.REQUEST_NOT_FOUND
                );
            }

            if (currentRequest.status !== 'pending') {
                throw new OrganizationApprovalError(
                    'Cannot update priority of non-pending request',
                    this.ERROR_CODES.INVALID_STATUS_TRANSITION
                );
            }

            // Update priority
            const { data, error } = await this.supabase
                .from('organization_approval_requests')
                .update({ priority })
                .eq('id', requestId)
                .select()
                .single();

            if (error) {
                throw new OrganizationApprovalError(
                    `Failed to update priority: ${error.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            // Add history entry
            await this._addApprovalHistoryEntry(
                requestId,
                currentRequest.organization_id,
                'priority_changed',
                adminUserId,
                currentRequest.priority,
                priority,
                `Priority changed from ${currentRequest.priority} to ${priority}`,
                null
            );

            return {
                success: true,
                request: data
            };

        } catch (error) {
            this.logger.error('Failed to update request priority:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    // =====================================================
    // APPROVAL DECISION MANAGEMENT
    // =====================================================

    /**
     * Approve organization and trigger resource provisioning
     * @param {string} organizationId - Organization ID
     * @param {string} adminUserId - Admin user ID
     * @param {Object} approvalData - Approval data
     * @param {string} approvalData.notes - Approval notes
     * @param {Object} approvalData.metadata - Additional metadata
     * @param {boolean} approvalData.enableVoicemail - Enable voicemail provisioning
     * @param {string} approvalData.voicemailAreaCode - Voicemail area code
     * @returns {Promise<Object>} Approval result
     */
    async approveOrganization(organizationId, adminUserId, approvalData = {}) {
        const transaction = await this.supabase.rpc('begin');
        
        try {
            debugLog('Approving organization', { organizationId, adminUserId });

            // Verify admin permissions
            if (!await this._canUserApproveOrganizations(adminUserId)) {
                throw new OrganizationApprovalError(
                    'User does not have permission to approve organizations',
                    this.ERROR_CODES.PERMISSION_DENIED
                );
            }

            // Get pending request
            const { data: request, error: requestError } = await this.supabase
                .from('organization_approval_requests')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('status', 'pending')
                .single();

            if (requestError || !request) {
                throw new OrganizationApprovalError(
                    'No pending approval request found for this organization',
                    this.ERROR_CODES.REQUEST_NOT_FOUND
                );
            }

            const approvalTime = new Date().toISOString();

            // Update approval request
            const { error: updateRequestError } = await this.supabase
                .from('organization_approval_requests')
                .update({
                    status: 'approved',
                    reviewed_by: adminUserId,
                    approved_at: approvalTime,
                    review_notes: approvalData.notes,
                    metadata: { ...request.metadata, ...approvalData.metadata }
                })
                .eq('id', request.id);

            if (updateRequestError) {
                throw new OrganizationApprovalError(
                    `Failed to update approval request: ${updateRequestError.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            // Update organization status
            const { error: updateOrgError } = await this.supabase
                .from('organizations')
                .update({
                    status: 'approved',
                    approved_by: adminUserId,
                    approved_at: approvalTime,
                    approval_metadata: approvalData.metadata || {}
                })
                .eq('id', organizationId);

            if (updateOrgError) {
                throw new OrganizationApprovalError(
                    `Failed to update organization status: ${updateOrgError.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            // Add history entry
            await this._addApprovalHistoryEntry(
                request.id,
                organizationId,
                'approved',
                adminUserId,
                'pending',
                'approved',
                'Organization approved',
                approvalData.notes
            );

            // Trigger resource provisioning
            const provisioningResult = await this.triggerResourceProvisioning(
                organizationId, 
                approvalData.enableVoicemail,
                approvalData.voicemailAreaCode
            );

            // Send approval notification
            await this._notifyOrganizationApproval(organizationId, request.submitted_by, adminUserId);

            await this.supabase.rpc('commit');

            debugLog('Organization approved successfully', { organizationId, requestId: request.id });

            return {
                success: true,
                requestId: request.id,
                organizationId,
                approvedAt: approvalTime,
                provisioning: provisioningResult
            };

        } catch (error) {
            await this.supabase.rpc('rollback');
            this.logger.error('Failed to approve organization:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    /**
     * Reject organization with reason
     * @param {string} organizationId - Organization ID
     * @param {string} adminUserId - Admin user ID
     * @param {Object} rejectionData - Rejection data
     * @param {string} rejectionData.reason - Rejection reason
     * @param {string} rejectionData.notes - Additional notes
     * @param {Object} rejectionData.metadata - Additional metadata
     * @returns {Promise<Object>} Rejection result
     */
    async rejectOrganization(organizationId, adminUserId, rejectionData) {
        const transaction = await this.supabase.rpc('begin');
        
        try {
            debugLog('Rejecting organization', { organizationId, adminUserId });

            // Verify admin permissions
            if (!await this._canUserApproveOrganizations(adminUserId)) {
                throw new OrganizationApprovalError(
                    'User does not have permission to reject organizations',
                    this.ERROR_CODES.PERMISSION_DENIED
                );
            }

            if (!rejectionData.reason) {
                throw new OrganizationApprovalError(
                    'Rejection reason is required',
                    this.ERROR_CODES.INVALID_INPUT
                );
            }

            // Get pending request
            const { data: request, error: requestError } = await this.supabase
                .from('organization_approval_requests')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('status', 'pending')
                .single();

            if (requestError || !request) {
                throw new OrganizationApprovalError(
                    'No pending approval request found for this organization',
                    this.ERROR_CODES.REQUEST_NOT_FOUND
                );
            }

            const rejectionTime = new Date().toISOString();

            // Update approval request
            const { error: updateRequestError } = await this.supabase
                .from('organization_approval_requests')
                .update({
                    status: 'rejected',
                    reviewed_by: adminUserId,
                    rejected_at: rejectionTime,
                    rejection_reason: rejectionData.reason,
                    review_notes: rejectionData.notes,
                    metadata: { ...request.metadata, ...rejectionData.metadata }
                })
                .eq('id', request.id);

            if (updateRequestError) {
                throw new OrganizationApprovalError(
                    `Failed to update approval request: ${updateRequestError.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            // Update organization status
            const { error: updateOrgError } = await this.supabase
                .from('organizations')
                .update({
                    status: 'rejected',
                    rejection_reason: rejectionData.reason,
                    approval_metadata: rejectionData.metadata || {}
                })
                .eq('id', organizationId);

            if (updateOrgError) {
                throw new OrganizationApprovalError(
                    `Failed to update organization status: ${updateOrgError.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            // Add history entry
            await this._addApprovalHistoryEntry(
                request.id,
                organizationId,
                'rejected',
                adminUserId,
                'pending',
                'rejected',
                'Organization rejected',
                `${rejectionData.reason}. ${rejectionData.notes || ''}`
            );

            // Clean up any partial provisioning
            await this.rollbackPartialProvisioning(organizationId);

            // Send rejection notification
            await this._notifyOrganizationRejection(organizationId, request.submitted_by, adminUserId, rejectionData.reason);

            await this.supabase.rpc('commit');

            debugLog('Organization rejected successfully', { organizationId, requestId: request.id });

            return {
                success: true,
                requestId: request.id,
                organizationId,
                rejectedAt: rejectionTime,
                reason: rejectionData.reason
            };

        } catch (error) {
            await this.supabase.rpc('rollback');
            this.logger.error('Failed to reject organization:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    /**
     * Add note to approval request
     * @param {string} requestId - Request ID
     * @param {string} adminUserId - Admin user ID
     * @param {string} note - Note content
     * @returns {Promise<Object>} Update result
     */
    async addApprovalNote(requestId, adminUserId, note) {
        try {
            debugLog('Adding approval note', { requestId, adminUserId });

            // Verify admin permissions
            if (!await this._canUserApproveOrganizations(adminUserId)) {
                throw new OrganizationApprovalError(
                    'User does not have permission to add approval notes',
                    this.ERROR_CODES.PERMISSION_DENIED
                );
            }

            // Get current request
            const { data: request, error: getError } = await this.supabase
                .from('organization_approval_requests')
                .select('id, organization_id, internal_notes')
                .eq('id', requestId)
                .single();

            if (getError || !request) {
                throw new OrganizationApprovalError(
                    'Approval request not found',
                    this.ERROR_CODES.REQUEST_NOT_FOUND
                );
            }

            // Append note to internal notes
            const timestamp = new Date().toISOString();
            const newNote = `[${timestamp}] ${note}`;
            const updatedNotes = request.internal_notes 
                ? `${request.internal_notes}\n${newNote}`
                : newNote;

            // Update request
            const { error: updateError } = await this.supabase
                .from('organization_approval_requests')
                .update({ internal_notes: updatedNotes })
                .eq('id', requestId);

            if (updateError) {
                throw new OrganizationApprovalError(
                    `Failed to add note: ${updateError.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            // Add history entry
            await this._addApprovalHistoryEntry(
                requestId,
                request.organization_id,
                'note_added',
                adminUserId,
                null,
                null,
                'Note added to approval request',
                note
            );

            return {
                success: true,
                noteAdded: true
            };

        } catch (error) {
            this.logger.error('Failed to add approval note:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    // =====================================================
    // STATUS AND PERMISSION CHECKING
    // =====================================================

    /**
     * Get organization approval status
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Approval status information
     */
    async getOrganizationApprovalStatus(organizationId) {
        try {
            debugLog('Getting organization approval status', { organizationId });

            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, status, approved_by, approved_at, rejection_reason, approval_submitted_at')
                .eq('id', organizationId)
                .single();

            if (orgError || !organization) {
                throw new OrganizationApprovalError(
                    'Organization not found',
                    this.ERROR_CODES.ORGANIZATION_NOT_FOUND
                );
            }

            // Get current approval request if exists
            const { data: currentRequest } = await this.supabase
                .from('organization_approval_requests')
                .select('id, status, priority, submitted_at, expires_at')
                .eq('organization_id', organizationId)
                .order('created_at', { ascending: false })
                .limit(1)
                .single();

            return {
                organizationId,
                status: organization.status,
                approvedBy: organization.approved_by,
                approvedAt: organization.approved_at,
                rejectionReason: organization.rejection_reason,
                submittedAt: organization.approval_submitted_at,
                currentRequest
            };

        } catch (error) {
            this.logger.error('Failed to get organization approval status:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    /**
     * Check if user can approve specific organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<boolean>} Whether user can approve
     */
    async canUserApproveOrganization(userId, organizationId) {
        try {
            debugLog('Checking user approval permissions', { userId, organizationId });

            // Use database function for permission check
            const canApprove = await this._canUserApproveOrganizations(userId);
            
            if (!canApprove) {
                return false;
            }

            // Get user's approval permissions for additional restrictions
            const { data: permissions } = await this.supabase
                .from('organization_approval_permissions')
                .select('industry_restrictions, organization_type_restrictions')
                .eq('user_id', userId)
                .eq('is_active', true)
                .single();

            if (!permissions) {
                // User has general permission but no specific restrictions
                return true;
            }

            // Check industry restrictions if they exist
            if (permissions.industry_restrictions && permissions.industry_restrictions.length > 0) {
                const { data: org } = await this.supabase
                    .from('organizations')
                    .select('industry')
                    .eq('id', organizationId)
                    .single();

                if (org && !permissions.industry_restrictions.includes(org.industry)) {
                    return false;
                }
            }

            // Check organization type restrictions if they exist
            if (permissions.organization_type_restrictions && permissions.organization_type_restrictions.length > 0) {
                const { data: org } = await this.supabase
                    .from('organizations')
                    .select('organization_type')
                    .eq('id', organizationId)
                    .single();

                if (org && !permissions.organization_type_restrictions.includes(org.organization_type)) {
                    return false;
                }
            }

            return true;

        } catch (error) {
            this.logger.error('Failed to check user approval permissions:', error);
            return false;
        }
    }

    /**
     * Get user's approval permissions
     * @param {string} userId - User ID
     * @returns {Promise<Object>} User permissions
     */
    async getUserApprovalPermissions(userId) {
        try {
            debugLog('Getting user approval permissions', { userId });

            const { data: permissions, error } = await this.supabase
                .from('organization_approval_permissions')
                .select('*')
                .eq('user_id', userId)
                .eq('is_active', true)
                .single();

            if (error && error.code !== 'PGRST116') {
                throw new OrganizationApprovalError(
                    `Failed to get user permissions: ${error.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            return permissions || {
                can_approve_organizations: false,
                can_reject_organizations: false,
                can_view_all_requests: false,
                can_escalate_requests: false,
                can_bulk_approve: false
            };

        } catch (error) {
            this.logger.error('Failed to get user approval permissions:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    // =====================================================
    // RESOURCE PROVISIONING INTEGRATION
    // =====================================================

    /**
     * Trigger resource provisioning after approval
     * @param {string} organizationId - Organization ID
     * @param {boolean} enableVoicemail - Enable voicemail provisioning
     * @param {string} voicemailAreaCode - Voicemail area code
     * @returns {Promise<Object>} Provisioning result
     */
    async triggerResourceProvisioning(organizationId, enableVoicemail = false, voicemailAreaCode = null) {
        try {
            debugLog('Triggering resource provisioning', { organizationId, enableVoicemail });

            // Get organization creator for RBAC setup
            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('created_by')
                .eq('id', organizationId)
                .single();

            if (orgError || !organization) {
                throw new OrganizationApprovalError(
                    'Organization not found for provisioning',
                    this.ERROR_CODES.ORGANIZATION_NOT_FOUND
                );
            }

            // Setup RBAC system with optional voicemail
            const rbacResult = await this.organizationService.setupOrganizationRBAC(
                organizationId,
                organization.created_by,
                {
                    enableVoicemail,
                    voicemailAreaCode
                }
            );

            debugLog('Resource provisioning completed', { organizationId, rbacResult });

            return {
                success: true,
                rbac: rbacResult,
                provisioned_at: new Date().toISOString()
            };

        } catch (error) {
            this.logger.error('Failed to trigger resource provisioning:', error);
            throw new OrganizationApprovalError(
                `Resource provisioning failed: ${error.message}`,
                this.ERROR_CODES.PROVISIONING_FAILED,
                { originalError: error.message }
            );
        }
    }

    /**
     * Rollback partial provisioning for rejected organizations
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Rollback result
     */
    async rollbackPartialProvisioning(organizationId) {
        try {
            debugLog('Rolling back partial provisioning', { organizationId });

            // For now, just log the rollback attempt
            // In the future, this could include:
            // - Removing allocated phone numbers
            // - Cleaning up created roles
            // - Removing user assignments
            // - Canceling pending Twilio resources

            this.logger.info(`Rollback provisioning for organization ${organizationId}`);

            return {
                success: true,
                rolled_back_at: new Date().toISOString()
            };

        } catch (error) {
            this.logger.error('Failed to rollback provisioning:', error);
            throw new OrganizationApprovalError(
                `Provisioning rollback failed: ${error.message}`,
                this.ERROR_CODES.PROVISIONING_FAILED
            );
        }
    }

    // =====================================================
    // AUDIT TRAIL MANAGEMENT
    // =====================================================

    /**
     * Add approval history entry
     * @param {string} organizationId - Organization ID
     * @param {string} action - Action type
     * @param {string} performedBy - User ID who performed action
     * @param {Object} metadata - Additional metadata
     * @returns {Promise<string>} History entry ID
     */
    async addApprovalHistoryEntry(organizationId, action, performedBy, metadata = {}) {
        try {
            debugLog('Adding approval history entry', { organizationId, action, performedBy });

            // Get current approval request
            const { data: request } = await this.supabase
                .from('organization_approval_requests')
                .select('id')
                .eq('organization_id', organizationId)
                .order('created_at', { ascending: false })
                .limit(1)
                .single();

            const requestId = request?.id || null;

            return await this._addApprovalHistoryEntry(
                requestId,
                organizationId,
                action,
                performedBy,
                null,
                null,
                null,
                null,
                metadata
            );

        } catch (error) {
            this.logger.error('Failed to add approval history entry:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    /**
     * Get approval history for organization
     * @param {string} organizationId - Organization ID
     * @param {number} limit - Limit results (default: 100)
     * @returns {Promise<Array>} Approval history
     */
    async getApprovalHistory(organizationId, limit = 100) {
        try {
            debugLog('Getting approval history', { organizationId });

            const { data, error } = await this.supabase
                .from('organization_approval_history')
                .select(`
                    *,
                    performed_by_user:users!organization_approval_history_performed_by_fkey(id, email, full_name)
                `)
                .eq('organization_id', organizationId)
                .order('performed_at', { ascending: false })
                .limit(limit);

            if (error) {
                throw new OrganizationApprovalError(
                    `Failed to get approval history: ${error.message}`,
                    this.ERROR_CODES.DATABASE_ERROR
                );
            }

            return data || [];

        } catch (error) {
            this.logger.error('Failed to get approval history:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    // =====================================================
    // NOTIFICATION INTEGRATION
    // =====================================================

    /**
     * Notify admins of new approval request
     * @private
     */
    async _notifyAdminsOfNewRequest(request, organization) {
        try {
            debugLog('Notifying admins of new request', { requestId: request.id });

            // Get all users with approval permissions
            const { data: admins } = await this.supabase
                .from('organization_approval_permissions')
                .select('user_id, users(id, email, full_name)')
                .eq('is_active', true)
                .eq('can_view_all_requests', true);

            if (!admins || admins.length === 0) {
                debugLog('No admins found to notify');
                return;
            }

            // Send notification to each admin
            for (const admin of admins) {
                await this.notificationService.createFromTemplate(
                    'organization_approval_requested',
                    null, // No specific organization for admin notifications
                    {
                        organization_name: organization.name,
                        user_name: 'Unknown User', // Would need to get from submitted_by
                        user_email: 'Unknown Email',
                        industry: organization.industry || 'Not specified',
                        organization_type: organization.organization_type || 'Not specified',
                        submitted_date: new Date(request.submitted_at).toLocaleDateString(),
                        request_id: request.id
                    },
                    admin.user_id
                );
            }

        } catch (error) {
            this.logger.error('Failed to notify admins of new request:', error);
            // Don't throw error here as notification failure shouldn't break approval flow
        }
    }

    /**
     * Notify organization of approval
     * @private
     */
    async _notifyOrganizationApproval(organizationId, submittedByUserId, adminUserId) {
        try {
            debugLog('Notifying organization approval', { organizationId, submittedByUserId });

            // Get organization name
            const { data: org } = await this.supabase
                .from('organizations')
                .select('name')
                .eq('id', organizationId)
                .single();

            // Get admin name
            const { data: admin } = await this.supabase
                .from('users')
                .select('full_name, email')
                .eq('id', adminUserId)
                .single();

            await this.notificationService.createFromTemplate(
                'organization_approved',
                organizationId,
                {
                    organization_name: org?.name || 'Your Organization',
                    approved_date: new Date().toLocaleDateString(),
                    approved_by_name: admin?.full_name || admin?.email || 'Administrator'
                },
                submittedByUserId
            );

        } catch (error) {
            this.logger.error('Failed to notify organization approval:', error);
        }
    }

    /**
     * Notify organization of rejection
     * @private
     */
    async _notifyOrganizationRejection(organizationId, submittedByUserId, adminUserId, reason) {
        try {
            debugLog('Notifying organization rejection', { organizationId, submittedByUserId });

            // Get organization name
            const { data: org } = await this.supabase
                .from('organizations')
                .select('name')
                .eq('id', organizationId)
                .single();

            // Get admin name
            const { data: admin } = await this.supabase
                .from('users')
                .select('full_name, email')
                .eq('id', adminUserId)
                .single();

            await this.notificationService.createFromTemplate(
                'organization_rejected',
                organizationId,
                {
                    organization_name: org?.name || 'Your Organization',
                    rejection_reason: reason,
                    rejected_date: new Date().toLocaleDateString(),
                    rejected_by_name: admin?.full_name || admin?.email || 'Administrator'
                },
                submittedByUserId
            );

        } catch (error) {
            this.logger.error('Failed to notify organization rejection:', error);
        }
    }

    // =====================================================
    // BULK OPERATIONS
    // =====================================================

    /**
     * Bulk approve organizations
     * @param {string[]} organizationIds - Array of organization IDs
     * @param {string} adminUserId - Admin user ID
     * @param {Object} approvalData - Approval data applied to all
     * @returns {Promise<Object>} Bulk approval result
     */
    async bulkApproveOrganizations(organizationIds, adminUserId, approvalData = {}) {
        try {
            debugLog('Bulk approving organizations', { count: organizationIds.length, adminUserId });

            // Verify admin permissions
            if (!await this._canUserApproveOrganizations(adminUserId)) {
                throw new OrganizationApprovalError(
                    'User does not have permission to bulk approve organizations',
                    this.ERROR_CODES.PERMISSION_DENIED
                );
            }

            const results = {
                successful: [],
                failed: [],
                total: organizationIds.length
            };

            // Process each organization
            for (const organizationId of organizationIds) {
                try {
                    const result = await this.approveOrganization(organizationId, adminUserId, approvalData);
                    results.successful.push({
                        organizationId,
                        result
                    });
                } catch (error) {
                    results.failed.push({
                        organizationId,
                        error: error.message
                    });
                }
            }

            debugLog('Bulk approval completed', { 
                successful: results.successful.length,
                failed: results.failed.length 
            });

            return {
                success: true,
                results
            };

        } catch (error) {
            this.logger.error('Failed to bulk approve organizations:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    /**
     * Get approval metrics for dashboards
     * @returns {Promise<Object>} Approval metrics
     */
    async getApprovalMetrics() {
        try {
            debugLog('Getting approval metrics');

            // Get pending requests count
            const { data: pendingCount } = await this.supabase
                .rpc('get_pending_approval_requests_count');

            // Get total requests by status
            const { data: statusCounts } = await this.supabase
                .from('organization_approval_requests')
                .select('status')
                .neq('status', 'pending'); // Exclude pending to avoid double counting

            // Get approval trends (last 30 days)
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

            const { data: recentApprovals } = await this.supabase
                .from('organization_approval_requests')
                .select('status, approved_at, rejected_at')
                .gte('submitted_at', thirtyDaysAgo.toISOString())
                .neq('status', 'pending');

            // Calculate metrics
            const metrics = {
                pending_requests: pendingCount || 0,
                total_requests: (statusCounts?.length || 0) + (pendingCount || 0),
                approved_count: statusCounts?.filter(r => r.status === 'approved').length || 0,
                rejected_count: statusCounts?.filter(r => r.status === 'rejected').length || 0,
                expired_count: statusCounts?.filter(r => r.status === 'expired').length || 0,
                recent_approvals: recentApprovals?.filter(r => r.status === 'approved').length || 0,
                recent_rejections: recentApprovals?.filter(r => r.status === 'rejected').length || 0,
                average_processing_time: this._calculateAverageProcessingTime(recentApprovals || [])
            };

            return metrics;

        } catch (error) {
            this.logger.error('Failed to get approval metrics:', error);
            throw error instanceof OrganizationApprovalError ? error : 
                new OrganizationApprovalError(error.message, this.ERROR_CODES.DATABASE_ERROR);
        }
    }

    // =====================================================
    // PRIVATE HELPER METHODS
    // =====================================================

    /**
     * Use database function to check user approval permissions
     * @private
     */
    async _canUserApproveOrganizations(userId) {
        try {
            const { data } = await this.supabase
                .rpc('can_user_approve_organizations', { p_user_id: userId });
            return data === true;
        } catch (error) {
            this.logger.error('Failed to check user approval permissions:', error);
            return false;
        }
    }

    /**
     * Add approval history entry using database function
     * @private
     */
    async _addApprovalHistoryEntry(approvalRequestId, organizationId, actionType, performedBy, oldStatus, newStatus, reason, notes, metadata = {}) {
        try {
            const { data } = await this.supabase
                .rpc('add_approval_history_entry', {
                    p_approval_request_id: approvalRequestId,
                    p_organization_id: organizationId,
                    p_action_type: actionType,
                    p_performed_by: performedBy,
                    p_old_status: oldStatus,
                    p_new_status: newStatus,
                    p_reason: reason,
                    p_notes: notes,
                    p_metadata: metadata
                });
            return data;
        } catch (error) {
            this.logger.error('Failed to add approval history entry:', error);
            throw error;
        }
    }

    /**
     * Calculate default expiry date for approval requests
     * @private
     */
    _calculateDefaultExpiry() {
        const expiry = new Date();
        expiry.setDate(expiry.getDate() + 30); // 30 days from now
        return expiry.toISOString();
    }

    /**
     * Calculate average processing time from approval data
     * @private
     */
    _calculateAverageProcessingTime(approvals) {
        if (!approvals || approvals.length === 0) return 0;

        const processingTimes = approvals
            .filter(a => a.approved_at || a.rejected_at)
            .map(a => {
                const endTime = new Date(a.approved_at || a.rejected_at);
                const startTime = new Date(a.submitted_at);
                return endTime.getTime() - startTime.getTime();
            });

        if (processingTimes.length === 0) return 0;

        const averageMs = processingTimes.reduce((sum, time) => sum + time, 0) / processingTimes.length;
        return Math.round(averageMs / (1000 * 60 * 60 * 24)); // Convert to days
    }
}

// Export the error class and service
export { OrganizationApprovalError, OrganizationApprovalService };
export default OrganizationApprovalService;