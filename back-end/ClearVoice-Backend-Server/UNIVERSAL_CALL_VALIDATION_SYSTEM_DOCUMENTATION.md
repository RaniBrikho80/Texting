# Universal Call Validation System Documentation

## Overview

The Universal Call Validation System provides comprehensive call validation and billing for all AI service types in the ClearVoice platform:

- **Receptionist Services**: Inbound business call handling
- **Outbound Campaigns**: Automated outbound calling campaigns  
- **Custom Agents**: Specialized AI agents for specific workflows

## Architecture

### Core Components

1. **UniversalCallValidationService** (`src/domains/billing/services/UniversalCallValidationService.js`)
   - Main validation engine for all service types
   - AI-powered call legitimacy analysis
   - Service-specific billing logic
   - Atomic quota updates

2. **OrganizationQuotaManagerService** (`src/domains/billing/services/OrganizationQuotaManagerService.js`)
   - Organization-level quota management
   - Billing period tracking
   - Thread-safe quota operations
   - Analytics and reporting

3. **Enhanced AI Transcript Analyzer** (`src/domains/analytics/services/ai-transcript-analyzer.js`)
   - Service-specific validation functions
   - Enhanced spam detection
   - Fallback rule-based validation
   - Performance optimization

4. **CallValidationErrorHandler** (`src/domains/billing/services/CallValidationErrorHandler.js`)
   - Comprehensive error handling
   - Retry logic with exponential backoff
   - Error monitoring and alerting
   - Circuit breaker patterns

5. **Enhanced BillingService** (`src/domains/billing/services/BillingService.js`)
   - Universal billing integration
   - Service-specific metrics
   - Billing dashboard data
   - Balance management

## Database Schema

### Primary Tables

- **`organization_receptionist_quotas`**: Organization-level quota tracking
- **`receptionist_call_events`**: Detailed call validation and billing records

### Key Features

- Organization-scoped call pooling (not user-level)
- Billing period management (monthly cycles)
- AI validation results tracking
- Performance metrics collection
- Cost tracking in cents for accuracy

## Service Types & Plans

### Receptionist Services
- **Starter**: 50 calls/month @ $99/month, $0.99 overage
- **Basic**: 200 calls/month @ $299/month, $0.99 overage
- **Professional**: 600 calls/month @ $899/month, $0.99 overage
- **Enterprise**: Unlimited @ custom pricing, $0.25/minute

### Outbound Campaigns
- **Starter**: 1,000 calls/month @ $249/month, $0.15 overage
- **Basic**: 3,000 calls/month @ $799/month, $0.15 overage
- **Professional**: 8,000 calls/month @ $1,599/month, $0.15 overage
- **Enterprise**: Unlimited @ custom pricing, $0.10/minute

### Custom Agents (Future)
- **Starter**: 50 calls/month @ $159/month, $0.50 overage
- **Basic**: 200 calls/month @ $399/month, $0.50 overage
- **Professional**: 600 calls/month @ $1,499/month, $0.50 overage
- **Enterprise**: Unlimited @ custom pricing, $0.20/minute

## Validation Logic

### Receptionist Calls
- **Billable**: Legitimate business calls ≥5 seconds
- **Filters**: Spam, robocalls, wrong numbers, test calls
- **AI Analysis**: Business intent detection, spam filtering
- **Fallback**: Duration + keyword analysis

### Outbound Calls  
- **Billable**: Calls that reached humans ≥3 seconds
- **Filters**: Voicemail, no answer, busy signals
- **AI Analysis**: Human vs machine detection
- **Fallback**: AMD integration + duration rules

### Custom Agents
- **Billable**: All processed calls ≥2 seconds (permissive)
- **Filters**: Technical failures only
- **AI Analysis**: Basic legitimacy check
- **Fallback**: Minimal duration validation

## Integration Points

### Webhook Processing
Enhanced Ultravox webhook in `src/domains/telephony/routes/call-recording-routes.js`:
- Automatic service type detection
- Asynchronous validation processing
- Call recording integration
- Error handling and logging

### Billing Integration
Enhanced BillingService methods:
- `processUniversalCallBilling()`: Main billing processor
- `getServiceBillingSummary()`: Service-specific metrics  
- `getBillingDashboardData()`: Comprehensive dashboard data
- `validateCallAllowance()`: Pre-call quota validation

