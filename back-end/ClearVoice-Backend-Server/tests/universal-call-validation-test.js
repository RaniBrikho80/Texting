import { createClient } from '@supabase/supabase-js';
import UniversalCallValidationService from '../src/domains/billing/services/UniversalCallValidationService.js';
import OrganizationQuotaManagerService from '../src/domains/billing/services/OrganizationQuotaManagerService.js';
import CallValidationErrorHandler from '../src/domains/billing/services/CallValidationErrorHandler.js';
import { analyzeReceptionistCallLegitimacy, analyzeEnhancedOutboundCall } from '../src/domains/analytics/services/ai-transcript-analyzer.js';

/**
 * Universal Call Validation System Integration Tests
 * Tests all components of the AI receptionist call validation and billing system
 */

// Initialize test environment
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// Test data
const TEST_ORGANIZATION_ID = '72e3f313-208d-4f0b-835d-3378bd186243'; // Lithia Motors (real org from database)
const TEST_CALL_DATA = {
    receptionist: {
        legitimate: {
            organization_id: TEST_ORGANIZATION_ID,
            ultravox_call_id: 'test_receptionist_001',
            call_duration: 120, // 2 minutes
            transcript: 'Hello, I\'m calling to inquire about your legal services. I need help with a personal injury case.',
            caller_phone_number: '+15551234567',
            called_phone_number: '+15551234568',
            call_start_time: new Date().toISOString(),
            call_end_time: new Date(Date.now() + 120000).toISOString(),
            call_type: 'inbound',
            metadata: {
                service_type: 'receptionist',
                industry: 'legal'
            }
        },
        spam: {
            organization_id: TEST_ORGANIZATION_ID,
            ultravox_call_id: 'test_receptionist_002',
            call_duration: 8, // Short spam call
            transcript: 'This is an automated survey about your recent purchase.',
            caller_phone_number: '+15559999999',
            called_phone_number: '+15551234568',
            call_start_time: new Date().toISOString(),
            call_end_time: new Date(Date.now() + 8000).toISOString(),
            call_type: 'inbound',
            metadata: {
                service_type: 'receptionist'
            }
        }
    },
    outbound: {
        human_answered: {
            organization_id: TEST_ORGANIZATION_ID,
            ultravox_call_id: 'test_outbound_001',
            call_duration: 180, // 3 minutes
            transcript: 'Agent: Hello, is this John? Customer: Yes, this is John. Agent: Great, I\'m calling about...',
            caller_phone_number: '+15551234568',
            called_phone_number: '+15551234567',
            call_start_time: new Date().toISOString(),
            call_end_time: new Date(Date.now() + 180000).toISOString(),
            call_type: 'outbound',
            answered_by: 'human',
            metadata: {
                service_type: 'outbound',
                campaign_id: 'test_campaign_001'
            }
        },
        voicemail: {
            organization_id: TEST_ORGANIZATION_ID,
            ultravox_call_id: 'test_outbound_002',
            call_duration: 45,
            transcript: 'Agent: Hello, this is calling about... *beep* Agent: Hi, this is Sarah calling about your mortgage inquiry.',
            caller_phone_number: '+15551234568',
            called_phone_number: '+15557777777',
            call_start_time: new Date().toISOString(),
            call_end_time: new Date(Date.now() + 45000).toISOString(),
            call_type: 'outbound',
            answered_by: 'machine_end_beep',
            metadata: {
                service_type: 'outbound',
                campaign_id: 'test_campaign_001'
            }
        }
    }
};

/**
 * Test Suite: Universal Call Validation Service
 */
