#!/usr/bin/env node

/**
 * Script to list all TwiML applications in the master Twilio account
 */

import dotenv from 'dotenv';
import twilio from 'twilio';

// Load environment variables
dotenv.config();

async function listTwiMLApps() {
  try {
    console.log('📋 Listing all TwiML applications...');
    
    // Get master Twilio credentials
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    
    if (!accountSid || !authToken) {
      throw new Error('TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN must be set');
    }
    
    const client = twilio(accountSid, authToken);
    
    // List all applications
    const applications = await client.applications.list();
    
    console.log(`\n✅ Found ${applications.length} TwiML applications:`);
    console.log('=' .repeat(80));
    
    applications.forEach((app, index) => {
      console.log(`\n${index + 1}. ${app.friendlyName}`);
      console.log(`   App SID: ${app.sid}`);
      console.log(`   Voice URL: ${app.voiceUrl || 'Not set'}`);
      console.log(`   Voice Method: ${app.voiceMethod || 'Not set'}`);
      console.log(`   Voice Fallback URL: ${app.voiceFallbackUrl || 'Not set'}`);
      console.log(`   Account SID: ${app.accountSid}`);
      console.log(`   Date Created: ${app.dateCreated}`);
    });
    
    // Look for development-related apps
    const devApps = applications.filter(app => 
      app.friendlyName.toLowerCase().includes('development') ||
      app.friendlyName.toLowerCase().includes('lojiq') ||
      app.friendlyName.toLowerCase().includes('dev')
    );
    
    if (devApps.length > 0) {
      console.log('\n🔍 Development-related apps:');
      console.log('=' .repeat(50));
      devApps.forEach(app => {
        console.log(`\n📱 ${app.friendlyName}`);
        console.log(`   App SID: ${app.sid}`);
        console.log(`   Voice URL: ${app.voiceUrl || 'Not set'}`);
        console.log(`   Account SID: ${app.accountSid}`);
      });
    }
    
  } catch (error) {
    console.error('❌ Error listing TwiML apps:', error.message);
    process.exit(1);
  }
}

// Run the script
listTwiMLApps();