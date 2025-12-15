# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a multi-tenant AI-powered communication platform for sales automation, lead engagement, and customer service. It integrates AI-driven voice calls and SMS texting to streamline communication workflows, enhance customer outreach, and provide intelligent interactions. Key features include AI-powered outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics for performance and conversation insights. The platform aims to leverage AI to drive sales, improve customer support, and offer a competitive edge in automated communication.

## User Preferences
I prefer simple language and clear, concise explanations. I want iterative development with frequent, small updates rather than large, infrequent ones. Please ask for my approval before making any major architectural changes or introducing new external dependencies. I also prefer detailed explanations for complex features or decisions. Do not make changes to the `database_migrations` folder directly via code; all database migrations must be executed manually in the Supabase SQL Editor.

## System Architecture

### Technology Stack
**Backend:** Node.js (Express), Supabase (PostgreSQL), Twilio, Ultravox, OpenRouter (Gemini 2.0 Flash), Socket.io.
**Frontend:** React (Vite), Tailwind CSS, React Router, Framer Motion, Recharts, Lucide React.

### Core Architectural Patterns
- **Multi-tenancy:** Data and features isolated by `organization_id` using Supabase RLS. Internal features use RLS based on `super_admin`, `master_admin`, `lojiq_internal` roles.
- **Domain-Driven Design (Backend):** Logical organization by domains (e.g., `campaigns`, `texting`).
- **Feature-Based Organization (Frontend):** Components and services grouped by feature.
- **API Versioning:** All API routes are versioned (`/api/v1/*`).
- **Real-time Communication:** Socket.io for live updates.
- **AI Integration:** Central to voice agents, text generation, and conversation analysis.

### UI/UX Design
- **Dark Glassmorphism Theme:** Consistent `bg-slate-900/60 backdrop-blur-xl` with responsive design and Framer Motion animations.
- **Theme Toggle System**: Toggleable light/dark theme with animated icon, CSS variables, and localStorage persistence. CTA buttons adapt dynamically.
- **Client Success Portal CRM**: Internal-only CRM for Lojiq staff with compact table view, slide-out detail panel (Overview, Communications, Financial, Activity), communication hub, advanced filtering/sorting, and role-based access control.
- **User Profile Settings**: Six-tab interface for account info, notifications, communication preferences, integrations, security, and accessibility.
- **Custom Role Management**: Multi-step wizard for creating organization-scoped custom roles with AI-powered suggestions, categorized permissions, and real-time validation.