export async function testUniversalCallValidationService() {
    console.log('\n🧪 Testing Universal Call Validation Service...\n');
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test 1: Receptionist legitimate call validation
    try {
        console.log('Test 1: Receptionist legitimate call validation');
        
        const result = await UniversalCallValidationService.validateAndProcessCall(
            TEST_CALL_DATA.receptionist.legitimate,
            'receptionist'
        );

        if (result.success && result.validationResult.isLegitimate) {
            console.log('✅ PASS: Legitimate receptionist call correctly validated');
            results.passed++;
        } else {
            console.log('❌ FAIL: Legitimate receptionist call not validated correctly');
            console.log('Result:', result);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Receptionist legitimate call validation',
            passed: result.success && result.validationResult.isLegitimate,
            result
        });

    } catch (error) {
        console.log('❌ FAIL: Test 1 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Receptionist legitimate call validation',
            passed: false,
            error: error.message
        });
    }

    // Test 2: Receptionist spam call filtering
    try {
        console.log('\nTest 2: Receptionist spam call filtering');
        
        const result = await UniversalCallValidationService.validateAndProcessCall(
            TEST_CALL_DATA.receptionist.spam,
            'receptionist'
        );

        if (result.success && !result.validationResult.isLegitimate) {
            console.log('✅ PASS: Spam call correctly filtered');
            results.passed++;
        } else {
            console.log('❌ FAIL: Spam call not filtered correctly');
            console.log('Result:', result);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Receptionist spam call filtering',
            passed: result.success && !result.validationResult.isLegitimate,
            result
        });

    } catch (error) {
        console.log('❌ FAIL: Test 2 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Receptionist spam call filtering',
            passed: false,
            error: error.message
        });
    }

    // Test 3: Outbound human-answered call validation
    try {
        console.log('\nTest 3: Outbound human-answered call validation');
        
        const result = await UniversalCallValidationService.validateAndProcessCall(
            TEST_CALL_DATA.outbound.human_answered,
            'outbound'
        );

        if (result.success && result.validationResult.reachedHuman) {
            console.log('✅ PASS: Human-answered outbound call correctly validated');
            results.passed++;
        } else {
            console.log('❌ FAIL: Human-answered outbound call not validated correctly');
            console.log('Result:', result);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Outbound human-answered call validation',
            passed: result.success && result.validationResult.reachedHuman,
            result
        });

    } catch (error) {
        console.log('❌ FAIL: Test 3 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Outbound human-answered call validation',
            passed: false,
            error: error.message
        });
    }

    // Test 4: Outbound voicemail detection
    try {
        console.log('\nTest 4: Outbound voicemail detection');
        
        const result = await UniversalCallValidationService.validateAndProcessCall(
            TEST_CALL_DATA.outbound.voicemail,
            'outbound'
        );

        if (result.success && !result.validationResult.reachedHuman) {
            console.log('✅ PASS: Voicemail call correctly detected');
            results.passed++;
        } else {
            console.log('❌ FAIL: Voicemail call not detected correctly');
            console.log('Result:', result);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Outbound voicemail detection',
            passed: result.success && !result.validationResult.reachedHuman,
            result
        });

    } catch (error) {
        console.log('❌ FAIL: Test 4 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Outbound voicemail detection',
            passed: false,
            error: error.message
        });
    }

    console.log(`\n📊 Universal Call Validation Tests: ${results.passed} passed, ${results.failed} failed\n`);
    return results;
}

/**
 * Test Suite: Organization Quota Manager Service
 */
export async function testOrganizationQuotaManagerService() {
    console.log('\n🧪 Testing Organization Quota Manager Service...\n');
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test 1: Get current quota
    try {
        console.log('Test 1: Get current quota for organization');
        
        const quota = await OrganizationQuotaManagerService.getCurrentQuota(TEST_ORGANIZATION_ID);

        if (quota && quota.quota_record_id) {
            console.log('✅ PASS: Current quota retrieved successfully');
            results.passed++;
        } else {
            console.log('❌ FAIL: Failed to get current quota');
            console.log('Quota:', quota);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Get current quota',
            passed: !!(quota && quota.quota_record_id),
            result: quota
        });

    } catch (error) {
        console.log('❌ FAIL: Test 1 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Get current quota',
            passed: false,
            error: error.message
        });
    }

    // Test 2: Update quota usage
    try {
        console.log('\nTest 2: Update quota usage');
        
        const updateResult = await OrganizationQuotaManagerService.updateQuotaUsage(
            TEST_ORGANIZATION_ID,
            {
                isLegitimate: true,
                overageChargeCents: 0
            }
        );

        if (updateResult.success) {
            console.log('✅ PASS: Quota usage updated successfully');
            results.passed++;
        } else {
            console.log('❌ FAIL: Failed to update quota usage');
            console.log('Update result:', updateResult);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Update quota usage',
            passed: updateResult.success,
            result: updateResult
        });

    } catch (error) {
        console.log('❌ FAIL: Test 2 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Update quota usage',
            passed: false,
            error: error.message
        });
    }

    // Test 3: Calculate overage charges
    try {
        console.log('\nTest 3: Calculate overage charges');
        
        const quota = await OrganizationQuotaManagerService.getCurrentQuota(TEST_ORGANIZATION_ID);
        const overageCalc = OrganizationQuotaManagerService.calculateOverageCharges(quota);

        if (overageCalc && typeof overageCalc.totalUsageChargeDollars === 'number') {
            console.log('✅ PASS: Overage charges calculated successfully');
            results.passed++;
        } else {
            console.log('❌ FAIL: Failed to calculate overage charges');
            console.log('Overage calculation:', overageCalc);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Calculate overage charges',
            passed: !!(overageCalc && typeof overageCalc.totalUsageChargeDollars === 'number'),
            result: overageCalc
        });

    } catch (error) {
        console.log('❌ FAIL: Test 3 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Calculate overage charges',
            passed: false,
            error: error.message
        });
    }

    console.log(`\n📊 Organization Quota Manager Tests: ${results.passed} passed, ${results.failed} failed\n`);
    return results;
}

