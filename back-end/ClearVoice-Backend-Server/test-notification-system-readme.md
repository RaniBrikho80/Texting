# Phase 1 Notification System - Testing Guide

## Overview
This document provides comprehensive testing instructions for the Phase 1 Notification System implementation.

## Test Components

### 1. Automated Test Suite
- **Location**: `tests/notification-system-test.js`
- **Purpose**: Comprehensive test suite using Mocha/Chai framework
- **Coverage**: Database schema, services, API routes, integration flows

### 2. Simple Test Runner
- **Location**: `test-notification-system.js`
- **Purpose**: Lightweight test runner without framework dependencies
- **Coverage**: Core functionality validation

## Prerequisites

### Environment Variables
Ensure these environment variables are set:
```bash
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
JWT_SECRET=your_jwt_secret
```

### Database Migration
Run the notification system migration first:
```bash
# Apply the migration manually or via your migration system
psql -d your_database -f migrations/027_create_notification_system.sql
```

## Running Tests

### Option 1: Simple Test Runner (Recommended for initial testing)
```bash
# Make sure you're in the project root
cd /path/to/your/project

# Run the simple test runner
node test-notification-system.js
```

### Option 2: Full Test Suite (Requires test dependencies)
```bash
# Install test dependencies first
npm install --save-dev mocha chai supertest

# Run the full test suite
npm test -- tests/notification-system-test.js
```

### Option 3: Manual API Testing
Use curl or Postman to test the API endpoints:

#### 1. Get Notifications
```bash
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
     -H "X-Organization-ID: your-org-id" \
     http://localhost:6000/api/v1/notifications
```

#### 2. Get Notification Summary
```bash
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
     -H "X-Organization-ID: your-org-id" \
     http://localhost:6000/api/v1/notifications/summary
```

#### 3. Trigger Critical Notification
```bash
curl -X POST \
     -H "Authorization: Bearer YOUR_JWT_TOKEN" \
     -H "X-Organization-ID: your-org-id" \
     -H "Content-Type: application/json" \
     -d '{"user_id":"test-user","current_balance":0.00}' \
     http://localhost:6000/api/v1/notifications/integrations/balance-exhausted
```

#### 4. Mark Notification as Read
```bash
curl -X POST \
     -H "Authorization: Bearer YOUR_JWT_TOKEN" \
     -H "X-Organization-ID: your-org-id" \
     http://localhost:6000/api/v1/notifications/NOTIFICATION_ID/read
```

## Test Scenarios

### 1. Database Schema Validation
- ✅ notification_types table exists with default types
- ✅ notifications table has proper structure
- ✅ notification_preferences table exists
- ✅ notification_delivery_log table exists
- ✅ RLS policies are properly configured

### 2. NotificationService Testing
- ✅ createNotification() - Creates notifications successfully
- ✅ getNotifications() - Retrieves paginated notifications
- ✅ getNotificationSummary() - Returns summary statistics
- ✅ markAsRead() - Updates notification status
- ✅ markAsArchived() - Archives notifications
- ✅ deleteNotification() - Removes notifications
- ✅ getNotificationTypes() - Retrieves available types
- ✅ createFromTemplate() - Creates from templates with variable substitution
- ✅ getUserNotificationPreferences() - Gets user preferences
- ✅ updateUserNotificationPreferences() - Updates preferences

### 3. NotificationIntegrationService Testing
- ✅ onBalanceExhausted() - Critical balance alert
- ✅ onPaymentFailed() - Payment failure notification
- ✅ onHighFailureRate() - System health alert
- ✅ onQueueOverflow() - Queue capacity alert
- ✅ onLowBalanceWarning() - Low balance warning
- ✅ onDIDAllocationFailed() - DID allocation failure
- ✅ onUnusualActivity() - Unusual activity detection
- ✅ Cooldown mechanisms prevent spam
- ✅ State tracking works correctly

### 4. API Routes Testing
- ✅ Authentication middleware works
- ✅ Organization filtering works
- ✅ Permission-based access control
- ✅ Proper error handling
- ✅ Request validation
- ✅ Response formatting

