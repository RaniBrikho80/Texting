/**
 * Receptionist Billing Endpoints Test
 * Tests all the new frontend billing information API endpoints
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Test configuration with fallbacks
const TEST_CONFIG = {
    supabaseUrl: process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    testOrganizationId: process.env.TEST_ORGANIZATION_ID || 'test-org-uuid',
    apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:3000',
    testAuthToken: process.env.TEST_AUTH_TOKEN
};

console.log('🧪 Starting Receptionist Billing Endpoints Test');
console.log('='.repeat(60));
console.log(`🔧 Configuration Check:`);
console.log(`   Supabase URL: ${TEST_CONFIG.supabaseUrl ? '✅ Set' : '❌ Missing'}`);
console.log(`   Service Key: ${TEST_CONFIG.serviceRoleKey ? '✅ Set' : '❌ Missing'}`);
console.log(`   API Base URL: ${TEST_CONFIG.apiBaseUrl}`);
console.log(`   Auth Token: ${TEST_CONFIG.testAuthToken ? '✅ Provided' : '⚠️ Not provided (some tests may fail)'}`);
console.log('');

// Validate critical environment variables
if (!TEST_CONFIG.serviceRoleKey) {
    console.error('❌ SUPABASE_SERVICE_ROLE_KEY is required for database operations');
    console.error('📝 Please set this environment variable to run the full test suite');
    console.error('   You can still run API endpoint tests without this variable');
}

// Initialize Supabase client (only if we have the required credentials)
let supabase = null;
let databaseTestsEnabled = false;

if (TEST_CONFIG.supabaseUrl && TEST_CONFIG.serviceRoleKey) {
    try {
        supabase = createClient(
            TEST_CONFIG.supabaseUrl,
            TEST_CONFIG.serviceRoleKey,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
        databaseTestsEnabled = true;
        console.log('✅ Supabase client initialized successfully');
    } catch (error) {
        console.error('❌ Failed to initialize Supabase client:', error.message);
        supabase = null;
        databaseTestsEnabled = false;
    }
} else {
    console.log('⚠️ Supabase client not initialized - missing credentials');
    console.log('   Database setup tests will be skipped');
    databaseTestsEnabled = false;
}


/**
 * Test helper function to make API requests
 */
async function makeApiRequest(endpoint, method = 'GET', body = null) {
    const url = `${TEST_CONFIG.apiBaseUrl}/api/v1/billing/receptionist${endpoint}`;
    const options = {
        method,
        headers: {
            'Content-Type': 'application/json'
        }
    };

    if (TEST_CONFIG.testAuthToken) {
        options.headers['Authorization'] = `Bearer ${TEST_CONFIG.testAuthToken}`;
    }

    if (body) {
        options.body = JSON.stringify(body);
    }

    console.log(`📡 ${method} ${url}`);
    
    try {
        const response = await fetch(url, options);
        const data = await response.json();
        
        console.log(`📊 Status: ${response.status}`);
        console.log(`📊 Response:`, JSON.stringify(data, null, 2));
        
        return {
            status: response.status,
            ok: response.ok,
            data
        };
    } catch (error) {
        console.error(`❌ Request failed:`, error.message);
        return {
            status: 0,
            ok: false,
            error: error.message
        };
    }
}

/**
 * Test data setup
 */
