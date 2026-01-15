#!/usr/bin/env node
/**
 * Stripe to Subscription Plans Sync Script
 * 
 * Fetches products and prices from Stripe and generates SQL to:
 * 1. Add billing_cycle column to subscription_plans
 * 2. Update existing monthly plans with live Stripe price IDs
 * 3. Insert new annual plans
 * 
 * Usage: 
 *   node scripts/sync-stripe-plans.js           # Uses STRIPE_SECRET_KEY from env
 *   node scripts/sync-stripe-plans.js --dry-run # Just show the SQL without executing
 */

import Stripe from 'stripe';
import dotenv from 'dotenv';
dotenv.config();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const SERVICE_TYPE_MAP = {
    'AI Receptionist': 'receptionist',
    'Custom Agents': 'inbound',
    'Outbound Campaigns': 'outbound'
};

const TIER_MAP = {
    'Starter': 'starter',
    'Basic': 'basic',
    'Professional': 'pro',
    'Pro': 'pro'
};

const CALLS_INCLUDED = {
    receptionist: { starter: 50, basic: 200, pro: 600 },
    inbound: { starter: 50, basic: 200, pro: 600 },
    outbound: { starter: 100, basic: 500, pro: 2000 }
};

async function fetchStripeProducts() {
    console.log('🔍 Fetching products from Stripe...\n');
    
    const products = await stripe.products.list({ active: true, limit: 100 });
    const prices = await stripe.prices.list({ active: true, limit: 100, expand: ['data.product'] });
    
    console.log(`Found ${products.data.length} products and ${prices.data.length} prices\n`);
    
    const plans = [];
    
    for (const price of prices.data) {
        const product = typeof price.product === 'string' 
            ? products.data.find(p => p.id === price.product)
            : price.product;
        
        if (!product) continue;
        
        const productName = product.name;
        
        let serviceType = null;
        let planTier = null;
        let billingCycle = 'monthly';
        
        for (const [key, value] of Object.entries(SERVICE_TYPE_MAP)) {
            if (productName.includes(key)) {
                serviceType = value;
                break;
            }
        }
        
        for (const [key, value] of Object.entries(TIER_MAP)) {
            if (productName.includes(key)) {
                planTier = value;
                break;
            }
        }
        
        if (productName.toLowerCase().includes('annual')) {
            billingCycle = 'annual';
        }
        
        if (!serviceType || !planTier) {
            console.log(`⚠️  Skipping "${productName}" - couldn't parse service type or tier`);
            continue;
        }
        
        const priceCents = price.unit_amount;
        const callsIncluded = CALLS_INCLUDED[serviceType]?.[planTier] || 0;
        
        plans.push({
            productName,
            productId: product.id,
            priceId: price.id,
            serviceType,
            planTier,
            billingCycle,
            priceCents,
            callsIncluded,
            interval: price.recurring?.interval || 'month'
        });
    }
    
    plans.sort((a, b) => {
        if (a.serviceType !== b.serviceType) return a.serviceType.localeCompare(b.serviceType);
        if (a.planTier !== b.planTier) return a.planTier.localeCompare(b.planTier);
        return a.billingCycle.localeCompare(b.billingCycle);
    });
    
    return plans;
}

