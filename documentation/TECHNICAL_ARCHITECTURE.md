# lojiq AI - Technical Architecture Document

**Version:** 1.0  
**Last Updated:** January 29, 2026  
**Classification:** Internal Engineering Documentation

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture Diagram](#2-architecture-diagram)
3. [Frontend Architecture](#3-frontend-architecture)
4. [Backend Architecture](#4-backend-architecture)
5. [Database Structure](#5-database-structure)
6. [Third-Party Integrations](#6-third-party-integrations)
7. [Authentication & Security](#7-authentication--security)
8. [Environment Variables & Configuration Management](#8-environment-variables--configuration-management)
9. [Deployment Process](#9-deployment-process)
10. [Scaling Considerations](#10-scaling-considerations)
11. [Future Architecture Goals](#11-future-architecture-goals)

---

## 1. System Overview

### 1.1 Platform Purpose

lojiq AI is a multi-tenant, AI-powered communication platform designed for sales automation, lead engagement, and customer service. The platform leverages artificial intelligence to power voice calls and SMS messaging, enabling businesses to:

- **Automate Outbound Sales Campaigns** - AI-driven calling with intelligent conversation handling
- **Deploy AI Receptionists** - Inbound call handling with business hour routing, voicemail, and warm transfers
- **Run SMS Drip Campaigns** - Automated, personalized text messaging with AI-generated content
- **Capture and Manage Leads** - CRM integration with deal detection and pipeline management
- **Provide Real-Time Analytics** - Campaign performance, call transcripts, and business intelligence

### 1.2 Core Value Propositions

| Capability | Description |
|------------|-------------|
| **AI Voice Agents** | Ultravox-powered conversational AI for natural phone interactions |
| **Multi-Tenant SaaS** | Complete data isolation with organization-based access control |
| **Omnichannel Communication** | Unified voice and SMS capabilities across multiple providers |
| **Compliance-First Design** | TCPA, A2P 10DLC, DNC list management built-in |
| **Real-Time Operations** | Live dashboards, Socket.IO updates, instant notifications |

### 1.3 Technology Stack Summary

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Framer Motion |
| **Backend** | Node.js, Express.js, Socket.IO |
| **Database** | PostgreSQL (Supabase-hosted with Row-Level Security) |
| **AI/Voice** | Ultravox (voice agents), OpenRouter (LLM gateway) |
| **Telephony** | Twilio (voice/SMS primary), Telnyx (SMS failover) |
| **Payments** | Stripe (subscriptions, metered billing) |
| **Authentication** | Supabase Auth with JWT tokens |

---

## 2. Architecture Diagram

### 2.1 High-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT LAYER                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────┐  ┌──────────────────────┐  ┌────────────────────┐ │
│  │   React SPA (Vite)   │  │   Twilio Voice SDK   │  │  Socket.IO Client  │ │
│  │   - Dashboard Pages  │  │   - Softphone        │  │  - Real-time       │ │
│  │   - Campaign Mgmt    │  │   - Agent Extension  │  │    Updates         │ │
│  │   - Analytics        │  │   - Call Controls    │  │  - Notifications   │ │
│  └──────────┬───────────┘  └──────────┬───────────┘  └─────────┬──────────┘ │
└─────────────┼──────────────────────────┼─────────────────────────┼───────────┘
              │ HTTPS (REST API)         │ WebRTC                  │ WSS
              ▼                          ▼                         ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                             API GATEWAY LAYER                                │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                    Express.js Application Server                      │   │
│  │  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────────┐  │   │
│  │  │ Auth       │  │ Rate       │  │ Org        │  │ Request        │  │   │
│  │  │ Middleware │─▶│ Limiting   │─▶│ Resolution │─▶│ Validation     │  │   │
│  │  └────────────┘  └────────────┘  └────────────┘  └────────────────┘  │   │
│  │                                                                       │   │
│  │  API Versioning: /api/v1/*                                           │   │
│  │  Socket.IO Server: Real-time event distribution                       │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          DOMAIN SERVICES LAYER                               │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────────────────┐│
│  │  Telephony  │ │  Campaigns  │ │  Billing    │ │    AI Agents            ││
│  │  Domain     │ │  Domain     │ │  Domain     │ │    Domain               ││
│  │ ─────────── │ │ ─────────── │ │ ─────────── │ │ ───────────────────────  ││
│  │ • Calls     │ │ • Voice     │ │ • Stripe    │ │ • Ultravox Integration  ││
│  │ • SMS       │ │ • SMS Drip  │ │ • Usage     │ │ • Prompt Management     ││
│  │ • DIDs      │ │ • Leads     │ │ • Invoices  │ │ • Context Memory        ││
│  │ • Phone Book│ │ • Analytics │ │ • CPS       │ │ • Tool Execution        ││
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────────────────┘│
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────────────────┐│
│  │Organizations│ │   Auth      │ │Notifications│ │      Integrations       ││
│  │  Domain     │ │  Domain     │ │   Domain    │ │       Domain            ││
│  │ ─────────── │ │ ─────────── │ │ ─────────── │ │ ───────────────────────  ││
│  │ • Tenants   │ │ • JWT       │ │ • SMS Alerts│ │ • Salesforce            ││
│  │ • Users     │ │ • Sessions  │ │ • Email     │ │ • GoHighLevel           ││
│  │ • Roles     │ │ • RBAC      │ │ • Real-time │ │ • Calendars             ││
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           DATA PERSISTENCE LAYER                             │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                    Supabase (PostgreSQL)                              │   │
│  │  ┌─────────────────────────────────────────────────────────────────┐ │   │
│  │  │  Row-Level Security (RLS) - Multi-tenant Data Isolation         │ │   │
│  │  │  ─────────────────────────────────────────────────────────────  │ │   │
│  │  │  organizations ◄─┬─► users           ◄─► user_roles             │ │   │
│  │  │       │          │                                               │ │   │
│  │  │       ├──────────┼─► campaigns       ◄─► campaign_leads         │ │   │
│  │  │       │          │                                               │ │   │
│  │  │       ├──────────┼─► ai_agents       ◄─► receptionist_configs   │ │   │
│  │  │       │          │                                               │ │   │
│  │  │       ├──────────┼─► phone_numbers   ◄─► call_logs              │ │   │
│  │  │       │          │                                               │ │   │
│  │  │       └──────────┴─► balance_transactions ◄─► subscriptions     │ │   │
│  │  └─────────────────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                        EXTERNAL SERVICES LAYER                               │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ │
│  │  Ultravox  │ │   Twilio   │ │   Telnyx   │ │  Stripe    │ │ OpenRouter │ │
│  │ ────────── │ │ ────────── │ │ ────────── │ │ ────────── │ │ ────────── │ │
│  │ AI Voice   │ │ Voice/SMS  │ │ SMS        │ │ Payments   │ │ LLM API    │ │
│  │ Agents     │ │ Primary    │ │ Failover   │ │ Billing    │ │ Gateway    │ │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘ └────────────┘ │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐                               │
│  │ Salesforce │ │ SendGrid   │ │  Calendars │                               │
│  │ ────────── │ │ ────────── │ │ ────────── │                               │
│  │ CRM Sync   │ │ Email      │ │ Google/MS  │                               │
│  └────────────┘ └────────────┘ └────────────┘                               │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         INBOUND CALL FLOW                                    │
└─────────────────────────────────────────────────────────────────────────────┘

  Caller                Twilio              Backend           Ultravox
    │                     │                    │                  │
    │  Dials DID          │                    │                  │
    │ ──────────────────▶ │                    │                  │
    │                     │  Webhook POST      │                  │
    │                     │ ─────────────────▶ │                  │
    │                     │                    │  Lookup Agent    │
    │                     │                    │  & Config        │
    │                     │                    │ ────────────────▶│
    │                     │                    │                  │
    │                     │                    │  Create Call     │
    │                     │                    │◀────────────────│
    │                     │  TwiML: <Connect>  │                  │
    │                     │◀──────────────────│                  │
    │◀──────────────────▶│◀──────────────────────────────────────│
    │   Voice Stream      │              WebSocket                │
    │                     │                    │                  │
    │                     │                    │  Tool Calls      │
    │                     │                    │◀────────────────│
    │                     │                    │  (Transfer, etc) │
    │                     │                    │ ────────────────▶│
    │                     │                    │                  │

┌─────────────────────────────────────────────────────────────────────────────┐
│                        OUTBOUND CAMPAIGN FLOW                                │
└─────────────────────────────────────────────────────────────────────────────┘

  Dashboard            Backend              Queue              Twilio
     │                    │                   │                   │
     │  Start Campaign    │                   │                   │
     │ ─────────────────▶ │                   │                   │
     │                    │  Queue Leads      │                   │
     │                    │ ────────────────▶ │                   │
     │                    │                   │                   │
     │                    │  Process Batch    │                   │
     │                    │ ◀───────────────  │                   │
     │                    │                   │                   │
     │                    │  Initiate Call    │                   │
     │                    │ ──────────────────────────────────── ▶│
     │                    │                   │                   │
     │  Real-time Update  │                   │                   │
     │ ◀──────────────── │  (Socket.IO)      │                   │
     │                    │                   │                   │
```

---

## 3. Frontend Architecture

### 3.1 Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Framework** | React 18.3 | Component-based UI |
| **Build Tool** | Vite 5.4 | Fast development & bundling |
| **Language** | TypeScript 5.5 | Type safety |
| **Styling** | Tailwind CSS 3.4 | Utility-first CSS |
| **State Management** | Zustand 5.0 | Lightweight global state |
| **Routing** | React Router 6.22 | Client-side navigation |
| **Animations** | Framer Motion 11 | Fluid UI transitions |
| **Forms** | Native React + Zod | Validation |
| **Real-time** | Socket.IO Client | Live updates |
| **Voice** | Twilio Voice SDK | Softphone capability |

### 3.2 Directory Structure

```
front-end/
├── src/
│   ├── assets/              # Static assets (images, icons)
│   ├── components/          # Reusable UI components (~200+ components)
│   │   ├── billing/         # Billing-related components
│   │   ├── campaigns/       # Campaign management UI
│   │   ├── common/          # Shared components (buttons, modals)
│   │   ├── dashboard/       # Dashboard widgets
│   │   └── ...
│   ├── config/              # App configuration
│   ├── contexts/            # React Context providers
│   │   ├── AuthContext.tsx
│   │   ├── OrganizationContext.tsx
│   │   ├── ThemeContext.tsx
│   │   └── SocketContext.tsx
│   ├── hooks/               # Custom React hooks
│   │   ├── useAuth.ts
│   │   ├── useCampaigns.ts
│   │   ├── useSocket.ts
│   │   └── ...
│   ├── lib/                 # Utility libraries
│   │   ├── axiosConfig.ts   # API client configuration
│   │   ├── supabase.ts      # Supabase client
│   │   └── ...
│   ├── pages/               # Route-level components
│   │   ├── Dashboard.tsx
│   │   ├── Campaigns.tsx
│   │   ├── Inbound.tsx
│   │   └── ...
│   ├── services/            # API service layers
│   │   ├── texting/
│   │   ├── planDetectionApi.ts
│   │   └── ...
│   ├── stores/              # Zustand stores
│   ├── types/               # TypeScript type definitions
│   ├── utils/               # Helper functions
│   ├── main.tsx             # Application entry point
│   └── index.css            # Global styles
├── public/                  # Static public assets
├── dist/                    # Production build output
└── package.json
```

### 3.3 Key Architectural Patterns

#### Component Organization
- **Feature-Based Structure**: Components grouped by business domain
- **Container/Presentational Split**: Smart containers vs. dumb presentational components
- **Compound Components**: Complex UI patterns (e.g., modals, wizards)

#### State Management Strategy
```
┌─────────────────────────────────────────────────────────┐
│                    State Architecture                    │
├─────────────────────────────────────────────────────────┤
│  Server State        │  Zustand stores + API calls      │
│  (campaigns, users)  │  with SWR-like caching           │
├─────────────────────────────────────────────────────────┤
│  UI State            │  useState / useReducer           │
│  (modals, forms)     │  Local component state           │
├─────────────────────────────────────────────────────────┤
│  Global App State    │  React Context                   │
│  (auth, theme, org)  │  OrganizationContext, etc.       │
├─────────────────────────────────────────────────────────┤
│  Real-time State     │  Socket.IO subscriptions         │
│  (live updates)      │  SocketContext provider          │
└─────────────────────────────────────────────────────────┘
```

#### API Communication
- **Axios Instance**: Centralized configuration with interceptors
- **JWT Bearer Tokens**: Automatic header injection
- **Organization Header**: `X-Organization-ID` for multi-tenancy
- **Error Handling**: Global error interceptor with toast notifications

### 3.4 Theme System

The platform supports dual themes (dark/light) with glassmorphism design:

```typescript
// Theme implementation
const ThemeContext = createContext<ThemeContextType>({
  theme: 'dark',
  toggleTheme: () => {},
});

// Glassmorphism utilities
const glassStyles = {
  dark: 'bg-white/5 backdrop-blur-lg border border-white/10',
  light: 'bg-black/5 backdrop-blur-lg border border-black/10',
};
```

---

## 4. Backend Architecture

### 4.1 Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Runtime** | Node.js 20 | JavaScript runtime |
| **Framework** | Express.js 4.18 | HTTP server |
| **Real-time** | Socket.IO 4.7 | WebSocket communication |
| **Database Client** | Supabase JS SDK | PostgreSQL access |
| **ORM** | Drizzle ORM | Type-safe queries |
| **Validation** | express-validator | Request validation |
| **Authentication** | jsonwebtoken | JWT handling |
| **File Processing** | Multer, Sharp | Upload handling |
| **Queue Processing** | In-memory queues | Job processing |

### 4.2 Domain-Driven Design Structure

The backend follows Domain-Driven Design (DDD) principles with 26 distinct domains:

```
back-end/ClearVoice-Backend-Server/src/
├── domains/
│   ├── admin/               # Admin panel functionality
│   │   ├── routes/          # Express route handlers
│   │   └── services/        # Business logic
│   │
│   ├── agents/              # AI Agent management
│   │   ├── routes/
│   │   └── services/
│   │       ├── AgentService.js
│   │       └── PromptService.js
│   │
│   ├── analytics/           # Reporting & dashboards
│   │   ├── routes/
│   │   └── services/
│   │
│   ├── auth/                # Authentication
│   │   ├── routes/
│   │   └── services/
│   │
│   ├── billing/             # Stripe, usage tracking
│   │   ├── routes/
│   │   └── services/
│   │       ├── BillingService.js
│   │       ├── StripeWebhookService.js
│   │       └── CPSBillingService.js
│   │
│   ├── campaigns/           # Voice & SMS campaigns
│   │   ├── routes/
│   │   └── services/
│   │
│   ├── document-collection/ # Legal documents
│   ├── employees/           # Staff management
│   ├── integrations/        # Third-party connectors
│   ├── leads/               # Lead management
│   ├── legal/               # Compliance features
│   ├── master-admin/        # Super admin features
│   ├── notifications/       # Alert system
│   ├── onboarding/          # User onboarding
│   ├── orchestration/       # AI orchestration
│   ├── organizations/       # Tenant management
│   ├── portal/              # Client portal
│   ├── prompts/             # Prompt engineering
│   ├── receptionists/       # AI receptionist logic
│   ├── sales-agent/         # Public sales AI
│   ├── support/             # Support tickets
│   ├── telephony/           # Voice/SMS core
│   │   ├── routes/
│   │   └── services/
│   │       ├── TwilioService.js
│   │       ├── TelnyxService.js
│   │       ├── UltravoxService.js
│   │       └── PhoneBookService.js
│   │
│   ├── texting/             # SMS features
│   └── utilities/           # Shared utilities
│
├── middleware/              # Express middleware
│   ├── auth.js              # JWT validation
│   ├── organization.js      # Org resolution
│   ├── rbac.js              # Role-based access
│   └── rateLimiter.js       # Rate limiting
│
├── utils/                   # Shared utilities
│   └── logger.js            # Logging utility
│
├── index.js                 # Application entry
└── logger.js                # Winston logger config
```

### 4.3 Complete Domain Responsibilities (All 26 Domains)

| Domain | Responsibility | Key Services |
|--------|----------------|--------------|
| **admin** | Admin panel functionality, master controls, system settings | AdminService, SystemConfigService |
| **agents** | AI agent lifecycle, prompt management, configuration, publishing workflow | AgentService, PromptService, AgentLibraryService |
| **analytics** | Reporting, dashboard data, performance metrics, call statistics | AnalyticsService, ReportingService |
| **auth** | User authentication, session management, password reset | AuthService, SessionService |
| **billing** | Stripe integration, usage metering, balance management, invoicing, CPS billing | BillingService, StripeWebhookService, CPSBillingService, UsageService |
| **campaigns** | Outbound voice campaign orchestration, scheduling, lead processing | CampaignService, CampaignLeadService, DialerService |
| **document-collection** | Legal document collection, compliance forms, signature capture | DocumentService, SignatureService |
| **employees** | Staff management, employee directory, internal user profiles | EmployeeService |
| **integrations** | CRM connectors (Salesforce, GoHighLevel), calendar sync, webhook delivery | SalesforceService, GoHighLevelService, CalendarSyncService |
| **leads** | Lead management, lead scoring, pipeline tracking, deal detection | LeadService, DealDetectionService, PipelineService |
| **legal** | Compliance management, terms of service, privacy policy, consent tracking | LegalService, ConsentService |
| **master-admin** | Super admin features, cross-org management, platform-wide controls | MasterAdminService, PlatformControlService |
| **notifications** | SMS/email alerts, real-time notifications, broadcast messaging, SLA alerts | NotificationService, OrgAlertService, SMSBroadcastService |
| **onboarding** | User onboarding flows, organization setup, guided configuration | OnboardingService, SetupWizardService |
| **orchestration** | AI agent orchestration, multi-agent coordination, conversation flow management | OrchestrationService, ConversationFlowService |
| **organizations** | Multi-tenant management, user administration, RBAC, organization settings | OrganizationService, UserService, RoleService |
| **portal** | Client-facing portal, customer dashboard, self-service features | PortalService, ClientDashboardService |
| **prompts** | Prompt engineering workspace, prompt versioning, conflict analysis | PromptEngineerService, PromptConflictAnalyzer |
| **receptionists** | AI receptionist configuration, routing rules, voicemail, business hours | ReceptionistService, VoicemailService, RoutingService |
| **sales-agent** | Public-facing lojiq sales AI, lead capture, support ticket creation | SalesAgentService, LeadCaptureService |
| **support** | Support ticket management, customer service, issue tracking | SupportTicketService, TicketRoutingService |
| **telephony** | Core voice/SMS operations, Twilio/Telnyx integration, phone book, DIDs | TwilioService, TelnyxService, UltravoxService, PhoneBookService, DIDService |
| **texting** | SMS drip campaigns, AI journeys, bulk SMS, message templates, A2P 10DLC | TextingService, DripCampaignService, AIJourneyService, A2PRegistrationService |
| **utilities** | Shared utilities, helper functions, common operations | UtilityService, ValidationHelpers |

### 4.4 Middleware Pipeline

```
Request Flow:
┌──────────────────────────────────────────────────────────────────┐
│  1. CORS Middleware                                              │
│     └── Allow configured origins                                 │
├──────────────────────────────────────────────────────────────────┤
│  2. Body Parser                                                  │
│     └── JSON/URL-encoded parsing                                 │
├──────────────────────────────────────────────────────────────────┤
│  3. Rate Limiter                                                 │
│     └── IP-based request throttling                              │
├──────────────────────────────────────────────────────────────────┤
│  4. Authentication Middleware                                    │
│     └── JWT validation via Supabase                              │
├──────────────────────────────────────────────────────────────────┤
│  5. Organization Resolution                                      │
│     └── Resolve org from header/params/user                      │
├──────────────────────────────────────────────────────────────────┤
│  6. RBAC Middleware                                              │
│     └── Check user permissions for route                         │
├──────────────────────────────────────────────────────────────────┤
│  7. Request Validation                                           │
│     └── express-validator checks                                 │
├──────────────────────────────────────────────────────────────────┤
│  8. Route Handler                                                │
│     └── Domain service execution                                 │
└──────────────────────────────────────────────────────────────────┘
```

### 4.5 Background Job System

The platform runs several scheduled background jobs:

| Job | Schedule | Purpose |
|-----|----------|---------|
| **SLA Monitor** | Every 10 min | Check prompt engineering deadlines, send alerts |
| **A2P Status Polling** | Every 5 min | Poll Twilio for A2P registration updates |
| **Low Balance Alerts** | Every 5 min | Notify organizations with low balances |
| **CPS Billing** | 1st of month, 3 AM | Monthly CPS usage billing |
| **Twilio Sync** | Continuous | Sync call status updates |

---

## 5. Database Structure

### 5.1 Database Technology

- **Provider**: Supabase (managed PostgreSQL)
- **Security**: Row-Level Security (RLS) for multi-tenant isolation
- **Access Pattern**: Direct via Supabase SDK, never raw SQL in application code
- **Migrations**: Manual execution in Supabase SQL Editor only

### 5.2 Core Entity Relationships

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          CORE DATA MODEL                                     │
└─────────────────────────────────────────────────────────────────────────────┘

organizations (Tenant Root)
├── id (PK)
├── name
├── status
├── subscription_plan
└── created_at

    │
    ├──────────────────────────────────────────────────────────────────┐
    │                                                                   │
    ▼                                                                   ▼
users                                                             ai_agents
├── id (PK)                                                       ├── id (PK)
├── organization_id (FK)                                          ├── organization_id (FK)
├── email                                                         ├── agent_name
├── role                                                          ├── agent_type (receptionist/custom)
└── full_name                                                     ├── voice_persona (Ultravox voice ID)
                                                                  ├── system_prompt
    │                                                             └── configuration_status
    ▼
user_roles                                                            │
├── user_id (FK)                                                      ▼
├── role_id (FK)                                                receptionist_configs
└── permissions                                                  ├── id (PK)
                                                                 ├── agent_id (FK)
                                                                 ├── phone_number
    │                                                            ├── business_hours
    │                                                            ├── voicemail_enabled
    ▼                                                            └── transfer_settings
campaigns
├── id (PK)
├── organization_id (FK)                                              │
├── name                                                              ▼
├── type (voice/sms)                                            phone_book_entries
├── status                                                       ├── id (PK)
└── ai_agent_id (FK)                                            ├── receptionist_id (FK)
                                                                 ├── name
    │                                                            ├── phone_number
    ▼                                                            └── category_id (FK)
campaign_leads
├── id (PK)
├── campaign_id (FK)
├── phone_number                                                phone_numbers (DIDs)
├── status                                                       ├── id (PK)
└── last_call_at                                                ├── organization_id (FK)
                                                                 ├── phone_number
                                                                 ├── provider (twilio/telnyx)
    │                                                            └── assigned_agent_id (FK)
    ▼
call_logs
├── id (PK)                                                     balance_transactions
├── campaign_id (FK)                                            ├── id (PK)
├── lead_id (FK)                                                ├── organization_id (FK)
├── duration_seconds                                            ├── amount (dollars)
├── status                                                      ├── type (charge/credit/refund)
├── transcript                                                  ├── description
└── recording_url                                               └── created_at
```

### 5.3 Complete Table Reference by Domain

#### Organizations & Users
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `organizations` | Tenant entities with billing info | id, name, status, subscription_plan, billing_email |
| `users` | User accounts linked to organizations | id, email, organization_id, full_name, is_master_admin |
| `roles` | Custom role definitions | id, organization_id, name, permissions |
| `user_roles` | User-role assignments | user_id, role_id, organization_id |
| `permissions` | Granular permission flags | id, name, description, category |
| `organization_settings` | Org-specific configuration | organization_id, setting_key, setting_value |
| `audit_logs` | Activity tracking for compliance | id, organization_id, user_id, action, details, created_at |

#### AI Agents
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `ai_agents` | Agent configurations | id, organization_id, agent_name, voice_persona, system_prompt, agent_type |
| `receptionist_configs` | Inbound agent settings | id, agent_id, phone_number, business_hours, voicemail_enabled |
| `agent_prompts` | System prompts and versions | id, agent_id, prompt_content, version, status |
| `phone_book_entries` | Transfer contact directory | id, organization_id, name, phone_number, category_id |
| `phone_book_categories` | Contact categorization | id, organization_id, name, color, priority |
| `caller_context_memory` | AI memory persistence | id, caller_phone, agent_id, memory_data, last_interaction |
| `agent_library` | Reusable agent templates | id, name, description, base_prompt, industry |
| `prompt_engineer_assignments` | Work queue for prompt engineers | id, agent_id, engineer_id, status, deadline |

#### Campaigns & Leads
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `campaigns` | Campaign definitions | id, organization_id, name, type, status, ai_agent_id |
| `campaign_leads` | Leads assigned to campaigns | id, campaign_id, phone_number, status, last_call_at |
| `call_logs` | Call history and transcripts | id, campaign_id, lead_id, duration_seconds, transcript, recording_url |
| `sms_messages` | SMS message history | id, organization_id, from_number, to_number, body, status |
| `drip_campaigns` | SMS automation sequences | id, organization_id, name, steps, trigger_conditions |
| `ai_journeys` | AI-powered conversation flows | id, organization_id, name, journey_config, status |
| `deals` | AI-detected sales opportunities | id, organization_id, lead_id, confidence_score, detected_at |

#### Billing
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `subscriptions` | Stripe subscription data | id, organization_id, stripe_subscription_id, plan_type, status |
| `balance_transactions` | Usage charges and credits (amount in DOLLARS) | id, organization_id, amount, type, description, metadata |
| `payment_methods` | Stored payment methods | id, organization_id, stripe_payment_method_id, is_default |
| `invoices` | Invoice records | id, organization_id, stripe_invoice_id, amount, status |
| `usage_records` | Detailed usage tracking | id, organization_id, usage_type, quantity, recorded_at |
| `cps_allocations` | CPS (calls per second) limits | id, organization_id, cps_limit, monthly_fee |

#### Telephony
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `phone_numbers` | Provisioned DIDs | id, organization_id, phone_number, provider, assigned_agent_id |
| `twilio_subaccounts` | Per-org Twilio accounts | id, organization_id, account_sid, auth_token |
| `a2p_registrations` | 10DLC registration status | id, organization_id, brand_sid, campaign_sid, status |
| `dnc_entries` | Do-not-call list | id, organization_id, phone_number, reason, added_at |
| `voicemail_messages` | Voicemail recordings | id, receptionist_id, caller_number, recording_url, transcription |
| `call_transfers` | Transfer attempt tracking | id, call_id, target_number, status, transfer_type |
| `extension_registrations` | Softphone extensions | id, organization_id, user_email, extension, client_name |

#### Notifications & Compliance
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `notification_preferences` | User notification settings | user_id, notification_type, delivery_method, enabled |
| `sla_alert_history` | SLA breach notifications | id, organization_id, alert_type, sent_at, recipient |
| `legal_documents` | Terms, privacy policies | id, organization_id, document_type, content, version |
| `consent_records` | User consent tracking | id, organization_id, user_id, consent_type, granted_at |

#### Integrations
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `salesforce_connections` | Salesforce OAuth tokens | id, organization_id, access_token, refresh_token, instance_url |
| `gohighlevel_connections` | GHL webhook configs | id, organization_id, api_key, location_id |
| `calendar_sync_configs` | External calendar links | id, organization_id, provider, calendar_id, sync_enabled |
| `appointments` | Scheduled appointments | id, organization_id, agent_id, start_time, attendee_info |
| `inbound_leads` | Captured sales leads | id, organization_id, source, contact_info, status |
| `support_tickets` | Customer support tickets | id, organization_id, subject, description, status, priority |

### 5.4 Schema Management

**Migration Files Location:** `database_migrations/`

**Important Rules:**
- All database modifications are FORBIDDEN via code
- Migrations must be provided as SQL scripts for manual execution in Supabase SQL Editor
- Only read operations are permitted via application code
- The `supabase-quick-query.sh` script can be used for database queries during development

### 5.5 Row-Level Security (RLS)

All tables enforce RLS policies for tenant isolation:

```sql
-- Example RLS policy pattern
CREATE POLICY "Users can only access their organization's data"
ON campaigns
FOR ALL
USING (organization_id = auth.jwt() ->> 'organization_id');
```

---

## 6. Third-Party Integrations

### 6.1 Voice & SMS Providers

#### Ultravox (AI Voice Agents)
| Aspect | Details |
|--------|---------|
| **Purpose** | Conversational AI for voice calls |
| **Integration** | REST API + WebSocket streams |
| **Features Used** | Voice synthesis, speech recognition, tool calling |
| **Critical Note** | ALL voice agents use Ultravox, never Twilio ConversationRelay |

```javascript
// Ultravox call creation
const call = await ultravox.calls.create({
  systemPrompt: agentPrompt,
  voice: voicePersonaId,
  model: 'fixie-ai/ultravox-70B',
  tools: configuredTools,
});
```

#### Twilio (Primary Telephony)
| Aspect | Details |
|--------|---------|
| **Purpose** | Voice calls, SMS, phone numbers |
| **Features** | Call routing, recording, transcription, WebRTC |
| **Account Model** | Master account with per-org subaccounts |
| **Webhooks** | Inbound calls, SMS, status callbacks |

#### Telnyx (SMS Failover)
| Aspect | Details |
|--------|---------|
| **Purpose** | Alternative SMS provider |
| **Features** | 10DLC messaging, failover support |
| **Selection** | Automatic based on use case and availability |

### 6.2 AI/LLM Providers

#### OpenRouter
| Aspect | Details |
|--------|---------|
| **Purpose** | LLM API gateway |
| **Models Used** | Gemini 2.0 Flash, Gemini 3 Pro, Claude Sonnet 4.5 |
| **Use Cases** | Intent detection, SMS generation, deal detection, prompt conflict analysis |

### 6.3 Payments

#### Stripe
| Aspect | Details |
|--------|---------|
| **Purpose** | Payment processing, subscriptions |
| **Features** | Metered billing, automatic invoicing, payment methods |
| **Webhook Events** | invoice.paid, subscription.updated, payment_intent.succeeded |

### 6.4 CRM Integrations

| Integration | Purpose |
|-------------|---------|
| **Salesforce** | Lead sync, opportunity creation |
| **GoHighLevel** | Lead delivery, webhook integration |
| **Vicidial** | Legacy lead import |

### 6.5 Communication Services

| Service | Purpose |
|---------|---------|
| **SendGrid** | Transactional email |
| **Google Calendar** | Appointment sync |
| **Microsoft Outlook** | Calendar integration |
| **Calendly** | External scheduling |

---

## 7. Authentication & Security

### 7.1 Authentication Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        AUTHENTICATION FLOW                                   │
└─────────────────────────────────────────────────────────────────────────────┘

  User                   Frontend              Backend              Supabase
   │                        │                     │                     │
   │  Login (email/pass)    │                     │                     │
   │ ─────────────────────▶ │                     │                     │
   │                        │  signInWithPassword │                     │
   │                        │ ───────────────────────────────────────▶  │
   │                        │                     │                     │
   │                        │  JWT + Refresh Token│                     │
   │                        │ ◀─────────────────────────────────────── │
   │                        │                     │                     │
   │  Session Established   │                     │                     │
   │ ◀───────────────────── │                     │                     │
   │                        │                     │                     │
   │  API Request           │                     │                     │
   │ ─────────────────────▶ │                     │                     │
   │                        │  Bearer JWT         │                     │
   │                        │ ──────────────────▶ │                     │
   │                        │                     │  Verify JWT         │
   │                        │                     │ ──────────────────▶ │
   │                        │                     │                     │
   │                        │                     │  User Claims        │
   │                        │                     │ ◀────────────────── │
   │                        │                     │                     │
   │                        │  Response           │                     │
   │                        │ ◀────────────────── │                     │
   │ ◀───────────────────── │                     │                     │
```

### 7.2 Authorization Model (RBAC)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         ROLE HIERARCHY                                       │
└─────────────────────────────────────────────────────────────────────────────┘

  Master Admin (lojiq internal)
      │
      ├── Full platform access
      ├── Cross-organization management
      └── System configuration

  Organization Admin
      │
      ├── Full org access
      ├── User management
      ├── Billing management
      └── Agent configuration

  Manager
      │
      ├── Campaign management
      ├── Lead management
      └── Analytics access

  Agent
      │
      ├── Call handling
      ├── Lead viewing
      └── Limited analytics

  Prompt Engineer
      │
      ├── Agent prompt editing
      ├── Work queue access
      └── Cross-org agent access
```

### 7.3 Security Measures

| Layer | Implementation |
|-------|----------------|
| **Transport** | HTTPS/TLS 1.3 enforced |
| **Authentication** | JWT tokens with 1-hour expiry |
| **Authorization** | RBAC with granular permissions |
| **Data Isolation** | PostgreSQL RLS per organization |
| **API Security** | Rate limiting, request validation |
| **Webhook Security** | Signature validation for all webhooks |
| **Secrets** | Environment variables, never in code |
| **Audit Trail** | Activity logging for sensitive operations |

### 7.4 Compliance Features

| Regulation | Implementation |
|------------|----------------|
| **TCPA** | Timezone-aware calling hours, consent tracking |
| **A2P 10DLC** | Brand registration, campaign verification |
| **DNC** | Do-not-call list management and enforcement |
| **GDPR** | Data deletion capabilities, consent management |

---

## 8. Environment Variables & Configuration Management

### 8.1 Configuration Sources & Loading Behavior

The backend uses a layered configuration approach with explicit loading logic in `index.js`:

```javascript
// Actual loading behavior from index.js
const envPath = join(__dirname, '.env');
if (existsSync(envPath)) {
    // .env file exists - load it first
    dotenv.config({ path: envPath });
} else {
    // No .env file - use runtime environment variables
    // (Replit Secrets or Cloud Run environment)
}
```

**Priority Order (current behavior):**
```
┌─────────────────────────────────────────────────────────────────┐
│  1. .env file (if exists)                                        │
│     Location: back-end/ClearVoice-Backend-Server/.env           │
│     Loaded via: dotenv.config()                                 │
│     Used in: Development (Replit workspace)                     │
├─────────────────────────────────────────────────────────────────┤
│  2. Runtime Environment Variables (fallback)                    │
│     Source: Replit Secrets or Cloud Run environment             │
│     Used when: .env file doesn't exist                          │
│     Used in: Production deployments                             │
├─────────────────────────────────────────────────────────────────┤
│  3. Default Values in Code                                       │
│     Used when: Variable not set in either source                │
└─────────────────────────────────────────────────────────────────┘
```

**Important Notes:**
- Currently, the `.env` file EXISTS in the repo, so it takes precedence over Replit Secrets
- For production (Cloud Run), the `.env` file should NOT be deployed; runtime env vars are used
- Replit Secrets are available as environment variables and supplement missing .env values

### 8.2 Environment Variable Categories

#### Core Application
| Variable | Purpose |
|----------|---------|
| `NODE_ENV` | Environment mode (development/production) |
| `APP_BASE_URL` | Public URL for webhooks |
| `SESSION_SECRET` | Session encryption key |
| `APP_ENVIRONMENT` | Custom environment identifier |

#### Supabase
| Variable | Purpose |
|----------|---------|
| `SUPABASE_URL` | Database endpoint |
| `SUPABASE_ANON_KEY` | Public API key |
| `DATABASE_URL` | Direct PostgreSQL connection |

#### Twilio
| Variable | Purpose |
|----------|---------|
| `TWILIO_MASTER_ACCOUNT_SID` | Master account identifier |
| `TWILIO_MASTER_AUTH_TOKEN` | Master auth token |
| `TWILIO_MASTER_API_KEY` | API key for tokens |
| `TWILIO_MASTER_API_SECRET` | API key secret |
| `TWILIO_TWIML_APP_SID` | TwiML app for voice |

#### Ultravox
| Variable | Purpose |
|----------|---------|
| `ULTRAVOX_API_KEY` | API authentication |
| `ULTRAVOX_WEBHOOK_SECRET` | Webhook validation |

#### Stripe
| Variable | Purpose |
|----------|---------|
| `VITE_STRIPE_PUBLIC_KEY` | Frontend publishable key |
| `STRIPE_WEBHOOK_SECRET` | Webhook signature validation |

#### Other Services
| Variable | Purpose |
|----------|---------|
| `SENDGRID_API_KEY` | Email service |
| `PERPLEXITY_API_KEY` | AI search (if used) |
| `SALESFORCE_ENCRYPTION_KEY` | OAuth token encryption |

### 8.3 Frontend Configuration

Frontend uses Vite environment variables:

```typescript
// Loaded from import.meta.env
const config = {
  apiUrl: import.meta.env.VITE_API_URL,
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  stripeKey: import.meta.env.VITE_STRIPE_PUBLIC_KEY,
};
```

---

## 9. Deployment Process

### 9.1 Development Environment

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                     REPLIT DEVELOPMENT ENVIRONMENT                           │
└─────────────────────────────────────────────────────────────────────────────┘

  ┌─────────────────────────────────────────────────────────────────────────┐
  │                          Replit Workspace                                │
  │  ┌─────────────────────────┐  ┌─────────────────────────────────────┐   │
  │  │     Frontend Workflow   │  │       Backend Workflow              │   │
  │  │     (Port 5000)         │  │       (Port 6000)                   │   │
  │  │                         │  │                                     │   │
  │  │  npm run dev            │  │  npm start                          │   │
  │  │  Vite dev server        │  │  Express + Socket.IO                │   │
  │  └─────────────────────────┘  └─────────────────────────────────────┘   │
  │                                                                          │
  │  ┌─────────────────────────────────────────────────────────────────────┐│
  │  │                     Replit Secrets                                  ││
  │  │  (Environment variables injected at runtime)                        ││
  │  └─────────────────────────────────────────────────────────────────────┘│
  └─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                     External Services (Shared)                          │
  │                                                                         │
  │  Supabase (Dev DB)  │  Twilio  │  Ultravox  │  Stripe (Test Mode)      │
  └─────────────────────────────────────────────────────────────────────────┘
```

### 9.2 Production Build

```bash
# Frontend build
cd front-end
npm run build
# Output: front-end/dist/

# Backend (no build step - runs directly)
cd back-end/ClearVoice-Backend-Server
npm start
```

### 9.3 Deployment Targets

| Component | Target | Notes |
|-----------|--------|-------|
| **Frontend** | Static hosting | Serve from `dist/` folder |
| **Backend** | Node.js hosting | Express server on port 6000 |
| **Database** | Supabase | Managed PostgreSQL |

### 9.4 Deployment Checklist

1. **Environment Variables**: Ensure all production secrets are configured
2. **Database Migrations**: Apply any pending SQL scripts manually
3. **Build Frontend**: Run `npm run build` in front-end
4. **Verify Webhooks**: Update webhook URLs for Twilio, Stripe, Ultravox
5. **Test Critical Paths**: Inbound calls, outbound campaigns, billing

---

## 10. Scaling Considerations

### 10.1 Current Architecture Constraints

| Component | Current State | Scaling Path |
|-----------|---------------|--------------|
| **Backend** | Single Node.js process | Horizontal scaling with load balancer |
| **Database** | Supabase managed | Supabase handles scaling automatically |
| **Real-time** | Single Socket.IO server | Redis adapter for multi-node |
| **Background Jobs** | In-memory queues | Redis-backed job queue (BullMQ) |
| **File Storage** | Local/Supabase Storage | CDN for static assets |

### 10.2 Recommended Scaling Improvements

#### Phase 1: Immediate Improvements
- Add Redis for Socket.IO adapter (multi-node support)
- Implement Redis-based rate limiting
- Add caching layer for frequently accessed data

#### Phase 2: Medium-Term
- Migrate background jobs to BullMQ with Redis
- Implement database read replicas
- Add CDN for static assets and recordings

#### Phase 3: Long-Term
- Kubernetes deployment for auto-scaling
- Event-driven architecture with message queues
- Microservices decomposition for high-traffic domains

### 10.3 Performance Optimizations In Place

| Optimization | Description |
|--------------|-------------|
| **PostgreSQL RPC Functions** | Complex aggregations done in database |
| **Parallel API Fetching** | Frontend fetches data concurrently |
| **Socket.IO Rooms** | Efficient event distribution per organization |
| **Database Indexes** | Critical query paths indexed |
| **Batch Processing** | Twilio Sync updates batched |

---

## 11. Future Architecture Goals

### 11.1 Short-Term (3-6 months)

| Goal | Benefit |
|------|---------|
| **Redis Integration** | Session storage, caching, Socket.IO scaling |
| **Observability Stack** | Prometheus metrics, structured logging |
| **API Rate Limiting V2** | Per-organization, tiered limits |
| **Webhook Retry Queue** | Reliable webhook delivery with retries |

### 11.2 Medium-Term (6-12 months)

| Goal | Benefit |
|------|---------|
| **Event-Driven Architecture** | Decouple domains with message bus |
| **GraphQL API Layer** | Efficient data fetching for complex UIs |
| **Multi-Region Deployment** | Reduced latency, improved reliability |
| **Advanced Analytics Pipeline** | Data warehouse for business intelligence |

### 11.3 Long-Term (12+ months)

| Goal | Benefit |
|------|---------|
| **Microservices Migration** | Independent scaling and deployment |
| **AI Model Fine-Tuning** | Custom voice models per organization |
| **Edge Computing** | Reduced latency for voice processing |
| **White-Label Platform** | Partner deployment capabilities |

---

## Appendix A: API Endpoint Structure

```
/api/v1/
├── auth/
│   ├── login
│   ├── logout
│   └── refresh
│
├── organizations/
│   ├── GET /
│   ├── POST /
│   └── /:orgId/
│       ├── users/
│       ├── settings/
│       └── billing/
│
├── ai-agents/
│   ├── GET /
│   ├── POST /
│   └── /:agentId/
│       ├── publish
│       ├── configure
│       └── analytics
│
├── campaigns/
│   ├── GET /
│   ├── POST /
│   └── /:campaignId/
│       ├── leads/
│       ├── start
│       ├── pause
│       └── analytics
│
├── telephony/
│   ├── phone-numbers/
│   ├── call-logs/
│   └── receptionists/:id/
│       ├── phone-book/
│       └── voicemail/
│
├── billing/
│   ├── balance/
│   ├── transactions/
│   ├── subscriptions/
│   └── payment-methods/
│
└── webhooks/
    ├── twilio/
    ├── ultravox/
    └── stripe/
```

---

## Appendix B: Key File Locations

| File | Purpose |
|------|---------|
| `replit.md` | Project overview and user preferences |
| `back-end/ClearVoice-Backend-Server/index.js` | Backend entry point |
| `front-end/src/main.tsx` | Frontend entry point |
| `front-end/src/lib/axiosConfig.ts` | API client configuration |
| `back-end/ClearVoice-Backend-Server/src/middleware/auth.js` | JWT validation |
| `database_migrations/` | SQL migration scripts (manual execution) |
| `documentation/` | Additional documentation |

---

**Document Maintained By:** Engineering Team  
**Review Cycle:** Quarterly or after major architectural changes