### Technical Implementations
- **Security:** JWT auth, RBAC, webhook validation, A2P 10DLC, DNC management, audit trails.
- **Database Schema:** Core tables for organizations, users, campaigns, calls, DIDs, leads, with specific tables for various features (texting, DNC, A2P, etc.).
- **Data Management:** Supabase (PostgreSQL) with RLS; service role bypasses RLS for webhooks.
- **Deployment:** Backend as Reserved VM for background jobs.
- **Billing:** Itemized billing system with per-second accuracy. Rates: Ultravox AI ($0.25/min), Twilio voice ($0.03/min, 3¢ minimum), connection fee ($0.01/call). Legacy per_minute_rate_cents has been removed - all billing uses itemized usage_records. **Negative balance support:** Essential charges (DID purchases, renewals, phone number billing) can create negative balances to ensure phone numbers aren't released due to temporary balance issues. API endpoints: `GET /usage-by-category` (groups charges by DIDs, Outbound Calling, etc.), `GET /card-charges` (Stripe payment history). Frontend components: `UsageByCategorySection.tsx` (cost breakdown by category with visual charts), `CardChargeHistorySection.tsx` (expandable payment history). Balance display shows red indicator with "Balance overdue" message when negative.
- **Campaign Management:** 2-step simplified customer-facing workflow (agent configuration + test calls), reusable agent library, KPI tracking. WeeklyCallSchedule component supports per-day scheduling with individual start/end times, day toggles, quick presets (Mon-Fri Only, All Days), and "apply to all" bulk editing. Backend receives min start/max end times from enabled days for compatibility.
- **Prompt Engineering:** Messaging system via `prompt_engineering_messages` table and unified interface.
- **Receptionist Workflow:** Four-stage lifecycle (`draft`, `pending_review`, `published`, `approved`).
- **Isolated Dev Environment:** Organization-aware webhook routing to Replit backends. Development mode (`APP_ENVIRONMENT=development`) disables all outbound services (autodialer, scheduler, drip campaigns, SMS monitors) to prevent duplicate calls when running alongside production.
- **Potential Deals Meta-AI:** Campaign-specific deal detection with confidence scores. Email notifications sent automatically when AI detects a potential deal. Organizations can configure a `deal_notification_email` in settings (admin-only access). Emails include lead details, call info, AI confidence, pain points, and next steps. Non-blocking implementation via `setImmediate` to avoid impacting webhook performance.
- **CRM Pipeline Integration:** Save-to-CRM flow moves deals from `potential_deals` (AI queue) to `crm_pipeline_clients` (active CRM). Features atomic insert+delete, Socket.IO real-time updates (`deal:removed`, `client:created`), automatic type conversion for arrays (pain_points, next_steps) and transcript (joined string), urgency mapping from AI format to CRM format.
- **Call Transfer Reliability:** Fallback systems, AMD webhook integration, error handling. AMD handler race condition fix: queries by `temp_id` first (always available) before falling back to `call_sid`, updates by record `id` instead of `call_sid`, includes emergency INSERT if no record found. Prevents "Could not find Twilio call SID for Ultravox call ID" errors.
- **AI Tool Call Reliability:** Database fallback for Ultravox tool calls (`initiateTransfer`, `DoNotCallListAdd`) with retry mechanisms and cache repair for server restarts.
- **Enhanced Lead Collection:** Gemini 2.0 Flash chatbot for consultative conversations.
- **AI Campaign Intake Chatbot:** Conversational campaign setup wizard using OpenRouter/Gemini 3 Pro with streaming responses. Replaces static forms to gather richer context (purpose, audience, tone, compliance) through natural conversation. Features premium orange-themed UI with three-layer pulsing AI avatar, ambient particle background, glass-morphism message bubbles, ChatGPT-like "thinking" animation with orange bouncing dots, editable AI-generated campaign titles, and full conversation transcript saved for prompt engineers. Integrated into CreateCampaignModal Step 3 (new agent flow) with embedded mode, compact back button for exit affordance, and flex-based layout for proper vertical fill. Backend: `CampaignIntakeService.js`, Frontend: `CampaignIntakeChatbot.tsx`, Store: `campaign-intake.store.ts`.
- **Premium Phone Number Provisioning:** Multi-step bulk purchasing.
- **Call Protection:** Safeguards against stale/unwanted calls and infinite transfer loops.
- **Master Admin DID Management:** Comprehensive phone number management.
- **Partner Integration:** Salesforce (real-time intake, OAuth, retry queue), Vicidial (enhanced lead data transfer), and GoHighLevel (webhook-based lead delivery). Organizations can have multiple integrations active simultaneously - webhooks are sent to ALL configured integrations on call transfer.
- **Real-Time Dashboard:** Socket.IO for campaign updates. Parallel API fetching (Promise.all for progress + stats), enhanced progress bar with 3-column lead breakdown (Completed/In Progress/Remaining), and backend progress calculation with proper clamping (leadsCompleted, leadsInProgress >= 0, completionPercentage based on truly finished leads).
- **Twilio Sync Optimization:** Job locking and batch processing.
- **Organization Failure Tracking:** Automatic blacklisting for auth failures.
- **WebSocket Performance:** Native binary packages for compression/validation.
- **SuperCharged Voice Campaigns:** AI-powered SMS on voicemail feature for personalized follow-ups.
- **Lojiq Internal Organization:** Dedicated organization for internal operations (support agent, lead gen campaigns). Features: `is_lojiq_internal` flag in organizations table, pinned quick-access card in Master Admin, billing bypass for usage (still recorded for analytics with `payment_status: 'waived'`). Uses existing platform features instead of building parallel systems.
- **TCPA Compliance:** Timezone-based calling hour restrictions (8am-9pm recipient local time). Area code to timezone mapping for US phone numbers. Leads outside legal calling hours are temporarily blocked (not permanently marked as errors). API endpoints: `GET /autodialer/tcpa/windows` shows current calling windows, `POST /autodialer/tcpa/check` validates phone numbers.
- **Twilio Sub-Account CPS Throttling:** Default dialing rate reduced to 1 CPS (call per second) to match Twilio sub-account defaults. Master account CPS does NOT inherit to sub-accounts - each org must request CPS increases from Twilio separately. Prevents "initiated" call backlog from overwhelming sub-account capacity.
- **CPS Management:** Master Admin CPS Management allows setting CPS limits in the database for each organization. Note: Twilio does not expose CPS limits via API, so limits must be manually updated in both the Master Admin panel AND the Twilio Console (Voice → Settings → General for each sub-account). The panel includes a warning reminder and a direct link to open Twilio Console. Features: inline editing with integer-only validation (1-100 CPS), change reason logging, audit history, and billing status per org.
- **Campaign-Level Dial Rate Control:** Dial rate moved from org-level to campaign-level for granular control. Each campaign can have its own `dial_rate` (CPS). Combined dial rates of all active campaigns cannot exceed the org's `twilio_cps_limit`. Autodialer calculates effective dial rate by summing active campaign dial_rates. API endpoints: `GET /api/v1/campaigns/cps-budget` returns org CPS budget, `PATCH /api/v1/campaigns/:id/dial-rate` updates campaign dial rate with validation, `POST /api/v1/campaigns` validates dial_rate during creation. Frontend: `CampaignDialRateControl.tsx` component in CampaignSettingsModal Timing tab with CPS budget visualization, clamped inputs, and validation. CreateCampaignModal includes dial rate selector with budget bar in Scheduling step. All inputs clamp to available CPS and validate before save/create. Backend validates dial_rate (1-100 integer range, must not exceed available CPS) on both creation and update. **All dial rates are integers only - no decimal values allowed.** Dial rate diagnostics: 30-second summaries include per-org CPS config (configuredCPS, twilioCpsLimit, maxConcurrent, queueSize, activeCalls), formula breakdown on refresh, and bottleneck tracking (rate_limit, max_concurrent_reached, etc.). Use `[DIAL RATE INIT]` and `[DIAL RATE CONFIG]` log prefixes for grep filtering.
- **Campaign Progress Calculation:** Progress bar now shows truly completed leads only - not just attempted. A lead is "complete" when: status=contacted, do_not_call, error_no_did, error_call_limit_exceeded, OR campaign_attempts >= max_attempts. API response includes: `leadsCompleted` (finished), `leadsInProgress` (being retried), `leadsAttempted` (any call made), `leadsRemaining` (totalLeads - completed), `maxAttempts` (campaign retry limit), `completionPercentage` (based on completed, not attempted).
- **Legal Documents & Compliance System:** Database-driven Terms & Conditions and Campaign Launch Disclaimers with full audit trails. Features: versioned legal documents stored in `legal_documents` table, user acceptance tracking in `user_legal_acceptances` with IP/user-agent logging, campaign-specific acknowledgements in `campaign_launch_acknowledgements`. TermsGate component blocks app access until T&C accepted (appears before subscription gate). Campaign launch requires checkbox acknowledgement with IP tracking. Admin interface for managing document content. API: `/api/v1/legal/*` endpoints for document retrieval and acceptance recording.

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