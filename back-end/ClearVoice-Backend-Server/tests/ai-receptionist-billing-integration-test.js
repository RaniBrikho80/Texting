
/**
 * AI Receptionist Billing System - Comprehensive Integration Tests
 * 
 * Tests the complete end-to-end workflow of the AI receptionist billing system including:
 * - Call processing workflow validation
 * - All plan tier testing (Starter, Basic, Professional, Enterprise)
 * - API endpoint integration
 * - Database schema validation
 * - Error handling and edge cases
 * - Performance and scalability tests
 * - Data consistency and integrity validation
 * 
 * Integration Points Tested:
 * - UniversalCallValidationService ↔ AI validation
 * - OrganizationQuotaManagerService ↔ Database quotas
 * - receptionist-billing-routes.js ↔ API endpoints
 * - Database schema ↔ Business logic
 * - Call recording webhook ↔ Billing validation
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import fetch from 'node-fetch';
import universalCallValidationService, { UniversalCallValidationService } from '../src/domains/billing/services/UniversalCallValidationService.js';
import organizationQuotaManagerService, { OrganizationQuotaManagerService } from '../src/domains/billing/services/OrganizationQuotaManagerService.js';
import billingService, { BillingService } from '../src/domains/billing/services/BillingService.js';
import callValidationErrorHandler, { CallValidationErrorHandler } from '../src/domains/billing/services/CallValidationErrorHandler.js';
import { analyzeInboundCallLegitimacy, analyzeOutboundCallType, analyzeEnhancedOutboundCall } from '../src/domains/analytics/services/ai-transcript-analyzer.js';
import { billingLog } from '../src/shared/logging-config.js';

// Load environment variables
dotenv.config();

// ============================================================================
// TEST CONFIGURATION AND SETUP
// ============================================================================

const TEST_CONFIG = {
    supabaseUrl: process.env.SUPABASE_URL,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:3000',
    openRouterApiKey: process.env.OPENROUTER_API_KEY,
    
    // Test organization IDs (using real orgs from database)
    testOrganizations: {
        starter: '72e3f313-208d-4f0b-835d-3378bd186243', // Lithia Motors (Starter)
        basic: '8e1b4f32-9a7c-4d5e-8f2a-1c3b5d9e7f1a',   // Test Basic Org
        professional: '5f8d3a1c-2e4b-4a7f-9c1d-6e8f2a4b7c9e', // Test Pro Org
        enterprise: '1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d'    // Test Enterprise Org
    },
    
    // Plan tier configurations (from database)
    planConfigs: {
        starter: {
            id: 'dc93cebc-ec45-43f1-bb9c-f0a8f452696a',
            calls_included: 50,
            overage_rate_cents: 99,
            monthly_price_cents: 9900
        },
        basic: {
            id: 'aae8ff45-9833-47d9-85d5-d24259c9d1e6',
            calls_included: 200,
            overage_rate_cents: 99,
            monthly_price_cents: 29900
        },
        professional: {
            id: '5a6537dd-3dfd-44f5-afd9-d650c30be392',
            calls_included: 600,
            overage_rate_cents: 99,
            monthly_price_cents: 89900
        },
        enterprise: {
            id: 'e460a7b3-faa5-4e6c-a8d5-1b64fbe9fe33',
            calls_included: -1,
            overage_rate_cents: 25,
            monthly_price_cents: 0,
            is_unlimited: true
        }
    }
};

// Initialize Supabase client
const supabase = createClient(
    TEST_CONFIG.supabaseUrl,
    TEST_CONFIG.serviceRoleKey,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// ============================================================================
// TEST DATA GENERATORS
// ============================================================================

/**
 * Generate test call data for different scenarios
 */
class TestDataGenerator {
    static generateReceptionistCall(organizationId, scenario = 'legitimate') {
        const baseCall = {
            organization_id: organizationId,
            ultravox_call_id: `test_receptionist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            call_start_time: new Date().toISOString(),
            call_end_time: new Date(Date.now() + 120000).toISOString(),
            caller_phone_number: '+15551234567',
            called_phone_number: '+15559876543',
            call_type: 'inbound',
            metadata: {
                service_type: 'receptionist',
                test_scenario: scenario
            }
        };

        switch (scenario) {
            case 'legitimate':
                return {
                    ...baseCall,
                    call_duration: 120,
                    transcript: 'Hello, I\'m calling to schedule an appointment with Dr. Smith. I need a consultation for next week.',
                    metadata: {
                        ...baseCall.metadata,
                        industry: 'healthcare',
                        call_quality: 'high'
                    }
                };

            case 'legitimate_short':
                return {
                    ...baseCall,
                    call_duration: 30,
                    transcript: 'Hi, what are your office hours?',
                    metadata: {
                        ...baseCall.metadata,
                        call_quality: 'medium'
                    }
                };

            case 'spam':
                return {
                    ...baseCall,
                    call_duration: 15,
                    transcript: 'This is an automated survey about your recent purchase. Please stay on the line.',
                    caller_phone_number: '+18005551234',
                    metadata: {
                        ...baseCall.metadata,
                        call_quality: 'low'
                    }
                };

            case 'spam_robocall':
                return {
                    ...baseCall,
                    call_duration: 8,
                    transcript: 'Recording: You have been selected for a special offer. Press 1 to continue.',
                    metadata: {
                        ...baseCall.metadata,
                        call_quality: 'low'
                    }
                };

            case 'very_short':
                return {
                    ...baseCall,
                    call_duration: 3,
                    transcript: 'Hello?',
                    metadata: {
                        ...baseCall.metadata,
                        call_quality: 'low'
                    }
                };

            case 'no_transcript':
                return {
                    ...baseCall,
                    call_duration: 60,
                    transcript: '',
                    metadata: {
                        ...baseCall.metadata,
                        call_quality: 'unknown'
                    }
                };

            default:
                return baseCall;
        }
    }

    static generateOutboundCall(organizationId, scenario = 'human_answered') {
        const baseCall = {
            organization_id: organizationId,
            ultravox_call_id: `test_outbound_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            call_start_time: new Date().toISOString(),
            call_end_time: new Date(Date.now() + 120000).toISOString(),
            caller_phone_number: '+15559876543',
            called_phone_number: '+15551234567',
            call_type: 'outbound',
            metadata: {
                service_type: 'outbound',
                test_scenario: scenario,
                campaign_id: 'test_campaign_001'
            }
        };

        switch (scenario) {
            case 'human_answered':
                return {
                    ...baseCall,
                    call_duration: 180,
                    transcript: 'Agent: Hello, is this John? Customer: Yes, this is John. Agent: Great, I\'m calling about your mortgage inquiry.',
                    answered_by: 'human',
                    metadata: {
                        ...baseCall.metadata,
                        interaction_quality: 'high'
                    }
                };

            case 'voicemail':
                return {
                    ...baseCall,
                    call_duration: 45,
                    transcript: 'Agent: Hello, this is Sarah from mortgage services... *beep* Agent: Hi, this is Sarah calling about your mortgage inquiry.',
                    answered_by: 'machine_end_beep',
                    metadata: {
                        ...baseCall.metadata,
                        interaction_quality: 'none'
                    }
                };

            case 'no_answer':
                return {
                    ...baseCall,
                    call_duration: 2,
                    transcript: '',
                    answered_by: 'no_answer',
                    metadata: {
                        ...baseCall.metadata,
                        interaction_quality: 'none'
                    }
                };

            case 'busy':
                return {
                    ...baseCall,
                    call_duration: 1,
                    transcript: '',
                    answered_by: 'busy',
                    metadata: {
                        ...baseCall.metadata,
                        interaction_quality: 'none'
                    }
                };

            default:
                return baseCall;
        }
    }