### 5. Integration Testing
- ✅ End-to-end notification flow
- ✅ Multi-tenant isolation
- ✅ Performance with large datasets
- ✅ Concurrent access handling

## Expected Test Results

### Simple Test Runner Output
```
🚀 Starting Notification System Tests

🧪 Running test: Database Schema Check
✅ notification_types table should be accessible
✅ notification_types should return array
✅ notification_types should have default types
✅ Should have balance_exhausted type
✅ Should have payment_failed type
✅ Test passed: Database Schema Check

🧪 Running test: NotificationService - Create Notification
✅ Should create notification successfully
✅ Should return notification with ID
✅ Should set correct title
✅ Test passed: NotificationService - Create Notification

[... more test results ...]

📊 Test Results:
✅ Tests Passed: 25
❌ Tests Failed: 0
📈 Success Rate: 100.0%

🎉 All tests passed! Phase 1 Notification System is working correctly.
```

## Troubleshooting

### Common Issues

#### 1. Database Connection Issues
- Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
- Check network connectivity
- Ensure service role key has proper permissions

#### 2. Migration Not Applied
- Run the migration manually: `psql -d your_database -f migrations/027_create_notification_system.sql`
- Check if tables exist: `\dt notification*` in psql

#### 3. Authentication Errors
- Verify JWT_SECRET is set correctly
- Check token generation and validation logic
- Ensure organization_id is valid

#### 4. Permission Errors
- Verify RLS policies are applied correctly
- Check user roles and permissions
- Ensure organization membership is valid

### Debug Mode
Enable debug logging by setting:
```bash
DEBUG_MODE=true
DISABLE_WEBHOOK_DEBUG_LOGS=false
```

### Database Queries for Manual Verification
```sql
-- Check notification types
SELECT * FROM notification_types;

-- Check notifications for a specific organization
SELECT * FROM notifications WHERE organization_id = 'your-org-id';

-- Check notification summary
SELECT 
    status,
    COUNT(*) as count
FROM notifications 
WHERE organization_id = 'your-org-id' 
  AND user_id = 'your-user-id'
GROUP BY status;

-- Check notification preferences
SELECT * FROM notification_preferences 
WHERE organization_id = 'your-org-id' 
  AND user_id = 'your-user-id';
```

## Performance Testing

### Load Testing
Test with high notification volume:
```bash
# Create 1000 notifications
for i in {1..1000}; do
    curl -X POST \
         -H "Authorization: Bearer YOUR_JWT_TOKEN" \
         -H "X-Organization-ID: your-org-id" \
         -H "Content-Type: application/json" \
         -d "{\"user_id\":\"load-test-user\",\"current_balance\":$i}" \
         http://localhost:6000/api/v1/notifications/integrations/low-balance-warning &
done
```

### Pagination Testing
Test large result sets:
```bash
# Test pagination with large offset
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
     -H "X-Organization-ID: your-org-id" \
     "http://localhost:6000/api/v1/notifications?limit=50&offset=1000"
```

## Success Criteria

The Phase 1 Notification System is considered fully functional when:

1. ✅ All automated tests pass (100% success rate)
2. ✅ All API endpoints respond correctly
3. ✅ Database schema is properly configured
4. ✅ Multi-tenant isolation works correctly
5. ✅ Authentication and authorization work properly
6. ✅ Cooldown mechanisms prevent notification spam
7. ✅ Template-based notifications work with variable substitution
8. ✅ Integration services handle all critical notification types
9. ✅ Performance is acceptable under load
10. ✅ Error handling is robust and informative

## Next Steps

After successful Phase 1 testing:

1. **Phase 2 Planning**: Real-time notifications, WebSocket integration
2. **Phase 3 Planning**: Advanced delivery channels (email, SMS, webhook)
3. **Monitoring**: Set up production monitoring for notification system
4. **Documentation**: Update API documentation and user guides
5. **Training**: Train team on notification system usage and maintenance

## Support

If you encounter issues during testing:

1. Check the troubleshooting section above
2. Review the implementation files for debugging information
3. Check server logs for detailed error messages
4. Verify environment configuration
5. Run tests with debug mode enabled for more detailed output