# ClearVoice Backend Server - Comprehensive Restructuring Architecture

## Executive Summary

This document outlines a complete restructuring of the ClearVoice backend server to transform it from a chaotic 40+ file root directory into a production-ready, domain-driven monolithic architecture with clear internal service boundaries. The restructuring **preserves the [`chatbot/`](chatbot/) directory as a completely independent, self-contained microservice**.

---

## Current Architecture Problems

### 1. **Root Directory Chaos (40+ files)**
- Core modules scattered: [`index.js`](index.js), [`logger.js`](logger.js), [`logging-config.js`](logging-config.js)
- Legacy route modules: [`leads.js`](leads.js), [`transfers.js`](transfers.js), [`dids.js`](dids.js), [`autodialer.js`](autodialer.js), [`ultravox.js`](ultravox.js)
- 29 debug/analysis scripts in root
- Scattered route files: [`campaign-routes.js`](campaign-routes.js), [`organization-routes.js`](organization-routes.js)

### 2. **Identity Crisis**
- [`package.json`](package.json) still named "twilio-outgoing-quickstart-js"
- Inconsistent naming patterns

### 3. **Documentation Explosion (67 files)**
- Backend documentation mixed with frontend prompts
- No domain organization

### 4. **Development Tools Scattered**
- 29 analysis/debug files in root directory
- No proper tool organization

---

## Target Architecture

### **Domain-Driven Monolithic Structure**

