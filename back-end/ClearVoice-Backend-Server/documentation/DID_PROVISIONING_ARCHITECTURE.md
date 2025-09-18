# Multi-Tenant DID Provisioning Module - Architecture & Database Design

## Overview

This document outlines the comprehensive architecture and database design for a multi-tenant DID (phone number) provisioning module for ClearVoice AI's Voice-Agent platform. The system is designed to integrate seamlessly with the existing Node.js/Express.js application with PostgreSQL database and multi-tenant organization structure.

## System Architecture

### High-Level Architecture Diagram

```mermaid
graph TB
    subgraph "Client Layer"
        WEB[Web Dashboard]
        API[API Clients]
    end
    
    subgraph "API Gateway Layer"
        AUTH[Authentication Middleware]
        TENANT[Tenant Isolation Middleware]
        RATE[Rate Limiting]
    end
    
    subgraph "Application Layer"
        DID_API[DID Management API]
        BILLING_API[Billing & Balance API]
        WEBHOOK_API[Webhook Handler API]
        SEARCH_API[DID Search API]
    end
    
    subgraph "Business Logic Layer"
        DID_SERVICE[DID Service]
        BILLING_SERVICE[Billing Service]
        CARRIER_MANAGER[Carrier Manager]
        QUOTA_SERVICE[Quota Service]
        AUDIT_SERVICE[Audit Service]
    end
    
    subgraph "Carrier Adapter Layer"
        TWILIO_ADAPTER[Twilio Adapter]
        TELNYX_ADAPTER[Telnyx Adapter]
        PLIVO_ADAPTER[Plivo Adapter]
        GENERIC_ADAPTER[Generic Adapter Interface]
    end
    
    subgraph "External Services"
        TWILIO[Twilio API]
        TELNYX[Telnyx API]
        PLIVO[Plivo API]
        STRIPE[Stripe API]
    end
    
    subgraph "Data Layer"
        POSTGRES[(PostgreSQL Database)]
        REDIS[(Redis Cache)]
    end
    
    WEB --> AUTH
    API --> AUTH
    AUTH --> TENANT
    TENANT --> RATE
    RATE --> DID_API
    RATE --> BILLING_API
    RATE --> WEBHOOK_API
    RATE --> SEARCH_API
    
    DID_API --> DID_SERVICE
    BILLING_API --> BILLING_SERVICE
    WEBHOOK_API --> CARRIER_MANAGER
    SEARCH_API --> DID_SERVICE
    
    DID_SERVICE --> CARRIER_MANAGER
    DID_SERVICE --> QUOTA_SERVICE
    DID_SERVICE --> AUDIT_SERVICE
    BILLING_SERVICE --> AUDIT_SERVICE
    
    CARRIER_MANAGER --> TWILIO_ADAPTER
    CARRIER_MANAGER --> TELNYX_ADAPTER
    CARRIER_MANAGER --> PLIVO_ADAPTER
    
    TWILIO_ADAPTER --> TWILIO
    TELNYX_ADAPTER --> TELNYX
    PLIVO_ADAPTER --> PLIVO
    BILLING_SERVICE --> STRIPE
    
    DID_SERVICE --> POSTGRES
    BILLING_SERVICE --> POSTGRES
    AUDIT_SERVICE --> POSTGRES
    QUOTA_SERVICE --> REDIS
```

### Core Components

#### 1. **DID Management Service**
- Handles DID lifecycle (search, purchase, configuration, release)
- Integrates with carrier adapters
- Manages DID inventory and status
- Enforces quotas and permissions

#### 2. **Billing Service**
- Manages organization account balances
- Processes payments via Stripe integration
- Tracks usage and costs
- Handles automatic billing and invoicing

#### 3. **Carrier Manager**
- Abstracts carrier-specific implementations
- Routes requests to appropriate carrier adapters
- Handles failover and load balancing
- Manages carrier credentials and configurations

#### 4. **Quota Service**
- Enforces organization-level limits
- Tracks usage against quotas
- Provides real-time quota checking
- Manages permission-based access control

