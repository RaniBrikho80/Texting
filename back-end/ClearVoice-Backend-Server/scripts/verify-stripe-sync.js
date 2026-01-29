#!/usr/bin/env node

/**
 * Stripe Subscription Sync Verification Script
 * 
 * Compares subscription data between Supabase and Stripe to identify discrepancies.
 * This script helps verify that webhook handling is working correctly.
 * 
 * Usage:
 *   node scripts/verify-stripe-sync.js
 *   node scripts/verify-stripe-sync.js --fix  (to attempt auto-fix of discrepancies)
 * 
 * Environment Requirements:
 *   - STRIPE_SECRET_KEY
 *   - SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY
 */

import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../.env') });

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
);

const FIX_MODE = process.argv.includes('--fix');

async function getSupabaseSubscriptions() {
    console.log('\n📊 Fetching subscriptions from Supabase...');
    
    const { data, error } = await supabase
        .from('organization_subscriptions')
        .select(`
            id,
            organization_id,
            stripe_subscription_id,
            stripe_customer_id,
            status,
            current_period_start,
            current_period_end,
            subscription_plan_id,
            updated_at
        `)
        .not('stripe_subscription_id', 'is', null);

    if (error) {
        console.error('Error fetching Supabase subscriptions:', error.message);
        return [];
    }

    console.log(`   Found ${data.length} subscriptions with Stripe IDs`);
    return data;
}

async function getStripeSubscription(subscriptionId) {
    try {
        return await stripe.subscriptions.retrieve(subscriptionId);
    } catch (error) {
        if (error.code === 'resource_missing') {
            return { deleted: true, id: subscriptionId };
        }
        throw error;
    }
}

async function compareSubscriptions(supabaseData) {
    console.log('\n🔍 Comparing with Stripe data...\n');
    
    const discrepancies = [];
    const matches = [];
    
    for (const sub of supabaseData) {
        const stripeSub = await getStripeSubscription(sub.stripe_subscription_id);
        
        const comparison = {
            subscriptionId: sub.id,
            organizationId: sub.organization_id,
            stripeId: sub.stripe_subscription_id,
            issues: []
        };

        if (stripeSub.deleted) {
            comparison.issues.push({
                field: 'existence',
                supabase: 'exists',
                stripe: 'DELETED in Stripe',
                severity: 'high'
            });
        } else {
            // Compare status
            if (sub.status !== stripeSub.status) {
                comparison.issues.push({
                    field: 'status',
                    supabase: sub.status,
                    stripe: stripeSub.status,
                    severity: 'high'
                });
            }

            // Compare period dates
            const stripePeriodStart = new Date(stripeSub.current_period_start * 1000).toISOString();
            const stripePeriodEnd = new Date(stripeSub.current_period_end * 1000).toISOString();
            
            const supabasePeriodStart = new Date(sub.current_period_start).toISOString();
            const supabasePeriodEnd = new Date(sub.current_period_end).toISOString();

            if (supabasePeriodStart !== stripePeriodStart) {
                comparison.issues.push({
                    field: 'current_period_start',
                    supabase: supabasePeriodStart,
                    stripe: stripePeriodStart,
                    severity: 'medium'
                });
            }

            if (supabasePeriodEnd !== stripePeriodEnd) {
                comparison.issues.push({
                    field: 'current_period_end',
                    supabase: supabasePeriodEnd,
                    stripe: stripePeriodEnd,
                    severity: 'medium'
                });
            }
        }

        if (comparison.issues.length > 0) {
            discrepancies.push(comparison);
        } else {
            matches.push(comparison);
        }
    }

    return { discrepancies, matches };
}