```
ClearVoice-Backend-Server/
├── 📁 src/                           # Main application source
│   ├── 📁 domains/                   # Business domain modules
│   │   ├── 📁 campaigns/             # Campaign management domain
│   │   │   ├── 📁 services/          # Campaign business logic
│   │   │   │   ├── CampaignService.js
│   │   │   │   ├── CampaignEngine.js
│   │   │   │   └── AutodialerService.js
│   │   │   ├── 📁 routes/            # Campaign API routes
│   │   │   │   └── campaign-routes.js
│   │   │   ├── 📁 controllers/       # Campaign controllers
│   │   │   │   └── CampaignController.js
│   │   │   └── 📁 models/            # Campaign data models
│   │   │       └── Campaign.js
│   │   │
│   │   ├── 📁 telephony/             # Voice/call management domain
│   │   │   ├── 📁 services/
│   │   │   │   ├── DIDService.js
│   │   │   │   ├── UltravoxService.js
│   │   │   │   ├── TransferService.js
│   │   │   │   └── CarrierService.js
│   │   │   ├── 📁 routes/
│   │   │   │   ├── did-routes.js
│   │   │   │   ├── transfer-routes.js
│   │   │   │   └── receptionist-webhooks.js
│   │   │   ├── 📁 adapters/          # External integrations
│   │   │   │   ├── TwilioAdapter.js
│   │   │   │   └── CarrierFactory.js
│   │   │   └── 📁 middleware/
│   │   │       └── call-validation.js
│   │   │
│   │   ├── 📁 billing/               # Billing and payments domain
│   │   │   ├── 📁 services/
│   │   │   │   ├── BillingService.js
│   │   │   │   ├── StripeService.js
│   │   │   │   ├── MeteringService.js
│   │   │   │   └── BillingCycleService.js
│   │   │   ├── 📁 routes/
│   │   │   │   ├── billing-routes.js
│   │   │   │   └── payment-routes.js
│   │   │   └── 📁 controllers/
│   │   │       └── BillingController.js
│   │   │
│   │   ├── 📁 organizations/         # Multi-tenant organization domain
│   │   │   ├── 📁 services/
│   │   │   │   ├── OrganizationService.js
│   │   │   │   ├── OrganizationDeletionService.js
│   │   │   │   ├── RBACService.js
│   │   │   │   ├── UserService.js
│   │   │   │   ├── RoleService.js
│   │   │   │   └── PermissionService.js
│   │   │   ├── 📁 routes/
│   │   │   │   ├── organization-routes.js
│   │   │   │   ├── user-routes.js
│   │   │   │   ├── role-routes.js
│   │   │   │   └── permission-routes.js
│   │   │   └── 📁 middleware/
│   │   │       ├── auth.js
│   │   │       └── rbac.js
│   │   │
│   │   ├── 📁 leads/                 # Lead management domain
│   │   │   ├── 📁 services/
│   │   │   │   └── LeadService.js
│   │   │   ├── 📁 routes/
│   │   │   │   └── lead-routes.js
│   │   │   └── 📁 controllers/
│   │   │       └── LeadController.js
│   │   │
│   │   └── 📁 analytics/             # Analytics and AI domain
│   │       ├── 📁 services/
│   │       │   ├── TranscriptAnalyzer.js
│   │       │   ├── CampaignAnalyzer.js
│   │       │   └── MetricsService.js
│   │       ├── 📁 routes/
│   │       │   └── analytics-routes.js
│   │       └── 📁 ai/
│   │           ├── AgentService.js
│   │           └── PromptManagementService.js
│   │
│   ├── 📁 shared/                    # Shared infrastructure
│   │   ├── 📁 middleware/            # Global middleware
│   │   │   ├── error-handler.js
│   │   │   ├── request-logger.js
│   │   │   └── rate-limiter.js
│   │   ├── 📁 utils/                 # Utility functions
│   │   │   ├── logger.js
│   │   │   ├── validation.js
│   │   │   └── encryption.js
│   │   ├── 📁 config/                # Configuration management
│   │   │   ├── database.js
│   │   │   ├── logging-config.js
│   │   │   └── environment.js
│   │   └── 📁 constants/             # Application constants
│   │       └── index.js
│   │
│   ├── 📁 database/                  # Database layer
│   │   ├── 📁 migrations/            # Database migrations
│   │   ├── 📁 seeds/                 # Database seeders
│   │   └── 📁 scripts/               # Database scripts
│   │
│   └── app.js                        # Main application entry
│
├── 📁 chatbot/                       # 🔒 PRESERVED - Independent microservice
│   ├── 📁 services/                  # (Untouched - already well organized)
│   ├── 📁 routes/
│   ├── 📁 websocket-handlers/
│   └── 📁 migrations/
│
├── 📁 documentation/                 # Organized documentation
│   ├── 📁 backend/                   # Backend-specific docs
│   │   ├── 📁 api/                   # API documentation
│   │   ├── 📁 architecture/          # Architecture docs
│   │   ├── 📁 deployment/            # Deployment guides
│   │   └── 📁 development/           # Development guides
│   ├── 📁 frontend/                  # Frontend integration guides
│   │   ├── 📁 prompts/               # Frontend development prompts
│   │   └── 📁 integration/           # Integration guides
│   └── 📁 system/                    # System-wide documentation
│       ├── README.md
│       └── CHANGELOG.md
│
├── 📁 tools/                         # Development and debugging tools
│   ├── 📁 analysis/                  # Analysis scripts
│   │   ├── campaign-analysis/
│   │   ├── billing-analysis/
│   │   └── ultravox-analysis/
│   ├── 📁 debug/                     # Debug utilities
│   │   ├── database-debug/
│   │   ├── billing-debug/
│   │   └── campaign-debug/
│   ├── 📁 setup/                     # Setup and initialization
│   │   ├── setup-scripts/
│   │   └── configuration/
│   └── 📁 monitoring/                # Monitoring and health checks
│       ├── health-checks/
│       └── performance/
│
├── 📁 tests/                         # Test suite
│   ├── 📁 unit/                      # Unit tests by domain
│   ├── 📁 integration/               # Integration tests
│   └── 📁 e2e/                       # End-to-end tests
│
├── 📁 config/                        # Application configuration
│   ├── environment/                  # Environment-specific configs
│   └── templates/                    # Configuration templates
│
├── index.js                          # Application entry point
├── package.json                      # Renamed to "clearvoice-backend-server"
├── .env                              # Environment variables
├── docker-compose.yml                # Docker composition
├── Dockerfile                        # Docker configuration
└── README.md                         # Project documentation
```

---

## Domain Organization Principles

### 1. **Campaign Domain**
- **Purpose**: Manages campaign lifecycle, autodialing, and execution
- **Services**: [`CampaignService.js`](services/CampaignService.js), [`CampaignEngine.js`](services/CampaignEngine.js), AutodialerService
- **Current Files**: [`campaign-routes.js`](campaign-routes.js), [`autodialer.js`](autodialer.js), related services

### 2. **Telephony Domain**
- **Purpose**: Handles all voice call operations, DIDs, transfers, carriers
- **Services**: [`DIDService.js`](services/DIDService.js), UltravoxService, TransferService
- **Current Files**: [`dids.js`](dids.js), [`transfers.js`](transfers.js), [`ultravox.js`](ultravox.js), carrier adapters