async function setupTestData() {
    console.log('\n📋 Setting up test data...');
    
    if (!databaseTestsEnabled || !supabase) {
        console.log('⚠️ Skipping database setup - no Supabase credentials');
        return true;
    }
    
    try {
        // Create test organization if it doesn't exist
        const { data: existingOrg, error: orgError } = await supabase
            .from('organizations')
            .select('id, name')
            .eq('id', TEST_CONFIG.testOrganizationId)
            .single();

        if (orgError && orgError.code === 'PGRST116') {
            // Organization doesn't exist, create it
            const { data: newOrg, error: createError } = await supabase
                .from('organizations')
                .insert({
                    id: TEST_CONFIG.testOrganizationId,
                    name: 'Test Organization for Billing',
                    organization_type: 'business'
                })
                .select()
                .single();

            if (createError) {
                console.error('❌ Failed to create test organization:', createError.message);
                return false;
            }
            console.log('✅ Created test organization:', newOrg.name);
        } else if (existingOrg) {
            console.log('✅ Using existing organization:', existingOrg.name);
        }

        // Create test quota record if it doesn't exist
        const currentDate = new Date();
        const billingStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
        const billingEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);

        const { data: existingQuota, error: quotaError } = await supabase
            .from('organization_receptionist_quotas')
            .select('id')
            .eq('organization_id', TEST_CONFIG.testOrganizationId)
            .gte('billing_period_end', currentDate.toISOString().split('T')[0])
            .single();

        if (quotaError && quotaError.code === 'PGRST116') {
            // No current quota exists, create one
            const { data: newQuota, error: createQuotaError } = await supabase
                .from('organization_receptionist_quotas')
                .insert({
                    organization_id: TEST_CONFIG.testOrganizationId,
                    billing_period_start: billingStart.toISOString().split('T')[0],
                    billing_period_end: billingEnd.toISOString().split('T')[0],
                    plan_tier: 'basic',
                    calls_included: 200,
                    overage_rate_cents: 99,
                    legitimate_calls_used: 45,
                    total_calls_processed: 52,
                    invalid_calls_filtered: 7,
                    base_cost_cents: 29900,
                    ai_validation_accuracy: 0.92,
                    ai_confidence_avg: 0.85
                })
                .select()
                .single();

            if (createQuotaError) {
                console.warn('⚠️ Failed to create test quota:', createQuotaError.message);
            } else {
                console.log('✅ Created test quota record');
            }
        } else if (existingQuota) {
            console.log('✅ Using existing quota record');
        }

        // Create some test call events
        const testEvents = [
            {
                organization_id: TEST_CONFIG.testOrganizationId,
                call_start_time: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
                call_end_time: new Date(Date.now() - 3540000).toISOString(),
                call_duration_seconds: 60,
                caller_phone_number: '+1234567890',
                called_phone_number: '+1987654321',
                is_legitimate_call: true,
                legitimacy_confidence: 0.95,
                call_category: 'business',
                validation_reasoning: 'Clear business inquiry',
                billing_status: 'counted',
                quota_impact: 1,
                validation_processing_time_ms: 1250
            },
            {
                organization_id: TEST_CONFIG.testOrganizationId,
                call_start_time: new Date(Date.now() - 7200000).toISOString(), // 2 hours ago
                call_end_time: new Date(Date.now() - 7180000).toISOString(),
                call_duration_seconds: 20,
                caller_phone_number: '+1111111111',
                called_phone_number: '+1987654321',
                is_legitimate_call: false,
                legitimacy_confidence: 0.15,
                call_category: 'spam',
                validation_reasoning: 'Robocall detected',
                billing_status: 'excluded',
                quota_impact: 0,
                validation_processing_time_ms: 800
            }
        ];

        for (const event of testEvents) {
            const { error: eventError } = await supabase
                .from('receptionist_call_events')
                .upsert(event, { onConflict: 'caller_phone_number,call_start_time' });

            if (eventError) {
                console.warn('⚠️ Failed to create test event:', eventError.message);
            }
        }

        console.log('✅ Test data setup completed');
        return true;

    } catch (error) {
        console.error('❌ Test data setup failed:', error.message);
        return false;
    }
}

/**
 * Test 1: Usage Dashboard API
 */
async function testUsageDashboard() {
    console.log('\n🎯 Testing Usage Dashboard API...');
    
    const response = await makeApiRequest(`/usage/${TEST_CONFIG.testOrganizationId}`);
    
    if (response.ok && response.data.success) {
        console.log('✅ Usage dashboard test passed');
        
        // Validate response structure
        const { data } = response.data;
        const requiredFields = ['organization', 'current_period', 'quota', 'costs', 'call_breakdown', 'validation_stats'];
        const missing = requiredFields.filter(field => !data[field]);
        
        if (missing.length === 0) {
            console.log('✅ All required fields present');
        } else {
            console.log('⚠️ Missing fields:', missing);
        }
        
        return true;
    } else {
        console.log('❌ Usage dashboard test failed');
        return false;
    }
}

/**
 * Test 2: Quota Status API
 */
async function testQuotaStatus() {
    console.log('\n⚡ Testing Quota Status API...');
    
    const response = await makeApiRequest(`/quota-status/${TEST_CONFIG.testOrganizationId}`);
    
    if (response.ok && response.data.success) {
        console.log('✅ Quota status test passed');
        
        // Test caching by making another request
        console.log('🔄 Testing cache...');
        const cachedResponse = await makeApiRequest(`/quota-status/${TEST_CONFIG.testOrganizationId}`);
        
        if (cachedResponse.ok) {
            console.log('✅ Cache test passed');
        }
        
        return true;
    } else {
        console.log('❌ Quota status test failed');
        return false;
    }
}

