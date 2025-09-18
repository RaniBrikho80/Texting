#!/usr/bin/env node

/**
 * Seed Subscription Data Script
 * 
 * This script populates the subscription system with initial data for testing
 * and ensures existing organizations have proper subscription assignments.
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function seedSubscriptionData() {
    try {
        console.log('🌱 Starting subscription data seeding...');
        
        // 1. Verify subscription plans exist
        console.log('📋 Checking subscription plans...');
        const { data: plansResult, error: plansError } = await supabase
            .from('subscription_plans')
            .select('*')
            .order('sort_order');
        
        if (plansError) {
            throw new Error(`Failed to fetch subscription plans: ${plansError.message}`);
        }
        
        if (plansResult.length === 0) {
            console.log('❌ No subscription plans found. Creating plans...');
            
            // Insert subscription plans if they don't exist
            const plansToInsert = [
                {
                    plan_code: 'ignite_2k',
                    name: 'IGNITE 2K',
                    description: 'Perfect for small businesses getting started with AI calling',
                    monthly_price: 479.00,
                    annual_price: 4886.00,
                    monthly_campaigns: 1,
                    monthly_leads: 2000,
                    inbound_minutes: 200,
                    local_numbers: 10,
                    sort_order: 1
                },
                {
                    plan_code: 'boost_5k',
                    name: 'BOOST 5K',
                    description: 'Ideal for growing businesses scaling their outreach',
                    monthly_price: 1199.00,
                    annual_price: 12230.00,
                    monthly_campaigns: 1,
                    monthly_leads: 5000,
                    inbound_minutes: 500,
                    local_numbers: 25,
                    sort_order: 2
                },
                {
                    plan_code: 'turbo_10k',
                    name: 'TURBO 10K',
                    description: 'Designed for established businesses with high-volume needs',
                    monthly_price: 2239.00,
                    annual_price: 22838.00,
                    monthly_campaigns: 1,
                    monthly_leads: 10000,
                    inbound_minutes: 1200,
                    local_numbers: 50,
                    sort_order: 3
                },
                {
                    plan_code: 'enterprise',
                    name: 'ENTERPRISE',
                    description: 'Custom pricing for 25K+ leads with dedicated support',
                    monthly_price: 0.00,
                    annual_price: 0.00,
                    monthly_campaigns: 1,
                    monthly_leads: 25000,
                    inbound_minutes: 2500,
                    local_numbers: 100,
                    sort_order: 4
                }
            ];
            
            const { error: insertError } = await supabase
                .from('subscription_plans')
                .upsert(plansToInsert, { onConflict: 'plan_code' });
            
            if (insertError) {
                throw new Error(`Failed to insert subscription plans: ${insertError.message}`);
            }
            
            console.log('✅ Subscription plans created');
        } else {
            console.log(`✅ Found ${plansResult.length} subscription plans`);
            plansResult.forEach(plan => {
                console.log(`   - ${plan.name} (${plan.plan_code}): $${plan.monthly_price}/month`);
            });
        }
        
        // 2. Get all organizations without subscriptions
        console.log('\n🏢 Checking organizations without subscriptions...');
        
        // Get all organizations
        const { data: allOrgs, error: orgsError } = await supabase
            .from('organizations')
            .select('id, name');
        
        if (orgsError) {
            throw new Error(`Failed to fetch organizations: ${orgsError.message}`);
        }
        
        // Get organizations with subscriptions
        const { data: orgsWithSubs, error: subsError } = await supabase
            .from('organization_subscriptions')
            .select('organization_id');
        
        if (subsError) {
            throw new Error(`Failed to fetch subscriptions: ${subsError.message}`);
        }
        
        const orgIdsWithSubs = new Set(orgsWithSubs.map(sub => sub.organization_id));
        const orgsWithoutSubs = allOrgs.filter(org => !orgIdsWithSubs.has(org.id));
        
        if (orgsWithoutSubs.length === 0) {
            console.log('✅ All organizations already have subscriptions');
            
            // Show existing subscriptions
            const { data: existingSubs, error: existingError } = await supabase
                .from('organization_subscriptions')
                .select(`
                    billing_cycle,
                    status,
                    organizations!inner(name),
                    subscription_plans!inner(name)
                `);
            
            if (existingError) {
                console.log('⚠️ Could not fetch existing subscriptions for display');
            } else {
                console.log('\n📊 Current subscriptions:');
                existingSubs.forEach(sub => {
                    console.log(`   - ${sub.organizations.name}: ${sub.subscription_plans.name} (${sub.billing_cycle}, ${sub.status})`);
                });
            }
            
        } else {
            console.log(`📝 Found ${orgsWithoutSubs.length} organizations without subscriptions:`);
            orgsWithoutSubs.forEach(org => {
                console.log(`   - ${org.name} (${org.id})`);
            });
            
            // 3. Get the TURBO 10K plan (default for seeding)
            const { data: turboPlan, error: planError } = await supabase
                .from('subscription_plans')
                .select('id, monthly_price, annual_price')
                .eq('plan_code', 'turbo_10k')
                .single();
            
            if (planError || !turboPlan) {
                throw new Error('TURBO 10K plan not found. Please run migrations first.');
            }
            
            const planId = turboPlan.id;
            
            // 4. Create subscriptions for organizations without them
            console.log('\n🔄 Creating default subscriptions...');
            
            for (const org of orgsWithoutSubs) {
                const currentDate = new Date();
                const periodStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
                const periodEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
                const nextBilling = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);
                
                const { error: subError } = await supabase
                    .from('organization_subscriptions')
                    .insert({
                        organization_id: org.id,
                        subscription_plan_id: planId,
                        billing_cycle: 'monthly',
                        status: 'active',
                        monthly_price: turboPlan.monthly_price,
                        annual_price: turboPlan.annual_price,
                        current_period_start: periodStart.toISOString(),
                        current_period_end: periodEnd.toISOString(),
                        next_billing_date: nextBilling.toISOString(),
                        auto_renew: true
                    });
                
                if (subError) {
                    console.error(`❌ Failed to create subscription for ${org.name}:`, subError.message);
                } else {
                    console.log(`   ✅ Created TURBO 10K subscription for ${org.name}`);
                }
            }
        }
        
        // 5. Create initial campaign allocations for current period
        console.log('\n📊 Checking campaign allocations...');
        
        const { data: allocationsResult, error: allocError } = await supabase
            .from('campaign_allocations')
            .select('id');
        
        if (allocError) {
            throw new Error(`Failed to check allocations: ${allocError.message}`);
        }
        
        if (allocationsResult.length === 0) {
            console.log('📝 Creating initial campaign allocations...');
            
            // Get all active subscriptions with plan details
            const { data: activeSubscriptions, error: activeSubsError } = await supabase
                .from('organization_subscriptions')
                .select(`
                    id,
                    organization_id,
                    subscription_plans!inner(monthly_leads, inbound_minutes, local_numbers)
                `)
                .eq('status', 'active');
            
            if (activeSubsError) {
                throw new Error(`Failed to fetch active subscriptions: ${activeSubsError.message}`);
            }
            
            for (const sub of activeSubscriptions) {
                const currentDate = new Date();
                const periodStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
                const periodEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
                
                const { error: allocError } = await supabase
                    .from('campaign_allocations')
                    .insert({
                        organization_id: sub.organization_id,
                        period_start: periodStart.toISOString(),
                        period_end: periodEnd.toISOString(),
                        allocated_campaigns: 1,
                        allocated_leads: sub.subscription_plans.monthly_leads,
                        allocated_inbound_minutes: sub.subscription_plans.inbound_minutes,
                        allocated_local_numbers: sub.subscription_plans.local_numbers,
                        used_campaigns: 0,
                        used_leads: 0,
                        used_inbound_minutes: 0,
                        used_local_numbers: 0
                    });
                
                if (allocError) {
                    console.error(`❌ Failed to create allocation for org ${sub.organization_id}:`, allocError.message);
                }
            }
            
            console.log(`✅ Created allocations for ${activeSubscriptions.length} organizations`);
        } else {
            console.log(`✅ Found ${allocationsResult.length} existing campaign allocations`);
        }
        
        // 6. Verify the setup
        console.log('\n🔍 Verifying subscription setup...');
        
        const { data: verificationData, error: verifyError } = await supabase
            .from('organizations')
            .select(`
                name,
                organization_subscriptions!inner(
                    billing_cycle,
                    status,
                    next_billing_date,
                    subscription_plans!inner(name)
                ),
                campaign_allocations(
                    allocated_leads,
                    used_leads,
                    allocated_inbound_minutes,
                    used_inbound_minutes
                )
            `);
        
        if (verifyError) {
            console.log('⚠️ Could not verify setup:', verifyError.message);
        } else {
            console.log('\n📋 Final subscription status:');
            verificationData.forEach(org => {
                const sub = org.organization_subscriptions[0];
                const alloc = org.campaign_allocations[0];
                console.log(`
   Organization: ${org.name}
   Plan: ${sub?.subscription_plans?.name || 'N/A'} (${sub?.billing_cycle || 'N/A'})
   Status: ${sub?.status || 'N/A'}
   Next Billing: ${sub?.next_billing_date ? new Date(sub.next_billing_date).toISOString().split('T')[0] : 'N/A'}
   Leads: ${alloc?.used_leads || 0}/${alloc?.allocated_leads || 0}
   Minutes: ${alloc?.used_inbound_minutes || 0}/${alloc?.allocated_inbound_minutes || 0}
                `);
            });
        }
        
        console.log('\n🎉 Subscription data seeding completed successfully!');
        console.log('\n📝 Next steps:');
        console.log('   1. Restart your server to ensure all changes are loaded');
        console.log('   2. Test the subscription API endpoints');
        console.log('   3. Verify the frontend is calling the correct API endpoints');
        console.log('   4. Check that the frontend shows real data instead of mock data');
        
    } catch (error) {
        console.error('❌ Error seeding subscription data:', error);
        throw error;
    }
}

async function main() {
    try {
        await seedSubscriptionData();
        process.exit(0);
    } catch (error) {
        console.error('Fatal error:', error);
        process.exit(1);
    }
}

// Run the script
if (import.meta.url === `file://${process.argv[1]}`) {
    main();
}

export { seedSubscriptionData };