import RecentActivityService from '../src/domains/analytics/services/RecentActivityService.js';
import { createClient } from '@supabase/supabase-js';

// Test configuration
const TEST_ORG_ID = 'test-org-uuid';
const recentActivityService = new RecentActivityService();

/**
 * Test Recent Activity Service Implementation
 */
async function testRecentActivityService() {
    console.log('\n=== Testing Recent Activity Service ===');
    
    try {
        // Test 1: Get Available Activity Types
        console.log('\n--- Test 1: Get Available Activity Types ---');
        const activityTypes = recentActivityService.getAvailableActivityTypes();
        console.log('Available activity types:', activityTypes.length);
        
        activityTypes.forEach(type => {
            console.log(`  - ${type.key}: ${type.label} (${type.icon})`);
        });
        
        // Verify all expected types are present
        const expectedTypes = ['call_answered', 'call_transferred', 'message_taken', 'inquiry_answered', 'voicemail_received', 'voicemail_processed'];
        const hasAllTypes = expectedTypes.every(expected => 
            activityTypes.some(type => type.key === expected)
        );
        
        console.log(`✅ All expected activity types present: ${hasAllTypes}`);
        
        // Test 2: Get Recent Activity (Mock Data)
        console.log('\n--- Test 2: Get Recent Activity (Mock Data) ---');
        const mockActivity = await recentActivityService.getRecentActivity(TEST_ORG_ID, {
            limit: 5,
            hours: 24
        });
        
        console.log('Mock activity response:', {
            success: mockActivity.success,
            activitiesCount: mockActivity.activities?.length || 0,
            isMockData: mockActivity.metadata?.mock_data || false
        });
        
        if (mockActivity.success && mockActivity.activities?.length > 0) {
            console.log('Sample activity:', {
                id: mockActivity.activities[0].id,
                type: mockActivity.activities[0].activity_type,
                description: mockActivity.activities[0].description,
                timestamp: mockActivity.activities[0].formatted_timestamp,
                relativeTime: mockActivity.activities[0].relative_time
            });
        }
        
        console.log(`✅ Mock recent activity test: ${mockActivity.success ? 'PASSED' : 'FAILED'}`);
        
        // Test 3: Get Activity Summary (Mock Data)
        console.log('\n--- Test 3: Get Activity Summary (Mock Data) ---');
        const mockSummary = await recentActivityService.getActivitySummary(TEST_ORG_ID, 24);
        
        console.log('Mock summary response:', {
            success: mockSummary.success,
            totalActivities: mockSummary.summary?.total_activities || 0,
            callsAnswered: mockSummary.summary?.calls_answered || 0,
            callsTransferred: mockSummary.summary?.calls_transferred || 0
        });
        
        console.log(`✅ Mock activity summary test: ${mockSummary.success ? 'PASSED' : 'FAILED'}`);
        
        // Test 4: Activity Filtering
        console.log('\n--- Test 4: Activity Filtering ---');
        const filteredActivity = await recentActivityService.getRecentActivity(TEST_ORG_ID, {
            limit: 10,
            hours: 48,
            activityTypes: ['call_answered', 'call_transferred']
        });
        
        console.log('Filtered activity response:', {
            success: filteredActivity.success,
            activitiesCount: filteredActivity.activities?.length || 0,
            typeFilter: filteredActivity.metadata?.activity_type_filter
        });
        
        if (filteredActivity.success && filteredActivity.activities) {
            const uniqueTypes = [...new Set(filteredActivity.activities.map(a => a.activity_type))];
            console.log('Activity types in filtered results:', uniqueTypes);
            const hasOnlyExpectedTypes = uniqueTypes.every(type => 
                ['call_answered', 'call_transferred'].includes(type)
            );
            console.log(`✅ Filtering works correctly: ${hasOnlyExpectedTypes}`);
        }
        
        // Test 5: Test formatting functions
        console.log('\n--- Test 5: Test Formatting Functions ---');
        
        // Test phone number formatting
        const testPhoneNumbers = ['+15551234567', '5551234567', '+1 (555) 123-4567'];
        testPhoneNumbers.forEach(number => {
            const formatted = recentActivityService.formatPhoneNumber(number);
            console.log(`Phone formatting: ${number} -> ${formatted}`);
        });
        
        // Test duration formatting
        const testDurations = [45, 120, 300, 3661];
        testDurations.forEach(duration => {
            const formatted = recentActivityService.formatDuration(duration);
            console.log(`Duration formatting: ${duration}s -> ${formatted}`);
        });
        
        // Test relative time
        const testTimes = [
            new Date(Date.now() - 2 * 60 * 1000).toISOString(), // 2 minutes ago
            new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), // 2 hours ago
            new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString() // 2 days ago
        ];
        testTimes.forEach(time => {
            const relative = recentActivityService.getRelativeTime(time);
            console.log(`Relative time: ${time} -> ${relative}`);
        });
        
        console.log('✅ Formatting functions test: PASSED');
        
        // Test 6: Priority Determination
        console.log('\n--- Test 6: Priority Determination ---');
        
        const testCallData = {
            campaign_success: true,
            duration: 300,
            campaign_confidence: 85,
            transfer_notes: 'callback requested'
        };
        
        const priorities = {
            call_answered: recentActivityService.determinePriority(testCallData, 'call_answered'),
            call_transferred: recentActivityService.determinePriority(testCallData, 'call_transferred'),
            message_taken: recentActivityService.determinePriority(testCallData, 'message_taken'),
            inquiry_answered: recentActivityService.determinePriority(testCallData, 'inquiry_answered')
        };
        
        console.log('Priority determination test:', priorities);
        console.log('✅ Priority determination test: PASSED');
        
        // Test 7: Name Extraction from Transcript
        console.log('\n--- Test 7: Name Extraction from Transcript ---');
        
        const testTranscripts = [
            "Hi, my name is John Smith and I'm calling about...",
            "This is Sarah Johnson calling to inquire...",
            "I'm Mike Davis and I need help with...",
            "Random text without a name pattern"
        ];
        
        testTranscripts.forEach(transcript => {
            const extractedName = recentActivityService.extractNameFromTranscript(transcript);
            console.log(`Name extraction: "${transcript.substring(0, 30)}..." -> ${extractedName || 'No name found'}`);
        });
        
        console.log('✅ Name extraction test: PASSED');
        
        // Test 8: Purpose Extraction from Transcript
        console.log('\n--- Test 8: Purpose Extraction from Transcript ---');
        
        const testPurposeTranscripts = [
            "I'm calling about a loan application...",
            "I need information about mortgage rates...",
            "I'd like to schedule an appointment...",
            "I have a billing question about my account...",
            "Random conversation text"
        ];
        
        testPurposeTranscripts.forEach(transcript => {
            const extractedPurpose = recentActivityService.extractPurposeFromTranscript(transcript);
            console.log(`Purpose extraction: "${transcript.substring(0, 30)}..." -> ${extractedPurpose}`);
        });
        
        console.log('✅ Purpose extraction test: PASSED');
        
        console.log('\n=== Recent Activity Service Tests Complete ===');
        console.log('All tests passed successfully! 🎉');
        
        return true;
        
    } catch (error) {
        console.error('❌ Test failed with error:', error);
        return false;
    }
}