#### 5. **Audit Service**
- Comprehensive logging of all operations
- Compliance and security tracking
- Performance monitoring
- Error tracking and alerting

## Database Schema Design

### 1. Carrier Management Tables

#### Carriers Table
```sql
-- Carriers table to store supported carrier configurations
CREATE TABLE carriers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE, -- 'twilio', 'telnyx', 'plivo'
    display_name VARCHAR(255) NOT NULL, -- 'Twilio', 'Telnyx', 'Plivo'
    adapter_class VARCHAR(255) NOT NULL, -- 'TwilioAdapter', 'TelnyxAdapter', etc.
    is_active BOOLEAN NOT NULL DEFAULT true,
    api_base_url VARCHAR(500),
    webhook_base_url VARCHAR(500),
    supported_countries JSONB DEFAULT '[]'::jsonb, -- ['US', 'CA', 'GB']
    supported_number_types JSONB DEFAULT '[]'::jsonb, -- ['local', 'toll_free', 'mobile']
    capabilities JSONB DEFAULT '{}'::jsonb, -- {'sms': true, 'mms': true, 'voice': true}
    rate_limits JSONB DEFAULT '{}'::jsonb, -- {'requests_per_minute': 100}
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_carriers_name ON carriers(name);
CREATE INDEX idx_carriers_active ON carriers(is_active);
```

#### Organization Carrier Configurations
```sql
-- Carrier credentials per organization (encrypted)
CREATE TABLE organization_carrier_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    carrier_id UUID NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_primary BOOLEAN NOT NULL DEFAULT false, -- Primary carrier for this org
    credentials JSONB NOT NULL, -- Encrypted API keys, secrets, etc.
    webhook_secret VARCHAR(255), -- For webhook verification
    configuration JSONB DEFAULT '{}'::jsonb, -- Carrier-specific settings
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(organization_id, carrier_id)
);

CREATE INDEX idx_org_carrier_configs_org_id ON organization_carrier_configs(organization_id);
CREATE INDEX idx_org_carrier_configs_carrier_id ON organization_carrier_configs(carrier_id);
CREATE INDEX idx_org_carrier_configs_active ON organization_carrier_configs(is_active);
```

### 2. Enhanced DID Management Tables

#### Enhanced Phone Numbers Table
```sql
-- Enhanced phone_numbers table (extends existing)
ALTER TABLE phone_numbers 
ADD COLUMN IF NOT EXISTS carrier_id UUID REFERENCES carriers(id),
ADD COLUMN IF NOT EXISTS carrier_phone_number_id VARCHAR(255), -- Carrier's internal ID
ADD COLUMN IF NOT EXISTS number_type VARCHAR(50) DEFAULT 'local', -- 'local', 'toll_free', 'mobile'
ADD COLUMN IF NOT EXISTS country_code VARCHAR(3) DEFAULT 'US',
ADD COLUMN IF NOT EXISTS region VARCHAR(100), -- State/Province
ADD COLUMN IF NOT EXISTS city VARCHAR(100),
ADD COLUMN IF NOT EXISTS capabilities JSONB DEFAULT '{}'::jsonb, -- {'sms': true, 'mms': true, 'voice': true}
ADD COLUMN IF NOT EXISTS monthly_cost DECIMAL(10,4), -- Monthly recurring cost
ADD COLUMN IF NOT EXISTS setup_cost DECIMAL(10,4), -- One-time setup cost
ADD COLUMN IF NOT EXISTS currency VARCHAR(3) DEFAULT 'USD',
ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'active', -- 'active', 'suspended', 'pending_release'
ADD COLUMN IF NOT EXISTS purchased_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS released_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS webhook_url VARCHAR(500),
ADD COLUMN IF NOT EXISTS configuration JSONB DEFAULT '{}'::jsonb; -- Carrier-specific config

CREATE INDEX idx_phone_numbers_carrier ON phone_numbers(carrier_id);
CREATE INDEX idx_phone_numbers_type ON phone_numbers(number_type);
CREATE INDEX idx_phone_numbers_country ON phone_numbers(country_code);
CREATE INDEX idx_phone_numbers_status ON phone_numbers(status);
```

