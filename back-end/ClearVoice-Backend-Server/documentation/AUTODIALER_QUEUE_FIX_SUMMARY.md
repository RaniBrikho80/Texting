# Autodialer Queue Stale Reference Fix - Implementation Summary

## Problem Description

The autodialer system was experiencing foreign key constraint violations when attempting to process leads that had been manually deleted from the database. The root cause was that the autodialer maintains an in-memory queue (`callQueue`) that caches lead references, but this queue wasn't being synchronized when leads were deleted from the database.

### Error Pattern
```
Key (lead_id)=(a1642831-86d3-451e-8684-57c5d89295c5) is not present in table "leads"
insert or update on table "calls" violates foreign key constraint "calls_lead_id_fkey"
```

## Root Cause Analysis

1. **Stale Queue References**: The autodialer's `callQueue` contained cached lead objects with IDs that no longer existed in the database
2. **Missing Queue Management**: No mechanism existed to clear or update the queue when leads were deleted
3. **Foreign Key Constraint Violations**: When processing cached leads, the system attempted to create call records with invalid `lead_id` references

## Implemented Solutions

### 1. Queue Management Methods (autodialer.js)

Added two new methods to the Autodialer class:

#### `clearQueueForOrganization(organization_id)`
- Clears the entire call queue for an organization
- Used when campaigns are deleted or leads are bulk replaced
- Includes safety checks for uninitialized autodialer

#### `removeLeadsFromQueue(organization_id, leadIds)`
- Removes specific leads from the queue by ID
- Used when individual leads are deleted
- Filters queue to remove only specified lead IDs

**Key Features:**
- Null safety checks for uninitialized autodialer
- Proper logging for debugging and monitoring
- Graceful handling of edge cases (empty arrays, missing configs)

### 2. Campaign Deletion Integration (campaign-routes.js)

Modified the campaign deletion endpoint to clear the autodialer queue:

```javascript
// Clear the autodialer queue to prevent stale lead references
try {
    const clearedCount = clearQueueForOrganization(organization_id);
    logInfo('CampaignRoutes', `Cleared ${clearedCount} leads from autodialer queue`);
} catch (queueError) {
    logError('CampaignRoutes', `Failed to clear autodialer queue`, queueError);
    // Don't fail the campaign deletion if queue clearing fails
}
```

### 3. Lead Upload Integration (leads.js)

Modified the `storeLeadsInSupabase` function to clear the queue before deleting existing leads:

```javascript
// Clear the autodialer queue before deleting leads to prevent stale references
try {
    const clearedCount = clearQueueForOrganization(organization_id);
    console.log(`[LEAD_UPLOAD] Cleared ${clearedCount} leads from autodialer queue`);
} catch (queueError) {
    console.error(`[LEAD_UPLOAD] Failed to clear autodialer queue:`, queueError);
    // Don't fail the lead upload if queue clearing fails
}
```

### 4. Call Record Validation (transfers.js)

Enhanced the `addCall` method to validate lead existence before creating call records:

```javascript
// Validate lead exists before creating call record to prevent foreign key constraint violations
let validatedLeadId = null;
if (leadData?.id) {
    const { data: leadExists } = await supabase
        .from('leads')
        .select('id')
        .eq('id', leadData.id)
        .eq('organization_id', organization_id)
        .maybeSingle();
    
    if (leadExists) {
        validatedLeadId = leadData.id;
    } else {
        logError('ADD_CALL', `Lead ${leadData.id} no longer exists in database - creating call without lead reference`);
    }
}

// Use validatedLeadId instead of leadData?.id in the insert
```

## Error Handling Strategy

### Graceful Degradation
- Queue clearing failures don't prevent core operations (campaign deletion, lead upload)
- Missing leads result in calls without lead references rather than system failures
- Comprehensive logging for debugging and monitoring

### Safety Checks
- Autodialer initialization state validation
- Lead existence verification before foreign key operations
- Null/undefined parameter handling

## Operational Benefits

### 1. System Resilience
- Prevents foreign key constraint violations
- Handles manual database modifications gracefully
- Maintains system stability during edge cases

### 2. Data Integrity
- Ensures call records can always be created
- Maintains referential integrity in the database
- Prevents orphaned references in the autodialer queue

### 3. Debugging Support
- Comprehensive logging for queue operations
- Clear error messages for troubleshooting
- Metadata tracking for lead validation status

## Testing Scenarios

### Scenario 1: Manual Lead Deletion
1. User manually deletes leads from Supabase
2. Autodialer attempts to process cached leads
3. System validates lead existence and creates calls without lead references
4. No foreign key constraint violations occur

### Scenario 2: Campaign Deletion
1. User deletes a campaign
2. System clears autodialer queue for the organization
3. Autodialer stops processing
4. No stale references remain in memory

### Scenario 3: Lead Upload (Replace)
1. User uploads new leads to replace existing ones
2. System clears autodialer queue before deleting old leads
3. New leads are inserted and queue is repopulated
4. No stale references from previous leads

## Monitoring and Logging

### Queue Operations
- `[QUEUE_CLEAR]` - Full queue clearing operations
- `[QUEUE_CLEANUP]` - Selective lead removal operations
- `[LEAD_UPLOAD]` - Lead upload queue management

### Call Validation
- `[ADD_CALL]` - Call record creation with lead validation
- Lead validation status in call metadata

### Error Tracking
- Queue operation failures (non-blocking)
- Lead validation failures
- Foreign key constraint prevention

## Future Enhancements

### Automatic Queue Synchronization
- Periodic queue validation against database state
- Automatic removal of stale references
- Queue health monitoring

### Performance Optimization
- Batch lead validation for large queues
- Efficient queue filtering algorithms
- Memory usage optimization

### Advanced Error Recovery
- Automatic queue rebuilding from database
- Lead reference repair mechanisms
- Enhanced error reporting and alerting