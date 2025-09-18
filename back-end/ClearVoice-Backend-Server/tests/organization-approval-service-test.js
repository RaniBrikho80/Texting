import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { createClient } from '@supabase/supabase-js';
import OrganizationApprovalService, { OrganizationApprovalError } from '../src/domains/organizations/services/OrganizationApprovalService.js';
import NotificationService from '../src/domains/notifications/services/NotificationService.js';
import OrganizationService from '../src/domains/organizations/services/OrganizationService.js';

/**
 * Integration Tests for OrganizationApprovalService
 * 
 * These tests verify that the OrganizationApprovalService integrates correctly with:
 * - Supabase database and approval system tables
 * - NotificationService for workflow notifications
 * - OrganizationService for resource provisioning
 * - Database utility functions from migration
 */
describe('OrganizationApprovalService Integration Tests', function() {
    this.timeout(30000); // Increase timeout for integration tests

    let supabase;
    let approvalService;
    let notificationService;
    let organizationService;
    let testOrganizationId;
    let testUserId;
    let testAdminUserId;
    let testRequestId;

    before(async function() {
        // Initialize services
        supabase = createClient(
            process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co',
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );

        notificationService = new NotificationService();
        organizationService = new OrganizationService();
        approvalService = new OrganizationApprovalService(
            supabase,
            console,
            notificationService,
            organizationService
        );

        // Create test data
        await createTestData();
    });

    after(async function() {
        // Clean up test data
        await cleanupTestData();
    });

    async function createTestData() {
        try {
            console.log('Creating test data for approval service tests...');

            // Create test user
            const { data: user, error: userError } = await supabase
                .from('users')
                .insert({
                    email: `test-approval-user-${Date.now()}@test.com`,
                    full_name: 'Test Approval User',
                    is_verified: true
                })
                .select()
                .single();

            if (userError) throw userError;
            testUserId = user.id;

            // Create test admin user
            const { data: adminUser, error: adminError } = await supabase
                .from('users')
                .insert({
                    email: `test-approval-admin-${Date.now()}@test.com`,
                    full_name: 'Test Approval Admin',
                    is_verified: true,
                    system_role: 'master_admin'
                })
                .select()
                .single();

            if (adminError) throw adminError;
            testAdminUserId = adminUser.id;

            // Create test organization
            const { data: organization, error: orgError } = await supabase
                .from('organizations')
                .insert({
                    name: `Test Approval Organization ${Date.now()}`,
                    industry: 'Technology',
                    organization_type: 'business',
                    created_by: testUserId,
                    approval_status: 'pending_approval'
                })
                .select()
                .single();

            if (orgError) throw orgError;
            testOrganizationId = organization.id;

            // Grant admin approval permissions
            await supabase
                .from('organization_approval_permissions')
                .insert({
                    user_id: testAdminUserId,
                    can_approve_organizations: true,
                    can_reject_organizations: true,
                    can_view_all_requests: true,
                    can_escalate_requests: true,
                    can_bulk_approve: true
                });

            console.log('Test data created successfully');
        } catch (error) {
            console.error('Failed to create test data:', error);
            throw error;
        }
    }

    async function cleanupTestData() {
        try {
            console.log('Cleaning up test data...');

            // Clean up in reverse order due to foreign key constraints
            if (testRequestId) {
                await supabase
                    .from('organization_approval_history')
                    .delete()
                    .eq('approval_request_id', testRequestId);

                await supabase
                    .from('organization_approval_requests')
                    .delete()
                    .eq('id', testRequestId);
            }

            if (testOrganizationId) {
                await supabase
                    .from('organizations')
                    .delete()
                    .eq('id', testOrganizationId);
            }

            if (testAdminUserId) {
                await supabase
                    .from('organization_approval_permissions')
                    .delete()
                    .eq('user_id', testAdminUserId);

                await supabase
                    .from('users')
                    .delete()
                    .eq('id', testAdminUserId);
            }

            if (testUserId) {
                await supabase
                    .from('users')
                    .delete()
                    .eq('id', testUserId);
            }

            console.log('Test data cleaned up successfully');
        } catch (error) {
            console.error('Failed to clean up test data:', error);
        }
    }

    describe('Service Initialization', function() {
        it('should initialize with default dependencies', function() {
            const service = new OrganizationApprovalService();
            expect(service).to.be.instanceOf(OrganizationApprovalService);
            expect(service.supabase).to.exist;
            expect(service.notificationService).to.exist;
            expect(service.organizationService).to.exist;
        });

        it('should accept dependency injection', function() {
            const mockSupabase = { test: true };
            const mockLogger = { log: () => {} };
            const mockNotificationService = { test: true };
            const mockOrganizationService = { test: true };

            const service = new OrganizationApprovalService(
                mockSupabase,
                mockLogger,
                mockNotificationService,
                mockOrganizationService
            );

            expect(service.supabase).to.equal(mockSupabase);
            expect(service.logger).to.equal(mockLogger);
            expect(service.notificationService).to.equal(mockNotificationService);
            expect(service.organizationService).to.equal(mockOrganizationService);
        });

        it('should have all required error codes defined', function() {
            expect(approvalService.ERROR_CODES).to.include.all.keys([
                'INVALID_INPUT',
                'PERMISSION_DENIED',
                'ORGANIZATION_NOT_FOUND',
                'REQUEST_NOT_FOUND',
                'REQUEST_ALREADY_EXISTS',
                'INVALID_STATUS_TRANSITION',
                'PROVISIONING_FAILED',
                'NOTIFICATION_FAILED',
                'DATABASE_ERROR'
            ]);
        });
    });

    describe('Approval Request Management', function() {
        it('should submit approval request successfully', async function() {
            const requestData = {
                businessJustification: 'Need approval for business operations',
                useCaseDescription: 'Voice communication platform for customer service',
                expectedMonthlyUsage: { calls: 1000, minutes: 5000 },
                complianceRequirements: ['GDPR', 'HIPAA'],
                priority: 'normal',
                metadata: { source: 'test' }
            };

            const result = await approvalService.submitApprovalRequest(
                testOrganizationId,
                testUserId,
                requestData
            );

            expect(result.success).to.be.true;
            expect(result.request).to.exist;
            expect(result.request.organization_id).to.equal(testOrganizationId);
            expect(result.request.submitted_by).to.equal(testUserId);
            expect(result.request.status).to.equal('pending');
            expect(result.request.business_justification).to.equal(requestData.businessJustification);

            testRequestId = result.request.id;
        });

        it('should prevent duplicate approval requests', async function() {
            const requestData = {
                businessJustification: 'Duplicate request test',
                useCaseDescription: 'This should fail'
            };

            try {
                await approvalService.submitApprovalRequest(
                    testOrganizationId,
                    testUserId,
                    requestData
                );
                expect.fail('Should have thrown an error for duplicate request');
            } catch (error) {
                expect(error).to.be.instanceOf(OrganizationApprovalError);
                expect(error.code).to.equal('REQUEST_ALREADY_EXISTS');
            }
        });

        it('should get approval request for organization', async function() {
            const request = await approvalService.getApprovalRequest(testOrganizationId);

            expect(request).to.exist;
            expect(request.id).to.equal(testRequestId);
            expect(request.organization_id).to.equal(testOrganizationId);
            expect(request.submitted_by_user).to.exist;
            expect(request.organization).to.exist;
        });

        it('should get all pending requests with filters', async function() {
            const requests = await approvalService.getAllPendingRequests({
                priority: 'normal',
                limit: 10
            });

            expect(requests).to.be.an('array');
            expect(requests.length).to.be.greaterThan(0);
            
            const ourRequest = requests.find(r => r.id === testRequestId);
            expect(ourRequest).to.exist;
            expect(ourRequest.priority).to.equal('normal');
        });

        it('should update request priority', async function() {
            const result = await approvalService.updateRequestPriority(
                testRequestId,
                'high',
                testAdminUserId
            );

            expect(result.success).to.be.true;
            expect(result.request.priority).to.equal('high');
        });
    });

    describe('Permission Checking', function() {
        it('should check user approval permissions correctly', async function() {
            // Admin should have permissions
            const adminCanApprove = await approvalService.canUserApproveOrganization(
                testAdminUserId,
                testOrganizationId
            );
            expect(adminCanApprove).to.be.true;

            // Regular user should not have permissions
            const userCanApprove = await approvalService.canUserApproveOrganization(
                testUserId,
                testOrganizationId
            );
            expect(userCanApprove).to.be.false;
        });

        it('should get user approval permissions', async function() {
            const adminPermissions = await approvalService.getUserApprovalPermissions(testAdminUserId);
            expect(adminPermissions.can_approve_organizations).to.be.true;
            expect(adminPermissions.can_reject_organizations).to.be.true;

            const userPermissions = await approvalService.getUserApprovalPermissions(testUserId);
            expect(userPermissions.can_approve_organizations).to.be.false;
        });
    });

    describe('Approval Status Management', function() {
        it('should get organization approval status', async function() {
            const status = await approvalService.getOrganizationApprovalStatus(testOrganizationId);

            expect(status.organizationId).to.equal(testOrganizationId);
            expect(status.status).to.equal('pending_approval');
            expect(status.currentRequest).to.exist;
            expect(status.currentRequest.id).to.equal(testRequestId);
        });
    });

    describe('Approval Notes', function() {
        it('should add approval note successfully', async function() {
            const result = await approvalService.addApprovalNote(
                testRequestId,
                testAdminUserId,
                'This is a test note from admin'
            );

            expect(result.success).to.be.true;
            expect(result.noteAdded).to.be.true;
        });
    });

    describe('Approval History', function() {
        it('should get approval history', async function() {
            const history = await approvalService.getApprovalHistory(testOrganizationId);

            expect(history).to.be.an('array');
            expect(history.length).to.be.greaterThan(0);

            // Should include submitted action
            const submittedAction = history.find(h => h.action_type === 'submitted');
            expect(submittedAction).to.exist;
            expect(submittedAction.organization_id).to.equal(testOrganizationId);
        });

        it('should add approval history entry', async function() {
            const historyId = await approvalService.addApprovalHistoryEntry(
                testOrganizationId,
                'escalated',
                testAdminUserId,
                { escalation_reason: 'Test escalation' }
            );

            expect(historyId).to.exist;

            // Verify the entry was added
            const history = await approvalService.getApprovalHistory(testOrganizationId);
            const escalatedAction = history.find(h => h.action_type === 'escalated');
            expect(escalatedAction).to.exist;
        });
    });

    describe('Approval Metrics', function() {
        it('should get approval metrics', async function() {
            const metrics = await approvalService.getApprovalMetrics();

            expect(metrics).to.exist;
            expect(metrics).to.have.property('pending_requests');
            expect(metrics).to.have.property('total_requests');
            expect(metrics).to.have.property('approved_count');
            expect(metrics).to.have.property('rejected_count');
            expect(metrics).to.have.property('recent_approvals');
            expect(metrics).to.have.property('recent_rejections');

            expect(metrics.pending_requests).to.be.a('number');
            expect(metrics.pending_requests).to.be.greaterThan(0);
        });
    });

    describe('Organization Approval Decision', function() {
        it('should approve organization successfully', async function() {
            const approvalData = {
                notes: 'Approved for testing purposes',
                metadata: { approved_by_test: true },
                enableVoicemail: false // Skip voicemail for test
            };

            const result = await approvalService.approveOrganization(
                testOrganizationId,
                testAdminUserId,
                approvalData
            );

            expect(result.success).to.be.true;
            expect(result.organizationId).to.equal(testOrganizationId);
            expect(result.approvedAt).to.exist;
            expect(result.provisioning).to.exist;

            // Verify organization status was updated
            const status = await approvalService.getOrganizationApprovalStatus(testOrganizationId);
            expect(status.status).to.equal('approved');
            expect(status.approvedBy).to.equal(testAdminUserId);
        });

        it('should prevent approval of non-pending request', async function() {
            try {
                await approvalService.approveOrganization(
                    testOrganizationId,
                    testAdminUserId,
                    { notes: 'Should fail' }
                );
                expect.fail('Should have thrown an error for non-pending request');
            } catch (error) {
                expect(error).to.be.instanceOf(OrganizationApprovalError);
                expect(error.code).to.equal('REQUEST_NOT_FOUND');
            }
        });
    });

    describe('Error Handling', function() {
        it('should handle invalid organization ID', async function() {
            try {
                await approvalService.getOrganizationApprovalStatus('invalid-id');
                expect.fail('Should have thrown an error for invalid organization ID');
            } catch (error) {
                expect(error).to.be.instanceOf(OrganizationApprovalError);
                expect(error.code).to.equal('ORGANIZATION_NOT_FOUND');
            }
        });

        it('should handle permission denied errors', async function() {
            try {
                await approvalService.updateRequestPriority(
                    testRequestId,
                    'urgent',
                    testUserId // Regular user without permissions
                );
                expect.fail('Should have thrown permission denied error');
            } catch (error) {
                expect(error).to.be.instanceOf(OrganizationApprovalError);
                expect(error.code).to.equal('PERMISSION_DENIED');
            }
        });

        it('should handle invalid input errors', async function() {
            try {
                await approvalService.submitApprovalRequest(
                    null, // Invalid organization ID
                    testUserId,
                    { businessJustification: 'Test' }
                );
                expect.fail('Should have thrown invalid input error');
            } catch (error) {
                expect(error).to.be.instanceOf(OrganizationApprovalError);
                expect(error.code).to.equal('INVALID_INPUT');
            }
        });
    });

    describe('Database Integration', function() {
        it('should use database utility functions correctly', async function() {
            // Test can_user_approve_organizations function
            const { data: canApprove } = await supabase
                .rpc('can_user_approve_organizations', { p_user_id: testAdminUserId });
            expect(canApprove).to.be.true;

            const { data: cannotApprove } = await supabase
                .rpc('can_user_approve_organizations', { p_user_id: testUserId });
            expect(cannotApprove).to.be.false;
        });

        it('should use get_pending_approval_requests_count function', async function() {
            const { data: count } = await supabase
                .rpc('get_pending_approval_requests_count');
            expect(count).to.be.a('number');
            expect(count).to.be.greaterThan(0);
        });
    });

    describe('Service Integration', function() {
        it('should integrate with NotificationService', function() {
            expect(approvalService.notificationService).to.be.instanceOf(NotificationService);
            expect(approvalService.notificationService.createFromTemplate).to.be.a('function');
        });

        it('should integrate with OrganizationService', function() {
            expect(approvalService.organizationService).to.be.instanceOf(OrganizationService);
            expect(approvalService.organizationService.setupOrganizationRBAC).to.be.a('function');
        });

        it('should handle resource provisioning integration', async function() {
            // Create a new test organization for rejection test
            const { data: testOrg } = await supabase
                .from('organizations')
                .insert({
                    name: `Test Reject Org ${Date.now()}`,
                    industry: 'Technology',
                    organization_type: 'business',
                    created_by: testUserId,
                    approval_status: 'pending_approval'
                })
                .select()
                .single();

            const rollbackResult = await approvalService.rollbackPartialProvisioning(testOrg.id);
            expect(rollbackResult.success).to.be.true;
            expect(rollbackResult.rolled_back_at).to.exist;

            // Clean up
            await supabase.from('organizations').delete().eq('id', testOrg.id);
        });
    });
});

