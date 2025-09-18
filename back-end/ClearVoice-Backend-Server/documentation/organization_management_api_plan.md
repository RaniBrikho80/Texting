# Organization Data Model & API Requirements Specification

## 1. Introduction

This document outlines the data model and API specifications for implementing organization management. The primary goal is to allow a Master Administrator to create and manage organizations, with each new organization having its own dedicated Twilio subaccount and TwiML application.

## 2. `organizations` Table Schema Notes

The `organizations` table stores core information about each tenant.

**Base Schema (from [`organizations.sql`](organizations.sql)):**
```sql
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL UNIQUE,
    industry VARCHAR(100),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Existing Twilio-related field (as per [`migrations/add_twiml_app_sid_to_organizations.sql`](migrations/add_twiml_app_sid_to_organizations.sql)):**
*   `twiml_app_sid` (VARCHAR or TEXT): Stores the SID of the TwiML application.

**Proposed New Fields for Full Twilio Integration & Management:**
*   `twilio_account_sid` (VARCHAR(255) UNIQUE): To store the SID of the Twilio subaccount.
*   `twilio_auth_token` (TEXT, encrypted): To store the Auth Token for the Twilio subaccount. **Security Note**: This must be encrypted at rest.
*   `twilio_api_key` (VARCHAR(255) UNIQUE): To store the API Key SID for the Twilio subaccount.
*   `twilio_api_secret` (TEXT, encrypted): To store the API Key Secret for the Twilio subaccount. **Security Note**: This must be encrypted at rest.
*   `status` (VARCHAR(50), e.g., 'pending_setup', 'active', 'suspended', 'deleted'): To manage the lifecycle of the organization. Default to 'active'.
*   `owner_user_id` (UUID, FOREIGN KEY REFERENCES `users(id)`): To identify the creator or primary owner of the organization.

**Conceptual Revised `organizations` Table Schema (Illustrative):**
```sql
-- This is a conceptual representation. Actual changes will be via migration scripts.
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL UNIQUE,
    industry VARCHAR(100),
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'active',      -- Added
    owner_user_id UUID REFERENCES users(id),           -- Added
    twilio_account_sid VARCHAR(255) UNIQUE,            -- Added
    twilio_auth_token TEXT,                            -- Added (Encrypted)
    twilio_api_key VARCHAR(255) UNIQUE,                -- Added
    twilio_api_secret TEXT,                            -- Added (Encrypted)
    twiml_app_sid VARCHAR(255) UNIQUE,                 -- Existing
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## 3. `organization_memberships` Table Review

The existing [`organization_memberships.sql`](organization_memberships.sql) schema is suitable for managing user roles and access within organizations.
```sql
CREATE TABLE IF NOT EXISTS organization_memberships (
    membership_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL, -- e.g., 'admin', 'member', 'master'
    privileges JSONB,          -- Optional: for fine-grained permissions
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```
The `role` field will be crucial for implementing permissions, including identifying "Master Administrators" if a global role approach is taken via this table.

## 4. API Endpoints for Organization CRUD

### 4.1. `POST /api/v1/organizations`
*   **Description**: Create a new organization.
*   **Request Payload (JSON Body)**:
    ```json
    {
      "name": "string (required, unique)",
      "industry": "string (optional)",
      "description": "string (optional)"
    }
    ```
*   **Success Response (201 Created)**:
    ```json
    {
      "id": "uuid",
      "name": "string",
      "industry": "string",
      "description": "string",
      "status": "string (e.g., 'active')",
      "owner_user_id": "uuid",
      "twilio_account_sid": "string",
      "twiml_app_sid": "string",
      "created_at": "timestamp",
      "updated_at": "timestamp"
    }
    ```
    *(Note: Sensitive credentials like `twilio_auth_token`, `twilio_api_key`, `twilio_api_secret` are NOT returned).*
*   **Potential Error Responses**:
    *   `400 Bad Request`: Invalid input (e.g., missing name, name already exists).
        ```json
        { "error": "Invalid input", "details": "Organization name is required and must be unique." }
        ```
    *   `401 Unauthorized`: User is not authenticated.
    *   `403 Forbidden`: User is not a Master Administrator.
    *   `500 Internal Server Error`: Failure during Twilio resource creation or database operation.
        ```json
        { "error": "Failed to create organization", "details": "Detailed error message, e.g., Could not create Twilio subaccount." }
        ```

### 4.2. `GET /api/v1/organizations`
*   **Description**: List all organizations (primarily for Master Administrators).
*   **Request Payload**:
    *   Query Parameters (optional):
        *   `status` (string): Filter by organization status.
        *   `page` (integer, default: 1): For pagination.
        *   `limit` (integer, default: 10): For pagination.
*   **Success Response (200 OK)**:
    ```json
    {
      "data": [
        {
          "id": "uuid",
          "name": "string",
          "industry": "string",
          "status": "string",
          "created_at": "timestamp"
        }
      ],
      "pagination": {
        "total_items": "integer",
        "total_pages": "integer",
        "current_page": "integer",
        "limit": "integer"
      }
    }
    ```
*   **Potential Error Responses**:
    *   `401 Unauthorized`.
    *   `403 Forbidden`.
    *   `500 Internal Server Error`.

### 4.3. `GET /api/v1/organizations/:orgId`
*   **Description**: Get details of a specific organization.
*   **Request Payload**:
    *   Path Parameters: `orgId` (uuid, required).
