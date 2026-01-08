# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a multi-tenant, AI-powered communication platform designed for sales automation, lead engagement, and customer service. It integrates AI-driven voice calls and SMS texting to streamline communication workflows, enhance customer outreach, and provide intelligent interactions. The platform offers AI-powered outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics. Its purpose is to leverage AI to drive sales, improve customer support, and offer a competitive edge in automated communication.

## User Preferences
I prefer simple language and clear, concise explanations. I want iterative development with frequent, small updates rather than large, infrequent ones. Please ask for my approval before making any major architectural changes or introducing new external dependencies. I also prefer detailed explanations for complex features or decisions. Do not make changes to the `database_migrations` folder directly via code; all database migrations must be executed manually in the Supabase SQL Editor.

## System Architecture

### UI/UX Decisions
- **Dark Glassmorphism Theme:** Consistent dark theme with responsive design and Framer Motion animations.
- **Theme Toggle System:** Toggleable light/dark theme with CSS variables and localStorage persistence.
- **Client Success Portal CRM:** Internal CRM with compact table view, slide-out detail panel, communication hub, filtering/sorting, and role-based access.
- **User Profile Settings:** Six-tab interface for comprehensive account management.
- **Custom Role Management:** Multi-step wizard with AI suggestions for creating organization-scoped roles.
- **AI Campaign Intake Chatbot UI:** Premium orange-themed UI with pulsing AI avatar, particle background, glass-morphism message bubbles, and ChatGPT-like "thinking" animation.

