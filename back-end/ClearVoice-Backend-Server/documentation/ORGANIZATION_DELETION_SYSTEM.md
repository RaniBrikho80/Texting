# Organization Deletion System Documentation

## Overview

The Organization Deletion System provides a comprehensive solution for removing organizations from the ClearVoice platform, including all associated data and Twilio resources. The system supports multiple deletion modes to accommodate different business requirements.

## Features

### Deletion Modes

1. **Soft Delete** (Default)
   - Marks organization status as 'deleted'
   - Preserves all data for potential recovery
   - Closes Twilio subaccount
   - Recommended for most cases

2. **Hard Delete**
   - Permanently removes all organization data
   - Releases all Twilio resources
   - Cannot be undone
   - Use with extreme caution

3. **Archive Mode**
   - Exports all organization data before deletion
   - Performs soft delete after export
   - Provides data backup for compliance/records

### Safety Features

- **Pre-deletion Checks**
  - Prevents deletion if active campaigns exist
  - Blocks deletion if calls are in progress
  - Can be overridden with `force=true` parameter

- **Comprehensive Cleanup**
  - Releases all Twilio phone numbers
  - Deletes TwiML applications
  - Removes API keys
  - Closes Twilio subaccount
  - Cleans up all related database records

- **Audit Trail**
  - Logs all deletion activities
  - Records who performed the deletion
  - Tracks deletion results and any errors

## API Endpoint

### DELETE /api/v1/organizations/:orgId

Deletes an organization with comprehensive cleanup of all associated resources.

**Authorization:** Requires `organizations:delete` permission (Master Administrator only)

**Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| orgId | string (path) | required | UUID of the organization to delete |
| mode | string (query) | "soft" | Deletion mode: "soft", "hard", or "archive" |
| force | boolean (query) | false | Skip safety checks if true |
| exportData | boolean (query) | false/true* | Export data before deletion (*true for hard mode) |

**Example Requests:**

```bash
# Soft delete (default)
DELETE /api/v1/organizations/123e4567-e89b-12d3-a456-426614174000

# Hard delete with data export
DELETE /api/v1/organizations/123e4567-e89b-12d3-a456-426614174000?mode=hard&exportData=true

# Archive mode (export then soft delete)
DELETE /api/v1/organizations/123e4567-e89b-12d3-a456-426614174000?mode=archive

# Force deletion (skip safety checks)
DELETE /api/v1/organizations/123e4567-e89b-12d3-a456-426614174000?force=true
```

**Response Format:**

```json
{
  "success": true,
  "message": "Organization ACME Corp (123e4567-e89b-12d3-a456-426614174000) has been soft deleted",
  "deletionMode": "soft",
  "timestamp": "2025-01-08T22:30:00Z",
  "results": {
    "steps": {
      "fetchOrganization": { "success": true },
      "safetyChecks": { 
        "success": true, 
        "details": { "safe": true, "reason": null }
      },
      "twilioCleanup": {
        "success": true,
        "details": {
          "phoneNumbersFound": 3,
          "phoneNumbersReleased": 3,
          "twimlAppDeleted": true,
          "apiKeyDeleted": true,
          "subaccountClosed": true
        }
      },
      "softDelete": {
        "success": true,
        "details": { "status": "deleted" }
      }
    }
  }
}
```

**Error Response (409 - Conflict):**

```json
{
  "error": "Cannot delete organization due to active resources",
  "details": {
    "activeCampaigns": [
      { "id": "camp-123", "name": "Q1 Sales", "status": "active" }
    ],
    "activeCalls": 5
  },
  "hint": "Use force=true to override safety checks (not recommended)"
}
```

## Database Tables Affected

The following tables are cleaned up during hard deletion:

1. **campaign_calls** - All call records
2. **campaign_lead_assignments** - Lead assignments
3. **campaigns** - Campaign definitions
4. **softphone_extensions** - Softphone configurations
5. **organization_prompts** - Custom prompts
6. **phone_numbers** - DIDs/phone numbers
7. **user_roles** - User role assignments
8. **roles** - Custom organization roles
9. **audit_logs** - Audit trail entries
10. **organizations** - The organization record itself

## Twilio Resources Cleaned Up

1. **Phone Numbers** - All DIDs released back to Twilio
2. **TwiML Applications** - Application configurations deleted
3. **API Keys** - Authentication keys removed
4. **Subaccount** - Account closed/suspended

## Implementation Details

### Service Architecture

The deletion system is implemented through:

1. **OrganizationDeletionService** (`services/OrganizationDeletionService.js`)
   - Core deletion logic
   - Twilio resource management
   - Database cleanup operations
   - Export functionality

2. **DELETE Endpoint** (`organization-routes.js`)
   - Request validation
   - Service orchestration
   - Response formatting

### Error Handling

- All operations are logged with detailed error information
- Partial failures are reported with specific error details
- Twilio cleanup errors don't block database operations
- Each cleanup step is independent to maximize success

### Performance Considerations

- Phone number releases are processed sequentially to avoid rate limits
- Large organizations may take several seconds to delete
- Export operations can be memory-intensive for large datasets

## Best Practices

1. **Always use soft delete first**
   - Allows for recovery if needed
   - Maintains data integrity
   - Reduces risk of accidental data loss

2. **Export before hard delete**
   - Create backups for compliance
   - Preserve historical data
   - Enable data migration if needed

3. **Review safety checks**
   - Ensure no active campaigns
   - Verify no calls in progress
   - Consider business impact

4. **Monitor deletion results**
   - Check for partial failures
   - Verify Twilio cleanup success
   - Review audit logs

## Testing

Use the provided test script to verify functionality:

```bash
node test-organization-deletion.js
```

The test script demonstrates:
- Creating test organizations
- Soft deletion process
- Archive mode with data export
- Safety check validation
- API response formats

## Security Considerations

1. **Authorization**
   - Only Master Administrators can delete organizations
   - Permission: `organizations:delete`
   - API key authentication required

2. **Audit Trail**
   - All deletions are logged
   - User ID recorded
   - Timestamp and results preserved

3. **Data Protection**
   - Soft delete preserves data
   - Export provides backup option
   - Hard delete is irreversible

## Troubleshooting

### Common Issues

1. **Twilio Cleanup Failures**
   - Check Twilio API credentials
   - Verify subaccount permissions
   - Review rate limit errors

2. **Safety Check Blocks**
   - Identify active campaigns
   - Wait for calls to complete
   - Use force option cautiously

3. **Database Constraints**
   - Check foreign key relationships
   - Review deletion order
   - Verify cascade settings

### Recovery Options

1. **From Soft Delete**
   - Update organization status to 'active'
   - Reactivate Twilio subaccount
   - Restore user access

2. **From Archive**
   - Use exported data
   - Create new organization
   - Import historical data

3. **From Hard Delete**
   - No direct recovery possible
   - Restore from database backups
   - Recreate from archives

## Future Enhancements

1. **Scheduled Deletion**
   - Queue deletions for off-peak hours
   - Batch processing for multiple organizations

2. **Retention Policies**
   - Automatic cleanup after retention period
   - Compliance-based deletion rules

3. **Enhanced Export**
   - Multiple export formats (JSON, CSV, SQL)
   - Selective data export
   - Compression for large datasets

4. **Deletion Approval Workflow**
   - Multi-user approval process
   - Email notifications
   - Deletion scheduling