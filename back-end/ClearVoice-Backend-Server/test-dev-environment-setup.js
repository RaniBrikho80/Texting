/**
 * Test script for Development Environment Safety System
 * Run this to verify the dev environment setup is working correctly
 */

import dotenv from 'dotenv';
dotenv.config();

import devEnvironmentInit from './src/domains/organizations/services/DevEnvironmentInit.js';
import environmentService from './src/domains/organizations/services/EnvironmentService.js';
import runtimeAssertions from './src/domains/organizations/services/RuntimeAssertions.js';
import phoneWhitelistService from './src/domains/organizations/services/PhoneWhitelistService.js';

console.log('\n' + '='.repeat(80));
console.log('DEVELOPMENT ENVIRONMENT SAFETY SYSTEM - TEST SCRIPT');
console.log('='.repeat(80));

async function testEnvironmentSetup() {
    try {
        console.log('\n1. Testing Environment Service');
        console.log('-'.repeat(40));
        
        console.log('Current Environment:', environmentService.getCurrentEnvironment());
        console.log('Is Development:', environmentService.isDevelopment());
        console.log('Is Production:', environmentService.isProduction());
        
        const credentials = environmentService.getTwilioCredentials();
        console.log('Twilio Account (masked):', credentials.accountSid ? 
            credentials.accountSid.substring(0, 10) + '...' : 'Not configured');
        
        const restrictions = environmentService.getDevRestrictions();
        if (restrictions) {
            console.log('Dev Restrictions:', JSON.stringify(restrictions, null, 2));
        }
        
        console.log('\n2. Testing Phone Whitelist Service');
        console.log('-'.repeat(40));
        
        // Test phone number validation
        const testNumbers = [
            '+15551234567',  // Test number
            '+14155552671',  // Real-looking number
            '+1900123456',   // Premium number
        ];
        
        for (const number of testNumbers) {
            const validation = phoneWhitelistService.validatePhoneNumber(number);
            console.log(`${number}: ${validation.valid ? '✓' : '✗'} ${validation.reason || ''}`);
        }
        
        console.log('\n3. Initializing Development Environment');
        console.log('-'.repeat(40));
        
        // Initialize the development environment
        const initSuccess = await devEnvironmentInit.initialize();
        console.log('Initialization Success:', initSuccess ? '✓' : '✗');
        
        console.log('\n4. System Status');
        console.log('-'.repeat(40));
        
        const status = devEnvironmentInit.getStatus();
        console.log('System Ready:', status.ready ? '✓' : '✗');
        console.log('Environment:', status.environment);
        console.log('Is Development:', status.isDevelopment ? '✓' : '✗');
        
        if (status.errors.length > 0) {
            console.log('\nErrors:');
            status.errors.forEach((error, i) => {
                console.log(`  ${i + 1}. ${error}`);
            });
        }
        
        console.log('\n5. Testing Call Validation');
        console.log('-'.repeat(40));
        
        // Create a mock call and organization for testing
        const mockOrg = {
            id: 'test-org-123',
            name: 'Test Development Org',
            is_development_org: true,
            whitelisted_phones: ['+15551234567']
        };
        
        const mockCall = {
            to: '+15551234567',
            from: '+15559876543',
            ttsMessage: 'This is a test call'
        };
        
        try {
            const validatedCall = await devEnvironmentInit.validateCall(mockCall, mockOrg);
            console.log('Call validation passed ✓');
            console.log('Modified TTS:', validatedCall.ttsMessage);
            if (validatedCall.whisper) {
                console.log('Whisper added:', validatedCall.whisper);
            }
        } catch (error) {
            console.log('Call validation failed:', error.message);
        }
        
        // Test with non-whitelisted number
        const invalidCall = {
            to: '+14155552671',  // Not in whitelist
            from: '+15559876543',
            ttsMessage: 'This call should fail'
        };
        
        try {
            await devEnvironmentInit.validateCall(invalidCall, mockOrg);
            console.log('Invalid call passed (this should not happen) ✗');
        } catch (error) {
            console.log('Invalid call blocked correctly ✓');
        }
        
        console.log('\n6. Runtime Assertions Status');
        console.log('-'.repeat(40));
        
        runtimeAssertions.logStatus();
        
        console.log('\n' + '='.repeat(80));
        console.log('TEST COMPLETE');
        console.log('='.repeat(80));
        
        process.exit(0);
    } catch (error) {
        console.error('\nTest failed with error:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

// Run the test
testEnvironmentSetup();