#### DID Search Cache
```sql
-- DID search filters and availability cache
CREATE TABLE did_search_cache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    carrier_id UUID NOT NULL REFERENCES carriers(id),
    search_params JSONB NOT NULL, -- Normalized search parameters
    search_hash VARCHAR(64) NOT NULL UNIQUE, -- Hash of search params for quick lookup
    results JSONB NOT NULL, -- Cached search results
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_did_search_cache_hash ON did_search_cache(search_hash);
CREATE INDEX idx_did_search_cache_expires ON did_search_cache(expires_at);
CREATE INDEX idx_did_search_cache_carrier ON did_search_cache(carrier_id);
```

### 3. Billing and Balance System

#### Organization Balances
```sql
-- Organization account balances
CREATE TABLE organization_balances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
    balance DECIMAL(12,4) NOT NULL DEFAULT 0.00, -- Current balance in USD
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    credit_limit DECIMAL(12,4) DEFAULT 0.00, -- Optional credit limit
    low_balance_threshold DECIMAL(12,4) DEFAULT 10.00, -- Alert threshold
    auto_recharge_enabled BOOLEAN DEFAULT false,
    auto_recharge_amount DECIMAL(12,4) DEFAULT 0.00,
    auto_recharge_threshold DECIMAL(12,4) DEFAULT 0.00,
    stripe_customer_id VARCHAR(255), -- Stripe customer ID
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_org_balances_low_threshold ON organization_balances(low_balance_threshold) 
WHERE balance <= low_balance_threshold;
```

#### Balance Transactions
```sql
-- Balance transactions (credits, debits, refunds)
CREATE TABLE balance_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    transaction_type VARCHAR(50) NOT NULL, -- 'credit', 'debit', 'refund', 'adjustment'
    amount DECIMAL(12,4) NOT NULL, -- Positive for credits, negative for debits
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    description TEXT NOT NULL,
    reference_type VARCHAR(50), -- 'did_purchase', 'did_monthly', 'stripe_payment', 'manual_adjustment'
    reference_id UUID, -- ID of related record (DID, payment, etc.)
    balance_before DECIMAL(12,4) NOT NULL,
    balance_after DECIMAL(12,4) NOT NULL,
    processed_by UUID REFERENCES users(id), -- User who processed (for manual adjustments)
    stripe_payment_intent_id VARCHAR(255), -- Stripe payment reference
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_balance_transactions_org_id ON balance_transactions(organization_id);
CREATE INDEX idx_balance_transactions_type ON balance_transactions(transaction_type);
CREATE INDEX idx_balance_transactions_reference ON balance_transactions(reference_type, reference_id);
CREATE INDEX idx_balance_transactions_created ON balance_transactions(created_at);
```

#### DID Usage Records
```sql
-- DID usage and cost tracking
CREATE TABLE did_usage_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    phone_number_id UUID NOT NULL REFERENCES phone_numbers(id) ON DELETE CASCADE,
    usage_type VARCHAR(50) NOT NULL, -- 'monthly_fee', 'setup_fee', 'usage_fee'
    usage_period_start DATE,
    usage_period_end DATE,
    quantity DECIMAL(10,4) DEFAULT 1, -- For usage-based billing
    unit_cost DECIMAL(10,4) NOT NULL,
    total_cost DECIMAL(10,4) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    billed_at TIMESTAMP WITH TIME ZONE,
    balance_transaction_id UUID REFERENCES balance_transactions(id),
    carrier_invoice_id VARCHAR(255), -- Carrier's invoice reference
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_did_usage_org_id ON did_usage_records(organization_id);
CREATE INDEX idx_did_usage_phone_id ON did_usage_records(phone_number_id);
CREATE INDEX idx_did_usage_period ON did_usage_records(usage_period_start, usage_period_end);
CREATE INDEX idx_did_usage_type ON did_usage_records(usage_type);
```

### 4. Quota and Permission System

