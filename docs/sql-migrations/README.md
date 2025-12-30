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
| 001_performance_indexes | 2025-12-30 | Comprehensive indexes for calls, notifications, phone_numbers, etc. | Optional |
| 002_critical_query_indexes | 2025-12-30 | **PRIORITY** - Focused indexes based on index advisor for slowest queries | Pending |

---

## 002_critical_query_indexes (RECOMMENDED)

**Purpose:** Fix the specific slow queries identified in production query stats

**File:** `002_critical_query_indexes.sql`

**Run in:** Supabase SQL Editor (copy/paste entire file, click Run)

**Target queries and improvements:**

| Query Pattern | Avg Time | Calls | Cost Reduction |
|---------------|----------|-------|----------------|
| `calls ORDER BY created_at` | 1585ms | 3,835 | 90,216 → 20,230 (78%) |
| `calls WHERE created_at < X` | 1578ms | 3,833 | 18,612 → 7,021 (62%) |
| `calls WHERE org_id AND created_at BETWEEN` | 146ms | 7,243 | 31,553 → 644 (98%) |
| `usage_records ORDER BY created_at` | 204ms | 2,551 | 28,244 → 101 (99%) |
| `calls WHERE org_id AND duration AND created_at` | 171ms | 1,915 | 19,371 → 653 (97%) |

**Indexes created:**
- `idx_calls_created_at` - Primary date ordering
- `idx_calls_org_created_at` - Org + date range queries
- `idx_calls_org_campaign` - Org + campaign queries  
- `idx_usage_records_created_at` - Billing date queries
- `idx_usage_records_org_created` - Org-scoped usage
- `idx_leads_org_campaign` - Lead campaign queries