/**
 * Test Suite: Enhanced AI Transcript Analyzer
 */
export async function testEnhancedAITranscriptAnalyzer() {
    console.log('\n🧪 Testing Enhanced AI Transcript Analyzer...\n');
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test 1: Receptionist call legitimacy analysis
    try {
        console.log('Test 1: Receptionist call legitimacy analysis');
        
        const analysis = await analyzeReceptionistCallLegitimacy(
            'Hello, I need to schedule an appointment with Dr. Smith for next week.',
            60,
            { call_start_time: new Date().toISOString() }
        );

        if (analysis && typeof analysis.isLegitimate === 'boolean' && typeof analysis.confidence === 'number') {
            console.log('✅ PASS: Receptionist analysis completed with valid structure');
            results.passed++;
        } else {
            console.log('❌ FAIL: Invalid receptionist analysis result');
            console.log('Analysis:', analysis);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Receptionist call legitimacy analysis',
            passed: !!(analysis && typeof analysis.isLegitimate === 'boolean'),
            result: analysis
        });

    } catch (error) {
        console.log('❌ FAIL: Test 1 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Receptionist call legitimacy analysis',
            passed: false,
            error: error.message
        });
    }

    // Test 2: Enhanced outbound call analysis
    try {
        console.log('\nTest 2: Enhanced outbound call analysis');
        
        const analysis = await analyzeEnhancedOutboundCall(
            'Agent: Hello, is this John? Customer: Yes, this is John speaking. Agent: Great, I\'m calling about...',
            90,
            { answered_by: 'human' }
        );

        if (analysis && typeof analysis.reachedHuman === 'boolean' && typeof analysis.confidence === 'number') {
            console.log('✅ PASS: Enhanced outbound analysis completed with valid structure');
            results.passed++;
        } else {
            console.log('❌ FAIL: Invalid enhanced outbound analysis result');
            console.log('Analysis:', analysis);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Enhanced outbound call analysis',
            passed: !!(analysis && typeof analysis.reachedHuman === 'boolean'),
            result: analysis
        });

    } catch (error) {
        console.log('❌ FAIL: Test 2 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Enhanced outbound call analysis',
            passed: false,
            error: error.message
        });
    }

    console.log(`\n📊 Enhanced AI Transcript Analyzer Tests: ${results.passed} passed, ${results.failed} failed\n`);
    return results;
}

/**
 * Test Suite: Error Handler
 */
