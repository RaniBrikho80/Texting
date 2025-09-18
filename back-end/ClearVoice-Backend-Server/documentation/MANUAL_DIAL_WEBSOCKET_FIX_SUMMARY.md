# Manual Dial WebSocket URL Centralization Fix

## Overview
Centralized all hardcoded Ultravox WebSocket URLs throughout the codebase to use a configurable environment variable, improving maintainability and deployment flexibility.

## Problem
Multiple files contained hardcoded Ultravox WebSocket URLs (`wss://prod-voice-pgaenaxiea-uc.a.run.app`), making it difficult to:
- Switch between different environments (dev, staging, prod)
- Update the WebSocket endpoint without modifying multiple files
- Maintain consistency across the codebase

## Solution
Created a centralized helper function `buildUltravoxWebSocketUrl()` that:
- Uses the `ULTRAVOX_WEBSOCKET_URL` environment variable
- Falls back to the production URL if the environment variable is not set
- Constructs the full WebSocket URL with the call ID path

## Files Modified

### 1. `index.js`
- **Added**: `buildUltravoxWebSocketUrl()` helper function at the top of the file
- **Updated**: 4 hardcoded WebSocket URLs replaced with function calls:
  - Line ~1504: Manual dial WebSocket connection
  - Line ~3886: Call transfer WebSocket connection
  - Line ~4000: Another WebSocket connection instance
  - Line ~4100: Additional WebSocket usage

### 2. `debug-connect-action-timing.js`
- **Added**: `buildUltravoxWebSocketUrl()` helper function
- **Updated**: Debug logging to use the centralized URL builder
- **Fixed**: Hardcoded URL in console output replaced with dynamic URL

## Environment Configuration
The system uses the existing environment variable:
```
ULTRAVOX_WEBSOCKET_URL=wss://prod-voice-pgaenaxiea-uc.a.run.app
```

## Helper Function Implementation
```javascript
function buildUltravoxWebSocketUrl(callId) {
    const baseUrl = process.env.ULTRAVOX_WEBSOCKET_URL || 'wss://prod-voice-pgaenaxiea-uc.a.run.app';
    return `${baseUrl}/calls/${callId}/telephony`;
}
```

## Benefits
1. **Environment Flexibility**: Easy switching between different Ultravox environments
2. **Maintainability**: Single point of configuration for WebSocket URLs
3. **Consistency**: All WebSocket connections use the same URL construction logic
4. **Deployment Safety**: No hardcoded URLs that could break in different environments

## Testing
- Verified all hardcoded URLs have been replaced
- Confirmed environment variable is properly configured
- Function provides correct fallback behavior

## Impact
- **Manual Dial**: Now uses configurable WebSocket URL
- **Call Transfers**: Consistent URL handling
- **Debug Tools**: Accurate URL reporting
- **Future Development**: New WebSocket connections should use the helper function

This fix ensures that all Ultravox WebSocket connections are centrally managed and easily configurable across different deployment environments.