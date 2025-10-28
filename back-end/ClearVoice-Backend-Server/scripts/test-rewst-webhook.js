/**
 * Test script to send AI summary to Rewst webhook endpoint
 * Usage: node scripts/test-rewst-webhook.js
 */

async function testRewstWebhook() {
  const webhookUrl = 'https://engine.rewst.io/webhooks/custom/trigger/019a2622-484c-7c43-82df-f13d667f834d/01919f44-b0c8-764f-9ad1-600dc1baf7fe';
  
  // Test payload with AI summary and phone number
  const testPayload = {
    phone_number: '+15551234567',
    ai_summary: 'Customer called regarding their recent order. They were interested in upgrading their service plan and had questions about pricing. The AI agent provided detailed information about available plans and features. Customer expressed interest in the premium tier and requested a callback from a sales representative to finalize the upgrade. Key points discussed: current plan limitations, premium features including priority support and advanced analytics, pricing comparison, and implementation timeline.',
    call_id: 'test_call_12345',
    transfer_timestamp: new Date().toISOString(),
    customer_info: {
      name: 'John Doe',
      account_id: 'ACCT-9876'
    }
  };

  console.log('🔵 Sending test POST request to Rewst webhook...');
  console.log('📍 Endpoint:', webhookUrl);
  console.log('📦 Payload:', JSON.stringify(testPayload, null, 2));
  console.log('');

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(testPayload)
    });

    console.log('✅ Response Status:', response.status, response.statusText);
    
    const responseText = await response.text();
    console.log('📄 Response Body:', responseText || '(empty)');
    
    if (response.ok) {
      console.log('');
      console.log('🎉 Test webhook sent successfully!');
      console.log('✓ The partner should now be able to see this test request on their end.');
    } else {
      console.log('');
      console.log('⚠️  Warning: Non-2xx response code. This may be expected if the partner hasn\'t set up their endpoint yet.');
    }
  } catch (error) {
    console.error('❌ Error sending webhook:', error.message);
    console.error('');
    console.error('This could mean:');
    console.error('  - Network connectivity issues');
    console.error('  - The webhook endpoint is not yet active');
    console.error('  - CORS or firewall restrictions');
  }
}

// Run the test
testRewstWebhook();
