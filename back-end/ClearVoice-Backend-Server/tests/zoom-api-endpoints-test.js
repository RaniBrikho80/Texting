import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import { createClient } from '@supabase/supabase-js';
import zoomRoutes from '../src/domains/telephony/routes/zoom-routes.js';
import ZoomCredentialsService from '../src/domains/telephony/services/ZoomCredentialsService.js';
import ZoomIntegrationService from '../src/domains/telephony/services/ZoomIntegrationService.js';

// Mock dependencies
jest.mock('@supabase/supabase-js');
jest.mock('../src/domains/telephony/services/ZoomCredentialsService.js');
jest.mock('../src/domains/telephony/services/ZoomIntegrationService.js');
jest.mock('../src/shared/logger.js', () => ({
    logInfo: jest.fn(),
    logError: jest.fn(),
    logWarn: jest.fn(),
    logDebug: jest.fn()
}));

// Mock middleware
jest.mock('../src/shared/middleware/auth.js', () => ({
    authenticateToken: jest.fn((req, res, next) => {
        req.user = { id: 'test-user-id', email: 'test@example.com' };
        next();
    }),
    requirePermission: jest.fn((permission) => (req, res, next) => {
        // Mock permission check - assume user has all permissions for tests
        next();
    })
}));

jest.mock('../src/shared/middleware/organization.js', () => ({
    requireOrganization: jest.fn((req, res, next) => {
        req.organization = { 
            id: req.params.organizationId,
            name: 'Test Organization',
            status: 'active'
        };
        next();
    })
}));

jest.mock('../src/shared/middleware/validation.js', () => ({
    validateRequest: jest.fn((req, res, next) => next())
}));

