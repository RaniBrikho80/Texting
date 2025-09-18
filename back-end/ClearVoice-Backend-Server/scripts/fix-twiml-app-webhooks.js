#!/usr/bin/env node

/**
 * Fix TwiML App Webhook URLs
 * 
 * This script updates existing TwiML Apps to use the correct webhook URLs.
 * The issue is that TwiML Apps created before the endpoint migration
 * still have legacy /ai5/voice/incoming URLs instead of the new 
 * /api/v1/ai-agents/incoming endpoint.
 */

import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import dotenv from 'dotenv';
import { decrypt } from '../src/shared/encryption.js';

dotenv.config();

// Initialize Supabase client
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// Get base URL for webhooks (same logic as organization creation)
const APP_BASE_URL = process.env.APP_BASE_URL || 'https://clearaivoice.com';
const CORRECT_VOICE_URL = `${APP_BASE_URL}/api/v1/ai-agents/incoming`;
const LEGACY_VOICE_URL = `${APP_BASE_URL}/ai5/voice/incoming`;

console.log(`🔧 Starting TwiML App webhook fix...`);
console.log(`📍 App Base URL: ${APP_BASE_URL}`);
console.log(`🎯 Correct voice URL: ${CORRECT_VOICE_URL}`);
console.log(`🗑️  Legacy voice URL: ${LEGACY_VOICE_URL}`);

async function getTwilioClientForOrganization(organizationId) {
    const { data: orgCredentials, error } = await supabase
        .from('organizations')
        .select('twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
        .eq('id', organizationId)
        .single();

    if (error || !orgCredentials || !orgCredentials.twilio_account_sid) {
        throw new Error(`Twilio credentials not found for organization ${organizationId}`);
    }

    // Prefer API Key/Secret if available
    if (orgCredentials.twilio_api_key && orgCredentials.twilio_api_secret) {
        let decryptedApiSecret = orgCredentials.twilio_api_secret;
        if (typeof decrypt === 'function') {
            try {
                decryptedApiSecret = decrypt(orgCredentials.twilio_api_secret);
            } catch (e) {
                console.warn(`Failed to decrypt API secret for org ${organizationId}, using as-is`);
            }
        }
        return twilio(
            orgCredentials.twilio_api_key,
            decryptedApiSecret,
            { accountSid: orgCredentials.twilio_account_sid }
        );
    }

    // Fallback to Auth Token
    if (orgCredentials.twilio_auth_token) {
        let decryptedAuthToken = orgCredentials.twilio_auth_token;
        if (typeof decrypt === 'function') {
            try {
                decryptedAuthToken = decrypt(orgCredentials.twilio_auth_token);
            } catch (e) {
                console.warn(`Failed to decrypt auth token for org ${organizationId}, using as-is`);
            }
        }
        return twilio(orgCredentials.twilio_account_sid, decryptedAuthToken);
    }

    throw new Error(`No valid Twilio credentials found for organization ${organizationId}`);
}

async function fixTwiMLAppWebhooks() {
    try {
        console.log('\n📋 Fetching organizations with TwiML Apps...');
        
        // Get all organizations with TwiML App SIDs
        const { data: organizations, error: orgError } = await supabase
            .from('organizations')
            .select('id, name, twiml_app_sid')
            .not('twiml_app_sid', 'is', null);

        if (orgError) {
            throw new Error(`Failed to fetch organizations: ${orgError.message}`);
        }

        if (!organizations || organizations.length === 0) {
            console.log('⚠️  No organizations found with TwiML App SIDs');
            return;
        }

        console.log(`✅ Found ${organizations.length} organizations with TwiML Apps`);

        const results = {
            processed: 0,
            updated: 0,
            skipped: 0,
            errors: 0
        };

        for (const org of organizations) {
            try {
                console.log(`\n🏢 Processing: ${org.name} (${org.id})`);
                console.log(`   TwiML App SID: ${org.twiml_app_sid}`);

                results.processed++;

                // Get Twilio client for this organization
                const twilioClient = await getTwilioClientForOrganization(org.id);

                // Fetch current TwiML App configuration
                const twimlApp = await twilioClient.applications(org.twiml_app_sid).fetch();

                console.log(`   Current voice URL: ${twimlApp.voiceUrl || 'Not set'}`);

                // Check if update is needed
                if (twimlApp.voiceUrl === CORRECT_VOICE_URL) {
                    console.log(`   ✅ Already configured correctly - skipping`);
                    results.skipped++;
                    continue;
                }

                // Check if it has the legacy URL we're trying to fix
                const hasLegacyUrl = twimlApp.voiceUrl === LEGACY_VOICE_URL;
                if (!hasLegacyUrl) {
                    console.log(`   ⚠️  Has non-standard URL: ${twimlApp.voiceUrl} - skipping`);
                    results.skipped++;
                    continue;
                }

                // Update the TwiML App
                console.log(`   🔄 Updating TwiML App webhook from legacy URL...`);
                
                const updatedApp = await twilioClient.applications(org.twiml_app_sid).update({
                    voiceUrl: CORRECT_VOICE_URL,
                    voiceMethod: 'POST',
                    voiceFallbackUrl: `${APP_BASE_URL}/api/v1/ai-agents/fallback`,
                    voiceFallbackMethod: 'POST'
                });

                console.log(`   ✅ Updated successfully!`);
                console.log(`      Old: ${twimlApp.voiceUrl}`);
                console.log(`      New: ${updatedApp.voiceUrl}`);

                results.updated++;

                // Add a small delay to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, 500));

            } catch (orgError) {
                console.error(`   ❌ Error processing ${org.name}: ${orgError.message}`);
                results.errors++;
                continue;
            }
        }

        // Print summary
        console.log('\n' + '='.repeat(60));
        console.log('📊 TwiML App Webhook Fix Summary');
        console.log('='.repeat(60));
        console.log(`Organizations processed: ${results.processed}`);
        console.log(`TwiML Apps updated: ${results.updated}`);
        console.log(`Already correct/skipped: ${results.skipped}`);
        console.log(`Errors: ${results.errors}`);
        console.log('='.repeat(60));

        if (results.updated > 0) {
            console.log('\n🎉 TwiML App webhooks have been updated!');
            console.log('📞 Phone calls should now route correctly to the new endpoint.');
            console.log('🔧 Try calling the phone number again to test.');
        } else if (results.skipped > 0) {
            console.log('\n✅ All TwiML Apps were already configured correctly.');
        }

        if (results.errors > 0) {
            console.log('\n⚠️  Some errors occurred. Please check the logs above.');
        }

    } catch (error) {
        console.error('\n❌ Critical error:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

// Run the fix
fixTwiMLAppWebhooks()
    .then(() => {
        console.log('\n✅ Script completed successfully');
        process.exit(0);
    })
    .catch((error) => {
        console.error('\n💥 Script failed:', error.message);
        process.exit(1);
    });