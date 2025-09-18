/**
 * Voicemail Notification Integration Test
 * 
 * This test file verifies the integration between the voicemail system
 * and the notification system for all voicemail-related events.
 * 
 * Run this test with: node tests/voicemail-notification-integration-test.js
 */

const { createClient } = require('@supabase/supabase-js');

// Test configuration
const TEST_CONFIG = {
    organizationId: 'test-org-12345',
    organizationName: 'Test Organization',
    testVoicemailId: 'test-voicemail-12345',
    callerName: 'John Doe',
    callerPhoneNumber: '+1234567890',
    baseUrl: process.env.BASE_URL || 'http://localhost:3000'
};

class VoicemailNotificationIntegrationTest {
    constructor() {
        this.supabaseUrl = process.env.SUPABASE_URL;
        this.supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        this.supabaseClient = createClient(this.supabaseUrl, this.supabaseServiceKey);
        this.testResults = [];
        this.notificationIds = [];
    }

    /**
     * Log test result
     */
    logResult(testName, passed, message = '') {
        const result = {
            test: testName,
            passed,
            message,
            timestamp: new Date().toISOString()
        };
        this.testResults.push(result);
        
        const status = passed ? '✅ PASS' : '❌ FAIL';
        console.log(`${status} - ${testName}${message ? ': ' + message : ''}`);
    }

    /**
     * Test 1: Verify voicemail notification types exist
     */
    async testNotificationTypesExist() {
        try {
            const { data: types, error } = await this.supabaseClient
                .from('notification_types')
                .select('name, display_name, severity')
                .in('name', [
                    'new_voicemail_received',
                    'voicemail_transcription_completed',
                    'voicemail_transcription_failed',
                    'high_priority_voicemail',
                    'daily_voicemail_summary',
                    'voicemail_system_error',
                    'voicemail_recording_failed'
                ]);

            if (error) {
                this.logResult('Notification Types Exist', false, `Database error: ${error.message}`);
                return false;
            }

            const expectedTypes = 7;
            const actualTypes = types.length;

            if (actualTypes === expectedTypes) {
                this.logResult('Notification Types Exist', true, `Found all ${expectedTypes} voicemail notification types`);
                return true;
            } else {
                this.logResult('Notification Types Exist', false, `Expected ${expectedTypes} types, found ${actualTypes}`);
                return false;
            }
        } catch (error) {
            this.logResult('Notification Types Exist', false, `Test error: ${error.message}`);
            return false;
        }
    }

    /**
     * Test 2: Test VoicemailNotificationService methods
     */
    async testVoicemailNotificationService() {
        try {
            // Import the service
            const { default: VoicemailNotificationService } = await import('../src/domains/notifications/services/VoicemailNotificationService.js');
            
            // Test new voicemail notification
            const newVoicemailResult = await VoicemailNotificationService.sendNewVoicemailNotification({
                organizationId: TEST_CONFIG.organizationId,
                organizationName: TEST_CONFIG.organizationName,
                voicemailId: TEST_CONFIG.testVoicemailId,
                callerName: TEST_CONFIG.callerName,
                callerPhoneNumber: TEST_CONFIG.callerPhoneNumber,
                durationMinutes: 2.5,
                transcriptionPreview: 'Hello, this is a test voicemail message...',
                priority: 'normal'
            });

            if (newVoicemailResult.success && newVoicemailResult.notification) {
                this.notificationIds.push(newVoicemailResult.notification.id);
                this.logResult('VoicemailNotificationService - New Voicemail', true, 'Successfully created new voicemail notification');
            } else {
                this.logResult('VoicemailNotificationService - New Voicemail', false, 'Failed to create new voicemail notification');
                return false;
            }

            // Test high priority voicemail notification
            const highPriorityResult = await VoicemailNotificationService.sendHighPriorityVoicemailAlert({
                organizationId: TEST_CONFIG.organizationId,
                organizationName: TEST_CONFIG.organizationName,
                voicemailId: TEST_CONFIG.testVoicemailId + '-high',
                callerName: TEST_CONFIG.callerName,
                callerPhoneNumber: TEST_CONFIG.callerPhoneNumber,
                durationMinutes: 1.5,
                transcriptionPreview: 'URGENT: This is a high priority test message...',
                priorityReason: 'High priority caller'
            });

            if (highPriorityResult.success && highPriorityResult.notification) {
                this.notificationIds.push(highPriorityResult.notification.id);
                this.logResult('VoicemailNotificationService - High Priority', true, 'Successfully created high priority voicemail notification');
            } else {
                this.logResult('VoicemailNotificationService - High Priority', false, 'Failed to create high priority voicemail notification');
                return false;
            }

            // Test transcription completed notification
            const transcriptionResult = await VoicemailNotificationService.sendTranscriptionCompletedNotification({
                organizationId: TEST_CONFIG.organizationId,
                organizationName: TEST_CONFIG.organizationName,
                voicemailId: TEST_CONFIG.testVoicemailId,
                callerName: TEST_CONFIG.callerName,
                callerPhoneNumber: TEST_CONFIG.callerPhoneNumber,
                confidencePercentage: 95.5,
                transcriptionPreview: 'Hello, this is a complete transcription of the test voicemail message...'
            });

            if (transcriptionResult.success && transcriptionResult.notification) {
                this.notificationIds.push(transcriptionResult.notification.id);
                this.logResult('VoicemailNotificationService - Transcription Complete', true, 'Successfully created transcription completed notification');
            } else {
                this.logResult('VoicemailNotificationService - Transcription Complete', false, 'Failed to create transcription completed notification');
                return false;
            }

            // Test daily summary (should skip due to no voicemails)
            const summaryResult = await VoicemailNotificationService.sendDailyVoicemailSummary({
                organizationId: TEST_CONFIG.organizationId,
                organizationName: TEST_CONFIG.organizationName,
                totalVoicemails: 0,
                newCount: 0,
                transcribedCount: 0,
                highPriorityCount: 0
            });

            if (summaryResult.success && summaryResult.skipped && summaryResult.reason === 'no_voicemails') {
                this.logResult('VoicemailNotificationService - Daily Summary (Skip)', true, 'Correctly skipped daily summary with no voicemails');
            } else {
                this.logResult('VoicemailNotificationService - Daily Summary (Skip)', false, 'Should have skipped daily summary with no voicemails');
            }

            return true;
        } catch (error) {
            this.logResult('VoicemailNotificationService', false, `Service test error: ${error.message}`);
            return false;
        }
    }

