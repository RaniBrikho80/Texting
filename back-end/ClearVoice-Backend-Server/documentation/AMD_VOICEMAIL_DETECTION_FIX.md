# AMD Voicemail Detection Fix

## Problem Identified
Calls going to voicemail were being incorrectly classified as "human" instead of "voicemail", causing:
- Unnecessary Ultravox call costs for voicemail interactions
- Poor campaign analytics and lead management
- Wasted agent time on non-human interactions

## Root Cause Analysis
The AMD (Answering Machine Detection) settings were too aggressive:

### Previous Settings (Problematic):
- **`machineDetectionSpeechThreshold: 2400ms`** - TOO HIGH
- **`machineDetectionTimeout: 6000ms`** - TOO LONG
- **Inconsistent settings** across different call types

### Why This Caused Issues:
When voicemail greetings play with pauses (e.g., "Hi, you've reached John... *2+ second pause* ...please leave a message"), the AMD system would:
1. Wait 2400ms for continuous speech
2. If there was a pause longer than 2400ms, classify it as "human"
3. Incorrectly route voicemail calls to expensive Ultravox processing

## Solution Implemented

### New Conservative AMD Settings (Applied Consistently):
```javascript
machineDetection: 'Enable',
asyncAmd: 'false', // Synchronous - blocks until detection complete
machineDetectionTimeout: 4000, // 4 seconds max detection time (conservative)
machineDetectionSpeechThreshold: 1200, // Human detection threshold - conservative 1200ms to catch voicemail pauses
machineDetectionSilenceTimeout: 2000 // Silence detection timeout (min 2000ms)
```

### Key Changes:
1. **Reduced `machineDetectionSpeechThreshold` from 2400ms to 1200ms**
   - Now detects voicemail pauses more accurately
   - Less likely to misclassify voicemail as human

2. **Reduced `machineDetectionTimeout` from 6000ms to 4000ms**
   - Faster detection with less opportunity for misclassification
   - More conservative approach

3. **Standardized settings across all call types**
   - Manual calls ([`index.js`](index.js:928))
   - Campaign calls ([`autodialer.js`](autodialer.js:778) and [`autodialer.js`](autodialer.js:1249))
   - Scheduled calls ([`scheduler-processor.js`](scheduler-processor.js:166))

## Files Modified
- [`index.js`](index.js:924-929) - Manual call AMD settings
- [`autodialer.js`](autodialer.js:774-779) - Manual autodialer AMD settings
- [`autodialer.js`](autodialer.js:1245-1250) - Campaign call AMD settings
- [`scheduler-processor.js`](scheduler-processor.js:162-167) - Scheduled call AMD settings

## Expected Results
1. **Improved Voicemail Detection**: Voicemail calls will be correctly classified as "machine" instead of "human"
2. **Cost Savings**: Reduced Ultravox call costs by avoiding AI processing for voicemail
3. **Better Campaign Analytics**: More accurate lead disposition tracking
4. **Consistent Behavior**: All call types now use the same conservative AMD settings

## Technical Details

### AMD Detection Logic:
- **Human Detection**: Continuous speech for 1200ms+ without long pauses
- **Machine Detection**: Speech patterns with pauses longer than 1200ms or typical voicemail characteristics
- **Timeout**: Maximum 4 seconds to make determination

### Twilio AMD Parameters:
- `machineDetection: 'Enable'` - Enables synchronous AMD
- `asyncAmd: 'false'` - Blocks call until AMD completes
- `machineDetectionTimeout: 4000` - Max time to spend on detection
- `machineDetectionSpeechThreshold: 1200` - Threshold for human vs machine speech patterns
- `machineDetectionSilenceTimeout: 2000` - Silence detection timeout

## Monitoring
Monitor the following metrics to validate the fix:
1. **AMD Result Distribution**: Should see more "machine_start", "machine_end_beep", "machine_end_silence" results
2. **Ultravox Call Volume**: Should decrease for voicemail interactions
3. **Campaign Disposition Accuracy**: Better "voicemail" vs "human" classification
4. **Cost Metrics**: Reduced Ultravox usage costs

## Rollback Plan
If issues arise, revert to previous settings:
```javascript
machineDetectionTimeout: 6000,
machineDetectionSpeechThreshold: 2400,
```

However, this is not recommended as it will restore the voicemail misclassification issue.