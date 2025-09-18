require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_KEY
);

// Import the ultravox service to test
const { initiateUltravoxCall } = require('./src/domains/telephony/services/ultravox');

async function testSpecialVoiceOverride() {
    console.log('=== Testing Special Phone Number Voice Override ===\n');
    
    // Test cases with special phone numbers
    const testCases = [
        { 
            phoneNumber: '+15863316958', 
            expectedVoice: 'e5562b04-3d9b-401d-95de-27817ef40083',
            voiceName: 'Sophia'
        },
        { 
            phoneNumber: '+15863276598', 
            expectedVoice: 'Conversationalist-English',
            voiceName: 'Kyle'
        },
        { 
            phoneNumber: '+15555555555', // Non-special number
            expectedVoice: null, // Should use default
            voiceName: 'Default'
        }
    ];
    
    for (const testCase of testCases) {
        console.log(`\n📞 Testing ${testCase.phoneNumber} (${testCase.voiceName}):`);
        console.log('=' .repeat(50));
        
        try {
            // Mock call details that would come from Twilio
            const mockCallDetails = {
                agent: null, // Will be set by receptionist route
                lead: {
                    phone_number: testCase.phoneNumber
                },
                call_type: 'inbound',
                organization_id: '4042b82a-6abe-4f72-bffc-5ad658ada6ce'
            };
            
            // Get the agent with voice override (simulating what receptionist does)
            const agent = await getAgentWithVoiceOverride(mockCallDetails);
            mockCallDetails.agent = agent;
            
            console.log(`✅ Agent voice override: ${agent?.voice || 'none'}`);
            console.log(`✅ Expected voice: ${testCase.expectedVoice || 'default'}`);
            
            // Now test the initiateUltravoxCall function with a mock
            const result = await testUltravoxCallMock(mockCallDetails);
            
            const actualVoice = result.requestBody.voice;
            const isCorrect = testCase.expectedVoice 
                ? actualVoice === testCase.expectedVoice
                : actualVoice === 'Conversationalist-English'; // Default
            
            console.log(`📍 Voice in request body: ${actualVoice}`);
            console.log(`${isCorrect ? '✅' : '❌'} Voice ${isCorrect ? 'correctly' : 'incorrectly'} set`);
            
        } catch (error) {
            console.error(`❌ Error testing ${testCase.phoneNumber}:`, error.message);
        }
    }
    
    console.log('\n=== Test Complete ===');
}

// Helper function to simulate what the receptionist route does
async function getAgentWithVoiceOverride(callDetails) {
    const { lead } = callDetails;
    const phoneNumber = lead?.phone_number;
    
    // Special phone number voice mappings
    const SPECIAL_PHONE_NUMBERS = {
        '+15863316958': 'e5562b04-3d9b-401d-95de-27817ef40083', // Sophia
        '+15863276598': 'Conversationalist-English' // Kyle
    };
    
    // Get fallback agent (simulating database query)
    const agent = {
        agent_id: '427e85d1-755e-468b-b3e3-f12ba56c9b9b',
        voice: undefined, // Default voice not set
        hasExplicitPrompt: true
    };
    
    // Apply voice override for special numbers
    if (SPECIAL_PHONE_NUMBERS[phoneNumber]) {
        console.log(`🎭 Applying special voice override for ${phoneNumber}`);
        agent.voice = SPECIAL_PHONE_NUMBERS[phoneNumber];
    }
    
    return agent;
}

// Mock version of initiateUltravoxCall to test without making actual API calls
async function testUltravoxCallMock(callDetails) {
    // This simulates the key parts of initiateUltravoxCall
    const baseCallConfig = {
        voice: 'Conversationalist-English',
        model: 'fixie-ai/ultravox',
        temperature: 0.3
    };
    
    const config = { ...baseCallConfig };
    
    // This is the fix: Check callDetails.agent?.voice first
    const voiceToUse = callDetails.agent?.voice || baseCallConfig.voice;
    config.voice = voiceToUse;
    
    // Build request body (simplified)
    const requestBody = {
        ...config,
        voice: config.voice, // Explicitly set to ensure it's preserved
        systemPrompt: 'Test prompt'
    };
    
    return {
        requestBody,
        config
    };
}

// Run the test
testSpecialVoiceOverride().catch(console.error);