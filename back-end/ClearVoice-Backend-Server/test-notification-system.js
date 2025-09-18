#!/usr/bin/env node

/**
 * Simple Test Runner for Notification System
 * 
 * This script provides a basic test runner for the notification system
 * without requiring complex test frameworks.
 */

import { createClient } from '@supabase/supabase-js';
import { NotificationService } from './src/domains/notifications/services/NotificationService.js';
import { NotificationIntegrationService } from './src/domains/notifications/services/NotificationIntegrationService.js';

// Test configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TEST_ORG_ID = 'test-org-notification-system';
const TEST_USER_ID = 'test-user-notification-system';

if (!SUPABASE_KEY) {
    console.error('❌ SUPABASE_SERVICE_ROLE_KEY environment variable is required');
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Test utilities
let testsPassed = 0;
let testsFailed = 0;
const createdNotifications = [];

function assert(condition, message) {
    if (condition) {
        console.log(`✅ ${message}`);
        testsPassed++;
    } else {
        console.log(`❌ ${message}`);
        testsFailed++;
        throw new Error(`Assertion failed: ${message}`);
    }
}

async function runTest(name, testFn) {
    console.log(`\n🧪 Running test: ${name}`);
    try {
        await testFn();
        console.log(`✅ Test passed: ${name}`);
    } catch (error) {
        console.log(`❌ Test failed: ${name}`);
        console.error(`   Error: ${error.message}`);
        testsFailed++;
    }
}

async function main() {
    console.log('🚀 Starting Notification System Tests\n');
    
    const notificationService = new NotificationService();
    const integrationService = new NotificationIntegrationService();

    // Test 1: Database Schema
    await runTest('Database Schema Check', async () => {
        // Check notification_types table
        const { data: types, error: typesError } = await supabase
            .from('notification_types')
            .select('*')
            .limit(5);
        
        assert(!typesError, 'notification_types table should be accessible');
        assert(Array.isArray(types), 'notification_types should return array');
        assert(types.length > 0, 'notification_types should have default types');
        
        const typeNames = types.map(t => t.name);
        assert(typeNames.includes('balance_exhausted'), 'Should have balance_exhausted type');
        assert(typeNames.includes('payment_failed'), 'Should have payment_failed type');
    });

    // Test 2: NotificationService - Create Notification
    await runTest('NotificationService - Create Notification', async () => {
        // First get a notification type to use
        const types = await notificationService.getNotificationTypes();
        const systemType = types.find(t => t.name === 'system_alert');
        
        const result = await notificationService.createNotification({
            organizationId: TEST_ORG_ID,
            userId: TEST_USER_ID,
            typeId: systemType?.id || 'system-alert-001',
            title: 'Test Notification',
            message: 'This is a test notification',
            severity: 'info',
            metadata: { test: true }
        });
        
        assert(result.success, 'Should create notification successfully');
        assert(result.notification?.id, 'Should return notification with ID');
        assert(result.notification.title === 'Test Notification', 'Should set correct title');
        
        createdNotifications.push(result.notification.id);
    });

    // Test 3: NotificationService - Get Notifications
    await runTest('NotificationService - Get Notifications', async () => {
        const notifications = await notificationService.getNotifications({
            organizationId: TEST_ORG_ID,
            userId: TEST_USER_ID,
            limit: 10,
            offset: 0
        });
        
        assert(Array.isArray(notifications), 'Should return notifications array');
        assert(notifications.length >= 0, 'Should return valid array');
    });

    // Test 4: NotificationService - Get Summary
    await runTest('NotificationService - Get Summary', async () => {
        const summary = await notificationService.getNotificationSummary(
            TEST_ORG_ID,
            TEST_USER_ID
        );
        
        assert(typeof summary === 'object', 'Should return summary object');
        assert(typeof summary.total === 'number', 'Should have total count');
        assert(typeof summary.unread === 'number', 'Should have unread count');
        assert(typeof summary.bySeverity === 'object', 'Should have severity breakdown');
    });

    // Test 5: NotificationService - Mark as Read
    await runTest('NotificationService - Mark as Read', async () => {
        if (createdNotifications.length === 0) {
            throw new Error('No notifications to test with');
        }
        
        const notificationId = createdNotifications[0];
        const result = await notificationService.markAsRead(
            notificationId,
            TEST_USER_ID
        );
        
        assert(result.success, 'Should mark notification as read successfully');
    });

    // Test 6: NotificationService - Get Types
    await runTest('NotificationService - Get Types', async () => {
        const types = await notificationService.getNotificationTypes();
        
        assert(Array.isArray(types), 'Should return types array');
        assert(types.length > 0, 'Should have notification types');
        
        const typeNames = types.map(t => t.name);
        assert(typeNames.includes('balance_exhausted'), 'Should have balance_exhausted type');
        assert(typeNames.includes('payment_failed'), 'Should have payment_failed type');
    });

    // Test 7: NotificationIntegrationService - Balance Exhausted
    await runTest('NotificationIntegrationService - Balance Exhausted', async () => {
        const result = await integrationService.onBalanceExhausted(
            TEST_ORG_ID,
            TEST_USER_ID,
            { current_balance: 0.00, last_transaction: 'test_charge' }
        );
        
        assert(result.success, 'Should handle balance exhausted notification');
        assert(result.notification?.id, 'Should create notification');
        
        createdNotifications.push(result.notification.id);
    });

    // Test 8: NotificationIntegrationService - Payment Failed
    await runTest('NotificationIntegrationService - Payment Failed', async () => {
        const result = await integrationService.onPaymentFailed(
            TEST_ORG_ID,
            TEST_USER_ID,
            { 
                payment_method: 'test_card',
                amount: 25.00,
                error_code: 'insufficient_funds'
            }
        );
        
        assert(result.success, 'Should handle payment failed notification');
        assert(result.notification?.id, 'Should create notification');
        
        createdNotifications.push(result.notification.id);
    });

    // Test 9: NotificationIntegrationService - Cooldown Test
    await runTest('NotificationIntegrationService - Cooldown Mechanism', async () => {
        // First call should succeed
        const result1 = await integrationService.onHighFailureRate(
            TEST_ORG_ID,
            TEST_USER_ID,
            { failure_rate: 0.85, time_window: '5m' }
        );
        
        assert(result1.success, 'First high failure rate notification should succeed');
        assert(result1.notification?.id, 'Should create notification');
        
        createdNotifications.push(result1.notification.id);
        
        // Second call should be in cooldown
        const result2 = await integrationService.onHighFailureRate(
            TEST_ORG_ID,
            TEST_USER_ID,
            { failure_rate: 0.90, time_window: '5m' }
        );
        
        assert(result2.success, 'Second call should succeed but be skipped');
        assert(result2.skipped, 'Should be skipped due to cooldown');
        assert(result2.reason && result2.reason.includes('cooldown'), 'Should indicate cooldown reason');
    });

    // Test 10: Template-based Notification
    await runTest('NotificationService - Template-based Creation', async () => {
        const result = await notificationService.createFromTemplate(
            'low_balance_warning',
            TEST_ORG_ID,
            { current_balance: 8.50, threshold: 10.00 },
            TEST_USER_ID
        );
        
        assert(result.success, 'Should create notification from template');
        assert(result.notification?.id, 'Should return notification with ID');
        assert(result.notification.message.includes('8.50'), 'Should substitute template variables');
        
        createdNotifications.push(result.notification.id);
    });

    // Cleanup
    console.log('\n🧹 Cleaning up test data...');
    for (const notificationId of createdNotifications) {
        await supabase
            .from('notifications')
            .delete()
            .eq('id', notificationId);
    }
    
    // Clean up any remaining test notifications
    await supabase
        .from('notifications')
        .delete()
        .eq('organization_id', TEST_ORG_ID);

    // Final results
    console.log('\n📊 Test Results:');
    console.log(`✅ Tests Passed: ${testsPassed}`);
    console.log(`❌ Tests Failed: ${testsFailed}`);
    console.log(`📈 Success Rate: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(1)}%`);
    
    if (testsFailed === 0) {
        console.log('\n🎉 All tests passed! Phase 1 Notification System is working correctly.');
    } else {
        console.log('\n⚠️ Some tests failed. Please check the implementation.');
        process.exit(1);
    }
}

// Run tests
main().catch(error => {
    console.error('❌ Test runner failed:', error);
    process.exit(1);
});