async function fixDiscrepancy(discrepancy) {
    console.log(`   🔧 Fixing subscription ${discrepancy.stripeId}...`);
    
    try {
        const stripeSub = await getStripeSubscription(discrepancy.stripeId);
        
        if (stripeSub.deleted) {
            // Mark as cancelled if deleted in Stripe
            await supabase
                .from('organization_subscriptions')
                .update({
                    status: 'cancelled',
                    updated_at: new Date().toISOString()
                })
                .eq('id', discrepancy.subscriptionId);
            console.log(`      ✅ Marked as cancelled (deleted in Stripe)`);
        } else {
            // Sync with Stripe data
            await supabase
                .from('organization_subscriptions')
                .update({
                    status: stripeSub.status,
                    current_period_start: new Date(stripeSub.current_period_start * 1000).toISOString(),
                    current_period_end: new Date(stripeSub.current_period_end * 1000).toISOString(),
                    updated_at: new Date().toISOString()
                })
                .eq('id', discrepancy.subscriptionId);
            console.log(`      ✅ Synced status: ${stripeSub.status}, period dates updated`);
        }
        return true;
    } catch (error) {
        console.log(`      ❌ Failed: ${error.message}`);
        return false;
    }
}

async function printReport(discrepancies, matches) {
    console.log('\n' + '='.repeat(70));
    console.log('                    STRIPE SYNC VERIFICATION REPORT');
    console.log('='.repeat(70));
    
    console.log(`\n✅ Matching subscriptions: ${matches.length}`);
    console.log(`❌ Discrepancies found: ${discrepancies.length}`);
    
    if (discrepancies.length > 0) {
        console.log('\n--- DISCREPANCIES ---\n');
        
        for (const d of discrepancies) {
            console.log(`📋 Subscription: ${d.stripeId}`);
            console.log(`   Organization: ${d.organizationId}`);
            console.log(`   Issues:`);
            for (const issue of d.issues) {
                const icon = issue.severity === 'high' ? '🔴' : '🟡';
                console.log(`   ${icon} ${issue.field}:`);
                console.log(`      Supabase: ${issue.supabase}`);
                console.log(`      Stripe:   ${issue.stripe}`);
            }
            console.log('');
        }
    }

    if (FIX_MODE && discrepancies.length > 0) {
        console.log('\n--- APPLYING FIXES ---\n');
        let fixed = 0;
        for (const d of discrepancies) {
            if (await fixDiscrepancy(d)) {
                fixed++;
            }
        }
        console.log(`\n✅ Fixed ${fixed}/${discrepancies.length} discrepancies`);
    } else if (discrepancies.length > 0) {
        console.log('\n💡 To automatically fix discrepancies, run:');
        console.log('   node scripts/verify-stripe-sync.js --fix');
    }

    console.log('\n' + '='.repeat(70));
}

async function checkWebhookConfiguration() {
    console.log('\n🔐 Checking webhook configuration...');
    
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (webhookSecret) {
        console.log('   ✅ STRIPE_WEBHOOK_SECRET is configured');
    } else {
        console.log('   ⚠️  STRIPE_WEBHOOK_SECRET is NOT configured');
        console.log('      Webhooks will not be verified and may fail');
    }

    // Check if webhook endpoint is reachable (just log the expected URL)
    const appUrl = process.env.APP_BASE_URL || 'http://localhost:6000';
    console.log(`   📌 Expected webhook URL: ${appUrl}/api/subscriptions/webhook`);
}

async function main() {
    console.log('╔══════════════════════════════════════════════════════════════════╗');
    console.log('║          STRIPE SUBSCRIPTION SYNC VERIFICATION                   ║');
    console.log('╚══════════════════════════════════════════════════════════════════╝');

    if (FIX_MODE) {
        console.log('\n⚠️  RUNNING IN FIX MODE - Will attempt to sync discrepancies');
    }

    await checkWebhookConfiguration();

    const supabaseData = await getSupabaseSubscriptions();
    
    if (supabaseData.length === 0) {
        console.log('\n⚠️  No subscriptions with Stripe IDs found in Supabase');
        return;
    }

    const { discrepancies, matches } = await compareSubscriptions(supabaseData);
    
    await printReport(discrepancies, matches);
}

main().catch(error => {
    console.error('\n❌ Script failed:', error.message);
    process.exit(1);
});