#### Organization DID Quotas
```sql
-- Organization DID quotas and limits
CREATE TABLE organization_did_quotas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
    max_dids INTEGER DEFAULT 10, -- Maximum DIDs allowed
    max_monthly_spend DECIMAL(10,4) DEFAULT 100.00, -- Monthly spend limit
    max_setup_spend DECIMAL(10,4) DEFAULT 50.00, -- Setup cost limit
    allowed_countries JSONB DEFAULT '["US"]'::jsonb, -- Allowed countries
    allowed_number_types JSONB DEFAULT '["local"]'::jsonb, -- Allowed number types
    require_approval_above DECIMAL(10,4) DEFAULT 10.00, -- Require approval for costs above this
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

#### DID Permissions
```sql
-- DID management permissions
CREATE TABLE did_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission_type VARCHAR(50) NOT NULL, -- 'view', 'purchase', 'release', 'configure'
    granted_by UUID REFERENCES users(id),
    granted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    UNIQUE(organization_id, user_id, permission_type)
);

CREATE INDEX idx_did_permissions_org_user ON did_permissions(organization_id, user_id);
CREATE INDEX idx_did_permissions_type ON did_permissions(permission_type);
```

### 5. Audit and Event System

#### DID Audit Logs
```sql
-- Comprehensive audit log for all DID operations
CREATE TABLE did_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id), -- NULL for system actions
    action VARCHAR(100) NOT NULL, -- 'search', 'purchase', 'release', 'configure', 'webhook_received'
    resource_type VARCHAR(50) NOT NULL, -- 'did', 'balance', 'quota', 'carrier_config'
    resource_id UUID, -- ID of affected resource
    details JSONB NOT NULL DEFAULT '{}'::jsonb, -- Action details, old/new values
    ip_address INET,
    user_agent TEXT,
    api_endpoint VARCHAR(255),
    carrier_id UUID REFERENCES carriers(id),
    status VARCHAR(50) DEFAULT 'success', -- 'success', 'failed', 'pending'
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_did_audit_org_id ON did_audit_logs(organization_id);
CREATE INDEX idx_did_audit_user_id ON did_audit_logs(user_id);
CREATE INDEX idx_did_audit_action ON did_audit_logs(action);
CREATE INDEX idx_did_audit_created ON did_audit_logs(created_at);
CREATE INDEX idx_did_audit_resource ON did_audit_logs(resource_type, resource_id);
```

#### Webhook Events
```sql
-- Webhook event tracking
CREATE TABLE webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    carrier_id UUID NOT NULL REFERENCES carriers(id),
    event_type VARCHAR(100) NOT NULL, -- 'number.purchased', 'number.released', 'billing.updated'
    event_id VARCHAR(255), -- Carrier's event ID
    phone_number_id UUID REFERENCES phone_numbers(id),
    payload JSONB NOT NULL,
    signature VARCHAR(500), -- Webhook signature for verification
    processed BOOLEAN DEFAULT false,
    processed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_webhook_events_org_id ON webhook_events(organization_id);
CREATE INDEX idx_webhook_events_carrier ON webhook_events(carrier_id);
CREATE INDEX idx_webhook_events_processed ON webhook_events(processed);
CREATE INDEX idx_webhook_events_phone ON webhook_events(phone_number_id);
CREATE INDEX idx_webhook_events_type ON webhook_events(event_type);
```

## Carrier Adapter Interface Specification

### Core Interface Definition

```typescript
interface CarrierAdapter {
  // Carrier identification
  getCarrierName(): string;
  getCarrierDisplayName(): string;
  
  // Authentication and configuration
  authenticate(credentials: CarrierCredentials): Promise<boolean>;
  validateCredentials(credentials: CarrierCredentials): Promise<boolean>;
  
  // DID search and availability
  searchAvailableNumbers(filters: DIDSearchFilters): Promise<AvailableNumber[]>;
  checkNumberAvailability(phoneNumber: string): Promise<boolean>;
  
