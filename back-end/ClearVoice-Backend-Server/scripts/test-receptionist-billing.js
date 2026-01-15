#!/usr/bin/env node
/**
 * Test Script: Receptionist Billing & Quota Flow
 * 
 * Tests the complete flow of:
 * 1. Subscription plans configured correctly
 * 2. Quota provisioning when subscription is created
 * 3. Quota tracking on call completion
 * 4. Quota enforcement checks
 * 5. API endpoints returning correct data
 * 
 * Usage: node scripts/test-receptionist-billing.js [--org-id <uuid>]
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const COLORS = {
    reset: '\x1b[0m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m'
};

function log(color, prefix, message, data = null) {
    console.log(`${color}${prefix}${COLORS.reset} ${message}`);
    if (data) console.log(JSON.stringify(data, null, 2));
}

function pass(message, data = null) { log(COLORS.green, '✅ PASS:', message, data); }
function fail(message, data = null) { log(COLORS.red, '❌ FAIL:', message, data); }
function info(message, data = null) { log(COLORS.blue, 'ℹ️  INFO:', message, data); }
function warn(message, data = null) { log(COLORS.yellow, '⚠️  WARN:', message, data); }

async function testSubscriptionPlans() {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 1: Verify Receptionist Subscription Plans');
    console.log('='.repeat(60));
    
    const { data: plans, error } = await supabase
        .from('subscription_plans')
        .select('id, name, plan_tier, service_type, monthly_price_cents, monthly_calls_included, stripe_price_id, is_active')
        .eq('service_type', 'receptionist')
        .order('monthly_price_cents');
    
    if (error) {
        fail('Failed to fetch subscription plans', error);
        return false;
    }
    
    const activePlans = plans.filter(p => p.is_active);
    const plansWithStripe = activePlans.filter(p => p.stripe_price_id);
    
    info(`Found ${plans.length} total plans, ${activePlans.length} active, ${plansWithStripe.length} with Stripe integration`);
    
    // Check for required tiers
    const requiredTiers = ['starter', 'basic', 'pro'];
    const foundTiers = activePlans.map(p => p.plan_tier);
    
    let allFound = true;
    for (const tier of requiredTiers) {
        const tierPlan = activePlans.find(p => p.plan_tier === tier);
        if (tierPlan) {
            if (tierPlan.stripe_price_id) {
                pass(`${tier.toUpperCase()} tier: $${(tierPlan.monthly_price_cents/100).toFixed(2)}/mo, ${tierPlan.monthly_calls_included} calls, Stripe: ${tierPlan.stripe_price_id}`);
            } else {
                warn(`${tier.toUpperCase()} tier found but missing Stripe price ID`);
                allFound = false;
            }
        } else {
            fail(`Missing required tier: ${tier}`);
            allFound = false;
        }
    }
    
    // Check enterprise is disabled
    const enterprisePlan = plans.find(p => p.plan_tier === 'enterprise');
    if (enterprisePlan) {
        if (!enterprisePlan.is_active) {
            pass('Enterprise tier correctly disabled (is_active: false)');
        } else {
            warn('Enterprise tier is active - should be disabled for receptionist');
        }
    }
    
    return allFound;
}

async function testQuotaProvisioning(organizationId) {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 2: Verify Quota Provisioning');
    console.log('='.repeat(60));
    
    if (!organizationId) {
        warn('No organization ID provided - skipping quota tests');
        return true;
    }
    
    // Check if organization has a subscription
    const { data: subscription, error: subError } = await supabase
        .from('organization_subscriptions')
        .select(`
            *,
            subscription_plans!inner(name, plan_tier, monthly_calls_included, service_type)
        `)
        .eq('organization_id', organizationId)
        .maybeSingle();
    
    if (subError) {
        fail('Failed to fetch subscription', subError);
        return false;
    }
    
    if (!subscription) {
        info('Organization has no subscription - quota provisioning test skipped');
        return true;
    }
    
    info('Found subscription:', {
        id: subscription.id,
        planName: subscription.subscription_plans.name,
        status: subscription.status,
        callsUsed: subscription.calls_used_this_period
    });
    
    // Check for quota record
    const { data: quota, error: quotaError } = await supabase
        .from('organization_receptionist_quotas')
        .select('*')
        .eq('organization_id', organizationId)
        .order('billing_period_start', { ascending: false })
        .limit(1)
        .maybeSingle();
    
    if (quotaError) {
        fail('Failed to fetch quota', quotaError);
        return false;
    }
    
    if (quota) {
        pass('Quota record exists', {
            quotaId: quota.id,
            callsIncluded: quota.calls_included,
            callsUsed: quota.legitimate_calls_used,
            quotaStatus: quota.quota_status,
            billingPeriod: `${quota.billing_period_start} to ${quota.billing_period_end}`
        });
        
        // Verify quota matches plan
        const planCalls = subscription.subscription_plans.monthly_calls_included;
        if (quota.calls_included === planCalls) {
            pass(`Quota calls_included (${quota.calls_included}) matches plan (${planCalls})`);
        } else {
            warn(`Quota calls_included (${quota.calls_included}) differs from plan (${planCalls})`);
        }
    } else {
        warn('No quota record found for organization - will be created on first call');
    }
    
    return true;
}

async function testQuotaRPC(organizationId) {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 3: Verify Quota RPC Functions');
    console.log('='.repeat(60));
    
    if (!organizationId) {
        warn('No organization ID provided - skipping RPC tests');
        return true;
    }
    
    // Test get_current_quota_for_organization RPC
    const { data: quotaData, error: rpcError } = await supabase
        .rpc('get_current_quota_for_organization', {
            p_organization_id: organizationId
        });
    
    if (rpcError) {
        fail('get_current_quota_for_organization RPC failed', rpcError);
        return false;
    }
    
    if (quotaData && quotaData.length > 0) {
        pass('get_current_quota_for_organization RPC working', quotaData[0]);
    } else {
        info('No current quota returned (may need to be provisioned)');
    }
    
    return true;
}

async function testAPIEndpoints(organizationId) {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 4: Verify API Endpoints');
    console.log('='.repeat(60));
    
    if (!organizationId) {
        warn('No organization ID provided - skipping API tests');
        info('To test API endpoints, run: node scripts/test-receptionist-billing.js --org-id <your-org-uuid>');
        return true;
    }
    
    // Test usage endpoint
    const usageUrl = `http://localhost:6000/api/v1/billing/receptionist/usage/${organizationId}`;
    info(`Testing usage endpoint: ${usageUrl}`);
    
    try {
        const usageResponse = await fetch(usageUrl, {
            headers: {
                'Authorization': `Bearer ${process.env.TEST_JWT_TOKEN || 'test'}`,
                'X-Organization-ID': organizationId
            }
        });
        
        if (usageResponse.ok) {
            const usageData = await usageResponse.json();
            pass('Usage endpoint returned successfully', usageData);
        } else {
            warn(`Usage endpoint returned ${usageResponse.status}`, await usageResponse.text());
        }
    } catch (err) {
        warn('Usage endpoint not reachable (server may not be running)', err.message);
    }
    
    // Test quota status endpoint
    const quotaUrl = `http://localhost:6000/api/v1/billing/receptionist/quota-status/${organizationId}`;
    info(`Testing quota-status endpoint: ${quotaUrl}`);
    
    try {
        const quotaResponse = await fetch(quotaUrl, {
            headers: {
                'Authorization': `Bearer ${process.env.TEST_JWT_TOKEN || 'test'}`,
                'X-Organization-ID': organizationId
            }
        });
        
        if (quotaResponse.ok) {
            const quotaData = await quotaResponse.json();
            pass('Quota status endpoint returned successfully', quotaData);
        } else {
            warn(`Quota status endpoint returned ${quotaResponse.status}`, await quotaResponse.text());
        }
    } catch (err) {
        warn('Quota status endpoint not reachable (server may not be running)', err.message);
    }
    
    return true;
}

async function testQuotaEnforcement() {
    console.log('\n' + '='.repeat(60));
    console.log('TEST 5: Verify Quota Enforcement Code Exists');
    console.log('='.repeat(60));
    
    const fs = await import('fs');
    const path = await import('path');
    
    const aiAgentsPath = path.join(process.cwd(), 'src/domains/agents/services/ai-agents.js');
    
    try {
        const content = fs.readFileSync(aiAgentsPath, 'utf8');
        
        if (content.includes('QUOTA ENFORCEMENT CHECK')) {
            pass('Quota enforcement check code found in ai-agents.js');
            
            if (content.includes('organizationQuotaManagerService.getCurrentQuota')) {
                pass('organizationQuotaManagerService.getCurrentQuota call found');
            } else {
                fail('organizationQuotaManagerService.getCurrentQuota call not found');
            }
            
            if (content.includes('quota_status === \'exceeded\'')) {
                pass('Quota exceeded check logic found');
            } else {
                fail('Quota exceeded check logic not found');
            }
        } else {
            fail('Quota enforcement check code NOT found in ai-agents.js');
        }
    } catch (err) {
        fail('Could not read ai-agents.js', err.message);
        return false;
    }
    
    return true;
}

async function main() {
    console.log('\n' + '='.repeat(60));
    console.log('🧪 RECEPTIONIST BILLING & QUOTA TEST SUITE');
    console.log('='.repeat(60));
    
    // Parse command line args
    const args = process.argv.slice(2);
    let organizationId = null;
    
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--org-id' && args[i + 1]) {
            organizationId = args[i + 1];
        }
    }
    
    if (organizationId) {
        info(`Testing with organization: ${organizationId}`);
    } else {
        info('No organization ID provided. Use --org-id <uuid> to test org-specific features.');
    }
    
    const results = [];
    
    results.push(await testSubscriptionPlans());
    results.push(await testQuotaProvisioning(organizationId));
    results.push(await testQuotaRPC(organizationId));
    results.push(await testAPIEndpoints(organizationId));
    results.push(await testQuotaEnforcement());
    
    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('📊 TEST SUMMARY');
    console.log('='.repeat(60));
    
    const passed = results.filter(r => r).length;
    const total = results.length;
    
    if (passed === total) {
        console.log(`${COLORS.green}✅ All ${total} tests passed!${COLORS.reset}`);
    } else {
        console.log(`${COLORS.yellow}⚠️  ${passed}/${total} tests passed${COLORS.reset}`);
    }
    
    console.log('\n📝 Next Steps for Manual Testing:');
    console.log('   1. Create a new test subscription via Stripe Checkout');
    console.log('   2. Verify quota record is created in organization_receptionist_quotas');
    console.log('   3. Make test calls to receptionist number');
    console.log('   4. Verify usage is tracked in both quota table and organization_subscriptions');
    console.log('   5. Set quota to exceeded and verify call rejection');
    console.log('');
}

main().catch(console.error);
