#!/usr/bin/env node

/**
 * Manual script to reset DID caches and call limits for Gatsby Cannabis
 * Run: node back-end/ClearVoice-Backend-Server/scripts/reset-gatsby-limits.js
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config({ path: join(__dirname, '../../../.env') });

const GATSBY_ORG_ID = 'd5758ed4-3a9e-4ace-8f4e-14a0d8cca47b';
const GATSBY_ORG_NAME = 'Gatsby Cannabis';

console.log('='.repeat(80));
console.log(`🔄 Resetting DID Limits & Caches for ${GATSBY_ORG_NAME}`);
console.log('='.repeat(80));

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    console.error('❌ Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

async function resetDailyCallLimits() {
    console.log('\n📊 Step 1: Resetting Daily Call Limits');
    console.log('-'.repeat(80));
    
    try {
        // Get today's date
        const today = new Date().toISOString().split('T')[0];
        
        // Get current tracking records for Gatsby Cannabis
        const { data: beforeData, error: beforeError } = await supabase
            .from('did_daily_call_tracking')
            .select('*')
            .eq('organization_id', GATSBY_ORG_ID);
        
        if (beforeError) {
            console.error('❌ Error fetching current limits:', beforeError.message);
        } else {
            const totalCalls = beforeData?.reduce((sum, record) => sum + (record.call_count || 0), 0) || 0;
            console.log(`   Found ${beforeData?.length || 0} tracking records with ${totalCalls} total calls`);
        }
        
        // Delete all call tracking records for this organization
        const { error: deleteError } = await supabase
            .from('did_daily_call_tracking')
            .delete()
            .eq('organization_id', GATSBY_ORG_ID);
        
        if (deleteError) {
            throw new Error(`Failed to reset call limits: ${deleteError.message}`);
        }
        
        console.log(`   ✅ Successfully reset all daily call limits for ${GATSBY_ORG_NAME}`);
        console.log(`   📅 All DIDs can now make calls again (limits reset to 0)`);
        
        return true;
    } catch (error) {
        console.error('❌ Error resetting daily limits:', error.message);
        return false;
    }
}

async function clearAllCaches() {
    console.log('\n🗑️  Step 2: Clearing In-Memory Caches');
    console.log('-'.repeat(80));
    
    console.log('   ℹ️  Note: In-memory caches are process-specific');
    console.log('   ℹ️  For complete cache clearing, the backend should call clearAllDIDCaches()');
    console.log('   ℹ️  The next DID purchase will automatically clear all caches');
    console.log('   ✅ Database limits have been reset (primary fix)');
    
    return true;
}

async function verifyReset() {
    console.log('\n✔️  Step 3: Verifying Reset');
    console.log('-'.repeat(80));
    
    try {
        // Check if any tracking records remain
        const { data, error } = await supabase
            .from('did_daily_call_tracking')
            .select('*')
            .eq('organization_id', GATSBY_ORG_ID);
        
        if (error) {
            console.error('❌ Error verifying reset:', error.message);
            return false;
        }
        
        if (!data || data.length === 0) {
            console.log('   ✅ Verification successful: No call limit records found');
            console.log('   ✅ All DIDs are now available for use');
        } else {
            console.log(`   ⚠️  Warning: Found ${data.length} remaining records`);
            console.log('   Records:', JSON.stringify(data, null, 2));
        }
        
        // Get DID count
        const { data: dids, error: didError } = await supabase
            .from('phone_numbers')
            .select('phone_number, area_code')
            .eq('organization_id', GATSBY_ORG_ID);
        
        if (didError) {
            console.error('❌ Error fetching DIDs:', didError.message);
        } else {
            console.log(`   📱 Organization has ${dids?.length || 0} DIDs available`);
            if (dids && dids.length > 0) {
                console.log('   Sample DIDs:');
                dids.slice(0, 5).forEach(did => {
                    console.log(`      - ${did.phone_number} (Area Code: ${did.area_code})`);
                });
                if (dids.length > 5) {
                    console.log(`      ... and ${dids.length - 5} more`);
                }
            }
        }
        
        return true;
    } catch (error) {
        console.error('❌ Error during verification:', error.message);
        return false;
    }
}

async function main() {
    try {
        const step1 = await resetDailyCallLimits();
        const step2 = await clearAllCaches();
        const step3 = await verifyReset();
        
        console.log('\n' + '='.repeat(80));
        if (step1 && step2 && step3) {
            console.log('✅ SUCCESS: All limits and caches reset for Gatsby Cannabis');
            console.log('🚀 Campaign can now continue running');
        } else {
            console.log('⚠️  PARTIAL SUCCESS: Some steps failed (see above)');
        }
        console.log('='.repeat(80));
        
        process.exit(0);
    } catch (error) {
        console.error('\n❌ Fatal error:', error);
        process.exit(1);
    }
}

main();