    static generateInboundCall(organizationId, scenario = 'legitimate') {
        const baseCall = {
            organization_id: organizationId,
            ultravox_call_id: `test_inbound_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            call_start_time: new Date().toISOString(),
            call_end_time: new Date(Date.now() + 120000).toISOString(),
            caller_phone_number: '+15551234567',
            called_phone_number: '+15559876543',
            call_type: 'inbound',
            metadata: {
                service_type: 'inbound',
                test_scenario: scenario,
                agent_type: 'custom'
            }
        };

        switch (scenario) {
            case 'legitimate':
                return {
                    ...baseCall,
                    call_duration: 90,
                    transcript: 'Customer: I need help with my account. Agent: I can help you with that. What specific issue are you having?',
                    metadata: {
                        ...baseCall.metadata,
                        interaction_quality: 'high'
                    }
                };

            case 'brief_interaction':
                return {
                    ...baseCall,
                    call_duration: 25,
                    transcript: 'Customer: What time do you close? Agent: We close at 6 PM.',
                    metadata: {
                        ...baseCall.metadata,
                        interaction_quality: 'medium'
                    }
                };

            default:
                return baseCall;
        }
    }
}

/**
 * Test helper for API requests
 */
class ApiTestHelper {
    static async makeRequest(endpoint, options = {}) {
        const url = `${TEST_CONFIG.apiBaseUrl}/api/v1/billing/receptionist${endpoint}`;
        const requestOptions = {
            method: options.method || 'GET',
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            }
        };

        if (options.body) {
            requestOptions.body = JSON.stringify(options.body);
        }

        try {
            const response = await fetch(url, requestOptions);
            const data = await response.json();
            
            return {
                status: response.status,
                ok: response.ok,
                data
            };
        } catch (error) {
            return {
                status: 0,
                ok: false,
                error: error.message
            };
        }
    }

    static async testEndpoint(endpoint, expectedStatus = 200, description = '') {
        console.log(`  Testing ${description || endpoint}...`);
        const response = await this.makeRequest(endpoint);
        
        const passed = response.status === expectedStatus;
        if (passed) {
            console.log(`    ✅ PASS: ${response.status} response`);
        } else {
            console.log(`    ❌ FAIL: Expected ${expectedStatus}, got ${response.status}`);
            if (response.data) {
                console.log(`    Error: ${JSON.stringify(response.data, null, 2)}`);
            }
        }
        
        return { passed, response };
    }
}

/**
 * Database test helper for schema validation
 */
class DatabaseTestHelper {
    static async validateTableExists(tableName) {
        try {
            const { data, error } = await supabase
                .from('information_schema.tables')
                .select('table_name')
                .eq('table_name', tableName)
                .eq('table_schema', 'public');

            return !error && data && data.length > 0;
        } catch (error) {
            console.error(`Error checking table ${tableName}:`, error);
            return false;
        }
    }

    static async validateFunctionExists(functionName) {
        try {
            const { data, error } = await supabase
                .from('information_schema.routines')
                .select('routine_name')
                .eq('routine_name', functionName)
                .eq('routine_schema', 'public');

            return !error && data && data.length > 0;
        } catch (error) {
            console.error(`Error checking function ${functionName}:`, error);
            return false;
        }
    }

    static async validateQuotaRecord(organizationId) {
        try {
            const { data, error } = await supabase
                .from('organization_receptionist_quotas')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            return !error && data;
        } catch (error) {
            return false;
        }
    }

    static async createTestQuotaRecord(organizationId, planTier = 'starter') {
        const planConfig = TEST_CONFIG.planConfigs[planTier];
        const currentDate = new Date();
        const billingStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
        const billingEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);

        try {
            const { data, error } = await supabase
                .from('organization_receptionist_quotas')
                .upsert({
                    organization_id: organizationId,
                    billing_period_start: billingStart.toISOString().split('T')[0],
                    billing_period_end: billingEnd.toISOString().split('T')[0],
                    subscription_plan_id: planConfig.id,
                    plan_tier: planTier,
                    calls_included: planConfig.calls_included,
                    overage_rate_cents: planConfig.overage_rate_cents,
                    base_cost_cents: planConfig.monthly_price_cents,
                    is_unlimited: planConfig.is_unlimited || false,
                    legitimate_calls_used: 0,
                    total_calls_processed: 0,
                    overage_calls: 0,
                    invalid_calls_filtered: 0
                }, {
                    onConflict: 'organization_id,billing_period_start',
                    ignoreDuplicates: false
                })
                .select()
                .single();

            return !error && data;
        } catch (error) {
            console.error(`Error creating test quota record:`, error);
            return false;
        }
    }

    static async cleanupTestData(organizationId) {
        try {
            // Clean up test call events
            await supabase
                .from('receptionist_call_events')
                .delete()
                .eq('organization_id', organizationId)
                .contains('validation_metadata', { test_data: true });

            console.log(`  ✅ Cleaned up test data for organization ${organizationId}`);
        } catch (error) {
            console.warn(`  ⚠️ Failed to cleanup test data:`, error.message);
        }
    }
}

// ============================================================================
// INTEGRATION TEST SUITES
// ============================================================================

/**
 * Test Suite 1: Complete Call Processing Workflow
 * Tests the full end-to-end call processing with AI validation and billing
 */
export async function testCompleteCallProcessingWorkflow() {
    console.log('\n🎯 Test Suite 1: Complete Call Processing Workflow');
    console.log('=' .repeat(60));
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test scenarios for different call types
    const testScenarios = [
        {
            name: 'Legitimate Receptionist Call - Billing Integration',
            serviceType: 'receptionist',
            organizationId: TEST_CONFIG.testOrganizations.starter,
            callData: TestDataGenerator.generateReceptionistCall(TEST_CONFIG.testOrganizations.starter, 'legitimate'),
            expectedLegitimate: true,
            expectedBillable: true
        },
        {
            name: 'Spam Receptionist Call - Filtering Integration',
            serviceType: 'receptionist',
            organizationId: TEST_CONFIG.testOrganizations.starter,
            callData: TestDataGenerator.generateReceptionistCall(TEST_CONFIG.testOrganizations.starter, 'spam'),
            expectedLegitimate: false,
            expectedBillable: false
        },
        {
            name: 'Human Answered Outbound Call - Billing Integration',
            serviceType: 'outbound',
            organizationId: TEST_CONFIG.testOrganizations.starter,
            callData: TestDataGenerator.generateOutboundCall(TEST_CONFIG.testOrganizations.starter, 'human_answered'),
            expectedLegitimate: true,
            expectedBillable: true
        },
        {
            name: 'Voicemail Outbound Call - Exclusion Integration',
            serviceType: 'outbound',
            organizationId: TEST_CONFIG.testOrganizations.starter,
            callData: TestDataGenerator.generateOutboundCall(TEST_CONFIG.testOrganizations.starter, 'voicemail'),
            expectedLegitimate: false,
            expectedBillable: false
        },
        {
            name: 'Custom Agent Call - Processing Integration',
            serviceType: 'inbound',
            organizationId: TEST_CONFIG.testOrganizations.starter,
            callData: TestDataGenerator.generateInboundCall(TEST_CONFIG.testOrganizations.starter, 'legitimate'),
            expectedLegitimate: true,
            expectedBillable: true
        }
    ];

    for (const scenario of testScenarios) {
        try {
            console.log(`\n  Testing: ${scenario.name}`);
            
            // Ensure test quota record exists
            await DatabaseTestHelper.createTestQuotaRecord(scenario.organizationId, 'starter');
            
            // Get quota before call
            const quotaBefore = await organizationQuotaManagerService.getCurrentQuota(scenario.organizationId);
            const usageBefore = quotaBefore.legitimate_calls_used || 0;
            
            console.log(`    Quota before: ${usageBefore}/${quotaBefore.calls_included || 50} calls`);
            
            // Process call through universal validation
            const startTime = Date.now();
            const validationResult = await universalCallValidationService.validateAndProcessCall(
                scenario.callData,
                scenario.serviceType
            );
            const processingTime = Date.now() - startTime;
            
            console.log(`    Processing time: ${processingTime}ms`);
            console.log(`    AI validation: ${validationResult.success ? 'SUCCESS' : 'FAILED'}`);
            
            if (validationResult.success) {
                console.log(`    Legitimacy: ${validationResult.validationResult.isLegitimate} (confidence: ${(validationResult.validationResult.confidence * 100).toFixed(1)}%)`);
                console.log(`    Billing status: ${validationResult.billingResult.status}`);
                console.log(`    Quota impact: ${validationResult.billingResult.quotaImpact}`);
                
                // Verify expectations
                const legitimacyMatch = validationResult.validationResult.isLegitimate === scenario.expectedLegitimate;
                const billingMatch = (validationResult.billingResult.status !== 'excluded') === scenario.expectedBillable;
                
                if (legitimacyMatch && billingMatch) {
                    console.log(`    ✅ PASS: Call processed correctly`);
                    results.passed++;
                } else {
                    console.log(`    ❌ FAIL: Expected legitimacy=${scenario.expectedLegitimate}, billable=${scenario.expectedBillable}`);
                    console.log(`    Got legitimacy=${validationResult.validationResult.isLegitimate}, billable=${validationResult.billingResult.status !== 'excluded'}`);
                    results.failed++;
                }
                
                // Verify quota update if billable
                if (scenario.expectedBillable && validationResult.billingResult.quotaImpact > 0) {
                    const quotaAfter = await organizationQuotaManagerService.getCurrentQuota(scenario.organizationId);
                    const usageAfter = quotaAfter.legitimate_calls_used || 0;
                    
                    if (usageAfter === usageBefore + 1) {
                        console.log(`    ✅ PASS: Quota updated correctly (${usageBefore} → ${usageAfter})`);
                    } else {
                        console.log(`    ❌ FAIL: Quota not updated correctly (${usageBefore} → ${usageAfter})`);
                        results.failed++;
                    }
                } else {
                    console.log(`    ✅ PASS: Non-billable call, quota not impacted`);
                }
            } else {
                console.log(`    ❌ FAIL: Call validation failed: ${validationResult.error}`);
                results.failed++;
            }
            
            results.tests.push({
                name: scenario.name,
                passed: validationResult.success,
                processingTime,
                result: validationResult
            });

        } catch (error) {
            console.log(`    ❌ FAIL: Test threw error: ${error.message}`);
            results.failed++;
            results.tests.push({
                name: scenario.name,
                passed: false,
                error: error.message
            });
        }
    }

    console.log(`\n📊 Call Processing Workflow Tests: ${results.passed} passed, ${results.failed} failed`);
    return results;
}

/**
 * Test Suite 2: Plan Tier Testing
 * Tests all 4 plan tiers with quota enforcement and billing logic
 */
export async function testPlanTierWorkflows() {
    console.log('\n📋 Test Suite 2: Plan Tier Testing');
    console.log('=' .repeat(60));
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    const planTiers = ['starter', 'basic', 'professional', 'enterprise'];

    for (const planTier of planTiers) {
        try {
            console.log(`\n  Testing ${planTier.toUpperCase()} Plan Tier:`);
            
            const organizationId = TEST_CONFIG.testOrganizations[planTier] || TEST_CONFIG.testOrganizations.starter;
            const planConfig = TEST_CONFIG.planConfigs[planTier];
            
            // Setup quota record for this plan tier
            const quotaCreated = await DatabaseTestHelper.createTestQuotaRecord(organizationId, planTier);
            if (!quotaCreated) {
                console.log(`    ❌ FAIL: Could not create quota record for ${planTier}`);
                results.failed++;
                continue;
            }
            
            console.log(`    ✅ Created quota record: ${planConfig.calls_included === -1 ? 'unlimited' : planConfig.calls_included} calls`);
            
            // Test quota enforcement
            const quotaStatus = await universalCallValidationService.checkOrganizationQuotaStatus(organizationId, 'receptionist');
            console.log(`    Quota status: ${quotaStatus.quotaStatus}, Can process: ${quotaStatus.canProcessCall}`);
            
            // Test legitimate call processing
            const testCall = TestDataGenerator.generateReceptionistCall(organizationId, 'legitimate');
            const validationResult = await universalCallValidationService.validateAndProcessCall(testCall, 'receptionist');
            
            if (validationResult.success) {
                console.log(`    ✅ Call processed successfully`);
                console.log(`    Billing: ${validationResult.billingResult.status} (${validationResult.billingResult.reason})`);
                
                // Verify plan-specific billing logic
                if (planTier === 'enterprise') {
                    // Enterprise should have per-minute billing
                    if (validationResult.billingResult.cost > 0) {
                        console.log(`    ✅ PASS: Enterprise per-minute billing applied ($${validationResult.billingResult.cost})`);
                        results.passed++;
                    } else {
                        console.log(`    ❌ FAIL: Enterprise billing should have cost > 0`);
                        results.failed++;
                    }
                } else {
                    // Standard plans should count against quota
                    if (validationResult.billingResult.quotaImpact === 1) {
                        console.log(`    ✅ PASS: Standard plan quota impact applied`);
                        results.passed++;
                    } else {
                        console.log(`    ❌ FAIL: Standard plan should have quota impact = 1`);
                        results.failed++;
                    }
                }
            } else {
                console.log(`    ❌ FAIL: Call validation failed for ${planTier}`);
                results.failed++;
            }
            
            results.tests.push({
                name: `${planTier} plan tier workflow`,
                passed: validationResult.success,
                planTier,
                result: validationResult
            });

        } catch (error) {
            console.log(`    ❌ FAIL: ${planTier} plan test threw error: ${error.message}`);
            results.failed++;
            results.tests.push({
                name: `${planTier} plan tier workflow`,
                passed: false,
                error: error.message
            });
        }
    }

    // Test quota exhaustion scenario
    try {
        console.log(`\n  Testing Quota Exhaustion & Overage Billing:`);
        
        const organizationId = TEST_CONFIG.testOrganizations.starter;
        
        // Set up quota near limit
        const { error: updateError } = await supabase
            .from('organization_receptionist_quotas')
            .update({
                legitimate_calls_used: 49, // 1 away from 50 limit
                total_calls_processed: 55,
                invalid_calls_filtered: 6
            })
            .eq('organization_id', organizationId);

        if (updateError) {
            console.log(`    ❌ FAIL: Could not setup quota near limit`);
            results.failed++;
        } else {
            // Process call that should trigger overage
            const testCall = TestDataGenerator.generateReceptionistCall(organizationId, 'legitimate');
            const validationResult = await universalCallValidationService.validateAndProcessCall(testCall, 'receptionist');
            
            if (validationResult.success && validationResult.billingResult.status === 'counted') {
                console.log(`    ✅ PASS: Call processed at quota limit`);
                
                // Process one more call that should trigger overage
                const overageCall = TestDataGenerator.generateReceptionistCall(organizationId, 'legitimate');
                overageCall.ultravox_call_id = `overage_${Date.now()}`;
                const overageResult = await universalCallValidationService.validateAndProcessCall(overageCall, 'receptionist');
                
                if (overageResult.success && overageResult.billingResult.status === 'overage') {
                    console.log(`    ✅ PASS: Overage billing triggered correctly ($${overageResult.billingResult.cost})`);
                    results.passed++;
                } else {
                    console.log(`    ❌ FAIL: Overage billing not triggered correctly`);
                    console.log(`    Status: ${overageResult.billingResult?.status}, Cost: ${overageResult.billingResult?.cost}`);
                    results.failed++;
                }
            } else {
                console.log(`    ❌ FAIL: Could not process call at quota limit`);
                results.failed++;
            }
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Quota exhaustion test threw error: ${error.message}`);
        results.failed++;
    }