  // DID lifecycle management
  purchaseNumber(phoneNumber: string, config: PurchaseConfig): Promise<PurchaseResult>;
  releaseNumber(phoneNumber: string): Promise<ReleaseResult>;
  configureNumber(phoneNumber: string, config: NumberConfig): Promise<ConfigResult>;
  
  // Information retrieval
  getNumberDetails(phoneNumber: string): Promise<NumberDetails>;
  getAccountBalance(): Promise<BalanceInfo>;
  listOwnedNumbers(): Promise<OwnedNumber[]>;
  
  // Webhook management
  setupWebhook(webhookUrl: string, events: string[]): Promise<WebhookConfig>;
  verifyWebhookSignature(payload: string, signature: string, secret: string): boolean;
  parseWebhookEvent(payload: any): WebhookEvent;
  
  // Cost and billing
  getNumberCost(phoneNumber: string): Promise<CostInfo>;
  getBillingHistory(startDate: Date, endDate: Date): Promise<BillingRecord[]>;
}
```

### Data Type Definitions

```typescript
interface DIDSearchFilters {
  country?: string;
  areaCode?: string;
  region?: string;
  city?: string;
  numberType?: 'local' | 'toll_free' | 'mobile';
  capabilities?: {
    sms?: boolean;
    mms?: boolean;
    voice?: boolean;
  };
  maxResults?: number;
  priceRange?: {
    min?: number;
    max?: number;
  };
}

interface AvailableNumber {
  phoneNumber: string;
  friendlyName: string;
  country: string;
  region: string;
  city: string;
  areaCode: string;
  numberType: string;
  capabilities: {
    sms: boolean;
    mms: boolean;
    voice: boolean;
  };
  pricing: {
    setupCost: number;
    monthlyCost: number;
    currency: string;
  };
  metadata?: Record<string, any>;
}

interface PurchaseResult {
  success: boolean;
  phoneNumber: string;
  carrierNumberId: string;
  costs: {
    setupCost: number;
    monthlyCost: number;
    currency: string;
  };
  error?: string;
  metadata?: Record<string, any>;
}
```

## API Versioning Strategy

### Version Management Structure

```mermaid
graph LR
    subgraph "API Versioning Structure"
        V1["/api/v1/dids/*"]
        V2["/api/v2/dids/*"]
        LATEST["/api/latest/dids/*"]
    end
    
    subgraph "Version Management"
        HEADER["Accept-Version Header"]
        PARAM["?version=1.0 Parameter"]
        PATH["Path-based Versioning"]
    end
    
    subgraph "Backward Compatibility"
        DEPRECATION["Deprecation Warnings"]
        MIGRATION["Migration Guides"]
        SUNSET["Sunset Timelines"]
    end
```

### API Endpoint Structure

#### Core DID Management Endpoints
- `GET /api/v1/dids` - List organization's DIDs
- `POST /api/v1/dids/search` - Search available DIDs
- `POST /api/v1/dids/purchase` - Purchase a DID
- `PUT /api/v1/dids/{id}/configure` - Configure DID settings
- `DELETE /api/v1/dids/{id}` - Release a DID

#### Billing and Balance Endpoints
- `GET /api/v1/billing/balance` - Get organization balance
- `POST /api/v1/billing/balance/add` - Add balance (master admin only)
- `GET /api/v1/billing/transactions` - List balance transactions
- `POST /api/v1/billing/stripe/payment-intent` - Create Stripe payment

#### Quota and Permission Endpoints
- `GET /api/v1/quotas` - Get organization quotas
- `PUT /api/v1/quotas` - Update quotas (master admin only)
- `GET /api/v1/permissions` - List DID permissions
- `POST /api/v1/permissions` - Grant DID permissions

## Event System Design

### Webhook Event Flow

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant CarrierAdapter
    participant Carrier
    participant WebhookHandler
    participant Database
    
    Client->>API: Purchase DID Request
    API->>Database: Check balance & quotas
    API->>CarrierAdapter: Purchase number
    CarrierAdapter->>Carrier: API call to purchase
    Carrier-->>CarrierAdapter: Purchase confirmation
    CarrierAdapter-->>API: Purchase result
    API->>Database: Update DID record & balance
    API-->>Client: Purchase confirmation
    
    Carrier->>WebhookHandler: Webhook event
    WebhookHandler->>Database: Log webhook event
    WebhookHandler->>Database: Update DID status
    WebhookHandler->>API: Trigger internal event
```