### 3. **Billing Domain**
- **Purpose**: Manages billing, payments, metering, and financial operations
- **Services**: [`BillingService.js`](services/BillingService.js), [`StripeService.js`](services/StripeService.js), [`MeteringService.js`](services/MeteringService.js)
- **Current Files**: All billing-related routes and services

### 4. **Organizations Domain**
- **Purpose**: Multi-tenant organization management, RBAC, user management
- **Services**: [`OrganizationService.js`](services/OrganizationService.js), [`RBACService.js`](services/RBACService.js), [`UserService.js`](services/UserService.js)
- **Current Files**: Organization and user management files

### 5. **Leads Domain**
- **Purpose**: Lead management and processing
- **Services**: LeadService
- **Current Files**: [`leads.js`](leads.js) and related functionality

### 6. **Analytics Domain**
- **Purpose**: AI-powered analytics, transcription analysis, metrics
- **Services**: TranscriptAnalyzer, CampaignAnalyzer
- **Current Files**: [`ai-transcript-analyzer.js`](ai-transcript-analyzer.js), analytics services

---

## File Migration Mapping

### **Root Directory Cleanup**

#### **Move to src/domains/**
```bash
# Campaign Domain
campaign-routes.js → src/domains/campaigns/routes/campaign-routes.js
autodialer.js → src/domains/campaigns/services/AutodialerService.js

# Telephony Domain  
dids.js → src/domains/telephony/services/DIDService.js
transfers.js → src/domains/telephony/services/TransferService.js
ultravox.js → src/domains/telephony/services/UltravoxService.js

# Organizations Domain
organization-routes.js → src/domains/organizations/routes/organization-routes.js

# Leads Domain
leads.js → src/domains/leads/services/LeadService.js

# Analytics Domain
ai-transcript-analyzer.js → src/domains/analytics/services/TranscriptAnalyzer.js
campaign-transcript-analyzer.js → src/domains/analytics/services/CampaignAnalyzer.js
ai-agents.js → src/domains/analytics/ai/AgentService.js
```

#### **Move to src/shared/**
```bash
logger.js → src/shared/utils/logger.js
logging-config.js → src/shared/config/logging-config.js
encryption.js → src/shared/utils/encryption.js
```

#### **Move to tools/**
```bash
# Analysis Tools
analyze-*.js → tools/analysis/campaign-analysis/
debug-*.js → tools/debug/campaign-debug/
diagnose-*.js → tools/debug/database-debug/
gather-*.js → tools/analysis/campaign-analysis/

# Setup Tools
setup-*.js → tools/setup/setup-scripts/
create-*.js → tools/setup/configuration/
fix-*.js → tools/debug/fixes/

# Test Tools
test-*.js → tools/debug/testing/
```

#### **Move to database/**
```bash
migrations/ → src/database/migrations/
scripts/ → src/database/scripts/
```

### **Documentation Reorganization**
```bash
# Backend Documentation
documentation/BILLING_*.md → documentation/backend/api/billing/
documentation/CAMPAIGN_*.md → documentation/backend/api/campaigns/
documentation/DID_*.md → documentation/backend/api/telephony/
documentation/RBAC_*.md → documentation/backend/api/organizations/

# Frontend Documentation  
documentation/FRONTEND_*.md → documentation/frontend/prompts/
documentation/BOLT_*.md → documentation/frontend/prompts/

# System Documentation
documentation/LOJIQ_*.md → documentation/system/
```

---

## Microservice Interface Contracts

### **Chatbot ↔ Main Backend Integration**

The chatbot remains completely independent but interfaces with the main backend through well-defined contracts:

#### **1. Database Shared Access**
```typescript
// Shared database tables for integration
interface SharedDatabaseContract {
  // Authentication integration
  users: UserTable
  organizations: OrganizationTable
  sessions: SessionTable
  
  // Billing integration (read-only for chatbot)
  organization_balances: BalanceTable
  billing_transactions: TransactionTable
}
```

#### **2. API Integration Points**
```typescript
// Main backend exposes these endpoints for chatbot
interface MainBackendAPI {
  // Authentication
  POST /api/auth/validate-session
  POST /api/auth/refresh-token
  
  // Organization context
  GET /api/organizations/{id}/context
  GET /api/organizations/{id}/permissions
  
  // Billing queries (read-only)
  GET /api/billing/organizations/{id}/balance
  GET /api/billing/organizations/{id}/usage
  
  // Metrics reporting
  POST /api/metrics/chatbot/usage
  POST /api/metrics/chatbot/sessions
}

// Chatbot exposes these endpoints for main backend
interface ChatbotAPI {
  // Health and status
  GET /chatbot/health
  GET /chatbot/metrics
  
  // Admin operations
  POST /chatbot/admin/organizations/{id}/reset
  GET /chatbot/admin/sessions/active
}
```