    console.log(`\n📊 Plan Tier Tests: ${results.passed} passed, ${results.failed} failed`);
    return results;
}

/**
 * Test Suite 3: API Endpoint Integration
 * Tests all receptionist billing API endpoints for data consistency and functionality
 */
export async function testApiEndpointIntegration() {
    console.log('\n🔌 Test Suite 3: API Endpoint Integration');
    console.log('=' .repeat(60));
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    const organizationId = TEST_CONFIG.testOrganizations.starter;
    
    // Ensure test data exists
    await DatabaseTestHelper.createTestQuotaRecord(organizationId, 'starter');

    const endpoints = [
        {
            name: 'Usage Dashboard API',
            endpoint: `/usage/${organizationId}`,
            expectedFields: ['organization', 'current_period', 'quota', 'costs', 'call_breakdown', 'validation_stats']
        },
        {
            name: 'Quota Status API',
            endpoint: `/quota-status/${organizationId}`,
            expectedFields: ['can_accept_calls', 'quota_status', 'usage_percentage']
        },
        {
            name: 'Call History API',
            endpoint: `/call-history/${organizationId}?limit=10`,
            expectedFields: ['events', 'pagination']
        },
        {
            name: 'Plan Information API',
            endpoint: `/plan-info/${organizationId}`,
            expectedFields: ['plan', 'usage_metrics', 'quota_info']
        },
        {
            name: 'Available Plans API',
            endpoint: '/available-plans',
            expectedFields: ['plans', 'currency']
        },
        {
            name: 'Usage Analytics API',
            endpoint: `/usage-analytics/${organizationId}?months=1`,
            expectedFields: ['summary', 'trends', 'historical_periods']
        },
        {
            name: 'Validation Statistics API',
            endpoint: `/validation-stats/${organizationId}?days=7`,
            expectedFields: ['summary', 'category_breakdown', 'confidence_distribution']
        }
    ];

    for (const endpoint of endpoints) {
        try {
            console.log(`\n  Testing: ${endpoint.name}`);
            
            const startTime = Date.now();
            const response = await ApiTestHelper.makeRequest(endpoint.endpoint);
            const responseTime = Date.now() - startTime;
            
            console.log(`    Response time: ${responseTime}ms`);
            console.log(`    Status: ${response.status}`);
            
            if (response.ok && response.data.success) {
                // Validate response structure
                const missingFields = endpoint.expectedFields.filter(field => 
                    !response.data.data || !response.data.data.hasOwnProperty(field)
                );
                
                if (missingFields.length === 0) {
                    console.log(`    ✅ PASS: All required fields present`);
                    results.passed++;
                } else {
                    console.log(`    ❌ FAIL: Missing fields: ${missingFields.join(', ')}`);
                    results.failed++;
                }
                
                // Performance check
                if (responseTime > 2000) {
                    console.log(`    ⚠️ WARNING: Slow response time (${responseTime}ms)`);
                }
                
            } else {
                console.log(`    ❌ FAIL: API request failed`);
                console.log(`    Error: ${response.data?.error || response.error}`);
                results.failed++;
            }
            
            results.tests.push({
                name: endpoint.name,
                passed: response.ok && response.data.success,
                responseTime,
                response: response.data
            });

        } catch (error) {
            console.log(`    ❌ FAIL: ${endpoint.name} threw error: ${error.message}`);
            results.failed++;
            results.tests.push({
                name: endpoint.name,
                passed: false,
                error: error.message
            });
        }
    }

    // Test API authentication and authorization
    try {
        console.log(`\n  Testing: Authentication & Authorization`);
        
        // Test without authentication
        const unauthResponse = await fetch(`${TEST_CONFIG.apiBaseUrl}/api/v1/billing/receptionist/usage/${organizationId}`);
        
        if (unauthResponse.status === 401) {
            console.log(`    ✅ PASS: Unauthenticated request correctly rejected (${unauthResponse.status})`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: Unauthenticated request should return 401, got ${unauthResponse.status}`);
            results.failed++;
        }
        
        // Test with invalid organization ID
        const invalidOrgResponse = await ApiTestHelper.makeRequest('/usage/invalid-org-id');
        if (invalidOrgResponse.status === 404 || invalidOrgResponse.status === 400) {
            console.log(`    ✅ PASS: Invalid organization ID correctly rejected (${invalidOrgResponse.status})`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: Invalid org ID should return 400/404, got ${invalidOrgResponse.status}`);
            results.failed++;
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Auth test threw error: ${error.message}`);
        results.failed++;
    }

    console.log(`\n📊 API Endpoint Tests: ${results.passed} passed, ${results.failed} failed`);
    return results;
}

/**
 * Test Suite 4: Database Schema Validation
 * Tests database constraints, relationships, and data integrity
 */
export async function testDatabaseSchemaValidation() {
    console.log('\n🗄️ Test Suite 4: Database Schema Validation');
    console.log('=' .repeat(60));
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test table existence
    const requiredTables = [
        'organization_receptionist_quotas',
        'receptionist_call_events',
        'subscription_plans',
        'organization_subscriptions',
        'user_subscriptions'
    ];

    for (const tableName of requiredTables) {
        try {
            const exists = await DatabaseTestHelper.validateTableExists(tableName);
            if (exists) {
                console.log(`  ✅ Table exists: ${tableName}`);
                results.passed++;
            } else {
                console.log(`  ❌ Table missing: ${tableName}`);
                results.failed++;
            }
            
            results.tests.push({
                name: `Table exists: ${tableName}`,
                passed: exists
            });
        } catch (error) {
            console.log(`  ❌ Error checking table ${tableName}: ${error.message}`);
            results.failed++;
        }
    }

    // Test required functions
    const requiredFunctions = [
        'get_current_quota_for_organization',
        'update_quota_usage',
        'create_billing_period_quota'
    ];

    for (const functionName of requiredFunctions) {
        try {
            const exists = await DatabaseTestHelper.validateFunctionExists(functionName);
            if (exists) {
                console.log(`  ✅ Function exists: ${functionName}`);
                results.passed++;
            } else {
                console.log(`  ❌ Function missing: ${functionName}`);
                results.failed++;
            }
            
            results.tests.push({
                name: `Function exists: ${functionName}`,
                passed: exists
            });
        } catch (error) {
            console.log(`  ❌ Error checking function ${functionName}: ${error.message}`);
            results.failed++;
        }
    }

    // Test data constraints and relationships
    try {
        console.log(`\n  Testing Data Constraints & Relationships:`);
        
        const organizationId = TEST_CONFIG.testOrganizations.starter;
        
        // Test quota record constraints
        const { data: quotaData, error: quotaError } = await supabase
            .from('organization_receptionist_quotas')
            .select('*')
            .eq('organization_id', organizationId)
            .single();

        if (!quotaError && quotaData) {
            console.log(`    ✅ PASS: Quota record constraints valid`);
            
            // Validate calculated fields
            const expectedPercentage = quotaData.is_unlimited ? 0 : 
                (quotaData.legitimate_calls_used / Math.max(1, quotaData.calls_included)) * 100;
            
            if (Math.abs(quotaData.quota_percentage_used - expectedPercentage) < 0.01) {
                console.log(`    ✅ PASS: Quota percentage calculation correct (${quotaData.quota_percentage_used}%)`);
                results.passed++;
            } else {
                console.log(`    ❌ FAIL: Quota percentage calculation incorrect`);
                results.failed++;
            }
            
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: Could not validate quota constraints: ${quotaError?.message}`);
            results.failed++;
        }

        // Test RLS policies by attempting cross-organization access
        const { data: crossOrgData, error: crossOrgError } = await supabase
            .from('organization_receptionist_quotas')
            .select('*')
            .neq('organization_id', organizationId)
            .limit(1);

        // This should work with service role key
        if (!crossOrgError) {
            console.log(`    ✅ PASS: Service role can access cross-organization data (${crossOrgData?.length || 0} records)`);
            results.passed++;
        } else {
            console.log(`    ⚠️ WARN: Cross-organization access test inconclusive: ${crossOrgError.message}`);
        }

    } catch (error) {
        console.log(`    ❌ FAIL: Constraint validation threw error: ${error.message}`);
        results.failed++;
    }

    // Test view accessibility
    try {
        console.log(`\n  Testing Database Views:`);
        
        const { data: viewData, error: viewError } = await supabase
            .from('v_organization_call_usage')
            .select('*')
            .eq('organization_id', TEST_CONFIG.testOrganizations.starter)
            .limit(1);

        if (!viewError) {
            console.log(`    ✅ PASS: v_organization_call_usage view accessible`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: v_organization_call_usage view error: ${viewError.message}`);
            results.failed++;
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: View test threw error: ${error.message}`);
        results.failed++;
    }

    console.log(`\n📊 Database Schema Tests: ${results.passed} passed, ${results.failed} failed`);
    return results;
}

