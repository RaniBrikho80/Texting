#!/usr/bin/env node

/**
 * Script to create a TwiML app for the lojiq Development Team organization
 * pointing to the Replit published server
 */

import dotenv from 'dotenv';
import { createSupabaseClient } from '../src/database/supabase.js';
import { getTwilioMasterClient } from '../src/domains/telephony/services/twilioService.js';

// Load environment variables
dotenv.config();

const REPLIT_SERVER_URL = 'https://lojiq-rbrikho.replit.app';
const DEV_ORG_ID = '2285e5ba-7b4a-4c2b-8661-a4336924eec6';

async function setupDevTwiMLApp() {
  try {
    console.log('🔧 Setting up TwiML app for lojiq Development Team...');
    console.log(`📍 Target server: ${REPLIT_SERVER_URL}`);
    
    // Initialize Supabase
    const supabase = createSupabaseClient();
    
    // Get master Twilio client
    const masterTwilioClient = await getTwilioMasterClient();
    if (!masterTwilioClient) {
      throw new Error('Master Twilio client not available');
    }
    
    // Create TwiML Application
    const voiceUrl = `${REPLIT_SERVER_URL}/api/v1/ai-agents/incoming`;
    const fallbackUrl = `${REPLIT_SERVER_URL}/api/v1/ai-agents/fallback`;
    
    console.log(`🎯 Creating TwiML app with voice URL: ${voiceUrl}`);
    
    const twimlAppData = await masterTwilioClient.applications.create({
      friendlyName: 'lojiq Development Team TwiML App',
      voiceUrl: voiceUrl,
      voiceMethod: 'POST',
      voiceFallbackUrl: fallbackUrl,
      voiceFallbackMethod: 'POST'
    });
    
    const twimlAppSid = twimlAppData.sid;
    console.log(`✅ Created TwiML app: ${twimlAppSid}`);
    
    // Update the organization with the TwiML app SID
    const { data, error } = await supabase
      .from('organizations')
      .update({ twiml_app_sid: twimlAppSid })
      .eq('id', DEV_ORG_ID)
      .select();
    
    if (error) {
      throw new Error(`Failed to update organization: ${error.message}`);
    }
    
    console.log('✅ Updated lojiq Development Team organization with TwiML app SID');
    console.log('\n🎉 Setup complete!');
    console.log(`📋 TwiML App SID: ${twimlAppSid}`);
    console.log(`🌐 Voice URL: ${voiceUrl}`);
    console.log(`🔄 Fallback URL: ${fallbackUrl}`);
    
  } catch (error) {
    console.error('❌ Error setting up TwiML app:', error);
    process.exit(1);
  }
}

// Run the script
setupDevTwiMLApp();