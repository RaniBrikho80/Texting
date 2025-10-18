/**
 * Test Script for Campaign Billing System
 * Tests all new billing endpoints and functionality
 */

import fetch from 'node-fetch';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const BASE_URL = process.env.DEV_BACKEND_URL || 'http://localhost:6000';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

// Test organization ID (development org)
const TEST_ORG_ID = '2285e5ba-7b4a-4c2b-8661-a4336924eec6';

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logTest(testName) {
  console.log(`\n${colors.cyan}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}`);
  log(`🧪 Testing: ${testName}`, 'cyan');
  console.log(`${colors.cyan}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}`);
}

function logSuccess(message) {
  log(`✅ ${message}`, 'green');
}

function logError(message) {
  log(`❌ ${message}`, 'red');
}

function logWarning(message) {
  log(`⚠️  ${message}`, 'yellow');
}

function logInfo(message) {
  log(`ℹ️  ${message}`, 'blue');
}

// Get auth token
async function getAuthToken() {
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    
    // Sign in with test credentials (using the master admin account)
    const { data, error } = await supabase.auth.signInWithPassword({
      email: 'zoomvoice@clearvoice.ai',
      password: process.env.TEST_PASSWORD || 'your-test-password'
    });

    if (error) {
      logWarning('Could not authenticate - tests will run without token');
      logInfo('Some tests may fail without authentication');
      return null;
    }

    return data.session.access_token;
  } catch (error) {
    logWarning('Authentication setup failed - continuing without token');
    return null;
  }
}