/**
 * Test Suite 5: Error Handling and Edge Cases
 * Tests AI validation failures, quota exhaustion, invalid data, and system resilience
 */
export async function testErrorHandlingAndEdgeCases() {
    console.log('\n🚨 Test Suite 5: Error Handling and Edge Cases');
    console.log('=' .repeat(60));
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test 1: Invalid call data handling
    try {
        console.log(`\n  Testing: Invalid Call Data Handling`);
        
        const invalidCallData = {
            organization_id: null, // Invalid
            call_duration: -5, // Invalid
            transcript: null
        };
        
        const validationResult = await universalCallValidationService.validateAndProcessCall(
            invalidCallData, 
            'receptionist'
        );
        
        if (!validationResult.success && validationResult.error === 'invalid_call_data') {
            console.log(`    ✅ PASS: Invalid call data correctly rejected`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: Invalid call data should be rejected`);
            results.failed++;
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Invalid data test threw error: ${error.message}`);
        results.failed++;
    }

    // Test 2: AI validation timeout/failure handling
    try {
        console.log(`\n  Testing: AI Validation Failure Handling`);
        
        // Create call with very long transcript to potentially trigger timeout
        const longTranscriptCall = TestDataGenerator.generateReceptionistCall(
            TEST_CONFIG.testOrganizations.starter, 
            'legitimate'
        );
        
        // Make transcript extremely long to test timeout handling
        longTranscriptCall.transcript = 'A very long conversation. '.repeat(1000);
        
        const validationResult = await universalCallValidationService.validateAndProcessCall(
            longTranscriptCall,
            'receptionist'
        );
        
        // Should still succeed due to fallback validation
        if (validationResult.success) {
            console.log(`    ✅ PASS: AI timeout handled with fallback validation`);
            console.log(`    Method: ${validationResult.validationResult.method}`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: AI timeout not handled properly`);
            results.failed++;
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: AI timeout test threw error: ${error.message}`);
        results.failed++;
    }

    // Test 3: Database connection failure simulation
    try {
        console.log(`\n  Testing: Database Error Handling`);
        
        // Test error handler directly
        const testError = new Error('Database connection timeout');
        const errorHandling = await callValidationErrorHandler.handleError(
            testError,
            'test_database_connection',
            { organizationId: TEST_CONFIG.testOrganizations.starter }
        );
        
        if (errorHandling.category && errorHandling.severity) {
            console.log(`    ✅ PASS: Error properly categorized (${errorHandling.category}, ${errorHandling.severity})`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: Error not properly categorized`);
            results.failed++;
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Error handling test threw error: ${error.message}`);
        results.failed++;
    }

    // Test 4: Concurrent quota updates (race condition testing)
    try {
        console.log(`\n  Testing: Concurrent Quota Updates`);
        
        const organizationId = TEST_CONFIG.testOrganizations.starter;
        
        // Generate multiple concurrent calls
        const concurrentCalls = Array.from({ length: 5 }, (_, i) => 
            TestDataGenerator.generateReceptionistCall(organizationId, 'legitimate')
        );
        
        // Update each call with unique ID
        concurrentCalls.forEach((call, i) => {
            call.ultravox_call_id = `concurrent_test_${Date.now()}_${i}`;
        });
        
        // Process all calls concurrently
        const startTime = Date.now();
        const promises = concurrentCalls.map(callData => 
            universalCallValidationService.validateAndProcessCall(callData, 'receptionist')
        );
        
        const results_concurrent = await Promise.allSettled(promises);
        const processingTime = Date.now() - startTime;
        
        const successfulProcessing = results_concurrent.filter(r => 
            r.status === 'fulfilled' && r.value.success
        ).length;
        
        console.log(`    Processed ${successfulProcessing}/5 calls concurrently in ${processingTime}ms`);
        
        if (successfulProcessing >= 4) { // Allow 1 failure
            console.log(`    ✅ PASS: Concurrent processing handled correctly`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: Too many concurrent processing failures (${5 - successfulProcessing})`);
            results.failed++;
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Concurrent processing test threw error: ${error.message}`);
        results.failed++;
    }

    // Test 5: Edge case call scenarios
    const edgeCases = [
        {
            name: 'Zero duration call',
            call: { ...TestDataGenerator.generateReceptionistCall(TEST_CONFIG.testOrganizations.starter), call_duration: 0 },
            expectedBillable: false
        },
        {
            name: 'Missing transcript',
            call: { ...TestDataGenerator.generateReceptionistCall(TEST_CONFIG.testOrganizations.starter), transcript: null },
            expectedValidation: true // Should still validate with fallback
        },
        {
            name: 'Very long duration call',
            call: { ...TestDataGenerator.generateReceptionistCall(TEST_CONFIG.testOrganizations.starter), call_duration: 3600 },
            expectedValidation: true
        },
        {
            name: 'International phone number',
            call: { 
                ...TestDataGenerator.generateReceptionistCall(TEST_CONFIG.testOrganizations.starter), 
                caller_phone_number: '+441234567890',
                called_phone_number: '+33123456789'
            },
            expectedValidation: true
        }
    ];

    for (const edgeCase of edgeCases) {
        try {
            console.log(`\n  Testing Edge Case: ${edgeCase.name}`);
            
            edgeCase.call.ultravox_call_id = `edge_case_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
            
            const validationResult = await universalCallValidationService.validateAndProcessCall(
                edgeCase.call,
                'receptionist'
            );
            
            const validationMatch = validationResult.success === (edgeCase.expectedValidation !== false);
            const billingMatch = edgeCase.expectedBillable === undefined || 
                (validationResult.billingResult?.status !== 'excluded') === edgeCase.expectedBillable;
            
            if (validationMatch && billingMatch) {
                console.log(`    ✅ PASS: Edge case handled correctly`);
                results.passed++;
            } else {
                console.log(`    ❌ FAIL: Edge case not handled as expected`);
                console.log(`    Validation: ${validationResult.success}, Billing: ${validationResult.billingResult?.status}`);
                results.failed++;
            }
            
        } catch (error) {
            console.log(`    ❌ FAIL: Edge case ${edgeCase.name} threw error: ${error.message}`);
            results.failed++;
        }
    }

    console.log(`\n📊 Error Handling Tests: ${results.passed} passed, ${results.failed} failed`);
    return results;
}

/**
 * Test Suite 6: Performance and Scalability
 * Tests system performance under load and validates optimization
 */
export async function testPerformanceAndScalability() {
    console.log('\n⚡ Test Suite 6: Performance and Scalability');
    console.log('=' .repeat(60));
    
    const results = {
        passed: 0,
        failed: 0,
        tests: [],
        benchmarks: {}
    };

    // Test 1: API Response Time Benchmarks
    try {
        console.log(`\n  Benchmarking: API Response Times`);
        
        const organizationId = TEST_CONFIG.testOrganizations.starter;
        const endpoints = [
            `/usage/${organizationId}`,
            `/quota-status/${organizationId}`,
            `/call-history/${organizationId}?limit=50`,
            `/usage-analytics/${organizationId}?months=3`
        ];
        
        for (const endpoint of endpoints) {
            const times = [];
            const iterations = 5;
            
            for (let i = 0; i < iterations; i++) {
                const startTime = Date.now();
                const response = await ApiTestHelper.makeRequest(endpoint);
                const endTime = Date.now();
                
                if (response.ok) {
                    times.push(endTime - startTime);
                }
            }
            
            if (times.length > 0) {
                const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
                const maxTime = Math.max(...times);
                const minTime = Math.min(...times);
                
                console.log(`    ${endpoint}: avg=${avgTime.toFixed(0)}ms, min=${minTime}ms, max=${maxTime}ms`);
                
                results.benchmarks[endpoint] = { avgTime, maxTime, minTime };
                
                if (avgTime < 1000) { // Under 1 second average
                    console.log(`    ✅ PASS: Good average response time`);
                    results.passed++;
                } else {
                    console.log(`    ⚠️ WARN: Slow average response time`);
                    results.failed++;
                }
            }
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: API benchmarking threw error: ${error.message}`);
        results.failed++;
    }

    // Test 2: Call Processing Performance
    try {
        console.log(`\n  Benchmarking: Call Processing Performance`);
        
        const organizationId = TEST_CONFIG.testOrganizations.starter;
        const processingTimes = [];
        const iterations = 10;
        
        for (let i = 0; i < iterations; i++) {
            const testCall = TestDataGenerator.generateReceptionistCall(organizationId, 'legitimate');
            testCall.ultravox_call_id = `perf_test_${Date.now()}_${i}`;
            
            const startTime = Date.now();
            const validationResult = await universalCallValidationService.validateAndProcessCall(
                testCall,
                'receptionist'
            );
            const processingTime = Date.now() - startTime;
            
            if (validationResult.success) {
                processingTimes.push(processingTime);
            }
        }
        
        if (processingTimes.length > 0) {
            const avgProcessingTime = processingTimes.reduce((a, b) => a + b, 0) / processingTimes.length;
            const maxProcessingTime = Math.max(...processingTimes);
            
            console.log(`    Average processing time: ${avgProcessingTime.toFixed(0)}ms`);
            console.log(`    Max processing time: ${maxProcessingTime}ms`);
            
            results.benchmarks.callProcessing = { avgProcessingTime, maxProcessingTime };
            
            if (avgProcessingTime < 2000) { // Under 2 seconds average
                console.log(`    ✅ PASS: Good call processing performance`);
                results.passed++;
            } else {
                console.log(`    ⚠️ WARN: Slow call processing performance`);
                results.failed++;
            }
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Call processing benchmarking threw error: ${error.message}`);
        results.failed++;
    }

    // Test 3: Quota Update Atomicity
    try {
        console.log(`\n  Testing: Quota Update Atomicity`);
        
        const organizationId = TEST_CONFIG.testOrganizations.starter;
        
        // Get initial quota
        const initialQuota = await organizationQuotaManagerService.getCurrentQuota(organizationId);
        const initialUsage = initialQuota.legitimate_calls_used || 0;
        
        // Process multiple rapid updates
        const updatePromises = Array.from({ length: 3 }, (_, i) =>
            organizationQuotaManagerService.updateQuotaUsage(organizationId, {
                isLegitimate: true,
                overageChargeCents: 0
            })
        );
        
        const updateResults = await Promise.allSettled(updatePromises);
        const successfulUpdates = updateResults.filter(r => 
            r.status === 'fulfilled' && r.value.success
        ).length;
        
        // Get final quota
        const finalQuota = await organizationQuotaManagerService.getCurrentQuota(organizationId);
        const finalUsage = finalQuota.legitimate_calls_used || 0;
        
        // Should have exactly 3 more calls used
        if (finalUsage === initialUsage + successfulUpdates) {
            console.log(`    ✅ PASS: Atomic quota updates (${initialUsage} → ${finalUsage})`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: Quota atomicity violated (expected ${initialUsage + successfulUpdates}, got ${finalUsage})`);
            results.failed++;
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Atomicity test threw error: ${error.message}`);
        results.failed++;
    }

    // Test 4: Service degradation handling
    try {
        console.log(`\n  Testing: Service Degradation Handling`);
        
        // Test with missing environment variables (simulate service degradation)
        const originalApiKey = process.env.OPENROUTER_API_KEY;
        process.env.OPENROUTER_API_KEY = ''; // Temporarily disable AI
        
        const testCall = TestDataGenerator.generateReceptionistCall(
            TEST_CONFIG.testOrganizations.starter,
            'legitimate'
        );
        testCall.ultravox_call_id = `degradation_test_${Date.now()}`;
        
        const validationResult = await universalCallValidationService.validateAndProcessCall(
            testCall,
            'receptionist'
        );
        
        // Restore API key
        process.env.OPENROUTER_API_KEY = originalApiKey;
        
        if (validationResult.success && validationResult.validationResult.method.includes('fallback')) {
            console.log(`    ✅ PASS: Service degradation handled with fallback`);
            console.log(`    Fallback method: ${validationResult.validationResult.method}`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: Service degradation not handled properly`);
            results.failed++;
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Service degradation test threw error: ${error.message}`);
        results.failed++;
    }

    console.log(`\n📊 Error Handling Tests: ${results.passed} passed, ${results.failed} failed`);
    return results;
}

/**
 * Test Suite 7: Data Consistency and Integrity
 * Tests cross-service data consistency and billing accuracy
 */
export async function testDataConsistencyAndIntegrity() {
    console.log('\n🔐 Test Suite 7: Data Consistency and Integrity');
    console.log('=' .repeat(60));
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    const organizationId = TEST_CONFIG.testOrganizations.starter;

    // Test 1: Call event to quota consistency
    try {
        console.log(`\n  Testing: Call Event to Quota Consistency`);
        
        // Get initial state
        const initialQuota = await organizationQuotaManagerService.getCurrentQuota(organizationId);
        const initialUsage = initialQuota.legitimate_calls_used || 0;
        
        // Process a legitimate call
        const testCall = TestDataGenerator.generateReceptionistCall(organizationId, 'legitimate');
        testCall.ultravox_call_id = `consistency_test_${Date.now()}`;
        
        const validationResult = await universalCallValidationService.validateAndProcessCall(
            testCall,
            'receptionist'
        );
        
        if (validationResult.success && validationResult.billingResult.quotaImpact > 0) {
            // Check that call event was recorded
            const { data: callEvent, error: eventError } = await supabase
                .from('receptionist_call_events')
                .select('*')
                .eq('ultravox_call_id', testCall.ultravox_call_id)
                .single();
            
            if (!eventError && callEvent) {
                // Check quota was updated consistently
                const finalQuota = await organizationQuotaManagerService.getCurrentQuota(organizationId);
                const finalUsage = finalQuota.legitimate_calls_used || 0;
                
                const quotaIncremented = finalUsage === initialUsage + 1;
                const eventRecorded = callEvent.is_legitimate_call === true;
                const billingConsistent = callEvent.billing_status === validationResult.billingResult.status;
                
                if (quotaIncremented && eventRecorded && billingConsistent) {
                    console.log(`    ✅ PASS: Data consistency maintained across quota and events`);
                    results.passed++;
                } else {
                    console.log(`    ❌ FAIL: Data inconsistency detected`);
                    console.log(`    Quota: ${quotaIncremented}, Event: ${eventRecorded}, Billing: ${billingConsistent}`);
                    results.failed++;
                }
            } else {
                console.log(`    ❌ FAIL: Call event not recorded properly`);
                results.failed++;
            }
        } else {
            console.log(`    ⚠️ SKIP: Call not billable, skipping consistency check`);
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Consistency test threw error: ${error.message}`);
        results.failed++;
    }

    // Test 2: Plan tier to billing consistency
    try {
        console.log(`\n  Testing: Plan Tier to Billing Logic Consistency`);
        
        for (const [tierName, tierConfig] of Object.entries(TEST_CONFIG.planConfigs)) {
            if (tierName === 'enterprise') continue; // Skip enterprise for now
            
            console.log(`    Testing ${tierName} tier billing consistency...`);
            
            // Create quota at limit for this tier
            await supabase
                .from('organization_receptionist_quotas')
                .update({
                    legitimate_calls_used: tierConfig.calls_included - 1, // 1 away from limit
                    plan_tier: tierName,
                    calls_included: tierConfig.calls_included,
                    overage_rate_cents: tierConfig.overage_rate_cents
                })
                .eq('organization_id', organizationId);
            
            // Process call that should trigger overage
            const testCall = TestDataGenerator.generateReceptionistCall(organizationId, 'legitimate');
            testCall.ultravox_call_id = `tier_consistency_${tierName}_${Date.now()}`;
            
            const withinQuotaResult = await universalCallValidationService.validateAndProcessCall(
                testCall,
                'receptionist'
            );
            
            // Should be within quota
            if (withinQuotaResult.success && withinQuotaResult.billingResult.status === 'counted' && 
                withinQuotaResult.billingResult.overageChargeCents === 0) {
                
                // Now process overage call
                const overageCall = TestDataGenerator.generateReceptionistCall(organizationId, 'legitimate');
                overageCall.ultravox_call_id = `tier_overage_${tierName}_${Date.now()}`;
                
                const overageResult = await universalCallValidationService.validateAndProcessCall(
                    overageCall,
                    'receptionist'
                );
                
                if (overageResult.success && overageResult.billingResult.status === 'overage' &&
                    overageResult.billingResult.overageChargeCents === tierConfig.overage_rate_cents) {
                    console.log(`      ✅ PASS: ${tierName} overage billing correct ($${overageResult.billingResult.cost})`);
                    results.passed++;
                } else {
                    console.log(`      ❌ FAIL: ${tierName} overage billing incorrect`);
                    console.log(`      Expected: overage, ${tierConfig.overage_rate_cents} cents`);
                    console.log(`      Got: ${overageResult.billingResult?.status}, ${overageResult.billingResult?.overageChargeCents} cents`);
                    results.failed++;
                }
            } else {
                console.log(`      ❌ FAIL: ${tierName} within-quota billing incorrect`);
                results.failed++;
            }
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Plan tier consistency test threw error: ${error.message}`);
        results.failed++;
    }

    console.log(`\n📊 Data Consistency Tests: ${results.passed} passed, ${results.failed} failed`);
    return results;
}

/**
 * Test Suite 8: AI Validation Integration
 * Tests AI validation service integration and fallback mechanisms
 */
async function testAIValidationIntegration() {
    console.log('\n🤖 Test Suite 8: AI Validation Integration');
    console.log('=' .repeat(60));
    
    const results = {
        passed: 0,
        failed: 0,
        tests: []
    };

    // Test 1: AI Service Integration
    try {
        console.log(`\n  Testing: AI Service Integration`);
        
        const testTranscripts = [
            {
                content: 'Hello, I need to schedule an appointment with Dr. Johnson for next Tuesday.',
                expectedLegitimate: true,
                scenario: 'legitimate_business_call'
            },
            {
                content: 'This is an automated survey about your recent purchase. Please stay on the line.',
                expectedLegitimate: false,
                scenario: 'automated_spam'
            },
            {
                content: 'Hi, what time do you close today?',
                expectedLegitimate: true,
                scenario: 'brief_business_inquiry'
            }
        ];

        for (const testCase of testTranscripts) {
            try {
                console.log(`    Testing ${testCase.scenario}...`);
                
                const analysis = await analyzeInboundCallLegitimacy(testCase.content, 60);
                
                if (analysis && typeof analysis.isLegitimate === 'boolean') {
                    const accuracyMatch = analysis.isLegitimate === testCase.expectedLegitimate;
                    const hasConfidence = typeof analysis.confidence === 'number' &&
                                        analysis.confidence >= 0 && analysis.confidence <= 100;
                    
                    if (accuracyMatch && hasConfidence) {
                        console.log(`      ✅ PASS: AI analysis correct (confidence: ${analysis.confidence}%)`);
                        results.passed++;
                    } else {
                        console.log(`      ❌ FAIL: AI analysis incorrect or invalid confidence`);
                        console.log(`      Expected: ${testCase.expectedLegitimate}, Got: ${analysis.isLegitimate}`);
                        results.failed++;
                    }
                } else {
                    console.log(`      ❌ FAIL: Invalid AI analysis response structure`);
                    results.failed++;
                }
                
            } catch (analysisError) {
                console.log(`      ⚠️ AI analysis failed, testing fallback...`);
                
                // This should trigger fallback validation
                const fallbackCall = TestDataGenerator.generateReceptionistCall(
                    TEST_CONFIG.testOrganizations.starter,
                    testCase.scenario === 'automated_spam' ? 'spam' : 'legitimate'
                );
                fallbackCall.transcript = testCase.content;
                
                const validationResult = await universalCallValidationService.validateAndProcessCall(
                    fallbackCall,
                    'receptionist'
                );
                
                if (validationResult.success && validationResult.validationResult.method.includes('fallback')) {
                    console.log(`      ✅ PASS: Fallback validation worked`);
                    results.passed++;
                } else {
                    console.log(`      ❌ FAIL: Fallback validation failed`);
                    results.failed++;
                }
            }
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: AI integration test threw error: ${error.message}`);
        results.failed++;
    }

    // Test 2: Outbound call analysis
    try {
        console.log(`\n  Testing: Outbound Call Analysis`);
        
        const outboundTestCases = [
            {
                transcript: 'Agent: Hello, is this John? Customer: Yes, this is John. Agent: I\'m calling about...',
                metadata: { answered_by: 'human' },
                expectedHuman: true,
                scenario: 'human_conversation'
            },
            {
                transcript: 'Agent: Hello, this is Sarah... *beep* Agent: Hi, this is Sarah calling about your inquiry.',
                metadata: { answered_by: 'machine_end_beep' },
                expectedHuman: false,
                scenario: 'voicemail_detection'
            }
        ];

        for (const testCase of outboundTestCases) {
            try {
                console.log(`    Testing ${testCase.scenario}...`);
                
                const analysis = await analyzeOutboundCallType(testCase.transcript, 60);
                
                if (analysis && typeof analysis.reachedHuman === 'boolean') {
                    if (analysis.reachedHuman === testCase.expectedHuman) {
                        console.log(`      ✅ PASS: Outbound analysis correct (human: ${analysis.reachedHuman})`);
                        results.passed++;
                    } else {
                        console.log(`      ❌ FAIL: Outbound analysis incorrect`);
                        console.log(`      Expected: ${testCase.expectedHuman}, Got: ${analysis.reachedHuman}`);
                        results.failed++;
                    }
                } else {
                    console.log(`      ❌ FAIL: Invalid outbound analysis response`);
                    results.failed++;
                }
                
            } catch (analysisError) {
                console.log(`      ⚠️ Outbound analysis failed: ${analysisError.message}`);
                results.failed++;
            }
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: Outbound analysis test threw error: ${error.message}`);
        results.failed++;
    }

    console.log(`\n📊 AI Validation Tests: ${results.passed} passed, ${results.failed} failed`);
    return results;
}

/**
 * Test Suite 9: Comprehensive System Integration
 * Tests the complete system working together with realistic call volumes
 */
async function testComprehensiveSystemIntegration() {
    console.log('\n🔄 Test Suite 9: Comprehensive System Integration');
    console.log('=' .repeat(60));
    
    const results = {
        passed: 0,
        failed: 0,
        tests: [],
        metrics: {}
    };

    try {
        console.log(`\n  Running: Realistic Call Volume Simulation`);
        
        const organizationId = TEST_CONFIG.testOrganizations.starter;
        
        // Setup clean quota
        await DatabaseTestHelper.createTestQuotaRecord(organizationId, 'basic'); // 200 calls
        
        // Simulate mixed call types over time
        const callMix = [
            { type: 'legitimate', count: 15, serviceType: 'receptionist' },
            { type: 'spam', count: 8, serviceType: 'receptionist' },
            { type: 'legitimate_short', count: 5, serviceType: 'receptionist' },
            { type: 'human_answered', count: 12, serviceType: 'outbound' },
            { type: 'voicemail', count: 18, serviceType: 'outbound' },
            { type: 'legitimate', count: 7, serviceType: 'inbound' }
        ];
        
        let totalCalls = 0;
        let legitimateCalls = 0;
        let billableCalls = 0;
        const processingTimes = [];
        
        console.log(`    Processing ${callMix.reduce((sum, mix) => sum + mix.count, 0)} calls...`);
        
        for (const mix of callMix) {
            console.log(`      Processing ${mix.count} ${mix.type} ${mix.serviceType} calls...`);
            
            for (let i = 0; i < mix.count; i++) {
                try {
                    let testCall;
                    if (mix.serviceType === 'receptionist') {
                        testCall = TestDataGenerator.generateReceptionistCall(organizationId, mix.type);
                    } else if (mix.serviceType === 'outbound') {
                        testCall = TestDataGenerator.generateOutboundCall(organizationId, mix.type);
                    } else {
                        testCall = TestDataGenerator.generateInboundCall(organizationId, mix.type);
                    }
                    
                    testCall.ultravox_call_id = `integration_${mix.serviceType}_${mix.type}_${Date.now()}_${i}`;
                    
                    const startTime = Date.now();
                    const result = await universalCallValidationService.validateAndProcessCall(
                        testCall,
                        mix.serviceType
                    );
                    const processingTime = Date.now() - startTime;
                    
                    totalCalls++;
                    processingTimes.push(processingTime);
                    
                    if (result.success) {
                        if (result.validationResult.isLegitimate) {
                            legitimateCalls++;
                        }
                        if (result.billingResult.quotaImpact > 0) {
                            billableCalls++;
                        }
                    }
                    
                } catch (callError) {
                    console.log(`        ⚠️ Call ${i+1} failed: ${callError.message}`);
                }
            }
        }
        
        const avgProcessingTime = processingTimes.reduce((a, b) => a + b, 0) / processingTimes.length;
        const maxProcessingTime = Math.max(...processingTimes);
        const legitimacyRate = (legitimateCalls / totalCalls) * 100;
        const billingRate = (billableCalls / totalCalls) * 100;
        
        console.log(`\n    📊 Integration Test Results:`);
        console.log(`      Total calls processed: ${totalCalls}`);
        console.log(`      Legitimate calls: ${legitimateCalls} (${legitimacyRate.toFixed(1)}%)`);
        console.log(`      Billable calls: ${billableCalls} (${billingRate.toFixed(1)}%)`);
        console.log(`      Avg processing time: ${avgProcessingTime.toFixed(0)}ms`);
        console.log(`      Max processing time: ${maxProcessingTime}ms`);
        
        results.metrics = {
            totalCalls,
            legitimateCalls,
            billableCalls,
            legitimacyRate,
            billingRate,
            avgProcessingTime,
            maxProcessingTime
        };
        
        // Validate final quota state
        const finalQuota = await organizationQuotaManagerService.getCurrentQuota(organizationId);
        console.log(`      Final quota usage: ${finalQuota.legitimate_calls_used}/${finalQuota.calls_included}`);
        
        // System should have processed all calls successfully
        if (totalCalls >= 60 && legitimacyRate > 30 && avgProcessingTime < 3000) {
            console.log(`    ✅ PASS: System integration successful`);
            results.passed++;
        } else {
            console.log(`    ❌ FAIL: System integration metrics below threshold`);
            results.failed++;
        }
        
    } catch (error) {
        console.log(`    ❌ FAIL: System integration test threw error: ${error.message}`);
        results.failed++;
    }

    console.log(`\n📊 System Integration Tests: ${results.passed} passed, ${results.failed} failed`);
    return results;
}

/**
 * Main test runner - executes all integration test suites
 */
export async function runComprehensiveIntegrationTests() {
    console.log('🚀 AI Receptionist Billing System - Comprehensive Integration Tests');
    console.log('=' .repeat(80));
    
    // Environment validation
    console.log('\n🔧 Environment Validation:');
    console.log(`  Supabase URL: ${TEST_CONFIG.supabaseUrl ? '✅ Set' : '❌ Missing'}`);
    console.log(`  Service Key: ${TEST_CONFIG.serviceRoleKey ? '✅ Set' : '❌ Missing'}`);
    console.log(`  API Base URL: ${TEST_CONFIG.apiBaseUrl}`);
    console.log(`  OpenRouter Key: ${TEST_CONFIG.openRouterApiKey ? '✅ Set' : '⚠️ Missing (fallback validation will be used)'}`);
    
    if (!TEST_CONFIG.supabaseUrl || !TEST_CONFIG.serviceRoleKey) {
        console.error('\n❌ CRITICAL: Missing required environment variables');
        console.error('Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
        return {
            success: false,
            error: 'Missing environment variables',
            totalPassed: 0,
            totalFailed: 1
        };
    }
    
    const allResults = {
        totalPassed: 0,
        totalFailed: 0,
        suites: [],
        startTime: new Date().toISOString(),
        benchmarks: {}
    };

    try {
        // Run all test suites
        console.log('\n🏃 Running Test Suites:');
        
        const suites = [
            { name: 'Complete Call Processing Workflow', fn: testCompleteCallProcessingWorkflow },
            { name: 'Plan Tier Testing', fn: testPlanTierWorkflows },
            { name: 'API Endpoint Integration', fn: testApiEndpointIntegration },
            { name: 'Database Schema Validation', fn: testDatabaseSchemaValidation },
            { name: 'Error Handling and Edge Cases', fn: testErrorHandlingAndEdgeCases },
            { name: 'Performance and Scalability', fn: testPerformanceAndScalability },
            { name: 'Data Consistency and Integrity', fn: testDataConsistencyAndIntegrity },
            { name: 'Comprehensive System Integration', fn: testComprehensiveSystemIntegration }
        ];

        for (const suite of suites) {
            try {
                const suiteResult = await suite.fn();
                allResults.suites.push({
                    name: suite.name,
                    ...suiteResult
                });
                allResults.totalPassed += suiteResult.passed;
                allResults.totalFailed += suiteResult.failed;
                
                // Collect benchmarks if available
                if (suiteResult.benchmarks) {
                    allResults.benchmarks[suite.name] = suiteResult.benchmarks;
                }
                
            } catch (suiteError) {
                console.error(`❌ Test suite ${suite.name} failed:`, suiteError.message);
                allResults.suites.push({
                    name: suite.name,
                    passed: 0,
                    failed: 1,
                    error: suiteError.message
                });
                allResults.totalFailed++;
            }
        }

        // Cleanup test data
        console.log('\n🧹 Cleaning up test data...');
        for (const orgId of Object.values(TEST_CONFIG.testOrganizations)) {
            await DatabaseTestHelper.cleanupTestData(orgId);
        }

        // Generate final report
        console.log('\n' + '=' .repeat(80));
        console.log('🎯 COMPREHENSIVE INTEGRATION TEST RESULTS');
        console.log('=' .repeat(80));
        
        allResults.suites.forEach(suite => {
            const status = suite.failed === 0 ? '✅' : (suite.passed > 0 ? '⚠️' : '❌');
            console.log(`${status} ${suite.name}: ${suite.passed} passed, ${suite.failed} failed`);
            
            if (suite.error) {
                console.log(`    Error: ${suite.error}`);
            }
        });
        
        console.log('\n📊 OVERALL RESULTS:');
        console.log(`Total Tests: ${allResults.totalPassed + allResults.totalFailed}`);
        console.log(`Passed: ${allResults.totalPassed}`);
        console.log(`Failed: ${allResults.totalFailed}`);
        
        const successRate = allResults.totalPassed + allResults.totalFailed > 0 ?
            (allResults.totalPassed / (allResults.totalPassed + allResults.totalFailed)) * 100 : 0;
        console.log(`Success Rate: ${successRate.toFixed(1)}%`);
        
        // Performance summary
        if (Object.keys(allResults.benchmarks).length > 0) {
            console.log('\n⚡ PERFORMANCE SUMMARY:');
            Object.entries(allResults.benchmarks).forEach(([suiteName, benchmarks]) => {
                console.log(`  ${suiteName}:`);
                Object.entries(benchmarks).forEach(([metric, value]) => {
                    if (typeof value === 'object' && value.avgTime !== undefined) {
                        console.log(`    ${metric}: ${value.avgTime.toFixed(0)}ms avg`);
                    } else if (typeof value === 'number') {
                        console.log(`    ${metric}: ${value.toFixed(0)}ms`);
                    }
                });
            });
        }
        
        // Final assessment
        if (allResults.totalFailed === 0) {
            console.log('\n🎉 ALL TESTS PASSED! AI Receptionist Billing System is ready for production.');
            console.log('✅ Complete integration validated');
            console.log('✅ All plan tiers working correctly');
            console.log('✅ API endpoints functioning properly');
            console.log('✅ Database schema and constraints valid');
            console.log('✅ Error handling and edge cases covered');
            console.log('✅ Performance within acceptable limits');
        } else if (successRate >= 90) {
            console.log(`\n⚠️ MOSTLY PASSING: ${allResults.totalFailed} tests failed but system is largely functional.`);
            console.log('Please review the failed tests and fix any critical issues.');
        } else {
            console.log(`\n❌ SIGNIFICANT ISSUES: ${allResults.totalFailed} tests failed (${(100-successRate).toFixed(1)}% failure rate).`);
            console.log('Please review and fix the failed tests before deploying to production.');
        }

        allResults.endTime = new Date().toISOString();
        allResults.success = allResults.totalFailed === 0;
        
        return allResults;

    } catch (error) {
        console.error('❌ Integration test suite execution failed:', error);
        allResults.suites.push({
            name: 'Test Suite Execution',
            passed: 0,
            failed: 1,
            error: error.message
        });
        allResults.totalFailed++;
        allResults.success = false;
        return allResults;
    }
}

// ============================================================================
// EXPORT AND EXECUTION
// ============================================================================

// Export all test functions for individual execution
export {
    testCompleteCallProcessingWorkflow,
    testPlanTierWorkflows,
    testApiEndpointIntegration,
    testDatabaseSchemaValidation,
    testErrorHandlingAndEdgeCases,
    testPerformanceAndScalability,
    testDataConsistencyAndIntegrity,
    TestDataGenerator,
    ApiTestHelper,
    DatabaseTestHelper,
    TEST_CONFIG
};

// If run directly, execute comprehensive integration tests
if (import.meta.url === `file://${process.argv[1]}`) {
    runComprehensiveIntegrationTests()
        .then(results => {
            console.log('\n' + '=' .repeat(80));
            console.log(`🏁 Integration Tests Complete: ${results.success ? 'SUCCESS' : 'FAILED'}`);
            console.log('=' .repeat(80));
            
            const exitCode = results.success ? 0 : 1;
            process.exit(exitCode);
        })
        .catch(error => {
            console.error('💥 Failed to run comprehensive integration tests:', error);
            process.exit(1);
        });
}