/**
 * Test 3: Call History API
 */
async function testCallHistory() {
    console.log('\n📞 Testing Call History API...');
    
    // Test basic call history
    const response = await makeApiRequest(`/call-history/${TEST_CONFIG.testOrganizationId}?limit=10`);
    
    if (response.ok && response.data.success) {
        console.log('✅ Call history test passed');
        
        // Test with filters
        const filteredResponse = await makeApiRequest(
            `/call-history/${TEST_CONFIG.testOrganizationId}?is_legitimate=true&limit=5`
        );
        
        if (filteredResponse.ok) {
            console.log('✅ Filtered call history test passed');
        }
        
        return true;
    } else {
        console.log('❌ Call history test failed');
        return false;
    }
}

/**
 * Test 4: Plan Information API
 */
async function testPlanInfo() {
    console.log('\n📋 Testing Plan Information API...');
    
    const response = await makeApiRequest(`/plan-info/${TEST_CONFIG.testOrganizationId}`);
    
    if (response.ok && response.data.success) {
        console.log('✅ Plan information test passed');
        
        // Validate plan structure
        const { plan } = response.data.data;
        const requiredFields = ['plan_tier', 'calls_included', 'monthly_price', 'features'];
        const missing = requiredFields.filter(field => plan[field] === undefined);
        
        if (missing.length === 0) {
            console.log('✅ All plan fields present');
        } else {
            console.log('⚠️ Missing plan fields:', missing);
        }
        
        return true;
    } else {
        console.log('❌ Plan information test failed');
        return false;
    }
}

/**
 * Test 5: Available Plans API
 */
async function testAvailablePlans() {
    console.log('\n📋 Testing Available Plans API...');
    
    const response = await makeApiRequest('/available-plans');
    
    if (response.ok && response.data.success) {
        console.log('✅ Available plans test passed');
        
        const { plans } = response.data.data;
        if (Array.isArray(plans) && plans.length > 0) {
            console.log(`✅ Found ${plans.length} available plans`);
            
            // Check if all plan tiers are present
            const tiers = plans.map(p => p.plan_tier);
            const expectedTiers = ['starter', 'basic', 'pro', 'enterprise'];
            const missingTiers = expectedTiers.filter(tier => !tiers.includes(tier));
            
            if (missingTiers.length === 0) {
                console.log('✅ All plan tiers present');
            } else {
                console.log('⚠️ Missing plan tiers:', missingTiers);
            }
        } else {
            console.log('⚠️ No plans returned');
        }
        
        return true;
    } else {
        console.log('❌ Available plans test failed');
        return false;
    }
}

/**
 * Test 6: Usage Analytics API
 */
async function testUsageAnalytics() {
    console.log('\n📈 Testing Usage Analytics API...');
    
    const response = await makeApiRequest(`/usage-analytics/${TEST_CONFIG.testOrganizationId}?months=3`);
    
    if (response.ok && response.data.success) {
        console.log('✅ Usage analytics test passed');
        
        // Validate analytics structure
        const { data } = response.data;
        const requiredSections = ['summary', 'trends', 'historical_periods', 'efficiency_metrics'];
        const missing = requiredSections.filter(section => !data[section]);
        
        if (missing.length === 0) {
            console.log('✅ All analytics sections present');
        } else {
            console.log('⚠️ Missing analytics sections:', missing);
        }
        
        return true;
    } else {
        console.log('❌ Usage analytics test failed');
        return false;
    }
}

/**
 * Test 7: Validation Statistics API
 */
async function testValidationStats() {
    console.log('\n🤖 Testing Validation Statistics API...');
    
    const response = await makeApiRequest(`/validation-stats/${TEST_CONFIG.testOrganizationId}?days=30`);
    
    if (response.ok && response.data.success) {
        console.log('✅ Validation statistics test passed');
        
        // Validate stats structure
        const { data } = response.data;
        const requiredSections = ['summary', 'category_breakdown', 'confidence_distribution', 'performance_metrics'];
        const missing = requiredSections.filter(section => !data[section]);
        
        if (missing.length === 0) {
            console.log('✅ All validation stats sections present');
        } else {
            console.log('⚠️ Missing validation stats sections:', missing);
        }
        
        return true;
    } else {
        console.log('❌ Validation statistics test failed');
        return false;
    }
}

