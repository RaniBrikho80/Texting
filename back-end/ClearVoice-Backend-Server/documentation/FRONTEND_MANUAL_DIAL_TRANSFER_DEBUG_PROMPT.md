# Frontend Manual Dial Transfer Settings - Debugging Guide

## Problem
The backend logs show that the frontend is NOT sending transfer settings with manual dial requests, despite claims that it has been implemented.

## Current Backend Logs
```
api POST /api/v1/make-call
api Request payload: {
  phoneNumber: '5868734576',
  leadData: { full_name: 'Rani', source: 'Manual Entry' },
  manualDial: true
}
Transfer settings in API request: {
  transfer_mode: 'not provided',
  transfer_number: 'not provided',
  hasTransferMode: false,
  hasTransferNumber: false,
  timestamp: '2025-07-19T21:33:09.576Z'
}
```

## Expected API Payload
The backend expects this structure:
```json
{
  "phoneNumber": "5868734576",
  "leadData": { 
    "full_name": "Rani", 
    "source": "Manual Entry" 
  },
  "manualDial": true,
  "transfer_mode": "softphone",     // MISSING!
  "transfer_number": null           // MISSING!
}
```

## Debugging Steps

### 1. Check the API Call Function
Look for where the API call is made (likely in `App.tsx` or a service file). The payload construction should include transfer settings:

```javascript
const payload = {
  phoneNumber: phoneNumber,
  leadData: {
    full_name: fullName,
    source: 'Manual Entry'
  },
  manualDial: true,
  transfer_mode: transferMode,      // ADD THIS
  transfer_number: transferNumber   // ADD THIS
};
```

### 2. Verify State Variables
Ensure the transfer settings state variables exist and are being passed correctly:
- Check if `transferMode` and `transferNumber` state variables are defined
- Verify they're being passed from `ManualDialModal` to the parent component
- Confirm they're included in the API call function

### 3. Common Issues to Check

#### Issue 1: State Not Being Passed
If using a modal component, ensure the transfer settings are passed up to the parent:
```jsx
// In ManualDialModal
onDial({
  phoneNumber,
  leadData,
  transferMode,      // Make sure these are included
  transferNumber
})

// In parent component (App.tsx)
const handleManualDial = async (dialData) => {
  const payload = {
    phoneNumber: dialData.phoneNumber,
    leadData: dialData.leadData,
    manualDial: true,
    transfer_mode: dialData.transferMode,      // Use the passed data
    transfer_number: dialData.transferNumber
  };
  // ... make API call
}
```

#### Issue 2: Wrong Property Names
Make sure the property names match what the backend expects:
- Backend expects: `transfer_mode` (with underscore)
- NOT: `transferMode` (camelCase)
- Backend expects: `transfer_number` (with underscore)
- NOT: `transferNumber` (camelCase)

#### Issue 3: Conditional Logic Preventing Inclusion
Check if there's any conditional logic that might prevent including transfer settings:
```javascript
// WRONG - only includes if phone mode
if (transferMode === 'phone') {
  payload.transfer_mode = transferMode;
  payload.transfer_number = transferNumber;
}

// CORRECT - always include transfer_mode
payload.transfer_mode = transferMode || 'softphone';
payload.transfer_number = transferMode === 'phone' ? transferNumber : null;
```

### 4. Add Debug Logging
Add console.log statements to trace the data flow:

```javascript
// In ManualDialModal
console.log('ManualDialModal - Transfer settings:', { transferMode, transferNumber });

// In the API call function
console.log('API Payload being sent:', payload);
console.log('Transfer settings in payload:', {
  transfer_mode: payload.transfer_mode,
  transfer_number: payload.transfer_number
});
```

### 5. Network Tab Verification
1. Open browser DevTools → Network tab
2. Make a manual dial call
3. Find the `/api/v1/make-call` request
4. Check the Request Payload
5. Verify if `transfer_mode` and `transfer_number` are present

## Quick Fix Template
If the transfer settings UI exists but data isn't being sent, here's a quick fix:

```javascript
// In the function that makes the API call
const makeManualCall = async (dialData) => {
  // Extract all needed data
  const {
    phoneNumber,
    leadData,
    transferMode = 'softphone',  // Default value
    transferNumber = null
  } = dialData;

  // Build payload with correct property names
  const payload = {
    phoneNumber: phoneNumber,
    leadData: leadData,
    manualDial: true,
    transfer_mode: transferMode,      // Note the underscore!
    transfer_number: transferNumber   // Note the underscore!
  };

  // Debug log
  console.log('Sending manual dial request with payload:', payload);

  // Make the API call
  const response = await fetch('/api/v1/make-call', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'X-Organization-ID': organizationId
    },
    body: JSON.stringify(payload)
  });

  // ... handle response
};
```

## Testing After Fix
After implementing the fix, the backend logs should show:
```
Transfer settings in API request: {
  transfer_mode: 'softphone',
  transfer_number: 'null',
  hasTransferMode: true,
  hasTransferNumber: true,
  timestamp: '2025-07-19T21:33:09.576Z'
}
```

## Important Notes
1. The backend is ready and working - it's only waiting for the frontend to send the data
2. The transfer settings default to 'softphone' mode if not provided
3. The property names must use underscores (`transfer_mode`, `transfer_number`) not camelCase
4. Always include `transfer_mode`, only include `transfer_number` when mode is 'phone'