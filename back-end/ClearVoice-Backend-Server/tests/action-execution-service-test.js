const ActionExecutionService = require('../src/domains/telephony/services/ActionExecutionService');

/**
 * Simple test suite for ActionExecutionService TwiML generation
 * Tests each action type to ensure valid TwiML is generated
 */

// Mock environment variables for testing
process.env.BASE_URL = 'https://test.clearaivoice.com';
process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

// Mock call context for testing
const mockCallContext = {
  organizationId: 'test-org-123',
  receptionistConfigId: 'test-receptionist-456',
  callerNumber: '+15551234567',
  calledNumber: '+15559876543',
  callSid: 'CAtest123456789',
  callerInfo: {
    name: 'Test Caller',
    timezone: 'America/New_York'
  }
};

/**
 * Test TwiML generation for each action type
 */
async function testTwiMLGeneration() {
  console.log('🧪 Testing ActionExecutionService TwiML Generation');
  console.log('===============================================');

  const actionExecutionService = new ActionExecutionService();
  
  // Mock Supabase responses by overriding methods
  actionExecutionService.supabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({
            data: {
              id: 'test-receptionist-456',
              organization_id: 'test-org-123',
              receptionist_name: 'Test Receptionist',
              business_hours: {
                monday: { open: '09:00', close: '17:00' },
                tuesday: { open: '09:00', close: '17:00' },
                wednesday: { open: '09:00', close: '17:00' },
                thursday: { open: '09:00', close: '17:00' },
                friday: { open: '09:00', close: '17:00' },
                saturday: { closed: true },
                sunday: { closed: true }
              },
              organizations: {
                id: 'test-org-123',
                name: 'Test Organization',
                timezone: 'America/New_York'
              }
            }
          })
        })
      }),
      insert: () => ({
        // Mock insert for logging
      })
    })
  };

  // Mock voicemail service
  actionExecutionService.voicemailService = {
    getVoicemailSettings: () => Promise.resolve({
      voicemail_enabled: true,
      voicemail_number: '+15559999999',
      voicemail_greeting: 'Test voicemail greeting',
      voicemail_max_duration: 180
    })
  };

  // Test data for each action type
  const testCases = [
    {
      name: 'Message Hangup',
      actionConfig: {
        actionType: 'message_hangup',
        actionConfig: {
          message: 'Thank you for calling. We are currently closed.',
          voice: 'alice',
          goodbyeMessage: 'Goodbye!'
        }
      }
    },
    {
      name: 'Voicemail',
      actionConfig: {
        actionType: 'voicemail',
        actionConfig: {
          preVoicemailMessage: 'Please leave a message after the tone.',
          voice: 'alice'
        }
      }
    },
    {
      name: 'Direct Transfer',
      actionConfig: {
        actionType: 'direct_transfer',
        actionConfig: {
          transferNumber: '+15551111111',
          transferType: 'cold',
          preTransferMessage: 'Connecting you now.',
          timeout: 30
        }
      }
    },
    {
      name: 'Message Transfer',
      actionConfig: {
        actionType: 'message_transfer',
        actionConfig: {
          message: 'Please hold while we connect you.',
          transferNumber: '+15552222222',
          pauseBeforeTransfer: 2
        }
      }
    },
    {
      name: 'Ring Forward',
      actionConfig: {
        actionType: 'ring_forward',
        actionConfig: {
          numbers: ['+15553333333', '+15554444444'],
          strategy: 'sequential',
          timeout: 20,
          initialMessage: 'Trying to connect you.'
        }
      }
    }
  ];

  let passedTests = 0;
  let totalTests = testCases.length;

  for (const testCase of testCases) {
    try {
      console.log(`\n🔧 Testing: ${testCase.name}`);
      console.log(`   Action Type: ${testCase.actionConfig.actionType}`);
      
      const twimlResult = await actionExecutionService.executeAction(
        testCase.actionConfig,
        mockCallContext
      );

      // Validate TwiML structure
      if (!twimlResult || typeof twimlResult !== 'string') {
        throw new Error('TwiML result is not a valid string');
      }

      if (!twimlResult.includes('<Response>') || !twimlResult.includes('</Response>')) {
        throw new Error('TwiML does not contain valid Response tags');
      }

      console.log(`   ✅ Generated valid TwiML (${twimlResult.length} chars)`);
      console.log(`   📝 Preview: ${twimlResult.substring(0, 100)}...`);
      
      passedTests++;

    } catch (error) {
      console.log(`   ❌ Test failed: ${error.message}`);
      console.log(`   🔍 Error details:`, error);
    }
  }

  // Test fallback TwiML generation
  console.log(`\n🔧 Testing: Fallback TwiML`);
  try {
    const fallbackTwiml = await actionExecutionService.generateFallbackTwiML(
      mockCallContext,
      new Error('Test error for fallback')
    );

    if (!fallbackTwiml || typeof fallbackTwiml !== 'string') {
      throw new Error('Fallback TwiML result is not a valid string');
    }

    if (!fallbackTwiml.includes('<Response>') || !fallbackTwiml.includes('</Response>')) {
      throw new Error('Fallback TwiML does not contain valid Response tags');
    }

    console.log(`   ✅ Generated valid fallback TwiML (${fallbackTwiml.length} chars)`);
    console.log(`   📝 Preview: ${fallbackTwiml.substring(0, 100)}...`);
    
    passedTests++;
    totalTests++;

  } catch (error) {
    console.log(`   ❌ Fallback test failed: ${error.message}`);
    totalTests++;
  }

  // Test health check
  console.log(`\n🔧 Testing: Health Check`);
  try {
    const healthResult = await actionExecutionService.healthCheck();
    
    if (!healthResult || typeof healthResult !== 'object') {
      throw new Error('Health check result is not a valid object');
    }

    if (!healthResult.status || !healthResult.timestamp) {
      throw new Error('Health check missing required fields');
    }

    console.log(`   ✅ Health check passed`);
    console.log(`   📊 Status: ${healthResult.status}`);
    
    passedTests++;
    totalTests++;

  } catch (error) {
    console.log(`   ❌ Health check failed: ${error.message}`);
    totalTests++;
  }

  // Summary
  console.log(`\n📊 Test Results Summary`);
  console.log(`===============================================`);
  console.log(`Total Tests: ${totalTests}`);
  console.log(`Passed: ${passedTests}`);
  console.log(`Failed: ${totalTests - passedTests}`);
  console.log(`Success Rate: ${Math.round((passedTests / totalTests) * 100)}%`);
  
  if (passedTests === totalTests) {
    console.log(`🎉 All tests passed! ActionExecutionService is working correctly.`);
  } else {
    console.log(`⚠️  Some tests failed. Review the errors above.`);
  }

  return passedTests === totalTests;
}

