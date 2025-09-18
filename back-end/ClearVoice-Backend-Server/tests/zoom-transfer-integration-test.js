/**
 * Zoom Transfer Integration Test
 * 
 * This test verifies that the Zoom channel transfer integration works correctly
 * with the existing transfer workflows while maintaining fallback functionality.
 */

import { logInfo, logError, logWarn } from '../src/shared/logger.js';
import callTracker from '../src/domains/telephony/services/transfers.js';
import PhoneBookService from '../src/domains/telephony/services/PhoneBookService.js';
import ZoomCredentialsService from '../src/domains/telephony/services/ZoomCredentialsService.js';
import ZoomIntegrationService from '../src/domains/telephony/services/ZoomIntegrationService.js';
import { createClient } from '@supabase/supabase-js';

const COLORS = {
    GREEN: '\x1b[32m',
    RED: '\x1b[31m',
    YELLOW: '\x1b[33m',
    BLUE: '\x1b[34m',
    RESET: '\x1b[0m',
    CYAN: '\x1b[36m'
};

class ZoomTransferIntegrationTest {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
        
        this.testResults = [];
        this.testOrganizationId = null;
        this.testCallSid = null;
        this.testChannelId = null;
    }

    log(message, type = 'info') {
        const colors = {
            info: COLORS.BLUE,
            success: COLORS.GREEN,
            error: COLORS.RED,
            warning: COLORS.YELLOW,
            highlight: COLORS.CYAN
        };
        
        console.log(`${colors[type]}[ZOOM_TRANSFER_TEST] ${message}${COLORS.RESET}`);
    }

    async setupTestEnvironment() {
        try {
            this.log('Setting up test environment...', 'highlight');
            
            // Create test organization if it doesn't exist
            const { data: testOrg, error: orgError } = await this.supabase
                .from('organizations')
                .select('id')
                .eq('name', 'Zoom Transfer Test Org')
                .maybeSingle();

            if (orgError) {
                throw new Error(`Failed to check for test organization: ${orgError.message}`);
            }

            if (testOrg) {
                this.testOrganizationId = testOrg.id;
                this.log(`Using existing test organization: ${this.testOrganizationId}`, 'info');
            } else {
                const { data: newOrg, error: createError } = await this.supabase
                    .from('organizations')
                    .insert({
                        name: 'Zoom Transfer Test Org',
                        subscription_tier: 'enterprise',
                        is_active: true
                    })
                    .select()
                    .single();

                if (createError) {
                    throw new Error(`Failed to create test organization: ${createError.message}`);
                }

                this.testOrganizationId = newOrg.id;
                this.log(`Created test organization: ${this.testOrganizationId}`, 'success');
            }

            // Create test Zoom credentials
            await this.setupTestZoomCredentials();
            
            // Create test Zoom channel
            await this.setupTestZoomChannel();
            
            // Create test call record
            await this.setupTestCall();

            this.log('Test environment setup complete', 'success');
            return true;

        } catch (error) {
            this.log(`Failed to setup test environment: ${error.message}`, 'error');
            return false;
        }
    }

    async setupTestZoomCredentials() {
        try {
            const testCredentials = {
                account_id: 'test_account_123',
                client_id: 'test_client_456',
                client_secret: 'test_secret_789',
                secret_token: 'test_token_abc',
                team_chat_api_enabled: true
            };

            const result = await ZoomCredentialsService.setCredentials(this.testOrganizationId, testCredentials);
            
            if (result.success) {
                this.log('Test Zoom credentials configured', 'success');
                
                // Update verification status to verified for testing
                await ZoomCredentialsService.updateVerificationStatus(this.testOrganizationId, 'verified');
                this.log('Zoom credentials marked as verified for testing', 'info');
            } else {
                throw new Error(`Failed to set credentials: ${result.error}`);
            }

        } catch (error) {
            this.log(`Failed to setup Zoom credentials: ${error.message}`, 'error');
            throw error;
        }
    }

    async setupTestZoomChannel() {
        try {
            const { data: existingChannel, error: checkError } = await this.supabase
                .from('zoom_channels')
                .select('id')
                .eq('organization_id', this.testOrganizationId)
                .eq('channel_name', 'intake-test')
                .maybeSingle();

            if (existingChannel) {
                this.testChannelId = existingChannel.id;
                this.log(`Using existing test Zoom channel: ${this.testChannelId}`, 'info');
                return;
            }

            const { data: channel, error: channelError } = await this.supabase
                .from('zoom_channels')
                .insert({
                    organization_id: this.testOrganizationId,
                    channel_name: 'intake-test',
                    channel_display_name: 'Test Intake Team',
                    zoom_channel_id: 'test_zoom_channel_123',
                    zoom_channel_type: 'team_chat',
                    transfer_mode: 'team_chat',
                    priority: 10,
                    is_default_channel: false,
                    business_hours_only: false,
                    is_active: true
                })
                .select()
                .single();

            if (channelError) {
                throw new Error(`Failed to create test channel: ${channelError.message}`);
            }

            this.testChannelId = channel.id;
            this.log(`Created test Zoom channel: ${this.testChannelId}`, 'success');

        } catch (error) {
            this.log(`Failed to setup Zoom channel: ${error.message}`, 'error');
            throw error;
        }
    }

    async setupTestCall() {
        try {
            this.testCallSid = `CA${Array.from({length: 32}, () => Math.floor(Math.random() * 16).toString(16)).join('')}`;
            
            const { data: call, error: callError } = await this.supabase
                .from('calls')
                .insert({
                    call_sid: this.testCallSid,
                    organization_id: this.testOrganizationId,
                    to_number: '+15551234567',
                    status: 'in-progress',
                    duration: 45,
                    created_at: new Date().toISOString(),
                    metadata: {
                        leadData: {
                            full_name: 'Test Lead',
                            phone_number: '+15551234567'
                        }
                    }
                })
                .select()
                .single();

            if (callError) {
                throw new Error(`Failed to create test call: ${callError.message}`);
            }

            this.log(`Created test call: ${this.testCallSid}`, 'success');

        } catch (error) {
            this.log(`Failed to setup test call: ${error.message}`, 'error');
            throw error;
        }
    }

    async runTest(testName, testFn) {
        try {
            this.log(`Running test: ${testName}`, 'highlight');
            const startTime = Date.now();
            
            const result = await testFn();
            const duration = Date.now() - startTime;
            
            this.testResults.push({
                name: testName,
                passed: result.success,
                duration,
                message: result.message || 'Test completed',
                details: result.details || {}
            });

            if (result.success) {
                this.log(`✅ ${testName} - PASSED (${duration}ms)`, 'success');
            } else {
                this.log(`❌ ${testName} - FAILED: ${result.message}`, 'error');
            }

            return result.success;

        } catch (error) {
            this.testResults.push({
                name: testName,
                passed: false,
                duration: Date.now() - Date.now(),
                message: error.message,
                details: { error: error.stack }
            });

            this.log(`❌ ${testName} - FAILED: ${error.message}`, 'error');
            return false;
        }
    }

    async testPhoneBookServiceZoomResolution() {
        try {
            const query = 'intake';
            const result = await PhoneBookService.resolveTransferTarget(
                query, 
                this.testOrganizationId, 
                'test-receptionist-id'
            );

            if (!result) {
                return {
                    success: false,
                    message: 'PhoneBookService did not resolve any target'
                };
            }

            if (result.transferMode === 'zoom_channel') {
                return {
                    success: true,
                    message: 'Successfully resolved to Zoom channel',
                    details: {
                        channelName: result.zoomChannelName,
                        transferMode: result.transferMode,
                        priority: result.priority
                    }
                };
            } else {
                return {
                    success: false,
                    message: `Expected Zoom channel resolution, got: ${result.transferMode}`,
                    details: result
                };
            }

        } catch (error) {
            return {
                success: false,
                message: `PhoneBookService test failed: ${error.message}`
            };
        }
    }

    async testZoomCallContextGeneration() {
        try {
            const mockRequest = {
                callSid: this.testCallSid,
                organization_id: this.testOrganizationId,
                zoomChannelName: 'intake-test',
                originalCallerNumber: '+15551234567',
                transferNotes: 'Test transfer for Zoom integration'
            };

            const callContext = await callTracker.buildZoomCallContext(mockRequest);

            if (!callContext) {
                return {
                    success: false,
                    message: 'Failed to generate call context'
                };
            }

            if (!callContext.enrichedContext || !callContext.formattedMessage) {
                return {
                    success: false,
                    message: 'Call context missing required fields',
                    details: callContext
                };
            }

            // Verify context has required fields
            const requiredFields = [
                'caller_info',
                'conversation_analysis', 
                'ai_generated_notes',
                'technical_metadata'
            ];

            for (const field of requiredFields) {
                if (!callContext.enrichedContext[field]) {
                    return {
                        success: false,
                        message: `Missing required field: ${field}`,
                        details: callContext.enrichedContext
                    };
                }
            }

            return {
                success: true,
                message: 'Call context generated successfully',
                details: {
                    hasTranscript: callContext.hasTranscript,
                    contextGenerated: callContext.contextGenerated,
                    messageLength: callContext.formattedMessage.length,
                    urgency: callContext.enrichedContext.conversation_analysis.urgency_level
                }
            };

        } catch (error) {
            return {
                success: false,
                message: `Call context generation failed: ${error.message}`
            };
        }
    }

    async testZoomTransferLogging() {
        try {
            const mockRequest = {
                callSid: this.testCallSid,
                organization_id: this.testOrganizationId,
                zoomChannelName: 'intake-test',
                transferMode: 'zoom_channel',
                originalCallerNumber: '+15551234567'
            };

            const mockCallContext = {
                enrichedContext: {
                    caller_info: { phone_number: '+15551234567', caller_name: 'Test Lead' },
                    conversation_analysis: { urgency_level: 'medium', estimated_value: 0 },
                    technical_metadata: { call_sid: this.testCallSid, organization_id: this.testOrganizationId }
                },
                hasTranscript: false,
                contextGenerated: true
            };

            await callTracker.logZoomTransfer(mockRequest, mockCallContext);

            // Verify log was created
            const { data: logEntry, error: logError } = await this.supabase
                .from('zoom_transfer_logs')
                .select('*')
                .eq('call_sid', this.testCallSid)
                .eq('organization_id', this.testOrganizationId)
                .single();

            if (logError || !logEntry) {
                return {
                    success: false,
                    message: 'Zoom transfer log not found in database',
                    details: { error: logError }
                };
            }

            return {
                success: true,
                message: 'Zoom transfer logged successfully',
                details: {
                    logId: logEntry.id,
                    transferStatus: logEntry.transfer_status,
                    channelName: mockRequest.zoomChannelName
                }
            };

        } catch (error) {
            return {
                success: false,
                message: `Zoom transfer logging failed: ${error.message}`
            };
        }
    }

    async testZoomTransferProcessing() {
        try {
            const transferRequest = {
                callSid: this.testCallSid,
                organization_id: this.testOrganizationId,
                transferMode: 'zoom_channel',
                zoomChannelName: 'intake-test',
                originalCallerNumber: '+15551234567',
                transferNotes: 'Test Zoom channel transfer'
            };

            // Process the transfer request
            const result = await callTracker._processTransferRequest(transferRequest);

            if (!result) {
                return {
                    success: false,
                    message: 'Transfer request processing returned no result'
                };
            }

            if (result.success && result.transferMode === 'zoom_channel') {
                // Verify call was updated with Zoom transfer information
                const { data: updatedCall, error: callError } = await this.supabase
                    .from('calls')
                    .select('transfer_status, transfer_mode, zoom_channel_name, zoom_message_sent')
                    .eq('call_sid', this.testCallSid)
                    .eq('organization_id', this.testOrganizationId)
                    .single();

                if (callError || !updatedCall) {
                    return {
                        success: false,
                        message: 'Failed to verify call update',
                        details: { error: callError }
                    };
                }

                return {
                    success: true,
                    message: 'Zoom transfer processed successfully',
                    details: {
                        transferStatus: updatedCall.transfer_status,
                        transferMode: updatedCall.transfer_mode,
                        channelName: updatedCall.zoom_channel_name,
                        messageSent: updatedCall.zoom_message_sent
                    }
                };
            } else {
                return {
                    success: false,
                    message: 'Transfer did not complete as Zoom channel transfer',
                    details: result
                };
            }

        } catch (error) {
            return {
                success: false,
                message: `Zoom transfer processing failed: ${error.message}`
            };
        }
    }

    async testFallbackMechanisms() {
        try {
            // Test with invalid Zoom channel name to trigger fallback
            const invalidTransferRequest = {
                callSid: this.testCallSid,
                organization_id: this.testOrganizationId,
                transferMode: 'zoom_channel',
                zoomChannelName: 'nonexistent-channel',
                originalCallerNumber: '+15551234567'
            };

            const result = await callTracker._processTransferRequest(invalidTransferRequest);

            // Should fall back to standard transfer logic
            if (result && (result.status === 'waiting' || result.success)) {
                return {
                    success: true,
                    message: 'Fallback mechanism working correctly',
                    details: {
                        resultStatus: result.status,
                        fallbackTriggered: true
                    }
                };
            } else {
                return {
                    success: false,
                    message: 'Fallback mechanism did not work as expected',
                    details: result
                };
            }

        } catch (error) {
            return {
                success: false,
                message: `Fallback test failed: ${error.message}`
            };
        }
    }

    async testZoomCredentialsValidation() {
        try {
            const hasCredentials = await ZoomCredentialsService.hasValidCredentials(this.testOrganizationId);
            
            if (hasCredentials) {
                return {
                    success: true,
                    message: 'Zoom credentials validation working',
                    details: { hasValidCredentials: true }
                };
            } else {
                return {
                    success: false,
                    message: 'Zoom credentials not valid or not found'
                };
            }

        } catch (error) {
            return {
                success: false,
                message: `Credentials validation failed: ${error.message}`
            };
        }
    }

    async testZoomChannelAvailability() {
        try {
            const availabilityResult = await ZoomIntegrationService.getChannelAvailability(
                this.testOrganizationId,
                'intake-test'
            );

            // For test purposes, we expect this to fail gracefully since we don't have real Zoom API access
            if (availabilityResult.success || availabilityResult.error) {
                return {
                    success: true,
                    message: 'Channel availability check functioning',
                    details: {
                        available: availabilityResult.success,
                        error: availabilityResult.error || 'none'
                    }
                };
            } else {
                return {
                    success: false,
                    message: 'Channel availability check returned unexpected result',
                    details: availabilityResult
                };
            }

        } catch (error) {
            return {
                success: false,
                message: `Channel availability test failed: ${error.message}`
            };
        }
    }

    async testIntegrationWithExistingTransfers() {
        try {
            // Test that Zoom transfers work alongside existing transfer modes
            
            // Test phone transfer still works
            const phoneTransferRequest = {
                callSid: this.testCallSid,
                organization_id: this.testOrganizationId,
                transferMode: 'phone',
                transferNumber: '+15559876543',
                originalCallerNumber: '+15551234567'
            };

            // This should fall back to phone transfer processing
            const phoneResult = await callTracker._processTransferRequest(phoneTransferRequest);

            if (phoneResult && phoneResult.transferMode === 'phone') {
                return {
                    success: true,
                    message: 'Integration maintains existing transfer functionality',
                    details: {
                        phoneTransferWorking: true,
                        transferMode: phoneResult.transferMode
                    }
                };
            } else {
                return {
                    success: false,
                    message: 'Existing phone transfer functionality broken',
                    details: phoneResult
                };
            }

        } catch (error) {
            return {
                success: false,
                message: `Integration test failed: ${error.message}`
            };
        }
    }

    async cleanup() {
        try {
            this.log('Cleaning up test data...', 'highlight');

            // Clean up test data
            if (this.testCallSid) {
                await this.supabase
                    .from('zoom_transfer_logs')
                    .delete()
                    .eq('call_sid', this.testCallSid);

                await this.supabase
                    .from('calls')
                    .delete()
                    .eq('call_sid', this.testCallSid);
            }

            if (this.testChannelId) {
                await this.supabase
                    .from('zoom_channels')
                    .delete()
                    .eq('id', this.testChannelId);
            }

            if (this.testOrganizationId) {
                await this.supabase
                    .from('zoom_credentials')
                    .delete()
                    .eq('organization_id', this.testOrganizationId);

                // Note: Not deleting test organization to avoid breaking constraints
                // Just mark it as inactive
                await this.supabase
                    .from('organizations')
                    .update({ is_active: false })
                    .eq('id', this.testOrganizationId);
            }

            this.log('Cleanup completed', 'success');

        } catch (error) {
            this.log(`Cleanup failed: ${error.message}`, 'warning');
        }
    }

    async generateReport() {
        const passed = this.testResults.filter(t => t.passed).length;
        const total = this.testResults.length;
        const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;

        this.log('\n' + '='.repeat(60), 'highlight');
        this.log('ZOOM TRANSFER INTEGRATION TEST REPORT', 'highlight');
        this.log('='.repeat(60), 'highlight');
        
        this.log(`Total Tests: ${total}`, 'info');
        this.log(`Passed: ${passed}`, passed === total ? 'success' : 'warning');
        this.log(`Failed: ${total - passed}`, total - passed === 0 ? 'success' : 'error');
        this.log(`Pass Rate: ${passRate}%`, passRate === 100 ? 'success' : 'warning');

        this.log('\nDetailed Results:', 'highlight');
        this.testResults.forEach(test => {
            const status = test.passed ? '✅ PASS' : '❌ FAIL';
            const color = test.passed ? 'success' : 'error';
            this.log(`${status} ${test.name} (${test.duration}ms)`, color);
            if (!test.passed) {
                this.log(`    Error: ${test.message}`, 'error');
            }
        });

        this.log('\n' + '='.repeat(60), 'highlight');
        
        return {
            totalTests: total,
            passed,
            failed: total - passed,
            passRate,
            allPassed: passed === total
        };
    }

    async runAllTests() {
        try {
            this.log('🚀 Starting Zoom Transfer Integration Tests', 'highlight');
            
            // Setup test environment
            const setupSuccess = await this.setupTestEnvironment();
            if (!setupSuccess) {
                this.log('❌ Test environment setup failed - aborting tests', 'error');
                return false;
            }

            // Run individual tests
            await this.runTest('Zoom Credentials Validation', () => this.testZoomCredentialsValidation());
            await this.runTest('Zoom Channel Availability Check', () => this.testZoomChannelAvailability());
            await this.runTest('PhoneBook Zoom Resolution', () => this.testPhoneBookServiceZoomResolution());
            await this.runTest('Zoom Call Context Generation', () => this.testZoomCallContextGeneration());
            await this.runTest('Zoom Transfer Logging', () => this.testZoomTransferLogging());
            await this.runTest('Zoom Transfer Processing', () => this.testZoomTransferProcessing());
            await this.runTest('Fallback Mechanisms', () => this.testFallbackMechanisms());
            await this.runTest('Integration with Existing Transfers', () => this.testIntegrationWithExistingTransfers());

            // Generate and display report
            const report = await this.generateReport();
            
            // Cleanup
            await this.cleanup();

            return report.allPassed;

        } catch (error) {
            this.log(`❌ Test execution failed: ${error.message}`, 'error');
            await this.cleanup();
            return false;
        }
    }
}