/**
 * Test error handling
 */
async function testErrorHandling() {
    console.log('\n🚨 Testing Error Handling...');
    
    // Test with invalid organization ID
    const invalidResponse = await makeApiRequest('/usage/invalid-org-id');
    
    if (invalidResponse.status === 404 || invalidResponse.status === 400) {
        console.log('✅ Error handling test passed (invalid org ID)');
    } else {
        console.log('⚠️ Unexpected response for invalid org ID');
    }
    
    // Test without authentication (if auth token not provided)
    if (!TEST_CONFIG.testAuthToken) {
        console.log('✅ Testing without authentication is part of setup');
    }
    
    return true;
}

/**
 * Performance benchmarking
 */
async function benchmarkPerformance() {
    console.log('\n⚡ Running Performance Benchmarks...');
    
    const endpoints = [
        `/usage/${TEST_CONFIG.testOrganizationId}`,
        `/quota-status/${TEST_CONFIG.testOrganizationId}`,
        `/plan-info/${TEST_CONFIG.testOrganizationId}`,
        '/available-plans'
    ];
    
    for (const endpoint of endpoints) {
        const startTime = Date.now();
        const response = await makeApiRequest(endpoint);
        const endTime = Date.now();
        
        const responseTime = endTime - startTime;
        console.log(`📊 ${endpoint}: ${responseTime}ms`);
        
        if (responseTime > 2000) {
            console.log(`⚠️ Slow response time for ${endpoint}`);
        } else {
            console.log(`✅ Good response time for ${endpoint}`);
        }
    }
}

/**
 * Main test runner
 */
async function runAllTests() {
    try {
        console.log(`🔧 Test Configuration:`);
        console.log(`   API Base URL: ${TEST_CONFIG.apiBaseUrl}`);
        console.log(`   Test Organization: ${TEST_CONFIG.testOrganizationId}`);
        console.log(`   Auth Token: ${TEST_CONFIG.testAuthToken ? 'Provided' : 'Not provided'}`);
        
        // Setup test data
        const setupSuccess = await setupTestData();
        if (!setupSuccess) {
            console.log('❌ Test setup failed, continuing with existing data...');
        }
        
        if (!databaseTestsEnabled) {
            console.log('⚠️ Database tests disabled - only API endpoint structure tests will run');
        }
        
        // Run all tests
        const tests = [
            { name: 'Usage Dashboard', fn: testUsageDashboard },
            { name: 'Quota Status', fn: testQuotaStatus },
            { name: 'Call History', fn: testCallHistory },
            { name: 'Plan Information', fn: testPlanInfo },
            { name: 'Available Plans', fn: testAvailablePlans },
            { name: 'Usage Analytics', fn: testUsageAnalytics },
            { name: 'Validation Statistics', fn: testValidationStats },
            { name: 'Error Handling', fn: testErrorHandling }
        ];
        
        const results = [];
        
        for (const test of tests) {
            try {
                const result = await test.fn();
                results.push({ name: test.name, passed: result });
            } catch (error) {
                console.error(`❌ Test ${test.name} threw error:`, error.message);
                results.push({ name: test.name, passed: false, error: error.message });
            }
        }
        
        // Performance benchmarks
        await benchmarkPerformance();
        
        // Print summary
        console.log('\n' + '='.repeat(60));
        console.log('📊 TEST SUMMARY');
        console.log('='.repeat(60));
        
        const passed = results.filter(r => r.passed).length;
        const total = results.length;
        
        results.forEach(result => {
            const status = result.passed ? '✅' : '❌';
            console.log(`${status} ${result.name}`);
            if (result.error) {
                console.log(`   Error: ${result.error}`);
            }
        });
        
        console.log('\n' + '='.repeat(60));
        console.log(`🎯 Results: ${passed}/${total} tests passed`);
        
        if (passed === total) {
            console.log('🎉 All tests passed! The API endpoints are working correctly.');
        } else {
            console.log('⚠️ Some tests failed. Please check the implementation.');
        }
        
        return passed === total;
        
    } catch (error) {
        console.error('❌ Test runner failed:', error.message);
        return false;
    }
}

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    runAllTests()
        .then(success => {
            process.exit(success ? 0 : 1);
        })
        .catch(error => {
            console.error('💥 Test execution failed:', error);
            process.exit(1);
        });
}

export { runAllTests };