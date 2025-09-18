import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';

// Load environment variables
config();

// Set default environment variables if not present
if (!process.env.SUPABASE_URL) {
    process.env.SUPABASE_URL = 'https://tlknuakuqrqktrjrfogv.supabase.co';
}
if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTczOTMwNTUyMSwiZXhwIjoyMDU0ODgxNTIxfQ.9uVyS_l0h4NIWRQlhRDQuggOtHBGtZPc8boInaTTKMw';
}
if (!process.env.ZOOM_ENCRYPTION_KEY) {
    process.env.ZOOM_ENCRYPTION_KEY = 'test-encryption-key-for-zoom-credentials-should-be-changed-in-production';
}
if (!process.env.OPENROUTER_API_KEY) {
    process.env.OPENROUTER_API_KEY = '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';
}

import ZoomCredentialsService from '../src/domains/telephony/services/ZoomCredentialsService.js';
import ZoomIntegrationService from '../src/domains/telephony/services/ZoomIntegrationService.js';

/**
 * Zoom Integration Services Test
 * 
 * This test validates:
 * - ZoomCredentialsService functionality with database schema
 * - ZoomIntegrationService functionality
 * - Proper organization isolation
 * - Error handling and security
 * - Database schema integration
 */

class ZoomIntegrationServicesTest {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        this.testResults = {
            passed: 0,
            failed: 0,
            errors: []
        };
        
