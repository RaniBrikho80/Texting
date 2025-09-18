import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import dotenv from 'dotenv';

dotenv.config();

// Initialize Supabase
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Fix webhook URLs for existing phone numbers that are still using old webhook paths
 */
async function fixExistingPhoneWebhooks() {
    try {
        console.log('🔧 Starting phone number webhook fix for existing numbers...');
        
        // Get all active phone numbers that might need fixing
        const { data: phoneNumbers, error } = await supabase
            .from('phone_numbers')
            .select(`
                id,
                phone_number,
                organization_id,
                status,
                organizations!inner(
                    id,
                    name,
                    twilio_account_sid,
                    twilio_auth_token,
                    twilio_api_key,
                    twilio_api_secret
                )
            `)
            .eq('status', 'active');

        if (error) {
            throw new Error(`Failed to fetch phone numbers: ${error.message}`);
        }

        console.log(`📱 Found ${phoneNumbers.length} active phone numbers to check/fix`);

        let checked = 0;
        let fixed = 0;
        let failed = 0;

        for (const phoneData of phoneNumbers) {
            try {
                console.log(`\n🔍 Checking webhook for ${phoneData.phone_number} (Org: ${phoneData.organizations.name})`);
                checked++;

                // Create Twilio client for this organization
                const orgData = phoneData.organizations;
                let twilioClient;

                if (orgData.twilio_api_key && orgData.twilio_api_secret) {
                    twilioClient = twilio(
                        orgData.twilio_api_key,
                        orgData.twilio_api_secret,
                        { accountSid: orgData.twilio_account_sid }
                    );
                } else if (orgData.twilio_auth_token) {
                    twilioClient = twilio(orgData.twilio_account_sid, orgData.twilio_auth_token);
                } else {
                    console.log(`❌ No Twilio credentials for organization: ${orgData.name}`);
                    failed++;
                    continue;
                }

                // Find the phone number in Twilio
                console.log(`🔍 Looking up phone number ${phoneData.phone_number} in Twilio...`);
                const numbers = await twilioClient.incomingPhoneNumbers.list({
                    phoneNumber: phoneData.phone_number,
                    limit: 1
                });

                if (numbers.length === 0) {
                    console.log(`❌ Phone number ${phoneData.phone_number} not found in Twilio account`);
                    failed++;
                    continue;
                }

                const twilioNumber = numbers[0];
                console.log(`📞 Found phone number in Twilio: ${twilioNumber.phoneNumber}`);
                console.log(`🔗 Current webhook URL: ${twilioNumber.voiceUrl}`);

                // Check if webhook URL needs updating
                const correctWebhookUrl = `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/ai-agents/incoming`;
                const needsUpdate = twilioNumber.voiceUrl !== correctWebhookUrl;

                if (needsUpdate) {
                    console.log(`🔧 Updating webhook URL from ${twilioNumber.voiceUrl} to ${correctWebhookUrl}`);
                    
                    await twilioClient.incomingPhoneNumbers(twilioNumber.sid).update({
                        voiceUrl: correctWebhookUrl,
                        voiceMethod: 'POST',
                        voiceFallbackUrl: correctWebhookUrl,
                        voiceFallbackMethod: 'POST'
                    });

                    console.log(`✅ Successfully updated webhook for ${phoneData.phone_number}`);
                    fixed++;
                } else {
                    console.log(`✅ Webhook already correct for ${phoneData.phone_number}`);
                }

            } catch (error) {
                console.error(`❌ Failed to process ${phoneData.phone_number}: ${error.message}`);
                failed++;
            }
        }

        console.log(`\n📊 Webhook fix summary:`);
        console.log(`   📱 Phone numbers checked: ${checked}`);
        console.log(`   ✅ Webhooks fixed: ${fixed}`);
        console.log(`   ❌ Failed: ${failed}`);
        
        if (fixed > 0) {
            console.log(`\n🎉 Successfully fixed ${fixed} phone number webhooks!`);
        } else if (failed === 0) {
            console.log(`\n✅ All phone numbers already have correct webhook URLs!`);
        }

    } catch (error) {
        console.error('❌ Critical error during webhook fix:', error);
        process.exit(1);
    }
}

// Run the fix
fixExistingPhoneWebhooks()
    .then(() => {
        console.log('\n🏁 Phone number webhook fix completed successfully!');
        process.exit(0);
    })
    .catch((error) => {
        console.error('💥 Fatal error:', error);
        process.exit(1);
    });