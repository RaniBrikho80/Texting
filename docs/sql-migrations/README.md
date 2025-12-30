# SQL Migrations for Lojiq AI

This folder contains SQL migration scripts that must be run manually.

## Available Migrations

### 001_performance_indexes

**Purpose:** Fix database performance issues causing statement timeouts

**Symptoms this fixes:**
- `Error checking organization call limit: Failed to count organization calls`
- `[SLOW QUERY] _getActiveCounts took 200-9000ms`
- `canceling statement due to statement timeout` errors
- `Failed to get notifications: canceling statement due to statement timeout`

**Two versions available:**

| File | Use Case | How to Run |
|------|----------|------------|
| `001_performance_indexes_supabase.sql` | Staging/Dev databases | Supabase SQL Editor |
| `001_performance_indexes_production.sql` | Production (no locking) | Direct psql connection |

## How to Run

### Option 1: Supabase SQL Editor (Staging/Dev)

Use `001_performance_indexes_supabase.sql`:

1. Go to Supabase Dashboard → SQL Editor
2. Copy and paste the entire file contents
3. Click **Run**

This uses regular `CREATE INDEX` which briefly locks tables during creation. Fine for staging/dev, but may cause brief interruptions on production.

### Option 2: Direct psql Connection (Production)

Use `001_performance_indexes_production.sql`:

1. Get your database connection string from Supabase Dashboard → Settings → Database
2. Connect via terminal:
   ```bash
   psql "postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres"
   ```
3. Run each `CREATE INDEX CONCURRENTLY` statement **one at a time**

This uses `CONCURRENTLY` which doesn't lock the table, but cannot run inside a transaction block (which is why Supabase SQL Editor doesn't work).

## Tables Affected

- `calls` - Indexes for status, organization, campaign queries
- `notifications` - Indexes for organization-scoped queries  
- `phone_numbers` - Indexes for organization and phone lookups
- `receptionist_configs` - Indexes for foreign key lookups
- `user_sessions` - Indexes for active session queries
- `softphone_extensions` - Indexes for agent status queries

## Verification

After running, verify indexes were created:

```sql
SELECT indexname, tablename FROM pg_indexes 
WHERE schemaname = 'public' 
AND indexname LIKE 'idx_%'
ORDER BY tablename, indexname;
```

## Migration History

| Migration | Date | Description | Status |
|-----------|------|-------------|--------|
| 001_performance_indexes | 2025-12-30 | Performance indexes for calls, notifications, and related tables | Pending |
