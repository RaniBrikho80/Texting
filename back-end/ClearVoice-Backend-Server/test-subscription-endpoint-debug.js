import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const API_URL = process.env.API_URL || 'http://localhost:3000';
const PROD_URL = 'https://clearaivoice.com';

async function testEndpoint(baseUrl, endpoint) {
  console.log(`\nTesting ${endpoint} at ${baseUrl}...`);
  
  try {
    const response = await axios.get(`${baseUrl}${endpoint}`, {
      validateStatus: function (status) {
        return true; // Accept any status code
      }
    });
    
    console.log(`  Status: ${response.status}`);
    console.log(`  Headers:`, response.headers['content-type']);
    
    if (response.status === 404) {
      console.log(`  ❌ Endpoint not found`);
      console.log(`  Response:`, response.data);
    } else if (response.status === 401) {
      console.log(`  ✅ Endpoint exists (requires authentication)`);
    } else {
      console.log(`  Response status: ${response.status}`);
    }
  } catch (error) {
    console.log(`  Error: ${error.message}`);
  }
}

async function debugRoutes() {
  console.log('=== Route Debugging ===\n');
  
  // Test various auth endpoints
  const authEndpoints = [
    '/api/v1/auth/login',
    '/api/v1/auth/register',
    '/api/v1/auth/subscription-status',
    '/api/auth/subscription-status',  // Without v1
    '/auth/subscription-status',      // Without api prefix
  ];
  
  console.log('Testing Production Server:');
  for (const endpoint of authEndpoints) {
    await testEndpoint(PROD_URL, endpoint);
  }
  
  console.log('\n\nTesting Local Server:');
  for (const endpoint of authEndpoints) {
    await testEndpoint(API_URL, endpoint);
  }
  
  // Test if auth module is loaded at all
  console.log('\n\n=== Testing if auth module is properly mounted ===');
  
  // Try to get a response that would indicate the server is running
  try {
    const response = await axios.get(`${PROD_URL}/api/v1/auth`, {
      validateStatus: () => true
    });
    console.log('Auth base route status:', response.status);
  } catch (error) {
    console.log('Auth base route error:', error.message);
  }
}

debugRoutes().catch(console.error);