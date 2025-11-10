# lojiq AI - Voice & SMS Communication Platform

## Project Overview
lojiq AI is a comprehensive multi-tenant AI-powered communication platform combining voice calls and SMS texting for sales automation, lead engagement, and customer service.

**Last Updated:** January 10, 2025

---

## Recent Major Updates

### ✅ AI Texting Feature - Phase 1 Complete (Jan 10, 2025)
**Status:** Backend foundation complete, ready for deployment

**What's Built:**
- Complete SMS texting backend (9 database tables, 5 core services)
- Voice-to-text integration (automatic SMS follow-ups for voicemail/no-answer)
- AI-powered message generation using OpenRouter/Gemini 2.0 Flash
- Inbound SMS classification (INTERESTED/NOT_INTERESTED/STOP/UNKNOWN)
- A2P 10DLC compliance gating and DNC management
- Twilio Messaging Service integration with signature validation
- Multi-tenant security with organization-scoped conversations

**Documentation:**
- `VOICE_TEXT_INTEGRATION_COMPLETE.md` - Full voice-to-text integration guide
- `AI_TEXTING_IMPLEMENTATION_GUIDE.md` - Technical implementation details
- `TEXTING_STATUS_REPORT.md` - Development status and next steps
- `database_migrations/20250110_ai_texting_schema.sql` - SMS texting schema
- `database_migrations/20250110_voice_texting_integration.sql` - Voice integration schema

**Deployment Required:**
1. Execute database migrations in Supabase SQL Editor
2. Configure campaign texting settings (see VOICE_TEXT_INTEGRATION_COMPLETE.md)
3. Verify A2P 10DLC registration for organizations

**Next Phases:**
- Auto-call trigger for INTERESTED replies
- Drip SMS campaigns with approval workflow
- Frontend conversation UI (iMessage-style)
- A2P registration wizard

---

## Architecture

### Technology Stack
**Backend:**
- Node.js with Express
- Supabase (PostgreSQL) for data persistence
- Twilio for voice & SMS
- Ultravox for AI voice agents
- OpenRouter (Gemini 2.0 Flash) for AI text generation
- Socket.io for real-time updates

**Frontend:**
- React with Vite
- Tailwind CSS
- React Router
- Recharts for analytics

### Key Domains

**Voice Campaigns** (`src/domains/campaigns/`)
- AI-powered outbound calling
- Campaign management and scheduling
- Call transcription and analysis
- Warm transfers and intent detection

**SMS Texting** (`src/domains/texting/`) ⭐ NEW
- AI text generation and classification
- Conversation management with DNC enforcement
- Voice-to-text integration
- Message queue with intelligent pacing
- A2P 10DLC compliance

**AI Receptionist** (`src/domains/telephony/`)
- Inbound call handling
- Time-based routing
- Voicemail management
- Phone book integration

**Analytics** (`src/domains/analytics/`)
- Call transcripts and summaries
- Campaign performance tracking
- Deal detection
- Conversation memory extraction

**Organizations** (`src/domains/organizations/`)
- Multi-tenant architecture
- Role-based access control (RBAC)
- User management
- Industry templates

**Billing** (`src/domains/billing/`)
- Subscription management (Stripe)
- Enterprise billing
- Usage metering
- Cost tracking

---

## Database Schema

### Core Tables
- `organizations` - Multi-tenant organization records
- `users` - User accounts with role associations
- `campaigns` - Voice campaign configurations
- `calls` - Voice call records with transcripts
- `dids` - Phone numbers (DIDs) for organizations
- `leads` - Contact information for outreach

### Texting Tables ⭐ NEW
- `texting_conversations` - SMS conversation threads
- `texting_messages` - Individual SMS messages
- `texting_dnc` - Do-not-contact list
- `texting_a2p_registrations` - A2P 10DLC compliance tracking
- `texting_message_queue` - Intelligent message queueing
- `texting_drip_campaigns` - Multi-step text sequences
- `texting_drip_steps` - Individual drip messages
- `texting_drip_enrollments` - Lead enrollment tracking
- `texting_call_followups` - Voice-to-text trigger tracking
- `texting_events` - Audit log for SMS activity

### Receptionist Tables
- `ai_receptionists` - Receptionist configurations
- `receptionist_call_events` - Inbound call tracking
- `voicemails` - Voicemail recordings and transcripts

