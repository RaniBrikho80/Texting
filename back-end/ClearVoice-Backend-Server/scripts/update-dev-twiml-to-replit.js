#!/usr/bin/env node

/**
 * Script to update the lojiq Development Team TwiML app to point to Replit server
 * Usage: node update-dev-twiml-to-replit.js [ACCOUNT_SID] [APP_SID]
 */

import dotenv from 'dotenv';
import twilio from 'twilio';

// Load environment variables
dotenv.config();

const REPLIT_SERVER_URL = 'https://lojiq-rbrikho.replit.app';

async function updateTwiMLApp() {
  try {
    const accountSid = process.argv[2];
    const appSid = process.argv[3];
    
    if (!accountSid || !appSid) {
      console.log('Usage: node update-dev-twiml-to-replit.js [ACCOUNT_SID] [APP_SID]');
      console.log('\nExample: node update-dev-twiml-to-replit.js AC1234... AP5678...');
      console.log('\nOr provide credentials via environment variables:');
      console.log('TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN for the subaccount');
      process.exit(1);
    }
    
    console.log('🔧 Updating TwiML app for lojiq Development Team...');
    console.log(`📍 Target server: ${REPLIT_SERVER_URL}`);
    console.log(`🎯 Account SID: ${accountSid}`);
    console.log(`📱 App SID: ${appSid}`);
    
    // Get Twilio credentials (try master account)
    const masterAccountSid = process.env.TWILIO_ACCOUNT_SID;
    const masterAuthToken = process.env.TWILIO_AUTH_TOKEN;
    
    if (!masterAccountSid || !masterAuthToken) {
      throw new Error('TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN must be set');
    }
    
    // Use master client to access subaccount
    const client = twilio(masterAccountSid, masterAuthToken);
    
    // Build new URLs
    const voiceUrl = `${REPLIT_SERVER_URL}/api/v1/ai-agents/incoming`;
    const fallbackUrl = `${REPLIT_SERVER_URL}/api/v1/ai-agents/fallback`;
    
    console.log(`🎯 New voice URL: ${voiceUrl}`);
    console.log(`🔄 New fallback URL: ${fallbackUrl}`);
    
    // Update the TwiML app
    const updatedApp = await client.applications(appSid).update({
      voiceUrl: voiceUrl,
      voiceMethod: 'POST',
      voiceFallbackUrl: fallbackUrl,
      voiceFallbackMethod: 'POST'
    });
    
    console.log('\n✅ TwiML app updated successfully!');
    console.log(`📋 App Name: ${updatedApp.friendlyName}`);
    console.log(`🌐 Voice URL: ${updatedApp.voiceUrl}`);
    console.log(`🔄 Fallback URL: ${updatedApp.voiceFallbackUrl}`);
    
    // Show verification info
    console.log('\n🔍 Verification:');
    console.log(`App SID: ${updatedApp.sid}`);
    console.log(`Account SID: ${updatedApp.accountSid}`);
    console.log(`Date Updated: ${new Date().toISOString()}`);
    
  } catch (error) {
    console.error('❌ Error updating TwiML app:', error.message);
    
    if (error.code === 20404) {
      console.error('💡 The TwiML app was not found. Please check the App SID.');
    } else if (error.code === 20003) {
      console.error('💡 Authentication failed. Please check your Twilio credentials.');
    }
    
    process.exit(1);
  }
}

// If no arguments provided, show available TwiML apps
async function showAvailableApps() {
  try {
    const masterAccountSid = process.env.TWILIO_ACCOUNT_SID;
    const masterAuthToken = process.env.TWILIO_AUTH_TOKEN;
    
    if (!masterAccountSid || !masterAuthToken) {
      console.log('Please set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN environment variables');
      return;
    }
    
    const client = twilio(masterAccountSid, masterAuthToken);
    
    // List applications in master account
    console.log('📋 Available TwiML apps in master account:');
    const masterApps = await client.applications.list();
    
    masterApps.forEach((app, index) => {
      console.log(`\n${index + 1}. ${app.friendlyName}`);
      console.log(`   App SID: ${app.sid}`);
      console.log(`   Account SID: ${app.accountSid}`);
      console.log(`   Voice URL: ${app.voiceUrl || 'Not set'}`);
    });
    
    // List subaccounts
    console.log('\n📋 Available subaccounts:');
    const subaccounts = await client.api.accounts.list();
    
    subaccounts.forEach((account, index) => {
      console.log(`\n${index + 1}. ${account.friendlyName}`);
      console.log(`   Account SID: ${account.sid}`);
      console.log(`   Status: ${account.status}`);
    });
    
  } catch (error) {
    console.error('❌ Error listing accounts:', error.message);
  }
}

// Run the script
if (process.argv.length < 4) {
  showAvailableApps();
} else {
  updateTwiMLApp();
}