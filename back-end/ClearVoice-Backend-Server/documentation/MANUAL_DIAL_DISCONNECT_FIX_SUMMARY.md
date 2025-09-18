# Manual Dial Disconnect Fix Summary

## Problem
Manual dials were disconnecting after answering the call due to a duplicate key constraint error in the `addCall` method of the `transfers.js` file.

## Root Cause
The issue occurred when:
1. Twilio webhook creates a call record with a `call_sid`
2. The `addCall` method tries to insert the same `call_sid` again
3. This triggers a PostgreSQL unique constraint violation (error code 23505)
4. The error was not properly handled, causing the call to fail

## Solution
Modified the `addCall` method in [`transfers.js`](transfers.js:1481-1550) to implement proper duplicate key handling:

### Key Changes:
1. **Graceful Duplicate Handling**: When a duplicate key error (23505) occurs, instead of throwing an error, the system now updates the existing record
2. **Selective Updates**: Only updates fields that need to be set (ultravox_call_id, lead_id, metadata)
3. **Proper Logging**: Added informative logging when duplicate keys are detected
4. **Data Preservation**: Existing call data is preserved while adding new information

### Implementation Details:
```javascript
// Try to insert first
let { data, error: supabaseError } = await supabase.from('calls').insert(...)

// If insert failed due to duplicate key, update the existing record
if (supabaseError && supabaseError.code === '23505') {
    // Update existing record with new data
    const { data: updateResult, error: updateError } = await supabase
        .from('calls')
        .update(updateData)
        .eq('call_sid', callSid)
        .eq('organization_id', organization_id)
        .select()
        .single();
}
```

## Testing
Created [`test-manual-dial-fix.js`](test-manual-dial-fix.js) to verify the fix:
- ✅ Simulates duplicate key scenario
- ✅ Verifies proper update handling
- ✅ Confirms data integrity
- ✅ Tests cleanup functionality

## Test Results
```
=== Testing Manual Dial Fix ===
1. Inserting initial call record...
✅ Initial call inserted: 161208
2. Simulating addCall with duplicate call_sid...
✅ Duplicate key detected, updating existing record...
✅ Call updated successfully
3. Verifying final call state...
✅ Final call state verified
4. Cleaning up test data...
✅ Test completed successfully!
```

## Impact
- **Fixed**: Manual dials no longer disconnect after answering
- **Improved**: Better error handling for database constraints
- **Enhanced**: More robust call record management
- **Maintained**: Backward compatibility with existing functionality

## Files Modified
1. [`transfers.js`](transfers.js) - Updated `addCall` method with duplicate key handling
2. [`test-manual-dial-fix.js`](test-manual-dial-fix.js) - Created comprehensive test suite

## Deployment Notes
- No database schema changes required
- No breaking changes to existing API
- Safe to deploy immediately
- Recommended to monitor call logs for the first few hours after deployment