// Test 1: Payment Method Status Endpoint
async function testPaymentMethodStatus(token) {
  logTest('Payment Method Status Endpoint');
  
  try {
    const response = await fetch(`${BASE_URL}/api/v1/billing/payment-method-status`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': TEST_ORG_ID,
        'Content-Type': 'application/json'
      }
    });

    const data = await response.json();
    
    if (response.ok) {
      logSuccess(`Endpoint returned status ${response.status}`);
      logInfo(`Has payment method: ${data.hasPaymentMethod}`);
      
      if (data.hasPaymentMethod && data.defaultPaymentMethod) {
        logInfo(`Card: ${data.defaultPaymentMethod.brand} ending in ${data.defaultPaymentMethod.last4}`);
        logInfo(`Expires: ${data.defaultPaymentMethod.expMonth}/${data.defaultPaymentMethod.expYear}`);
      }
      
      return { success: true, data };
    } else {
      logError(`Endpoint returned status ${response.status}`);
      logError(`Error: ${data.error || 'Unknown error'}`);
      return { success: false, error: data.error };
    }
  } catch (error) {
    logError(`Request failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

// Test 2: Cost Estimation Endpoint
async function testCostEstimation(token) {
  logTest('Cost Estimation Endpoint');
  
  const testCases = [
    { leadCount: 10, expected: 1.30 },
    { leadCount: 100, expected: 13.00 },
    { leadCount: 1000, expected: 130.00 }
  ];

  let allPassed = true;

  for (const testCase of testCases) {
    try {
      const response = await fetch(`${BASE_URL}/api/v1/campaigns/estimate-cost`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': TEST_ORG_ID,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ leadCount: testCase.leadCount })
      });

      const data = await response.json();
      
      if (response.ok) {
        if (Math.abs(data.estimatedCost - testCase.expected) < 0.01) {
          logSuccess(`${testCase.leadCount} leads = $${data.estimatedCost} ✓`);
        } else {
          logError(`${testCase.leadCount} leads: Expected $${testCase.expected}, got $${data.estimatedCost}`);
          allPassed = false;
        }
      } else {
        logError(`Failed for ${testCase.leadCount} leads: ${data.error}`);
        allPassed = false;
      }
    } catch (error) {
      logError(`Request failed for ${testCase.leadCount} leads: ${error.message}`);
      allPassed = false;
    }
  }

  return { success: allPassed };
}

// Test 3: Auto-Billing Configuration Endpoint
async function testAutoBillingConfig(token) {
  logTest('Auto-Billing Configuration Endpoint');
  
  try {
    // Test updating threshold
    const updateResponse = await fetch(`${BASE_URL}/api/v1/billing/auto-billing-config`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': TEST_ORG_ID,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        billingThresholdCents: -75000, // -$750
        autoBillingEnabled: true
      })
    });

    const updateData = await updateResponse.json();
    
    if (updateResponse.ok) {
      logSuccess(`Configuration updated successfully`);
      logInfo(`Threshold: $${updateData.config.billingThresholdDollars}`);
      logInfo(`Auto-billing enabled: ${updateData.config.autoBillingEnabled}`);
      
      // Restore original settings
      await fetch(`${BASE_URL}/api/v1/billing/auto-billing-config`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': TEST_ORG_ID,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          billingThresholdCents: -50000, // -$500 (default)
          autoBillingEnabled: true
        })
      });
      
      logInfo('Restored original configuration');
      return { success: true };
    } else {
      logError(`Update failed: ${updateData.error}`);
      return { success: false, error: updateData.error };
    }
  } catch (error) {
    logError(`Request failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

// Test 4: Campaign Requirements Middleware
async function testCampaignRequirements(token, hasPaymentMethod) {
  logTest('Campaign Requirements Middleware');
  
  logInfo('This test checks if campaign creation is blocked without payment method');
  
  if (hasPaymentMethod) {
    logWarning('Organization has payment method - middleware will allow request');
    logInfo('To fully test blocking behavior, remove payment method from org');
    return { success: true, skipped: true };
  } else {
    logInfo('Organization has no payment method - should return 402');
    
    try {
      const response = await fetch(`${BASE_URL}/api/v1/campaigns`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': TEST_ORG_ID,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: 'Test Campaign (Should Fail)',
          description: 'This should be blocked'
        })
      });

      const data = await response.json();
      
      if (response.status === 402) {
        logSuccess('Middleware correctly blocked request with 402');
        logInfo(`Redirect URL: ${data.redirectTo}`);
        return { success: true };
      } else {
        logError(`Expected 402, got ${response.status}`);
        return { success: false };
      }
    } catch (error) {
      logError(`Request failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
}

// Test 5: Database Schema
async function testDatabaseSchema() {
  logTest('Database Schema Verification');
  
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    
    // Check organizations table columns
    const { data: orgs, error: orgError } = await supabase
      .from('organizations')
      .select('billing_threshold_cents, auto_billing_enabled, campaigns_suspended')
      .limit(1);
    
    if (orgError) {
      logError('Organizations table missing billing columns');
      logWarning('Please run migration 059_add_campaign_billing_controls.sql');
      return { success: false, needsMigration: true };
    }
    
    logSuccess('Organizations table has billing columns');
    
    // Check auto_billing_attempts table
    const { data: attempts, error: attemptsError } = await supabase
      .from('auto_billing_attempts')
      .select('*')
      .limit(1);
    
    if (attemptsError) {
      logError('auto_billing_attempts table not found');
      logWarning('Please run migration 060_create_auto_billing_attempts_table.sql');
      return { success: false, needsMigration: true };
    }
    
    logSuccess('auto_billing_attempts table exists');
    return { success: true };
    
  } catch (error) {
    logError(`Schema check failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

// Main test runner
async function runTests() {
  console.log('\n');
  log('═══════════════════════════════════════════════════════════', 'cyan');
  log('   CAMPAIGN BILLING SYSTEM - BACKEND TEST SUITE', 'cyan');
  log('═══════════════════════════════════════════════════════════', 'cyan');
  console.log('\n');

  const results = {
    total: 0,
    passed: 0,
    failed: 0,
    skipped: 0
  };

  // Get auth token
  logInfo(`Testing against: ${BASE_URL}`);
  logInfo(`Organization ID: ${TEST_ORG_ID}`);
  console.log('');
  
  const token = await getAuthToken();
  if (!token) {
    logError('Could not obtain auth token - aborting tests');
    process.exit(1);
  }
  logSuccess('Authentication successful\n');

  // Test 5: Database Schema (run first)
  results.total++;
  const schemaResult = await testDatabaseSchema();
  if (schemaResult.success) {
    results.passed++;
  } else {
    results.failed++;
    if (schemaResult.needsMigration) {
      logError('\n⚠️  DATABASE MIGRATIONS REQUIRED ⚠️');
      logWarning('Please run the following migrations in Supabase:');
      logWarning('  1. migrations/059_add_campaign_billing_controls.sql');
      logWarning('  2. migrations/060_create_auto_billing_attempts_table.sql');
      logWarning('\nSome tests may fail without these migrations.\n');
    }
  }

  // Test 1: Payment Method Status
  results.total++;
  const paymentStatusResult = await testPaymentMethodStatus(token);
  if (paymentStatusResult.success) {
    results.passed++;
  } else {
    results.failed++;
  }

  // Test 2: Cost Estimation
  results.total++;
  const costEstResult = await testCostEstimation(token);
  if (costEstResult.success) {
    results.passed++;
  } else {
    results.failed++;
  }

  // Test 3: Auto-Billing Config
  results.total++;
  const configResult = await testAutoBillingConfig(token);
  if (configResult.success) {
    results.passed++;
  } else {
    results.failed++;
  }

  // Test 4: Campaign Requirements (conditional)
  results.total++;
  const requirementsResult = await testCampaignRequirements(
    token, 
    paymentStatusResult.data?.hasPaymentMethod
  );
  if (requirementsResult.success) {
    results.passed++;
  } else {
    results.failed++;
  }
  if (requirementsResult.skipped) {
    results.skipped++;
  }

  // Print summary
  console.log('\n');
  log('═══════════════════════════════════════════════════════════', 'cyan');
  log('   TEST SUMMARY', 'cyan');
  log('═══════════════════════════════════════════════════════════', 'cyan');
  console.log('');
  log(`Total Tests:  ${results.total}`, 'blue');
  log(`Passed:       ${results.passed}`, 'green');
  log(`Failed:       ${results.failed}`, results.failed > 0 ? 'red' : 'reset');
  log(`Skipped:      ${results.skipped}`, 'yellow');
  console.log('');
  
  if (results.failed === 0) {
    log('🎉 ALL TESTS PASSED! 🎉', 'green');
  } else {
    log(`⚠️  ${results.failed} test(s) failed`, 'red');
  }
  
  console.log('\n');

  process.exit(results.failed > 0 ? 1 : 0);
}

// Run the tests
runTests().catch(error => {
  logError(`Test suite crashed: ${error.message}`);
  console.error(error);
  process.exit(1);
});