    /**
     * Test 3: Test cooldown functionality
     */
    async testCooldownFunctionality() {
        try {
            const { default: VoicemailNotificationService } = await import('../src/domains/notifications/services/VoicemailNotificationService.js');
            
            // Test cooldown status for a new type
            const cooldownStatus = VoicemailNotificationService.getCooldownStatus(
                TEST_CONFIG.organizationId, 
                'voicemail_system_error'
            );

            if (cooldownStatus.canSend === true && cooldownStatus.lastSentAt === null) {
                this.logResult('Cooldown Functionality - Initial Status', true, 'Correctly shows can send for new notification type');
            } else {
                this.logResult('Cooldown Functionality - Initial Status', false, 'Should show can send for new notification type');
                return false;
            }

            // Send a system error notification to test cooldown
            await VoicemailNotificationService.sendVoicemailErrorNotification({
                organizationId: TEST_CONFIG.organizationId,
                organizationName: TEST_CONFIG.organizationName,
                errorMessage: 'Test system error',
                errorCode: 'TEST_ERROR'
            });

            // Check cooldown status after sending
            const afterSendStatus = VoicemailNotificationService.getCooldownStatus(
                TEST_CONFIG.organizationId, 
                'voicemail_system_error'
            );

            if (afterSendStatus.canSend === false && afterSendStatus.lastSentAt !== null) {
                this.logResult('Cooldown Functionality - After Send', true, 'Correctly shows cooldown active after sending');
            } else {
                this.logResult('Cooldown Functionality - After Send', false, 'Should show cooldown active after sending');
                return false;
            }

            // Clear cooldown and test
            VoicemailNotificationService.clearCooldown(TEST_CONFIG.organizationId, 'voicemail_system_error');
            
            const afterClearStatus = VoicemailNotificationService.getCooldownStatus(
                TEST_CONFIG.organizationId, 
                'voicemail_system_error'
            );

            if (afterClearStatus.canSend === true) {
                this.logResult('Cooldown Functionality - After Clear', true, 'Correctly shows can send after clearing cooldown');
            } else {
                this.logResult('Cooldown Functionality - After Clear', false, 'Should show can send after clearing cooldown');
                return false;
            }

            return true;
        } catch (error) {
            this.logResult('Cooldown Functionality', false, `Cooldown test error: ${error.message}`);
            return false;
        }
    }