### Technical Implementations
- **Core Architecture:** Multi-tenancy using Supabase RLS, Domain-Driven Design (backend), Feature-Based Organization (frontend), API Versioning, Real-time Communication (Socket.io), and central AI integration.
- **Security:** JWT authentication, RBAC, webhook validation, A2P 10DLC, DNC management, and audit trails.
- **Database:** Supabase (PostgreSQL) with RLS for data isolation.
- **Billing:** Itemized billing with per-second accuracy, negative balance support, and API endpoints for usage and card charges. Two-table architecture: `balance_transactions` (authoritative ledger) + `usage_records` (activity log). TransactionHistorySection component shows complete ledger view with date filtering and CSV export. Phone number billing uses 'fee' reference type (database constraint). DID charges create corresponding usage_records for visibility. **Auto-recharge system:** When balance hits zero during active campaigns, automatically charges customer's card on file if auto-recharge is enabled. Settings stored in `organization_balances` table (`auto_recharge_enabled`, `auto_recharge_threshold`, `auto_recharge_amount` with default $500). Debounce mechanism prevents duplicate charges (60-second window). Flow: Campaign running -> Balance check -> Insufficient -> Auto-charge triggered -> Balance credited -> Campaign continues. **Negative Balance Enforcement (Jan 2026):** All metered charges (usage, CPS, phone renewals) now pass `allowNegativeBalance: true` to ensure charges are always recorded even when balance is $0. Organizations can have negative balances to prevent charges from being silently waived. When billing fails, email notifications are sent to org admins (with fallback to owner) containing failure reason, amount due, affected phone numbers, and grace period expiry. Grace period is 7 days with daily retry attempts.
- **Organization Subscriptions Architecture:** Organizations are the subscription holders (not users). The `organization_subscriptions` table is the primary subscription table with fields for `subscription_plan_id`, `status`, `stripe_subscription_id`, period dates, and `calls_used_this_period`. Subscription plans include Receptionist/Outbound/Custom Agents with starter/basic/pro tiers. Enterprise billing is usage-based (not subscription-based). Stripe webhooks sync to `organization_subscriptions`. Master admin org creation automatically provisions subscription records.
- **Campaign Management:** Simplified 2-step workflow, reusable agent library, KPI tracking, and flexible weekly scheduling with presets.
- **Prompt Engineering:** Unified messaging system for AI prompts.
- **Receptionist Workflow:** Four-stage lifecycle for managing AI receptionist configurations. Includes prompt engineer email notifications on review submission, self-service configuration (VIP transfers, phone book, voicemail, business hours, after-hours routing) during creation, and organization admin configuration access.
- **After-Hours Routing Configuration:** Customizable behavior when calls come in outside business hours with 4 options: voicemail (default), custom message playback, transfer to a number, or AI available 24/7. Settings stored in `after_hours_action`, `after_hours_message`, and `after_hours_transfer_number` columns.
- **Isolated Dev Environment:** Organization-aware webhook routing and development mode to disable outbound services.
- **Potential Deals Meta-AI:** Campaign-specific deal detection with AI confidence scores and automated email notifications. **Action Request Detection:** AI analyzes transcripts to flag when leads request specific follow-up actions (text message, email, or callback). These are displayed as prominent badges on deal cards with distinct visual styling: cyan "TEXT ME" badge, violet "EMAIL ME" badge, and amber "CALL BACK" badge. Flags stored in `potential_deals` table: `requested_text`, `requested_email`, `requested_callback`.
- **CRM Pipeline Integration:** Seamless flow from AI-detected deals to an active CRM pipeline with real-time updates.
- **Call Transfer Reliability:** Fallback systems, AMD webhook integration, and robust error handling.
- **AI Tool Call Reliability:** Database fallback and retry mechanisms for Ultravox tool calls.
- **Enhanced Lead Collection:** Gemini 2.0 Flash chatbot for consultative lead gathering.
- **AI Campaign Intake Chatbot:** Conversational setup wizard using OpenRouter/Gemini 3 Pro for campaign creation.
- **Premium Phone Number Provisioning:** Multi-step bulk purchasing.
- **Call Protection:** Safeguards against stale/unwanted calls and infinite transfer loops.
- **Master Admin DID Management:** Comprehensive phone number management for administrators.
- **Partner Integration:** Real-time intake and lead delivery with Salesforce, Vicidial, and GoHighLevel.
- **Real-Time Dashboard:** Socket.IO for live campaign updates, parallel API fetching, and enhanced progress bar calculations.
- **Twilio Sync Optimization:** Job locking and batch processing for efficient synchronization.
- **Organization Failure Tracking:** Automatic blacklisting for authentication failures.
- **WebSocket Performance:** Utilizes native binary packages for compression and validation.
- **SuperCharged Voice Campaigns:** AI-powered SMS on voicemail for personalized follow-ups.
- **Lojiq Internal Organization:** Dedicated internal organization with billing bypass for operations.
- **TCPA Compliance:** Timezone-based calling hour restrictions and API for compliance checks.
- **Twilio Sub-Account CPS Throttling:** Default 1 CPS dialing rate to match Twilio sub-account limits.
- **CPS Management:** Master Admin interface for setting organization-specific CPS limits with audit history.
- **Campaign-Level Dial Rate Control:** Granular dial rate control per campaign, respecting organization-wide CPS limits, with robust validation and diagnostics.
- **Campaign Progress Calculation:** Accurate progress bar showing truly completed leads based on specific completion criteria.
- **Legal Documents & Compliance System:** Database-driven, versioned legal documents (T&C, disclaimers) with user acceptance tracking and admin interface.
- **Email Intake Configuration System:** Customizable AI Receptionist email intake questions with prompt engineer approval workflow and dynamic schema generation.
- **Prompt Engineer Shift Management:** Master admins can toggle which prompt engineers are on shift. Only on-shift engineers receive new job assignments and email notifications. Default fallback to zoomvoice@clearvoice.ai. All prompt engineers can still view pending jobs regardless of assignment.
- **SMS Notification System:** Real-time SMS notifications for critical events. Uses SMSDeliveryService integrated with Twilio. Triggers: potential deal detection (org admins), auto-recharge success/failure (org admins), low balance alerts, payment failures. User preferences stored in `notification_preferences` table with fields: `delivery_method` (email/sms/both), `sms_phone_number`, `frequency`, `enabled`. Master Admin SMS Broadcast Panel (`SMSBroadcastPanel.tsx`) enables sending notifications to all users, org admins, or prompt engineers with history tracking.
- **Master Admin Billing Overview (Jan 2026):** Real-time financial KPIs dashboard for master admins. Features: Weekly Top-Up Revenue (from `balance_transactions` credits, Sunday-start week), Monthly Recurring Revenue (MRR from `organization_subscriptions` joined with `subscription_plans`), growth rate comparisons (week-over-week, month-over-month), and revenue trend charts. Uses `supabaseAdmin` service role for cross-organization data aggregation. Orange gradient styling for weekly top-up metrics with fallback values for missing data.
- **AI Phone Support Agent (Jan 2026):** 24/7 AI-powered phone support for users. Users can request a callback from the support widget (`SupportChatWidget.tsx` with "Call Me" tab). System initiates outbound calls via Twilio to user's phone, connecting them to an AI support agent. Features: Kyle-style conversational agent (acknowledges no memory of previous calls), campaign pause/resume tools, prompt engineer notification for technical issues (with email/SMS alerts), support ticket creation, platform knowledge base lookup (RAG-based). Security: Database-backed session tokens (`support_phone_calls` table with `tool_secret`), Twilio webhook signature validation on all callbacks, per-session authentication for tool endpoints. Knowledge base: `PlatformKnowledgeService.js` with 12 topics covering getting started, campaigns, AI agents, receptionist, billing, phone numbers, transfers, SMS, analytics, troubleshooting, compliance, and team management. Files: `PhoneSupportService.js`, `phone-support-routes.js`, `PhoneSupportModal.tsx`, `PlatformKnowledgeService.js`. Pending database migration: `database_migrations/pending/support_phone_calls_table.sql`.

