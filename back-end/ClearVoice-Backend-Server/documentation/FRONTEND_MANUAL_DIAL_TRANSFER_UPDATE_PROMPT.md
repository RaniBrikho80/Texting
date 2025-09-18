# Frontend Manual Dial Transfer Settings Update

## Overview
The backend is now ready to accept transfer settings for manual dial calls, but the frontend is not currently sending these parameters. This document describes how to update the frontend manual dial functionality to include transfer configuration options.

## Current Situation
The API currently receives this payload for manual dial:
```json
{
  "phoneNumber": "5868734576",
  "leadData": { "full_name": "Rani", "source": "Manual Entry" },
  "manualDial": true
}
```

## Required Changes
Update the manual dial API request to include transfer settings:
```json
{
  "phoneNumber": "5868734576",
  "leadData": { "full_name": "Rani", "source": "Manual Entry" },
  "manualDial": true,
  "transfer_mode": "softphone",     // or "phone"
  "transfer_number": "+1234567890"  // required when transfer_mode is "phone"
}
```

## Implementation Requirements

### 1. Update Manual Dial UI
Add transfer configuration options to the manual dial form/modal:

```jsx
// Add these fields to your manual dial component
<div className="transfer-settings">
  <label>
    <input
      type="radio"
      name="transferMode"
      value="softphone"
      checked={transferMode === 'softphone'}
      onChange={(e) => setTransferMode(e.target.value)}
    />
    Transfer to available agent (Softphone)
  </label>
  
  <label>
    <input
      type="radio"
      name="transferMode"
      value="phone"
      checked={transferMode === 'phone'}
      onChange={(e) => setTransferMode(e.target.value)}
    />
    Transfer to phone number
  </label>
  
  {transferMode === 'phone' && (
    <input
      type="tel"
      placeholder="Transfer phone number"
      value={transferNumber}
      onChange={(e) => setTransferNumber(e.target.value)}
      required
    />
  )}
</div>
```

### 2. Update API Call
Modify the make-call API request to include the transfer settings:

```javascript
const makeCall = async () => {
  const payload = {
    phoneNumber: phoneNumber,
    leadData: {
      full_name: fullName,
      source: 'Manual Entry'
    },
    manualDial: true,
    transfer_mode: transferMode,         // Add this
    transfer_number: transferNumber      // Add this (can be null for softphone mode)
  };

  try {
    const response = await fetch('/api/v1/make-call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId
      },
      body: JSON.stringify(payload)
    });
    
    // Handle response...
  } catch (error) {
    // Handle error...
  }
};
```

### 3. Default Values
- Default `transfer_mode` to `'softphone'`
- Default `transfer_number` to `null`
- Only send `transfer_number` when `transfer_mode` is `'phone'`

### 4. Validation
- When `transfer_mode` is `'phone'`, validate that `transfer_number` is provided and is a valid phone number
- Phone number should be in E.164 format (e.g., `+1234567890`) or a 10-digit US number

### 5. UI/UX Considerations
- The transfer settings could be in an "Advanced Options" section that can be expanded/collapsed
- Show clear labels explaining each option:
  - "Softphone" - Transfer to an available agent in the system
  - "Phone" - Transfer to a specific phone number
- Consider saving the user's preference for future calls

## Testing
After implementation, verify the backend is receiving the transfer settings by checking the logs:
```
Transfer settings in API request: {
  transfer_mode: 'phone',
  transfer_number: '+1234567890',
  hasTransferMode: true,
  hasTransferNumber: true,
  timestamp: '2025-07-19T21:29:15.375Z'
}
```

## API Response
The API will continue to return the same successful response:
```json
{
  "success": true,
  "message": "Manual AI call initiated successfully",
  "callSid": "CAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
}
```

## Notes
- The backend will default to `'softphone'` mode if transfer settings are not provided
- The transfer settings are stored with the call record and will be used when the transfer is initiated
- These settings only affect where the call is transferred, not the initial call behavior