### Analytics Tables
- `potential_deals` - AI-detected sales opportunities
- `conversation_memory` - Cross-call context storage
- `call_transcripts` - Detailed call transcriptions

---

## API Structure

### Authentication
All API routes protected with JWT authentication via `authenticateToken` middleware.

### Key Endpoints

**Campaigns**
- `GET /api/campaigns` - List campaigns
- `POST /api/campaigns` - Create campaign
- `PATCH /api/campaigns/:id` - Update campaign
- `POST /api/campaigns/:id/start` - Start campaign
- `POST /api/campaigns/:id/stop` - Stop campaign

**Texting** ⭐ NEW
- `GET /api/texting/conversations` - List conversations
- `GET /api/texting/conversations/:id` - Get conversation details
- `GET /api/texting/conversations/:id/messages` - Message thread
- `POST /api/texting/conversations/:id/dnc` - Add to DNC
- `GET /api/texting/stats` - Texting statistics
- `GET /api/texting/dnc` - DNC list management

**Webhooks**
- `POST /webhooks/ultravox/call-completion` - Voice call completion
- `POST /webhooks/twilio/voice-status` - Twilio voice status
- `POST /webhooks/texting/sms` - Inbound SMS ⭐ NEW
- `POST /webhooks/texting/status` - SMS delivery status ⭐ NEW

**Analytics**
- `GET /api/analytics/transcripts` - Call transcripts
- `GET /api/analytics/daily-activity` - Daily metrics
- `GET /api/analytics/reporting` - Campaign reports

---

## Key Services

### Voice Services
- **CampaignEngine** - Campaign orchestration
- **Autodialer** - Outbound call scheduling
- **UltravoxService** - AI voice agent integration
- **CallRecordingService** - Recording management
- **TranscriptAnalysisService** - AI transcript analysis

### Texting Services ⭐ NEW
- **TextingBrainService** - AI text generation & classification
- **ConversationService** - Conversation & message management
- **TwilioMessagingService** - Twilio SMS API wrapper
- **DNCService** - Do-not-contact enforcement
- **MessageQueueService** - Intelligent message queueing
- **VoiceTextIntegrationService** - Voice-to-text automation

### Integration Services
- **OpenRouterService** - AI model integration (Gemini, GPT-4)
- **SalesforceIntegrationService** - Salesforce sync
- **VicidialWebhookService** - Vicidial integration
- **ZoomIntegrationService** - Zoom meeting scheduling

---

## Security Features

### Multi-Tenant Isolation
- All data scoped by `organization_id`
- Row-level security (RLS) policies in Supabase
- Organization-scoped API access

### Authentication & Authorization
- JWT-based authentication
- Role-based access control (RBAC)
- Permission-based feature access
- User role templates by industry

### Webhook Security ⭐ NEW
- Twilio signature validation on all SMS webhooks
- Ultravox signature verification
- DID-based organization routing (prevents data leakage)

### Compliance
- A2P 10DLC enforcement (SMS)
- Automatic STOP/START/HELP handling
- DNC list management
- Full audit trails (`texting_events`, `call_events`)
- TCPA compliance features

---

## Environment Variables

### Required
- `SUPABASE_URL` - Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key
- `TWILIO_ACCOUNT_SID` - Twilio account identifier
- `TWILIO_AUTH_TOKEN` - Twilio authentication token ⭐ REQUIRED FOR SMS
- `ULTRAVOX_API_KEY` - Ultravox AI voice API key
- `OPENROUTER_API_KEY` - OpenRouter AI model access

### Optional
- `STRIPE_SECRET_KEY` - Stripe payment processing
- `SALESFORCE_CLIENT_ID` - Salesforce integration
- `SALESFORCE_CLIENT_SECRET` - Salesforce integration
- `ZOOM_CLIENT_ID` - Zoom integration
- `ZOOM_CLIENT_SECRET` - Zoom integration

---

## Development Workflow

### Local Development
```bash
# Backend
cd back-end/ClearVoice-Backend-Server
npm install
npm run dev

# Frontend
cd front-end/clearvoice-client
npm install
npm run dev
```