#### **3. Event-Driven Communication**
```typescript
// Optional: Future event-driven integration
interface EventContract {
  // Main backend publishes
  OrganizationCreated: { organizationId, settings }
  OrganizationDeleted: { organizationId }
  UserPermissionsChanged: { userId, organizationId, permissions }
  
  // Chatbot publishes
  ChatSessionCompleted: { sessionId, organizationId, metrics }
  ChatUsageReported: { organizationId, tokensUsed, duration }
}
```

---

## Naming Convention Standards

### **1. Service Layer**
- **Pattern**: `{Domain}Service.js`
- **Examples**: `CampaignService.js`, `BillingService.js`, `OrganizationService.js`

### **2. Route Files**
- **Pattern**: `{domain}-routes.js`
- **Examples**: `campaign-routes.js`, `billing-routes.js`, `organization-routes.js`

### **3. Controller Layer**
- **Pattern**: `{Domain}Controller.js`
- **Examples**: `CampaignController.js`, `BillingController.js`

### **4. Domain Directories**
- **Pattern**: lowercase, plural nouns
- **Examples**: `campaigns/`, `telephony/`, `organizations/`, `analytics/`

### **5. Utility Functions**
- **Pattern**: kebab-case for files, camelCase for functions
- **Examples**: `validation-utils.js`, `encryption-helper.js`

### **6. Database Files**
- **Pattern**: `{action}_{description}_{date}.sql`
- **Examples**: `add_campaign_performance_indexes_2025_01_07.sql`

---

## Documentation Structure

### **Backend Documentation** (`documentation/backend/`)
```
📁 api/                    # API documentation by domain
  ├── campaigns/           # Campaign API docs
  ├── telephony/           # Telephony API docs  
  ├── billing/             # Billing API docs
  ├── organizations/       # Organization API docs
  └── analytics/           # Analytics API docs

📁 architecture/           # Architecture documentation
  ├── domain-design.md     # Domain-driven design docs
  ├── database-schema.md   # Database documentation
  └── integration-points.md # Service integration docs

📁 deployment/             # Deployment guides
  ├── production-setup.md
  ├── docker-guide.md
  └── environment-config.md

📁 development/            # Development guides
  ├── getting-started.md
  ├── coding-standards.md
  └── testing-guide.md
```

### **Frontend Documentation** (`documentation/frontend/`)
```
📁 prompts/               # Frontend development prompts
  ├── billing/            # Billing UI prompts
  ├── campaigns/          # Campaign UI prompts
  ├── organizations/      # Organization UI prompts
  └── chat/               # Chat integration prompts

📁 integration/           # Integration guides
  ├── api-integration.md
  ├── websocket-setup.md
  └── authentication.md
```

---

## Development Tools Organization

### **tools/analysis/** - Analysis Scripts
```
📁 campaign-analysis/
  ├── analyze-campaign-success.js
  ├── analyze-campaign-calls.js
  └── campaign-success-analysis-README.md

📁 billing-analysis/
  ├── analyze-billing-changes.js
  ├── billing-categorization-analysis.js
  └── billing-analysis-README.md

📁 ultravox-analysis/
  ├── analyze-ultravox-calls-by-agent.js
  ├── ultravox-agent-analysis-README.md
  └── ultravox-call-analysis.js
```

### **tools/debug/** - Debug Utilities
```
📁 database-debug/
  ├── diagnose-database-health.js
  ├── diagnose-concurrent-call-limits.js
  └── database-troubleshooting.md

📁 billing-debug/
  ├── debug-billing-flow.js
  ├── test-billing-integrations.js
  └── billing-debug-guide.md

📁 campaign-debug/
  ├── debug-campaign-calls.js
  ├── debug-campaign-leads.js
  └── campaign-troubleshooting.md
```

### **tools/setup/** - Setup and Configuration
```
📁 setup-scripts/
  ├── setup-mike-morse-agent.js
  ├── setup-twilio-webhook.js
  └── initial-setup-guide.md

📁 configuration/
  ├── create-test-receptionist.js
  ├── create-default-outbound-prompt.js
  └── configuration-templates/
```

---

## Deployment Configuration Updates

