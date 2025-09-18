# Special Phone Numbers Configuration

## Overview
The system has special phone number routing with custom voice configurations for specific DIDs.

## Configured Special Numbers

### 1. Master Account Number: 586-500-7167
- **Organization**: Mike Morse (ID: `4042b82a-6abe-4f72-bffc-5ad658ada6ce`)
- **Purpose**: Routes all calls to Mike Morse organization
- **Voice**: Default organization voice

### 2. Kyle Voice Number: 586-327-6598
- **Organization**: Mike Morse (ID: `4042b82a-6abe-4f72-bffc-5ad658ada6ce`)
- **Voice Override**: Kyle (male voice)
- **Voice ID**: `Conversationalist-English`
- **Description**: Professional male voice with clear articulation

### 3. Sophia Voice Number: 586-331-6958
- **Organization**: Mike Morse (ID: `4042b82a-6abe-4f72-bffc-5ad658ada6ce`)
- **Voice Override**: Sophia (female voice)  
- **Voice ID**: `e5562b04-3d9b-401d-95de-27817ef40083`
- **Description**: Friendly female voice with warm tone

## Implementation Details

The special handling is implemented in `/src/domains/agents/services/ai-agents.js`:

1. **Phone Number Detection**: The system normalizes incoming phone numbers to E.164 format
2. **Organization Routing**: Special numbers are routed to specific organizations
3. **Voice Override**: For 586-327-6598 and 586-331-6958, the agent's voice is overridden before creating the Ultravox call

## How It Works

When an inbound call comes to one of these special numbers:

1. The system checks if the called number matches any special configuration
2. If matched, it:
   - Routes to the designated organization
   - Overrides the agent's voice setting (for voice-specific numbers)
   - Logs the special handling for debugging
3. The call proceeds with the customized configuration

## Testing

To test these special numbers:

1. Configure your Twilio webhook to point to: `https://your-domain.com/api/v1/agents/incoming-call`
2. Call one of the special numbers
3. Verify in logs that:
   - The correct organization is selected
   - The correct voice is being used
   - The call is successfully connected

## Adding New Special Numbers

To add a new special number:

1. Edit `/src/domains/agents/services/ai-agents.js`
2. Add a new condition in the phone number detection section
3. Optionally add voice override in the voice configuration section
4. Update this documentation

## Available Voices

Current voices in the system:
- **Kyle** (`Conversationalist-English`): Male, professional
- **Sophia** (`e5562b04-3d9b-401d-95de-27817ef40083`): Female, friendly

## Monitoring

Monitor special number usage through:
- Application logs (search for "Special number" or "routed with")
- Ultravox call logs (check voice_id in metadata)
- Twilio call logs

## Future Enhancements

Potential improvements:
1. Store special number configurations in database instead of hardcoding
2. Add admin UI for managing special numbers
3. Support multiple organizations per special number
4. Add time-based routing (business hours vs after hours)
5. Support custom prompts per special number