### Database Migrations
All migrations must be executed manually in Supabase SQL Editor:
1. Review SQL file for safety
2. Copy into Supabase SQL Editor
3. Execute and verify results
4. Never modify database directly via code

### Code Organization
- **Domains:** Feature-based organization (campaigns, texting, telephony, etc.)
- **Shared:** Common utilities, middleware, logging
- **Routes:** API endpoint definitions
- **Services:** Business logic and external integrations
- **Webhooks:** External service callback handlers

---

## Testing & Monitoring

### Key Metrics to Monitor
- Voice call success rate (`calls` table)
- SMS delivery rate (`texting_messages` table)
- A2P compliance status (`texting_a2p_registrations`)
- DNC enforcement (`texting_dnc` table)
- Queue health (`texting_message_queue`)
- Campaign performance (`campaigns` analytics)

### Logging
- Structured logging via custom logger (`src/shared/logger.js`)
- Log levels: CRITICAL, ERROR, WARN, INFO, DEBUG, TRACE
- Context-aware logging with service tags
- Webhook request/response logging for debugging

---

## Known Limitations & Future Work

### Current Limitations
1. No frontend UI for texting conversations yet
2. A2P registration requires manual Twilio Trust Hub setup
3. Drip campaigns backend incomplete
4. INTERESTED reply → auto-call not fully implemented
5. Manual campaign texting configuration (no API/UI yet)

### Planned Enhancements
1. **Frontend Texting UI**
   - iMessage-style conversation interface
   - Manual reply capability
   - DNC management UI
   - Campaign texting settings

2. **A2P Registration Wizard**
   - 4-step guided setup
   - Business info collection
   - Campaign use case selection
   - Status tracking timeline

3. **Drip Campaigns**
   - Multi-step text sequences
   - Admin approval workflow
   - Scheduled delivery
   - Reply handling

4. **Voice-Text Integration (Remaining)**
   - Auto-call trigger for INTERESTED replies
   - Warm transfer with conversation context
   - Pre-transfer scripts mentioning text conversation

5. **Advanced Analytics**
   - Text engagement metrics
   - Campaign ROI tracking
   - A/B testing for messages

---

## Support & Troubleshooting

### Common Issues

**Texts Not Sending**
- Check A2P registration status
- Verify campaign texting flags enabled
- Confirm messaging service SID configured
- Review `texting_call_followups` for failure reasons

**Voicemail Follow-ups Not Triggering**
- Verify campaign has `supercharge_with_texting=true`
- Check `voicemail_followup_enabled=true`
- Review call outcome detection in logs
- Confirm no DNC blocks

**Cross-Tenant Data Leakage Concerns**
- All queries scoped by organization_id
- DID-based routing ensures proper tenant isolation
- RLS policies enforce database-level security

### Documentation Resources
- `VOICE_TEXT_INTEGRATION_COMPLETE.md` - Voice-text setup guide
- `AI_TEXTING_IMPLEMENTATION_GUIDE.md` - Technical reference
- `database_migrations/` - All schema change scripts

---

## Project Status

**Production Status:**
- ✅ Voice campaigns fully operational
- ✅ AI receptionist live and tested
- ✅ SMS texting backend complete (ready for deployment)
- ✅ Voice-to-text integration production-ready
- ⏳ Frontend texting UI pending
- ⏳ A2P wizard pending
- ⏳ Drip campaigns pending

**Deployment Readiness:**
- Backend: ✅ Production-ready
- Database: ⏳ Migrations ready for execution
- Frontend: ⏳ Texting UI not yet built
- Testing: ⏳ Staging verification needed

**Next Immediate Steps:**
1. Execute texting database migrations
2. Configure A2P for test organization
3. Enable texting on test campaign
4. Verify voice-to-text flow works end-to-end
5. Build frontend conversation UI (optional)

---

## Contact & Credits

**Platform:** lojiq AI
**Architecture:** Multi-tenant SaaS
**Database:** Supabase (PostgreSQL)
**Voice:** Twilio + Ultravox
**SMS:** Twilio Messaging Services
**AI:** OpenRouter (Gemini 2.0 Flash, GPT-4)

**Recent Contributors:**
- Voice-to-text integration (Jan 2025)
- SMS texting backend foundation (Jan 2025)
- Security hardening for multi-tenant SMS (Jan 2025)