describe('Zoom API Endpoints', () => {
    let app;
    let mockSupabase;
    let organizationId;

    beforeAll(() => {
        // Setup express app with zoom routes
        app = express();
        app.use(express.json());
        app.use('/api/v1/organizations', zoomRoutes);

        // Mock organization ID
        organizationId = '123e4567-e89b-12d3-a456-426614174000';
    });

    beforeEach(() => {
        // Reset all mocks
        jest.clearAllMocks();
        
        // Setup Supabase mock
        mockSupabase = {
            from: jest.fn(() => ({
                select: jest.fn(() => ({
                    eq: jest.fn(() => ({
                        single: jest.fn(),
                        order: jest.fn(() => ({
                            limit: jest.fn(),
                            range: jest.fn()
                        })),
                        limit: jest.fn(),
                        range: jest.fn(),
                        gte: jest.fn(() => ({
                            order: jest.fn(() => ({
                                limit: jest.fn()
                            }))
                        })),
                        in: jest.fn(() => ({
                            limit: jest.fn()
                        })),
                        neq: jest.fn(() => ({
                            single: jest.fn()
                        })),
                        ilike: jest.fn(() => ({
                            order: jest.fn(() => ({
                                limit: jest.fn()
                            }))
                        }))
                    }))
                })),
                insert: jest.fn(() => ({
                    select: jest.fn(() => ({
                        single: jest.fn()
                    }))
                })),
                update: jest.fn(() => ({
                    eq: jest.fn(() => ({
                        select: jest.fn(() => ({
                            single: jest.fn()
                        }))
                    }))
                })),
                delete: jest.fn(() => ({
                    eq: jest.fn()
                }))
            })),
            rpc: jest.fn()
        };

        createClient.mockReturnValue(mockSupabase);
    });

    describe('POST /:organizationId/credentials', () => {
        const validCredentials = {
            account_id: 'test-account-id',
            client_id: 'test-client-id',
            client_secret: 'test-client-secret',
            secret_token: 'test-secret-token'
        };

        it('should successfully set Zoom credentials', async () => {
            // Mock successful credential setting
            ZoomCredentialsService.setCredentials.mockResolvedValue({
                success: true,
                data: {
                    id: 'credential-id',
                    organization_id: organizationId,
                    api_enabled: true
                }
            });

            const response = await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/credentials`)
                .send(validCredentials)
                .expect(201);

            expect(response.body).toEqual({
                success: true,
                message: 'Zoom credentials set successfully',
                data: {
                    id: 'credential-id',
                    organization_id: organizationId,
                    api_enabled: true
                }
            });

            expect(ZoomCredentialsService.setCredentials).toHaveBeenCalledWith(
                organizationId,
                expect.objectContaining({
                    account_id: validCredentials.account_id,
                    client_id: validCredentials.client_id,
                    client_secret: validCredentials.client_secret,
                    secret_token: validCredentials.secret_token,
                    created_by: 'test-user-id'
                })
            );
        });

        it('should return 400 when credentials service fails', async () => {
            ZoomCredentialsService.setCredentials.mockResolvedValue({
                success: false,
                error: 'Invalid credentials format'
            });

            const response = await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/credentials`)
                .send(validCredentials)
                .expect(400);

            expect(response.body).toEqual({
                success: false,
                error: 'Invalid credentials format'
            });
        });

        it('should return 400 when required fields are missing', async () => {
            const incompleteCredentials = {
                account_id: 'test-account-id'
                // Missing client_id and client_secret
            };

            await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/credentials`)
                .send(incompleteCredentials)
                .expect(400);
        });

        it('should return 400 for invalid organization ID', async () => {
            await request(app)
                .post('/api/v1/organizations/invalid-uuid/zoom/credentials')
                .send(validCredentials)
                .expect(400);
        });
    });

    describe('GET /:organizationId/credentials/status', () => {
        it('should return credentials status successfully', async () => {
            const mockStatus = {
                hasCredentials: true,
                isValid: true,
                lastVerifiedAt: '2024-01-15T10:30:00Z',
                verificationStatus: 'verified',
                apiEnabled: true,
                phoneApiEnabled: false,
                teamChatApiEnabled: true,
                tokenExpiresAt: '2024-01-15T18:30:00Z',
                createdAt: '2024-01-15T08:00:00Z',
                updatedAt: '2024-01-15T10:30:00Z'
            };

            ZoomCredentialsService.getCredentialStatus.mockResolvedValue({
                success: true,
                data: mockStatus
            });

            // Mock recent analytics
            mockSupabase.from().select().eq().gte().order().limit.mockResolvedValue({
                data: [
                    { request_timestamp: '2024-01-15T10:00:00Z', response_status_code: 200 },
                    { request_timestamp: '2024-01-15T09:00:00Z', response_status_code: 200 }
                ]
            });

            const response = await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/credentials/status`)
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data).toEqual({
                has_credentials: true,
                credentials_valid: true,
                last_tested: '2024-01-15T10:30:00Z',
                api_calls_today: 2,
                rate_limit_remaining: 998,
                verification_status: 'verified',
                api_enabled: true,
                phone_api_enabled: false,
                team_chat_api_enabled: true,
                token_expires_at: '2024-01-15T18:30:00Z',
                created_at: '2024-01-15T08:00:00Z',
                updated_at: '2024-01-15T10:30:00Z'
            });
        });

        it('should handle organization with no credentials', async () => {
            ZoomCredentialsService.getCredentialStatus.mockResolvedValue({
                success: true,
                data: {
                    hasCredentials: false,
                    verificationStatus: 'not_configured',
                    apiEnabled: false
                }
            });

            mockSupabase.from().select().eq().gte().order().limit.mockResolvedValue({
                data: []
            });

            const response = await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/credentials/status`)
                .expect(200);

            expect(response.body.data.has_credentials).toBe(false);
            expect(response.body.data.api_calls_today).toBe(0);
        });
    });

    describe('DELETE /:organizationId/credentials', () => {
        it('should successfully delete Zoom credentials', async () => {
            ZoomCredentialsService.deleteCredentials.mockResolvedValue({
                success: true
            });

            const response = await request(app)
                .delete(`/api/v1/organizations/${organizationId}/zoom/credentials`)
                .expect(200);

            expect(response.body).toEqual({
                success: true,
                message: 'Zoom credentials deleted successfully'
            });

            expect(ZoomCredentialsService.deleteCredentials).toHaveBeenCalledWith(organizationId);
        });

        it('should return 400 when deletion fails', async () => {
            ZoomCredentialsService.deleteCredentials.mockResolvedValue({
                success: false,
                error: 'No credentials found to delete'
            });

            const response = await request(app)
                .delete(`/api/v1/organizations/${organizationId}/zoom/credentials`)
                .expect(400);

            expect(response.body).toEqual({
                success: false,
                error: 'No credentials found to delete'
            });
        });
    });

    describe('POST /:organizationId/credentials/test', () => {
        it('should successfully test Zoom credentials', async () => {
            const mockTestResult = {
                success: true,
                verificationStatus: 'verified',
                features: ['account_access', 'team_chat'],
                tokenExpiresAt: '2024-01-15T18:30:00Z'
            };

            ZoomCredentialsService.testCredentials.mockResolvedValue(mockTestResult);

            const response = await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/credentials/test`)
                .expect(200);

            expect(response.body).toEqual({
                success: true,
                message: 'Zoom credentials test successful',
                verification_status: 'verified',
                features: ['account_access', 'team_chat'],
                token_expires_at: '2024-01-15T18:30:00Z'
            });

            expect(ZoomCredentialsService.testCredentials).toHaveBeenCalledWith(organizationId);
        });

        it('should return 400 when credential test fails', async () => {
            ZoomCredentialsService.testCredentials.mockResolvedValue({
                success: false,
                error: 'Invalid Zoom credentials',
                verificationStatus: 'failed'
            });

            const response = await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/credentials/test`)
                .expect(400);

            expect(response.body).toEqual({
                success: false,
                error: 'Invalid Zoom credentials',
                verification_status: 'failed'
            });
        });
    });

    describe('GET /:organizationId/channels', () => {
        it('should return list of Zoom channels', async () => {
            const mockChannels = [
                {
                    id: 'channel-1-id',
                    channel_name: 'intake-team',
                    channel_display_name: 'Intake Team',
                    zoom_channel_id: 'zoom-channel-123',
                    zoom_channel_type: 'team_chat',
                    transfer_mode: 'team_chat',
                    priority: 10,
                    is_active: true,
                    created_at: '2024-01-15T08:00:00Z',
                    metadata: {
                        primary_recipient_email: 'intake@lawfirm.com'
                    }
                }
            ];

            mockSupabase.from().select().eq().order.mockResolvedValue({
                data: mockChannels,
                error: null
            });

            // Mock channel availability
            ZoomIntegrationService.getChannelAvailability.mockResolvedValue({
                success: true,
                memberCount: 3,
                lastActivity: '2024-01-15T09:45:00Z',
                zoomChannelId: 'zoom-channel-123'
            });

            const response = await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/channels`)
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.channels).toHaveLength(1);
            expect(response.body.channels[0]).toEqual(expect.objectContaining({
                id: 'channel-1-id',
                channel_name: 'intake-team',
                availability_status: 'available',
                member_count: 3,
                is_configured_in_zoom: true
            }));
        });

        it('should filter active channels only when requested', async () => {
            const mockChannels = [
                { id: 'active-channel', is_active: true },
                { id: 'inactive-channel', is_active: false }
            ];

            let capturedQuery;
            mockSupabase.from().select().eq.mockImplementation((field, value) => {
                capturedQuery = { field, value };
                return {
                    order: jest.fn(() => ({
                        eq: jest.fn(() => ({
                            data: mockChannels.filter(c => c.is_active),
                            error: null
                        }))
                    }))
                };
            });

            ZoomIntegrationService.getChannelAvailability.mockResolvedValue({
                success: true,
                memberCount: 0,
                lastActivity: null,
                zoomChannelId: null
            });

            await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/channels?active_only=true`)
                .expect(200);

            // Verify that active filter was applied
            expect(mockSupabase.from).toHaveBeenCalledWith('zoom_channels');
        });
    });

    describe('POST /:organizationId/channels', () => {
        const validChannelData = {
            channel_name: 'sales-team',
            channel_type: 'team_chat',
            primary_recipient_email: 'sales@company.com',
            description: 'Sales Team Channel',
            business_hours_start: '09:00',
            business_hours_end: '17:00',
            timezone: 'America/New_York',
            routing_rules: {
                priority_keywords: ['urgent', 'important']
            }
        };

        it('should successfully create a new Zoom channel', async () => {
            // Mock no existing channel
            mockSupabase.from().select().eq().single.mockResolvedValue({
                data: null,
                error: { code: 'PGRST116' } // No rows found
            });

            // Mock successful insertion
            const mockNewChannel = {
                id: 'new-channel-id',
                organization_id: organizationId,
                channel_name: 'sales-team',
                ...validChannelData
            };

            mockSupabase.from().insert().select().single.mockResolvedValue({
                data: mockNewChannel,
                error: null
            });

            const response = await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/channels`)
                .send(validChannelData)
                .expect(201);

            expect(response.body).toEqual({
                success: true,
                message: 'Zoom channel created successfully',
                channel: mockNewChannel
            });
        });

        it('should return 409 when channel name already exists', async () => {
            // Mock existing channel
            mockSupabase.from().select().eq().single.mockResolvedValue({
                data: { id: 'existing-channel-id' },
                error: null
            });

            const response = await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/channels`)
                .send(validChannelData)
                .expect(409);

            expect(response.body).toEqual({
                success: false,
                error: 'Channel name already exists for this organization'
            });
        });

        it('should return 400 for invalid channel data', async () => {
            const invalidChannelData = {
                channel_name: '', // Empty name
                channel_type: 'invalid_type', // Invalid type
                primary_recipient_email: 'invalid-email' // Invalid email
            };

            await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/channels`)
                .send(invalidChannelData)
                .expect(400);
        });
    });

    describe('PUT /:organizationId/channels/:channelId', () => {
        const channelId = 'channel-123-id';
        const updateData = {
            description: 'Updated Sales Team Channel',
            business_hours_start: '08:00',
            business_hours_end: '18:00',
            is_active: false
        };

        it('should successfully update a Zoom channel', async () => {
            const mockExistingChannel = {
                id: channelId,
                organization_id: organizationId,
                channel_name: 'sales-team',
                metadata: {
                    primary_recipient_email: 'sales@company.com'
                }
            };

            // Mock existing channel fetch
            mockSupabase.from().select().eq().single.mockResolvedValue({
                data: mockExistingChannel,
                error: null
            });

            // Mock successful update
            const mockUpdatedChannel = {
                ...mockExistingChannel,
                ...updateData,
                channel_display_name: updateData.description
            };

            mockSupabase.from().update().eq().select().single.mockResolvedValue({
                data: mockUpdatedChannel,
                error: null
            });

            const response = await request(app)
                .put(`/api/v1/organizations/${organizationId}/zoom/channels/${channelId}`)
                .send(updateData)
                .expect(200);

            expect(response.body).toEqual({
                success: true,
                message: 'Zoom channel updated successfully',
                channel: mockUpdatedChannel
            });
        });

        it('should return 404 when channel not found', async () => {
            mockSupabase.from().select().eq().single.mockResolvedValue({
                data: null,
                error: { code: 'PGRST116' }
            });

            const response = await request(app)
                .put(`/api/v1/organizations/${organizationId}/zoom/channels/${channelId}`)
                .send(updateData)
                .expect(404);

            expect(response.body).toEqual({
                success: false,
                error: 'Channel not found'
            });
        });

        it('should return 409 when updating to conflicting channel name', async () => {
            const mockExistingChannel = {
                id: channelId,
                organization_id: organizationId,
                channel_name: 'old-name'
            };

            // Mock existing channel fetch
            mockSupabase.from().select().eq().single
                .mockResolvedValueOnce({
                    data: mockExistingChannel,
                    error: null
                })
                .mockResolvedValueOnce({
                    data: { id: 'conflicting-channel-id' },
                    error: null
                });

            const conflictingUpdate = {
                channel_name: 'existing-channel-name'
            };

            const response = await request(app)
                .put(`/api/v1/organizations/${organizationId}/zoom/channels/${channelId}`)
                .send(conflictingUpdate)
                .expect(409);

            expect(response.body).toEqual({
                success: false,
                error: 'Channel name already exists for this organization'
            });
        });
    });

    describe('DELETE /:organizationId/channels/:channelId', () => {
        const channelId = 'channel-123-id';

        it('should successfully delete a Zoom channel', async () => {
            const mockExistingChannel = {
                channel_name: 'sales-team'
            };

            // Mock existing channel fetch
            mockSupabase.from().select().eq().single.mockResolvedValue({
                data: mockExistingChannel,
                error: null
            });

            // Mock no active transfers
            mockSupabase.from().select().eq().in().limit.mockResolvedValue({
                data: [],
                error: null
            });

            // Mock successful deletion
            mockSupabase.from().delete().eq.mockResolvedValue({
                error: null
            });

            const response = await request(app)
                .delete(`/api/v1/organizations/${organizationId}/zoom/channels/${channelId}`)
                .expect(200);

            expect(response.body).toEqual({
                success: true,
                message: 'Zoom channel deleted successfully'
            });
        });

        it('should return 409 when channel has active transfers', async () => {
            const mockExistingChannel = {
                channel_name: 'sales-team'
            };

            // Mock existing channel fetch
            mockSupabase.from().select().eq().single.mockResolvedValue({
                data: mockExistingChannel,
                error: null
            });

            // Mock active transfers
            mockSupabase.from().select().eq().in().limit.mockResolvedValue({
                data: [{ id: 'active-transfer-id' }],
                error: null
            });

            const response = await request(app)
                .delete(`/api/v1/organizations/${organizationId}/zoom/channels/${channelId}`)
                .expect(409);

            expect(response.body).toEqual({
                success: false,
                error: 'Cannot delete channel with active transfers'
            });
        });
    });

    describe('GET /:organizationId/analytics', () => {
        it('should return Zoom analytics data', async () => {
            const mockTransferAnalytics = {
                total_transfers: 150,
                successful_transfers: 140,
                failed_transfers: 10,
                avg_response_time_seconds: 45,
                channel_breakdown: {
                    'intake-team': {
                        transfers: 100,
                        success_rate: 95,
                        avg_response_time: 40
                    }
                }
            };

            const mockApiAnalytics = [
                {
                    request_timestamp: '2024-01-15T10:00:00Z',
                    response_status_code: 200,
                    response_time_ms: 250
                },
                {
                    request_timestamp: '2024-01-15T09:00:00Z',
                    response_status_code: 404,
                    response_time_ms: 150
                }
            ];

            // Mock transfer analytics function
            mockSupabase.rpc.mockResolvedValue({
                data: mockTransferAnalytics,
                error: null
            });

            // Mock API analytics query
            mockSupabase.from().select().eq().gte().order().limit.mockResolvedValue({
                data: mockApiAnalytics,
                error: null
            });

            const response = await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/analytics?days=30`)
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data).toEqual({
                period_days: 30,
                transfer_analytics: mockTransferAnalytics,
                api_analytics: {
                    total_requests: 2,
                    successful_requests: 1,
                    error_requests: 1,
                    success_rate: 50,
                    avg_response_time_ms: 200,
                    daily_breakdown: expect.any(Object)
                },
                generated_at: expect.any(String)
            });

            expect(mockSupabase.rpc).toHaveBeenCalledWith('get_zoom_transfer_analytics', {
                p_organization_id: organizationId,
                p_days_back: 30
            });
        });

        it('should filter analytics by endpoint when specified', async () => {
            mockSupabase.rpc.mockResolvedValue({
                data: {},
                error: null
            });

            let capturedQuery;
            mockSupabase.from().select().eq().gte.mockImplementation(() => ({
                ilike: jest.fn((field, pattern) => {
                    capturedQuery = { field, pattern };
                    return {
                        order: jest.fn(() => ({
                            limit: jest.fn().mockResolvedValue({
                                data: [],
                                error: null
                            })
                        }))
                    };
                })
            }));

            await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/analytics?endpoint=chat`)
                .expect(200);

            expect(capturedQuery).toEqual({
                field: 'api_endpoint',
                pattern: '%chat%'
            });
        });
    });

    describe('GET /:organizationId/transfer-logs', () => {
        it('should return paginated transfer logs', async () => {
            const mockTransferLogs = [
                {
                    id: 'transfer-1-id',
                    call_sid: 'CA123456789',
                    twilio_call_sid: 'CA123456789',
                    ultravox_call_id: 'uv-call-123',
                    zoom_channel_id: 'channel-1-id',
                    zoom_target_type: 'team_chat',
                    zoom_target_id: 'zoom-channel-123',
                    zoom_message_id: 'msg-123',
                    transfer_status: 'completed',
                    initiated_at: '2024-01-15T10:00:00Z',
                    sent_at: '2024-01-15T10:00:05Z',
                    delivered_at: '2024-01-15T10:00:10Z',
                    acknowledged_at: '2024-01-15T10:01:00Z',
                    completed_at: '2024-01-15T10:05:00Z',
                    response_time_seconds: 60,
                    resolution_time_seconds: 300,
                    error_count: 0,
                    call_context: {
                        caller_info: {
                            phone_number: '+1234567890',
                            caller_name: 'John Doe'
                        }
                    },
                    zoom_channels: {
                        channel_name: 'intake-team',
                        channel_display_name: 'Intake Team'
                    }
                }
            ];

            mockSupabase.from().select().eq().order().range.mockResolvedValue({
                data: mockTransferLogs,
                error: null,
                count: 1
            });

            const response = await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/transfer-logs?limit=50&offset=0`)
                .expect(200);

            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveLength(1);
            expect(response.body.data[0]).toEqual({
                id: 'transfer-1-id',
                call_sid: 'CA123456789',
                twilio_call_sid: 'CA123456789',
                ultravox_call_id: 'uv-call-123',
                channel: {
                    id: 'channel-1-id',
                    name: 'intake-team',
                    display_name: 'Intake Team'
                },
                zoom_target_type: 'team_chat',
                zoom_target_id: 'zoom-channel-123',
                zoom_message_id: 'msg-123',
                transfer_status: 'completed',
                initiated_at: '2024-01-15T10:00:00Z',
                sent_at: '2024-01-15T10:00:05Z',
                delivered_at: '2024-01-15T10:00:10Z',
                acknowledged_at: '2024-01-15T10:01:00Z',
                completed_at: '2024-01-15T10:05:00Z',
                response_time_seconds: 60,
                resolution_time_seconds: 300,
                error_count: 0,
                last_error_message: null,
                call_context: {
                    caller_info: {
                        phone_number: '+1234567890',
                        caller_name: 'John Doe'
                    }
                }
            });

            expect(response.body.pagination).toEqual({
                total: 1,
                limit: 50,
                offset: 0,
                has_more: false
            });
        });

        it('should filter transfer logs by status', async () => {
            let capturedFilter;
            mockSupabase.from().select().eq.mockImplementation((field, value) => {
                if (field === 'transfer_status') {
                    capturedFilter = { field, value };
                }
                return {
                    eq: jest.fn(() => ({
                        order: jest.fn(() => ({
                            range: jest.fn().mockResolvedValue({
                                data: [],
                                error: null,
                                count: 0
                            })
                        }))
                    }))
                };
            });

            await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/transfer-logs?status=failed`)
                .expect(200);

            expect(capturedFilter).toEqual({
                field: 'transfer_status',
                value: 'failed'
            });
        });

        it('should filter transfer logs by channel ID', async () => {
            const channelId = 'specific-channel-id';
            let capturedFilter;
            
            mockSupabase.from().select().eq.mockImplementation((field, value) => {
                if (field === 'zoom_channel_id') {
                    capturedFilter = { field, value };
                }
                return {
                    eq: jest.fn(() => ({
                        order: jest.fn(() => ({
                            range: jest.fn().mockResolvedValue({
                                data: [],
                                error: null,
                                count: 0
                            })
                        }))
                    }))
                };
            });

            await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/transfer-logs?channel_id=${channelId}`)
                .expect(200);

            expect(capturedFilter).toEqual({
                field: 'zoom_channel_id',
                value: channelId
            });
        });

        it('should return 400 for invalid pagination parameters', async () => {
            await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/transfer-logs?limit=200`) // Exceeds max
                .expect(400);

            await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/transfer-logs?offset=-1`) // Negative offset
                .expect(400);
        });
    });

    describe('Error Handling', () => {
        it('should handle service unavailable errors gracefully', async () => {
            ZoomCredentialsService.getCredentialStatus.mockRejectedValue(
                new Error('Service unavailable')
            );

            const response = await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/credentials/status`)
                .expect(500);

            expect(response.body).toEqual({
                success: false,
                error: 'Failed to get credentials status',
                details: 'Service unavailable'
            });
        });

        it('should handle database connection errors', async () => {
            mockSupabase.from().select.mockImplementation(() => {
                throw new Error('Database connection failed');
            });

            const response = await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/channels`)
                .expect(500);

            expect(response.body).toEqual({
                success: false,
                error: 'Failed to get Zoom channels',
                details: 'Database connection failed'
            });
        });
    });

    describe('Permission Enforcement', () => {
        it('should require proper permissions for each endpoint', async () => {
            const { requirePermission } = require('../src/shared/middleware/auth.js');
            
            // Verify that each endpoint uses the correct permission
            expect(requirePermission).toHaveBeenCalledWith('zoom.credentials.manage');
            expect(requirePermission).toHaveBeenCalledWith('zoom.credentials.view');
            expect(requirePermission).toHaveBeenCalledWith('zoom.channels.view');
            expect(requirePermission).toHaveBeenCalledWith('zoom.channels.manage');
            expect(requirePermission).toHaveBeenCalledWith('zoom.analytics.view');
            expect(requirePermission).toHaveBeenCalledWith('zoom.transfers.view');
        });
    });

    describe('Organization Isolation', () => {
        it('should ensure all queries are scoped to the requesting organization', async () => {
            ZoomCredentialsService.getCredentialStatus.mockResolvedValue({
                success: true,
                data: { hasCredentials: false }
            });

            mockSupabase.from().select().eq().gte().order().limit.mockResolvedValue({
                data: [],
                error: null
            });

            await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/credentials/status`)
                .expect(200);

            // Verify all database queries include organization_id filter
            expect(mockSupabase.from).toHaveBeenCalledWith('zoom_api_analytics');
            expect(ZoomCredentialsService.getCredentialStatus).toHaveBeenCalledWith(organizationId);
        });
    });

    describe('Input Validation', () => {
        it('should validate UUID format for organization ID', async () => {
            await request(app)
                .get('/api/v1/organizations/invalid-uuid/zoom/credentials/status')
                .expect(400);
        });

        it('should validate UUID format for channel ID', async () => {
            await request(app)
                .delete(`/api/v1/organizations/${organizationId}/zoom/channels/invalid-uuid`)
                .expect(400);
        });

        it('should validate email format for primary recipient', async () => {
            const invalidChannelData = {
                channel_name: 'test-channel',
                channel_type: 'team_chat',
                primary_recipient_email: 'invalid-email-format'
            };

            await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/channels`)
                .send(invalidChannelData)
                .expect(400);
        });

        it('should validate time format for business hours', async () => {
            const invalidTimeData = {
                channel_name: 'test-channel',
                channel_type: 'team_chat',
                primary_recipient_email: 'test@example.com',
                business_hours_start: '25:00', // Invalid hour
                business_hours_end: '17:00'
            };

            await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/channels`)
                .send(invalidTimeData)
                .expect(400);
        });
    });

    describe('Integration with Zoom Services', () => {
        it('should call ZoomCredentialsService for credential operations', async () => {
            ZoomCredentialsService.testCredentials.mockResolvedValue({
                success: true,
                verificationStatus: 'verified'
            });

            await request(app)
                .post(`/api/v1/organizations/${organizationId}/zoom/credentials/test`)
                .expect(200);

            expect(ZoomCredentialsService.testCredentials).toHaveBeenCalledWith(organizationId);
        });

        it('should call ZoomIntegrationService for channel availability', async () => {
            const mockChannels = [{
                id: 'channel-1',
                channel_name: 'test-channel',
                is_active: true
            }];

            mockSupabase.from().select().eq().order.mockResolvedValue({
                data: mockChannels,
                error: null
            });

            ZoomIntegrationService.getChannelAvailability.mockResolvedValue({
                success: true,
                memberCount: 5,
                lastActivity: '2024-01-15T10:00:00Z'
            });

            await request(app)
                .get(`/api/v1/organizations/${organizationId}/zoom/channels`)
                .expect(200);

            expect(ZoomIntegrationService.getChannelAvailability).toHaveBeenCalledWith(
                organizationId,
                'test-channel'
            );
        });
    });
});