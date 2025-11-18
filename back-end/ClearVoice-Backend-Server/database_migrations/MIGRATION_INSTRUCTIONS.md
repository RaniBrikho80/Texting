# CRM Audit Log and Organization Linking - Migration Instructions

## Overview
This migration adds comprehensive audit logging for CRM client changes and enables linking CRM clients to platform organizations.

## What This Migration Does

### 1. Audit Log Table (`lojiq_client_audit_log`)
Creates a new table to track all changes made to CRM client records:
- **Who** made the change (user_id, user_email)
- **What** was changed (field_changes as JSONB)
- **When** it was changed (created_at timestamp)
- **What type** of action (create, update, delete)

### 2. Organization Linking (`lojiq_clients.organization_id`)
Adds an optional organization_id column to link CRM clients to platform organizations:
- Enables displaying organization metrics in the CRM
- Shows organization logos and info in client detail views
- Optional foreign key relationship (SET NULL on delete)

### 3. Row-Level Security (RLS)
Implements strict access control:
- Only internal staff (super_admin, master_admin, lojiq_internal) can view/create audit logs
- Audit logs are append-only for data integrity

## Migration File
- **Location**: `database_migrations/crm_audit_log_and_org_linking.sql`
- **Safe to run**: Yes - uses IF NOT EXISTS clauses
- **Reversible**: Yes - can be rolled back if needed

## How to Apply

### Option 1: Supabase SQL Editor (Recommended)
1. Log in to your Supabase dashboard
2. Navigate to the SQL Editor
3. Open the migration file: `crm_audit_log_and_org_linking.sql`
4. Copy the entire contents
5. Paste into the SQL Editor
6. Click "Run" to execute

### Option 2: Supabase CLI
```bash
supabase db push
```

### Option 3: Manual psql
```bash
psql $DATABASE_URL < database_migrations/crm_audit_log_and_org_linking.sql
```

## Verification

After running the migration, verify it succeeded:

```sql
-- Check that audit log table exists
SELECT EXISTS (
  SELECT FROM information_schema.tables 
  WHERE table_name = 'lojiq_client_audit_log'
);

-- Check that organization_id column was added
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'lojiq_clients' 
AND column_name = 'organization_id';

-- Check RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE tablename = 'lojiq_client_audit_log';

-- View RLS policies
SELECT schemaname, tablename, policyname, cmd, qual 
FROM pg_policies 
WHERE tablename = 'lojiq_client_audit_log';
```

## What Happens After Migration

### Backend Behavior
- Every client update will automatically log to `lojiq_client_audit_log`
- Audit logs include before/after values for changed fields
- Failed audit logging won't block client updates (graceful degradation)

### Frontend Features Enabled
1. **Edit & Save**: Staff can now edit client fields with persistence
2. **Audit History**: Activity tab will show change history (when implemented)
3. **Organization Linking**: Can link clients to orgs to display metrics (when UI implemented)

## Rollback (if needed)

If you need to reverse this migration:

```sql
-- Drop audit log table
DROP TABLE IF EXISTS lojiq_client_audit_log CASCADE;

-- Remove organization_id column
ALTER TABLE lojiq_clients DROP COLUMN IF EXISTS organization_id;
```

## Notes
- Audit logs are **append-only** - no updates or deletes allowed
- Organization linking is **optional** - nullable column
- RLS ensures only internal staff can access audit data
- Indexes added for optimal query performance
