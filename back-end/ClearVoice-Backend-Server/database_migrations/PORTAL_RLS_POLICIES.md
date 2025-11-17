# Portal Row-Level Security (RLS) Policies

This document outlines the required Supabase RLS policies for the Client Success Portal tables. These policies enforce role-based access control at the database level to ensure only authorized users can access portal data.

## Overview

The Client Success Portal is restricted to users with the following system roles:
- `master_admin`
- `lojiq_internal`
- `super_admin`

These policies must be manually applied in the Supabase SQL editor.

## Policy Implementation

### 1. lojiq_clients Table

The `lojiq_clients` table stores client information for the Client Success Portal. Access should be restricted to authorized portal users only.

#### Enable RLS

```sql
-- Enable Row Level Security on lojiq_clients table
ALTER TABLE lojiq_clients ENABLE ROW LEVEL SECURITY;
```

#### SELECT Policy

Allow authorized portal users to view all client records:

```sql
-- Policy: Portal users can view all clients
CREATE POLICY "portal_users_can_view_clients"
ON lojiq_clients
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

#### INSERT Policy

Allow authorized portal users to create new client records:

```sql
-- Policy: Portal users can insert clients
CREATE POLICY "portal_users_can_insert_clients"
ON lojiq_clients
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

#### UPDATE Policy

Allow authorized portal users to update client records:

```sql
-- Policy: Portal users can update clients
CREATE POLICY "portal_users_can_update_clients"
ON lojiq_clients
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

#### DELETE Policy

Allow authorized portal users to delete client records:

```sql
-- Policy: Portal users can delete clients
CREATE POLICY "portal_users_can_delete_clients"
ON lojiq_clients
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

### 2. lojiq_tasks Table

The `lojiq_tasks` table stores task information for the Client Success Portal.

#### Enable RLS

```sql
-- Enable Row Level Security on lojiq_tasks table
ALTER TABLE lojiq_tasks ENABLE ROW LEVEL SECURITY;
```

#### SELECT Policy

```sql
-- Policy: Portal users can view all tasks
CREATE POLICY "portal_users_can_view_tasks"
ON lojiq_tasks
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

#### INSERT Policy

```sql
-- Policy: Portal users can insert tasks
CREATE POLICY "portal_users_can_insert_tasks"
ON lojiq_tasks
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

#### UPDATE Policy

```sql
-- Policy: Portal users can update tasks
CREATE POLICY "portal_users_can_update_tasks"
ON lojiq_tasks
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

#### DELETE Policy

```sql
-- Policy: Portal users can delete tasks
CREATE POLICY "portal_users_can_delete_tasks"
ON lojiq_tasks
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

### 3. lojiq_sms_templates Table

The `lojiq_sms_templates` table stores SMS templates for the Client Success Portal.

#### Enable RLS

```sql
-- Enable Row Level Security on lojiq_sms_templates table
ALTER TABLE lojiq_sms_templates ENABLE ROW LEVEL SECURITY;
```

#### SELECT Policy

```sql
-- Policy: Portal users can view all SMS templates
CREATE POLICY "portal_users_can_view_sms_templates"
ON lojiq_sms_templates
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

#### INSERT Policy

```sql
-- Policy: Portal users can insert SMS templates
CREATE POLICY "portal_users_can_insert_sms_templates"
ON lojiq_sms_templates
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

#### UPDATE Policy

```sql
-- Policy: Portal users can update SMS templates
CREATE POLICY "portal_users_can_update_sms_templates"
ON lojiq_sms_templates
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

#### DELETE Policy

```sql
-- Policy: Portal users can delete SMS templates
CREATE POLICY "portal_users_can_delete_sms_templates"
ON lojiq_sms_templates
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'lojiq_internal', 'super_admin')
  )
);
```

## How to Apply These Policies

1. Open your Supabase project dashboard
2. Navigate to the SQL Editor
3. Copy and paste the SQL statements for each table
4. Execute the statements in order:
   - First, enable RLS on the table
   - Then, create each policy (SELECT, INSERT, UPDATE, DELETE)
5. Verify the policies are applied by checking the Table Editor > Authentication tab

## Testing RLS Policies

After applying the policies, test them by:

1. **Testing with authorized user**:
   - Log in as a user with `master_admin`, `lojiq_internal`, or `super_admin` role
   - Verify you can view, create, update, and delete portal records

2. **Testing with unauthorized user**:
   - Log in as a user with a different system_role (e.g., `user`, `admin`)
   - Verify you cannot access any portal data (should see empty results or errors)

3. **Testing unauthenticated access**:
   - Attempt to access portal tables without authentication
   - Verify all operations are denied

## Additional Security Considerations

### Application-Layer Enforcement

These RLS policies work in conjunction with the application-layer middleware:

- **Frontend**: `portalAccessControl.ts` guards routes and UI elements
- **Backend**: `portalAccessMiddleware.js` protects API endpoints
- **Database**: RLS policies provide defense-in-depth

### Audit Logging

Consider adding audit logging for portal access:

```sql
-- Example audit log table
CREATE TABLE portal_access_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id UUID,
  timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on audit logs
ALTER TABLE portal_access_logs ENABLE ROW LEVEL SECURITY;

-- Only allow inserts, no updates or deletes
CREATE POLICY "portal_audit_insert_only"
ON portal_access_logs
FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

-- Only authorized users can view audit logs
CREATE POLICY "portal_users_can_view_audit_logs"
ON portal_access_logs
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM users
    WHERE users.id = auth.uid()
    AND users.system_role IN ('master_admin', 'super_admin')
  )
);
```

## Troubleshooting

### Policy not working

1. Verify RLS is enabled on the table:
   ```sql
   SELECT tablename, rowsecurity
   FROM pg_tables
   WHERE schemaname = 'public'
   AND tablename IN ('lojiq_clients', 'lojiq_tasks', 'lojiq_sms_templates');
   ```

2. Check existing policies:
   ```sql
   SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
   FROM pg_policies
   WHERE tablename IN ('lojiq_clients', 'lojiq_tasks', 'lojiq_sms_templates');
   ```

3. Verify user's system_role:
   ```sql
   SELECT id, email, system_role
   FROM users
   WHERE id = auth.uid();
   ```

### Performance Considerations

If RLS policies cause performance issues:

1. Ensure the `users` table has an index on `id` (should exist by default)
2. Add an index on `system_role` if needed:
   ```sql
   CREATE INDEX IF NOT EXISTS idx_users_system_role ON users(system_role);
   ```

## Maintenance

When adding new portal tables:

1. Enable RLS on the table
2. Create policies following the same pattern as above
3. Test with authorized and unauthorized users
4. Update this documentation

## Notes

- These policies must be manually applied in the Supabase SQL editor
- RLS policies are evaluated BEFORE any application code runs
- Always test policies thoroughly before deploying to production
- Consider using Supabase's policy templates as a starting point
- Review and audit policies regularly to ensure they remain secure
