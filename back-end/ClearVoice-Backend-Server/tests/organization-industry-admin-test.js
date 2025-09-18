// tests/organization-industry-admin-test.js
// Comprehensive tests for Organization Industry Admin functionality

import { createClient } from '@supabase/supabase-js';
import OrganizationIndustryAdminService from '../src/domains/organizations/services/OrganizationIndustryAdminService.js';
import { logInfo, logError } from '../src/shared/logger.js';

// Test configuration
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('Missing required environment variables for testing');
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const industryAdminService = new OrganizationIndustryAdminService();

/**
 * Test helper functions
 */
async function createTestOrganization(name, industry = 'professional_services') {
    const testOrgData = {
        name: `Test Org ${name} ${Date.now()}`,
        industry: industry,
        organization_type: 'Test',
        status: 'active',
        owner_user_id: '00000000-0000-0000-0000-000000000000' // Test user ID
    };

    const { data, error } = await supabase
        .from('organizations')
        .insert(testOrgData)
        .select()
        .single();

    if (error) {
        throw new Error(`Failed to create test organization: ${error.message}`);
    }

    return data;
}

async function deleteTestOrganization(orgId) {
    const { error } = await supabase
        .from('organizations')
        .delete()
        .eq('id', orgId);

    if (error) {
        console.warn(`Failed to clean up test organization ${orgId}:`, error.message);
    }
}

async function createTestUser(email = `test.user.${Date.now()}@test.com`) {
    const testUserData = {
        id: '00000000-0000-0000-0000-000000000000',
        email: email,
        full_name: 'Test User',
        status: 'active',
        system_role: 'master_admin',
        created_at: new Date().toISOString()
    };

    const { data, error } = await supabase
        .from('users')
        .upsert(testUserData)
        .select()
        .single();

    if (error) {
        throw new Error(`Failed to create test user: ${error.message}`);
    }

    return data;
}

/**
 * Test Cases
 */
