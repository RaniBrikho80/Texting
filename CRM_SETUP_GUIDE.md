# Lojiq CRM Setup Guide

This guide will help you set up the new CRM (Client Relationship Management) feature for the Lojiq platform.

## Overview

The CRM feature is a digital version of your client management spreadsheet, integrated directly into your Client Success Portal. It tracks client onboarding, progress, and revenue with an interactive data grid.

## Database Setup

### Step 1: Create the Database Schema

1. Open your Supabase project dashboard
2. Navigate to the SQL Editor
3. Open the file `database_migrations/lojiq_crm_schema.sql`
4. Copy the entire SQL script
5. Paste it into the Supabase SQL Editor
6. Click "Run" to execute the script

This will:
- Create the `lojiq_clients` table with all 18 fields
- Set up proper indexes for performance
- Enable Row-Level Security (RLS) for multi-tenant data isolation
- Create automatic `updated_at` timestamp triggers

### Step 2: Seed Initial Client Data

1. Open the file `database_migrations/lojiq_crm_seed_data.sql`
2. **IMPORTANT**: Replace `{YOUR_ORGANIZATION_ID}` with your actual organization ID
   - You can find your organization ID by running this query in Supabase SQL Editor:
     ```sql
     SELECT id, name FROM organizations;
     ```
3. Copy the entire modified SQL script
4. Paste it into the Supabase SQL Editor
5. Click "Run" to import all 23 client records

## Features

### Summary Cards
The CRM displays 6 summary cards showing key metrics:
- **Total Clients**: Count of all active (non-churned) clients
- **Total MRR**: Sum of Monthly Recurring Revenue for all "Paying - Active" clients
- **Onboarding**: Count of clients in onboarding status
- **Testing**: Count of clients in testing status
- **High Priority**: Count of high-priority clients
- **On Hold**: Count of clients on hold

### Interactive Data Grid

The data grid includes all 18 columns from your spreadsheet:
1. Client ID (auto-generated)
2. Client Name
3. Contact Person
4. Email
5. Phone
6. Contract Value ($)
7. MRR ($)
8. Status (color-coded)
9. Current Phase
10. Next Action Required
11. Action Owner
12. Priority (High/Medium/Low)
13. Due Date
14. Last Contact Date
15. Days Since Contact (auto-calculated)
16. Revenue Status
17. Blockers/Issues
18. Notes

### Key Features

#### Inline Editing
- Click on any cell (except Client ID and Days Since Contact) to edit it
- Changes are saved automatically when you click the checkmark
- Press Escape to cancel editing

#### Sorting
- Click column headers to sort ascending/descending
- Supports sorting by any column

#### Filtering
- **Search Bar**: Filter across all fields (name, contact, email, phase, action)
- **Dropdown Filters**: Filter by Status, Priority, Action Owner, and Revenue Status
- Click "Clear Filters" to reset all filters

#### Color-Coded Status
Each status has a unique color for easy visual identification:
- **Lead**: Yellow
- **Contract Signed**: Light Green
- **Onboarding**: Light Blue
- **Setup in Progress**: Blue
- **Testing**: Pink
- **Live/Running**: Green
- **On Hold**: Light Red
- **Churned**: Gray

#### Add New Client
- Click the "+ Add Client" button in the top right
- Fill in the required fields (Client Name, Current Phase, Next Action Required)
- Client ID is auto-generated (e.g., C024, C025, etc.)
- All other fields are optional

#### Days Since Contact
This field is automatically calculated based on the "Last Contact Date":
- Displays as a number (e.g., "4" for 4 days)
- Color-coded for urgency:
  - Gray: Less than 14 days
  - Amber: 14-30 days
  - Red: More than 30 days

## Accessing the CRM

1. Log into your Lojiq platform
2. Navigate to the **Client Success Portal** (accessible from the main menu)
3. Click on the **CRM** tab in the sidebar (between Pipeline and My Day)

## API Endpoints

The CRM backend provides the following API endpoints:

### Get All Clients
```
GET /api/v1/portal/crm/clients
Query params: status, priority, action_owner, revenue_status, search, sort_by, sort_order
```

### Get Client by ID
```
GET /api/v1/portal/crm/clients/:id
```

### Create Client
```
POST /api/v1/portal/crm/clients
Body: { client_name, current_phase, next_action_required, ... }
```

### Update Client
```
PUT /api/v1/portal/crm/clients/:id
PATCH /api/v1/portal/crm/clients/:id
Body: { field: value, ... }
```

### Delete Client
```
DELETE /api/v1/portal/crm/clients/:id
```

### Get Metrics
```
GET /api/v1/portal/crm/metrics
```

### Get Filter Options
```
GET /api/v1/portal/crm/filter-options
```

## Security

The CRM feature implements enterprise-grade security:

- **Row-Level Security (RLS)**: All database queries enforce RLS policies at the PostgreSQL level
- **User JWT Authentication**: The backend uses the authenticated user's JWT token (not service-role keys) for all Supabase operations
- **Organization Isolation**: Users can only access clients from their own organization
- **Multi-tenant Architecture**: Each organization's data is completely isolated from others
- **Automatic Token Validation**: All API endpoints require valid authentication tokens
- **No Service-Role Key Exposure**: User-facing endpoints never use admin-level database keys

This security model ensures that even if application-level code has bugs, the database RLS policies provide a second layer of defense against data leaks.

## Troubleshooting

### Data Not Showing
1. Verify the database schema was created successfully
2. Check that you replaced `{YOUR_ORGANIZATION_ID}` in the seed script
3. Ensure your user is associated with the correct organization
4. Check browser console for any API errors

### Permission Errors
1. Verify RLS policies are enabled on the `lojiq_clients` table
2. Ensure your user has valid authentication token
3. Check that your user is in the `user_organizations` table

### Auto-calculation Not Working
- The "Days Since Contact" field is a generated column in PostgreSQL
- It automatically calculates when you query the data
- If it's not showing, check that the column was created with the `GENERATED ALWAYS` clause

## Support

For additional help or questions, please refer to the main Lojiq platform documentation or contact your system administrator.