export async function testCallValidationErrorHandler() {
    console.log('\n🧪 Testing Call Validation Error Handler...\n');
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test 1: Error categorization
    try {
        console.log('Test 1: Error categorization');
        
        const testError = new Error('Database connection timeout');
        const errorResult = await CallValidationErrorHandler.handleError(
            testError,
            'test_context',
            { organizationId: TEST_ORGANIZATION_ID }
        );

        if (errorResult.category && errorResult.severity) {
            console.log('✅ PASS: Error categorized successfully');
            console.log(`Category: ${errorResult.category}, Severity: ${errorResult.severity}`);
            results.passed++;
        } else {
            console.log('❌ FAIL: Error categorization failed');
            console.log('Error result:', errorResult);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Error categorization',
            passed: !!(errorResult.category && errorResult.severity),
            result: errorResult
        });

    } catch (error) {
        console.log('❌ FAIL: Test 1 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Error categorization',
            passed: false,
            error: error.message
        });
    }

    // Test 2: Retry logic
    try {
        console.log('\nTest 2: Retry logic with success on second attempt');
        
        let attemptCount = 0;
        const testOperation = async () => {
            attemptCount++;
            if (attemptCount === 1) {
                throw new Error('Simulated temporary failure');
            }
            return { success: true, attempt: attemptCount };
        };

        const retryResult = await CallValidationErrorHandler.executeWithRetry(
            testOperation,
            'database',
            { test: 'retry_logic' }
        );

        if (retryResult.success && retryResult.attempts === 2) {
            console.log('✅ PASS: Retry logic worked correctly');
            results.passed++;
        } else {
            console.log('❌ FAIL: Retry logic failed');
            console.log('Retry result:', retryResult);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Retry logic',
            passed: retryResult.success && retryResult.attempts === 2,
            result: retryResult
        });

    } catch (error) {
        console.log('❌ FAIL: Test 2 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Retry logic',
            passed: false,
            error: error.message
        });
    }

    console.log(`\n📊 Error Handler Tests: ${results.passed} passed, ${results.failed} failed\n`);
    return results;
}

/**
 * Test Suite: Database Integration
 */
export async function testDatabaseIntegration() {
    console.log('\n🧪 Testing Database Integration...\n');
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test 1: Database quota functions
    try {
        console.log('Test 1: Database quota functions');
        
        const { data: quotaData, error } = await supabase
            .rpc('get_current_quota_for_organization', {
                p_organization_id: TEST_ORGANIZATION_ID
            });

        if (!error && quotaData) {
            console.log('✅ PASS: Database quota function works');
            results.passed++;
        } else {
            console.log('❌ FAIL: Database quota function failed');
            console.log('Error:', error);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Database quota functions',
            passed: !error && !!quotaData,
            result: { quotaData, error }
        });

    } catch (error) {
        console.log('❌ FAIL: Test 1 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Database quota functions',
            passed: false,
            error: error.message
        });
    }

    // Test 2: Call event insertion
    try {
        console.log('\nTest 2: Call event insertion');
        
        const testCallEvent = {
            organization_id: TEST_ORGANIZATION_ID,
            ultravox_call_id: 'test_integration_001',
            call_start_time: new Date().toISOString(),
            call_end_time: new Date().toISOString(),
            call_duration_seconds: 30,
            caller_phone_number: '+15551111111',
            called_phone_number: '+15552222222',
            validation_status: 'completed',
            is_legitimate_call: true,
            legitimacy_confidence: 0.85,
            call_category: 'test_call',
            validation_reasoning: 'Integration test call',
            billing_status: 'counted',
            quota_impact: 1,
            processed_by: 'integration_test'
        };

        const { data: insertedEvent, error } = await supabase
            .from('receptionist_call_events')
            .insert(testCallEvent)
            .select()
            .single();

        if (!error && insertedEvent) {
            console.log('✅ PASS: Call event inserted successfully');
            results.passed++;
            
            // Clean up test data
            await supabase
                .from('receptionist_call_events')
                .delete()
                .eq('id', insertedEvent.id);
                
        } else {
            console.log('❌ FAIL: Call event insertion failed');
            console.log('Error:', error);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Call event insertion',
            passed: !error && !!insertedEvent,
            result: { insertedEvent, error }
        });

    } catch (error) {
        console.log('❌ FAIL: Test 2 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Call event insertion',
            passed: false,
            error: error.message
        });
    }

    console.log(`\n📊 Database Integration Tests: ${results.passed} passed, ${results.failed} failed\n`);
    return results;
}

/**
 * Test Suite: Performance and Load Testing
 */