*   **Success Response (200 OK)**:
    ```json
    {
      "id": "uuid",
      "name": "string",
      "industry": "string",
      "description": "string",
      "status": "string",
      "owner_user_id": "uuid",
      "twilio_account_sid": "string", // Consider client needs
      "twiml_app_sid": "string",      // Consider client needs
      "created_at": "timestamp",
      "updated_at": "timestamp"
    }
    ```
*   **Potential Error Responses**:
    *   `401 Unauthorized`.
    *   `403 Forbidden` (if user lacks access).
    *   `404 Not Found`: Organization with `orgId` does not exist.
    *   `500 Internal Server Error`.

### 4.4. `PUT /api/v1/organizations/:orgId`
*   **Description**: Update an organization's details.
*   **Request Payload**:
    *   Path Parameters: `orgId` (uuid, required).
    *   JSON Body:
        ```json
        {
          "name": "string (optional)",
          "industry": "string (optional)",
          "description": "string (optional)",
          "status": "string (optional, e.g., 'active', 'suspended')"
        }
        ```
*   **Success Response (200 OK)**:
    ```json
    {
      "id": "uuid",
      "name": "string",
      "industry": "string",
      "description": "string",
      "status": "string",
      "owner_user_id": "uuid",
      "twilio_account_sid": "string",
      "twiml_app_sid": "string",
      "created_at": "timestamp",
      "updated_at": "timestamp"
    }
    ```
*   **Potential Error Responses**:
    *   `400 Bad Request`: Invalid input.
    *   `401 Unauthorized`.
    *   `403 Forbidden`.
    *   `404 Not Found`.
    *   `500 Internal Server Error`.

### 4.5. `DELETE /api/v1/organizations/:orgId`
*   **Description**: Deactivate or (soft) delete an organization.
*   **Request Payload**:
    *   Path Parameters: `orgId` (uuid, required).
*   **Success Response**:
    *   For soft delete (recommended): `200 OK`
        ```json
        {
          "message": "Organization status updated to 'deleted'.",
          "id": "uuid",
          "status": "deleted"
        }
        ```
    *   For hard delete: `204 No Content`
*   **Potential Error Responses**:
    *   `401 Unauthorized`.
    *   `403 Forbidden`.
    *   `404 Not Found`.
    *   `500 Internal Server Error` (e.g., if Twilio subaccount operations fail).

## 5. Detail "Create Organization" Logic (`POST /api/v1/organizations`)

1.  **Input**: `name` (required), `industry` (optional), `description` (optional).
2.  **Authentication & Authorization**: Verify authenticated user is a "Master Administrator".
3.  **Database Pre-check**: Ensure `name` is unique in the `organizations` table.
4.  **Twilio Subaccount Creation**:
    *   Use master Twilio Account SID & Auth Token (from secure config).
    *   Call `POST https://api.twilio.com/2010-04-01/Accounts.json` with `FriendlyName`.
    *   Retrieve new subaccount `sid` (`twilio_account_sid`) and `auth_token` (`twilio_auth_token`).
5.  **Create Twilio API Key & Secret for Subaccount**:
    *   Use new subaccount SID & Auth Token.
    *   Call `POST https://api.twilio.com/2010-04-01/Accounts/{SubaccountSid}/Keys.json`.
    *   Retrieve API Key `sid` (`twilio_api_key`) and `secret` (`twilio_api_secret`).
6.  **Create TwiML Application in Subaccount**:
    *   Use new subaccount SID & Auth Token (or new API Key/Secret).
    *   Call `POST https://api.twilio.com/2010-04-01/Accounts/{SubaccountSid}/Applications.json`.
    *   Payload:
        ```json
        {
          "FriendlyName": "{OrganizationName} TwiML App",
          "VoiceUrl": "https://<your_app_base_url>/ai5/voice/incoming", // Generic webhook
          "VoiceMethod": "POST"
        }
        ```
        *(The backend handler for `/ai5/voice/incoming` will use `AccountSid` from Twilio's request to identify the organization).*
    *   Retrieve TwiML App `sid` (this will update the existing `twiml_app_sid` or confirm its value if pre-provisioned). If the TwiML app is created here, its SID is stored.
7.  **Store Organization Data in Supabase**:
    *   Create a record in `organizations` with input data, `owner_user_id` (Master Admin's ID), all retrieved Twilio SIDs, and encrypted tokens/secrets. Set `status` to 'active'.
    *   Retrieve the new organization's `id`.
8.  **Create Organization Membership (Recommended)**:
    *   Add Master Admin to `organization_memberships` for the new org with an 'admin' or 'master' role.
9.  **Output**: Return 201 Created with new organization details (excluding sensitive credentials).

**Transaction Management**: Steps 4-8 should be atomic. Failures should trigger rollbacks or compensating actions (e.g., cleanup of created Twilio resources). A `status` like 'pending_setup' can track incomplete creations.

## 6. Permissions (Initial Thoughts)

*   **Master Administrator Role**:
    *   Full CRUD access to all `/api/v1/organizations` endpoints.
    *   Identification: Via a flag/role in the `users` table (e.g., `is_master_admin: true` or `system_role: 'master_admin'`) or a special entry in `organization_memberships` (e.g., `role: 'platform_master_admin'` where `organization_id` might be NULL or a sentinel value). A dedicated attribute on the `users` table is often cleaner for global roles.
*   **Regular Organization Admins/Members**:
    *   Access will be scoped to their own organization(s).
    *   Details to be defined with membership and role-based access control (RBAC) for specific organizations.

This plan provides a foundation for building the organization management feature.