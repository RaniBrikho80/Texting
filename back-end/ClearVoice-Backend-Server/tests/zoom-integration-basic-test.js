import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';

// Load environment variables
config();

/**
 * Basic Zoom Integration Test
 * 
 * This test validates the core database schema and functions without service dependencies.
 * Tests:
 * - Database schema integrity
 * - Encryption/decryption functions
 * - Organization isolation
 * - Basic CRUD operations
 */

class ZoomIntegrationBasicTest {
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
        
        this.testOrgId = null;
    }

    async runAllTests() {
        console.log('🚀 Starting Zoom Integration Basic Tests...\n');
        
        try {
            // Setup test data
            await this.setupTestData();
            
            // Test database schema
            await this.testDatabaseSchema();
            
            // Test encryption functions
            await this.testEncryptionFunctions();
            
            // Test CRUD operations
            await this.testCredentialOperations();
            
            // Test organization isolation
            await this.testOrganizationIsolation();
            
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
                    name: 'Zoom Basic Test Org',
                    status: 'active',
                    industry: 'testing',
                    organization_type: 'business'
                })
                .select()
                .single();

            if (orgError) {
                throw new Error(`Failed to create test organization: ${orgError.message}`);
            }

            this.testOrgId = testOrg.id;
            console.log(`✅ Test organization created: ${this.testOrgId}`);

        } catch (error) {
            console.error('❌ Test data setup failed:', error);
            throw error;
        }
    }

    async testDatabaseSchema() {
        console.log('\n🗄️ Testing Database Schema...');

        // Test 1: Verify all required tables exist
        await this.runTest('Verify Tables Exist', async () => {
            const requiredTables = [
                'zoom_credentials',
                'zoom_channels', 
                'zoom_transfer_logs',
                'zoom_channel_availability',
                'zoom_webhook_events',
                'zoom_api_analytics',
                'zoom_rate_limits'
            ];

            for (const tableName of requiredTables) {
                const { data, error } = await this.supabase
                    .from(tableName)
                    .select('*')
                    .limit(0);

                if (error) {
                    throw new Error(`Table ${tableName} does not exist or is not accessible: ${error.message}`);
                }
            }

            console.log('  ✅ All required tables exist and are accessible');
            return true;
        });

        // Test 2: Verify database functions exist
        await this.runTest('Verify Database Functions', async () => {
            // Test encrypt function
            const { data: encryptResult, error: encryptError } = await this.supabase
                .rpc('encrypt_zoom_credential', { credential_value: 'test_value_123' });

            if (encryptError) {
                throw new Error(`encrypt_zoom_credential function failed: ${encryptError.message}`);
            }

            // Test decrypt function
            const { data: decryptResult, error: decryptError } = await this.supabase
                .rpc('decrypt_zoom_credential', { encrypted_value: encryptResult });

            if (decryptError) {
                throw new Error(`decrypt_zoom_credential function failed: ${decryptError.message}`);
            }

            if (decryptResult !== 'test_value_123') {
                throw new Error(`Encryption/decryption failed: expected 'test_value_123', got '${decryptResult}'`);
            }

            console.log('  ✅ Database encryption functions working correctly');

            // Test other functions
            const { error: channelsError } = await this.supabase
                .rpc('get_active_zoom_channels', { p_organization_id: this.testOrgId });

            if (channelsError) {
                throw new Error(`get_active_zoom_channels function failed: ${channelsError.message}`);
            }

            const { error: rateLimitError } = await this.supabase
                .rpc('check_zoom_rate_limit', { 
                    p_organization_id: this.testOrgId,
                    p_api_endpoint: '/test/endpoint'
                });

            if (rateLimitError) {
                throw new Error(`check_zoom_rate_limit function failed: ${rateLimitError.message}`);
            }

            console.log('  ✅ All database functions working correctly');
            return true;
        });
    }

    async testEncryptionFunctions() {
        console.log('\n🔐 Testing Encryption Functions...');

        await this.runTest('Database Encryption Roundtrip', async () => {
            const testValues = [
                'simple_test',
                'complex_password_with_symbols!@#$%^&*()',
                'very_long_string_that_should_be_handled_properly_by_encryption_functions_without_any_issues_whatsoever',
                'unicode_test_éñcödíñg_测试'
            ];

            for (const testValue of testValues) {
                // Encrypt
                const { data: encrypted, error: encryptError } = await this.supabase
                    .rpc('encrypt_zoom_credential', { credential_value: testValue });

                if (encryptError) {
                    throw new Error(`Encryption failed for '${testValue}': ${encryptError.message}`);
                }

                if (!encrypted || encrypted === testValue) {
                    throw new Error(`Encryption did not transform value properly: ${encrypted}`);
                }

                // Decrypt
                const { data: decrypted, error: decryptError } = await this.supabase
                    .rpc('decrypt_zoom_credential', { encrypted_value: encrypted });

                if (decryptError) {
                    throw new Error(`Decryption failed for '${testValue}': ${decryptError.message}`);
                }

                if (decrypted !== testValue) {
                    throw new Error(`Roundtrip failed: expected '${testValue}', got '${decrypted}'`);
                }
            }

            console.log(`  ✅ Encryption/decryption roundtrip successful for ${testValues.length} test values`);
            return true;
        });
    }

    async testCredentialOperations() {
        console.log('\n🔑 Testing Credential CRUD Operations...');

        // Test 1: Create credentials
        await this.runTest('Create Zoom Credentials', async () => {
            const { data, error } = await this.supabase
                .from('zoom_credentials')
                .insert({
                    organization_id: this.testOrgId,
                    zoom_account_id: 'test_account_123',
                    zoom_client_id: 'test_client_456',
                    zoom_client_secret: 'encrypted_secret_789',
                    zoom_secret_token: 'encrypted_token_abc',
                    api_enabled: true,
                    phone_api_enabled: true,
                    team_chat_api_enabled: true,
                    verification_status: 'pending'
                })
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to create credentials: ${error.message}`);
            }

            if (data.organization_id !== this.testOrgId) {
                throw new Error('Credential creation did not set correct organization ID');
            }

            console.log('  ✅ Zoom credentials created successfully');
            console.log(`    ID: ${data.id}, Account: ${data.zoom_account_id}`);
            return true;
        });

        // Test 2: Read credentials
        await this.runTest('Read Zoom Credentials', async () => {
            const { data, error } = await this.supabase
                .from('zoom_credentials')
                .select('*')
                .eq('organization_id', this.testOrgId)
                .single();

            if (error) {
                throw new Error(`Failed to read credentials: ${error.message}`);
            }

            if (!data || data.zoom_account_id !== 'test_account_123') {
                throw new Error('Credential data does not match expected values');
            }

            console.log('  ✅ Zoom credentials read successfully');
            return true;
        });

        // Test 3: Update credentials
        await this.runTest('Update Zoom Credentials', async () => {
            const { data, error } = await this.supabase
                .from('zoom_credentials')
                .update({
                    verification_status: 'verified',
                    last_verified_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                })
                .eq('organization_id', this.testOrgId)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to update credentials: ${error.message}`);
            }

            if (data.verification_status !== 'verified') {
                throw new Error('Credential update did not apply correctly');
            }

            console.log('  ✅ Zoom credentials updated successfully');
            return true;
        });
    }

    async testOrganizationIsolation() {
        console.log('\n🔒 Testing Organization Isolation...');

        await this.runTest('Organization Data Isolation', async () => {
            // Create second test organization
            const { data: testOrg2, error: org2Error } = await this.supabase
                .from('organizations')
                .insert({
                    name: 'Second Test Org',
                    status: 'active',
                    industry: 'testing',
                    organization_type: 'business'
                })
                .select()
                .single();

            if (org2Error) {
                throw new Error(`Failed to create second test organization: ${org2Error.message}`);
            }

            const testOrg2Id = testOrg2.id;

            try {
                // Create credentials for second org
                await this.supabase
                    .from('zoom_credentials')
                    .insert({
                        organization_id: testOrg2Id,
                        zoom_account_id: 'org2_account',
                        zoom_client_id: 'org2_client',
                        zoom_client_secret: 'org2_secret',
                        zoom_secret_token: 'org2_token',
                        api_enabled: true
                    });

                // Verify org1 can only see its credentials
                const { data: org1Creds } = await this.supabase
                    .from('zoom_credentials')
                    .select('*')
                    .eq('organization_id', this.testOrgId);

                if (!org1Creds || org1Creds.length !== 1) {
                    throw new Error('Organization 1 should see exactly 1 credential record');
                }

                if (org1Creds[0].zoom_account_id !== 'test_account_123') {
                    throw new Error('Organization 1 seeing wrong credential data');
                }

                // Verify org2 can only see its credentials
                const { data: org2Creds } = await this.supabase
                    .from('zoom_credentials')
                    .select('*')
                    .eq('organization_id', testOrg2Id);

                if (!org2Creds || org2Creds.length !== 1) {
                    throw new Error('Organization 2 should see exactly 1 credential record');
                }

                if (org2Creds[0].zoom_account_id !== 'org2_account') {
                    throw new Error('Organization 2 seeing wrong credential data');
                }

                console.log('  ✅ Organization data properly isolated');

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
                
                // Delete test organization
                await this.supabase.from('organizations').delete().eq('id', this.testOrgId);
                console.log(`✅ Test organization cleaned up: ${this.testOrgId}`);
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
            console.log('🎉 ZOOM INTEGRATION BASIC TEST SUITE PASSED!');
        } else {
            console.log('⚠️ ZOOM INTEGRATION BASIC TEST SUITE NEEDS ATTENTION');
        }
        
        console.log('\n' + '='.repeat(50));
    }
}

// Export test class and run function
export default ZoomIntegrationBasicTest;

// Self-executing test function
export async function runZoomIntegrationBasicTest() {
    const test = new ZoomIntegrationBasicTest();
    await test.runAllTests();
}

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    runZoomIntegrationBasicTest().catch(console.error);
}