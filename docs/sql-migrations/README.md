# SQL Migrations for Lojiq AI

This folder contains SQL migration scripts that must be run manually in the Supabase SQL Editor.

## How to Run Migrations

1. Go to your Supabase Dashboard
2. Navigate to **SQL Editor** (in the left sidebar)
3. Create a new query
4. Copy and paste the contents of the migration file
5. Click **Run** to execute

## Available Migrations

### 001_performance_indexes.sql

**Purpose:** Fix database performance issues causing statement timeouts

**Symptoms this fixes:**
- `Error checking organization call limit: Failed to count organization calls`
- `[SLOW QUERY] _getActiveCounts took 200-9000ms`
- `canceling statement due to statement timeout` errors
- `Failed to get notifications: canceling statement due to statement timeout`

**Tables affected:**
- `calls` - Adds indexes for status, organization, campaign, and duration queries
- `notifications` - Adds indexes for organization-scoped notification queries
- `phone_numbers` - Adds indexes for organization and phone number lookups
- `receptionist_configs` - Adds indexes for foreign key lookups
- `user_sessions` - Adds indexes for active session queries
- `softphone_extensions` - Adds indexes for agent status queries

**Estimated run time:** 2-5 minutes (depending on table sizes)

**Rollback:** Included at the bottom of the file (commented out)

## Important Notes

1. **Always run migrations in staging first** before running in production
2. **Indexes are created with CONCURRENTLY** - This means they won't lock the table during creation, but may take longer to build
3. **ANALYZE is run at the end** - This updates PostgreSQL statistics for the query planner
4. **Verification queries are included** - Uncomment and run these to verify the indexes were created successfully

## Migration History

| Migration | Date | Description | Status |
|-----------|------|-------------|--------|
| 001_performance_indexes.sql | 2025-12-30 | Performance indexes for calls, notifications, and related tables | Pending |