    /**
     * Test 4: Verify created notifications in database
     */
    async testNotificationsInDatabase() {
        try {
            if (this.notificationIds.length === 0) {
                this.logResult('Notifications in Database', false, 'No notification IDs to verify');
                return false;
            }

            const { data: notifications, error } = await this.supabaseClient
                .from('notifications')
                .select(`
                    id,
                    organization_id,
                    type_id,
                    severity,
                    title,
                    message,
                    metadata,
                    notification_types (
                        name,
                        display_name
                    )
                `)
                .in('id', this.notificationIds);

            if (error) {
                this.logResult('Notifications in Database', false, `Database error: ${error.message}`);
                return false;
            }

            if (notifications.length === this.notificationIds.length) {
                this.logResult('Notifications in Database', true, `Successfully verified ${notifications.length} notifications in database`);
                
                // Log details of each notification
                notifications.forEach(notification => {
                    console.log(`  - ${notification.notification_types.name}: "${notification.title}"`);
                });
                
                return true;
            } else {
                this.logResult('Notifications in Database', false, `Expected ${this.notificationIds.length} notifications, found ${notifications.length}`);
                return false;
            }
        } catch (error) {
            this.logResult('Notifications in Database', false, `Database verification error: ${error.message}`);
            return false;
        }
    }

    /**
     * Test 5: Test template variable replacement
     */
    async testTemplateVariables() {
        try {
            // Get a notification to check template variable replacement
            if (this.notificationIds.length === 0) {
                this.logResult('Template Variables', false, 'No notifications to check template variables');
                return false;
            }

            const { data: notification, error } = await this.supabaseClient
                .from('notifications')
                .select('title, message, metadata')
                .eq('id', this.notificationIds[0])
                .single();

            if (error) {
                this.logResult('Template Variables', false, `Database error: ${error.message}`);
                return false;
            }

            // Check if template variables were replaced
            const hasOrgName = notification.title.includes(TEST_CONFIG.organizationName);
            const hasCallerName = notification.message.includes(TEST_CONFIG.callerName);
            const hasCallerPhone = notification.message.includes(TEST_CONFIG.callerPhoneNumber);

            if (hasOrgName && hasCallerName && hasCallerPhone) {
                this.logResult('Template Variables', true, 'Template variables correctly replaced in notification content');
                return true;
            } else {
                this.logResult('Template Variables', false, 'Template variables not properly replaced');
                console.log('  Title:', notification.title);
                console.log('  Message:', notification.message);
                return false;
            }
        } catch (error) {
            this.logResult('Template Variables', false, `Template test error: ${error.message}`);
            return false;
        }
    }

    /**
     * Cleanup test data
     */
    async cleanup() {
        try {
            if (this.notificationIds.length > 0) {
                const { error } = await this.supabaseClient
                    .from('notifications')
                    .delete()
                    .in('id', this.notificationIds);

                if (error) {
                    console.log(`⚠️  Warning: Failed to cleanup test notifications: ${error.message}`);
                } else {
                    console.log(`🧹 Cleaned up ${this.notificationIds.length} test notifications`);
                }
            }
        } catch (error) {
            console.log(`⚠️  Warning: Cleanup error: ${error.message}`);
        }
    }

    /**
     * Run all tests
     */
    async runAllTests() {
        console.log('🚀 Starting Voicemail Notification Integration Tests...\n');

        // Check environment variables
        if (!this.supabaseUrl || !this.supabaseServiceKey) {
            console.log('❌ Missing required environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
            return;
        }

        const tests = [
            () => this.testNotificationTypesExist(),
            () => this.testVoicemailNotificationService(),
            () => this.testCooldownFunctionality(),
            () => this.testNotificationsInDatabase(),
            () => this.testTemplateVariables()
        ];

        let passed = 0;
        let failed = 0;

        for (const test of tests) {
            try {
                const result = await test();
                if (result) {
                    passed++;
                } else {
                    failed++;
                }
            } catch (error) {
                console.log(`❌ Test execution error: ${error.message}`);
                failed++;
            }
            console.log(''); // Add spacing between tests
        }

        // Cleanup
        await this.cleanup();

        // Print summary
        console.log('\n📊 Test Summary:');
        console.log(`✅ Passed: ${passed}`);
        console.log(`❌ Failed: ${failed}`);
        console.log(`📝 Total:  ${passed + failed}`);

        if (failed === 0) {
            console.log('\n🎉 All voicemail notification integration tests passed!');
        } else {
            console.log('\n⚠️  Some tests failed. Please review the results above.');
        }

        return { passed, failed, total: passed + failed };
    }
}

// Run tests if called directly
if (require.main === module) {
    const testRunner = new VoicemailNotificationIntegrationTest();
    testRunner.runAllTests()
        .then(results => {
            process.exit(results.failed > 0 ? 1 : 0);
        })
        .catch(error => {
            console.error('❌ Test runner error:', error);
            process.exit(1);
        });
}

module.exports = VoicemailNotificationIntegrationTest;