/**
 * Example Usage Test
 * Demonstrates how to use the OrganizationApprovalService in real scenarios
 */
describe('OrganizationApprovalService Usage Examples', function() {
    this.timeout(15000);

    let approvalService;

    before(function() {
        approvalService = new OrganizationApprovalService();
    });

    it('should demonstrate complete approval workflow', async function() {
        console.log('\n=== Demonstrating Complete Approval Workflow ===');
        
        // This is a demonstration test that shows how the service would be used
        // In a real application - it doesn't create actual test data
        
        // 1. Check if user can approve organizations
        console.log('1. Checking admin permissions...');
        expect(approvalService.canUserApproveOrganization).to.be.a('function');
        
        // 2. Get pending requests
        console.log('2. Getting pending requests...');
        expect(approvalService.getAllPendingRequests).to.be.a('function');
        
        // 3. Submit approval request
        console.log('3. Submitting approval request...');
        expect(approvalService.submitApprovalRequest).to.be.a('function');
        
        // 4. Add notes and update priority
        console.log('4. Managing request...');
        expect(approvalService.addApprovalNote).to.be.a('function');
        expect(approvalService.updateRequestPriority).to.be.a('function');
        
        // 5. Make approval decision
        console.log('5. Making approval decision...');
        expect(approvalService.approveOrganization).to.be.a('function');
        expect(approvalService.rejectOrganization).to.be.a('function');
        
        // 6. Get metrics
        console.log('6. Getting approval metrics...');
        expect(approvalService.getApprovalMetrics).to.be.a('function');
        
        console.log('✅ All workflow methods available and properly exposed');
    });

    it('should demonstrate bulk operations', function() {
        console.log('\n=== Demonstrating Bulk Operations ===');
        
        expect(approvalService.bulkApproveOrganizations).to.be.a('function');
        console.log('✅ Bulk approval method available');
    });

    it('should demonstrate error handling patterns', function() {
        console.log('\n=== Demonstrating Error Handling ===');
        
        expect(OrganizationApprovalError).to.be.a('function');
        
        const error = new OrganizationApprovalError(
            'Test error',
            'TEST_CODE',
            { detail: 'test' }
        );
        
        expect(error.name).to.equal('OrganizationApprovalError');
        expect(error.code).to.equal('TEST_CODE');
        expect(error.details.detail).to.equal('test');
        
        console.log('✅ Custom error class working correctly');
    });
});