/**
 * Test specific TwiML patterns to ensure they follow Twilio specifications
 */
function testTwiMLPatterns() {
  console.log(`\n🔍 Testing TwiML Pattern Validation`);
  console.log(`===============================================`);

  const testTwiMLSamples = [
    {
      name: 'Basic Say and Hangup',
      twiml: '<Response><Say voice="alice">Hello world</Say><Hangup/></Response>',
      shouldBeValid: true
    },
    {
      name: 'Dial with Number',
      twiml: '<Response><Dial><Number>+15551234567</Number></Dial></Response>',
      shouldBeValid: true
    },
    {
      name: 'Record with Callback',
      twiml: '<Response><Record action="https://example.com/callback" method="POST"/></Response>',
      shouldBeValid: true
    },
    {
      name: 'Invalid XML',
      twiml: '<Response><Say>Unclosed tag</Response>',
      shouldBeValid: false
    }
  ];

  let patternTests = 0;
  let patternPassed = 0;

  testTwiMLSamples.forEach(test => {
    patternTests++;
    console.log(`\n   Testing: ${test.name}`);
    
    try {
      // Basic validation - check for proper XML structure
      const hasResponse = test.twiml.includes('<Response>') && test.twiml.includes('</Response>');
      const hasBalancedTags = (test.twiml.match(/</g) || []).length === (test.twiml.match(/>/g) || []).length;
      
      const isValid = hasResponse && hasBalancedTags;
      
      if (isValid === test.shouldBeValid) {
        console.log(`     ✅ Pattern validation correct (${isValid ? 'valid' : 'invalid'} as expected)`);
        patternPassed++;
      } else {
        console.log(`     ❌ Pattern validation incorrect (expected ${test.shouldBeValid ? 'valid' : 'invalid'}, got ${isValid ? 'valid' : 'invalid'})`);
      }
    } catch (error) {
      console.log(`     ❌ Pattern test error: ${error.message}`);
    }
  });

  console.log(`\n📋 Pattern Test Results: ${patternPassed}/${patternTests} passed`);
  return patternPassed === patternTests;
}

// Run tests if called directly
if (require.main === module) {
  (async () => {
    try {
      console.log('🚀 Starting ActionExecutionService Tests');
      console.log('=========================================\n');

      const twimlTestsPass = await testTwiMLGeneration();
      const patternTestsPass = testTwiMLPatterns();

      console.log(`\n🏁 Final Results`);
      console.log(`===============================================`);
      console.log(`TwiML Generation Tests: ${twimlTestsPass ? '✅ PASSED' : '❌ FAILED'}`);
      console.log(`Pattern Validation Tests: ${patternTestsPass ? '✅ PASSED' : '❌ FAILED'}`);
      
      const overallSuccess = twimlTestsPass && patternTestsPass;
      console.log(`Overall Result: ${overallSuccess ? '🎉 ALL TESTS PASSED' : '⚠️ SOME TESTS FAILED'}`);

      process.exit(overallSuccess ? 0 : 1);

    } catch (error) {
      console.error('💥 Test suite failed with error:', error);
      process.exit(1);
    }
  })();
}

module.exports = {
  testTwiMLGeneration,
  testTwiMLPatterns,
  mockCallContext
};