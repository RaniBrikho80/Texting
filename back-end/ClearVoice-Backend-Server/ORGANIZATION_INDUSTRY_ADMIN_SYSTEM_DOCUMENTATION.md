# Organization Industry Admin System - Complete Documentation

## Overview

The Organization Industry Admin System provides comprehensive admin endpoints for changing organization industries with full validation, migration, and rollback capabilities. This system ensures safe industry transitions while preserving data integrity and maintaining compliance requirements.

## Components Implemented

### 1. OrganizationIndustryAdminService
**Location**: [`src/domains/organizations/services/OrganizationIndustryAdminService.js`](src/domains/organizations/services/OrganizationIndustryAdminService.js)

**Key Features**:
- Industry validation and compatibility checking
- Role migration when changing industries 
- Industry template application
- Audit logging for industry changes
- Compliance verification for regulated industries
- Configuration backup and rollback capabilities

**Main Methods**:
- [`changeOrganizationIndustry()`](src/domains/organizations/services/OrganizationIndustryAdminService.js:37) - Main industry change workflow
- [`validateIndustryChangeRequest()`](src/domains/organizations/services/OrganizationIndustryAdminService.js:153) - Pre-change validation
- [`checkIndustryCompatibility()`](src/domains/organizations/services/OrganizationIndustryAdminService.js:219) - Compatibility analysis
- [`createConfigurationBackup()`](src/domains/organizations/services/OrganizationIndustryAdminService.js:287) - Backup creation
- [`getIndustryStatistics()`](src/domains/organizations/services/OrganizationIndustryAdminService.js:544) - System-wide statistics

### 2. Admin API Endpoints
**Location**: [`src/domains/organizations/routes/organization-industry-admin-routes.js`](src/domains/organizations/routes/organization-industry-admin-routes.js)

**Endpoints Implemented**:

#### PUT `/api/admin/organizations/:orgId/industry`
- **Purpose**: Change organization industry
- **Access**: System Admin or Organization Admin
- **Body**: `{ industry, force?, migrateRoles?, preserveCustomizations? }`
- **Features**: 
  - Comprehensive validation
  - Force override for warnings
  - Role migration options
  - Customization preservation

#### GET `/api/admin/organizations/:orgId/industry-options`
- **Purpose**: Get available industries for organization
- **Access**: System Admin or Organization Admin
- **Response**: Available industries with details and current industry

#### POST `/api/admin/organizations/:orgId/industry/validate`
- **Purpose**: Validate industry change requirements
- **Access**: System Admin or Organization Admin  
- **Body**: `{ industry }`
- **Response**: Validation results with compatibility check

#### GET `/api/admin/organizations/industry-statistics`
- **Purpose**: Get industry distribution stats
- **Access**: System Admin only
- **Response**: System-wide industry statistics and distribution

#### GET `/api/admin/organizations/:orgId/industry/dependencies`
- **Purpose**: Check dependencies affected by industry change
- **Access**: System Admin or Organization Admin
- **Response**: Active calls, custom prompts, user dependencies

#### GET `/api/admin/organizations/:orgId/industry/compatibility/:targetIndustry`
- **Purpose**: Check compatibility between current and target industry
- **Access**: System Admin or Organization Admin
- **Response**: Detailed compatibility analysis

#### POST `/api/admin/organizations/:orgId/industry/backup`
- **Purpose**: Create backup before industry change
- **Access**: System Admin or Organization Admin
- **Response**: Backup confirmation with restore capabilities

### 3. Database Support
**Location**: [`migrations/055_create_organization_backups_table.sql`](migrations/055_create_organization_backups_table.sql)

**New Table**: `organization_backups`
- Stores configuration backups for industry changes
- Supports rollback functionality
- Includes RLS policies for proper access control
- Tracks backup metadata and timestamps

### 4. Integration Points
**Updated Files**:
- [`src/domains/organizations/index.js`](src/domains/organizations/index.js) - Added service and route exports
- [`index.js`](index.js) - Added route registration

## Industry Change Workflow

### 1. Pre-Change Validation
- Verify organization exists and is active
- Check user permissions (system admin or org admin)
- Validate target industry exists
- Ensure industry is actually changing

### 2. Compatibility Check
- Compare compliance requirements
- Check regulated industry transitions
- Analyze feature changes (gained/lost)
- Identify problematic transitions

### 3. Dependency Analysis
- Check for active calls
- Count custom prompts
- Verify active users
- Assess estimated downtime

### 4. Backup Creation
- Backup organization settings
- Backup custom prompts
- Backup roles and permissions
- Store in [`organization_backups`](migrations/055_create_organization_backups_table.sql) table

### 5. Industry Change Process
- Update organization industry
- Migrate roles to new industry context
- Apply new industry templates
- Update industry-specific features
- Validate post-change configuration

### 6. Audit and Logging
- Comprehensive audit trail
- Success/failure tracking
- Rollback logging if needed

## Authorization and Permissions

### Required Permissions
- **`organizations:manage_industry`** - Full industry management
- **`organizations:update`** - Organization updates
- **`system:admin`** - System-wide administration
- **`organizations:read`** - Read-only access for validation

### Access Control
- **System Admins**: Full access to all industry operations
- **Organization Admins**: Access to their organization only
- **Regular Users**: No access to industry management

## Error Handling

### Validation Errors
- Invalid organization ID format
- Organization not found
- Insufficient permissions
- Invalid industry selection
- Active calls preventing change

### Compatibility Conflicts
- Regulated industry transitions
- Compliance requirement mismatches
- Feature incompatibilities
- Custom prompt conflicts

### Migration Errors
- Role update failures
- Template application errors
- Permission assignment failures
- Backup creation failures

## Industry Templates Support