### Feature Specifications
- **Voice Campaigns:** AI-powered outbound, transcription, intent detection, warm transfers.
- **SMS Texting:** AI text generation/classification, DNC, A2P 10DLC, drip campaigns, auto-call triggers.
- **AI Receptionist:** Inbound handling, time-based routing, voicemail.
- **Analytics:** Call transcripts, campaign performance, deal detection.
- **Organizations:** RBAC, user management, industry templates.

## External Dependencies

**Backend:**
- **Supabase:** Database, Authentication.
- **Twilio:** Voice, SMS communication.
- **Ultravox:** AI voice agent integration.
- **OpenRouter:** AI models (Gemini 2.0 Flash).
- **Socket.io:** Real-time communication.

**Frontend:**
- **React with Vite:** Frontend framework.
- **Tailwind CSS:** Styling.
- **Framer Motion:** Animations.

**Integrations:**
- **Stripe:** Payment processing.
- **Salesforce:** CRM integration.
- **Vicidial:** Lead data transfer.
- **GoHighLevel:** Lead delivery.

## Environment Architecture

### Three-Environment Setup

| Environment | Domain | Purpose | Database |
|-------------|--------|---------|----------|
| Development | Replit preview URL | Active development | Supabase Dev |
| Staging | lojiq.dev | Pre-production testing | Supabase Staging Branch |
| Production | lojiq.ai / app.lojiq.ai | Live users | Supabase Production |

### Key Files

- **Environment Service:** `back-end/ClearVoice-Backend-Server/src/domains/organizations/services/EnvironmentService.js` - Manages environment-specific configurations
- **Env Templates:** `docs/env-templates/` - Templates for `.env` files per environment
- **Staging Setup Guide:** `docs/STAGING_ENVIRONMENT_SETUP.md` - Complete staging environment documentation
- **Deployment Runbook:** `docs/DEPLOYMENT_RUNBOOK.md` - Step-by-step deployment procedures
- **Deployment Scripts:** `scripts/deploy-to-staging.sh`, `scripts/deploy-to-production.sh`
- **CI/CD Workflows:** `.github/workflows/deploy-staging.yml`, `.github/workflows/deploy-production.yml`

### Environment Variables

Environment is determined by `APP_ENVIRONMENT` variable:
- `development` - Replit development
- `staging` - Staging server (lojiq.dev)
- `production` - Production server (lojiq.ai)

The `EnvironmentService` class provides methods like `isStaging()`, `isProduction()`, `getEnvironmentUrls()` for environment-aware configuration.

### Deployment Workflow

1. Develop in Replit (development)
2. Deploy to staging: `./scripts/deploy-to-staging.sh` or push to `staging` branch
3. Test on staging (lojiq.dev)
4. Deploy to production: `./scripts/deploy-to-production.sh` or manual GitHub Action trigger