## Performance Features

### Optimization
- Atomic database operations
- Concurrent call processing
- Efficient batch operations
- Connection pooling

### Error Handling
- Exponential backoff retry logic
- Circuit breaker patterns
- Comprehensive error categorization
- Monitoring and alerting

### Thread Safety
- Database function-based updates
- Optimistic locking
- Race condition prevention
- Atomic quota operations

## Usage Examples

### Basic Call Validation
```javascript
import UniversalCallValidationService from './src/domains/billing/services/UniversalCallValidationService.js';

const callData = {
    organization_id: 'org-uuid',
    ultravox_call_id: 'call-123',
    call_duration: 120,
    transcript: 'Call transcript...',
    caller_phone_number: '+15551234567',
    called_phone_number: '+15559876543'
};

const result = await UniversalCallValidationService.validateAndProcessCall(
    callData, 
    'receptionist'
);
```

### Quota Management
```javascript
import OrganizationQuotaManagerService from './src/domains/billing/services/OrganizationQuotaManagerService.js';

const quota = await OrganizationQuotaManagerService.getCurrentQuota('org-uuid');
const analytics = await OrganizationQuotaManagerService.getQuotaAnalytics('org-uuid', 3);
```

### Billing Integration
```javascript
import BillingService from './src/domains/billing/services/BillingService.js';

const dashboardData = await BillingService.getBillingDashboardData('org-uuid');
const receptionistMetrics = await BillingService.getReceptionistBillingMetrics('org-uuid');
```

## Testing

### Integration Tests
Run comprehensive integration tests:
```bash
node tests/universal-call-validation-test.js
```

### Test Coverage
- Service validation for all types
- Quota management operations
- Error handling scenarios
- Performance under load
- Database integration

## Deployment

### Database Migration
Ensure migration `050_create_ai_receptionist_call_validation_system.sql` is applied:
- Creates required tables and functions
- Sets up RLS policies
- Initializes quota records

### Environment Variables
Required environment variables:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENROUTER_API_KEY` (for AI analysis)

### Monitoring
- Error rate monitoring
- Performance metrics tracking
- Quota utilization alerts
- AI validation accuracy monitoring

## API Endpoints

### Billing Dashboard
- `GET /api/billing/dashboard` - Comprehensive billing data
- `GET /api/billing/receptionist/metrics` - Receptionist-specific metrics
- `GET /api/billing/outbound/metrics` - Outbound campaign metrics
- `GET /api/billing/quota/status` - Real-time quota status

### Validation
- `POST /api/telephony/recordings/webhook/ultravox` - Enhanced webhook processing
- `GET /api/billing/validate-allowance` - Pre-call quota validation

## Security

### Access Control
- Organization-level data isolation
- RLS policies on all tables
- Service role authentication
- Webhook security validation

### Data Privacy
- PII handling in transcripts
- Secure error logging
- Audit trail maintenance
- GDPR compliance ready

## Performance Metrics

### Benchmarks
- Validation processing: <500ms per call
- Concurrent processing: 50+ calls/second
- AI analysis timeout: 30 seconds
- Database operations: <100ms

### Monitoring Alerts
- Error rate >100/hour
- Critical errors >10/hour
- AI timeout rate >10%
- Quota exceeded notifications

## Future Enhancements

### Planned Features
- Advanced ML fraud detection
- Real-time quota notifications
- Custom validation rules
- Detailed analytics dashboards

### Scalability
- Horizontal scaling support
- Caching layer integration
- Background job processing
- Load balancing optimization

## Support

### Troubleshooting
1. Check database migration status
2. Verify environment variables
3. Review error logs in `receptionist_call_events` table
4. Monitor quota status via dashboard

### Common Issues
- AI analysis timeouts → Check OpenRouter API status
- Database errors → Verify RLS policies and permissions
- Quota discrepancies → Check billing period alignment
- Performance issues → Monitor concurrent load

## Changelog

### Version 1.0.0 (2025-01-10)
- Initial implementation
- Universal service type support
- Complete validation pipeline
- Comprehensive error handling
- Integration tests
- Performance optimization

---

**System Status**: ✅ Ready for Production
**Last Updated**: January 10, 2025
**Maintained By**: ClearVoice Engineering Team