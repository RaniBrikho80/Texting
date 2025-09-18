# Logging System Documentation

## Overview

This document describes the enhanced logging system implemented to improve debugging and reduce console noise for the transfer queue system.

## Features

- **Importance-based filtering**: Logs are categorized by importance level, allowing you to filter out less important messages
- **Category tagging**: Each log message is tagged with a category for better organization and filtering
- **Timestamp prefixing**: All logs include ISO timestamps to track event sequences
- **Visual indicators**: Different log levels use emoji prefixes for quick visual identification
- **Centralized configuration**: Log level settings are managed in a single configuration file

## Log Levels

The system defines five log levels, in order of increasing verbosity:

1. **CRITICAL (0)** 🔴
   - Critical errors, failures, and significant system issues
   - Always shown regardless of verbosity setting
   - Example: Failed database operations, system crashes

2. **IMPORTANT (1)** 🟠
   - Key system operations and state transitions
   - Example: Agent status changes, call transfers, queue processing

3. **INFO (2)** 🔵
   - General information about system operation
   - Example: Agent availability, call status updates

4. **DEBUG (3)** ⚪
   - Detailed debugging information
   - Example: Database operations, API calls

5. **TRACE (4)** 🔍
   - Extremely verbose logging of internal operations
   - Example: Heartbeat checks, routine monitoring operations

## Adjusting Verbosity

To change the logging verbosity:

1. Open `logging-config.js`
2. Modify the `CURRENT_LOG_LEVEL` value to one of the defined log levels
   ```javascript
   // Set to show only CRITICAL and IMPORTANT logs
   export const CURRENT_LOG_LEVEL = LOG_LEVELS.IMPORTANT;
   
   // Set to show all logs including TRACE
   export const CURRENT_LOG_LEVEL = LOG_LEVELS.TRACE;
   ```

## Logging Functions

The system provides helper functions for each log level:

```javascript
// Import the logging functions
import { LOG_LEVELS, CURRENT_LOG_LEVEL } from './logging-config.js';

// Log a critical error
logCritical('DATABASE', 'Failed to connect to Supabase', error);

// Log an important operation
logImportant('TRANSFER', 'Successfully transferred call to agent', {
  callId: 'CA123',
  agentId: 'agent@example.com'
});

// Log general information
logInfo('QUEUE', 'Found 3 calls waiting in queue');

// Log debug information
logDebug('API', 'Sending request to Twilio API', requestData);

// Log trace information
logTrace('HEARTBEAT', 'Agent heartbeat check', heartbeatData);
```

## Benefits

- **Reduced noise**: Only see the messages you care about by adjusting the log level
- **Better troubleshooting**: Critical issues are visually highlighted and always shown
- **Consistent format**: All logs follow the same structure for easier parsing
- **Easy to extend**: New categories can be added without changing the core system 