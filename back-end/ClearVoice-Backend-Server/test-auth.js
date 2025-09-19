#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js';
import fetch from 'node-fetch';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;

// Use the same credentials the user uses
const TEST_EMAIL = 'zoomvoice@clearvoice.ai'; // Master admin email
const TEST_PASSWORD = 'testpass123'; // You'll need to provide the actual password

console.log('🔐 Testing Supabase Authentication...');
console.log('SUPABASE_URL:', SUPABASE_URL);
console.log('SUPABASE_ANON_KEY:', SUPABASE_ANON_KEY ? `${SUPABASE_ANON_KEY.substring(0, 20)}...` : 'NOT SET');

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('❌ Missing Supabase environment variables');
  process.exit(1);
}

// Create Supabase client (same as frontend)
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: false // Don't persist for testing
  }
});

async function testAuthentication() {
  try {
    console.log('\n1️⃣ Attempting to sign in with Supabase...');
    
    // Sign in to get a session token (same as frontend)
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: TEST_EMAIL,
      password: TEST_PASSWORD
    });
    
    if (authError) {
      console.error('❌ Supabase sign in failed:', authError.message);
      return;
    }
    
    if (!authData.session?.access_token) {
      console.error('❌ No access token received');
      return;
    }
    
    console.log('✅ Supabase sign in successful');
    console.log('🎫 Access token:', `${authData.session.access_token.substring(0, 20)}...`);
    console.log('👤 User ID:', authData.session.user.id);
    console.log('📧 Email:', authData.session.user.email);
    
    // Test 1: Test our debug endpoint
    console.log('\n2️⃣ Testing debug endpoint with token...');
    const debugResponse = await fetch('http://localhost:6000/api/v1/test/auth', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authData.session.access_token}`,
        'Content-Type': 'application/json'
      }
    });
    
    const debugResult = await debugResponse.json();
    console.log('🔍 Debug endpoint response:', JSON.stringify(debugResult, null, 2));
    
    // Test 2: Test analytics endpoint 
    console.log('\n3️⃣ Testing analytics endpoint with token...');
    const analyticsResponse = await fetch('http://localhost:6000/api/v1/admin/analytics/server?range=7d', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authData.session.access_token}`,
        'Content-Type': 'application/json'
      }
    });
    
    const analyticsResult = await analyticsResponse.text();
    console.log('📊 Analytics endpoint response status:', analyticsResponse.status);
    console.log('📊 Analytics endpoint response:', analyticsResult);
    
    // Sign out
    await supabase.auth.signOut();
    console.log('\n✅ Test completed, signed out');
    
  } catch (error) {
    console.error('❌ Test failed with exception:', error.message);
  }
}

// Note: You need to set the actual password for zoomvoice@clearvoice.ai
console.log('\n⚠️  Please update TEST_PASSWORD with the actual password for zoomvoice@clearvoice.ai');
console.log('💡 Hint: You can get it from localStorage or the user credentials');

// Uncomment to run the test (after setting the password)
// testAuthentication();

console.log('\n🚀 To run this test:');
console.log('1. Update TEST_PASSWORD with the actual master admin password');
console.log('2. Uncomment the testAuthentication() call at the bottom');
console.log('3. Run: node test-auth.js');