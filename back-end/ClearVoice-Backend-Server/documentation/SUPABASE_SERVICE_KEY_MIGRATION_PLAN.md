# CRITICAL: Supabase Service Key Migration Plan

## Executive Summary
**CRITICAL SECURITY ISSUE**: Multiple backend services are using `SUPABASE_ANON_KEY` instead of `SUPABASE_SERVICE_ROLE_KEY`. This causes RLS (Row Level Security) restrictions to apply to backend operations, resulting in authentication failures and permission errors.

**Impact**: This affects the RBAC system, organization management, and all backend operations that need to bypass RLS policies.

## The Problem
- Backend services should use `SUPABASE_SERVICE_ROLE_KEY` to bypass RLS
- Frontend/client applications should use `SUPABASE_ANON_KEY` for RLS enforcement
- Currently, 38 instances across the codebase are incorrectly using ANON key

## Services Requiring Immediate Fix

### 🔴 CRITICAL - Authentication & RBAC Services
These directly affect user authentication and must be fixed first:

1. **src/domains/auth/services/AuthService.js**
   - Currently using: `SUPABASE_ANON_KEY`
   - Should use: `SUPABASE_SERVICE_ROLE_KEY`
   - Impact: Authentication failures, token generation issues

2. **src/domains/organizations/services/PermissionService.js**
   - Currently has fallback: `SERVICE_ROLE_KEY || ANON_KEY`
   - Should use: `SUPABASE_SERVICE_ROLE_KEY` only
   - Impact: Permission checks fail

3. **src/domains/organizations/services/RoleTemplateService.js**
   - Currently has fallback: `SERVICE_ROLE_KEY || ANON_KEY`
   - Should use: `SUPABASE_SERVICE_ROLE_KEY` only
   - Impact: Role template operations fail

### 🟠 HIGH PRIORITY - Core Business Services

#### Organization Domain (7 files)
- src/domains/organizations/services/prompts.js
- src/domains/organizations/services/BusinessHoursManager.js
- src/domains/organizations/services/NotificationService.js
- src/domains/organizations/services/AuditService.js
- src/domains/organizations/services/PromptManagementService.js (has fallback)
- src/domains/organizations/routes/organization-prompts.js

#### Telephony Domain (12 files)
- src/domains/telephony/services/ultravox.js
- src/domains/telephony/services/UnifiedConcurrencyManager.js
- src/domains/telephony/services/transfers.js
- src/domains/telephony/services/SmartTransferService.js
- src/domains/telephony/services/scheduler-processor.js
- src/domains/telephony/services/DIDService.js
- src/domains/telephony/services/dids.js (has fallback)
- src/domains/telephony/services/DIDDailyResetService.js
- src/domains/telephony/services/ConcurrencyGuard.js
- src/domains/telephony/services/DIDCallLimitService.js
- src/domains/telephony/services/CarrierService.js
- src/domains/telephony/services/TwilioSyncService.js (has fallback)
- src/domains/telephony/routes/ai-scheduler-routes.js

#### Billing Domain (5 files)
- src/domains/billing/services/SubscriptionService.js
- src/domains/billing/services/BillingService.js (has fallback)
- src/domains/billing/services/BillingCycleService.js
- src/domains/billing/services/AllocationService.js
- src/domains/billing/routes/billing-routes.js

#### Campaign Domain (4 files)
- src/domains/campaigns/services/CampaignService.js
- src/domains/campaigns/services/CampaignEngine.js
- src/domains/campaigns/services/campaign-autodialer-integration.js
- src/domains/campaigns/services/autodialer.js

### 🟡 MEDIUM PRIORITY - Supporting Services

#### Analytics Domain (2 files)
- src/domains/analytics/services/ai-transcript-analyzer.js
- src/domains/analytics/services/reporting.js

#### Other Domains (5 files)
- src/domains/agents/services/ai-agents.js
- src/domains/portal/services/PortalActivityService.js
- src/domains/leads/services/leads.js
- src/domains/document-collection/routes/ai5-document-collection-routes.js
- src/shared/logging-config.js

## Implementation Tasks

### Phase 1: Critical Auth Services (IMMEDIATE)
1. [ ] Fix AuthService.js - Remove ANON key usage
2. [ ] Fix PermissionService.js - Remove ANON key fallback
3. [ ] Fix RoleTemplateService.js - Remove ANON key fallback
4. [ ] Fix RoleService.js - Already fixed, verify no fallback

### Phase 2: Core Business Logic (TODAY)
5. [ ] Fix all Organization domain services (7 files)
6. [ ] Fix all Telephony domain services (12 files)
7. [ ] Fix all Billing domain services (5 files)
8. [ ] Fix all Campaign domain services (4 files)

### Phase 3: Supporting Services (COMPLETE BY EOD)
9. [ ] Fix Analytics domain services (2 files)
10. [ ] Fix remaining domain services (5 files)

## Required Changes Pattern

### Current (INCORRECT) Pattern:
```javascript
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
```

### Fixed (CORRECT) Pattern:
```javascript
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});
```

## Testing Requirements

### After Each Fix:
1. Verify service starts without errors
2. Test authentication flow
3. Test organization operations
4. Verify RLS is properly bypassed

### Integration Tests Needed:
- [ ] Test user registration and login
- [ ] Test organization creation
- [ ] Test role assignment
- [ ] Test permission checks
- [ ] Test all CRUD operations for each domain

## Environment Variables Check
Ensure `.env` file contains:
```
SUPABASE_URL=https://tlknuakuqrqktrjrfogv.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<actual service role key>
SUPABASE_ANON_KEY=<anon key for frontend only>
```

## Success Criteria
- [ ] All backend services use SERVICE_ROLE_KEY
- [ ] No hardcoded keys in source code
- [ ] All services properly handle missing env variables
- [ ] Authentication and RBAC operations work correctly
- [ ] RLS policies are properly bypassed for backend operations

## Rollback Plan
If issues occur after fixes:
1. Revert the specific service file changes
2. Document the specific error encountered
3. Test with both keys to identify RLS policy issues
4. Update RLS policies if needed (migrations/016_fix_service_role_rls_access.sql)

## Priority Order for Implementation
1. **IMMEDIATE**: AuthService.js (blocks all authentication)
2. **CRITICAL**: Permission/Role services (blocks RBAC)
3. **HIGH**: Organization services (blocks org operations)
4. **HIGH**: Telephony services (blocks call operations)
5. **MEDIUM**: Billing services (blocks payments)
6. **MEDIUM**: Campaign services (blocks campaigns)
7. **LOW**: Analytics and other services

## Notes
- Never use ANON_KEY as a fallback for SERVICE_ROLE_KEY
- Always validate environment variables on service initialization
- Consider using a central Supabase client factory to ensure consistency
- Document which services need SERVICE_ROLE vs ANON keys

---

**STATUS**: URGENT - Begin implementation immediately
**ESTIMATED TIME**: 2-3 hours for all fixes and testing
**RISK**: HIGH - Authentication system currently compromised