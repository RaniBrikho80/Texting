# Unified Concurrency Management System

## Overview

The Unified Concurrency Management System is a robust solution that consolidates all call concurrency management into a single, intelligent service. It handles rate limiting, 429 error responses, queue management, and multi-campaign orchestration while ensuring optimal performance.

## Key Features

### 1. **Unified Management**
- Single service manages both Twilio and Ultravox concurrency
- Consistent API for all call types
- Centralized monitoring and statistics

### 2. **Intelligent Rate Limiting**
- Respects Twilio's 3 calls/second limit
- Adaptive rate limiting based on provider responses
- Automatic slowdown when approaching limits

### 3. **429 Error Handling**
- Exponential backoff with configurable recovery
- Reduces concurrent limits temporarily
- Pauses affected organization's calls
- Gradual recovery as success rate improves

### 4. **Multi-Campaign Support**
- Per-campaign concurrency tracking
- Campaign-specific statistics
- Fair resource allocation across campaigns

### 5. **Queue Management**
- FIFO queue for Twilio calls
- Automatic retry with backoff
- Stale call removal (5-minute timeout)
- Priority handling for different organizations

## Architecture

```
┌─────────────────────────────────────┐
│   UnifiedConcurrencyManager         │
├─────────────────────────────────────┤
│ • Global Limits (200 concurrent)    │
│ • Ultravox Limits (50 concurrent)   │
│ • Twilio Rate Limit (3/sec)         │
│ • Per-Org Limits (configurable)     │
│ • Per-Campaign Limits (configurable)│
└─────────────────────────────────────┘
           │              │
           ▼              ▼
    ┌──────────┐    ┌──────────┐
    │  Twilio  │    │ Ultravox │
    │  Queue   │    │  Direct  │
    └──────────┘    └──────────┘
```

## API Methods

### 1. **canMakeCall(options)**
Check if a call can be made given current limits.

```javascript
const availability = await unifiedConcurrencyManager.canMakeCall({
    organizationId: 'org-123',
    campaignId: 'campaign-456',
    isUltravox: true
});
// Returns: { canMakeCall: true/false, reason: string, details: {...} }
```

### 2. **makeTwilioCall(organizationId, campaignId, callback)**
Queue a Twilio call respecting rate limits.

```javascript
const result = await unifiedConcurrencyManager.makeTwilioCall(
    'org-123',
    'campaign-456',
    async () => {
        // Your Twilio call logic here
        return twilioClient.calls.create({...});
    }
);
```

### 3. **makeUltravoxCall(organizationId, campaignId, callback)**
Make an Ultravox call with concurrency checking.

```javascript
const result = await unifiedConcurrencyManager.makeUltravoxCall(
    'org-123',
    'campaign-456',
    async () => {
        // Your Ultravox call logic here
        return ultravoxClient.createCall({...});
    }
);
```

### 4. **onProviderRateLimit(provider, organizationId, retryAfterMs, options)**
Handle 429 rate limit errors from providers.

```javascript
await unifiedConcurrencyManager.onProviderRateLimit(
    'ultravox',
    'org-123',
    60000, // Retry after 60 seconds
    { campaignId: 'campaign-456' }
);
```

### 5. **onUltravoxSuccess(organizationId, options)**
Report successful Ultravox calls for recovery tracking.

```javascript
await unifiedConcurrencyManager.onUltravoxSuccess('org-123');
```

### 6. **getStatistics()**
Get comprehensive system statistics.

```javascript
const stats = await unifiedConcurrencyManager.getStatistics();
// Returns detailed statistics including:
// - Global usage
// - Ultravox usage and 429 status
// - Queue status
// - Per-organization breakdown
// - Per-campaign breakdown
```

## Configuration

### Environment Variables
```bash
# Global limits
GLOBAL_MAX_CONCURRENT_CALLS=200

# Ultravox limits
ULTRAVOX_MAX_CONCURRENT_CALLS=50

# Twilio rate limit
TWILIO_CALLS_PER_SECOND=3

# Cache TTL
CONCURRENCY_CACHE_TTL_MS=5000
```

### Organization-Specific Limits
Set in the `organizations` table:
- `autodialer_max_concurrent_calls`: Maximum concurrent calls for the organization

### Campaign-Specific Limits
Set in the `campaigns` table:
- `max_concurrent_calls`: Maximum concurrent calls for the campaign

## 429 Error Recovery Strategy

When an Ultravox 429 error occurs:

1. **Immediate Response**
   - Mark 429 as active
   - Set backoff period
   - Pause organization's queued calls

2. **Graduated Slowdown**
   - 1st 429: 80% throughput
   - 2nd 429: 50% throughput
   - 3rd+ 429: 20% throughput

3. **Concurrent Limit Reduction**
   - Reduce max Ultravox calls by 20%
   - Never go below 10 concurrent

4. **Recovery Process**
   - After 5 consecutive successes: Start recovery
   - Gradually increase throughput (20% at a time)
   - After 10 successes: Full recovery

## Usage Examples