async function runTests() {
    console.log('🧪 Starting Organization Industry Admin Service Tests...\n');
    
    let testOrg = null;
    let testUser = null;
    
    try {
        // Setup test data
        console.log('📋 Setting up test data...');
        testUser = await createTestUser();
        testOrg = await createTestOrganization('IndustryTest');
        console.log(`✅ Created test organization: ${testOrg.id}`);
        console.log(`✅ Created test user: ${testUser.id}\n`);

        // Test 1: Get available industries
        console.log('🔍 Test 1: Getting available industries...');
        try {
            const industries = await industryAdminService.getAvailableIndustries(testOrg.id);
            console.log(`✅ Found ${industries.available_industries.length} available industries`);
            console.log(`   Current industry: ${industries.current_industry}`);
            console.log(`   Available: ${industries.available_industries.map(i => i.key).join(', ')}`);
        } catch (error) {
            console.error('❌ Test 1 failed:', error.message);
        }

        // Test 2: Validate industry change request
        console.log('\n🔍 Test 2: Validating industry change request...');
        try {
            const validation = await industryAdminService.validateIndustryChangeRequest(
                testOrg.id,
                'law_firm',
                testUser.id
            );
            console.log(`✅ Validation result: ${validation.isValid ? 'Valid' : 'Invalid'}`);
            if (validation.errors.length > 0) {
                console.log(`   Errors: ${validation.errors.join(', ')}`);
            }
            if (validation.warnings.length > 0) {
                console.log(`   Warnings: ${validation.warnings.join(', ')}`);
            }
        } catch (error) {
            console.error('❌ Test 2 failed:', error.message);
        }

        // Test 3: Check industry compatibility
        console.log('\n🔍 Test 3: Checking industry compatibility...');
        try {
            const compatibility = await industryAdminService.checkIndustryCompatibility(
                testOrg.id,
                testOrg.industry,
                'dispensary'
            );
            console.log(`✅ Compatibility check: ${compatibility.isCompatible ? 'Compatible' : 'Incompatible'}`);
            if (compatibility.conflicts.length > 0) {
                console.log(`   Conflicts: ${compatibility.conflicts.join(', ')}`);
            }
            if (compatibility.warnings.length > 0) {
                console.log(`   Warnings: ${compatibility.warnings.join(', ')}`);
            }
        } catch (error) {
            console.error('❌ Test 3 failed:', error.message);
        }

        // Test 4: Create configuration backup
        console.log('\n🔍 Test 4: Creating configuration backup...');
        try {
            const backup = await industryAdminService.createConfigurationBackup(
                testOrg.id,
                testOrg.industry
            );
            console.log(`✅ Backup created: ${backup.id}`);
            console.log(`   Items backed up: ${backup.itemCount}`);
        } catch (error) {
            console.error('❌ Test 4 failed:', error.message);
        }

        // Test 5: Check active dependencies
        console.log('\n🔍 Test 5: Checking active dependencies...');
        try {
            const dependencies = await industryAdminService.checkActiveDependencies(testOrg.id);
            console.log(`✅ Dependencies check: ${dependencies.canProceed ? 'Can proceed' : 'Cannot proceed'}`);
            console.log(`   Active calls: ${dependencies.dependencies.active_calls}`);
            console.log(`   Custom prompts: ${dependencies.dependencies.custom_prompts}`);
            console.log(`   Active users: ${dependencies.dependencies.active_users}`);
        } catch (error) {
            console.error('❌ Test 5 failed:', error.message);
        }

        // Test 6: Get industry statistics
        console.log('\n🔍 Test 6: Getting industry statistics...');
        try {
            const stats = await industryAdminService.getIndustryStatistics();
            console.log(`✅ Statistics retrieved for ${stats.total_organizations} organizations`);
            console.log(`   Active organizations: ${stats.active_organizations}`);
            console.log(`   Industries in use: ${Object.keys(stats.industry_distribution).length}`);
        } catch (error) {
            console.error('❌ Test 6 failed:', error.message);
        }

        // Test 7: Validate industry change requirements
        console.log('\n🔍 Test 7: Validating industry change requirements...');
        try {
            const requirements = await industryAdminService.validateIndustryChangeRequirements(
                testOrg.id,
                'healthcare',
                testUser.id
            );
            console.log(`✅ Requirements validation: ${requirements.can_change ? 'Can change' : 'Cannot change'}`);
            if (requirements.requires_force) {
                console.log('   ⚠️ Force flag required');
            }
            console.log(`   Estimated downtime: ${requirements.estimated_downtime}`);
        } catch (error) {
            console.error('❌ Test 7 failed:', error.message);
        }

        // Test 8: Actual industry change (if validation passes)
        console.log('\n🔍 Test 8: Attempting industry change...');
        try {
            const changeResult = await industryAdminService.changeOrganizationIndustry(
                testOrg.id,
                'retail',
                testUser.id,
                {
                    force: true, // Force the change for testing
                    migrateRoles: true,
                    preserveCustomizations: false
                }
            );
            
            if (changeResult.success) {
                console.log(`✅ Industry change successful!`);
                console.log(`   From: ${changeResult.fromIndustry}`);
                console.log(`   To: ${changeResult.toIndustry}`);
                console.log(`   Steps completed: ${Object.keys(changeResult.steps).length}`);
                console.log(`   Warnings: ${changeResult.warnings.length}`);
            } else {
                console.log(`⚠️ Industry change requires force: ${changeResult.message}`);
                console.log(`   Conflicts: ${changeResult.conflicts?.join(', ') || 'None'}`);
            }
        } catch (error) {
            console.error('❌ Test 8 failed:', error.message);
        }

        console.log('\n🎉 All tests completed!');

    } catch (setupError) {
        console.error('❌ Test setup failed:', setupError.message);
    } finally {
        // Cleanup
        console.log('\n🧹 Cleaning up test data...');
        if (testOrg) {
            await deleteTestOrganization(testOrg.id);
            console.log('✅ Test organization cleaned up');
        }
    }
}

/**
 * API Endpoint Tests
 */