### **Updated package.json**
```json
{
  "name": "clearvoice-backend-server",
  "description": "ClearVoice AI-powered telephony backend with integrated chatbot microservice",
  "version": "2.0.0",
  "type": "module",
  "main": "index.js",
  "scripts": {
    "start": "node index.js",
    "dev": "node --watch index.js",
    "test": "npm run test:unit && npm run test:integration",
    "test:unit": "node --test tests/unit/**/*.test.js",
    "test:integration": "node --test tests/integration/**/*.test.js",
    "migrate": "node src/database/scripts/migrate.js",
    "seed": "node src/database/scripts/seed.js",
    "docs": "node tools/docs/generate-api-docs.js"
  }
}
```

### **Docker Configuration**
```dockerfile
# Dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci --only=production

# Copy source code
COPY src/ ./src/
COPY chatbot/ ./chatbot/
COPY index.js ./
COPY .env ./

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

EXPOSE 3000

CMD ["npm", "start"]
```

### **Docker Compose**
```yaml
# docker-compose.yml
version: '3.8'

services:
  clearvoice-backend:
    build: .
    container_name: clearvoice-backend
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
    volumes:
      - ./logs:/app/logs
    depends_on:
      - database
    restart: unless-stopped

  database:
    image: postgres:15
    container_name: clearvoice-db
    environment:
      POSTGRES_DB: clearvoice
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./src/database/migrations:/docker-entrypoint-initdb.d/
    restart: unless-stopped

volumes:
  postgres_data:
```

---

## Implementation Roadmap

### **Phase 1: Foundation Setup (Week 1)**
1. **Create new directory structure** in `src/`
2. **Update package.json** with new identity and scripts
3. **Create domain directories** with proper structure
4. **Set up shared utilities** and configuration

### **Phase 2: Core Domain Migration (Week 2)**
1. **Migrate Campaign domain** (highest business value)
2. **Migrate Telephony domain** (core functionality)
3. **Update imports and references**
4. **Test core functionality**

### **Phase 3: Supporting Domains (Week 3)**
1. **Migrate Billing domain**
2. **Migrate Organizations domain**
3. **Migrate Leads and Analytics domains**
4. **Update all internal references**

### **Phase 4: Tools and Documentation (Week 4)**
1. **Reorganize development tools**
2. **Restructure documentation**
3. **Create migration scripts**
4. **Update Docker configuration**

### **Phase 5: Integration and Testing (Week 5)**
1. **Verify chatbot integration works**
2. **Run comprehensive tests**
3. **Update deployment scripts**
4. **Create rollback procedures**

### **Phase 6: Production Deployment (Week 6)**
1. **Deploy to staging environment**
2. **Performance testing**
3. **Security audit**
4. **Production deployment**

---

## Benefits of This Architecture

### **1. Clear Service Boundaries**
- Each domain has well-defined responsibilities
- Easier to understand and maintain
- Better testability and debugging

### **2. Scalability Preparation**
- Domains can be extracted to microservices later
- Clear interface contracts already defined
- Independent deployment capabilities

### **3. Developer Experience**
- Logical file organization
- Consistent naming conventions
- Proper separation of concerns

### **4. Operational Excellence**
- Organized development tools
- Proper documentation structure
- Clear deployment procedures

### **5. Chatbot Independence Preserved**
- No changes to chatbot structure
- Clean integration interfaces
- Future extraction capability maintained

---

## Migration Risk Mitigation

### **1. Incremental Migration**
- Migrate one domain at a time
- Maintain backward compatibility during transition
- Comprehensive testing at each step

### **2. Rollback Strategy**
- Keep original files until migration complete
- Document all changes for easy reversal
- Automated rollback scripts

### **3. Integration Testing**
- Verify chatbot integration at each step
- Test all API endpoints after migration
- Monitor performance impacts

### **4. Team Communication**
- Clear migration timeline
- Regular progress updates
- Documentation of all changes

---

## Conclusion

This comprehensive restructuring transforms the ClearVoice backend from a chaotic collection of root-level files into a production-ready, domain-driven architecture. The new structure:

- **Preserves chatbot independence** while providing clean integration points
- **Organizes 40+ root files** into logical domain boundaries
- **Separates development tools** from production code
- **Creates clear documentation hierarchy**
- **Establishes consistent naming conventions**
- **Prepares for future scalability needs**

The result is a maintainable, scalable, and professional backend architecture that supports both current operational needs and future growth requirements.