### Event Types

#### DID Events
- `did.search.requested` - DID search initiated
- `did.purchase.requested` - DID purchase initiated
- `did.purchase.completed` - DID successfully purchased
- `did.purchase.failed` - DID purchase failed
- `did.configured` - DID configuration updated
- `did.released` - DID released/cancelled

#### Billing Events
- `balance.updated` - Account balance changed
- `balance.low` - Balance below threshold
- `payment.received` - Payment processed
- `payment.failed` - Payment failed

#### Quota Events
- `quota.exceeded` - Quota limit reached
- `quota.warning` - Approaching quota limit

## Data Model Relationships

```mermaid
erDiagram
    organizations ||--o{ organization_balances : has
    organizations ||--o{ organization_carrier_configs : configures
    organizations ||--o{ phone_numbers : owns
    organizations ||--o{ organization_did_quotas : has
    organizations ||--o{ did_permissions : grants
    
    carriers ||--o{ organization_carrier_configs : supports
    carriers ||--o{ phone_numbers : provides
    carriers ||--o{ webhook_events : generates
    carriers ||--o{ did_search_cache : caches
    
    phone_numbers ||--o{ did_usage_records : tracks
    phone_numbers ||--o{ webhook_events : affects
    
    organization_balances ||--o{ balance_transactions : records
    balance_transactions ||--o{ did_usage_records : bills
    
    users ||--o{ did_permissions : receives
    users ||--o{ did_audit_logs : performs
    users ||--o{ balance_transactions : processes
    
    did_audit_logs }o--|| organizations : belongs_to
    webhook_events }o--|| organizations : belongs_to
```

## Security Considerations

### Multi-Tenant Data Isolation
- All queries must include organization_id filtering
- Row-level security policies for sensitive data
- Encrypted storage of carrier credentials
- API key rotation and management

### Authentication & Authorization
- JWT-based authentication with role validation
- Permission-based access control for DID operations
- Master admin privileges for system-wide operations
- Audit logging for all privileged actions

### Webhook Security
- Signature verification for all webhook events
- Rate limiting and DDoS protection
- Secure credential storage and rotation
- Event replay protection

## Performance Considerations

### Caching Strategy
- Redis caching for DID search results
- Organization quota caching
- Carrier rate limit tracking
- Balance and transaction caching

### Database Optimization
- Proper indexing for multi-tenant queries
- Partitioning for large audit tables
- Connection pooling and query optimization
- Read replicas for reporting queries

### Scalability
- Horizontal scaling of API services
- Carrier adapter load balancing
- Asynchronous webhook processing
- Background job processing for billing

## Implementation Phases

### Phase 1: Core Infrastructure
1. Database schema creation
2. Basic carrier adapter interface
3. Twilio adapter implementation
4. Core DID management APIs

### Phase 2: Billing System
1. Balance management system
2. Stripe integration
3. Usage tracking and billing
4. Quota enforcement

### Phase 3: Advanced Features
1. Additional carrier adapters (Telnyx, Plivo)
2. Advanced search and filtering
3. Webhook event system
4. Comprehensive audit logging

### Phase 4: Optimization
1. Performance optimization
2. Advanced caching
3. Monitoring and alerting
4. Documentation and testing

## Conclusion

This architecture provides a robust, scalable, and secure foundation for multi-tenant DID provisioning. The design emphasizes:

- **Extensibility** through the carrier adapter pattern
- **Security** with comprehensive audit trails and multi-tenant isolation
- **Scalability** with proper caching and database design
- **Maintainability** with clear separation of concerns
- **Compliance** with detailed logging and permission systems

The modular design allows for incremental implementation while maintaining system integrity and performance.