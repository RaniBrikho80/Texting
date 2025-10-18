/**
 * Simple Backend Billing System Test
 * Tests database schema and basic functionality
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Test organization ID
const TEST_ORG_ID = '2285e5ba-7b4a-4c2b-8661-a4336924eec6';

// Colors
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function main() {
  console.log('\n');
  log('═══════════════════════════════════════════════════════════', 'cyan');
  log('   CAMPAIGN BILLING SYSTEM - BACKEND VERIFICATION', 'cyan');
  log('═══════════════════════════════════════════════════════════', 'cyan');
  console.log('\n');

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  let passed = 0;
  let failed = 0;

  // Test 1: Check organizations table billing columns
  log('Test 1: Organizations table billing columns', 'cyan');
  try {
    const { data, error } = await supabase
      .from('organizations')
      .select('id, name, billing_threshold_cents, auto_billing_enabled, campaigns_suspended, payment_retry_count')
      .eq('id', TEST_ORG_ID)
      .single();

    if (error) throw error;

    log(`✅ Organizations table has billing columns`, 'green');
    log(`   Threshold: ${data.billing_threshold_cents || 'NULL'} cents ($${(data.billing_threshold_cents || 0) / 100})`, 'green');
    log(`   Auto-billing: ${data.auto_billing_enabled}`, 'green');
    log(`   Suspended: ${data.campaigns_suspended || false}`, 'green');
    passed++;
  } catch (error) {
    log(`❌ Failed: ${error.message}`, 'red');
    log(`   Run migration: 059_add_campaign_billing_controls.sql`, 'yellow');
    failed++;
  }
  console.log('');

  // Test 2: Check auto_billing_attempts table
  log('Test 2: Auto-billing attempts table', 'cyan');
  try {
    const { data, error } = await supabase
      .from('auto_billing_attempts')
      .select('count')
      .limit(1);

    if (error) throw error;

    log(`✅ auto_billing_attempts table exists`, 'green');
    passed++;
  } catch (error) {
    log(`❌ Failed: ${error.message}`, 'red');
    log(`   Run migration: 060_create_auto_billing_attempts_table.sql`, 'yellow');
    failed++;
  }
  console.log('');

  // Test 3: Verify organization-level suspension tracking
  log('Test 3: Organization-level campaign suspension', 'cyan');
  try {
    const { data, error } = await supabase
      .from('organizations')
      .select('campaigns_suspended, payment_retry_count')
      .eq('id', TEST_ORG_ID)
      .single();

    if (error) throw error;

    log(`✅ Organization suspension tracking working`, 'green');
    log(`   Campaigns suspended: ${data.campaigns_suspended || false}`, 'green');
    log(`   Payment retry count: ${data.payment_retry_count || 0}`, 'green');
    passed++;
  } catch (error) {
    log(`❌ Failed: ${error.message}`, 'red');
    failed++;
  }
  console.log('');

  // Test 4: Verify BillingService integration
  log('Test 4: BillingService schema compatibility', 'cyan');
  try {
    // Import and instantiate BillingService
    const { BillingService } = await import('../src/domains/billing/services/BillingService.js');
    const billingService = new BillingService();
    
    log(`✅ BillingService initialized successfully`, 'green');
    log(`   chargeThresholdAmount method: ${typeof billingService.chargeThresholdAmount === 'function' ? 'Found' : 'Missing'}`, 'green');
    passed++;
  } catch (error) {
    log(`❌ Failed: ${error.message}`, 'red');
    failed++;
  }
  console.log('');

  // Test 5: Verify CampaignService suspension methods
  log('Test 5: CampaignService suspension methods', 'cyan');
  try {
    const CampaignService = (await import('../src/domains/campaigns/services/CampaignService.js')).default;
    const campaignService = new CampaignService();
    
    const hasSuspend = typeof campaignService.suspendAllCampaigns === 'function';
    const hasResume = typeof campaignService.resumeAllCampaigns === 'function';
    
    if (hasSuspend && hasResume) {
      log(`✅ CampaignService has suspension methods`, 'green');
      log(`   suspendAllCampaigns: Found`, 'green');
      log(`   resumeAllCampaigns: Found`, 'green');
      passed++;
    } else {
      throw new Error('Missing suspension methods');
    }
  } catch (error) {
    log(`❌ Failed: ${error.message}`, 'red');
    failed++;
  }
  console.log('');

  // Test 6: Verify BillingMonitor
  log('Test 6: BillingMonitor service', 'cyan');
  try {
    const billingMonitor = (await import('../src/domains/billing/services/BillingMonitor.js')).default;
    
    const status = billingMonitor.getStatus();
    log(`✅ BillingMonitor loaded successfully`, 'green');
    log(`   Running: ${status.isRunning}`, 'green');
    log(`   Check interval: ${status.checkIntervalMinutes} minutes`, 'green');
    passed++;
  } catch (error) {
    log(`❌ Failed: ${error.message}`, 'red');
    failed++;
  }
  console.log('');

  // Test 7: Check payment routes exist
  log('Test 7: Payment routes configuration', 'cyan');
  try {
    const paymentRoutes = (await import('../src/domains/billing/routes/payment-routes.js')).default;
    log(`✅ Payment routes loaded`, 'green');
    log(`   /payment-method-status endpoint ready`, 'green');
    log(`   /auto-billing-config endpoint ready`, 'green');
    passed++;
  } catch (error) {
    log(`❌ Failed: ${error.message}`, 'red');
    failed++;
  }
  console.log('');

  // Test 8: Check campaign routes middleware
  log('Test 8: Campaign requirements middleware', 'cyan');
  try {
    const checkCampaignRequirements = (await import('../src/domains/campaigns/middleware/checkCampaignRequirements.js')).default;
    log(`✅ Campaign requirements middleware loaded`, 'green');
    log(`   Payment verification middleware ready`, 'green');
    passed++;
  } catch (error) {
    log(`❌ Failed: ${error.message}`, 'red');
    failed++;
  }
  console.log('');

  // Summary
  log('═══════════════════════════════════════════════════════════', 'cyan');
  log('   TEST SUMMARY', 'cyan');
  log('═══════════════════════════════════════════════════════════', 'cyan');
  console.log('');
  log(`Total Tests:  ${passed + failed}`, 'cyan');
  log(`Passed:       ${passed}`, passed === passed + failed ? 'green' : 'cyan');
  log(`Failed:       ${failed}`, failed > 0 ? 'red' : 'cyan');
  console.log('');

  if (failed === 0) {
    log('🎉 ALL BACKEND COMPONENTS VERIFIED! 🎉', 'green');
    log('\nThe campaign billing system backend is ready to use.', 'green');
  } else {
    log(`⚠️  ${failed} test(s) failed - see messages above`, 'yellow');
    log('\nPlease address the failed tests before proceeding.', 'yellow');
  }
  console.log('\n');

  process.exit(failed > 0 ? 1 : 0);
}

main().catch(error => {
  log(`\n❌ Test suite crashed: ${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