export async function testPerformanceAndLoad() {
    console.log('\n🧪 Testing Performance and Load Handling...\n');
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test 1: Concurrent validation processing
    try {
        console.log('Test 1: Concurrent validation processing (10 calls)');
        
        const concurrentCalls = Array.from({ length: 10 }, (_, i) => ({
            ...TEST_CALL_DATA.receptionist.legitimate,
            ultravox_call_id: `test_concurrent_${i + 1}`
        }));

        const startTime = Date.now();
        const promises = concurrentCalls.map(callData => 
            UniversalCallValidationService.validateAndProcessCall(callData, 'receptionist')
        );

        const results_concurrent = await Promise.allSettled(promises);
        const processingTime = Date.now() - startTime;
        
        const successfulValidations = results_concurrent.filter(r => 
            r.status === 'fulfilled' && r.value.success
        ).length;

        if (successfulValidations >= 8) { // Allow 2 failures out of 10
            console.log(`✅ PASS: ${successfulValidations}/10 concurrent validations successful`);
            console.log(`Processing time: ${processingTime}ms (avg: ${processingTime/10}ms per call)`);
            results.passed++;
        } else {
            console.log(`❌ FAIL: Only ${successfulValidations}/10 concurrent validations successful`);
            results.failed++;
        }
        
        results.tests.push({
            name: 'Concurrent validation processing',
            passed: successfulValidations >= 8,
            result: {
                successfulValidations,
                totalCalls: 10,
                processingTimeMs: processingTime,
                avgTimePerCall: processingTime / 10
            }
        });

    } catch (error) {
        console.log('❌ FAIL: Test 1 threw error:', error.message);
        results.failed++;
        results.tests.push({
            name: 'Concurrent validation processing',
            passed: false,
            error: error.message
        });
    }

    console.log(`\n📊 Performance Tests: ${results.passed} passed, ${results.failed} failed\n`);
    return results;
}

/**
 * Run all integration tests
 */
export async function runAllIntegrationTests() {
    console.log('🚀 Starting Universal Call Validation System Integration Tests\n');
    console.log('=' .repeat(80));
    
    const allResults = {
        totalPassed: 0,
        totalFailed: 0,
        suites: []
    };

    try {
        // Run all test suites
        const validationResults = await testUniversalCallValidationService();
        const quotaResults = await testOrganizationQuotaManagerService();
        const aiResults = await testEnhancedAITranscriptAnalyzer();
        const errorResults = await testCallValidationErrorHandler();
        const performanceResults = await testPerformanceAndLoad();

        // Aggregate results
        allResults.suites = [
            { name: 'Universal Call Validation Service', ...validationResults },
            { name: 'Organization Quota Manager Service', ...quotaResults },
            { name: 'Enhanced AI Transcript Analyzer', ...aiResults },
            { name: 'Call Validation Error Handler', ...errorResults },
            { name: 'Performance and Load Testing', ...performanceResults }
        ];

        allResults.totalPassed = allResults.suites.reduce((sum, suite) => sum + suite.passed, 0);
        allResults.totalFailed = allResults.suites.reduce((sum, suite) => sum + suite.failed, 0);

        // Print final summary
        console.log('=' .repeat(80));
        console.log('🎯 FINAL TEST RESULTS');
        console.log('=' .repeat(80));
        
        allResults.suites.forEach(suite => {
            const status = suite.failed === 0 ? '✅' : '⚠️';
            console.log(`${status} ${suite.name}: ${suite.passed} passed, ${suite.failed} failed`);
        });
        
        console.log('\n📊 OVERALL RESULTS:');
        console.log(`Total Tests: ${allResults.totalPassed + allResults.totalFailed}`);
        console.log(`Passed: ${allResults.totalPassed}`);
        console.log(`Failed: ${allResults.totalFailed}`);
        console.log(`Success Rate: ${((allResults.totalPassed / (allResults.totalPassed + allResults.totalFailed)) * 100).toFixed(1)}%`);

        if (allResults.totalFailed === 0) {
            console.log('\n🎉 ALL TESTS PASSED! Universal Call Validation System is ready for production.');
        } else {
            console.log(`\n⚠️ ${allResults.totalFailed} tests failed. Please review the failures above.`);
        }

    } catch (error) {
        console.error('❌ Integration test suite failed:', error);
        allResults.suites.push({
            name: 'Test Suite Execution',
            passed: 0,
            failed: 1,
            tests: [{ name: 'Test execution', passed: false, error: error.message }]
        });
        allResults.totalFailed++;
    }

    console.log('\n' + '=' .repeat(80));
    return allResults;
}

// Export test data for use in other tests
export { TEST_CALL_DATA, TEST_ORGANIZATION_ID };

// If run directly, execute all tests
if (import.meta.url === `file://${process.argv[1]}`) {
    runAllIntegrationTests()
        .then(results => {
            const exitCode = results.totalFailed > 0 ? 1 : 0;
            process.exit(exitCode);
        })
        .catch(error => {
            console.error('Failed to run integration tests:', error);
            process.exit(1);
        });
}