# Prompt for Updating AgentStatusManager Component

Update the AgentStatusManager React component to work with our backend server for softphone functionality. The backend now supports automatic phone number provisioning and softphone extensions for organizations.

## CRITICAL URL CHANGE REQUIRED:

The front-end is currently using `/ai/v1/` in API URLs, but the backend uses `/api/v1/`.
You must update all endpoint URLs from:
- `https://clearaivoice.com/ai/v1/manage-extension` to `https://clearaivoice.com/api/v1/manage-extension`
- `https://clearaivoice.com/ai/v1/device-status` to `https://clearaivoice.com/api/v1/device-status`
- `https://clearaivoice.com/ai/v1/twilio-token` to `https://clearaivoice.com/api/v1/twilio-token`
- `https://clearaivoice.com/ai/v1/agent-logout` to `https://clearaivoice.com/api/v1/device-status` (with offline status)

## Key Changes Required:

1. Change all API URLs from `/ai/v1/` to `/api/v1/`
2. Ensure proper handling of organization context with the X-Organization-ID header
3. Add support for receiving call transfers
4. Implement proper device status updates

## Existing Endpoints:

The backend already has the following endpoints:

1. `/api/v1/manage-extension` - POST - For extension registration
   ```javascript
   // Request body
   {
     email: user.email,
     extension: extensionData.extension
   }
   ```

2. `/api/v1/device-status` - POST - For device status updates
   ```javascript
   // Request body
   {
     agentId: user.email,
     deviceStatus: 'registered' | 'unregistered' | 'offline'
   }
   ```

3. `/api/v1/twilio-token` - GET - For token retrieval
   ```javascript
   // Query parameters
   ?agentEmail=<EMAIL>&clientName=<NAME>&extension=<EXTENSION>&organization_id=<ORGANIZATION_ID>
   ```

## Specific Modifications:

1. Update all fetch URLs from `/ai/v1/` to `/api/v1/`:
   ```javascript
   // BEFORE
   fetch('https://clearaivoice.com/ai/v1/manage-extension', {...})
   
   // AFTER
   fetch('https://clearaivoice.com/api/v1/manage-extension', {...})
   ```

2. Ensure all API requests include:
   - `Content-Type: application/json` header
   - `Authorization: Bearer <JWT_TOKEN>` header
   - `X-Organization-ID: <ORGANIZATION_ID>` header

3. Add call transfer handling:
   ```javascript
   device.on('incoming', (connection) => {
     // Handle incoming call transfer
     setHasActiveCall(true);
     
     // Accept the call automatically or provide UI for user to accept
     connection.accept();
     
     // When call ends
     connection.on('disconnect', () => {
       setHasActiveCall(false);
     });
   });
   ```

4. For agent logout, use the device-status endpoint with 'offline' status:
   ```javascript
   fetch('https://clearaivoice.com/api/v1/device-status', {
     method: 'POST',
     headers: {
       'Content-Type': 'application/json',
       'Authorization': `Bearer ${token}`,
       'X-Organization-ID': organizationId
     },
     body: JSON.stringify({
       agentId: user.email,
       deviceStatus: 'offline'
     })
   });
   ```

5. Add a visual indicator when a call transfer is received

6. Ensure the heartbeat mechanism works correctly to maintain agent availability

The backend automatically provisions phone numbers with area codes 810, 586, 248, or 313 when creating a new organization, and creates a default softphone extension (100) for the master admin.