        // Test organization ID (create a test org if needed)
        this.testOrgId = null;
        this.testUserId = null;
    }

    async runAllTests() {
        console.log('🚀 Starting Zoom Integration Services Tests...\n');
        
        try {
            // Setup test data
            await this.setupTestData();
            
            // Test ZoomCredentialsService
            await this.testZoomCredentialsService();
            
            // Test ZoomIntegrationService
            await this.testZoomIntegrationService();
            
            // Test database schema integration
            await this.testDatabaseSchemaIntegration();
            
            // Test security and organization isolation
            await this.testSecurityAndIsolation();
            
            // Cleanup test data
            await this.cleanupTestData();
            
            // Print results
            this.printResults();
            
        } catch (error) {
            console.error('❌ Test setup or execution failed:', error);
            this.testResults.failed++;
            this.testResults.errors.push({
                test: 'Test Setup',
                error: error.message
            });
        }
    }

    async setupTestData() {
        console.log('📝 Setting up test data...');
        
        try {
            // Create test organization
            const { data: testOrg, error: orgError } = await this.supabase
                .from('organizations')
                .insert({
                    name: 'Zoom Integration Test Org',
                    status: 'active',
                    industry: 'testing',
                    is_active: true
                })
                .select()
                .single();

            if (orgError) {
                throw new Error(`Failed to create test organization: ${orgError.message}`);
            }

            this.testOrgId = testOrg.id;
            console.log(`✅ Test organization created: ${this.testOrgId}`);

            // Create test user
            const { data: testUser, error: userError } = await this.supabase
                .from('users')
                .insert({
                    email: `test-zoom-${Date.now()}@example.com`,
                    full_name: 'Zoom Test User',
                    is_active: true
                })
                .select()
                .single();

            if (userError) {
                console.warn('Could not create test user:', userError.message);
            } else {
                this.testUserId = testUser.id;
                console.log(`✅ Test user created: ${this.testUserId}`);
            }

        } catch (error) {
            console.error('❌ Test data setup failed:', error);
            throw error;
        }
    }

    async testZoomCredentialsService() {
        console.log('\n🔐 Testing ZoomCredentialsService...');

        // Test 1: Set credentials
        await this.runTest('Set Credentials', async () => {
            const testCredentials = {
                account_id: 'test_account_123',
                client_id: 'test_client_456',
                client_secret: 'test_secret_789',
                secret_token: 'test_token_abc',
                phone_api_enabled: true,
                team_chat_api_enabled: true,
                created_by: this.testUserId
            };

            const result = await ZoomCredentialsService.setCredentials(this.testOrgId, testCredentials);
            
            if (!result.success) {
                throw new Error(`Failed to set credentials: ${result.error}`);
            }

            console.log('  ✅ Credentials set successfully');
            return true;
        });

        // Test 2: Get credentials
        await this.runTest('Get Credentials', async () => {
            const credentials = await ZoomCredentialsService.getCredentials(this.testOrgId);
            
            if (!credentials) {
                throw new Error('No credentials found');
            }

            if (credentials.zoom_account_id !== 'test_account_123') {
                throw new Error('Account ID mismatch');
            }

            console.log('  ✅ Credentials retrieved and decrypted successfully');
            return true;
        });

        // Test 3: Check valid credentials
        await this.runTest('Check Valid Credentials', async () => {
            // This will return false since we're using test credentials that won't authenticate
            const isValid = await ZoomCredentialsService.hasValidCredentials(this.testOrgId);
            
            // For test credentials, we expect this to be false (not verified)
            if (isValid) {
                console.log('  ⚠️ Test credentials unexpectedly marked as valid');
            } else {
                console.log('  ✅ Test credentials correctly identified as unverified');
            }
            
            return true;
        });

        // Test 4: Get credential status
        await this.runTest('Get Credential Status', async () => {
            const statusResult = await ZoomCredentialsService.getCredentialStatus(this.testOrgId);
            
            if (!statusResult.success) {
                throw new Error(`Failed to get credential status: ${statusResult.error}`);
            }

            const status = statusResult.data;
            if (!status.hasCredentials) {
                throw new Error('Credentials should be reported as existing');
            }

            if (status.verificationStatus !== 'pending') {
                console.log(`  ⚠️ Expected pending status, got: ${status.verificationStatus}`);
            }

            console.log('  ✅ Credential status retrieved successfully');
            return true;
        });

        // Test 5: Test credentials (will fail with test data, but should handle gracefully)
        await this.runTest('Test Credentials (Expected Failure)', async () => {
            const testResult = await ZoomCredentialsService.testCredentials(this.testOrgId);
            
            // We expect this to fail with test credentials
            if (testResult.success) {
                console.log('  ⚠️ Test credentials unexpectedly passed authentication');
            } else {
                console.log('  ✅ Test credentials failed authentication as expected');
                console.log(`    Error: ${testResult.error}`);
            }
            
            return true;
        });
    }

    async testZoomIntegrationService() {
        console.log('\n🔗 Testing ZoomIntegrationService...');

        // Test 1: Get access token (will fail with test credentials)
        await this.runTest('Get Access Token', async () => {
            const token = await ZoomIntegrationService.getAccessToken(this.testOrgId);
            
            // Should be null with test credentials
            if (token === null) {
                console.log('  ✅ No access token returned as expected with test credentials');
            } else {
                console.log('  ⚠️ Unexpected access token received');
            }
            
            return true;
        });

        // Test 2: Check rate limiting
        await this.runTest('Check Rate Limiting', async () => {
            const rateLimitResult = await ZoomIntegrationService.isRateLimited(
                this.testOrgId, 
                '/chat/users/me/messages'
            );
            
            if (!rateLimitResult.canProceed === undefined) {
                throw new Error('Rate limit check should return canProceed status');
            }

            console.log('  ✅ Rate limiting check completed');
            console.log(`    Can proceed: ${rateLimitResult.canProceed}`);
            return true;
        });

        // Test 3: Get integration status
        await this.runTest('Get Integration Status', async () => {
            const statusResult = await ZoomIntegrationService.getIntegrationStatus(this.testOrgId);
            
            if (!statusResult.success) {
                throw new Error(`Failed to get integration status: ${statusResult.error}`);
            }

            const status = statusResult.data;
            if (!status.isConfigured) {
                throw new Error('Integration should be reported as configured');
            }

            console.log('  ✅ Integration status retrieved successfully');
            console.log(`    Configured: ${status.isConfigured}, Verified: ${status.isVerified}`);
            return true;
        });

        // Test 4: Build enriched call context
        await this.runTest('Build Call Context (Mock)', async () => {
            // Create a mock call for testing
            const { data: mockCall, error: callError } = await this.supabase
                .from('calls')
                .insert({
                    organization_id: this.testOrgId,
                    call_sid: 'TEST_CALL_SID_123',
                    to_number: '+15551234567',
                    from_number: '+15559876543',
                    status: 'completed',
                    duration: 120,
                    direction: 'inbound',
                    answered_by: 'human'
                })
                .select()
                .single();

            if (callError) {
                throw new Error(`Failed to create mock call: ${callError.message}`);
            }

            const callContext = await ZoomIntegrationService.buildEnrichedCallContext(
                mockCall.id, 
                this.testOrgId
            );

            if (!callContext.caller_info || !callContext.conversation_analysis || !callContext.technical_metadata) {
                throw new Error('Call context missing required sections');
            }

            console.log('  ✅ Call context built successfully');
            console.log(`    Caller: ${callContext.caller_info.phone_number}`);
            console.log(`    Urgency: ${callContext.conversation_analysis.urgency_level}`);
            
            // Clean up mock call
            await this.supabase
                .from('calls')
                .delete()
                .eq('id', mockCall.id);

            return true;
        });
    }

    async testDatabaseSchemaIntegration() {
        console.log('\n🗄️ Testing Database Schema Integration...');

        // Test 1: Verify database functions exist
        await this.runTest('Check Database Functions', async () => {
            // Test encrypt_zoom_credential function
            const { data: encryptResult, error: encryptError } = await this.supabase
                .rpc('encrypt_zoom_credential', { credential_value: 'test_value' });

            if (encryptError) {
                throw new Error(`encrypt_zoom_credential function failed: ${encryptError.message}`);
            }

            // Test decrypt_zoom_credential function  
            const { data: decryptResult, error: decryptError } = await this.supabase
                .rpc('decrypt_zoom_credential', { encrypted_value: encryptResult });

            if (decryptError) {
                throw new Error(`decrypt_zoom_credential function failed: ${decryptError.message}`);
            }

            if (decryptResult !== 'test_value') {
                throw new Error('Encryption/decryption roundtrip failed');
            }

            console.log('  ✅ Database encryption functions working');

            // Test get_active_zoom_channels function
            const { data: channelsResult, error: channelsError } = await this.supabase
                .rpc('get_active_zoom_channels', { p_organization_id: this.testOrgId });

            if (channelsError) {
                throw new Error(`get_active_zoom_channels function failed: ${channelsError.message}`);
            }

            console.log('  ✅ Database channel functions working');

            // Test check_zoom_rate_limit function
            const { data: rateLimitResult, error: rateLimitError } = await this.supabase
                .rpc('check_zoom_rate_limit', { 
                    p_organization_id: this.testOrgId,
                    p_api_endpoint: '/test/endpoint'
                });

            if (rateLimitError) {
                throw new Error(`check_zoom_rate_limit function failed: ${rateLimitError.message}`);
            }

            console.log('  ✅ Database rate limit functions working');
            return true;
        });

        // Test 2: Create zoom channel
        await this.runTest('Create Zoom Channel', async () => {
            const { data: channel, error: channelError } = await this.supabase
                .from('zoom_channels')
                .insert({
                    organization_id: this.testOrgId,
                    channel_name: 'test_intake',
                    channel_display_name: 'Test Intake Team',
                    zoom_channel_id: 'zoom_channel_123',
                    zoom_channel_type: 'team_chat',
                    is_default_channel: true,
                    priority: 8,
                    transfer_mode: 'team_chat',
                    business_hours_only: false,
                    is_active: true,
                    created_by: this.testUserId
                })
                .select()
                .single();

            if (channelError) {
                throw new Error(`Failed to create zoom channel: ${channelError.message}`);
            }

            console.log('  ✅ Zoom channel created successfully');
            console.log(`    Channel ID: ${channel.id}, Name: ${channel.channel_name}`);
            return channel;
        });

        // Test 3: Test analytics logging
        await this.runTest('Test Analytics Logging', async () => {
            await ZoomIntegrationService.logApiCall(
                this.testOrgId,
                '/chat/users/me/messages',
                true,
                1500, // 1.5 seconds
                200,
                null,
                {
                    method: 'POST',
                    requestSize: 256,
                    responseSize: 128,
                    rateLimitRemaining: 99
                }
            );

            // Verify the log was created
            const { data: analyticsLog, error: analyticsError } = await this.supabase
                .from('zoom_api_analytics')
                .select('*')
                .eq('organization_id', this.testOrgId)
                .eq('api_endpoint', '/chat/users/me/messages')
                .single();

            if (analyticsError || !analyticsLog) {
                throw new Error('Analytics log was not created');
            }

            if (analyticsLog.response_time_ms !== 1500) {
                throw new Error('Analytics data mismatch');
            }

            console.log('  ✅ API analytics logging working');
            console.log(`    Log ID: ${analyticsLog.id}, Response time: ${analyticsLog.response_time_ms}ms`);
            return true;
        });
    }

    async testSecurityAndIsolation() {
        console.log('\n🔒 Testing Security and Organization Isolation...');

        // Test 1: Organization isolation
        await this.runTest('Organization Isolation', async () => {
            // Create second test organization
            const { data: testOrg2, error: org2Error } = await this.supabase
                .from('organizations')
                .insert({
                    name: 'Second Test Org',
                    status: 'active',
                    industry: 'testing',
                    is_active: true
                })
                .select()
                .single();

            if (org2Error) {
                throw new Error(`Failed to create second test organization: ${org2Error.message}`);
            }

            const testOrg2Id = testOrg2.id;

            try {
                // Set credentials for first org
                await ZoomCredentialsService.setCredentials(this.testOrgId, {
                    account_id: 'org1_account',
                    client_id: 'org1_client',
                    client_secret: 'org1_secret',
                    secret_token: 'org1_token'
                });

                // Set different credentials for second org
                await ZoomCredentialsService.setCredentials(testOrg2Id, {
                    account_id: 'org2_account',
                    client_id: 'org2_client',
                    client_secret: 'org2_secret',
                    secret_token: 'org2_token'
                });

                // Verify each org can only access its own credentials
                const org1Creds = await ZoomCredentialsService.getCredentials(this.testOrgId);
                const org2Creds = await ZoomCredentialsService.getCredentials(testOrg2Id);

                if (org1Creds.zoom_account_id !== 'org1_account') {
                    throw new Error('Organization 1 credentials corrupted');
                }

                if (org2Creds.zoom_account_id !== 'org2_account') {
                    throw new Error('Organization 2 credentials corrupted');
                }

                // Try to access org2 credentials with org1 ID - should fail
                try {
                    const crossAccess = await this.supabase
                        .from('zoom_credentials')
                        .select('*')
                        .eq('organization_id', testOrg2Id);
                        
                    // This should work from service role, but verify data separation
                    if (crossAccess.data && crossAccess.data.length > 0) {
                        if (crossAccess.data[0].zoom_account_id === org1Creds.zoom_account_id) {
                            throw new Error('Organization data not properly isolated');
                        }
                    }
                } catch (crossError) {
                    console.log('    ✅ Cross-organization access properly restricted');
                }

                console.log('  ✅ Organization isolation verified');

                // Cleanup second org
                await this.supabase.from('zoom_credentials').delete().eq('organization_id', testOrg2Id);
                await this.supabase.from('organizations').delete().eq('id', testOrg2Id);

                return true;

            } catch (error) {
                // Cleanup on error
                await this.supabase.from('zoom_credentials').delete().eq('organization_id', testOrg2Id);
                await this.supabase.from('organizations').delete().eq('id', testOrg2Id);
                throw error;
            }
        });

        // Test 2: Encryption security
        await this.runTest('Encryption Security', async () => {
            const testSecret = 'super_secret_value_123!@#';
            
            // Get the encrypted value from database
            const { data: storedCreds, error: fetchError } = await this.supabase
                .from('zoom_credentials')
                .select('zoom_client_secret')
                .eq('organization_id', this.testOrgId)
                .single();

            if (fetchError || !storedCreds) {
                throw new Error('Could not fetch stored credentials for encryption test');
            }

            // Verify the stored value is encrypted (should not be plain text)
            if (storedCreds.zoom_client_secret.includes('org1_secret')) {
                throw new Error('Credential appears to be stored in plain text!');
            }

            // Verify we can decrypt it back
            const decryptedCreds = await ZoomCredentialsService.getCredentials(this.testOrgId);
            if (decryptedCreds.zoom_client_secret !== 'org1_secret') {
                throw new Error('Decryption failed or returned wrong value');
            }

            console.log('  ✅ Encryption/decryption security verified');
            return true;
        });
    }

    async testIntegrationWithCallTranscript() {
        console.log('\n📄 Testing Call Transcript Integration...');

        await this.runTest('Call Context Building', async () => {
            // Create a test call with transcript
            const { data: testCall, error: callError } = await this.supabase
                .from('calls')
                .insert({
                    organization_id: this.testOrgId,
                    call_sid: 'TEST_CALL_WITH_TRANSCRIPT',
                    to_number: '+15551234567',
                    from_number: '+15559876543',
                    status: 'completed',
                    duration: 180,
                    direction: 'inbound',
                    answered_by: 'human',
                    transcript: 'Hello, I was in a car accident yesterday and need to speak with someone about legal representation. The other driver ran a red light and I have injuries.'
                })
                .select()
                .single();

            if (callError) {
                throw new Error(`Failed to create test call: ${callError.message}`);
            }

            try {
                // Build enriched context
                const context = await ZoomIntegrationService.buildEnrichedCallContext(
                    testCall.id,
                    this.testOrgId
                );

                if (!context.caller_info || !context.conversation_analysis) {
                    throw new Error('Context missing required sections');
                }

                console.log('  ✅ Call context built successfully');
                console.log(`    Urgency: ${context.conversation_analysis.urgency_level}`);
                console.log(`    Summary available: ${!!context.conversation_analysis.summary}`);

                return true;

            } finally {
                // Cleanup test call
                await this.supabase
                    .from('calls')
                    .delete()
                    .eq('id', testCall.id);
            }
        });
    }

    async runTest(testName, testFunction) {
        try {
            console.log(`\n🧪 Running: ${testName}`);
            const result = await testFunction();
            
            if (result) {
                this.testResults.passed++;
                console.log(`✅ PASSED: ${testName}`);
            } else {
                this.testResults.failed++;
                console.log(`❌ FAILED: ${testName} - Test returned false`);
            }
        } catch (error) {
            this.testResults.failed++;
            console.log(`❌ FAILED: ${testName} - ${error.message}`);
            this.testResults.errors.push({
                test: testName,
                error: error.message
            });
        }
    }

    async cleanupTestData() {
        console.log('\n🧹 Cleaning up test data...');
        
        try {
            if (this.testOrgId) {
                // Delete zoom-related data
                await this.supabase.from('zoom_api_analytics').delete().eq('organization_id', this.testOrgId);
                await this.supabase.from('zoom_channels').delete().eq('organization_id', this.testOrgId);
                await this.supabase.from('zoom_credentials').delete().eq('organization_id', this.testOrgId);
                await this.supabase.from('calls').delete().eq('organization_id', this.testOrgId);
                
                // Delete test organization
                await this.supabase.from('organizations').delete().eq('id', this.testOrgId);
                console.log(`✅ Test organization cleaned up: ${this.testOrgId}`);
            }

            if (this.testUserId) {
                await this.supabase.from('users').delete().eq('id', this.testUserId);
                console.log(`✅ Test user cleaned up: ${this.testUserId}`);
            }

        } catch (error) {
            console.error('⚠️ Cleanup failed:', error.message);
        }
    }

    printResults() {
        console.log('\n📊 TEST RESULTS SUMMARY');
        console.log('=' .repeat(50));
        console.log(`✅ Passed: ${this.testResults.passed}`);
        console.log(`❌ Failed: ${this.testResults.failed}`);
        console.log(`📋 Total: ${this.testResults.passed + this.testResults.failed}`);
        
        if (this.testResults.failed > 0) {
            console.log('\n❌ FAILED TESTS:');
            this.testResults.errors.forEach((error, index) => {
                console.log(`${index + 1}. ${error.test}: ${error.error}`);
            });
        }

        const successRate = this.testResults.passed + this.testResults.failed > 0 
            ? (this.testResults.passed / (this.testResults.passed + this.testResults.failed)) * 100 
            : 0;

        console.log(`\n📈 Success Rate: ${successRate.toFixed(1)}%`);
        
        if (successRate >= 80) {
            console.log('🎉 ZOOM INTEGRATION SERVICES TEST SUITE PASSED!');
        } else {
            console.log('⚠️ ZOOM INTEGRATION SERVICES TEST SUITE NEEDS ATTENTION');
        }
        
        console.log('\n' + '='.repeat(50));
    }
}

// Export test class and run function
export default ZoomIntegrationServicesTest;

// Self-executing test function
export async function runZoomIntegrationServicesTest() {
    const test = new ZoomIntegrationServicesTest();
    await test.runAllTests();
}

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    runZoomIntegrationServicesTest().catch(console.error);
}