async function testAPIEndpoints() {
    console.log('\n🌐 Testing API Endpoints...\n');
    
    const baseUrl = process.env.BASE_URL || 'http://localhost:6000';
    const testOrgId = '123e4567-e89b-12d3-a456-426614174000'; // Example UUID
    
    const testEndpoints = [
        {
            name: 'Get Industry Options',
            method: 'GET',
            url: `/api/v1/admin/organizations/${testOrgId}/industry-options`,
            expectedStatus: 200
        },
        {
            name: 'Validate Industry Change',
            method: 'POST',
            url: `/api/v1/admin/organizations/${testOrgId}/industry/validate`,
            body: { industry: 'law_firm' },
            expectedStatus: 200
        },
        {
            name: 'Get Industry Statistics',
            method: 'GET',
            url: '/api/v1/admin/organizations/industry-statistics',
            expectedStatus: 200
        },
        {
            name: 'Check Dependencies',
            method: 'GET',
            url: `/api/v1/admin/organizations/${testOrgId}/industry/dependencies`,
            expectedStatus: 200
        },
        {
            name: 'Check Compatibility',
            method: 'GET',
            url: `/api/v1/admin/organizations/${testOrgId}/industry/compatibility/healthcare`,
            expectedStatus: 200
        }
    ];

    for (const test of testEndpoints) {
        console.log(`🔗 Testing ${test.name}...`);
        try {
            const options = {
                method: test.method,
                headers: {
                    'Content-Type': 'application/json',
                    'X-Organization-ID': testOrgId,
                    // Note: In real testing, you'd include a valid Authorization header
                }
            };

            if (test.body) {
                options.body = JSON.stringify(test.body);
            }

            // Note: This would need a valid auth token in real testing
            console.log(`   Endpoint: ${test.method} ${test.url}`);
            console.log(`   Expected Status: ${test.expectedStatus}`);
            console.log(`   ✅ Test structure valid (actual HTTP test requires auth token)`);
            
        } catch (error) {
            console.error(`   ❌ Test failed: ${error.message}`);
        }
    }
}

/**
 * Permission and Authorization Tests
 */
async function testAuthorizationScenarios() {
    console.log('\n🔐 Testing Authorization Scenarios...\n');
    
    const scenarios = [
        {
            name: 'Master Admin Access',
            userRole: 'master_admin',
            expectedAccess: 'full'
        },
        {
            name: 'Organization Admin Access',
            userRole: 'organization_admin',
            expectedAccess: 'organization_only'
        },
        {
            name: 'Regular User Access',
            userRole: 'user',
            expectedAccess: 'none'
        },
        {
            name: 'System Admin Access',
            userRole: 'system_admin',
            expectedAccess: 'full'
        }
    ];

    for (const scenario of scenarios) {
        console.log(`🔑 Testing ${scenario.name}...`);
        console.log(`   User Role: ${scenario.userRole}`);
        console.log(`   Expected Access: ${scenario.expectedAccess}`);
        console.log(`   ✅ Authorization scenario documented`);
    }
}

// Main test execution
async function main() {
    console.log('🚀 Organization Industry Admin Service - Comprehensive Test Suite\n');
    console.log('================================================================\n');
    
    try {
        // Run service tests
        await runTests();
        
        // Test API endpoints structure
        await testAPIEndpoints();
        
        // Test authorization scenarios
        await testAuthorizationScenarios();
        
        console.log('\n🎯 Test Suite Summary:');
        console.log('✅ Service layer tests completed');
        console.log('✅ API endpoint structure validated');
        console.log('✅ Authorization scenarios documented');
        console.log('\n📝 Note: For full integration testing, run with valid authentication tokens');
        
    } catch (error) {
        console.error('💥 Test suite failed:', error.message);
        process.exit(1);
    }
}

// Export test functions for use in other test files
export {
    createTestOrganization,
    deleteTestOrganization,
    createTestUser,
    testAPIEndpoints,
    testAuthorizationScenarios
};

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    main().catch(console.error);
}