### Available Industries
- **dispensary** - Marijuana Dispensary
- **mortgage** - Mortgage Services  
- **law_firm** - Law Firm
- **healthcare** - Healthcare
- **retail** - Retail
- **professional_services** - Professional Services

### Regulated Industries
Special handling for:
- **dispensary** - Cannabis compliance
- **healthcare** - HIPAA compliance
- **law_firm** - Legal ethics and confidentiality

## Testing

### Test Suite
**Location**: [`tests/organization-industry-admin-test.js`](tests/organization-industry-admin-test.js)

**Test Coverage**:
- Service layer functionality
- API endpoint structure
- Authorization scenarios
- Error handling
- Industry compatibility checks

### Running Tests
```bash
# Run specific test file
node tests/organization-industry-admin-test.js

# Run with environment variables
SUPABASE_URL=your_url SUPABASE_SERVICE_ROLE_KEY=your_key node tests/organization-industry-admin-test.js
```

## Usage Examples

### Change Organization Industry (API)
```bash
curl -X PUT "https://api.clearvoice.com/api/v1/admin/organizations/12345/industry" \
  -H "Authorization: Bearer your_token" \
  -H "Content-Type: application/json" \
  -d '{
    "industry": "law_firm",
    "force": false,
    "migrateRoles": true,
    "preserveCustomizations": false
  }'
```

### Validate Industry Change
```bash
curl -X POST "https://api.clearvoice.com/api/v1/admin/organizations/12345/industry/validate" \
  -H "Authorization: Bearer your_token" \
  -H "Content-Type: application/json" \
  -d '{"industry": "healthcare"}'
```

### Get Industry Statistics
```bash
curl -X GET "https://api.clearvoice.com/api/v1/admin/organizations/industry-statistics" \
  -H "Authorization: Bearer your_token"
```

## Service Usage (Code)

### Basic Industry Change
```javascript
import OrganizationIndustryAdminService from './src/domains/organizations/services/OrganizationIndustryAdminService.js';

const service = new OrganizationIndustryAdminService();

// Change industry with validation
const result = await service.changeOrganizationIndustry(
    organizationId,
    'law_firm',
    adminUserId,
    {
        force: false,
        migrateRoles: true,
        preserveCustomizations: false
    }
);

if (result.success) {
    console.log('Industry changed successfully');
} else {
    console.log('Change requires force:', result.message);
}
```

### Check Compatibility
```javascript
const compatibility = await service.checkIndustryCompatibility(
    organizationId,
    'dispensary',
    'healthcare'
);

if (!compatibility.isCompatible) {
    console.log('Conflicts:', compatibility.conflicts);
    console.log('Warnings:', compatibility.warnings);
}
```

## Security Considerations

### Authentication
- All endpoints require valid JWT authentication
- User must have appropriate permissions
- Organization context validation

### Authorization Levels
1. **System Admin** (`system:admin`)
   - Full access to all organizations
   - Can view system-wide statistics
   - Can force industry changes

2. **Organization Admin** (`organizations:manage_industry`)
   - Access to their organization only
   - Can change industry with validation
   - Cannot access system statistics

### Data Protection
- Configuration backups stored securely
- Audit logs for all changes
- RLS policies on backup table
- Encrypted sensitive data

## Monitoring and Logging

### Audit Trail
All industry changes are logged with:
- User performing the change
- From/to industry values
- Backup ID for rollback
- Success/failure status
- Detailed metadata

### Error Tracking
- Validation failures
- Migration errors
- Rollback events
- Permission violations

## Compliance Features

### Regulated Industry Support
- **Cannabis/Dispensary**: Age verification, legal disclaimers
- **Healthcare**: HIPAA compliance, emergency procedures
- **Law Firm**: Attorney-client privilege, conflict checking

### Transition Safeguards
- Prevents problematic industry transitions
- Warns about compliance changes
- Validates regulatory requirements
- Maintains audit trails

## Backup and Recovery

### Automatic Backups
- Created before every industry change
- Includes organization settings, roles, permissions, prompts
- Stored with industry change metadata
- Retention policies applied

### Rollback Capabilities
- Service supports rollback operations
- Backup restoration functionality
- Validation of rollback success
- Audit logging for rollbacks

## Performance Considerations

### Optimization Features
- Efficient validation queries
- Batch role migrations
- Background template application
- Asynchronous audit logging

### Scalability
- Supports multiple concurrent industry changes
- Handles large organizations
- Optimized database queries
- Resource cleanup

## Future Enhancements

### Planned Features
1. **Automated Industry Detection** - AI-based industry suggestion
2. **Bulk Industry Changes** - Multiple organization support
3. **Industry Change Scheduling** - Planned maintenance windows
4. **Enhanced Rollback** - Partial rollback capabilities
5. **Compliance Automation** - Automated compliance checking

### Integration Opportunities
- External compliance systems
- Industry-specific APIs
- Automated testing frameworks
- Monitoring and alerting systems

## Troubleshooting

### Common Issues

#### Industry Change Fails
- Check for active calls
- Verify user permissions
- Review compatibility warnings
- Check system logs

#### Role Migration Errors
- Validate role permissions
- Check role dependencies
- Review audit logs
- Verify template availability

#### Backup Failures
- Check database connectivity
- Verify storage permissions
- Review backup table schema
- Check disk space

### Support Procedures
1. Review audit logs first
2. Check validation results
3. Verify user permissions
4. Test in development environment
5. Contact system administrator if needed

## Conclusion

The Organization Industry Admin System provides a robust, secure, and comprehensive solution for managing organization industry changes. It includes all necessary safeguards, validation, and rollback capabilities while maintaining audit trails and compliance requirements.

The system is designed to be extensible and can accommodate future industry types and compliance requirements as the platform grows.