function generateSQL(plans) {
    let sql = `-- ============================================================
-- Stripe Plans Sync Migration
-- Generated: ${new Date().toISOString()}
-- ============================================================

-- Step 1: Add billing_cycle column if not exists
ALTER TABLE subscription_plans 
ADD COLUMN IF NOT EXISTS billing_cycle TEXT DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual'));

-- Step 2: Set existing plans to monthly
UPDATE subscription_plans SET billing_cycle = 'monthly' WHERE billing_cycle IS NULL;

-- Step 3: Add unique constraint (if not exists)
-- Note: Run this separately if it fails due to existing constraint
-- ALTER TABLE subscription_plans ADD CONSTRAINT unique_plan_type_tier_cycle UNIQUE (service_type, plan_tier, billing_cycle);

-- Step 4: Update/Insert plans from Stripe Live
`;

    const monthlyPlans = plans.filter(p => p.billingCycle === 'monthly');
    const annualPlans = plans.filter(p => p.billingCycle === 'annual');
    
    sql += `\n-- === UPDATE EXISTING MONTHLY PLANS WITH LIVE STRIPE PRICE IDs ===\n`;
    for (const plan of monthlyPlans) {
        sql += `UPDATE subscription_plans 
SET stripe_price_id = '${plan.priceId}',
    monthly_price_cents = ${plan.priceCents},
    monthly_calls_included = ${plan.callsIncluded},
    name = '${plan.productName.replace(/'/g, "''")}',
    is_active = ${plan.serviceType === 'inbound' ? 'false' : 'true'}
WHERE service_type = '${plan.serviceType}' 
  AND plan_tier = '${plan.planTier}' 
  AND (billing_cycle = 'monthly' OR billing_cycle IS NULL);

`;
    }
    
    sql += `\n-- === INSERT ANNUAL PLANS ===\n`;
    for (const plan of annualPlans) {
        const monthlyEquiv = monthlyPlans.find(p => p.serviceType === plan.serviceType && p.planTier === plan.planTier);
        const monthlyPriceCents = monthlyEquiv ? monthlyEquiv.priceCents : Math.round(plan.priceCents / 10);
        
        sql += `INSERT INTO subscription_plans (
    service_type, plan_tier, billing_cycle, name, description,
    monthly_price_cents, monthly_calls_included, stripe_price_id, is_active, metadata
) VALUES (
    '${plan.serviceType}',
    '${plan.planTier}',
    'annual',
    '${plan.productName.replace(/'/g, "''")}',
    'Annual subscription - save 2 months',
    ${monthlyPriceCents},
    ${plan.callsIncluded},
    '${plan.priceId}',
    ${plan.serviceType === 'inbound' ? 'false' : 'true'},
    '{"annual_price_cents": ${plan.priceCents}, "billing_interval": "year"}'::jsonb
)
ON CONFLICT (service_type, plan_tier, billing_cycle) DO UPDATE SET
    stripe_price_id = EXCLUDED.stripe_price_id,
    name = EXCLUDED.name,
    metadata = EXCLUDED.metadata;

`;
    }
    
    sql += `
-- === VERIFY RESULTS ===
-- Run this query to verify the sync:
-- SELECT service_type, plan_tier, billing_cycle, name, monthly_price_cents, stripe_price_id, is_active 
-- FROM subscription_plans 
-- ORDER BY service_type, plan_tier, billing_cycle;
`;
    
    return sql;
}

async function main() {
    console.log('============================================================');
    console.log('🔄 STRIPE TO SUBSCRIPTION PLANS SYNC');
    console.log('============================================================\n');
    
    const isLiveKey = process.env.STRIPE_SECRET_KEY?.startsWith('sk_live');
    console.log(`🔑 Stripe Mode: ${isLiveKey ? '🟢 LIVE' : '🟡 TEST'}\n`);
    
    if (!isLiveKey) {
        console.log('⚠️  WARNING: Using TEST mode Stripe key. Switch to LIVE key for production.\n');
    }
    
    try {
        const plans = await fetchStripeProducts();
        
        console.log('\n📋 Parsed Plans:');
        console.log('─'.repeat(80));
        console.log('Service Type     | Tier     | Cycle   | Price      | Calls | Stripe Price ID');
        console.log('─'.repeat(80));
        
        for (const plan of plans) {
            const price = plan.billingCycle === 'annual' 
                ? `$${(plan.priceCents / 100).toFixed(2)}/yr`
                : `$${(plan.priceCents / 100).toFixed(2)}/mo`;
            console.log(
                `${plan.serviceType.padEnd(16)} | ${plan.planTier.padEnd(8)} | ${plan.billingCycle.padEnd(7)} | ${price.padEnd(10)} | ${String(plan.callsIncluded).padEnd(5)} | ${plan.priceId}`
            );
        }
        
        console.log('\n');
        
        const sql = generateSQL(plans);
        
        console.log('============================================================');
        console.log('📝 GENERATED SQL MIGRATION');
        console.log('============================================================\n');
        console.log(sql);
        
        console.log('\n============================================================');
        console.log('📋 NEXT STEPS');
        console.log('============================================================');
        console.log('1. Copy the SQL above');
        console.log('2. Run it in Supabase SQL Editor');
        console.log('3. Verify with: SELECT * FROM subscription_plans ORDER BY service_type, plan_tier, billing_cycle;');
        console.log('');
        
    } catch (error) {
        console.error('❌ Error:', error.message);
        if (error.message.includes('Invalid API Key')) {
            console.log('\n💡 Tip: Make sure STRIPE_SECRET_KEY is set correctly in your environment');
        }
        process.exit(1);
    }
}

main();
