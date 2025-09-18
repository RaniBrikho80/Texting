# Receptionist Incoming Call Configuration

## Current State
When you assign a phone number to a receptionist through the API, it:
1. Links the phone number to the receptionist in the database
2. Updates metadata to track the assignment
3. **Does NOT** automatically configure incoming call routing

## Manual Configuration Required

### For Twilio Numbers
You need to configure the Voice webhook URL in your Twilio console:

1. Go to Twilio Console > Phone Numbers > Manage > Active Numbers
2. Click on the phone number you assigned to the receptionist
3. In the Voice & Fax section, set:
   - **When a call comes in**: Webhook
   - **URL**: `https://your-domain.com/api/telephony/receptionist-webhook/incoming-call`
   - **HTTP Method**: POST

### For SignalWire Numbers
Similar process in SignalWire dashboard:

1. Go to SignalWire Space > Phone Numbers
2. Click on the phone number
3. Set the Voice URL to: `https://your-domain.com/api/telephony/receptionist-webhook/incoming-call`

## Automatic Configuration (Optional Enhancement)

To automatically configure webhooks when assigning a phone number, you can enhance the `assignPhoneNumber` method in ReceptionistService.js:

```javascript
async assignPhoneNumber(receptionistId, phoneNumberId) {
    try {
        // ... existing code ...

        // After successful assignment, configure webhook
        await this.configureIncomingCallWebhook(phoneNumberId, receptionistId);

        return {
            success: true,
            receptionist
        };
    } catch (error) {
        // ... error handling ...
    }
}

async configureIncomingCallWebhook(phoneNumberId, receptionistId) {
    try {
        // Get phone number details
        const { data: phoneNumber } = await this.supabase
            .from('phone_numbers')
            .select('*, carriers(*)')
            .eq('id', phoneNumberId)
            .single();

        const webhookUrl = `${process.env.BASE_URL}/api/telephony/receptionist-webhook/incoming-call`;

        // Configure based on carrier
        if (phoneNumber.carriers?.name === 'Twilio') {
            // Use Twilio API to update the phone number
            const twilio = require('twilio')(
                process.env.TWILIO_ACCOUNT_SID,
                process.env.TWILIO_AUTH_TOKEN
            );
            
            await twilio.incomingPhoneNumbers(phoneNumber.carrier_sid)
                .update({
                    voiceUrl: webhookUrl,
                    voiceMethod: 'POST'
                });
        } else if (phoneNumber.carriers?.name === 'SignalWire') {
            // Similar for SignalWire
            // ... SignalWire API configuration ...
        }

        // Update phone_numbers table to track webhook configuration
        await this.supabase
            .from('phone_numbers')
            .update({
                webhook_url: webhookUrl,
                webhook_method: 'POST',
                webhook_status: 'active'
            })
            .eq('id', phoneNumberId);

    } catch (error) {
        logError('Failed to configure webhook:', error);
        // Non-fatal error - assignment still succeeded
    }
}
```

## Webhook Endpoint

The incoming call webhook at `/api/telephony/receptionist-webhook/incoming-call` will:

1. Receive the incoming call notification from Twilio/SignalWire
2. Look up the receptionist configuration based on the called number
3. Initialize an Ultravox session with the receptionist's settings
4. Return TwiML/SWML to connect the call to Ultravox

## Testing Incoming Calls

Once configured:
1. Call the assigned phone number
2. The webhook should receive the call
3. Ultravox will handle the conversation using the receptionist's configuration
4. Check logs at `/var/log/receptionist-calls.log` for debugging

## Environment Variables Required

```bash
# Your server's public URL
BASE_URL=https://your-domain.com

# Twilio credentials (if using Twilio)
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token

# SignalWire credentials (if using SignalWire)
SIGNALWIRE_PROJECT_ID=your_project_id
SIGNALWIRE_API_TOKEN=your_api_token
SIGNALWIRE_SPACE_URL=your-space.signalwire.com
```

## Troubleshooting

If incoming calls aren't working:

1. **Check webhook URL is accessible**: 
   ```bash
   curl -X POST https://your-domain.com/api/telephony/receptionist-webhook/incoming-call
   ```

2. **Verify phone number assignment**:
   ```sql
   SELECT rc.*, pn.phone_number, pn.webhook_url 
   FROM receptionist_configs rc
   JOIN phone_numbers pn ON rc.phone_number_id = pn.id
   WHERE rc.id = 'your-receptionist-id';
   ```

3. **Check carrier webhook configuration**:
   - Log into Twilio/SignalWire console
   - Verify the webhook URL is set correctly
   - Check for any webhook errors in their dashboard

4. **Review server logs**:
   ```bash
   tail -f /var/log/receptionist-webhooks.log