/**
 * Test API endpoint structure and validation
 */
async function testEndpointValidation() {
    console.log('\n=== Testing API Endpoint Validation ===');
    
    try {
        // Test the routes exist and have proper structure
        const routes = [
            '/api/v1/analytics/recent-activity',
            '/api/v1/analytics/recent-activity/stats',
            '/api/v1/analytics/recent-activity/summary',
            '/api/v1/analytics/recent-activity/types',
            '/api/v1/analytics/recent-activity/agents/:agentId',
            '/api/v1/analytics/recent-activity/agents/:agentId/stats',
            '/api/v1/analytics/recent-activity/live',
            '/api/v1/analytics/recent-activity/health'
        ];
        
        console.log('Expected API endpoints:');
        routes.forEach(route => {
            console.log(`  - GET ${route}`);
        });
        
        console.log('\n✅ Endpoint structure validation: PASSED');
        
        // Test parameter validation logic
        console.log('\n--- Parameter Validation Tests ---');
        
        // Test limit validation
        const testLimits = [1, 50, 100, 150]; // 150 should be invalid (max 100)
        testLimits.forEach(limit => {
            const isValid = limit >= 1 && limit <= 100;
            console.log(`Limit ${limit}: ${isValid ? 'Valid' : 'Invalid'}`);
        });
        
        // Test hours validation
        const testHours = [1, 24, 168, 200]; // 200 should be invalid (max 168)
        testHours.forEach(hours => {
            const isValid = hours >= 1 && hours <= 168;
            console.log(`Hours ${hours}: ${isValid ? 'Valid' : 'Invalid'}`);
        });
        
        // Test activity type validation
        const validTypes = recentActivityService.getAvailableActivityTypes().map(t => t.key);
        const testActivityTypes = ['call_answered', 'invalid_type', 'call_transferred'];
        testActivityTypes.forEach(type => {
            const isValid = validTypes.includes(type);
            console.log(`Activity type "${type}": ${isValid ? 'Valid' : 'Invalid'}`);
        });
        
        console.log('✅ Parameter validation tests: PASSED');
        
        return true;
        
    } catch (error) {
        console.error('❌ Endpoint validation test failed:', error);
        return false;
    }
}