### Example 1: Simple Call Flow
```javascript
// Check availability first
const canCall = await unifiedConcurrencyManager.canMakeCall({
    organizationId: 'org-123',
    campaignId: 'campaign-456',
    isUltravox: false
});

if (canCall.canMakeCall) {
    // Make the call
    const result = await unifiedConcurrencyManager.makeTwilioCall(
        'org-123',
        'campaign-456',
        async () => {
            return await twilioClient.calls.create({
                to: '+1234567890',
                from: '+0987654321',
                url: 'https://example.com/twiml'
            });
        }
    );
}
```

### Example 2: Handling 429 Errors
```javascript
try {
    const result = await unifiedConcurrencyManager.makeUltravoxCall(
        'org-123',
        'campaign-456',
        async () => {
            return await ultravoxClient.createCall({...});
        }
    );
    
    // Report success
    await unifiedConcurrencyManager.onUltravoxSuccess('org-123');
    
} catch (error) {
    if (error.statusCode === 429) {
        // Handle rate limit
        const retryAfter = error.headers?.['retry-after'] || 60;
        await unifiedConcurrencyManager.onProviderRateLimit(
            'ultravox',
            'org-123',
            retryAfter * 1000,
            { campaignId: 'campaign-456' }
        );
    }
    throw error;
}
```

### Example 3: Campaign Integration
```javascript
// In CampaignEngine
async processCampaignCalls(campaignId, leads) {
    for (const lead of leads) {
        // Queue the call
        await unifiedConcurrencyManager.makeTwilioCall(
            lead.organizationId,
            campaignId,
            async () => {
                // Initiate the call
                const twilioCall = await this.initiateCall(lead);
                
                // Then create Ultravox session
                await unifiedConcurrencyManager.makeUltravoxCall(
                    lead.organizationId,
                    campaignId,
                    async () => {
                        return await this.createUltravoxSession(twilioCall);
                    }
                );
            }
        );
    }
}
```

## Migration Guide

### From Old System to Unified System

1. **Replace ConcurrencyGuard imports:**
```javascript
// Old
import ConcurrencyGuard from './services/ConcurrencyGuard.js';
import UltravoxConcurrencyGuard from './services/UltravoxConcurrencyGuard.js';

// New
import unifiedConcurrencyManager from './services/UnifiedConcurrencyManager.js';
```

2. **Update call initiation:**
```javascript
// Old
if (await concurrencyGuard.canMakeCall(organizationId)) {
    await concurrencyGuard.incrementConcurrentCalls(organizationId);
    try {
        const call = await makeCall();
        await concurrencyGuard.decrementConcurrentCalls(organizationId);
    } catch (error) {
        await concurrencyGuard.decrementConcurrentCalls(organizationId);
        throw error;
    }
}

// New
await unifiedConcurrencyManager.makeTwilioCall(
    organizationId,
    campaignId,
    async () => makeCall()
);
```

3. **Update Ultravox handling:**
```javascript
// Old
const reservation = await ultravoxConcurrencyGuard.reserveCallSlot(organizationId);
if (reservation.success) {
    try {
        const call = await createUltravoxCall();
    } finally {
        await ultravoxConcurrencyGuard.releaseCallSlot(organizationId);
    }
}

// New
await unifiedConcurrencyManager.makeUltravoxCall(
    organizationId,
    campaignId,
    async () => createUltravoxCall()
);
```

## Monitoring and Debugging

### Logging
The system logs key events:
- Queue status when processing
- 429 error handling
- Recovery progress
- Statistics updates

### Metrics to Monitor
1. **Queue Length**: Should stay manageable (<100)
2. **429 Count**: Track frequency of rate limits
3. **Success Rate**: Monitor per-campaign success
4. **Utilization**: Check global and Ultravox usage

### Debug Commands
```javascript
// Get current statistics
const stats = await unifiedConcurrencyManager.getStatistics();
console.log(JSON.stringify(stats, null, 2));

// Check specific organization availability
const availability = await unifiedConcurrencyManager.canMakeCall({
    organizationId: 'org-123',
    isUltravox: true
});
console.log('Can make call:', availability);
```

## Best Practices

1. **Always use the manager** - Don't bypass for direct calls
2. **Report all 429 errors** - Essential for adaptive limiting
3. **Report successes** - Helps with recovery tracking
4. **Set reasonable limits** - Configure per-org and per-campaign limits
5. **Monitor queue length** - High queue indicates capacity issues
6. **Handle errors gracefully** - Implement proper error handling
7. **Test rate limiting** - Verify behavior under load

## Troubleshooting

### Common Issues

1. **Calls being rejected despite capacity**
   - Check if in 429 backoff period
   - Verify organization/campaign limits
   - Check global limits

2. **Queue growing indefinitely**
   - Verify Twilio credentials
   - Check for systematic failures
   - Monitor error rates

3. **Slow recovery from 429**
   - Ensure success reporting
   - Check consecutive success threshold
   - Monitor Ultravox response times

4. **Uneven campaign processing**
   - Review campaign priorities
   - Check per-campaign limits
   - Monitor queue distribution

## Future Enhancements

1. **Priority Queuing** - High-priority campaigns/organizations
2. **Dynamic Limit Adjustment** - ML-based limit optimization
3. **Predictive Scaling** - Anticipate load patterns
4. **Multi-Region Support** - Distribute load geographically
5. **WebSocket Notifications** - Real-time status updates
6. **Historical Analytics** - Long-term performance tracking