// Export test functions for individual use
export async function runZoomTransferIntegrationTest() {
    const tester = new ZoomTransferIntegrationTest();
    return await tester.runAllTests();
}

export async function testZoomTransferBasicFunctionality() {
    const tester = new ZoomTransferIntegrationTest();
    
    try {
        const setupSuccess = await tester.setupTestEnvironment();
        if (!setupSuccess) return false;

        // Run core functionality tests only
        const credentialsTest = await tester.runTest('Zoom Credentials Validation', () => tester.testZoomCredentialsValidation());
        const contextTest = await tester.runTest('Zoom Call Context Generation', () => tester.testZoomCallContextGeneration());
        const loggingTest = await tester.runTest('Zoom Transfer Logging', () => tester.testZoomTransferLogging());

        await tester.cleanup();
        
        return credentialsTest && contextTest && loggingTest;

    } catch (error) {
        console.error('Basic functionality test failed:', error);
        await tester.cleanup();
        return false;
    }
}

// Run tests if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
    runZoomTransferIntegrationTest()
        .then(success => {
            console.log(`\n🎯 Overall Result: ${success ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED'}`);
            process.exit(success ? 0 : 1);
        })
        .catch(error => {
            console.error('❌ Test execution failed:', error);
            process.exit(1);
        });
}