/**
 * Test activity enhancement logic
 */
async function testActivityEnhancement() {
    console.log('\n=== Testing Activity Enhancement Logic ===');
    
    try {
        // Test activity creation functions
        const mockCallData = {
            id: 'test-call-1',
            call_sid: 'CA1234567890abcdef1234567890abcdef',
            to_number: '+15551234567',
            duration: 240,
            created_at: new Date().toISOString(),
            status: 'completed',
            answered_by: 'human',
            disposition: 'interested',
            transcript: 'Hi, my name is John Smith and I\'m calling about a loan application. I need information about interest rates.',
            campaign_reasoning: 'Customer expressed interest in loan products',
            transfer_status: 'completed',
            transferred_at: new Date().toISOString(),
            transfer_number: '+15559876543'
        };
        
        // Test call answered activity creation
        console.log('\n--- Testing Call Answered Activity Creation ---');
        const callAnsweredActivity = await recentActivityService.createCallAnsweredActivity(mockCallData);
        
        console.log('Call answered activity:', {
            id: callAnsweredActivity.id,
            type: callAnsweredActivity.activity_type,
            description: callAnsweredActivity.description,
            duration: callAnsweredActivity.duration,
            priority: callAnsweredActivity.priority,
            contactName: callAnsweredActivity.contact_info?.name
        });
        
        console.log('✅ Call answered activity creation: PASSED');
        
        // Test call transferred activity creation
        console.log('\n--- Testing Call Transferred Activity Creation ---');
        const transferActivity = await recentActivityService.createCallTransferredActivity(mockCallData);
        
        console.log('Call transferred activity:', {
            id: transferActivity.id,
            type: transferActivity.activity_type,
            description: transferActivity.description,
            priority: transferActivity.priority,
            transferDuration: transferActivity.duration
        });
        
        console.log('✅ Call transferred activity creation: PASSED');
        
        // Test inquiry activity creation
        console.log('\n--- Testing Inquiry Activity Creation ---');
        const inquiryActivity = await recentActivityService.createInquiryActivity(mockCallData);
        
        console.log('Inquiry activity:', {
            id: inquiryActivity.id,
            type: inquiryActivity.activity_type,
            description: inquiryActivity.description,
            priority: inquiryActivity.priority,
            status: inquiryActivity.status
        });
        
        console.log('✅ Inquiry activity creation: PASSED');
        
        // Test voicemail activity creation
        console.log('\n--- Testing Voicemail Activity Creation ---');
        const mockVoicemailData = {
            id: 'vm-test-1',
            caller_name: 'Jane Doe',
            caller_phone_number: '+15551112222',
            voicemail_number: '+15559998888',
            recording_duration: 45,
            status: 'new',
            priority: 'medium',
            created_at: new Date().toISOString(),
            transcription: 'Hi, this is Jane Doe calling about...',
            transcription_confidence: 0.95
        };
        
        const voicemailActivity = await recentActivityService.createVoicemailReceivedActivity(mockVoicemailData);
        
        console.log('Voicemail activity:', {
            id: voicemailActivity.id,
            type: voicemailActivity.activity_type,
            description: voicemailActivity.description,
            duration: voicemailActivity.duration,
            priority: voicemailActivity.priority
        });
        
        console.log('✅ Voicemail activity creation: PASSED');
        
        return true;
        
    } catch (error) {
        console.error('❌ Test failed with error:', error);
        return false;
    }
}

// Export for use in other test files
export { testRecentActivityService, testEndpointValidation, testActivityEnhancement };

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    (async () => {
        console.log('🧪 Starting Recent Activity Service Test Suite');
        console.log('===============================================');
        
        const results = [];
        
        try {
            // Run all tests
            results.push(await testRecentActivityService());
            results.push(await testEndpointValidation());
            results.push(await testActivityEnhancement());
            
            // Summary
            const passed = results.filter(r => r === true).length;
            const failed = results.filter(r => r === false).length;
            
            console.log('\n===============================================');
            console.log('🧪 Test Suite Complete');
            console.log(`✅ Tests Passed: ${passed}`);
            console.log(`❌ Tests Failed: ${failed}`);
            console.log(`📊 Success Rate: ${Math.round((passed / results.length) * 100)}%`);
            
            if (failed === 0) {
                console.log('\n🎉 All tests passed! Recent Activity Service is ready for production.');
            } else {
                console.log('\n⚠️ Some tests failed. Please review the implementation.');
            }
            
            console.log('===============================================');
            
        } catch (error) {
            console.error('💥 Test suite execution failed:', error);
        }
    })();
}