// Use process.stdout.write directly to bypass module loading order issues
process.stdout.write("<<<<<<<<<< EXECUTING INDEX.JS - VS CODE WORKSPACE VERSION - TOP LEVEL CHECK >>>>>>>>>>\n");
process.stdout.write("[IndexJS_Entry] Script execution started.\n");

// throw new Error('[IndexJS_ForcedError] This is a deliberate error at the very start of index.js!'); // FORCED ERROR - Commented out for debugging
import { logCritical, logImportant, logInfo, logDebug, logTrace, logError, logWarn } from './logger.js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env file if it exists (optional for Cloud Run deployment)
const envPath = join(__dirname, '.env');
if (existsSync(envPath)) {
    process.stdout.write("INDEX.JS: Loading .env file...\n");
    const result = dotenv.config({ path: envPath });
    if (result.error) {
        console.warn('[IndexJS] Warning: .env file found but failed to load:', result.error.message);
    } else {
        process.stdout.write(`INDEX.JS: .env loaded successfully from ${envPath}\n`);
        console.log('[IndexJS_ImportStep] dotenv.config() successfully called.');
    }
} else {
    process.stdout.write("INDEX.JS: No .env file found - using environment variables from runtime\n");
    console.log('[IndexJS_ImportStep] Skipping .env file (not found) - Cloud Run will provide environment variables');
}

import express from 'express';
import CampaignLogger from './utils/CampaignLogger.js';
import bodyParser from 'body-parser';
import cors from 'cors';
import twilio from 'twilio';
import https from 'https';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { leadsRouter } from './src/domains/leads/index.js';
import callTracker, { transfersRouter } from './src/domains/telephony/services/transfers.js';
import { createServer } from 'http'; // Keeping
import { Server as SocketIOServer } from 'socket.io';
import { getMatchingDID, checkDIDCoverage, autoProvisionDIDs, getTwilioClientForOrganization } from './src/domains/telephony/services/dids.js';
import autodialer from './src/domains/campaigns/services/autodialer.js';
import { selectedTools, createUltravoxCall, getUltravoxCallDetails, getUltravoxCallTranscript, getUltravoxRecordingUrl } from './src/domains/telephony/services/ultravox.js';
import xmlbuilder from 'xmlbuilder';
import { v4 as uuidv4 } from 'uuid';
import { readFileSync } from 'fs';
import path from 'path';
import moment from 'moment';
import { LOG_LEVELS, CURRENT_LOG_LEVEL, DISABLE_HEARTBEAT_LOGS, DISABLE_STATUS_BROADCAST_LOGS, DISABLE_DEVICE_STATUS_LOGS, DISABLE_HTTP_REQUEST_LOGS, DISABLE_AUTH_LOGS, DISABLE_CLEANUP_OPERATION_LOGS, DISABLE_WEBHOOK_DEBUG_LOGS, DISABLE_CAMPAIGN_DEBUG_LOGS, DISABLE_DID_LOOKUP_LOGS, shouldLog } from './src/shared/logging-config.js';
import { analyzeTranscriptWithAI } from './src/domains/analytics/services/ai-transcript-analyzer.js';
import { analyzeCampaignTranscript, storeCampaignAnalysis } from './tools/analysis/campaign-transcript-analyzer.js';
import CampaignService from './src/domains/campaigns/services/CampaignService.js';
import TranscriptAnalysisService from './src/domains/analytics/services/TranscriptAnalysisService.js';
import unifiedConcurrencyManager from './src/domains/telephony/services/UnifiedConcurrencyManager.js';
import MeteringService from './src/domains/billing/services/MeteringService.js';

// Track calls currently being analyzed to prevent duplicates
const callsBeingAnalyzed = new Set();
import multer from 'multer';
import { format } from 'date-fns';
import areaCodeRoutes from './src/domains/telephony/routes/area-code-routes.js';
import { getReportingSummary, reportingRouter } from './src/domains/analytics/services/reporting.js'; // Import reportingRouter
import { initializeSchedulerProcessor } from './src/domains/telephony/services/scheduler-processor.js';
import DIDDailyResetService from './src/domains/telephony/services/DIDDailyResetService.js';
import { initializeCampaignAutoLaunch } from './src/domains/campaigns/services/CampaignAutoLaunchService.js';
import { initializeEnvironmentSafety } from './src/startup/env-safety.js';
import organizationRoutes from './src/domains/organizations/routes/organization-routes.js';
import { masterAdminPromptsRouter } from './src/domains/organizations/services/prompts.js';
import { authenticateToken, requirePermission, requireAnyPermission } from './src/shared/middleware/auth.js'; // Keeping
import { trackUserSession } from './src/shared/middleware/session-tracker.js'; // User session tracking
import userRoutes from './src/domains/organizations/routes/user-routes.js';
import userProfileRoutes from './src/domains/organizations/routes/user-profile-routes.js';
import didRoutes from './src/domains/telephony/routes/did-routes.js';
import billingRoutes from './src/domains/billing/routes/billing-routes.js';
import enterpriseBillingRoutes from './src/domains/billing/routes/enterprise-billing-routes.js';
import meteringRoutes from './src/domains/billing/routes/metering-routes.js';
import paymentRoutes from './src/domains/billing/routes/payment-routes.js';
import subscriptionRoutes from './src/domains/billing/routes/subscription-routes.js';
import promotionalCodeRoutes from './src/domains/billing/routes/promotional-code-routes.js';
import notificationRoutes from './src/domains/notifications/routes/notification-routes.js';
import notificationPreferencesRoutes from './src/domains/notifications/routes/notification-preferences-routes.js';
import broadcastRoutes from './src/domains/notifications/routes/broadcast-routes.js';
import organizationNotificationSettingsRoutes from './src/domains/notifications/routes/organization-notification-settings-routes.js';
import roleRoutes from './src/domains/organizations/routes/role-routes.js';
import permissionRoutes from './src/domains/organizations/routes/permission-routes.js';
import roleTemplateRoutes from './src/domains/organizations/routes/role-template-routes.js';
import industryTemplateRoutes from './src/domains/organizations/routes/industry-template-routes.js';
import organizationAdminRoutes from './src/domains/organizations/routes/organization-admin-routes.js';
import organizationIndustryAdminRoutes from './src/domains/organizations/routes/organization-industry-admin-routes.js';
import developerRoutes from './src/domains/organizations/routes/developer-routes.js';
import receptionistWebhookRoutes from './src/domains/telephony/routes/receptionist-webhooks.js';
import warmTransferWebhookRoutes from './src/domains/telephony/routes/warm-transfer-webhooks.js';
import ultravoxWebhookRoutes from './src/domains/telephony/routes/ultravox-webhook-routes.js';
import receptionistRoutes from './src/domains/telephony/routes/receptionist-routes.js';
import voicemailRoutes from './src/domains/telephony/routes/voicemail-routes.js';
import voicemailTwiMLRoutes from './src/domains/telephony/routes/voicemail-twiml-routes.js';
import timeBasedRoutingRoutes from './src/domains/telephony/routes/time-based-routing-routes.js';
import callRecordingRoutes from './src/domains/telephony/routes/call-recording-routes.js';
import callHistoryRoutes from './src/domains/telephony/routes/call-history-routes.js';
import transferRecordingRoutes from './src/domains/telephony/routes/transfer-recording-routes.js';
import phoneBookRoutes from './src/domains/telephony/routes/phone-book-routes.js';
import vipNumbersRoutes from './src/domains/telephony/routes/vip-numbers.js';
import zoomRoutes from './src/domains/telephony/routes/zoom-routes.js';
import promptPreviewRoutes from './src/domains/prompts/routes/prompt-preview-routes.js';
import PhoneBookService from './src/domains/telephony/services/PhoneBookService.js';
import CallRecordingService from './src/domains/telephony/services/CallRecordingService.js';
import TransferEventLogsService from './src/domains/telephony/services/TransferEventLogsService.js';
import warmTransferOrchestrator from './src/domains/telephony/services/WarmTransferOrchestrator.js';
import { transcriptRoutes, dailyActivityRoutes, recentActivityRoutes } from './src/domains/analytics/index.js';
import portalLeadRoutes from './src/domains/portal/routes/portal-lead-routes.js';
import portalSmsRoutes from './src/domains/portal/routes/portal-sms-routes.js';
import portalTaskRoutes from './src/domains/portal/routes/portal-task-routes.js';
import portalTemplateRoutes from './src/domains/portal/routes/portal-template-routes.js';
import portalCRMRoutes from './src/domains/portal/routes/portal-crm-routes.js';
import { default as authModule } from './src/domains/auth/index.js';
import { conversationRoutes, a2pRoutes, dripCampaignRoutes, scheduledCampaignRoutes, analyticsRoutes as smsAnalyticsRoutes, telnyxWebhookRoutes, dispatchRoutes, inboundSmsWebhook, smsStatusWebhook, DripCampaignSchedulerService, MessageQueueWorkerService, TextingSocketService } from './src/domains/texting/index.js';
import orchestrationSmsWebhook from './src/domains/orchestration/webhooks/sms-inbound.js';
import orchestrationMemoryRoutes from './src/domains/orchestration/routes/memory.js';
import orchestrationEscalationRoutes from './src/domains/orchestration/routes/escalation.js';
import orchestrationAgentRoutes from './src/domains/orchestration/routes/agents.js';
import SMSInactivityMonitor from './src/domains/orchestration/services/SMSInactivityMonitor.js';
import onboardingRoutes from './src/domains/onboarding/routes/onboarding-routes.js';
import portalAnalyticsRoutes from './src/domains/portal/routes/portal-analytics-routes.js';
import { BillingService } from './src/domains/billing/services/BillingService.js';
import TwilioSyncService from './src/domains/telephony/services/TwilioSyncService.js';
import billingMonitor from './src/domains/billing/services/BillingMonitor.js';
import backgroundJobScheduler from './src/shared/workers/BackgroundJobScheduler.js';
import notificationService from './src/domains/organizations/services/NotificationService.js';

// Import admin domain routers
import { 
  adminSystemRouter, 
  adminOrganizationsRouter, 
  adminBillingRouter, 
  adminAnalyticsRouter, 
  adminAuditRouter,
  adminCampaignsRouter,
  adminUsersRouter,
  campaignAgentsRouter,
  didManagementRouter,
  promptEngineerShiftsRouter,
  promptEngineerWorkspaceRouter,
  callTransferMetricsRouter
} from './src/domains/admin/index.js';
import transferEventLogsRouter from './src/domains/admin/routes/transfer-event-logs-routes.js';
import receptionistWorkflowRoutes from './src/domains/admin/routes/receptionist-workflow-routes.js';
import adminReceptionistsRouter from './src/domains/admin/routes/receptionists-routes.js';
import toolsRouter from './src/domains/admin/routes/tools-routes.js';
import userRolesRouter from './src/domains/admin/routes/user-roles-routes.js';
import supportRoutes from './src/domains/support/routes/support-routes.js';
import phoneSupportRoutes from './src/domains/support/routes/phone-support-routes.js';
import salesforceToolRoutes from './src/domains/integrations/routes/salesforce-tool-routes.js';
import salesforceAdminRoutes from './src/domains/integrations/routes/salesforce-admin-routes.js';
import salesforceIntakeRoutes from './src/domains/integrations/routes/salesforce-intake-routes.js';
import salesforceRetryProcessor from './src/domains/integrations/services/SalesforceRetryProcessor.js';
import vicidialRoutes from './src/domains/integrations/routes/vicidial-routes.js';
import gohighlevelRoutes from './src/domains/integrations/routes/gohighlevel-routes.js';
import emailIntakeRoutes from './src/domains/integrations/routes/email-intake-routes.js';
import emailIntakeToolRoutes from './src/domains/integrations/routes/email-intake-tool-routes.js';
import salesAgentToolRoutes from './src/domains/sales-agent/routes/sales-agent-tool-routes.js';
import salesAgentAdminRoutes from './src/domains/sales-agent/routes/sales-agent-admin-routes.js';
import utilityToolRoutes from './src/domains/utilities/routes/utility-tool-routes.js';
import campaignTransfersRoutes from './src/domains/campaigns/routes/campaign-transfers-routes.js';
import legalRoutes from './src/domains/legal/routes/legal-routes.js';
import { requireTermsAcceptance } from './src/domains/legal/middleware/legalGateMiddleware.js';
import { initializeSupportSocket } from './src/domains/support/services/support-socket-handler.js';
import { startAIFallbackMonitoring } from './src/domains/support/services/ai-fallback-service.js';
import staffNotificationRoutes from './src/domains/notifications/routes/staff-notification-routes.js';
import { initializeStaffNotificationSocket } from './src/domains/notifications/services/staff-notification-socket-handler.js';
import staffNotificationService from './src/domains/notifications/services/StaffNotificationService.js';
import employeeRoutes from './src/domains/employees/routes/employee-routes.js';
const { VoiceResponse } = twilio.twiml;

// Debug mode configuration
const DEBUG_MODE = process.env.DEBUG_MODE === 'true';

// Debug logging utility
const debugLog = (...args) => {
    if (DEBUG_MODE) {
        console.log(...args);
    }
};

// Override console.log to respect our logging settings
const originalConsoleLog = console.log;
console.log = function(...args) {
    // Skip auth logs if disabled, but keep logs related to twilio-token
    if (DISABLE_AUTH_LOGS &&
        args.length > 0 &&
        typeof args[0] === 'string' &&
        args[0].includes('[AuthMiddleware]') &&
        !args.some(arg => typeof arg === 'string' && arg.includes('twilio-token'))) {
        return;
    }
    
    // Skip HTTP request logs if disabled, but keep logs related to twilio-token
    if (DISABLE_HTTP_REQUEST_LOGS &&
        args.length > 0 &&
        typeof args[0] === 'string' &&
        args[0].includes('[GlobalEntryLog]') &&
        !args.some(arg => typeof arg === 'string' && arg.includes('twilio-token'))) {
        return;
    }
    
    // Call the original console.log
    originalConsoleLog.apply(console, args);
};

const app = express();
// Use PORT from environment (set by Replit deployment), fallback to 6000 for local development
const PORT = process.env.PORT || 6000;

logDebug('IndexJS', '[IndexJS_MainBlock] Reached main block of code after imports and const definitions.');

// ==========================================
// CRITICAL: Lightweight health check endpoints
// These MUST be before any middleware to respond immediately for deployment health checks
// ==========================================
app.get('/', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'lojiq-Backend' });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Global request logger - VERY FIRST middleware after health checks
app.use((req, res, next) => {
  if (!DISABLE_HTTP_REQUEST_LOGS) {
    console.log(`[GlobalEntryLog] Received request: ${req.method} ${req.originalUrl} from ${req.ip}`);
    console.log(`[GlobalEntryLog] Origin: ${req.headers.origin || 'no-origin'}`);
    console.log(`[GlobalEntryLog] Headers: ${JSON.stringify(req.headers, null, 2)}`);
  }
  next();
});

app.use(cors({
    origin: function (origin, callback) {
        // Allow requests with no origin (like mobile apps, curl, server-to-server)
        if (!origin) {
            return callback(null, true);
        }
        
        // Define allowed origins
        const allowedOrigins = [
            'https://app.lojiq.ai',
            'https://clearaivoice.com',
            'https://clearvoice.com',
            'http://localhost:3000',
            'http://localhost:3001',
            'http://localhost:5173',
            'http://localhost:8080'
        ];
        
        // Allow any localhost or local development origins
        if (origin.includes('localhost') || origin.includes('127.0.0.1') || origin.includes('::1')) {
            return callback(null, true);
        }
        
        // Check if origin is in allowed list
        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        
        // For development/preview environments, allow all origins
        if (process.env.NODE_ENV === 'development' || process.env.CORS_ALLOW_ALL === 'true') {
            return callback(null, true);
        }
        
        // Allow all origins temporarily (remove logging spam)
        return callback(null, true);
        
        // Otherwise reject (commented out for now)
        // console.log(`[CORS] Rejecting origin: ${origin}`);
        // callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Content-Length',
        'X-Requested-With',
        'Origin',
        'Accept',
        'Cache-Control',
        'X-Api-Key',
        'Pragma',
        'If-None-Match',
        'If-Modified-Since',
        'X-Organization-ID'
    ],
    credentials: true,
    preflightContinue: false,
    optionsSuccessStatus: 204
}));

// Stripe webhook needs raw body for signature verification
app.use((req, res, next) => {
    const isStripeWebhook = req.path === '/api/v1/payments/webhook' || req.originalUrl === '/api/v1/payments/webhook';
    
    if (isStripeWebhook) {
        console.log('🔔 Applying raw body parser for Stripe webhook');
        // Apply raw body parser for Stripe webhook
        express.raw({ type: 'application/json' })(req, res, next);
    } else {
        // Apply JSON parser for all other routes
        bodyParser.json({ limit: '50mb' })(req, res, next);
    }
});
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));  // Required for Twilio webhooks

// Health check endpoint for Cloud Run deployment
app.get('/', (req, res) => {
    res.status(200).json({ 
        status: 'ok', 
        service: 'lojiq Backend',
        timestamp: new Date().toISOString()
    });
});

app.get('/health', (req, res) => {
    res.status(200).json({ 
        status: 'healthy', 
        service: 'lojiq Backend',
        timestamp: new Date().toISOString()
    });
});

// Middleware to extract Organization ID
const organizationIdMiddleware = async (req, res, next) => {
    const organizationIdHeader = req.headers['x-organization-id'];

    // Define routes that DO NOT require X-Organization-ID header from the client.
    // For these routes, organization_id will be derived server-side (e.g., from CallSid for Twilio webhooks)
    // or is not applicable (e.g. truly public, non-org-specific endpoints if any).
    const noHeaderRequiredRoutes = [
        '/api/v1/call-status',          // Twilio webhook, org ID derived from CallSid/To
        '/api/v1/stream-status',        // Twilio webhook, org ID derived from CallSid/To
        '/api/v1/connect-action',       // Twilio webhook, org ID derived from CallSid/To
        '/api/v1/voice',                // TwiML App voice webhook for inbound/outbound calls, org ID derived from callTracker or phone number
        '/voice',                    // Twilio voice webhook, org ID derived from CallSid/To
        '/twilio-events',            // Twilio conference events, org ID derived from ConferenceSid or related CallSid
        '/api/v1/amd-status',           // Twilio AMD webhook, org ID derived from CallSid/To
        '/api/v1/amd-result',           // Twilio AMD result webhook, org ID derived from query params
        '/api/v1/ultravox/webhooks/',   // Base path for all Ultravox webhooks. Add specific sub-paths if needed.
        '/api/v1/webhooks/ultravox/',   // Actual Ultravox webhook paths (includes call-ended)
        '/api/v1/ai-agents/incoming',   // AI agent incoming call webhook, org ID derived from phone number (To field)
        '/api/v1/payments/webhook', // Stripe webhook - org ID derived from payment_intent metadata
        '/api/v1/auth',              // Authentication routes - no org context needed for signup/signin
        '/api/v1/organizations',     // Organization CRUD, POST doesn't need existing org ID
        '/api/v1/organizations/me',  // Get organizations for the current user
        '/api/v1/admin/organizations/approvals', // Admin organization approval routes - work across all organizations
        '/api/v1/admin/master-organizations', // Master admin organization management - works across all organizations
        '/api/v1/admin/system',      // Master admin system management
        '/api/v1/admin/billing',     // Master admin billing management
        '/api/v1/admin/analytics',   // Master admin analytics
        '/api/v1/admin/audit',       // Master admin audit logs
        '/api/v1/admin/campaigns',   // Master admin campaign management
        '/api/v1/admin/receptionists', // Master admin receptionist management
        '/api/v1/admin/users',       // Master admin user management
        '/api/v1/admin/dids',        // Master admin DID (phone number) management - works across all organizations
        '/api/v1/admin/receptionist-workflow', // Prompt engineer receptionist workflow - works across all organizations
        '/api/v1/admin/prompt-engineer-workspace', // Prompt engineer workspace - works across all organizations for agent factory
        '/api/v1/master/prompts',    // Master admin prompt management
        '/api/v1/master/reporting/system-summary', // Master admin system-wide reporting
        '/api/v1/master-admin',      // Master admin live campaign stats and monitoring
        '/api/v1/chat/sessions',        // Chat session management - uses own auth system for lead generation
        '/api/v1/chat/tools',           // Chat tools endpoint
        '/api/v1/chat/context-session', // Context session endpoint
        '/api/v1/portal',            // Client Success Portal routes - org ID derived from JWT token/permissions
        // Example: '/public-stats',
        '/api/v1/users',            // User management routes (e.g., for Master Admins)
        '/api/v1/initiate-transfer', // Transfer endpoint - gets org ID from request body/call record
        '/api/v1/do-not-call',       // Do Not Call List tool - gets org ID from request body/call record
        '/api/v1/subscriptions/status', // Subscription status check - determines user's organization state
        '/api/v1/subscriptions',     // New subscription creation - creates organization as part of process
        '/api/v1/onboarding',        // Onboarding routes - organization setup after subscription
        '/api/v1/support/tickets',    // Support tickets - header optional for "All Organizations" view
        '/api/v1/salesforce',        // Salesforce OAuth callbacks and intake webhooks - org ID in state/webhook payload
        '/api/v1/integrations/vicidial',   // Vicidial integration routes - org ID from query param, internal access verification
        '/api/v1/integrations/gohighlevel', // GoHighLevel integration routes - org ID from query param, internal access verification
        '/api/v1/legal',                   // Legal document routes - T&C acceptance before org selection, uses user ID only
        '/api/v1/webhooks/warm-transfer',  // Warm transfer webhooks from Twilio - org ID derived from transfer record, uses Twilio signature verification
        '/api/v1/promotional-codes',        // Promotional code validation - public endpoint for checkout, no org context needed
        '/api/v1/staff-notifications/test-email', // Master admin test email functionality - org ID derived from request body
        '/api/v1/support/phone-support/twiml', // Twilio phone support TwiML webhook - org ID passed in query params
        '/api/v1/support/phone-support/status', // Twilio phone support status callback - org ID derived from call session
        '/api/v1/support/phone-support/tools' // Phone support AI tool endpoints - validated via Ultravox call ID lookup in middleware
    ];

    // Check if the current request path starts with any of the noHeaderRequiredRoutes
    const requiresHeader = !noHeaderRequiredRoutes.some(route => req.path.startsWith(route));

    if (requiresHeader) {
        if (!organizationIdHeader) {
            // Log the specific path that was missing the header
            console.warn(`Missing X-Organization-ID header for required route: ${req.method} ${req.path}`);
            return res.status(400).json({ error: 'X-Organization-ID header is required.' });
        }
        req.organization_id = organizationIdHeader;
        // Log successful extraction for routes that require it
        // console.log(`Extracted X-Organization-ID '${organizationIdHeader}' for route: ${req.method} ${req.path}`);
    }
    // If header is not required by this middleware (e.g. webhooks), req.organization_id will be undefined here.
    // It's the responsibility of the specific route handlers for webhooks to populate it using getOrganizationIdForWebhook.
    next();
};

app.use(organizationIdMiddleware); // Apply globally. Ensure this is before your routes.

// Universal TwiML handler for both inbound and outbound calls using TwiML App
// This endpoint is called by Twilio when using applicationSid
// - For OUTBOUND calls (test calls, autodialer): looks up CallSid in callTracker
// - FOR INBOUND calls (receptionist): delegates to /ai-agents/incoming endpoint
app.post('/api/v1/voice', async (req, res) => {
    const { CallSid, Direction, To, From } = req.body;
    
    try {
        console.log(`[TwiMLHandler] Received ${Direction} call request`, {
            CallSid,
            Direction,
            To,
            From,
            timestamp: new Date().toISOString()
        });
        
        // Determine if this is an inbound or outbound call
        const isInbound = Direction === 'inbound';
        
        if (isInbound) {
            // For inbound calls, delegate to the existing ai-agents incoming handler
            // (which already has dev webhook routing)
            console.log(`[TwiMLHandler] Inbound call detected, delegating to /ai-agents/incoming`);
            
            // Build the redirect URL using the current request's host
            const protocol = req.protocol || 'https';
            const host = req.get('host');
            const baseUrl = process.env.BASE_URL || `${protocol}://${host}`;
            
            const response = new VoiceResponse();
            response.redirect({
                method: 'POST'
            }, `${baseUrl}/api/v1/ai-agents/incoming`);
            
            console.log(`[TwiMLHandler] Redirecting inbound call to: ${baseUrl}/api/v1/ai-agents/incoming`);
            return res.type('text/xml').send(response.toString());
        }
        
        // 🔀 DEV WEBHOOK ROUTING FOR OUTBOUND CALLS
        // Only route if this request wasn't already forwarded from production
        const isForwardedRequest = req.headers['x-forwarded-from'] === 'production';
        
        if (!isForwardedRequest) {
            // Get organization ID from temp_call_details to check if this should be routed
            const { data: tempCall } = await supabaseServiceRole
                .from('temp_call_details')
                .select('organization_id')
                .eq('to_number', To)
                .eq('from_did', From)
                .gte('expires_at', new Date().toISOString())
                .order('created_at', { ascending: false })
                .limit(1)
                .single();
            
            if (tempCall?.organization_id) {
                const { isDevOrganization, forwardToDevBackend, logRoutingDecision } = await import('./src/shared/middleware/dev-webhook-router.js');
                
                if (isDevOrganization(tempCall.organization_id)) {
                    logRoutingDecision(tempCall.organization_id, '/api/v1/voice', true);
                    
                    try {
                        const devResponse = await forwardToDevBackend(req, '/api/v1/voice');
                        return res.type('text/xml').send(devResponse.data);
                    } catch (error) {
                        console.error('[TwiMLHandler] Dev backend forwarding failed:', error);
                        // Fall through to process locally if forwarding fails
                    }
                }
            }
        }
        
        // For OUTBOUND calls, look up the call in Supabase to get the joinUrl from metadata
        console.log(`[TwiMLHandler] Outbound call detected for CallSid: ${CallSid}`);
        
        const allCalls = await callTracker.getActiveCalls();
        let callData = allCalls.find(call => call.call_sid === CallSid);
        
        // Race condition fix: If call not found in callTracker, check temp_call_details
        // This handles the case where Twilio webhook fires before callTracker is updated
        if (!callData) {
            console.log(`[TwiMLHandler] Call not in callTracker, checking temp_call_details for To: ${To}, From: ${From}`);
            
            const { data: tempCall, error: tempError } = await supabaseServiceRole
                .from('temp_call_details')
                .select('ultravox_call_id')
                .eq('to_number', To)
                .eq('from_did', From)
                .gte('expires_at', new Date().toISOString())
                .order('created_at', { ascending: false })
                .limit(1)
                .single();
            
            if (tempCall && tempCall.ultravox_call_id) {
                console.log(`[TwiMLHandler] Found temp_call_details with Ultravox call ID: ${tempCall.ultravox_call_id}`);
                
                // Get joinUrl from Ultravox
                const { getUltravoxCallDetails } = await import('./src/domains/telephony/services/ultravox.js');
                const ultravoxCall = await getUltravoxCallDetails(tempCall.ultravox_call_id);
                
                if (ultravoxCall?.joinUrl) {
                    console.log(`[TwiMLHandler] Retrieved joinUrl from Ultravox: ${ultravoxCall.joinUrl}`);
                    callData = {
                        metadata: { joinUrl: ultravoxCall.joinUrl }
                    };
                }
            }
        }
        
        if (!callData) {
            console.error(`[TwiMLHandler] No call found for CallSid ${CallSid}`);
            const response = new VoiceResponse();
            response.say('We are unable to connect your call at this time. Please try again later.');
            response.hangup();
            return res.type('text/xml').send(response.toString());
        }
        
        // Get joinUrl from metadata
        const joinUrl = callData.metadata?.joinUrl;
        
        if (!joinUrl) {
            console.error(`[TwiMLHandler] No joinUrl in metadata for CallSid ${CallSid}`);
            const response = new VoiceResponse();
            response.say('We are unable to connect your call at this time. Please try again later.');
            response.hangup();
            return res.type('text/xml').send(response.toString());
        }
        
        console.log(`[TwiMLHandler] Found joinUrl for outbound CallSid ${CallSid}: ${joinUrl}`);
        
        // Return TwiML with Connect verb to join the Ultravox session
        const response = new VoiceResponse();
        const connect = response.connect({
            action: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/connect-action`
        });
        connect.stream({
            url: joinUrl,
            track: 'inbound_track',
            statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/stream-status`,
            statusCallbackMethod: 'POST'
        });
        
        console.log(`[TwiMLHandler] Returning TwiML for outbound CallSid ${CallSid}`);
        return res.type('text/xml').send(response.toString());
        
    } catch (error) {
        console.error(`[TwiMLHandler] Error processing request for CallSid ${CallSid}:`, error);
        // Return error TwiML
        const response = new VoiceResponse();
        response.say('An error occurred. Please try again later.');
        response.hangup();
        return res.type('text/xml').send(response.toString());
    }
});

// Reporting summary endpoint
// Reporting summary endpoint (corrected to /api/v1/reporting/summary)
app.get('/api/v1/reporting/summary', authenticateToken, requirePermission('reporting:read'), async (req, res) => {
    const organization_id = req.organization_id; // Use ID from middleware
    const { range } = req.query; // Extract range parameter
    
    if (!organization_id) {
        // This case should ideally be caught by the middleware if the route isn't in noHeaderRequiredRoutes
        // However, good to double check here or if middleware logic changes.
        return res.status(400).json({ error: 'Organization ID is required and was not found.' });
    }
    try {
        const summaryData = await getReportingSummary(organization_id, range);
        res.json({ summary: summaryData }); // Wrap in summary object as expected by frontend
    } catch (err) {
        console.error(`Error generating reporting summary for org ${organization_id}:`, err);
        res.status(500).json({ error: 'Failed to generate reporting summary' });
    }
});

// Modify the request logging middleware
app.use((req, res, next) => {
    // Skip logging for heartbeat requests, agent registration, or if debug mode is off
    if (!DEBUG_MODE || 
        req.path === '/api/v1/agent-heartbeat' ||
        req.path === '/api/v1/register-agent' ||
        req.path === '/api/v1/device-status' ||
        req.path === '/api/v1/manage-extension' ||
        req.path === '/api/v1/call-status' ||
        req.path === '/api/v1/stream-status') {  // Added stream-status to skipped paths
        return next();
    }

    // Only log essential API calls
    if (req.path.includes('/api/v1/make-call') ||
        req.path.includes('/api/v1/mass-call') ||
        req.path.includes('/api/v1/initiate-transfer')) {
        debugLog('api', `${req.method} ${req.path}`);
    if (req.body && Object.keys(req.body).length > 0) {
            const sanitizedBody = { ...req.body };
            delete sanitizedBody.headers;
            delete sanitizedBody.userAgent;
            debugLog('api', 'Request payload:', sanitizedBody);
        }
    }

    next();
});

// Supabase configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co'; // Replace with actual environment variable
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzkzMDU1MjEsImV4cCI6MjA1NDg4MTUyMX0.BupFX99LZwtFu_6ZYXeHj8pFcZStey6rd9zjT81QJGI';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
export const supabaseServiceRole = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const billingService = new BillingService();
const meteringService = new MeteringService();
const callRecordingService = new CallRecordingService();

// Make services available to routes
app.locals.meteringService = meteringService;
app.locals.callRecordingService = callRecordingService;
app.locals.supabase = supabase;
// userRoutes is now imported directly as a router, no factory call needed

// Function to clean up orphaned calls from previous server sessions
async function cleanupOrphanedCalls() {
    try {
        if (!DISABLE_CLEANUP_OPERATION_LOGS) {
            console.log('[Cleanup] Starting orphaned call cleanup...');
        }
        
        // Define time thresholds for different scenarios
        // - Calls older than 5 minutes in 'initiated' status are definitely stuck (webhook issues)
        // - Calls older than 10 minutes in 'ringing' status are likely stuck
        // - Calls older than 30 minutes in 'in-progress' status are likely stuck
        const initiatedThreshold = new Date(Date.now() - 5 * 60 * 1000).toISOString();
        const ringingThreshold = new Date(Date.now() - 10 * 60 * 1000).toISOString();
        const inProgressThreshold = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        
        if (!DISABLE_CLEANUP_OPERATION_LOGS) {
            console.log(`[Cleanup] Looking for stuck calls with different thresholds:`);
            console.log(`[Cleanup]   - 'initiated' calls older than ${initiatedThreshold}`);
            console.log(`[Cleanup]   - 'ringing' calls older than ${ringingThreshold}`);
            console.log(`[Cleanup]   - 'in-progress' calls older than ${inProgressThreshold}`);
        }
        
        // Find calls that are stuck in non-terminal states with different thresholds
        const { data: orphanedCalls, error: fetchError } = await supabase
            .from('calls')
            .select('call_sid, status, created_at, organization_id')
            .or(`and(status.eq.initiated,created_at.lt.${initiatedThreshold}),and(status.eq.ringing,created_at.lt.${ringingThreshold}),and(status.eq.in-progress,created_at.lt.${inProgressThreshold})`);
            
        if (fetchError) {
            console.error('[Cleanup] Error fetching orphaned calls:', fetchError);
            return;
        }
        
        if (!DISABLE_CLEANUP_OPERATION_LOGS) {
            console.log(`[Cleanup] Query completed. Found ${orphanedCalls?.length || 0} orphaned calls`);
        }
        
        if (!orphanedCalls || orphanedCalls.length === 0) {
            if (!DISABLE_CLEANUP_OPERATION_LOGS) {
                console.log('[Cleanup] No orphaned calls found.');
            }
            return;
        }
        
        if (!DISABLE_CLEANUP_OPERATION_LOGS) {
            console.log(`[Cleanup] Found ${orphanedCalls.length} orphaned calls to clean up:`);
            orphanedCalls.slice(0, 5).forEach(call => {
                console.log(`[Cleanup]   - ${call.call_sid} (${call.status}) created: ${call.created_at}`);
            });
            if (orphanedCalls.length > 5) {
                console.log(`[Cleanup]   ... and ${orphanedCalls.length - 5} more calls`);
            }
        }
        
        // Get unique call_sids to handle duplicates
        const uniqueCallSids = [...new Set(orphanedCalls.map(call => call.call_sid))];
        if (!DISABLE_CLEANUP_OPERATION_LOGS) {
            console.log(`[Cleanup] Processing ${uniqueCallSids.length} unique call SIDs (${orphanedCalls.length - uniqueCallSids.length} duplicates found)`);
            console.log(`[Cleanup] Updating ${uniqueCallSids.length} unique call SIDs to 'failed' status...`);
        }
        
        // Update orphaned calls to 'failed' status with ended_at timestamp
        // CRITICAL: Also reset transfer_status to prevent stale 'in-progress' transfer data
        // Use call_sid only to handle duplicates properly
        const { data: updateData, error: updateError } = await supabase
            .from('calls')
            .update({
                status: 'failed',
                ended_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                transfer_status: 'failed' // Reset stale transfer status
            })
            .in('call_sid', uniqueCallSids)
            .select('call_sid, status'); // Return updated records for verification
            
        if (updateError) {
            console.error('[Cleanup] Error updating orphaned calls:', updateError);
            return;
        }
        
        if (!DISABLE_CLEANUP_OPERATION_LOGS) {
            console.log(`[Cleanup] Successfully updated ${updateData?.length || 0} call records to 'failed' status`);
        }
        
        // Log summary by organization
        const orgSummary = orphanedCalls.reduce((acc, call) => {
            const orgId = call.organization_id || 'unknown';
            acc[orgId] = (acc[orgId] || 0) + 1;
            return acc;
        }, {});
        
        if (!DISABLE_CLEANUP_OPERATION_LOGS) {
            console.log('[Cleanup] Orphaned calls cleaned up by organization:', orgSummary);
            console.log(`[Cleanup] Successfully cleaned up ${uniqueCallSids.length} unique orphaned calls`);
        }
        
        // Also clean up any duplicate records for the same call_sid
        await cleanupDuplicateCallRecords();
        
    } catch (error) {
        console.error('[Cleanup] Unexpected error during orphaned call cleanup:', error);
    }
}

// Function to clean up duplicate call records
async function cleanupDuplicateCallRecords() {
    try {
        console.log('[Cleanup] Checking for duplicate call records...');
        
        // Find call_sids that have multiple records
        const { data: duplicates, error: duplicateError } = await supabase
            .rpc('find_duplicate_calls');
            
        if (duplicateError) {
            console.log('[Cleanup] No duplicate cleanup function available, skipping duplicate cleanup');
            return;
        }
        
        if (duplicates && duplicates.length > 0) {
            console.log(`[Cleanup] Found ${duplicates.length} call_sids with duplicate records`);
            
            for (const duplicate of duplicates) {
                // Keep the most recent record, delete older ones
                const { error: deleteError } = await supabase
                    .from('calls')
                    .delete()
                    .eq('call_sid', duplicate.call_sid)
                    .not('id', 'eq', duplicate.latest_id);
                    
                if (deleteError) {
                    console.error(`[Cleanup] Error deleting duplicate records for call ${duplicate.call_sid}:`, deleteError);
                }
            }
            
            console.log(`[Cleanup] Cleaned up duplicate records for ${duplicates.length} calls`);
        }
        
    } catch (error) {
        console.log('[Cleanup] Duplicate cleanup not available, continuing...');
    }
}

// Periodic cleanup function to run every 15 minutes during runtime
async function startPeriodicCleanup() {
    const CLEANUP_INTERVAL = 15 * 60 * 1000; // 15 minutes
    
    console.log('[Cleanup] Starting periodic orphaned call cleanup (every 15 minutes)');
    
    // Run cleanup immediately after a short delay to catch any existing stuck calls
    setTimeout(async () => {
        if (!DISABLE_CLEANUP_OPERATION_LOGS) {
            console.log('[Cleanup] Running immediate post-startup cleanup...');
        }
        await cleanupOrphanedCalls();
    }, 5000); // 5 second delay to let server fully start
    
    setInterval(async () => {
        if (!DISABLE_CLEANUP_OPERATION_LOGS) {
            console.log('[Cleanup] Running periodic orphaned call cleanup...');
        }
        await cleanupOrphanedCalls();
    }, CLEANUP_INTERVAL);
}

// Load and validate environment variables
const TWILIO_MASTER_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID;
const TWILIO_MASTER_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN;
const TWILIO_MASTER_API_KEY = process.env.TWILIO_MASTER_API_KEY; // Renamed
const TWILIO_MASTER_API_SECRET = process.env.TWILIO_MASTER_API_SECRET; // Renamed
const TWILIO_TWIML_APP_SID = process.env.TWILIO_TWIML_APP_SID; // Usage needs review for multi-tenancy
const TWILIO_PHONE_NUMBER = process.env.TWILIO_PHONE_NUMBER; // Usage needs review for multi-tenancy
const MAX_CONCURRENT_CALLS = parseInt(process.env.MAX_CONCURRENT_CALLS) || 5000;

// Validate Master Credentials explicitly
if (!TWILIO_MASTER_ACCOUNT_SID || !TWILIO_MASTER_AUTH_TOKEN) {
    console.error('FATAL: Missing required Master Twilio Account SID or Auth Token (TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN)');
    process.exit(1);
}
// Validate Master API Key/Secret if they are expected for master operations
if (!TWILIO_MASTER_API_KEY || !TWILIO_MASTER_API_SECRET) {
    console.warn('Warning: TWILIO_MASTER_API_KEY or TWILIO_MASTER_API_SECRET is missing. Master operations requiring these may fail.');
}

// These global operational variables need careful review for a multi-tenant setup.
// Their presence might still be checked if some fallback or global default is absolutely necessary,
// but primary operations should rely on per-organization settings.
if (!TWILIO_TWIML_APP_SID) {
    console.warn('Warning: Global TWILIO_TWIML_APP_SID is missing. Ensure TwiML apps are managed per organization.');
}
if (!TWILIO_PHONE_NUMBER) {
    console.warn('Warning: Global TWILIO_PHONE_NUMBER is missing. Ensure phone numbers are managed per organization or a valid global default is intended.');
}

// Log successful loading of credentials and configuration (without exposing sensitive data)
console.log('Twilio credentials and configuration loaded:', {
    masterAccountSid: TWILIO_MASTER_ACCOUNT_SID ? 'Present' : 'Missing',
    masterAuthToken: TWILIO_MASTER_AUTH_TOKEN ? 'Present' : 'Missing',
    masterApiKey: TWILIO_MASTER_API_KEY ? 'Present' : 'Missing',
    // apiSecret is sensitive, so just confirm presence of key
    // globalTwimlAppSid: TWILIO_TWIML_APP_SID ? 'Present' : 'Missing', // Review if this log is still relevant
    // globalPhoneNumber: TWILIO_PHONE_NUMBER ? 'Present' : 'Missing', // Review if this log is still relevant
    maxConcurrentCalls: MAX_CONCURRENT_CALLS
});

// Ultravox configuration
const ULTRAVOX_API_KEY = 'OTZvWZhW.4C1TFYhXa31DFOGBy9BQWf8pcIX6JZ4z';
const ULTRAVOX_API_URL = 'https://api.ultravox.ai/api/calls';



// Helper function to convert numbers to words
function numberToWords(num) {
    if (num === null || num === undefined) return 'not available';
    
    const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    const teens = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];

    if (num === 0) return 'zero';

    function convertGroup(n) {
        if (n === 0) return '';
        
        let result = '';
        
        // Handle hundreds
        if (n >= 100) {
            result += ones[Math.floor(n / 100)] + ' hundred';
            if (n % 100 !== 0) result += ' and ';
            n %= 100;
        }
        
        // Handle tens and ones
        if (n >= 20) {
            result += tens[Math.floor(n / 10)];
            if (n % 10 !== 0) result += '-' + ones[n % 10];
        } else if (n >= 10) {
            result += teens[n - 10];
        } else if (n > 0) {
            result += ones[n];
        }
        
        return result;
    }

    return convertGroup(num);
}

// Function to get the call details (including duration) from Twilio
// Needs organization_id to use the correct Twilio client
async function getCallDuration(organization_id, callSid) {
    if (!organization_id) {
        console.error('getCallDuration: organization_id is required.');
        throw new Error('organization_id is required to fetch call duration.');
    }
    if (!callSid) {
        console.error('getCallDuration: callSid is required.');
        throw new Error('callSid is required to fetch call duration.');
    }
    try {
        const client = await getTwilioClientForOrganization(organization_id);
        if (!client) {
            console.error(`getCallDuration: Could not get Twilio client for organization ${organization_id}`);
            throw new Error(`Failed to initialize Twilio client for organization ${organization_id}.`);
        }
        const call = await client.calls(callSid).fetch();
        return call.duration; // Duration is in seconds
    } catch (error) {
        console.error(`Error fetching call duration for CallSid ${callSid}, Org ${organization_id}:`, error.message);
        throw error; // Re-throw to be handled by caller
    }
}

// Function to fetch all leads from Supabase
async function getAllLeads() {
    const { data, error } = await supabase
        .from('leads')
        .select('*');
    
    if (error) throw new Error(`Failed to fetch leads: ${error.message}`);
    return data;
}

// Function to delay between calls
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// The global createTwilioClient used master credentials.
// It will be replaced by calls to getTwilioClientForOrganization(orgId) where needed.
// Or, if a master client is still needed for some operations:
function createMasterTwilioClient() {
    const accountSid = process.env.TWILIO_MASTER_ACCOUNT_SID?.trim(); // Updated
    const authToken = process.env.TWILIO_MASTER_AUTH_TOKEN?.trim(); // Updated
    if (!accountSid || !authToken) {
        console.error('FATAL: Master Twilio credentials (TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN) are not set in .env. Master client operations will fail.');
        // Depending on strictness, could throw new Error('Missing master Twilio credentials');
        return null; // Or a non-functional client that throws on use
    }
    return twilio(accountSid, authToken);
}
// const masterTwilioClient = createMasterTwilioClient(); // Initialize if needed globally

// Helper function to get organization_id for Twilio webhooks and other derived contexts
async function getOrganizationIdForWebhook(req, callSidFromPath = null) {
    const { CallSid: CallSidBody, To, From, ConferenceSid } = req.body; // Common Twilio webhook parameters
    const effectiveCallSid = callSidFromPath || CallSidBody;
    const { temp_id } = req.query; // Extract temp_id for race condition handling

    // Log entry into the function for easier debugging
    // console.log(`Webhook OrgID Lookup: Attempting to find organization_id for request to ${req.path}`, { effectiveCallSid, ConferenceSid, To, From });

    if (effectiveCallSid) {
        // Attempt 1: Lookup by CallSid in 'calls' table
        // This table should store active/recent calls and their associated organization_id
        try {
            const { data: callData, error: callError } = await supabaseServiceRole
                .from('calls') // Ensure this table name is correct
                .select('organization_id')
                .eq('call_sid', effectiveCallSid)
                .maybeSingle();

            if (callError) {
                console.error(`Webhook OrgID Lookup: Supabase error fetching call data for CallSid ${effectiveCallSid}:`, callError.message);
            } else if (callData && callData.organization_id) {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`Webhook OrgID Lookup: Found organization_id '${callData.organization_id}' via CallSid ${effectiveCallSid} in 'calls' table for path ${req.path}.`);
                }
                return callData.organization_id;
            }
        } catch (e) {
            console.error(`Webhook OrgID Lookup: Exception during 'calls' table lookup for CallSid ${effectiveCallSid}:`, e.message);
        }
        
        // RACE CONDITION FIX: Fallback to temp_id lookup if call not found by CallSid
        // This handles the case where webhook fires before call_sid is written to database
        if (temp_id) {
            try {
                const { data: tempCallData, error: tempError } = await supabaseServiceRole
                    .from('calls')
                    .select('organization_id')
                    .eq('temp_id', temp_id)
                    .maybeSingle();
                
                if (!tempError && tempCallData && tempCallData.organization_id) {
                    if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                        console.log(`Webhook OrgID Lookup: Found organization_id '${tempCallData.organization_id}' via temp_id ${temp_id} fallback for path ${req.path}.`);
                    }
                    return tempCallData.organization_id;
                }
            } catch (e) {
                console.error(`Webhook OrgID Lookup: Exception during temp_id fallback lookup for ${temp_id}:`, e.message);
            }
        }

        // Fallback: Check callTracker (might have lead.organization_id or call.organization_id)
        const trackedCall = callTracker.activeCalls.get(effectiveCallSid);
        if (trackedCall) {
            if (trackedCall.organization_id) {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`Webhook OrgID Lookup: Found organization_id '${trackedCall.organization_id}' via trackedCall.organization_id for CallSid ${effectiveCallSid} for path ${req.path}.`);
                }
                return trackedCall.organization_id;
            }
            if (trackedCall.lead && trackedCall.lead.organization_id) {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`Webhook OrgID Lookup: Found organization_id '${trackedCall.lead.organization_id}' via trackedCall.lead.organization_id for CallSid ${effectiveCallSid} for path ${req.path}.`);
                }
                return trackedCall.lead.organization_id;
            }
        }
    }

    if (ConferenceSid) {
        // Attempt 1.5: Lookup by ConferenceSid. This might involve a join or a specific table.
        // Assuming 'conference_participants' links ConferenceSid to a CallSid, which then links to an organization_id.
        try {
            const { data: confCallData, error: confCallError } = await supabaseServiceRole
                .from('conference_participants') // Ensure this table and linkage are correct
                .select('call_sid, organization_id') // Prefer direct organization_id if available
                .eq('conference_sid', ConferenceSid)
                .limit(1) // Get one participant to find the org
                .maybeSingle();

            if (confCallError) {
                console.error(`Webhook OrgID Lookup: Supabase error fetching participant data for ConferenceSid ${ConferenceSid}:`, confCallError.message);
            } else if (confCallData) {
                if (confCallData.organization_id) {
                    if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                        console.log(`Webhook OrgID Lookup: Found organization_id '${confCallData.organization_id}' directly via ConferenceSid ${ConferenceSid} in 'conference_participants' for path ${req.path}.`);
                    }
                    return confCallData.organization_id;
                }
                if (confCallData.call_sid) {
                    // Now lookup org_id using this call_sid from the 'calls' table
                    const { data: callDataFromConf, error: callErrFromConf } = await supabaseServiceRole
                        .from('calls')
                        .select('organization_id')
                        .eq('call_sid', confCallData.call_sid)
                        .maybeSingle();
                    if (callErrFromConf) {
                         console.error(`Webhook OrgID Lookup: Supabase error fetching call data for CallSid ${confCallData.call_sid} (from ConferenceSid ${ConferenceSid}):`, callErrFromConf.message);
                    } else if (callDataFromConf && callDataFromConf.organization_id) {
                        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                            console.log(`Webhook OrgID Lookup: Found organization_id '${callDataFromConf.organization_id}' via ConferenceSid ${ConferenceSid} -> CallSid ${confCallData.call_sid} for path ${req.path}.`);
                        }
                        return callDataFromConf.organization_id;
                    }
                }
            }
        } catch (e) {
            console.error(`Webhook OrgID Lookup: Exception during 'conference_participants' lookup for ConferenceSid ${ConferenceSid}:`, e.message);
        }
    }

    // Attempt 2: Lookup by 'To' number (DID) in 'phone_numbers' table for inbound calls
    if (To) {
        const normalizedTo = To.startsWith('+') ? To : `+${To}`; // Ensure E.164 format
        try {
            const { data: didData, error: didError } = await supabaseServiceRole
                .from('phone_numbers') // Ensure this table name is correct
                .select('organization_id')
                .eq('phone_number', normalizedTo)
                .maybeSingle();

            if (didError) {
                console.error(`Webhook OrgID Lookup: Supabase error fetching DID data for 'To' number ${normalizedTo}:`, didError.message);
            } else if (didData && didData.organization_id) {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`Webhook OrgID Lookup: Found organization_id '${didData.organization_id}' via 'To' number ${normalizedTo} for path ${req.path}.`);
                }
                return didData.organization_id;
            }
        } catch (e) {
            console.error(`Webhook OrgID Lookup: Exception during 'phone_numbers' lookup for 'To' number ${normalizedTo}:`, e.message);
        }
    }
    
    // Attempt 3: Lookup by 'From' number (less common for primary identification but can be a fallback)
    if (From) {
         const normalizedFrom = From.startsWith('+') ? From : `+${From}`; // Ensure E.164 format
         try {
            const { data: fromData, error: fromError } = await supabaseServiceRole
                .from('phone_numbers')
                .select('organization_id')
                .eq('phone_number', normalizedFrom)
                .maybeSingle();

            if (fromError) {
                console.error(`Webhook OrgID Lookup: Supabase error fetching DID data for 'From' number ${normalizedFrom}:`, fromError.message);
            } else if (fromData && fromData.organization_id) {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`Webhook OrgID Lookup: Found organization_id '${fromData.organization_id}' via 'From' number ${normalizedFrom} for path ${req.path}.`);
                }
                return fromData.organization_id;
            }
        } catch (e) {
            console.error(`Webhook OrgID Lookup: Exception during 'phone_numbers' lookup for 'From' number ${normalizedFrom}:`, e.message);
        }
    }

    if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
        console.warn(`Webhook OrgID Lookup: Could not determine organization_id for webhook: ${req.method} ${req.path}`, { effectiveCallSid, ConferenceSid, To, From });
    }
    return null; // Or throw an error if org_id is strictly required and lookup fails
}

// Import autodialer routes
import autodialerRoutes from './src/domains/campaigns/routes/autodialer-routes.js';
import campaignRoutes from './src/domains/campaigns/routes/campaign-routes.js';
import campaignIntakeRoutes from './src/domains/campaigns/routes/campaign-intake-routes.js';
import agentIntakeRoutes from './src/domains/agents/routes/agent-intake-routes.js';
import intakeSummaryRoutes from './src/domains/agents/routes/intake-summary-routes.js';
import aiAgentsRouter from './src/domains/agents/services/ai-agents.js';
import promptAnalysisRoutes from './src/domains/agents/routes/prompt-analysis-routes.js';
import voiceRoutes from './src/routes/voice-routes.js';
import extensionRoutes from './src/routes/extension-routes.js';
import aiSchedulerRouter from './src/domains/telephony/routes/ai-scheduler-routes.js';
import calendarIntegrationRouter from './src/domains/telephony/routes/calendar-integration-routes.js';
import appointmentRoutes from './src/domains/telephony/routes/appointment-routes.js';
import documentCollectionRouter from './src/domains/document-collection/routes/document-request-routes.js';
import organizationPromptsRouter from './src/domains/organizations/routes/organization-prompts.js';

// Import chat routes and WebSocket handler
import chatRoutes from './chatbot/routes/chat-routes.js';
import modularChatRoutes from './chatbot/routes/modular-chat-routes.js';
import chatWebSocketHandler from './chatbot/websocket-handlers/chat-handler.js';
import { authenticateChatbotToken } from './src/shared/middleware/chatbot-auth.js';
import { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';

// Master Admin Routes
app.use('/api/v1/master/prompts', authenticateToken, masterAdminPromptsRouter);

// Master Admin Live Stats Routes
import liveStatsRoutes from './src/domains/master-admin/routes/live-stats-routes.js';
app.use('/api/v1/master-admin', authenticateToken, liveStatsRoutes);

// Master Admin Load Test Routes
import loadTestRoutes from './src/domains/master-admin/routes/load-test-routes.js';
app.use('/api/v1/master-admin/load-test', loadTestRoutes);

// Master Admin CPS Management Routes
import cpsManagementRoutes from './src/domains/master-admin/routes/cps-management-routes.js';
app.use('/api/v1/master-admin/cps', authenticateToken, cpsManagementRoutes);

// Master Admin System Metrics Routes
import systemMetricsRoutes from './src/domains/master-admin/routes/system-metrics-routes.js';
app.use('/api/v1/admin', authenticateToken, systemMetricsRoutes);

// Ensure autodialer starts inactive
await autodialer.StopAllOrgs(); // Call the new method to ensure all autodialers are off by default

// Remove the old mass-call endpoint and replace with new autodialer routes
app.use('/api/v1/autodialer', authenticateToken, requireTermsAcceptance, autodialerRoutes); // Autodialer with T&C enforcement
app.use('/api/v1/campaigns', authenticateToken, requireTermsAcceptance, campaignRoutes); // Campaign management routes with T&C enforcement
app.use('/api/v1/campaigns', authenticateToken, campaignTransfersRoutes); // Campaign transfer history routes
app.use('/api/v1/campaign-intake', campaignIntakeRoutes); // AI Campaign Intake Chatbot
app.use('/api/v1/agents/intake', agentIntakeRoutes); // AI Agent Intake Chatbot (Receptionist & Custom Agents)
app.use('/api/v1/admin/intake-summary', authenticateToken, intakeSummaryRoutes); // AI Consultation Summary for Prompt Engineers
app.use('/api/v1/agents', authenticateToken, promptAnalysisRoutes); // Prompt conflict analysis for agents
app.use('/api/v1/ai-agents', aiAgentsRouter); // No auth middleware - /incoming endpoint is a Twilio webhook
app.use('/api/v1', voiceRoutes); // Voice library routes
app.use('/api/v1/extensions', authenticateToken, extensionRoutes); // Softphone extension routes
app.use('/api/v1/ai-scheduler', aiSchedulerRouter);
app.use('/api/v1/calendar-integration', calendarIntegrationRouter);
app.use('/api/v1/appointments', appointmentRoutes); // Unified appointments system (inbound + outbound + manual)
app.use('/api/v1/document-collection', documentCollectionRouter);
app.use('/api/v1/salesforce/tools', salesforceToolRoutes); // Salesforce Ultravox tool endpoints (no auth - called by Ultravox)
app.use('/api/v1/utilities/tools', utilityToolRoutes); // Utility Ultravox tool endpoints (no auth - called by Ultravox)

// User management routes (must be before more general /api/v1 routes)
app.use('/api/v1/users', authenticateToken, (req, res, next) => {
  // Optional: Add logging here if needed, but authenticateToken already logs.
  next();
}, userRoutes);

// User profile routes
app.use('/api/v1/user', authenticateToken, userProfileRoutes);

app.use('/api/v1/organizations', authenticateToken, organizationRoutes);

// Organization Approval Management Routes
import organizationApprovalRoutes from './src/domains/organizations/routes/organization-approval-routes.js';
app.use('/api/v1/admin/organizations/approvals', authenticateToken, organizationApprovalRoutes);

// Business Intelligence Management Routes
import businessIntelligenceRoutes from './src/domains/organizations/routes/business-intelligence-routes.js';
app.use('/api/v1/organizations/business-intelligence', authenticateToken, businessIntelligenceRoutes);

// Organization Prompts Management Routes
app.use('/api/v1/organization-prompts', authenticateToken, organizationPromptsRouter);

// RBAC Management Routes
app.use('/api/v1/roles', authenticateToken, roleRoutes);
app.use('/api/v1/permissions', authenticateToken, permissionRoutes);
app.use('/api/v1/role-templates', authenticateToken, roleTemplateRoutes);
app.use('/api/v1/industry-templates', authenticateToken, industryTemplateRoutes);
app.use('/api/v1/organizations', authenticateToken, organizationAdminRoutes);

// Organization Industry Admin Routes
app.use('/api/v1/admin/organizations', authenticateToken, organizationIndustryAdminRoutes);

// Developer Tools Routes (for development organizations only)
app.use('/api/v1/dev', authenticateToken, developerRoutes);

// Support Chat Routes
app.use('/api/v1/support', authenticateToken, supportRoutes);
app.use('/api/v1/support/phone-support', phoneSupportRoutes);
app.use('/api/v1/staff-notifications', staffNotificationRoutes);

// AI Employees (Workforce Management)
app.use('/api/v1/employees', employeeRoutes);

// Authentication Test Endpoint for Debugging
app.get('/api/v1/test/auth', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    console.log('[TEST-AUTH] Authorization Header:', authHeader);
    
    const token = authHeader && authHeader.split(' ')[1];
    console.log('[TEST-AUTH] Extracted Token:', token ? `${token.substring(0, 20)}...` : 'None');
    
    if (!token) {
      return res.json({ status: 'no_token', message: 'No token provided' });
    }
    
    // Test Supabase token validation
    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
    
    if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
      return res.json({ status: 'config_error', message: 'Supabase not configured' });
    }
    
    const { createClient } = require('@supabase/supabase-js');
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    
    const { data, error } = await supabase.auth.getUser(token);
    console.log('[TEST-AUTH] Supabase validation result:', { 
      hasUser: !!data?.user, 
      error: error?.message,
      userId: data?.user?.id 
    });
    
    if (error) {
      return res.json({ 
        status: 'validation_error', 
        message: error.message,
        code: error.code,
        status_code: error.status 
      });
    }
    
    if (data?.user) {
      // Try to get system role
      const { data: userProfile, error: dbError } = await supabase
        .from('users')
        .select('system_role')
        .eq('id', data.user.id)
        .single();
        
      return res.json({
        status: 'success',
        user_id: data.user.id,
        email: data.user.email,
        system_role: userProfile?.system_role || 'unknown',
        db_error: dbError?.message || null
      });
    }
    
    return res.json({ status: 'no_user', message: 'Token valid but no user data' });
    
  } catch (error) {
    console.error('[TEST-AUTH] Exception:', error);
    return res.json({ 
      status: 'exception', 
      message: error.message,
      stack: error.stack 
    });
  }
});

// Master Admin Domain Routes
app.use('/api/v1/admin/system', authenticateToken, adminSystemRouter);
app.use('/api/v1/admin/master-organizations', authenticateToken, adminOrganizationsRouter);
app.use('/api/v1/admin/billing', authenticateToken, adminBillingRouter);
app.use('/api/v1/admin/analytics', authenticateToken, adminAnalyticsRouter);
app.use('/api/v1/admin/audit', authenticateToken, adminAuditRouter);
app.use('/api/v1/admin/campaigns', authenticateToken, adminCampaignsRouter);
app.use('/api/v1/admin/receptionists', authenticateToken, adminReceptionistsRouter);
app.use('/api/v1/admin/users', authenticateToken, adminUsersRouter);
app.use('/api/v1/admin/users', authenticateToken, userRolesRouter);
app.use('/api/v1/admin/transfer-event-logs', authenticateToken, transferEventLogsRouter);
app.use('/api/v1/admin/receptionist-workflow', authenticateToken, receptionistWorkflowRoutes);
app.use('/api/v1/admin/tools', authenticateToken, toolsRouter);
app.use('/api/v1/admin/dids', authenticateToken, didManagementRouter);
app.use('/api/v1/admin/prompt-engineer-shifts', authenticateToken, promptEngineerShiftsRouter);
app.use('/api/v1/admin/prompt-engineer-workspace', promptEngineerWorkspaceRouter);
app.use('/api/v1/admin/call-transfer-metrics', callTransferMetricsRouter);
app.use('/api/v1/campaign-agents', authenticateToken, campaignAgentsRouter);
app.use('/api/v1/salesforce/admin', authenticateToken, salesforceAdminRoutes); // Salesforce admin management routes
app.use('/api/v1/salesforce', salesforceIntakeRoutes); // Salesforce intake webhook (no auth - called by Ultravox)
app.use('/api/v1/integrations/vicidial', authenticateToken, vicidialRoutes); // Vicidial integration routes
app.use('/api/v1/integrations/gohighlevel', authenticateToken, gohighlevelRoutes); // GoHighLevel integration routes
app.use('/api/v1/email-intake', authenticateToken, emailIntakeRoutes); // Email intake configuration routes
app.use('/api/v1/email-intake/tools', emailIntakeToolRoutes); // Email intake tool webhook (Ultravox - no auth)
app.use('/api/v1/sales-agent/tools', salesAgentToolRoutes); // Sales agent tool webhooks (Ultravox - no auth for tool calls)
app.use('/api/v1/sales-agent', authenticateToken, salesAgentAdminRoutes); // Sales agent admin routes (with auth - internal staff only)

// Add reporting routes
app.use('/api/v1/master/reporting', authenticateToken, reportingRouter); // Master Admin reporting
app.use('/api/v1/reporting', authenticateToken, reportingRouter); // Organization-level reporting

// Add transcript analytics routes
app.use('/api/v1/analytics/transcripts', authenticateToken, transcriptRoutes);

// Add daily activity analytics routes
app.use('/api/v1/analytics/daily-activity', authenticateToken, dailyActivityRoutes);

// Add recent activity analytics routes
app.use('/api/v1/analytics/recent-activity', authenticateToken, recentActivityRoutes);

// Add DID management routes
app.use('/api/v1/dids', didRoutes);

// Add unified billing management routes (includes usage-based billing)
app.use('/api/v1/billing', billingRoutes);

// Add enterprise billing routes for per-minute billing
app.use('/api/v1/billing/enterprise', enterpriseBillingRoutes);

// Add subscription management routes
app.use('/api/v1/subscriptions', authenticateToken, subscriptionRoutes);

// Add Stripe payment routes
app.use('/api/v1/payments', paymentRoutes);

// Add promotional code routes (public validation + admin management)
app.use('/api/v1/promotional-codes', promotionalCodeRoutes);

// Add metering routes for call tracking and verification
app.use('/api/v1/metering', meteringRoutes);

// Add notification management routes
app.use('/api/v1/notifications', authenticateToken, notificationRoutes);

// Add notification preferences routes (user settings for SMS/email delivery)
app.use('/api/v1/notifications/preferences', authenticateToken, notificationPreferencesRoutes);

// Add organization notification settings routes (admin panel alert configuration)
app.use('/api/v1/notifications/organization-settings', authenticateToken, organizationNotificationSettingsRoutes);

// Add broadcast message routes (Master Admin only)
app.use('/api/v1/admin/broadcast', authenticateToken, broadcastRoutes);

// Add texting conversation management routes
app.use('/api/v1/texting', authenticateToken, requireTermsAcceptance, conversationRoutes); // Texting with T&C enforcement

// Add A2P registration wizard routes
app.use('/api/v1/texting/a2p', authenticateToken, a2pRoutes);

// Add drip campaign routes
app.use('/api/v1/texting/drip-campaigns', authenticateToken, dripCampaignRoutes);

// Add scheduled SMS campaign routes
app.use('/api/v1/texting/scheduled-campaigns', authenticateToken, scheduledCampaignRoutes);
app.use('/api/v1/texting/dispatch', dispatchRoutes);

// Add SMS analytics routes
app.use('/api/v1/texting', authenticateToken, smsAnalyticsRoutes);

// Remove duplicate payment route (keeping the one above)


// Public authentication routes (no auth required)
app.use('/api/v1/auth', authModule.routes);

// Legal documents routes (partially public for fetching docs, auth required for acceptance)
app.use('/api/v1/legal', authenticateToken, legalRoutes);

// Onboarding routes (requires authentication)
app.use('/api/v1/onboarding', authenticateToken, onboardingRoutes);
// Add chat routes with /api/v1 prefix (using chatbot-specific auth middleware)
app.use('/api/v1/chat', authenticateChatbotToken, chatRoutes);

// Add modular chat routes for different chatbot types (escalation, etc.)
app.use('/api/v1/modular-chat', modularChatRoutes);

// Debug endpoint to test modular chat route registration
app.post('/api/v1/modular-chat/debug-test', (req, res) => {
    console.log('[DEBUG] Modular chat debug endpoint hit');
    res.json({ success: true, message: 'Modular chat routes are working' });
});

// Add receptionist webhook routes (no auth required - uses signature verification)
app.use('/api/v1/receptionist/webhooks', receptionistWebhookRoutes);

// Add warm transfer webhook routes (no auth required - callbacks from Twilio)
app.use('/api/v1/webhooks/warm-transfer', warmTransferWebhookRoutes);

// Add Ultravox webhook routes for call completion tracking (no auth - uses signature verification)
app.use('/api/v1/ultravox/webhooks', ultravoxWebhookRoutes);

// Add Twilio SMS webhook routes (no auth - uses signature verification)
app.use('/webhooks/twilio/sms', inboundSmsWebhook);
app.use('/webhooks/twilio/sms/status', smsStatusWebhook);

// Add Telnyx SMS webhook routes (no auth - uses signature verification)
app.use('/webhooks/telnyx/sms', telnyxWebhookRoutes);

// Add orchestration SMS webhook (no auth - uses signature verification)
app.use('/api/v1/orchestration/webhooks/sms', orchestrationSmsWebhook);

// Add orchestration API routes (requires authentication)
app.use('/api/v1/orchestration/memory', authenticateToken, orchestrationMemoryRoutes);
app.use('/api/v1/orchestration/escalation', authenticateToken, orchestrationEscalationRoutes);
app.use('/api/v1/orchestration/agents', authenticateToken, orchestrationAgentRoutes);

// Add receptionist management routes (requires authentication)
app.use('/api/v1/telephony/receptionists', authenticateToken, receptionistRoutes);

// Add voicemail management routes (requires authentication)
app.use('/api/v1/voicemails', authenticateToken, voicemailRoutes);

// Add voicemail TwiML routes (no auth required - uses organization-scoped signature verification)
app.use('/api/v1/twiml/voicemail', voicemailTwiMLRoutes);

// Add time-based routing management routes (requires authentication)
app.use('/api/v1/time-based-routing', authenticateToken, timeBasedRoutingRoutes);

// Add call recording management routes (requires authentication)
app.use('/api/v1/telephony/recordings', callRecordingRoutes);

// Add call history management routes (requires authentication)
app.use('/api/v1/telephony/call-history', callHistoryRoutes);

// Add transfer recording routes (webhook endpoint - no auth, plus authenticated getter)
app.use('/api/v1/telephony', transferRecordingRoutes);

// Add phone book management routes (requires authentication)
app.use('/api/v1/telephony', authenticateToken, phoneBookRoutes);

// Add prompt preview routes (requires authentication)
app.use('/api/v1/prompts', authenticateToken, promptPreviewRoutes);

// Add VIP numbers management routes (requires authentication)
app.use('/api/v1/telephony/vip-numbers', authenticateToken, vipNumbersRoutes);

// Add Zoom integration management routes (requires authentication)
app.use('/api/v1/organizations', authenticateToken, zoomRoutes);

// Client Success Portal Routes
app.use('/api/v1/portal', authenticateToken, requireTermsAcceptance, portalLeadRoutes); // Portal with T&C enforcement
app.use('/api/v1/portal', authenticateToken, requireTermsAcceptance, portalSmsRoutes);
app.use('/api/v1/portal', authenticateToken, requireTermsAcceptance, portalTaskRoutes);
app.use('/api/v1/portal', authenticateToken, requireTermsAcceptance, portalTemplateRoutes);
app.use('/api/v1/portal/analytics', authenticateToken, portalAnalyticsRoutes);
app.use('/api/v1/portal/crm', authenticateToken, portalCRMRoutes);

// Background Job Scheduler API endpoints (replaces TwilioSyncService)
app.get('/api/v1/background-jobs/status', authenticateToken, (req, res) => {
    try {
        const scheduler = global.backgroundJobScheduler;
        if (!scheduler) {
            // Fallback to legacy TwilioSyncService
            const legacySyncService = global.twilioSyncService;
            if (legacySyncService) {
                return res.json({
                    success: true,
                    mode: 'legacy',
                    status: legacySyncService.getStatus()
                });
            }
            return res.status(503).json({
                error: 'BackgroundJobScheduler not initialized',
                status: 'unavailable'
            });
        }
        
        const health = scheduler.getHealth();
        const stats = scheduler.getStats();
        res.json({
            success: true,
            mode: 'worker-queue',
            health: health,
            stats: stats,
            message: health.isRunning ? 'Worker queue is running' : 'Worker queue is stopped'
        });
    } catch (error) {
        console.error('Error getting BackgroundJobScheduler status:', error);
        res.status(500).json({
            error: 'Failed to get worker queue status',
            details: error.message
        });
    }
});

app.get('/api/v1/background-jobs/health', (req, res) => {
    try {
        const scheduler = global.backgroundJobScheduler;
        if (!scheduler) {
            return res.status(503).json({ status: 'unavailable' });
        }
        
        const health = scheduler.getHealth();
        res.status(health.status === 'healthy' ? 200 : 503).json(health);
    } catch (error) {
        res.status(500).json({ status: 'error', error: error.message });
    }
});

// Legacy endpoint for backward compatibility
app.get('/api/v1/twilio-sync/status', authenticateToken, (req, res) => {
    try {
        const scheduler = global.backgroundJobScheduler;
        if (scheduler) {
            const stats = scheduler.getStats();
            return res.json({
                success: true,
                status: {
                    isRunning: scheduler.isRunning,
                    lastSyncTime: stats.workers?.twilioSync?.lastSyncTime || null,
                    syncCount: stats.workers?.twilioSync?.syncCount || 0,
                    errorCount: stats.workers?.twilioSync?.errorCount || 0
                },
                message: 'Using new BackgroundJobScheduler'
            });
        }
        
        const syncService = global.twilioSyncService;
        if (!syncService) {
            return res.status(503).json({
                error: 'TwilioSyncService not initialized',
                status: 'unavailable'
            });
        }
        
        const status = syncService.getStatus();
        res.json({
            success: true,
            status: status,
            message: status.isRunning ? 'Service is running' : 'Service is stopped'
        });
    } catch (error) {
        console.error('Error getting TwilioSyncService status:', error);
        res.status(500).json({
            error: 'Failed to get sync service status',
            details: error.message
        });
    }
});

app.post('/api/v1/twilio-sync/force-sync', authenticateToken, async (req, res) => {
    try {
        const scheduler = global.backgroundJobScheduler;
        if (scheduler && scheduler.workers?.twilioSync) {
            console.log('[API] Manual sync requested by user (via BackgroundJobScheduler)');
            const result = await scheduler.workers.twilioSync.performSync();
            return res.json({
                success: result.success,
                message: result.success ? 'Manual sync completed successfully' : 'Sync failed',
                result
            });
        }
        
        const syncService = global.twilioSyncService;
        if (!syncService) {
            return res.status(503).json({
                error: 'TwilioSyncService not initialized',
                status: 'unavailable'
            });
        }
        
        console.log('[API] Manual sync requested by user');
        await syncService.forcSync();
        
        res.json({
            success: true,
            message: 'Manual sync completed successfully'
        });
    } catch (error) {
        console.error('Error during manual sync:', error);
        res.status(500).json({
            error: 'Failed to perform manual sync',
            details: error.message
        });
    }
});

// Add area code routes (more general /api/v1 route, so comes after specific ones)
app.use('/api/v1', areaCodeRoutes);

// Update the make-call endpoint to use the new autodialer system
app.post('/api/v1/make-call', authenticateToken, async (req, res) => {
    try {
        // organization_id is now from middleware
        const organization_id = req.organization_id;
        const { phoneNumber, leadData, manualDial, transfer_mode, transfer_number } = req.body;

        if (!phoneNumber) {
            return res.status(400).json({ error: 'Phone number is required.' });
        }
        if (!organization_id) {
            // This should be caught by middleware, but as a safeguard:
            return res.status(400).json({ error: 'Organization ID is required and was not found (X-Organization-ID header).' });
        }

        // Format phone number
        const formatted_number = phoneNumber.replace(/\D/g, '');
        const digits = formatted_number.length === 11 && formatted_number.startsWith('1')
            ? formatted_number.substring(1)
            : formatted_number.slice(-10);

        console.log('Checking do not call status before making call:', {
            phoneNumber,
            formatted: digits,
            timestamp: new Date().toISOString()
        });

        // Check DNC list
        const { data: doNotCallEntry, error: doNotCallError } = await supabase
            .from('do_not_call')
            .select('*')
            .eq('formatted_number', digits)
            .maybeSingle();

        if (doNotCallError) {
            console.error('Error checking do not call list:', {
                error: doNotCallError.message,
                timestamp: new Date().toISOString()
            });
            // Proceed despite error
        } else if (doNotCallEntry) {
            console.log('Number is in do not call list - rejecting call', {
                phoneNumber,
                reason: doNotCallEntry.reason,
                timestamp: new Date().toISOString()
            });
            return res.status(403).json({
                error: 'Number is in do not call list',
                reason: doNotCallEntry.reason,
                entry: doNotCallEntry
            });
        }

        if (manualDial) {
            console.log('Manual AI dial request received');
            
            // Log transfer settings from API request
            console.log('Transfer settings in API request:', {
                transfer_mode: transfer_mode || 'not provided',
                transfer_number: transfer_number || 'not provided',
                hasTransferMode: !!transfer_mode,
                hasTransferNumber: !!transfer_number,
                timestamp: new Date().toISOString()
            });

            // Prepare lead object (do NOT save to DB)
            const lead = {
                phone_number: phoneNumber,
                ...leadData,
                status: 'manual'
            };

            try {
                // --- Select AI Agent for Manual Dial ---
                // --- Select Organization Prompt for Manual Dial ---
                const promptName = 'MANUAL_DIALER_PROMPT';
                const agentType = 'MANUAL_DIALER_AGENT';
                let selectedPrompt = null;

                // 1. Try to find a prompt specific to this organization
                const { data: orgPrompt, error: orgPromptError } = await supabase
                    .from('organization_prompts')
                    .select('*')
                    .eq('organization_id', organization_id)
                    .eq('prompt_name', promptName)
                    .eq('agent_type', agentType)
                    .maybeSingle();

                if (orgPromptError) {
                    console.error(`Error fetching organization-specific manual dial prompt for org ${organization_id}:`, orgPromptError);
                }
                if (orgPrompt) {
                    selectedPrompt = orgPrompt;
                    console.log(`Using organization-specific manual dial prompt (prompt_name: ${promptName}, agent_type: ${agentType}) for org ${organization_id}`);
                } else {
                    // 2. If no org-specific prompt, try to find a system-level (null organization_id) prompt
                    const { data: systemPrompt, error: systemPromptError } = await supabase
                        .from('organization_prompts')
                        .select('*')
                        .is('organization_id', null)
                        .eq('prompt_name', promptName)
                        .eq('agent_type', agentType)
                        .maybeSingle();

                    if (systemPromptError) {
                        console.error(`Error fetching system-level manual dial prompt (prompt_name: ${promptName}, agent_type: ${agentType}):`, systemPromptError);
                    }
                    if (systemPrompt) {
                        selectedPrompt = systemPrompt;
                        console.log(`Using system-level manual dial prompt (prompt_name: ${promptName}, agent_type: ${agentType}) for org ${organization_id}`);
                    }
                }

                if (!selectedPrompt) {
                    console.error(`No suitable prompt with prompt_name '${promptName}' and agent_type '${agentType}' found for organization ${organization_id} or system-wide. Cannot initiate AI call.`);
                    return res.status(500).json({ error: `No prompt configured for manual dialing (prompt_name: ${promptName}, agent_type: ${agentType}).` });
                }
                // --- End Select Organization Prompt ---

                // 1. Store call details for later Ultravox creation (only if human detected)
                const callDetails = {
                    call_type: 'manual',
                    lead: lead, // Pass the prepared lead object
                    prompt_content: selectedPrompt.prompt_content, // Pass the prompt content to the call session
                    organization_id: organization_id, // Pass call's organization_id for context
                    transfer_mode: transfer_mode || 'softphone', // Include transfer settings
                    transfer_number: transfer_number || null
                    // caller_id: null // Not needed for outbound, Ultravox handles this with Twilio medium
                };

                // Check if AMD should be skipped
                const skipAMD = process.env.SKIP_AMD === 'true';
                console.log(`SKIP_AMD environment variable: ${process.env.SKIP_AMD}, skipAMD boolean: ${skipAMD}`);
                
                let twiml;
                let ultravoxCallId = null;
                
                if (skipAMD) {
                    console.log('SKIP_AMD is enabled - bypassing AMD and creating Ultravox call immediately');
                    
                    // Create Ultravox call immediately
                    try {
                        // Include organization_id in callDetails
                        callDetails.organization_id = organization_id;
                        const ultravoxResponse = await createUltravoxCall(callDetails);
                        ultravoxCallId = ultravoxResponse.callId;
                        const ultravoxJoinUrl = ultravoxResponse.joinUrl;
                        
                        console.log(`Ultravox call created (AMD skipped): ${ultravoxCallId}`);
                        console.log(`Using Ultravox joinUrl: ${ultravoxJoinUrl}`);
                        
                        // Generate TwiML that connects directly to Ultravox
                        const twilioVoiceResponse = new twilio.twiml.VoiceResponse();
                        const connect = twilioVoiceResponse.connect({
                            action: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/connect-action`
                        });
                        connect.stream({
                            url: ultravoxJoinUrl,
                            track: 'inbound_track',
                            statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/stream-status`,
                            statusCallbackMethod: 'POST'
                        });
                        
                        twiml = twilioVoiceResponse.toString();
                    } catch (ultravoxError) {
                        console.error('Error creating Ultravox call (AMD skipped):', ultravoxError);
                        return res.status(500).json({ error: 'Failed to create Ultravox call' });
                    }
                } else {
                    // 2. Generate TwiML that redirects to AMD result handler
                    // Store call details in database temporarily to avoid URL size limits
                    // Let database auto-generate UUID for proper data type compatibility
                    const { data: tempRecord, error: insertError } = await supabase
                        .from('temp_call_details')
                        .insert({
                            call_details: callDetails,
                            organization_id: organization_id,
                            created_at: new Date().toISOString(),
                            expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() // Expires in 10 minutes
                        })
                        .select('id')
                        .single();
                    
                    if (insertError || !tempRecord) {
                        console.error('Error storing temporary call details:', insertError);
                        return res.status(500).json({ error: 'Failed to store call details for AMD processing' });
                    }
                    
                    const callDetailsId = tempRecord.id;
                    console.log(`Stored call details with UUID: ${callDetailsId} for AMD processing`);

                    const twilioVoiceResponse = new twilio.twiml.VoiceResponse();
                    twilioVoiceResponse.redirect({
                        method: 'POST'
                    }, `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/amd-result?callDetailsId=${callDetailsId}&organizationId=${organization_id}`);
                    
                    twiml = twilioVoiceResponse.toString();
                }

                // 3. Get matching DID for the organization
                let fromNumber = null;
                try {
                    // The third argument to getMatchingDID is suppressLogs, defaulting to false.
                    fromNumber = await getMatchingDID(phoneNumber, organization_id);
                    
                    if (fromNumber) {
                        console.log(`Using matching DID for manual call: ${fromNumber} for org ${organization_id} to ${phoneNumber}`);
                        // The verifyTwilioDIDOwnership check is now part of getMatchingDID, so no need for the IIFE here.
                    } else {
                        console.warn(`No specific DID found by getMatchingDID for manual call to ${phoneNumber} for org ${organization_id}. An outbound call might fail or use a generic Twilio number if not handled.`);
                        // If no org-specific DID is found, explicitly prevent the call.
                        return res.status(400).json({ error: `Could not determine a valid Caller ID for organization ${organization_id} to call ${phoneNumber}.` });
                    }
                } catch (didError) {
                    console.error(`Error fetching matching DID for manual call, org ${organization_id}:`, didError.message);
                    return res.status(500).json({ error: 'Failed to determine Caller ID due to an internal error.' });
                }

                // 4. Create temp call details BEFORE Twilio call (race condition fix)
                const tempCallDetails = {
                    organization_id: organization_id,
                    ultravox_call_id: ultravoxCallId,
                    from_did: fromNumber,
                    to_number: phoneNumber,
                    transfer_mode: transfer_mode || 'softphone',
                    transfer_number: transfer_number || null,
                    expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes
                };
                
                const { data: tempRecord, error: tempError } = await supabase
                    .from('temp_call_details')
                    .insert(tempCallDetails)
                    .select('id')
                    .single();
                
                if (tempError) {
                    console.error('Error creating temp call details:', tempError);
                    return res.status(500).json({ error: 'Failed to prepare call details' });
                }
                
                console.log(`Temp call details created with id ${tempRecord.id} for manual dial`);
                
                // 5. Initiate Twilio call with TwiML using org-specific client
                const orgTwilioClient = await getTwilioClientForOrganization(organization_id);
                
                console.log('Initiating call with parameters:', {
                    to: phoneNumber,
                    from: fromNumber,
                    baseUrl: process.env.BASE_URL || 'https://clearaivoice.com',
                    organizationId: organization_id,
                    tempId: tempRecord.id
                });
                
                // Configure call parameters based on SKIP_AMD flag
                const callParams = {
                    to: phoneNumber,
                    from: fromNumber,
                    twiml,
                    statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/call-status?temp_id=${tempRecord.id}`,
                    statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
                    statusCallbackMethod: 'POST'
                };
                
                // Only add AMD settings if not skipping
                if (!skipAMD) {
                    console.log('Adding AMD parameters to Twilio call');
                    // Enable Synchronous AMD to avoid Ultravox costs for voicemail
                    callParams.machineDetection = 'Enable';
                    callParams.asyncAmd = 'false'; // Synchronous - blocks until detection complete
                    callParams.machineDetectionTimeout = 5000; // 5 seconds max detection time
                    callParams.machineDetectionSpeechThreshold = 1000; // Minimum allowed value (1000ms) - detects humans with shorter greetings
                    callParams.machineDetectionSpeechEndThreshold = 1200; // Time of silence after speech to consider end of greeting
                    callParams.machineDetectionSilenceTimeout = 3000; // Increased from 2000ms - more time before considering it a machine
                } else {
                    console.log('Skipping AMD parameters - call will connect directly to Ultravox when answered');
                }
                
                // Check organization balance before making the call
                console.log('Checking organization balance before manual dial...');
                const estimatedCost = skipAMD ? 0.45 : 0.06; // Ultravox: $0.45 (3 min avg), Twilio: $0.06 (3 min avg)
                const balanceCheck = await billingService.checkSufficientBalance(
                    organization_id,
                    estimatedCost,
                    0.10 // 10% buffer
                );
                
                if (!balanceCheck.hasSufficientBalance) {
                    console.error(`Insufficient balance for manual dial. Current: $${balanceCheck.currentBalance}, Required: $${balanceCheck.requiredAmount}`);
                    return res.status(402).json({
                        error: 'Insufficient balance',
                        currentBalance: balanceCheck.currentBalance,
                        requiredAmount: balanceCheck.requiredAmount,
                        estimatedCost: balanceCheck.estimatedCost
                    });
                }
                
                console.log(`Balance check passed. Current: $${balanceCheck.currentBalance}, Required: $${balanceCheck.requiredAmount}`);
                console.log('Creating Twilio call with params:', JSON.stringify(callParams, null, 2));
                const call = await orgTwilioClient.calls.create(callParams);

                console.log('Manual AI call initiated:', call.sid);
                console.log('Call details:', {
                    sid: call.sid,
                    status: call.status,
                    direction: call.direction,
                    from: call.from,
                    to: call.to
                });

                // 6. Create minimal database record for webhook processing with temp_id
                // Full call tracking will be updated in AMD result handler (only for humans)
                try {
                    const { error: insertError } = await supabase
                        .from('calls')
                        .insert({
                            call_sid: call.sid,
                            temp_id: tempRecord.id,
                            to_number: phoneNumber,
                            status: 'initiated',
                            duration: 0,
                            organization_id: organization_id,
                            ultravox_call_id: ultravoxCallId, // Add Ultravox call ID if we skipped AMD
                            transfer_mode: transfer_mode || 'softphone',
                            transfer_number: transfer_number || null,
                            created_at: new Date().toISOString(),
                            updated_at: new Date().toISOString()
                        });
                    
                    if (insertError) {
                        console.error('Error creating initial call record:', insertError.message);
                    } else {
                        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                            console.log(`Initial call record created for webhook processing with temp_id ${tempRecord.id}`);
                        }
                    }
                } catch (dbError) {
                    console.error('Exception creating initial call record:', dbError.message);
                }

                // 6. Do NOT update lead in Supabase (manual dial leads are not saved)

                return res.json({
                    success: true,
                    message: 'Manual AI call initiated successfully',
                    callSid: call.sid
                });
            } catch (err) {
                console.error('Error initiating manual AI call:', err);
                return res.status(500).json({ error: 'Failed to initiate manual AI call' });
            }
        } else {
            // Default autodialer behavior
            const autodialerStatus = autodialer.getStatus();
            if (!autodialerStatus.isActive) {
                return res.status(403).json({
                    error: 'Autodialer Disabled',
                    message: 'Autodialer is currently disabled. Please enable it to make calls.'
                });
            }

            const lead = {
                phone_number: phoneNumber,
                ...leadData,
                status: 'pending',
                organization_id: organization_id // Use organization_id from middleware
            };

            const { data, error } = await supabase
                .from('leads')
                .insert(lead)
                .select()
                .single();

            if (error) {
                console.error('Error storing lead:', error);
                return res.status(500).json({ error: 'Failed to store lead' });
            }
            // Ensure the organization_id added to the queue is the one from the middleware/request context
            autodialer.callQueue.push({ ...data, organization_id: organization_id });

            return res.json({
                success: true,
                message: 'Call queued successfully',
                lead: data
            });
        }
    } catch (error) {
        console.error('Error in make-call endpoint:', error);
        res.status(500).json({ error: error.message });
    }
});

// Add this function near the top of your file, after the other imports and declarations
function sendEmptyResponse(res) {
  try {
    // Set standard headers to ensure Twilio can process the response
    res.set({
      'Content-Type': 'text/plain',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });
    // Send 200 OK with empty content
    res.status(200).send('');
  } catch (error) {
    console.error('Error sending empty response:', error);
    // Last resort attempt
    res.status(200).end();
  }
}

// Retry utility function with exponential backoff for Ultravox API calls
async function retryWithExponentialBackoff(fn, maxRetries = 3, baseDelay = 500, context = {}) {
    let lastError;
    const delays = [baseDelay, baseDelay * 2, baseDelay * 4]; // 500ms, 1s, 2s
    
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            console.log(`[Retry] Attempt ${attempt + 1}/${maxRetries} for ${context.operation || 'operation'}`, {
                ...context,
                attempt: attempt + 1,
                timestamp: new Date().toISOString()
            });
            
            const result = await fn();
            
            if (attempt > 0) {
                console.log(`✅ [Retry] Success on attempt ${attempt + 1} for ${context.operation}`, {
                    ...context,
                    attempts: attempt + 1,
                    timestamp: new Date().toISOString()
                });
            }
            
            return result;
        } catch (error) {
            lastError = error;
            console.error(`❌ [Retry] Attempt ${attempt + 1} failed for ${context.operation}:`, {
                error: error.message,
                stack: error.stack?.substring(0, 200),
                ...context,
                attempt: attempt + 1,
                willRetry: attempt < maxRetries - 1,
                timestamp: new Date().toISOString()
            });
            
            // If this was the last attempt, throw the error
            if (attempt === maxRetries - 1) {
                console.error(`💥 [Retry] All ${maxRetries} attempts failed for ${context.operation}`, {
                    error: error.message,
                    ...context,
                    timestamp: new Date().toISOString()
                });
                throw error;
            }
            
            // Wait before retrying (exponential backoff)
            const delay = delays[attempt];
            console.log(`⏳ [Retry] Waiting ${delay}ms before next attempt...`);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
    
    throw lastError;
}

// Database query timeout wrapper to prevent Twilio webhook timeouts (5s limit)
async function queryWithTimeout(queryFn, timeoutMs = 3000, context = {}) {
    const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => {
            reject(new Error(`Database query timeout after ${timeoutMs}ms`));
        }, timeoutMs);
    });
    
    try {
        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
            console.log(`[DB Query] Starting query with ${timeoutMs}ms timeout`, {
                ...context,
                timestamp: new Date().toISOString()
            });
        }
        
        const startTime = Date.now();
        const result = await Promise.race([queryFn(), timeoutPromise]);
        const duration = Date.now() - startTime;
        
        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
            console.log(`✅ [DB Query] Completed in ${duration}ms`, {
                ...context,
                duration,
                timestamp: new Date().toISOString()
            });
        }
        
        return result;
    } catch (error) {
        console.error(`💥 [DB Query] Failed:`, {
            error: error.message,
            ...context,
            timestamp: new Date().toISOString()
        });
        throw error;
    }
}

// Update all Twilio webhook endpoint handlers to use the new error handling approach

// For the stream status webhook
app.post('/api/v1/stream-status', async (req, res) => {
    const { CallSid, StreamSid, StreamStatus, StreamEvent } = req.body;
    let organization_id;

    try {
        organization_id = await getOrganizationIdForWebhook(req);
        if (!organization_id) {
            console.error(`Stream Status Webhook: Could not determine organization_id for CallSid ${CallSid}.`);
            // Potentially log to a specific 'orphaned_webhooks' table or similar for investigation
            sendEmptyResponse(res);
            return;
        }
        // console.log(`Stream Status Webhook: OrgID ${organization_id} determined for CallSid ${CallSid}.`);

        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
            console.log('\n=== Stream Status Webhook ===');
            console.log(`Received stream status update for Org ${organization_id}, CallSid ${CallSid}:`, {
                callSid: CallSid,
                streamSid: StreamSid,
                status: StreamStatus,
                event: StreamEvent,
                timestamp: new Date().toISOString()
            });
        }
        
        // Fetch call from Supabase as it's the source of truth
        // Handle potential duplicates by ordering by created_at DESC and taking the first one
        // Use service role client to bypass RLS for webhook operations
        const { data: calls, error: callFetchError } = await supabaseServiceRole
            .from('calls')
            .select('*')
            .eq('call_sid', CallSid)
            .order('created_at', { ascending: false });

        if (callFetchError || !calls || calls.length === 0) {
            console.error(`Error fetching call ${CallSid} for stream status update:`, callFetchError?.message || 'Call not found');
            res.status(404).send('Call not found or error fetching.');
            return;
        }

        // Use the most recent call record if there are duplicates
        const call = calls[0];
        
        // Log if duplicates were found
        if (calls.length > 1) {
            console.warn(`Found ${calls.length} duplicate records for call ${CallSid} in stream status, using most recent one (ID: ${call.id})`);
        }

        // Update stream status in Supabase
        const { error: updateError } = await supabase
            .from('calls')
            .update({
                stream_status: StreamStatus || StreamEvent,
                stream_sid: StreamSid
            })
            .eq('call_sid', CallSid);

        if (updateError) {
            console.error(`Error updating stream status for call ${CallSid} in Supabase:`, updateError);
        } else {
            console.log('Stream status updated successfully in Supabase:', {
                callSid: CallSid,
                streamSid: StreamSid,
                status: StreamStatus || StreamEvent,
                timestamp: new Date().toISOString()
            });
        }
        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
            console.log('=== Stream Status Webhook Complete ===\n');
        }
        
        // Send success response
        sendEmptyResponse(res);
    } catch (error) {
        console.error('Error processing stream status webhook:', error);
        // Ensure we always send a response
        if (!res.headersSent) {
            sendEmptyResponse(res);
        }
    }
});

// For the call status webhook
app.post('/api/v1/call-status', async (req, res) => {
    const { CallSid, CallStatus, CallDuration, Timestamp, AnsweredBy } = req.body;
    const { temp_id } = req.query; // Extract temp_id from query params for race condition handling
    
    try {
        // Log additional Twilio error details for failed calls
        if (CallStatus === 'failed') {
            const { ErrorCode, ErrorMessage, ErrorUrl } = req.body;
            // We'll log this with the phone number once we have the call data
        }
        
        // Get organization_id for this webhook
        const organization_id = await getOrganizationIdForWebhook(req);
        if (!organization_id) {
            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                console.warn(`Call Status Webhook: Could not determine organization_id for CallSid ${CallSid}.`);
            }
            return sendEmptyResponse(res);
        }
        
        // 🔀 DEV WEBHOOK ROUTING: Forward to dev backend if this is a dev org
        // Only route if this request wasn't already forwarded from production
        const isForwardedRequest = req.headers['x-forwarded-from'] === 'production';
        
        if (!isForwardedRequest) {
            const { isDevOrganization, forwardToDevBackend, logRoutingDecision } = await import('./src/shared/middleware/dev-webhook-router.js');
            
            if (isDevOrganization(organization_id)) {
                logRoutingDecision(organization_id, '/api/v1/call-status', true);
                
                try {
                    const devResponse = await forwardToDevBackend(req, '/api/v1/call-status');
                    return res.status(devResponse.status).send(devResponse.data);
                } catch (error) {
                    console.error('[CallStatus] Dev backend forwarding failed:', error);
                    // Fall through to process locally if forwarding fails
                }
            }
        }
        
        // Fetch call from Supabase as it's the source of truth
        // RACE CONDITION FIX: Try CallSid first, then fallback to temp_id if available
        let calls = null;
        let callFetchError = null;
        
        // PRIMARY LOOKUP: Try by CallSid (most calls will be found here)
        const primaryLookup = await supabaseServiceRole
            .from('calls')
            .select(`
                *,
                leads(campaign_id)
            `)
            .eq('call_sid', CallSid)
            .order('created_at', { ascending: false });
        
        calls = primaryLookup.data;
        callFetchError = primaryLookup.error;
        
        // FALLBACK LOOKUP: If not found by CallSid and temp_id exists, try temp_id
        if ((!calls || calls.length === 0) && temp_id) {
            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                console.log(`[CallStatusWebhook] CallSid ${CallSid} not found, trying temp_id fallback: ${temp_id}`);
            }
            
            const fallbackLookup = await supabaseServiceRole
                .from('calls')
                .select(`
                    *,
                    leads(campaign_id)
                `)
                .eq('temp_id', temp_id)
                .order('created_at', { ascending: false });
            
            calls = fallbackLookup.data;
            callFetchError = fallbackLookup.error;
            
            if (calls && calls.length > 0) {
                // Update the call with the CallSid now that we have it
                await supabaseServiceRole
                    .from('calls')
                    .update({ call_sid: CallSid })
                    .eq('temp_id', temp_id);
                
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`[CallStatusWebhook] ✅ Found call by temp_id ${temp_id}, updated with CallSid ${CallSid}`);
                }
            }
        }

        if (callFetchError || !calls || calls.length === 0) {
            console.error(`[CallStatusWebhook] Error fetching call ${CallSid} (temp_id: ${temp_id || 'none'}):`, callFetchError?.message || 'Call not found');
            return sendEmptyResponse(res);
        }

        // Use the most recent call record if there are duplicates
        const call = calls[0];
        
        // Log if duplicates were found
        if (calls.length > 1) {
            console.warn(`Found ${calls.length} duplicate records for call ${CallSid}, using most recent one (ID: ${call.id})`);
        }

        if (callFetchError || !call) {
            console.error(`Error fetching call ${CallSid} for status update:`, callFetchError?.message || 'Call not found');
            return sendEmptyResponse(res);
        }

        // Update call in Supabase - only include valid fields
        const callData = {
            status: CallStatus
        };
        
        // Only add duration if it exists
        if (CallDuration) {
            callData.duration = parseInt(CallDuration);
        }
        
        // Add answered_by if provided
        if (AnsweredBy) {
            callData.answered_by = AnsweredBy;
        }
        
        // Set ended_at timestamp for terminal states
        const terminalStates = ['completed', 'failed', 'busy', 'no-answer', 'canceled'];
        if (terminalStates.includes(CallStatus) && !call.ended_at) {
            callData.ended_at = new Date().toISOString();
        }
        
        // Update the call with validated fields - add organization_id filter for safety
        const { data, error } = await supabaseServiceRole
            .from('calls')
            .update(callData)
            .eq('call_sid', CallSid)
            .eq('organization_id', organization_id);
        
        if (error) {
            console.error('Error updating call in Supabase:', error);
        } else {
            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                console.log('Successfully updated call status in Supabase:', {
                    callSid: CallSid,
                    status: CallStatus,
                    duration: callData.duration,
                    timestamp: new Date().toISOString()
                });
            }

            // ============================================================================
            // REAL-TIME SOCKET.IO UPDATE: Broadcast call status change to organization
            // ============================================================================
            if (global.io && organization_id) {
                global.io.to(`org:${organization_id}`).emit('call:status-updated', {
                    callSid: CallSid,
                    status: CallStatus,
                    duration: callData.duration,
                    answeredBy: callData.answered_by,
                    campaignId: call.campaign_id,
                    leadId: call.lead_id,
                    timestamp: new Date().toISOString()
                });
                
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`[Socket.IO] Emitted call:status-updated to org:${organization_id}:`, {
                        callSid: CallSid,
                        status: CallStatus
                    });
                }
            }

            // ============================================================================
            // COMPREHENSIVE BILLING: Dual-webhook system for Twilio + Ultravox
            // ============================================================================
            if (terminalStates.includes(CallStatus) && CallDuration && parseInt(CallDuration) > 0) {
                setImmediate(async () => {
                    try {
                        const ultravoxCallId = call.ultravox_call_id;
                        
                        if (!ultravoxCallId) {
                            // SCENARIO 1: AMD detected voicemail (no Ultravox connected)
                            // Bill Twilio per-minute + connection fee (covers AMD cost + overhead)
                            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                console.log(`[TwilioWebhook] AMD/Voicemail scenario - billing Twilio + connection fee for ${CallSid}`);
                            }
                            
                            // Step 1: Bill Twilio per-minute usage
                            const usageResult = await billingService.recordTwilioUsage(
                                organization_id,
                                parseInt(CallDuration),
                                {
                                    call_id: call.id,
                                    campaign_id: call.campaign_id,
                                    twilio_call_sid: CallSid,
                                    direction: call.direction || 'outbound',
                                    started_at: call.created_at,
                                    ended_at: callData.ended_at || new Date().toISOString(),
                                    scenario: 'amd_voicemail',
                                    webhook_source: 'twilio_status',
                                    webhook_timestamp: new Date().toISOString()
                                }
                            );

                            if (usageResult.success) {
                                // Step 2: Bill connection fee (covers AMD $0.01 + connection overhead)
                                // Only proceed if Twilio usage billing succeeded
                                const connectionResult = await billingService.recordTwilioConnectionFee(
                                    organization_id,
                                    {
                                        call_id: call.id,
                                        call_sid: CallSid,
                                        campaign_id: call.campaign_id,
                                        scenario: 'amd_voicemail',
                                        description: 'Twilio connection fee (AMD + overhead) - voicemail detected'
                                    }
                                );
                                
                                const billingTimestamp = new Date().toISOString();
                                
                                if (connectionResult.success) {
                                    // Both charges succeeded - update with full billing
                                    const connectionFeeCents = connectionResult.totalCostCents;
                                    const totalBilledCents = usageResult.totalCostCents + connectionFeeCents;
                                    
                                    await supabaseServiceRole
                                        .from('calls')
                                        .update({
                                            billing_status: 'twilio_only',
                                            twilio_billed_at: billingTimestamp,
                                            twilio_cost_cents: usageResult.totalCostCents,
                                            ultravox_sessions_billed: 0,
                                            total_billed_cost_cents: totalBilledCents,
                                            billing_metadata: {
                                                twilio_duration_seconds: parseInt(CallDuration),
                                                twilio_charge_cents: usageResult.totalCostCents,
                                                connection_fee_cents: connectionFeeCents,
                                                connection_fee_billed_at: billingTimestamp,
                                                scenario: 'amd_voicemail',
                                                billing_completed_at: billingTimestamp
                                            }
                                        })
                                        .eq('id', call.id);
                                    
                                    console.log(`[TwilioWebhook] ✅ AMD/Voicemail billing complete: ${CallDuration}s Twilio=$${usageResult.totalCostDollars.toFixed(4)} + Connection=$${(connectionFeeCents / 100).toFixed(4)} = Total=$${(totalBilledCents / 100).toFixed(4)}`);
                                    meteringService.recordMeteringSuccess('twilio', CallSid, parseInt(CallDuration), totalBilledCents / 100);
                                } else {
                                    // Connection fee failed - log warning but still record Twilio usage
                                    console.error(`[TwilioWebhook] ⚠️ CONNECTION FEE FAILED for AMD/Voicemail call ${CallSid}:`, connectionResult.error || 'Unknown error');
                                    console.error(`[TwilioWebhook] 🚨 BILLING ALERT: Connection fee not charged for call ${CallSid} - $0.02 revenue loss`);
                                    
                                    // Still update with Twilio-only billing
                                    await supabaseServiceRole
                                        .from('calls')
                                        .update({
                                            billing_status: 'twilio_only',
                                            twilio_billed_at: billingTimestamp,
                                            twilio_cost_cents: usageResult.totalCostCents,
                                            ultravox_sessions_billed: 0,
                                            total_billed_cost_cents: usageResult.totalCostCents,
                                            billing_metadata: {
                                                twilio_duration_seconds: parseInt(CallDuration),
                                                twilio_charge_cents: usageResult.totalCostCents,
                                                connection_fee_cents: 0,
                                                connection_fee_failed: true,
                                                connection_fee_error: connectionResult.error || 'Unknown error',
                                                scenario: 'amd_voicemail',
                                                billing_completed_at: billingTimestamp
                                            }
                                        })
                                        .eq('id', call.id);
                                    
                                    meteringService.recordMeteringSuccess('twilio', CallSid, parseInt(CallDuration), usageResult.totalCostDollars);
                                }
                            } else {
                                // Twilio usage billing failed - log critical error
                                console.error(`[TwilioWebhook] 💥 TWILIO USAGE BILLING FAILED for AMD/Voicemail call ${CallSid}:`, usageResult.error || 'Unknown error');
                                console.error(`[TwilioWebhook] 🚨 BILLING ALERT: No charges recorded for call ${CallSid} - manual intervention required`);
                                
                                meteringService.recordMeteringFailure('twilio', CallSid, usageResult.error, {
                                    organization_id,
                                    duration: CallDuration,
                                    call_id: call.id,
                                    scenario: 'amd_voicemail'
                                });
                            }
                        } else {
                            // SCENARIO 2-4: Ultravox connected (human answered, receptionist, or AI transfer)
                            // Mark as pending - Ultravox webhook will bill both Twilio + Ultravox
                            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                console.log(`[TwilioWebhook] Ultravox connected - marking as pending for dual billing (${CallSid})`);
                            }
                            
                            await supabaseServiceRole
                                .from('calls')
                                .update({
                                    billing_status: 'pending_ultravox',
                                    billing_metadata: {
                                        twilio_duration_seconds: parseInt(CallDuration),
                                        pending_ultravox_billing: true,
                                        twilio_callback_received_at: new Date().toISOString()
                                    }
                                })
                                .eq('id', call.id);
                            
                            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                console.log(`[TwilioWebhook] ✅ Marked pending Ultravox billing for ${CallSid}`);
                            }
                        }
                    } catch (usageError) {
                        console.error('[TwilioWebhook] 💥 Critical error in comprehensive billing:', {
                            error: usageError.message,
                            stack: usageError.stack,
                            callSid: CallSid,
                            organizationId: organization_id,
                            duration: CallDuration,
                            callId: call.id
                        });
                        
                        console.error(`[TwilioWebhook] 🚨 BILLING ALERT: Billing failed for call ${CallSid} - manual intervention may be required`);
                        
                        meteringService.recordMeteringFailure('twilio', CallSid, usageError, {
                            organization_id,
                            duration: CallDuration,
                            call_id: call.id,
                            call_status: CallStatus
                        });
                    }
                });
            } else {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`[TwilioWebhook] Skipping billing - Status: ${CallStatus}, Duration: ${CallDuration}, Terminal: ${terminalStates.includes(CallStatus)}`);
                }
            }
        }

        // Update call tracker - but skip if this is a terminal state to avoid race conditions
        // Terminal states are already handled by the database update above
        if (callTracker && !terminalStates.includes(CallStatus)) {
            await callTracker.updateCallStatus(CallSid, CallStatus, {
                duration: CallDuration ? parseInt(CallDuration) : undefined,
                answeredBy: AnsweredBy
            }, organization_id);
        } else if (terminalStates.includes(CallStatus)) {
            console.log(`Skipping call tracker update for terminal state '${CallStatus}' to avoid race condition`);
        }

        // Update lead status if this call has an associated lead
        if (call.lead_id) {
            let leadStatus = null;
            let notes = '';
            
            switch (CallStatus) {
                case 'completed':
                    leadStatus = 'contacted';
                    notes = `Call completed successfully. Duration: ${CallDuration || 'unknown'} seconds.`;
                    break;
                case 'answered':
                    leadStatus = 'contacted';
                    notes = `Call answered. Duration: ${CallDuration || 'unknown'} seconds.`;
                    break;
                case 'busy':
                    leadStatus = 'busy';
                    notes = 'Call resulted in busy signal.';
                    break;
                case 'no-answer':
                    leadStatus = 'no_answer';
                    notes = 'Call was not answered.';
                    break;
                case 'failed':
                    leadStatus = 'call_failed';
                    notes = 'Call failed to connect.';
                    break;
                case 'canceled':
                    leadStatus = 'call_canceled';
                    notes = 'Call was canceled.';
                    break;
            }
            
            if (leadStatus) {
                // Get current lead data to preserve existing notes
                const { data: leadData } = await supabaseServiceRole
                    .from('leads')
                    .select('notes')
                    .eq('id', call.lead_id)
                    .single();
                
                // Update the lead status
                const { error: updateError } = await supabaseServiceRole
                    .from('leads')
                    .update({
                        status: leadStatus,
                        last_call_attempt: new Date().toISOString(),
                        notes: leadData?.notes ? `${leadData.notes}\n${notes}` : notes
                    })
                    .eq('id', call.lead_id);
                
                if (updateError) {
                    console.error(`Error updating lead ${call.lead_id}:`, updateError);
                } else {
                    console.log(`Updated lead ${call.lead_id} status to '${leadStatus}'`);
                }
            }
        }

        // Check if this is a final status for the call
        const isFinalStatus = ['completed', 'failed', 'canceled', 'no-answer', 'busy'].includes(CallStatus);

        if (isFinalStatus) {
            // --- Handle Scheduled Call Status Update (Atomic) ---
            if (call.scheduler_id) {
                console.log(`Call ${CallSid} is a scheduled call (${call.scheduler_id}). Attempting atomic status update.`);
                try {
                    const finalSchedulerStatus = (CallStatus === 'completed') ? 'completed' : 'failed';

                    const { error: schedulerUpdateError, count } = await supabase
                        .from('ai_scheduler')
                        .update({
                            status: finalSchedulerStatus,
                            completed_at: new Date().toISOString(),
                            failure_reason: CallStatus !== 'completed' ? `Call ended with status: ${CallStatus}` : null
                        }, { count: 'exact' })
                        .eq('scheduler_id', call.scheduler_id)
                        .eq('status', 'processing');

                    if (schedulerUpdateError) {
                        console.error(`Error performing atomic update for scheduled call ${call.scheduler_id}:`, schedulerUpdateError);
                    } else if (count > 0) {
                        console.log(`Successfully updated scheduled call ${call.scheduler_id} status to '${finalSchedulerStatus}'.`);
                    } else {
                        console.log(`Scheduled call ${call.scheduler_id} status already updated (atomic condition failed).`);
                    }
                } catch (atomicError) {
                    console.error(`Unexpected error during atomic update for scheduled call ${call.scheduler_id}:`, atomicError);
                }
            }

            // Trigger campaign analysis if this is a completed campaign call
            if ((CallStatus === 'completed' || CallStatus === 'answered') &&
                call.leads?.campaign_id &&
                call.ultravox_call_id) {
                
                console.log(`[Campaign Analysis] Triggering analysis for campaign call ${CallSid}`);
                
                // Run analysis asynchronously to avoid blocking the callback response
                setImmediate(async () => {
                    try {
                        await analyzeCampaignCallTranscript(
                            CallSid,
                            call.ultravox_call_id,
                            call.leads.campaign_id,
                            organization_id
                        );
                    } catch (error) {
                        console.error(`[Campaign Analysis] Failed to analyze call ${CallSid}:`, error);
                    }
                });
            }

            // Remove call from active calls if completed or failed
            if (callTracker) {
                callTracker.removeCall(CallSid);
            }
        }

        // Only log status updates for terminal states to reduce noise
        // (initiated/ringing/in-progress happen frequently)
        const callTerminalStates = ['completed', 'busy', 'no-answer', 'canceled', 'failed'];
        if (callTerminalStates.includes(CallStatus)) {
            logDebug('StatusWebhook', `Call ${CallSid} ended: ${CallStatus}`);
        }
    } catch (error) {
        console.error('Error processing call status webhook:', error);
    } finally {
        // Always send a valid response to Twilio to avoid 502 errors
        // Only send if response hasn't been sent already
        if (!res.headersSent) {
            sendEmptyResponse(res);
        }
    }
});

// For the connect action webhook
app.post('/api/v1/connect-action', async (req, res) => {
    const { CallSid, DialCallStatus, DialCallDuration } = req.body;
    
    try {
        logInfo('connect-action', '\n=== 🔗 CONNECT ACTION WEBHOOK ===');
        logInfo('connect-action', 'Received connect action:', {
            callSid: CallSid,
            dialCallStatus: DialCallStatus || 'NOT SET',
            dialCallDuration: DialCallDuration || 'NOT SET',
            body: req.body,
            timestamp: new Date().toISOString()
        });
        
        // 🚨 CRITICAL FIX: Detect when Dial verb completes (transfer hangup callback)
        // If DialCallStatus is present, this is a callback after a <Dial> completed
        // We should ALWAYS hang up to prevent callback loops
        if (DialCallStatus) {
            logInfo('connect-action', `🛑 DIAL COMPLETED for ${CallSid}. Status: ${DialCallStatus}, Duration: ${DialCallDuration}s. Terminating call to prevent callback loop.`);
            
            // Fetch call to update transfer status
            const { data: calls } = await supabaseServiceRole
                .from('calls')
                .select('*')
                .eq('call_sid', CallSid)
                .order('created_at', { ascending: false })
                .limit(1);
            
            if (calls && calls.length > 0) {
                const call = calls[0];
                
                // Update transfer status based on dial result
                const transferStatus = DialCallStatus === 'completed' ? 'completed' : 'failed';
                await supabaseServiceRole
                    .from('calls')
                    .update({ 
                        transfer_status: transferStatus,
                        transfer_completed_at: new Date().toISOString(),
                        transfer_duration: DialCallDuration ? parseInt(DialCallDuration) : 0,
                        ended_at: new Date().toISOString()
                    })
                    .eq('call_sid', CallSid);
                
                // 🆕 UPDATE call_transfers RECORD: Track final phone transfer outcome for KPI
                // This ensures the "Transfers" KPI on campaign dashboard shows accurate results
                try {
                    const { error: transferUpdateError } = await supabaseServiceRole
                        .from('call_transfers')
                        .update({
                            transfer_status: transferStatus,
                            transfer_completed_at: new Date().toISOString(),
                            transfer_duration: DialCallDuration ? parseInt(DialCallDuration) : 0,
                            disposition: DialCallStatus // Store the exact Twilio dial status
                        })
                        .eq('call_sid', CallSid);
                    
                    if (transferUpdateError) {
                        console.error('⚠️ DIAL CALLBACK: Failed to update call_transfers record:', {
                            callSid: CallSid,
                            error: transferUpdateError.message,
                            note: 'Transfer outcome won\'t be reflected in KPI dashboard'
                        });
                    } else {
                        console.log('✅ DIAL CALLBACK: call_transfers record updated for', CallSid, 'with status', transferStatus);
                    }
                } catch (transferUpdateEx) {
                    console.error('⚠️ DIAL CALLBACK: Exception updating call_transfers record:', transferUpdateEx.message);
                }
                
                logInfo('connect-action', `✅ Transfer ${transferStatus} for ${CallSid}. Call terminated.`);
            }
            
            // ALWAYS hang up after dial completes to prevent re-dialing loop
            const hangupTwiml = new VoiceResponse();
            hangupTwiml.hangup();
            return res.type('text/xml').send(hangupTwiml.toString());
        }
        
        // Fetch call from Supabase as it's the source of truth
        // Handle potential duplicates by ordering by created_at DESC and taking the first one
        // Use service role client to bypass RLS for webhook operations
        const { data: calls, error: callFetchError } = await supabaseServiceRole
            .from('calls')
            .select('*')
            .eq('call_sid', CallSid)
            .order('created_at', { ascending: false });

        if (callFetchError || !calls || calls.length === 0) {
            logError('connect-action', `Error fetching call ${CallSid} for connect action:`, callFetchError?.message || 'Call not found');
            // FIXED: Return proper TwiML hangup instead of plain text to prevent Twilio fallback
            const hangupTwiml = new VoiceResponse();
            hangupTwiml.hangup();
            return res.status(200).type('text/xml').send(hangupTwiml.toString());
        }

        // Use the most recent call record if there are duplicates
        const call = calls[0];
        
        // Log if duplicates were found
        if (calls.length > 1) {
            console.warn(`Found ${calls.length} duplicate records for call ${CallSid} in connect-action, using most recent one (ID: ${call.id})`);
        }
        
        // 🚨 CRITICAL: Check if this is a PHONE TRANSFER before looking for Ultravox joinUrl
        const transferMode = call.transfer_mode;
        const transferNumber = call.transfer_number;
        
        // BUG FIX #12: Enhanced logging for transfer flow debugging
        console.log('🔍 CONNECT-ACTION: Transfer mode check:', {
            callSid: CallSid,
            transfer_mode: transferMode || 'NOT SET',
            transfer_number: transferNumber || 'NOT SET',
            transfer_status: call.transfer_status || 'NOT SET',
            call_status: call.status || 'NOT SET',
            answered_by: call.answered_by || 'NOT SET',
            has_ultravox_call_id: !!call.ultravox_call_id,
            ai_transfer_requested: call.ai_transfer_requested || false,
            organization_id: call.organization_id,
            timestamp: new Date().toISOString()
        });
        
        // 🚨 CRITICAL SAFEGUARD: Check if AI has explicitly approved phone transfer
        // IMPORTANT: transfer_mode='phone' alone is NOT enough - campaign config sets this on all calls
        // We MUST also check ai_transfer_requested=true to ensure AI agent called initiateTransfer tool
        // Without this check, campaign calls transfer immediately without AI conversation
        if (transferMode === 'phone' && call.ai_transfer_requested === true) {
            // 🛑 INFINITE LOOP PROTECTION: Check if transfer has already been attempted
            // This prevents multiple connect-action calls from re-dialing the same number repeatedly
            const transferAlreadyAttempted = ['in-progress', 'completed', 'failed'].includes(call.transfer_status);
            if (transferAlreadyAttempted) {
                console.error('🛑 PHONE TRANSFER ALREADY ATTEMPTED - Preventing infinite loop:', {
                    callSid: CallSid,
                    transfer_status: call.transfer_status,
                    transfer_mode: transferMode,
                    transfer_number: transferNumber,
                    organization_id: call.organization_id,
                    note: 'Transfer has already been attempted for this call - hanging up to prevent reconnection loop'
                });
                
                // Hang up immediately to prevent re-dialing
                const hangupTwiml = new VoiceResponse();
                hangupTwiml.hangup();
                return res.type('text/xml').send(hangupTwiml.toString());
            }
            
            // 🚨 STALE CALL PROTECTION: Verify call is still in active state before attempting phone transfer
            // BUG FIX #3: Added 'voicemail' to prevent phone transfers on voicemail calls
            const terminalStatuses = ['completed', 'failed', 'no-answer', 'busy', 'canceled', 'voicemail'];
            if (terminalStatuses.includes(call.status)) {
                console.error('🛑 PHONE TRANSFER REJECTED: Call already in terminal status', {
                    callSid: CallSid,
                    status: call.status,
                    transfer_mode: transferMode,
                    transfer_number: transferNumber,
                    organization_id: call.organization_id,
                    note: 'Cannot execute phone transfer on ended call'
                });
                
                // Mark transfer as failed
                await supabaseServiceRole
                    .from('calls')
                    .update({ 
                        transfer_status: 'failed',
                        transfer_error: `Call already ${call.status} - cannot transfer`,
                        ended_at: new Date().toISOString()
                    })
                    .eq('call_sid', CallSid);
                
                // Hang up gracefully
                const hangupTwiml = new VoiceResponse();
                hangupTwiml.hangup();
                return res.type('text/xml').send(hangupTwiml.toString());
            }
            
            // Check if transfer number is provided and valid
            if (!transferNumber || transferNumber.trim() === '') {
                console.error('❌ PHONE TRANSFER FAILED: Missing or invalid transfer number', {
                    callSid: CallSid,
                    transfer_mode: transferMode,
                    transfer_phone_number: transferNumber,
                    organization_id: call.organization_id,
                    note: 'Phone transfer mode set but no valid number provided'
                });
                
                // Update call status to failed transfer
                await supabaseServiceRole
                    .from('calls')
                    .update({ 
                        transfer_status: 'failed',
                        transfer_error: 'Phone transfer mode set but missing or invalid transfer number',
                        ended_at: new Date().toISOString()
                    })
                    .eq('call_sid', CallSid);
                
                // Return error message and hang up
                const errorTwiml = new VoiceResponse();
                errorTwiml.say({ voice: 'Polly.Joanna' }, 'We encountered a configuration issue with your transfer. Please contact support.');
                errorTwiml.hangup();
                
                return res.type('text/xml').send(errorTwiml.toString());
            }
            
            // Valid phone transfer - execute Twilio <Dial>
            console.log('📱 PHONE TRANSFER DETECTED - Executing Twilio <Dial>:', {
                callSid: CallSid,
                transferNumber: transferNumber,
                organization_id: call.organization_id,
                note: 'Using Twilio phone transfer instead of AI reconnection'
            });
            
            try {
                // 🚨 CRITICAL: Atomic state transition to prevent race conditions
                // Only set transfer_status to 'in-progress' if it's currently NULL
                // This ensures only ONE connect-action call can execute the dial
                const { data: updateResult, error: updateError } = await supabaseServiceRole
                    .from('calls')
                    .update({ 
                        transfer_status: 'in-progress',
                        transfer_initiated_at: new Date().toISOString()
                    })
                    .eq('call_sid', CallSid)
                    .is('transfer_status', null)
                    .select('id');
                
                if (updateError) {
                    console.error('❌ PHONE TRANSFER: Failed to update transfer status:', {
                        callSid: CallSid,
                        error: updateError.message,
                        note: 'Database error during atomic status update'
                    });
                    
                    // Database error - hang up to be safe
                    const hangupTwiml = new VoiceResponse();
                    hangupTwiml.hangup();
                    return res.type('text/xml').send(hangupTwiml.toString());
                }
                
                // Check if update succeeded (exactly 1 row updated)
                if (!updateResult || updateResult.length === 0) {
                    console.error('🛑 PHONE TRANSFER: Atomic update failed - another request already initiated transfer:', {
                        callSid: CallSid,
                        transfer_status: call.transfer_status,
                        note: 'This is the second/third connect-action call - hanging up to prevent infinite loop'
                    });
                    
                    // Another request won the race - hang up to prevent duplicate dial
                    const hangupTwiml = new VoiceResponse();
                    hangupTwiml.hangup();
                    return res.type('text/xml').send(hangupTwiml.toString());
                }
                
                console.log('✅ PHONE TRANSFER: Atomic transfer status update successful for', CallSid);
                
                // 🆕 INSERT call_transfers RECORD: Track phone transfers for campaign KPI
                // This record enables the "Transfers" KPI on campaign dashboard
                // Note: call_transfers doesn't have campaign_id column - link via calls.call_sid instead
                try {
                    const { error: transferRecordError } = await supabaseServiceRole
                        .from('call_transfers')
                        .insert({
                            call_sid: CallSid,
                            from_phone: call.from_did || call.from_phone,
                            to_phone: transferNumber,
                            agent_id: null, // Phone transfers don't involve agents
                            transfer_timestamp: new Date().toISOString(),
                            transfer_status: 'initiated',
                            transfer_notes: call.transfer_notes || `Phone transfer to ${transferNumber}`,
                            transfer_mode: 'phone',
                            transfer_number: transferNumber,
                            disposition: null,
                            organization_id: call.organization_id,
                            lead_id: call.lead_id || null
                        });
                    
                    if (transferRecordError) {
                        console.error('⚠️ PHONE TRANSFER: Failed to create call_transfers record:', {
                            callSid: CallSid,
                            error: transferRecordError.message,
                            note: 'Transfer will continue but won\'t appear in KPI dashboard'
                        });
                    } else {
                        console.log('✅ PHONE TRANSFER: call_transfers record created for', CallSid);
                    }
                } catch (transferRecordEx) {
                    console.error('⚠️ PHONE TRANSFER: Exception creating call_transfers record:', transferRecordEx.message);
                }
                
                // Get organization's Twilio client for caller ID
                const orgTwilioClient = await getTwilioClientForOrganization(call.organization_id);
                
                // Determine caller ID for the transfer
                let callerId = call.from_did; // Use the original DID by default
                
                // Check caller_id_mode for campaign calls
                if (call.campaign_id && call.caller_id_mode) {
                    if (call.caller_id_mode === 'lojiq_number') {
                        callerId = call.from_did; // Use organization's DID
                    } else if (call.caller_id_mode === 'customer_number') {
                        callerId = call.to_number; // Use the lead's cell number
                    }
                }
                
                console.log('📱 PHONE TRANSFER: Dialing with settings:', {
                    callSid: CallSid,
                    transferNumber,
                    callerId,
                    caller_id_mode: call.caller_id_mode || 'default'
                });
                
                // Create TwiML to dial the transfer number
                const twiml = new VoiceResponse();
                const dial = twiml.dial({
                    callerId: callerId,
                    action: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/connect-action`,
                    method: 'POST'
                });
                dial.number(transferNumber);
                
                console.log('✅ PHONE TRANSFER: TwiML generated successfully for', CallSid);
                return res.type('text/xml').send(twiml.toString());
                
            } catch (transferError) {
                console.error('❌ PHONE TRANSFER FAILED:', {
                    callSid: CallSid,
                    transferNumber,
                    error: transferError.message,
                    stack: transferError.stack
                });
                
                // Update call status to failed transfer
                await supabaseServiceRole
                    .from('calls')
                    .update({ 
                        transfer_status: 'failed',
                        transfer_error: transferError.message,
                        ended_at: new Date().toISOString()
                    })
                    .eq('call_sid', CallSid);
                
                // Return error message and hang up
                const errorTwiml = new VoiceResponse();
                errorTwiml.say({ voice: 'Polly.Joanna' }, 'We encountered an issue transferring your call. Please try again.');
                errorTwiml.hangup();
                
                return res.type('text/xml').send(errorTwiml.toString());
            }
        }
        
        // Check if call is already in a terminal state - if so, hang up
        // BUG FIX #2: Added 'voicemail' to terminal statuses to prevent reconnection on voicemail calls
        if (['completed', 'failed', 'busy', 'no-answer', 'canceled', 'voicemail'].includes(call.status)) {
            logInfo('connect-action', `Call ${CallSid} is already in terminal state '${call.status}'. Hanging up.`);
            return res.type('text/xml').send('<Response><Hangup/></Response>');
        }
        
        // 🚨 CRITICAL FIX: Prevent voicemail infinite reconnection loop
        // BUG FIX #1: Check ALL 5 AMD result types (not just 2) to prevent voicemail transfers
        // AMD can return: 'machine', 'machine_start', 'machine_end_beep', 'machine_end_silence', 'fax'
        // If this call went to voicemail/answering machine/fax, DO NOT try to reconnect - just hang up
        const voicemailDetected = call.answered_by && [
            'machine', 
            'machine_start', 
            'machine_end_beep', 
            'machine_end_silence', 
            'fax'
        ].includes(call.answered_by);
        
        if (voicemailDetected) {
            logInfo('connect-action', `Call ${CallSid} went to voicemail/fax (answered_by: ${call.answered_by}). Hanging up to prevent infinite reconnection loop and unwanted transfers.`);
            
            // Update call status to completed (voicemail left)
            await supabaseServiceRole
                .from('calls')
                .update({
                    status: 'completed',
                    ended_at: new Date().toISOString(),
                    disposition: call.disposition || 'voicemail'
                })
                .eq('call_sid', CallSid);
            
            return res.type('text/xml').send('<Response><Hangup/></Response>');
        }
        
        // Track retry attempts to prevent infinite loops
        let retryCount = parseInt(call.stream_retry_count || 0);
        const MAX_RETRIES = 3;
        
        if (retryCount >= MAX_RETRIES) {
            logWarn('connect-action', `Call ${CallSid} has exceeded maximum stream retry attempts (${MAX_RETRIES}). Hanging up.`);
            
            // Update call status to failed due to stream connection issues
            await supabase
                .from('calls')
                .update({
                    status: 'failed',
                    ended_at: new Date().toISOString(),
                    stream_retry_count: retryCount + 1
                })
                .eq('call_sid', CallSid)
                .eq('organization_id', call.organization_id);
                
            return res.type('text/xml').send('<Response><Hangup/></Response>');
        }
        
        // Increment retry count
        await supabase
            .from('calls')
            .update({ stream_retry_count: retryCount + 1 })
            .eq('call_sid', CallSid)
            .eq('organization_id', call.organization_id);
        
        // At this point, we're handling AI-to-AI reconnection (softphone mode or regular AI call)
        // Phone transfers have already been handled above and would have returned early
        console.log('💻 AI RECONNECTION PATH (Softphone/Regular AI):', {
            callSid: CallSid,
            transfer_mode: transferMode || 'NOT SET (regular AI call)',
            has_ultravox_call_id: !!call.ultravox_call_id,
            note: 'Looking for Ultravox joinUrl to reconnect stream'
        });
        
        // If this is an Ultravox call, get the WebSocket URL from metadata
        let ultravoxCallId = call?.ultravox_call_id; // Use ultravox_call_id from DB
        let wsUrl = null;
        
        if (ultravoxCallId && call?.metadata?.joinUrl) {
            wsUrl = call.metadata.joinUrl;
            logInfo('connect-action', `✅ Found Ultravox joinUrl for call ID ${ultravoxCallId}, Twilio call ${CallSid} (retry ${retryCount + 1}/${MAX_RETRIES})`);
        } else if (ultravoxCallId) {
            // FIXED: If we have ultravox_call_id but no joinUrl, hang up instead of using invalid fallback
            const errorDetails = {
                ultravox_call_id: ultravoxCallId,
                has_metadata: !!call?.metadata,
                metadata_keys: call?.metadata ? Object.keys(call.metadata) : [],
                call_type: call?.call_type,
                campaign_id: call?.campaign_id,
                organization_id: call?.organization_id
            };
            logError('connect-action', `❌ ULTRAVOX CONNECTION FAILURE: Ultravox call ID ${ultravoxCallId} found but no joinUrl in metadata for Twilio call ${CallSid}`, errorDetails);
            
            // Store detailed error information in database
            await supabase
                .from('calls')
                .update({
                    status: 'failed',
                    ended_at: new Date().toISOString(),
                    disposition: 'technical_error',
                    notes: `Failed: Missing Ultravox joinUrl in metadata. Ultravox Call ID: ${ultravoxCallId}. This indicates the Ultravox API call succeeded but did not return a valid joinUrl for Twilio to connect to.`
                })
                .eq('call_sid', CallSid)
                .eq('organization_id', call.organization_id);
            
            return res.type('text/xml').send('<Response><Say voice="Polly.Joanna">We apologize, but we encountered a technical issue.</Say><Hangup/></Response>');
        } else {
            // FIXED: No Ultravox call ID means call setup failed - hang up gracefully
            const errorDetails = {
                has_metadata: !!call?.metadata,
                call_type: call?.call_type,
                campaign_id: call?.campaign_id,
                organization_id: call?.organization_id,
                created_at: call?.created_at
            };
            logError('connect-action', `❌ ULTRAVOX CONNECTION FAILURE: No Ultravox call ID found for Twilio call ${CallSid}`, errorDetails);
            
            // Store detailed error information in database
            await supabase
                .from('calls')
                .update({
                    status: 'failed',
                    ended_at: new Date().toISOString(),
                    disposition: 'setup_failed',
                    notes: 'Failed: No Ultravox call ID found. This indicates the Ultravox API call failed entirely during call setup.'
                })
                .eq('call_sid', CallSid)
                .eq('organization_id', call.organization_id);
            
            return res.type('text/xml').send('<Response><Say voice="Polly.Joanna">We apologize, but we encountered a technical issue.</Say><Hangup/></Response>');
        }
        
        // Extract relevant data from the webhook body
        const { CallStatus, From, To, CallDuration, AnsweredBy } = req.body;
        const organization_id = call.organization_id; // Get org ID from the call object
        
        logInfo('connect-action', `Processing connect action for CallSid ${CallSid}, Org ${organization_id}`);
        
        // Determine the new transfer status based on CallStatus
        let newTransferStatus = 'in-progress'; // Default
        if (CallStatus === 'completed') {
            newTransferStatus = 'completed';
        } else if (['failed', 'no-answer', 'busy', 'canceled'].includes(CallStatus)) {
            newTransferStatus = 'failed';
        }
        
        // Update the call's transfer status in Supabase
        let updateData = { transfer_status: newTransferStatus };
        
        // For completed transfers, try to set disposition only if it's currently NULL
        if (newTransferStatus === 'completed') {
            // First try to update both transfer_status and disposition (only if disposition is NULL)
            const { data: conditionalUpdate, error: conditionalError } = await supabase
                .from('calls')
                .update({ 
                    transfer_status: newTransferStatus,
                    disposition: 'transferred'
                })
                .eq('call_sid', CallSid)
                .is('disposition', null)
                .select('id');
            
            // If conditional update didn't affect any rows (disposition wasn't NULL), update only transfer_status
            if (!conditionalError && (!conditionalUpdate || conditionalUpdate.length === 0)) {
                const { error: fallbackError } = await supabase
                    .from('calls')
                    .update({ transfer_status: newTransferStatus })
                    .eq('call_sid', CallSid);
                
                if (fallbackError) {
                    logCritical('connect-action', `Error updating transfer status for call ${CallSid}:`, fallbackError);
                    // FIXED: Return TwiML hangup instead of plain text to prevent Twilio fallback
                    const errorTwiml = new VoiceResponse();
                    errorTwiml.hangup();
                    return res.status(200).type('text/xml').send(errorTwiml.toString());
                }
            } else if (conditionalError) {
                logCritical('connect-action', `Error updating call ${CallSid} disposition:`, conditionalError);
                // FIXED: Return TwiML hangup instead of plain text to prevent Twilio fallback
                const errorTwiml = new VoiceResponse();
                errorTwiml.hangup();
                return res.status(200).type('text/xml').send(errorTwiml.toString());
            }
        } else {
            // For non-completed transfers, just update transfer_status
            const { error: updateError } = await supabase
                .from('calls')
                .update(updateData)
                .eq('call_sid', CallSid);
                
            if (updateError) {
                logCritical('connect-action', `Error updating transfer status for call ${CallSid}:`, updateError);
                // FIXED: Return TwiML hangup instead of plain text to prevent Twilio fallback
                const errorTwiml = new VoiceResponse();
                errorTwiml.hangup();
                return res.status(200).type('text/xml').send(errorTwiml.toString());
            }
        }
        
        logInfo('connect-action', `Call ${CallSid} transfer status updated to ${newTransferStatus} in Supabase.`);
        
        // If the transfer is completed or failed, update agent status
        if (newTransferStatus === 'completed' || newTransferStatus === 'failed') {
            if (call.transferred_to) {
                logInfo('connect-action', `Transfer for CallSid ${CallSid} is ${newTransferStatus}. Checking agent status for ${call.transferred_to}.`);
                // Check if the agent has other active transfers
                let hasOtherActiveTransfers = false;
                try {
                    const { data: otherCalls, error: otherCallsError } = await supabase
                        .from('call_transfers')
                        .select('call_sid')
                        .eq('agent_id', call.transferred_to)
                        .eq('organization_id', organization_id)
                        .neq('call_sid', CallSid)
                        .in('transfer_status', ['in-progress'])
                        .filter('transfer_status', 'not.eq', 'completed')
                        .filter('transfer_status', 'not.eq', 'failed')
                        .filter('transfer_status', 'not.eq', 'busy')
                        .filter('transfer_status', 'not.eq', 'no-answer')
                        .filter('transfer_status', 'not.eq', 'canceled');
                    if (!otherCallsError && otherCalls && otherCalls.length > 0) {
                        hasOtherActiveTransfers = true;
                    }
                } catch (err) {
                    logError('connect-action', `Error checking other active transfers for agent ${call.transferred_to}:`, err);
                }
                
                if (!hasOtherActiveTransfers) {
                    logInfo('connect-action', `Agent ${call.transferred_to} has no other active transfers. Setting status to available.`);
                    await callTracker.updateAgentStatus(call.transferred_to, 'available', organization_id);
                } else {
                    logInfo('connect-action', `Agent ${call.transferred_to} still has other active transfers. Not changing status.`);
                }
            } else {
                logWarn('connect-action', `Call ${CallSid} completed/failed but no transferred_to agent found.`);
            }
        }
        
        // If the call was transferred and completed, remove it from the queue
        if (newTransferStatus === 'completed' && call.transfer_status === 'queued') {
            logInfo('connect-action', `Call ${CallSid} completed after being queued. Removing from transfer queue.`);
            callTracker.transferQueueSystem.removeTransfer(CallSid);
        }
        
        // If the call was transferred and completed, insert into transfer_history
        if (newTransferStatus === 'completed' && call.transferred_to) {
            logInfo('connect-action', `Call ${CallSid} completed and transferred. Inserting into transfer history.`);
            await insertTransferHistory(CallSid, call, organization_id);
        }
        
        // Generate TwiML response
        let twiml; // Declare twiml here
        if (newTransferStatus === 'completed') {
            twiml = '<Response><Hangup/></Response>';
        } else if (newTransferStatus === 'failed') {
            // FIXED: Hang up failed transfers instead of using invalid fallback
            logWarn('connect-action', `Transfer for CallSid ${CallSid} failed. Hanging up.`);
            twiml = '<Response><Say voice="Polly.Joanna">The call could not be transferred. Please try again.</Say><Hangup/></Response>';
        } else {
            // FIXED: For in-progress transfers, use valid wsUrl or hang up
            if (wsUrl) {
                logInfo('connect-action', `Transfer for CallSid ${CallSid} is ${newTransferStatus}. Reconnecting to Ultravox stream.`);
                twiml = `<Response><Connect action="${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/connect-action" method="POST"><Stream name="ultravox_stream" url="${wsUrl}" statusCallback="${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/stream-status" statusCallbackMethod="POST"/></Connect></Response>`;
            } else {
                logError('connect-action', `Transfer for CallSid ${CallSid} is ${newTransferStatus} but no valid wsUrl. Hanging up.`);
                twiml = '<Response><Say voice="Polly.Joanna">We encountered a technical issue.</Say><Hangup/></Response>';
            }
        }
        
        res.type('text/xml').send(twiml);
    } catch (error) {
        logError('connect-action', 'Error processing connect action webhook:', {
            error: error.message,
            stack: error.stack,
            CallSid: req.body.CallSid,
            timestamp: new Date().toISOString()
        });
        
        // FIXED: Instead of using invalid fallback URL, gracefully hang up on errors
        const errorTwiml = new VoiceResponse();
        errorTwiml.say({ voice: 'Polly.Joanna' }, 'We apologize, but we encountered a technical issue. Please try your call again later.');
        errorTwiml.hangup();
        
        res.type('text/xml').send(errorTwiml.toString());
    }
});

// Add this after your other middleware
app.use(authenticateToken, leadsRouter);

// Add session tracking middleware globally for authenticated routes
app.use('/api/v1', authenticateToken, trackUserSession);

// Note: Terms & Conditions enforcement is handled by:
// 1. Frontend TermsGate component (blocks UI access until T&C accepted)
// 2. Campaign launch endpoint (validates disclaimer acknowledgement server-side)
// Global middleware removed to avoid duplicate auth issues and deadlock scenarios

// Add the transfers router
app.use('/api/v1', transfersRouter);

// Add endpoint to handle TwiML App status callbacks
app.post('/call-status', (req, res) => {
  try {
    // Log the call status for debugging
    console.log('Call Status Update:', req.body);
    
    // Send a valid response
    res.status(200).type('text/xml').send('<Response></Response>');
  } catch (error) {
    console.error('Error handling call status:', error);
    res.status(500).send('Error handling call status');
  }
});

// NOTE: /twilio-status-callback endpoint removed - all calls now use /api/v1/call-status

/**
 * Analyze campaign call transcript and store results
 * @param {string} callSid - Twilio call SID
 * @param {string} ultravoxCallId - Ultravox call ID
 * @param {string} campaignId - Campaign ID
 * @param {string} organizationId - Organization ID
 */
async function analyzeCampaignCallTranscript(callSid, ultravoxCallId, campaignId, organizationId, retryCount = 0) {
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 30000; // 30 seconds
  
  try {
    console.log(`[Campaign Analysis] Starting analysis for call ${callSid}, campaign ${campaignId} (attempt ${retryCount + 1}/${MAX_RETRIES + 1})`);
    
    // Check if this call is already being analyzed
    if (callsBeingAnalyzed.has(callSid)) {
      console.log(`[Campaign Analysis] Call ${callSid} is already being analyzed, skipping duplicate attempt`);
      return;
    }
    
    // Add to processing set
    callsBeingAnalyzed.add(callSid);
    
    // Check if this call has already been analyzed to prevent duplicates
    const { data: existingCall, error: checkError } = await supabase
      .from('calls')
      .select('analyzed_at, campaign_success')
      .eq('call_sid', callSid)
      .eq('organization_id', organizationId)
      .single();
    
    if (checkError && checkError.code !== 'PGRST116') { // PGRST116 = no rows found
      console.error(`[Campaign Analysis] Error checking existing analysis for call ${callSid}:`, checkError);
      callsBeingAnalyzed.delete(callSid);
      return;
    }
    
    if (existingCall && existingCall.analyzed_at) {
      console.log(`[Campaign Analysis] Call ${callSid} already analyzed at ${existingCall.analyzed_at}, skipping`);
      callsBeingAnalyzed.delete(callSid);
      return;
    }
    
    // Wait a bit for the call to fully complete and transcript to be available
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // Get the Ultravox call transcript using the proper transcript fetching function
    const transcriptResult = await getUltravoxCallTranscript(ultravoxCallId);
    
    if (!transcriptResult || !transcriptResult.transcript) {
      if (retryCount < MAX_RETRIES) {
        console.log(`[Campaign Analysis] No transcript available yet for call ${callSid}, will retry in ${RETRY_DELAY/1000}s (attempt ${retryCount + 1}/${MAX_RETRIES + 1})`);
        
        // Remove from processing set before scheduling retry
        callsBeingAnalyzed.delete(callSid);
        
        // Schedule a retry with incremented retry count
        setTimeout(async () => {
          try {
            await analyzeCampaignCallTranscript(callSid, ultravoxCallId, campaignId, organizationId, retryCount + 1);
          } catch (retryError) {
            console.error(`[Campaign Analysis] Retry ${retryCount + 1} failed for call ${callSid}:`, retryError);
          }
        }, RETRY_DELAY);
        
        return;
      } else {
        console.log(`[Campaign Analysis] Max retries (${MAX_RETRIES}) reached for call ${callSid}, giving up on transcript analysis`);
        callsBeingAnalyzed.delete(callSid);
        return;
      }
    }
    
    console.log(`[Campaign Analysis] Transcript fetched for call ${callSid}: ${transcriptResult.messageCount} messages, ${transcriptResult.transcript.length} characters`);
    
    // Check if transcript is substantial enough to analyze (avoid analyzing very short calls)
    if (transcriptResult.transcript.length < 100) {
      console.log(`[Campaign Analysis] Transcript too short for call ${callSid}, skipping analysis`);
      callsBeingAnalyzed.delete(callSid);
      return;
    }
    
    // Get campaign details to determine campaign type
    // Use service role to bypass RLS (backend operation, not user-facing)
    const campaignService = new CampaignService();
    let campaign;
    try {
      campaign = await campaignService.getCampaign(organizationId, campaignId);
    } catch (campaignError) {
      // Only skip if campaign genuinely doesn't exist (PGRST116 = no rows found or "Campaign not found")
      // Rethrow any other errors (Supabase outages, permission errors, etc.) to surface production issues
      const isCampaignNotFound = 
        campaignError.code === 'PGRST116' || 
        campaignError.message?.includes('Campaign not found') ||
        campaignError.message?.includes('JSON object requested, multiple (or no) rows returned');
      
      if (isCampaignNotFound) {
        console.log(`[Campaign Analysis] Campaign ${campaignId} not found (likely deleted test campaign), skipping analysis for call ${callSid}`);
        callsBeingAnalyzed.delete(callSid);
        return;
      }
      
      // Real error - rethrow to surface production issues
      console.error(`[Campaign Analysis] Failed to fetch campaign ${campaignId} for call ${callSid}:`, campaignError);
      callsBeingAnalyzed.delete(callSid);
      throw campaignError;
    }
    
    const campaignType = campaign.description || 'general'; // Use description as campaign type hint
    
    // Analyze the transcript
    const analysis = await analyzeCampaignTranscript(transcriptResult.transcript, campaignType);
    
    console.log(`[Campaign Analysis] Analysis complete for call ${callSid}: ${analysis.isSuccess ? 'SUCCESS' : 'FAILURE'} (${analysis.confidence}%)`);
    
    // Store the analysis results
    await storeCampaignAnalysis(callSid, ultravoxCallId, analysis, organizationId);
    
    // Update campaign analytics with the new data
    await campaignService.updateCampaignAnalyticsWithSuccessRate(organizationId, campaignId);
    
    console.log(`[Campaign Analysis] Successfully completed analysis and updated analytics for call ${callSid}`);
    
    // Remove from processing set on successful completion
    callsBeingAnalyzed.delete(callSid);
    
  } catch (error) {
    console.error(`[Campaign Analysis] Error analyzing call ${callSid}:`, error);
    // Remove from processing set on error
    callsBeingAnalyzed.delete(callSid);
    throw error;
  }
}

// Update token generation for extension 20
app.get('/api/v1/twilio-token', async (req, res) => {
    try {
        // Check for organization_id in query parameters or headers
        let organization_id = req.query.organization_id;
        
        // If not in query parameters, check headers
        if (!organization_id) {
            organization_id = req.headers['x-organization-id'];
        }
        
        if (!organization_id) {
            console.log('Missing X-Organization-ID header for required route: GET /api/v1/twilio-token');
            return res.status(400).json({ error: 'organization_id is required in query parameters or x-organization-id header' });
        }
        console.log('\n=== Token Generation Request ===');
        console.log('Request URL:', req.url);
        console.log('Query parameters:', req.query);
        console.log('Headers:', {
            ...req.headers,
            host: req.headers.host,
            origin: req.headers.origin,
            referer: req.headers.referer
        });
        
        // Get the agent's email from the query parameters
        const agentEmail = req.query.agentEmail;
        
        if (!agentEmail) {
            console.log('Error: Missing agentEmail in query parameters');
            throw new Error('Agent email is required');
        }
        
        // Look up the agent's extension in Supabase
        const { data: extensionData, error: extensionError } = await supabaseServiceRole
            .from('softphone_extensions')
            .select('client_name, extension')
            .eq('user_email', agentEmail)
            .eq('organization_id', organization_id)
            .single();
            
        if (extensionError || !extensionData) {
            console.error('Supabase error:', extensionError);
            throw new Error('Agent not found in Supabase');
        }
        
        const clientName = extensionData.client_name;
        console.log('Found extension data:', {
            clientName,
            extension: extensionData.extension,
            email: agentEmail
        });
        
        // Fetch the org's TwiML App SID AND Twilio subaccount credentials
        const { data: orgConfig, error: orgConfigError } = await supabaseServiceRole
            .from('organizations')
            .select('twiml_app_sid, twilio_account_sid, twilio_api_key, twilio_api_secret') // Assuming these columns exist
            .eq('id', organization_id)
            .single();

        if (orgConfigError || !orgConfig) {
            console.error(`Error fetching Twilio configuration for organization ${organization_id}:`, orgConfigError || 'Not found');
            throw new Error(`Twilio configuration not found for organization ${organization_id}.`);
        }
        
        const {
            twiml_app_sid: twimlAppSid,
            twilio_account_sid: orgAccountSid,
            twilio_api_key: orgApiKey,
            twilio_api_secret: orgApiSecret
        } = orgConfig;

        if (!twimlAppSid || !orgAccountSid || !orgApiKey || !orgApiSecret) {
            console.error(`Incomplete Twilio configuration for organization ${organization_id}. Missing one or more of: TwiML App SID, Account SID, API Key, API Secret.`);
            throw new Error(`Incomplete Twilio configuration for organization ${organization_id}.`);
        }

        const AccessToken = twilio.jwt.AccessToken;
        const VoiceGrant = AccessToken.VoiceGrant;
    
        // Use organization-specific credentials
        const accountSid = orgAccountSid.trim();
        const apiKey = orgApiKey.trim();
        const apiSecret = orgApiSecret.trim();
    
        // twimlAppSid is already fetched and validated above.
        // No need to re-validate here as it's part of the orgConfig check.
    
        // Log credential format (without exposing actual values)
        console.log('Credential format check:', {
            accountSidLength: accountSid.length,
            accountSidPrefix: accountSid.substring(0, 2),
            apiKeyLength: apiKey.length,
            apiKeyPrefix: apiKey.substring(0, 2),
            apiSecretLength: apiSecret.length,
            twimlAppSidLength: twimlAppSid.length,
            twimlAppSidPrefix: twimlAppSid.substring(0, 2)
        });
    
        // Create a new Access Token with explicit configuration
        const accessToken = new AccessToken(
            accountSid,
            apiKey,
            apiSecret,
            {
                identity: clientName,
                ttl: 3600 // 1 hour
            }
        );
    
        // Create a Voice grant with explicit configuration
        const voiceGrant = new VoiceGrant({
            outgoingApplicationSid: twimlAppSid,
            incomingAllow: true,
            pushCredentialSid: undefined
        });
    
        // Add the grant to the token
        accessToken.addGrant(voiceGrant);
    
        // Generate the token
        const token = accessToken.toJwt();
    
        // Log token details (without exposing the actual token)
        console.log('Token details:', {
            length: token.length,
            identity: clientName,
            grants: accessToken.grants.map(grant => ({
                key: grant.key,
                incomingAllow: grant.incomingAllow,
                outgoingApplicationSid: grant.outgoingApplicationSid
            })),
            ttl: 3600,
            timestamp: new Date().toISOString()
        });
    
        // Send the token and configuration
        res.json({
            token: token,
            identity: clientName,
            twilioConfig: {
                accountSid: accountSid,
                applicationSid: twimlAppSid,
                apiKey: apiKey,
                edge: 'ashburn',
                region: 'us1'
            }
        });
    } catch (error) {
        console.error('Error in token generation:', error);
        res.status(500).json({
            error: 'Failed to generate token',
            message: error.message,
            details: {
                timestamp: new Date().toISOString(),
                stack: error.stack
            }
        });
    }
});

// Add endpoint to manage extensions
app.post('/api/v1/manage-extension', async (req, res) => {
    try {
        console.log('\n=== Manage Extension Request ===');
        console.log('Request headers:', req.headers);
        console.log('Request body:', req.body);

        const middleware_organization_id = req.organization_id; // Use ID from middleware
        const { email, extension } = req.body; // organization_id removed from here

        if (!email || !extension) {
            console.log('Missing email or extension parameters');
            return res.status(400).json({
                error: 'Email and extension are required in the body',
                received: { email, extension }
            });
        }
        if (!middleware_organization_id) {
            console.log('Missing organization_id from X-Organization-ID header');
            return res.status(400).json({ error: 'X-Organization-ID header is required and was not found.' });
        }

        console.log('Processing extension registration:', { email, extension, organization_id: middleware_organization_id });
        const clientName = `client:extension${extension}`;

        // Update Supabase with initial offline status using service role to bypass RLS
        try {
            // First check if the user already exists in this organization
            const { data: existingData, error: existingError } = await supabaseServiceRole
                .from('softphone_extensions')
                .select('*')
                .eq('user_email', email)
                .eq('organization_id', middleware_organization_id)
                .maybeSingle();

            if (existingError) {
                console.error('Error checking for existing extension:', existingError);
                throw existingError;
            }

            let data;
            let error;

            if (existingData) {
                console.log('Existing extension found for this organization, updating:', existingData);
                // Update the existing record
                const { data: updateData, error: updateError } = await supabaseServiceRole
                    .from('softphone_extensions')
                    .update({
                        extension: extension,
                        client_name: clientName,
                        status: 'offline',
                        last_seen: new Date().toISOString()
                    })
                    .eq('user_email', email)
                    .eq('organization_id', middleware_organization_id)
                    .select()
                    .single();
                
                data = updateData;
                error = updateError;
            } else {
                console.log('No existing extension found for this organization, inserting new record');
                // Insert a new record
                const { data: insertData, error: insertError } = await supabaseServiceRole
                    .from('softphone_extensions')
                    .insert({
                        user_email: email,
                        extension: extension,
                        client_name: clientName,
                        status: 'offline',
                        last_seen: new Date().toISOString(),
                        organization_id: middleware_organization_id
                    })
                    .select()
                    .single();
                
                data = insertData;
                error = insertError;
            }

            if (error) {
                console.error('Supabase error:', error);
                throw error;
            }
            console.log('Supabase update successful:', data);

            // Only register the agent with CallTracker if it's a new record
            // This prevents repeated registrations that flood the logs
            if (!existingData) {
                await callTracker.registerAgent(email, extension, middleware_organization_id, 'offline');
                console.log(`New agent ${email} (ext: ${extension}) registered with CallTracker for org ${middleware_organization_id}`);
            } else {
                console.log(`Agent ${email} (ext: ${extension}) already exists in database for org ${middleware_organization_id}, skipping registration`);
            }
            
            console.log('=== Manage Extension Complete ===\n');
            res.json(data);
        } catch (error) {
            console.error('Error managing extension:', {
                message: error.message,
                stack: error.stack,
                timestamp: new Date().toISOString()
            });
            res.status(500).json({
                error: 'Failed to manage extension',
                message: error.message,
                timestamp: new Date().toISOString()
            });
        }
    } catch (error) {
        console.error('Error in manage-extension endpoint:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// Add endpoints for Ultravox tools
app.post('/api/v1/update-interest', async (req, res) => {
    const { callId, organization_id } = req.query;
    const { interestLevel, notes } = req.body;

    if (!organization_id) {
        return res.status(400).json({ error: 'organization_id is required' });
    }

    try {
        let call = callTracker.activeCalls.get(callId);
        
        // 🔧 DATABASE FALLBACK: If call not found in memory (e.g., server restart), check database
        if (!call) {
            console.log(`[UpdateInterest] Call ${callId} not found in memory, checking database...`);
            
            const { data: callRecord, error: dbError } = await supabaseServiceRole
                .from('calls')
                .select('*')
                .or(`call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
                .eq('organization_id', organization_id)
                .maybeSingle();
            
            if (dbError || !callRecord) {
                console.error(`[UpdateInterest] Call not found in database:`, dbError || 'No record found');
                return res.status(404).json({ 
                    success: false,
                    message: 'Call not found - call may have ended or tracking failed'
                });
            }
            
            console.log(`[UpdateInterest] ✅ Found call in database, proceeding with update`);
            // For update-interest, we can update the database directly
            // since this is primarily for potential deals tracking
        }
        
        if (call && call.organization_id !== organization_id) {
            throw new Error('Call not found for this organization');
        }

        // Update call data in memory if available
        if (call) {
            call.interestLevel = interestLevel;
            call.transferNotes = notes;
            callTracker.activeCalls.set(callId, call);
            
            // Broadcast update to clients
            callTracker._broadcastUpdate();
        }
        
        // Always update database to ensure persistence
        // Fetch existing metadata first to merge, not overwrite
        const { data: existingCall, error: fetchError } = await supabaseServiceRole
            .from('calls')
            .select('metadata')
            .or(`call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
            .eq('organization_id', organization_id)
            .maybeSingle();
        
        if (fetchError) {
            console.error('[UpdateInterest] Error fetching existing metadata:', fetchError);
            return res.status(500).json({ 
                success: false,
                error: 'Failed to update interest level',
                message: fetchError.message
            });
        }
        
        // Merge new interest data with existing metadata
        const updatedMetadata = {
            ...(existingCall?.metadata || {}),
            interestLevel,
            transferNotes: notes,
            updatedAt: new Date().toISOString()
        };
        
        const { error: updateError } = await supabaseServiceRole
            .from('calls')
            .update({ metadata: updatedMetadata })
            .or(`call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
            .eq('organization_id', organization_id);
        
        if (updateError) {
            console.error('[UpdateInterest] Error updating metadata:', updateError);
            return res.status(500).json({ 
                success: false,
                error: 'Failed to update interest level',
                message: updateError.message
            });
        }

        res.json({ success: true });
    } catch (error) {
        console.error('Error updating interest level:', error);
        res.status(500).json({ error: error.message });
    }
});

// Transfer deduplication tracker: prevents duplicate transfers for the same call
const transferDeduplicationCache = new Map();
const TRANSFER_DEDUP_WINDOW_MS = 10000; // 10 second window to prevent duplicate transfers

// Transfer initiation endpoint
app.post('/api/v1/initiate-transfer', async (req, res) => {
    // Initialize transfer event logging
    const transferEventStart = Date.now();
    const timings = {};
    let transferEventId = null;
    let phoneBookMatch = null;
    let receptionistConfigId = null;
    let aiAgentId = null;
    let userId = null; // For user-based transfers
    let zoomChannelMetadata = null; // For Zoom channel transfers
    
    try {
        // Extract callId and fields from request body - including new target and transfer_notes fields
        const { callId: requestedCallId, reason, notes, target, transfer_notes, conversationSummary, leadName, organization_id: provided_org_id, transfer_mode, transfer_number } = req.body;

        let organization_id = provided_org_id;
        
        console.log('\n=== 📞 TRANSFER INITIATION REQUEST ===');
        console.log('🔍 Transfer request details:', {
            requestedCallId,
            reason,
            notes,
            target,
            transfer_notes,
            leadName: leadName || 'NOT PROVIDED',
            organization_id,
            transfer_mode: transfer_mode || 'NOT PROVIDED',
            transfer_number: transfer_number || 'NOT PROVIDED',
            timestamp: new Date().toISOString(),
            requestBody: req.body
        });
        
        // Log transfer mode for debugging phone transfer issues
        if (transfer_mode === 'phone') {
            console.log('📱 PHONE TRANSFER REQUESTED:', {
                transfer_number,
                callId: requestedCallId,
                target,
                note: 'This should trigger Twilio <Dial> in connect-action webhook'
            });
        } else if (transfer_mode === 'softphone') {
            console.log('💻 SOFTPHONE TRANSFER REQUESTED:', {
                callId: requestedCallId,
                target,
                note: 'This should create AI-to-AI connection with joinUrl'
            });
        }
        
        // DEDUPLICATION CHECK: Prevent duplicate transfers for the same call
        const dedupKey = `${requestedCallId}_${target}`;
        const lastTransferTime = transferDeduplicationCache.get(dedupKey);
        const now = Date.now();
        
        if (lastTransferTime && (now - lastTransferTime) < TRANSFER_DEDUP_WINDOW_MS) {
            const timeSinceLastTransfer = now - lastTransferTime;
            console.log('🛑 DUPLICATE TRANSFER BLOCKED:', {
                callId: requestedCallId,
                target,
                timeSinceLastTransfer: `${timeSinceLastTransfer}ms`,
                dedupWindow: `${TRANSFER_DEDUP_WINDOW_MS}ms`,
                message: 'Transfer already in progress for this call and target'
            });
            
            return res.status(409).json({ 
                error: 'Transfer already in progress',
                message: `This call is already being transferred to ${target || 'the requested destination'}. Please wait.`,
                timeSinceLastTransfer: timeSinceLastTransfer
            });
        }
        
        // Record this transfer attempt
        transferDeduplicationCache.set(dedupKey, now);
        
        // Clean up old entries from cache (prevent memory leak)
        for (const [key, timestamp] of transferDeduplicationCache.entries()) {
            if (now - timestamp > TRANSFER_DEDUP_WINDOW_MS) {
                transferDeduplicationCache.delete(key);
            }
        }

        // Log current active calls for debugging
        const trackerCalls = Array.from(callTracker.activeCalls.keys());
        const autodialerCalls = autodialer.activeCalls ? Object.keys(autodialer.activeCalls) : [];
        
        console.log('Currently active calls:', {
            trackerCallsCount: trackerCalls.length,
            trackerCalls,
            autodialerCallsCount: autodialerCalls.length,
            autodialerCalls,
            timestamp: new Date().toISOString()
        });

        // Check if the callId is valid
        let callId = requestedCallId;
        
        // Basic validation
        if (!callId) {
            return res.status(400).json({ 
                error: 'Missing callId',
                message: 'The callId parameter is required for initiating a transfer.'
            });
        }
        
        // Validate Call SID format - must be CA followed by 32 hex chars
        const validCallIdPattern = /^CA[a-f0-9]{32}$/;
        
        // Validate UUID format for Ultravox callId - 8-4-4-4-12 hex chars
        const validUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        
        // If it's not a Twilio Call SID format
        if (!validCallIdPattern.test(callId)) {
            console.log('Non-Twilio call ID format detected:', {
                callId,
                isUuid: validUuidPattern.test(callId),
                timestamp: new Date().toISOString()
            });
            
            try {
                // If organization_id is not provided and this is an Ultravox call, fetch it from call details
                if (!organization_id && validUuidPattern.test(callId)) {
                    console.log('Fetching Ultravox call details to extract organization_id...');
                    try {
                        const ultravoxCallDetails = await getUltravoxCallDetails(callId);
                        if (ultravoxCallDetails?.metadata?.db_organization_id) {
                            organization_id = ultravoxCallDetails.metadata.db_organization_id;
                            console.log(`Extracted organization_id ${organization_id} from Ultravox call metadata`);
                        } else {
                            console.error('Could not extract organization_id from Ultravox call metadata');
                            return res.status(400).json({ error: 'organization_id is required and could not be extracted from call metadata' });
                        }
                    } catch (error) {
                        console.error('Error fetching Ultravox call details:', error);
                        return res.status(500).json({ error: 'Failed to fetch call details' });
                    }
                }
                
                // Validate organization_id is present now
                if (!organization_id) {
                    return res.status(400).json({ error: 'organization_id is required' });
                }
                
                // Attempt to initiate transfer using the potentially Ultravox ID
                // The enhanced initiateTransfer method will handle the mapping internally
                console.log('Attempting transfer with potential Ultravox call ID:', callId);
                
                // Try to get transfer settings - priority order:
                // 1. Request body parameters
                // 2. Call record in database
                // 3. Campaign settings
                // 4. Defaults
                let transferMode = transfer_mode;
                let transferNumber = transfer_number;
                
                // If not provided in request, check call record
                if (!transferMode || !transferNumber) {
                    try {
                        console.log('🔍 TRANSFER SETTINGS LOOKUP: Querying call record:', {
                            callId,
                            organization_id,
                            lookingFor: 'transfer_mode, transfer_number, caller_id_mode, campaign_id, lead_id'
                        });
                        
                        // First try to get from calls table using either Twilio SID or Ultravox ID
                        // Use service role client to bypass RLS (same as AMD webhook)
                        const { data: callRecord, error: callRecordError } = await supabaseServiceRole
                            .from('calls')
                            .select('transfer_mode, transfer_number, campaign_id, lead_id, caller_id_mode')
                            .or(`call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
                            .eq('organization_id', organization_id)
                            .maybeSingle();
                        
                        if (callRecordError) {
                            console.log('❌ TRANSFER SETTINGS LOOKUP: Error querying call record:', callRecordError);
                        } else if (callRecord) {
                            transferMode = transferMode || callRecord.transfer_mode;
                            transferNumber = transferNumber || callRecord.transfer_number;
                            
                            console.log('✅ TRANSFER SETTINGS LOOKUP: Found settings in call record:', { 
                                transferMode, 
                                transferNumber,
                                callerIdMode: callRecord.caller_id_mode,
                                campaignId: callRecord.campaign_id,
                                source: 'calls_table_direct'
                            });
                        } else {
                            console.log('⚠️ TRANSFER SETTINGS LOOKUP: No call record found for callId:', callId);
                        }
                    } catch (err) {
                        console.log('❌ TRANSFER SETTINGS LOOKUP: Exception:', err.message);
                    }
                }
                
                // If still not found, try campaign settings by querying database directly
                if (!transferMode || !transferNumber) {
                    try {
                        console.log('🔍 CAMPAIGN SETTINGS FALLBACK: Querying for campaign transfer settings:', { callId, organization_id });
                        
                        // Query call record to get campaign_id (search by both Twilio SID and Ultravox ID)
                        // Use service role client to bypass RLS
                        const { data: callRecord, error: callError } = await supabaseServiceRole
                            .from('calls')
                            .select('campaign_id, lead_id, call_sid, ultravox_call_id')
                            .or(`call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
                            .eq('organization_id', organization_id)
                            .maybeSingle();
                        
                        if (callError) {
                            console.error('❌ CAMPAIGN SETTINGS FALLBACK: Error fetching call record:', callError);
                            // Continue with transfer using defaults rather than failing completely
                        } else if (!callRecord) {
                            console.log('⚠️ CAMPAIGN SETTINGS FALLBACK: No call record found');
                        } else {
                            console.log('✅ CAMPAIGN SETTINGS FALLBACK: Call record found:', { 
                                campaign_id: callRecord?.campaign_id, 
                                lead_id: callRecord?.lead_id,
                                call_sid: callRecord?.call_sid,
                                ultravox_call_id: callRecord?.ultravox_call_id
                            });
                            
                            if (callRecord?.campaign_id) {
                                // Fetch campaign transfer settings
                                const { data: campaign, error: campaignError } = await supabase
                                    .from('campaigns')
                                    .select('transfer_mode, transfer_phone_number, caller_id_mode')
                                    .eq('id', callRecord.campaign_id)
                                    .eq('organization_id', organization_id)
                                    .single();
                                
                                if (campaignError) {
                                    console.error('❌ Error fetching campaign transfer settings:', campaignError);
                                    // Continue with transfer using defaults
                                } else if (campaign) {
                                    transferMode = transferMode || campaign.transfer_mode;
                                    transferNumber = transferNumber || campaign.transfer_phone_number;
                                    const callerIdMode = campaign.caller_id_mode || 'lojiq_number';
                                    
                                    console.log('✅ Found campaign transfer settings:', { 
                                        transferMode, 
                                        transferNumber, 
                                        callerIdMode,
                                        campaignId: callRecord.campaign_id
                                    });
                                    
                                    // Update call record with campaign transfer settings
                                    // Note: caller_id_mode update will work after migration adds the column
                                    try {
                                        console.log('📝 CAMPAIGN SETTINGS FALLBACK: Updating call record with settings:', {
                                            transfer_mode: transferMode,
                                            transfer_number: transferNumber,
                                            caller_id_mode: callerIdMode
                                        });
                                        
                                        const updateData = {
                                            transfer_mode: transferMode,
                                            transfer_number: transferNumber
                                        };
                                        
                                        // Try to update caller_id_mode - will work after migration
                                        // Wrapped in try-catch so it doesn't fail before migration
                                        if (callerIdMode) {
                                            updateData.caller_id_mode = callerIdMode;
                                        }
                                        
                                        const { error: updateError } = await supabase
                                            .from('calls')
                                            .update(updateData)
                                            .or(`call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
                                            .eq('organization_id', organization_id);
                                        
                                        if (updateError) {
                                            // Log but don't fail - caller_id_mode column may not exist yet
                                            console.log('⚠️ CAMPAIGN SETTINGS FALLBACK: Error updating call record (may be expected before migration):', {
                                                error: updateError.message,
                                                code: updateError.code,
                                                note: 'This is expected if caller_id_mode column does not exist yet'
                                            });
                                        } else {
                                            console.log('✅ CAMPAIGN SETTINGS FALLBACK: Successfully updated call record with transfer settings');
                                        }
                                    } catch (updateErr) {
                                        console.error('❌ CAMPAIGN SETTINGS FALLBACK: Exception updating call record:', updateErr);
                                    }
                                    
                                    // Store caller_id_mode in activeCalls if available
                                    const tempCall = callTracker.activeCalls.get(callId);
                                    if (tempCall) {
                                        tempCall.callerIdMode = callerIdMode;
                                        callTracker.activeCalls.set(callId, tempCall);
                                    }
                                }
                            } else {
                                console.log('ℹ️ No campaign_id found for this call');
                            }
                        }
                    } catch (err) {
                        console.error('❌ Exception fetching campaign settings:', err);
                        // Continue with transfer using defaults rather than failing
                    }
                }
                
                // NEW: Enhanced phone book lookup for receptionist calls using target and transfer_notes
                // Use target field for phone book lookup if provided, otherwise fall back to reason
                const phoneBookQuery = target || reason;
                // Run phone book lookup when transfer mode is not set (receptionist calls leave it null)
                if (!transferMode && phoneBookQuery) {
                    console.log('Checking if this is a receptionist call for phone book lookup:', {
                        callId,
                        reason,
                        target,
                        transfer_notes,
                        phoneBookQuery,
                        organization_id,
                        timestamp: new Date().toISOString()
                    });
                    
                    try {
                        // Check if this call is associated with a receptionist by getting call record
                        console.log('🔍 PHONE BOOK: Looking up call record:', {
                            searchCallId: callId,
                            organization_id,
                            phoneBookQuery,
                            timestamp: new Date().toISOString()
                        });
                        
                        // First try to map Ultravox ID to Twilio SID, then search by Twilio SID
                        let searchCallSid = callId;
                        if (callTracker.ultravoxToTwilioMap && callTracker.ultravoxToTwilioMap.has(callId)) {
                            searchCallSid = callTracker.ultravoxToTwilioMap.get(callId);
                            console.log('🔍 PHONE BOOK: Mapped Ultravox ID to Twilio SID:', {
                                ultravoxId: callId,
                                twilioSid: searchCallSid
                            });
                        }
                        
                        // Fast retry mechanism with 200ms total timeout (Ultravox requires <2.5s response)
                        let callRecord = null;
                        let callError = null;
                        const maxRetries = 2;  // Reduced from 3
                        const retryDelay = 100;  // 100ms instead of 1000ms
                        
                        for (let attempt = 1; attempt <= maxRetries; attempt++) {
                            console.log(`🔍 PHONE BOOK: Call record lookup attempt ${attempt}/${maxRetries}:`, {
                                searchCallSid,
                                organization_id
                            });
                            
                            // Use supabaseServiceRole to ensure we can read call records (RLS bypass)
                            const { data, error } = await supabaseServiceRole
                                .from('calls')
                                .select('call_sid, ultravox_call_id, metadata, status, created_at')
                                .eq('call_sid', searchCallSid)  // Search by Twilio SID specifically
                                .eq('organization_id', organization_id)
                                .maybeSingle();  // Handle no records gracefully
                            
                            callRecord = data;
                            callError = error;
                            
                            if (callRecord || attempt === maxRetries) {
                                break;
                            }
                            
                            // Fast retry: only 100ms wait (total retry time: 200ms vs old 3000ms)
                            console.log(`🔍 PHONE BOOK: Call record not found on attempt ${attempt}, retrying in ${retryDelay}ms...`);
                            await new Promise(resolve => setTimeout(resolve, retryDelay));
                        }
                        
                        console.log('🔍 PHONE BOOK: Call record lookup result:', {
                            searchedBy: 'twilio_call_sid',
                            searchCallSid: searchCallSid,
                            found: !!callRecord,
                            error: callError?.message || 'none',
                            callRecord: callRecord || 'not found',
                            attempts: maxRetries
                        });
                        
                        if (!callError && callRecord) {
                            // 🚨 STALE CALL PROTECTION: Validate call is still in active state
                            // Reject transfers on calls that have already ended or failed
                            const terminalStatuses = ['completed', 'failed', 'no-answer', 'busy', 'canceled'];
                            if (terminalStatuses.includes(callRecord.status)) {
                                console.error(`🛑 STALE TRANSFER REJECTED: Call ${searchCallSid} is in terminal status '${callRecord.status}'`, {
                                    call_sid: searchCallSid,
                                    status: callRecord.status,
                                    created_at: callRecord.created_at,
                                    organization_id,
                                    requested_callId: callId,
                                    note: 'Cannot transfer a call that has already ended'
                                });
                                
                                return res.status(409).json({
                                    error: 'Call already ended',
                                    message: `This call has already ended with status '${callRecord.status}'. Transfers cannot be initiated on completed calls.`,
                                    callStatus: callRecord.status
                                });
                            }
                            
                            // Get ai_agent_id from metadata
                            aiAgentId = callRecord.metadata?.ai_agent_id || callRecord.metadata?.leadData?.ai_agent_id;
                            
                            console.log('🔍 PHONE BOOK: Found call record for phone book lookup:', {
                                callSid: callRecord.call_sid,
                                ultravoxCallId: callRecord.ultravox_call_id,
                                status: callRecord.status,
                                hasMetadata: !!callRecord.metadata,
                                metadataKeys: callRecord.metadata ? Object.keys(callRecord.metadata) : 'no metadata',
                                aiAgentId: aiAgentId,
                                fullMetadata: callRecord.metadata
                            });
                            
                            // Check if this call has a receptionist AI agent
                            let isReceptionistCall = false;
                            
                            if (aiAgentId) {
                                const { data: aiAgent, error: agentError } = await supabaseServiceRole
                                    .from('ai_agents')
                                    .select('agent_role, agent_type')
                                    .eq('agent_id', aiAgentId)
                                    .eq('organization_id', organization_id)
                                    .single();
                                
                                if (!agentError && aiAgent) {
                                    isReceptionistCall = aiAgent.agent_role === 'RECEPTIONIST' || aiAgent.agent_type === 'receptionist';
                                    
                                    // Get receptionist config ID from receptionist_configs table
                                    if (isReceptionistCall) {
                                        console.log('🔍 PHONE BOOK: Looking up receptionist config:', {
                                            agentId: aiAgentId,
                                            organization_id,
                                            timestamp: new Date().toISOString()
                                        });
                                        
                                        const { data: receptionistConfig, error: configError } = await supabaseServiceRole
                                            .from('receptionist_configs')
                                            .select('id')
                                            .eq('agent_id', aiAgentId)
                                            .eq('organization_id', organization_id)
                                            .single();
                                        
                                        console.log('🔍 PHONE BOOK: Receptionist config lookup result:', {
                                            found: !!receptionistConfig,
                                            configId: receptionistConfig?.id || 'not found',
                                            error: configError?.message || 'none',
                                            agentId: aiAgentId,
                                            organization_id
                                        });
                                        
                                        if (!configError && receptionistConfig) {
                                            receptionistConfigId = receptionistConfig.id;
                                        } else if (configError) {
                                            console.error('🔍 PHONE BOOK: Error looking up receptionist config:', configError);
                                        }
                                    }
                                    
                                    console.log('AI agent details for phone book lookup:', {
                                        agentId: aiAgentId,
                                        agentRole: aiAgent.agent_role,
                                        agentType: aiAgent.agent_type,
                                        isReceptionistCall,
                                        receptionistConfigId
                                    });
                                }
                            }
                            
                            // If this is a receptionist call, attempt phone book lookup
                            if (isReceptionistCall && receptionistConfigId) {
                                console.log('🔍 PHONE BOOK: Performing phone book lookup for receptionist call:', {
                                    query: phoneBookQuery,
                                    target,
                                    reason,
                                    receptionistConfigId,
                                    organization_id
                                });
                                
                                try {
                                    const phoneBookStart = Date.now();
                                    phoneBookMatch = await PhoneBookService.resolveTransferTarget(
                                        phoneBookQuery,
                                        organization_id,
                                        receptionistConfigId,
                                        transfer_notes // Pass transfer notes for human_request filtering
                                    );
                                    timings.phoneBookLookup = Date.now() - phoneBookStart;
                                    
                                    if (phoneBookMatch) {
                                        // Use phone book's transfer mode configuration (phone/user/zoom_channel/softphone)
                                        transferMode = phoneBookMatch.transferMode || 'phone';
                                        transferNumber = phoneBookMatch.phoneNumber;
                                        
                                        // For Zoom channel transfers, store channel metadata
                                        if (phoneBookMatch.transferMode === 'zoom_channel') {
                                            zoomChannelMetadata = {
                                                channelName: phoneBookMatch.zoomChannelName,
                                                channelId: phoneBookMatch.zoomChannelId,
                                                channelType: phoneBookMatch.zoomChannelType,
                                                displayName: phoneBookMatch.zoomChannelDisplayName
                                            };
                                        }
                                        
                                        // For user transfers, we'll need the userId (add to phone book result if needed)
                                        if (phoneBookMatch.transferMode === 'user' && phoneBookMatch.userId) {
                                            userId = phoneBookMatch.userId;
                                        }
                                        
                                        console.log('✅ PHONE BOOK MATCH FOUND:', {
                                            contactName: phoneBookMatch.name,
                                            phoneNumber: phoneBookMatch.phoneNumber,
                                            department: phoneBookMatch.department,
                                            transferMode: phoneBookMatch.transferMode,
                                            isEmergency: phoneBookMatch.isEmergency,
                                            query: phoneBookQuery,
                                            targetField: target,
                                            reasonField: reason
                                        });
                                        
                                        // Log the successful phone book resolution
                                        console.log('✅ PHONE BOOK TRANSFER: Resolved transfer target', {
                                            originalQuery: phoneBookQuery,
                                            targetField: target,
                                            reasonField: reason,
                                            resolvedContact: phoneBookMatch.name,
                                            phoneNumber: phoneBookMatch.phoneNumber,
                                            department: phoneBookMatch.department,
                                            contactId: phoneBookMatch.contactId,
                                            isEmergency: phoneBookMatch.isEmergency,
                                            callId,
                                            organization_id,
                                            timestamp: new Date().toISOString()
                                        });
                                    } else {
                                        console.log('❌ PHONE BOOK: No match found for receptionist transfer:', {
                                            query: phoneBookQuery,
                                            target,
                                            reason,
                                            receptionistConfigId,
                                            organization_id,
                                            willFallbackTo: 'softphone transfer'
                                        });
                                    }
                                } catch (phoneBookError) {
                                    console.error('❌ PHONE BOOK: Error during phone book lookup:', {
                                        error: phoneBookError.message,
                                        query: phoneBookQuery,
                                        target,
                                        reason,
                                        receptionistConfigId,
                                        organization_id,
                                        willFallbackTo: 'softphone transfer'
                                    });
                                    // Continue with fallback logic - don't let phone book errors break transfers
                                }
                            } else {
                                console.log('ℹ️ PHONE BOOK: Not a receptionist call, skipping phone book lookup:', {
                                    isReceptionistCall,
                                    receptionistConfigId,
                                    aiAgentId
                                });
                            }
                        }
                    } catch (error) {
                        console.error('❌ PHONE BOOK: Error checking call record for phone book lookup:', {
                            error: error.message,
                            callId,
                            organization_id
                        });
                        // Continue with existing logic on error
                    }
                }
                
                // Final defaults (after phone book lookup)
                transferMode = transferMode || 'softphone';
                transferNumber = transferNumber || null;
                
                // Validate that we have required data for each transfer mode
                console.log('🔍 TRANSFER VALIDATION: Checking transfer mode and required data:', {
                    transferMode,
                    transferNumber,
                    hasZoomMetadata: !!zoomChannelMetadata,
                    hasUserId: !!userId,
                    callId
                });
                
                // Validate transfer mode has required data
                if (transferMode === 'phone' && !transferNumber) {
                    console.warn('⚠️ TRANSFER VALIDATION: Phone transfer mode requires phone number, falling back to softphone', {
                        transferMode,
                        transferNumber,
                        callId
                    });
                    transferMode = 'softphone';
                } else if (transferMode === 'user' && !userId) {
                    console.warn('⚠️ TRANSFER VALIDATION: User transfer mode requires userId, falling back to softphone', {
                        transferMode,
                        userId,
                        callId
                    });
                    transferMode = 'softphone';
                } else if (transferMode === 'zoom_channel' && !zoomChannelMetadata) {
                    console.warn('⚠️ TRANSFER VALIDATION: Zoom channel transfer mode requires metadata, falling back to softphone', {
                        transferMode,
                        hasZoomMetadata: !!zoomChannelMetadata,
                        callId
                    });
                    transferMode = 'softphone';
                }

                // Use transfer_notes if provided, otherwise fall back to notes or reason
                const transferNotes = transfer_notes || notes || reason;
                
                // WARM TRANSFER CHECK: If transfer mode is phone and campaign has warm_transfer_enabled
                // Use warm transfer flow instead of blind transfer
                // V2 is faster with lead in conference (muted) during briefing
                let useWarmTransfer = false;
                let useWarmTransferV2 = false;
                let warmTransferCampaignId = null;
                let warmTransferLeadData = null;
                
                if (transferMode === 'phone' && transferNumber) {
                    try {
                        // Get call record to find campaign_id
                        console.log('🔍 WARM TRANSFER LOOKUP: Starting call record lookup', {
                            callId,
                            organization_id,
                            transferMode,
                            transferNumber
                        });
                        
                        // Try primary lookup by call_sid or ultravox_call_id
                        // Use separate queries for better reliability with UUID types
                        let callRecordForWarm = null;
                        let callLookupError = null;
                        
                        // First try by ultravox_call_id (most common for AI-initiated transfers)
                        const { data: ultravoxResult, error: ultravoxError } = await supabaseServiceRole
                            .from('calls')
                            .select('campaign_id, lead_id, ultravox_call_id, call_sid, organization_id')
                            .eq('ultravox_call_id', callId)
                            .maybeSingle();
                        
                        console.log('🔍 WARM TRANSFER LOOKUP: Ultravox ID lookup result', {
                            queryCallId: callId,
                            found: !!ultravoxResult,
                            lead_id: ultravoxResult?.lead_id || 'NULL',
                            organization_id_match: ultravoxResult?.organization_id === organization_id,
                            result_org_id: ultravoxResult?.organization_id || 'NULL',
                            filter_org_id: organization_id,
                            error: ultravoxError?.message || null
                        });
                        
                        if (ultravoxResult && ultravoxResult.organization_id === organization_id) {
                            callRecordForWarm = ultravoxResult;
                        } else if (!ultravoxResult) {
                            // Try by call_sid as fallback
                            const { data: sidResult, error: sidError } = await supabaseServiceRole
                                .from('calls')
                                .select('campaign_id, lead_id, ultravox_call_id, call_sid, organization_id')
                                .eq('call_sid', callId)
                                .maybeSingle();
                            
                            console.log('🔍 WARM TRANSFER LOOKUP: Call SID lookup result', {
                                queryCallId: callId,
                                found: !!sidResult,
                                lead_id: sidResult?.lead_id || 'NULL',
                                organization_id_match: sidResult?.organization_id === organization_id,
                                error: sidError?.message || null
                            });
                            
                            if (sidResult && sidResult.organization_id === organization_id) {
                                callRecordForWarm = sidResult;
                            }
                            callLookupError = sidError;
                        }
                        
                        console.log('🔍 WARM TRANSFER LOOKUP: Final lookup result', {
                            found: !!callRecordForWarm,
                            lead_id: callRecordForWarm?.lead_id || 'NULL',
                            campaign_id: callRecordForWarm?.campaign_id || 'NULL',
                            ultravox_call_id: callRecordForWarm?.ultravox_call_id || 'NULL',
                            call_sid: callRecordForWarm?.call_sid || 'NULL',
                            lookupError: callLookupError?.message || null
                        });
                        
                        // If primary lookup failed, try fallback using callTracker mapping
                        if (!callRecordForWarm && callTracker.ultravoxToTwilioMap?.has(callId)) {
                            const mappedTwilioSid = callTracker.ultravoxToTwilioMap.get(callId);
                            console.log('🔍 WARM TRANSFER LOOKUP: Trying fallback with mapped Twilio SID', {
                                originalCallId: callId,
                                mappedTwilioSid
                            });
                            
                            const { data: fallbackResult, error: fallbackError } = await supabaseServiceRole
                                .from('calls')
                                .select('campaign_id, lead_id, ultravox_call_id, call_sid')
                                .eq('call_sid', mappedTwilioSid)
                                .eq('organization_id', organization_id)
                                .maybeSingle();
                            
                            if (fallbackResult) {
                                callRecordForWarm = fallbackResult;
                                console.log('🔍 WARM TRANSFER LOOKUP: Fallback lookup succeeded', {
                                    lead_id: callRecordForWarm?.lead_id || 'NULL',
                                    campaign_id: callRecordForWarm?.campaign_id || 'NULL'
                                });
                            } else {
                                console.log('🔍 WARM TRANSFER LOOKUP: Fallback lookup also failed', {
                                    fallbackError: fallbackError?.message || null
                                });
                            }
                        }
                        
                        // Log if all lookups failed (don't use risky non-deterministic fallbacks)
                        if (!callRecordForWarm) {
                            console.log('🔍 WARM TRANSFER LOOKUP: All deterministic lookups failed', {
                                callId,
                                organization_id,
                                note: 'No fallback used - only deterministic lookups are safe'
                            });
                        }
                        
                        if (callRecordForWarm?.campaign_id) {
                            // Check if campaign has warm_transfer_enabled or warm_transfer_v2_enabled
                            const { data: warmCampaign, error: warmCampaignError } = await supabaseServiceRole
                                .from('campaigns')
                                .select('warm_transfer_enabled, warm_transfer_v2_enabled, name')
                                .eq('id', callRecordForWarm.campaign_id)
                                .eq('organization_id', organization_id)
                                .single();
                            
                            // Debug log to diagnose warm transfer issues
                            console.log('[WHISPER] Warm transfer check result:', {
                                campaignId: callRecordForWarm.campaign_id,
                                campaignName: warmCampaign?.name,
                                warm_transfer_enabled: warmCampaign?.warm_transfer_enabled,
                                warm_transfer_v2_enabled: warmCampaign?.warm_transfer_v2_enabled,
                                queryError: warmCampaignError?.message || null
                            });
                            
                            // V2 takes priority if enabled
                            if (warmCampaign?.warm_transfer_v2_enabled === true) {
                                useWarmTransfer = true;
                                useWarmTransferV2 = true;
                                warmTransferCampaignId = callRecordForWarm.campaign_id;
                                
                                // Get lead data for V2 as well
                                if (callRecordForWarm.lead_id) {
                                    const { data: leadRecordV2 } = await supabaseServiceRole
                                        .from('leads')
                                        .select('id, full_name, phone_number, email_address')
                                        .eq('id', callRecordForWarm.lead_id)
                                        .single();
                                    if (leadRecordV2) {
                                        warmTransferLeadData = leadRecordV2;
                                    }
                                }
                                
                                console.log('🔥 WARM TRANSFER V2: Campaign has V2 warm transfer enabled', {
                                    campaignId: warmTransferCampaignId,
                                    callId,
                                    transferNumber,
                                    hasLeadData: !!warmTransferLeadData,
                                    leadName: warmTransferLeadData?.full_name || 'NO LEAD DATA'
                                });
                            } else if (warmCampaign?.warm_transfer_enabled === true) {
                                useWarmTransfer = true;
                                warmTransferCampaignId = callRecordForWarm.campaign_id;
                                
                                // Get lead data if available - query the leads table with correct columns
                                if (callRecordForWarm.lead_id) {
                                    console.log('🔍 WARM TRANSFER LOOKUP: Fetching lead data', {
                                        lead_id: callRecordForWarm.lead_id
                                    });
                                    
                                    const { data: leadRecord, error: leadLookupError } = await supabaseServiceRole
                                        .from('leads')
                                        .select('id, full_name, phone_number, email_address')
                                        .eq('id', callRecordForWarm.lead_id)
                                        .single();
                                    
                                    console.log('🔍 WARM TRANSFER LOOKUP: Lead lookup result', {
                                        found: !!leadRecord,
                                        lead_id: leadRecord?.id || 'NULL',
                                        full_name: leadRecord?.full_name || 'NULL',
                                        lookupError: leadLookupError?.message || null
                                    });
                                    
                                    if (leadRecord) {
                                        warmTransferLeadData = leadRecord;
                                        console.log('🔍 WARM TRANSFER: Lead data fetched for whisper', {
                                            leadId: callRecordForWarm.lead_id,
                                            fullName: leadRecord.full_name || 'NULL'
                                        });
                                    } else {
                                        console.log('🔍 WARM TRANSFER: No lead record found', {
                                            leadId: callRecordForWarm.lead_id
                                        });
                                    }
                                } else {
                                    console.log('🔍 WARM TRANSFER LOOKUP: No lead_id on call record - cannot fetch lead data');
                                }
                                
                                console.log('🔥 WARM TRANSFER: Campaign has warm transfer enabled', {
                                    campaignId: warmTransferCampaignId,
                                    callId,
                                    transferNumber,
                                    hasLeadData: !!warmTransferLeadData,
                                    leadName: warmTransferLeadData?.full_name || 'NO LEAD DATA'
                                });
                            }
                        }
                    } catch (warmCheckErr) {
                        console.error('Error checking warm transfer eligibility:', warmCheckErr.message);
                        // Continue with blind transfer on error
                    }
                }
                
                let transferResult;
                
                if (useWarmTransfer && warmTransferCampaignId) {
                    // Use warm transfer orchestrator (V1 or V2)
                    const transferVersion = useWarmTransferV2 ? 'V2' : 'V1';
                    console.log(`🔥 WARM TRANSFER: Initiating ${transferVersion} warm transfer flow`);
                    
                    try {
                        // Get Twilio call SID (may need to map from Ultravox ID)
                        let twilioCallSid = callId;
                        if (validUuidPattern.test(callId)) {
                            // This is an Ultravox ID, try to get Twilio SID
                            if (callTracker.ultravoxToTwilioMap?.has(callId)) {
                                twilioCallSid = callTracker.ultravoxToTwilioMap.get(callId);
                            } else {
                                // Query database for Twilio SID
                                const { data: sidRecord } = await supabaseServiceRole
                                    .from('calls')
                                    .select('call_sid')
                                    .eq('ultravox_call_id', callId)
                                    .single();
                                if (sidRecord?.call_sid) {
                                    twilioCallSid = sidRecord.call_sid;
                                }
                            }
                        }
                        
                        // Choose V2 or V1 based on campaign setting
                        const warmResult = useWarmTransferV2 
                            ? await warmTransferOrchestrator.initiateWarmTransferV2({
                                callSid: twilioCallSid,
                                ultravoxCallId: validUuidPattern.test(callId) ? callId : null,
                                organizationId: organization_id,
                                campaignId: warmTransferCampaignId,
                                leadData: warmTransferLeadData,
                                transferNumber: transferNumber,
                                transferReason: reason,
                                transferNotes: transferNotes,
                                conversationSummary: conversationSummary,
                                aiProvidedLeadName: leadName
                            })
                            : await warmTransferOrchestrator.initiateWarmTransfer({
                                callSid: twilioCallSid,
                                ultravoxCallId: validUuidPattern.test(callId) ? callId : null,
                                organizationId: organization_id,
                                campaignId: warmTransferCampaignId,
                                leadData: warmTransferLeadData,
                                transferNumber: transferNumber,
                                transferReason: reason,
                                transferNotes: transferNotes,
                                conversationSummary: conversationSummary,
                                aiProvidedLeadName: leadName
                            });
                        
                        if (warmResult.useBlindTransfer) {
                            // Warm transfer not enabled or failed, fall back to blind transfer
                            console.log('🔄 WARM TRANSFER: Falling back to blind transfer');
                            transferResult = await callTracker.initiateTransfer(
                                callId,
                                null,
                                transferNotes,
                                organization_id,
                                transferMode,
                                transferNumber
                            );
                        } else {
                            // Warm transfer initiated successfully
                            transferResult = {
                                success: true,
                                transferId: warmResult.transferId,
                                status: 'warm_transfer_initiated',
                                phase: warmResult.phase,
                                conferenceName: warmResult.conferenceName
                            };
                        }
                    } catch (warmTransferError) {
                        // Warm transfer failed, fall back to blind transfer
                        console.error('🔄 WARM TRANSFER ERROR: Falling back to blind transfer:', warmTransferError.message);
                        transferResult = await callTracker.initiateTransfer(
                            callId,
                            null,
                            transferNotes,
                            organization_id,
                            transferMode,
                            transferNumber
                        );
                    }
                } else {
                    // Use standard blind transfer
                    transferResult = await callTracker.initiateTransfer(
                        callId,
                        null, // Don't specify an agent, let the queue system handle it
                        transferNotes,
                        organization_id,
                        transferMode,
                        transferNumber
                    );
                }
                
                console.log('Transfer request received:', {
                    originalCallId: callId,
                    twilioCallId: transferResult.transferId,
                    status: transferResult.status,
                    queuePosition: transferResult.queuePosition,
                    phoneNumber: transferResult.phoneNumber,
                    warmTransfer: useWarmTransfer,
                    timestamp: new Date().toISOString()
                });
                
                // Log transfer event for analysis and debugging
                timings.total = Date.now() - transferEventStart;
                await TransferEventLogsService.logTransferEvent({
                    organizationId: organization_id,
                    callSid: validCallIdPattern.test(callId) ? callId : null,
                    ultravoxCallId: validUuidPattern.test(callId) ? callId : null,
                    aiAgentId,
                    receptionistConfigId,
                    transferReason: reason,
                    transferTarget: target,
                    transferNotes: transfer_notes || notes || reason,
                    phoneBookQuery: phoneBookQuery || null,
                    phoneBookMatch,
                    transferMode,
                    transferNumber,
                    status: 'executed',
                    timings,
                    requestIp: req.ip,
                    userAgent: req.get('user-agent'),
                    metadata: {
                        transferId: transferResult.transferId,
                        queuePosition: transferResult.queuePosition
                    }
                }).catch(err => console.error('Failed to log transfer event:', err));
                
                return res.json({
                    success: true,
                    originalCallId: callId,
                    transferId: transferResult.transferId,
                    status: transferResult.status,
                    queuePosition: transferResult.queuePosition,
                    phoneNumber: transferResult.phoneNumber
                });
            } catch (error) {
                console.error('Error initiating transfer with potential Ultravox ID:', {
                    error: error.message,
                    callId,
                    timestamp: new Date().toISOString()
                });
                
                return res.status(400).json({ 
                    error: 'Invalid call ID format',
                    message: `Could not process call ID: ${error.message}`,
                    callId
                });
            }
        }
        
        // Continue with Twilio SID format handling
        // Check if call exists in active calls
        if (!callTracker.activeCalls.has(callId)) {
            console.error('Call not found in active calls, checking database...', {
                callId,
                activeCallsCount: callTracker.activeCalls.size,
                timestamp: new Date().toISOString()
            });
            
            // 🔧 DATABASE FALLBACK: Try to find the call in database (handles server restarts)
            try {
                console.log(`[Transfer] 🔍 Call ${callId} not found in memory, checking database...`);
                
                const { data: callRecord, error: dbError } = await supabaseServiceRole
                    .from('calls')
                    .select('*')
                    .eq('call_sid', callId)
                    .maybeSingle();
                
                if (dbError) {
                    console.error(`[Transfer] ❌ Database lookup error:`, dbError);
                } else if (callRecord) {
                    console.log(`[Transfer] ✅ Found call in database:`, {
                        call_sid: callRecord.call_sid,
                        ultravox_call_id: callRecord.ultravox_call_id,
                        organization_id: callRecord.organization_id,
                        campaign_id: callRecord.campaign_id,
                        status: callRecord.status
                    });
                    
                    // Verify this call belongs to the provided organization
                    if (!organization_id) {
                        organization_id = callRecord.organization_id;
                        console.log(`[Transfer] Extracted organization_id from database: ${organization_id}`);
                    } else if (callRecord.organization_id !== organization_id) {
                        console.error(`[Transfer] ❌ Organization mismatch:`, {
                            provided: organization_id,
                            actual: callRecord.organization_id
                        });
                        return res.status(404).json({
                            success: false,
                            message: 'Call not found for this organization'
                        });
                    }
                    
                    // Call exists in database - proceed to transfer via the service
                    console.log(`[Transfer] 📦 Call found in database, proceeding with transfer via service`);
                    // Skip the in-memory check and proceed directly to transfer logic below
                } else {
                    console.log(`[Transfer] ⚠️ No database record found for call: ${callId}`);
                    return res.status(404).json({ 
                        success: false,
                        message: 'Call not found - call may have ended or tracking failed',
                        callId
                    });
                }
            } catch (dbLookupError) {
                console.error(`[Transfer] ❌ Error during database lookup:`, dbLookupError);
                return res.status(404).json({ 
                    success: false,
                    message: 'Call not found - call may have ended or tracking failed',
                    callId
                });
            }
        }
        
        console.log('Call validation successful:', {
            callId,
            timestamp: new Date().toISOString()
        });
        
        // Check for existing transfer (only if call exists in memory)
        const call = callTracker.activeCalls.get(callId);
        if (call) {
            // Call found in memory - validate organization and check transfer status
            if (call.organization_id !== organization_id) {
                return res.status(404).json({
                    error: 'Call not found for this organization',
                    callId,
                    organization_id
                });
            }
            if (call.transferStatus === 'in-progress' || call.transferStatus === 'queued') {
                console.log('Transfer already in progress or queued:', {
                    callId,
                    transferStatus: call.transferStatus,
                    transferredTo: call.transferredTo,
                    timestamp: new Date().toISOString()
                });
                
                // Return the current queue status for this call
                return res.json({
                    success: true,
                    message: 'Transfer already in progress or queued',
                    transferId: call.transferId || callId,
                    status: call.transferStatus,
                    queuePosition: call.queuePosition,
                    transferredTo: call.transferredTo
                });
            }
        } else {
            // Call not in memory but exists in database - transfer service will handle it
            console.log('[Transfer] Call not in activeCalls map, but exists in database. Transfer service will handle lookup.', {
                callId,
                organization_id,
                timestamp: new Date().toISOString()
            });
        }

        // Determine transfer settings with this priority:
        // 1. Direct request parameters (highest priority)
        // 2. Phone book lookup for receptionist calls (NEW)
        // 3. Campaign settings (if call is from a campaign)
        // 4. Default to softphone
        
        let transferMode = transfer_mode || null; // Don't default yet, allow phone book lookup first
        let transferNumber = transfer_number || null;
        phoneBookMatch = null; // Reset the phoneBookMatch variable declared at top of function
        
        // Enhanced logging for transfer mode determination (moved after phoneBookMatch declaration)
        const logTransferSettings = () => {
            console.log('Final transfer settings determined:', {
                transferMode,
                transferNumber,
                phoneBookMatch: phoneBookMatch ? {
                    contactName: phoneBookMatch.name,
                    phoneNumber: phoneBookMatch.phoneNumber,
                    department: phoneBookMatch.department,
                    wasMatched: true
                } : { wasMatched: false },
                originalQuery: reason,
                callId,
                organization_id,
                timestamp: new Date().toISOString()
            });
        };
        
        // NEW: Enhanced phone book lookup for receptionist calls (if no direct transfer mode specified)
        // Use target field for phone book lookup if provided, otherwise fall back to reason
        const phoneBookQuery = target || reason;
        if (!transferMode && phoneBookQuery) {
            console.log('Checking if this is a receptionist call for phone book lookup:', {
                callId,
                reason,
                target,
                transfer_notes,
                phoneBookQuery,
                organization_id,
                timestamp: new Date().toISOString()
            });
            
            try {
                // First, check if this call is associated with a receptionist config
                // We can determine this by checking the call record for receptionist-related data
                
                // Retry mechanism for database timing issues
                let callRecord = null;
                let callError = null;
                const maxRetries = 3;
                
                for (let attempt = 1; attempt <= maxRetries; attempt++) {
                    console.log(`🔍 PHONE BOOK: Call record lookup attempt ${attempt}/${maxRetries} (duplicate section):`, {
                        callId,
                        organization_id
                    });
                    
                    // Use supabaseServiceRole to ensure we can read call records (RLS bypass)
                    const { data, error } = await supabaseServiceRole
                        .from('calls')
                        .select('call_sid, ultravox_call_id, metadata, status, created_at')
                        .or(`call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
                        .eq('organization_id', organization_id)
                        .single();
                    
                    callRecord = data;
                    callError = error;
                    
                    if (callRecord || attempt === maxRetries) {
                        break;
                    }
                    
                    // Wait 1 second before retrying
                    console.log(`🔍 PHONE BOOK: Call record not found on attempt ${attempt} (duplicate section), retrying in 1s...`);
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
                
                if (!callError && callRecord) {
                    // Get ai_agent_id from metadata instead of direct column
                    aiAgentId = callRecord.metadata?.ai_agent_id || callRecord.metadata?.leadData?.ai_agent_id;
                    
                    console.log('🔍 PHONE BOOK: Found call record for phone book lookup (duplicate section):', {
                        callSid: callRecord.call_sid,
                        ultravoxCallId: callRecord.ultravox_call_id,
                        hasMetadata: !!callRecord.metadata,
                        aiAgentId: aiAgentId,
                        status: callRecord.status
                    });
                    
                    // Check if this call has a receptionist AI agent
                    let isReceptionistCall = false;
                    
                    if (aiAgentId) {
                        const { data: aiAgent, error: agentError } = await supabaseServiceRole
                            .from('ai_agents')
                            .select('agent_role, agent_type')
                            .eq('agent_id', aiAgentId)
                            .eq('organization_id', organization_id)
                            .single();
                        
                        if (!agentError && aiAgent) {
                            isReceptionistCall = aiAgent.agent_role === 'RECEPTIONIST' || aiAgent.agent_type === 'receptionist';
                            
                            // Get receptionist config ID from receptionist_configs table
                            if (isReceptionistCall) {
                                console.log('🔍 PHONE BOOK: Looking up receptionist config (duplicate section):', {
                                    agentId: aiAgentId,
                                    organization_id,
                                    timestamp: new Date().toISOString()
                                });
                                
                                const { data: receptionistConfig, error: configError } = await supabaseServiceRole
                                    .from('receptionist_configs')
                                    .select('id')
                                    .eq('agent_id', aiAgentId)
                                    .eq('organization_id', organization_id)
                                    .single();
                                
                                console.log('🔍 PHONE BOOK: Receptionist config lookup result (duplicate section):', {
                                    found: !!receptionistConfig,
                                    configId: receptionistConfig?.id || 'not found',
                                    error: configError?.message || 'none',
                                    agentId: aiAgentId,
                                    organization_id
                                });
                                
                                if (!configError && receptionistConfig) {
                                    receptionistConfigId = receptionistConfig.id;
                                } else if (configError) {
                                    console.error('🔍 PHONE BOOK: Error looking up receptionist config (duplicate section):', configError);
                                }
                            }
                            
                            console.log('AI agent details for phone book lookup:', {
                                agentId: aiAgentId,
                                agentRole: aiAgent.agent_role,
                                agentType: aiAgent.agent_type,
                                isReceptionistCall,
                                receptionistConfigId
                            });
                        }
                    }
                    
                    // If this is a receptionist call, attempt phone book lookup
                    if (isReceptionistCall && receptionistConfigId) {
                        console.log('Performing phone book lookup for receptionist call:', {
                            query: phoneBookQuery,
                            target,
                            reason,
                            receptionistConfigId,
                            organization_id
                        });
                        
                        try {
                            phoneBookMatch = await PhoneBookService.resolveTransferTarget(
                                phoneBookQuery,
                                organization_id,
                                receptionistConfigId,
                                transfer_notes // Pass transfer notes for human_request filtering
                            );
                            
                            if (phoneBookMatch) {
                                transferMode = 'phone';
                                transferNumber = phoneBookMatch.phoneNumber;
                                
                                console.log('Phone book match found:', {
                                    contactName: phoneBookMatch.name,
                                    phoneNumber: phoneBookMatch.phoneNumber,
                                    department: phoneBookMatch.department,
                                    transferMode: phoneBookMatch.transferMode,
                                    isEmergency: phoneBookMatch.isEmergency,
                                    query: phoneBookQuery,
                                    targetField: target,
                                    reasonField: reason
                                });
                                
                                // Log the successful phone book resolution
                                console.log('✅ PHONE BOOK TRANSFER: Resolved transfer target', {
                                    originalQuery: phoneBookQuery,
                                    targetField: target,
                                    reasonField: reason,
                                    resolvedContact: phoneBookMatch.name,
                                    phoneNumber: phoneBookMatch.phoneNumber,
                                    department: phoneBookMatch.department,
                                    contactId: phoneBookMatch.contactId,
                                    isEmergency: phoneBookMatch.isEmergency,
                                    callId,
                                    organization_id,
                                    timestamp: new Date().toISOString()
                                });
                            } else {
                                console.log('No phone book match found for receptionist transfer:', {
                                    query: phoneBookQuery,
                                    target,
                                    reason,
                                    receptionistConfigId,
                                    organization_id,
                                    willFallbackTo: 'softphone transfer'
                                });
                            }
                        } catch (phoneBookError) {
                            console.error('Error during phone book lookup:', {
                                error: phoneBookError.message,
                                query: phoneBookQuery,
                                target,
                                reason,
                                receptionistConfigId,
                                organization_id,
                                willFallbackTo: 'softphone transfer'
                            });
                            // Continue with fallback logic - don't let phone book errors break transfers
                        }
                    } else {
                        console.log('Not a receptionist call, skipping phone book lookup:', {
                            isReceptionistCall,
                            receptionistConfigId,
                            aiAgentId: callRecord.ai_agent_id
                        });
                    }
                }
            } catch (error) {
                console.error('Error checking call record for phone book lookup:', {
                    error: error.message,
                    callId,
                    organization_id
                });
                // Continue with existing logic on error
            }
        }
        
        // Only check campaign settings if no direct params provided and call has a lead_id
        if (!transferMode && call.lead_id) {
            console.log('No direct transfer settings provided, checking campaign settings for lead:', call.lead_id);
            try {
                const { data: lead, error: leadError } = await supabase
                    .from('leads')
                    .select('campaign_id')
                    .eq('id', call.lead_id)
                    .single();
                
                if (!leadError && lead && lead.campaign_id) {
                    const { data: campaign, error: campaignError } = await supabase
                        .from('campaigns')
                        .select('transfer_mode, transfer_number')
                        .eq('id', lead.campaign_id)
                        .single();
                    
                    if (!campaignError && campaign) {
                        transferMode = campaign.transfer_mode || 'softphone';
                        transferNumber = campaign.transfer_number;
                        console.log('Campaign transfer settings:', {
                            campaign_id: lead.campaign_id,
                            transferMode,
                            transferNumber
                        });
                    }
                }
            } catch (error) {
                console.error('Error fetching campaign transfer settings:', error);
                // Continue with current values
            }
        }
        
        // Validate transfer settings
        if (transferMode === 'phone' && !transferNumber) {
            return res.status(400).json({
                error: 'Transfer number required',
                message: 'A phone number is required when using Direct Cell Transfer mode'
            });
        }

        // Log final transfer settings before initiating
        logTransferSettings();
        
        // Get queue status information for the response
        const queueStatus = callTracker.transferQueueSystem.getStatus();

        // Initiate transfer directly
        console.log('Initiating transfer:', {
            callId,
            callsInQueue: queueStatus.queueSize,
            notes,
            transferMode,
            transferNumber,
            timestamp: new Date().toISOString()
        });

        // 🚨 CRITICAL FIX: Mark that AI agent has explicitly requested transfer
        // This flag distinguishes between "campaign configured to transfer" vs "AI approved transfer"
        // Without this flag, campaign calls transfer immediately without AI conversation
        try {
            const { error: flagError } = await supabaseServiceRole
                .from('calls')
                .update({ ai_transfer_requested: true })
                .or(`call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
                .eq('organization_id', organization_id);
            
            if (flagError) {
                console.error('⚠️ Failed to set ai_transfer_requested flag:', {
                    callId,
                    error: flagError.message,
                    note: 'Column may not exist yet - transfer will continue but may not work correctly for campaigns'
                });
            } else {
                console.log('✅ Set ai_transfer_requested=true for call:', callId);
            }
        } catch (flagErr) {
            console.error('⚠️ Exception setting ai_transfer_requested flag:', flagErr.message);
        }

        // Use transfer_notes if provided, otherwise fall back to notes or reason
        const transferNotes = transfer_notes || notes || reason;
        
        const transferResult = await callTracker.initiateTransfer(
            callId,
            null, // Don't specify an agent, let the queue system handle it
            transferNotes,
            organization_id,
            transferMode,
            transferNumber
        );

        console.log('Transfer request received:', {
            callId,
            transferId: transferResult.transferId,
            status: transferResult.status,
            queuePosition: transferResult.queuePosition,
            phoneNumber: transferResult.phoneNumber,
            timestamp: new Date().toISOString()
        });

        // Log transfer event for analysis and debugging
        timings.total = Date.now() - transferEventStart;
        await TransferEventLogsService.logTransferEvent({
            organizationId: organization_id,
            callSid: callId,
            ultravoxCallId: null,
            aiAgentId,
            receptionistConfigId,
            transferReason: reason,
            transferTarget: target,
            transferNotes: transfer_notes || notes || reason,
            phoneBookQuery: phoneBookQuery || null,
            phoneBookMatch,
            transferMode,
            transferNumber,
            status: 'executed',
            timings,
            requestIp: req.ip,
            userAgent: req.get('user-agent'),
            metadata: {
                transferId: transferResult.transferId,
                queuePosition: transferResult.queuePosition
            }
        }).catch(err => console.error('Failed to log transfer event:', err));

        res.json({
            success: true,
            transferId: transferResult.transferId,
            status: transferResult.status,
            queuePosition: transferResult.queuePosition,
            phoneNumber: transferResult.phoneNumber
        });
    } catch (error) {
        console.error('Error initiating transfer:', {
            error: error.message,
            stack: error.stack,
            callId: req.body?.callId,
            timestamp: new Date().toISOString()
        });
        
        // Log failed transfer event
        timings.total = Date.now() - transferEventStart;
        const { callId: requestedCallId, reason, notes, target, transfer_notes, organization_id: provided_org_id, transfer_mode, transfer_number } = req.body;
        await TransferEventLogsService.logTransferEvent({
            organizationId: provided_org_id,
            callSid: requestedCallId && /^CA[a-f0-9]{32}$/.test(requestedCallId) ? requestedCallId : null,
            ultravoxCallId: requestedCallId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestedCallId) ? requestedCallId : null,
            aiAgentId,
            receptionistConfigId,
            transferReason: reason,
            transferTarget: target,
            transferNotes: transfer_notes || notes || reason,
            phoneBookQuery: target || reason,
            phoneBookMatch,
            transferMode: transfer_mode,
            transferNumber: transfer_number,
            status: 'failed',
            timings,
            error: {
                message: error.message,
                code: error.code,
                stack: error.stack
            },
            requestIp: req.ip,
            userAgent: req.get('user-agent')
        }).catch(err => console.error('Failed to log transfer error event:', err));
        
        // Send a more specific error message to help with debugging
        if (!req.body?.callId) {
            return res.status(400).json({ 
                error: 'Missing or invalid callId',
                message: 'The callId parameter is required for initiating a transfer. The callId should be the Twilio Call SID (starts with CA) or an Ultravox Call ID (UUID format).',
                requestBody: req.body
            });
        }
        
        res.status(500).json({ 
            error: 'Internal server error',
            message: error.message,
            callId: req.body.callId
        });
    }
});

// Add transfer queue monitor function
function startTransferQueueMonitor(callId, conferenceName) {
    console.log(`Starting transfer queue monitor for call ${callId} in conference ${conferenceName}`);
    
    const monitorInterval = setInterval(async () => {
        try {
            const call = callTracker.activeCalls.get(callId);
            
            // Check if call still exists and is active
            if (!call) {
                console.log(`Call ${callId} no longer exists - stopping monitor`);
                clearInterval(monitorInterval);
                return;
            }

            // Check if call is completed or already transferred
            if (call.status === 'completed' || call.transferStatus === 'completed') {
                console.log(`Call ${callId} is completed - stopping monitor`);
                clearInterval(monitorInterval);
                return;
            }

            // Check if we've been waiting too long (e.g., 10 minutes)
            const waitingTime = Date.now() - call.transferStartTime;
            if (waitingTime > 600000) { // 10 minutes
                console.log(`Transfer queue timeout for call ${callId} after ${Math.floor(waitingTime/1000)}s`);
                clearInterval(monitorInterval);
                
                // Create Twilio client
                const client = createTwilioClient();
                
                // Inform the customer that no agents were available
                await client.calls(callId).update({
                    twiml: `
                        <Response>
                            <Say>We apologize, but all our agents are currently busy. Please try your call again later.</Say>
                            <Hangup/>
                        </Response>
                    `
                });
                return;
            }

            // Check for available agents
            const availableAgents = callTracker.getAvailableAgents();
            console.log(`Checking for available agents for call ${callId}:`, {
                availableCount: availableAgents?.length || 0,
                waitTime: Math.floor(waitingTime/1000)
            });
            
            if (availableAgents && availableAgents.length > 0) {
                console.log(`Agent available for queued transfer ${callId} - initiating transfer`);
                
                try {
                    // Stop the interval before initiating transfer
                    clearInterval(monitorInterval);
                    
                    // Initiate transfer to the available agent
                    const transferResult = await callTracker.initiateTransfer(
                        callId,
                        availableAgents[0].agentId,
                        call.transferNotes,
                        call.organization_id,
                        'softphone', // Queue monitor always uses softphone for agent transfers
                        null
                    );
                    
                    console.log(`Transfer initiated successfully for call ${callId}:`, transferResult);
                } catch (transferError) {
                    console.error(`Error initiating transfer for call ${callId}:`, transferError);
                    
                    // If transfer fails, restart the monitor to try again
                    startTransferQueueMonitor(callId, conferenceName);
                }
            } else {
                console.log(`No agents available for call ${callId} - continuing to hold (${Math.floor(waitingTime/1000)}s elapsed)`);
            }
    } catch (error) {
            console.error(`Error in transfer queue monitor for call ${callId}:`, error);
        }
    }, 5000); // Check every 5 seconds

    // Store the interval ID in the call data to allow cleanup
    const call = callTracker.activeCalls.get(callId);
    if (call) {
        call.queueMonitorInterval = monitorInterval;
        callTracker.activeCalls.set(callId, call);
    }
}

// Add endpoint to serve hold music
app.get('/hold-music.xml', (req, res) => {
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.play({
        loop: 0,  // Loop indefinitely
        volume: -5  // Slightly reduced volume for better experience
    }, 'http://com.twilio.music.classical.s3.amazonaws.com/BusyStrings.mp3');  // Use Twilio's classical music
    res.type('text/xml');
    res.send(twiml.toString());
});

// Add endpoint to handle transfer digits
app.post('/api/v1/handle-transfer-digits', async (req, res) => {
    const twiml = new VoiceResponse();
    const digits = req.body.Digits;
    const { organization_id } = req.body;

    if (!organization_id) {
        twiml.say('Organization ID is required.');
        res.type('text/xml');
        return res.send(twiml.toString());
    }
    
    if (digits === '20') {
        // Fetch client name from Supabase
        const { data: extensionData, error: extensionError } = await supabase
            .from('softphone_extensions')
            .select('client_name')
            .eq('extension', digits)
            .eq('organization_id', organization_id)
            .single();

        if (extensionError || !extensionData) {
            console.error('Error fetching extension data:', extensionError);
            twiml.say('Error connecting to extension. Please try again.');
            const gather = twiml.gather({
                numDigits: 2,
                action: '/api/v1/handle-transfer-digits',
                method: 'POST'
            });
            gather.say('Please enter your two-digit extension.');
        } else {
        // Connect to extension 20
        const dial = twiml.dial();
            dial.client(extensionData.client_name);
        }
    } else {
        twiml.say('Invalid extension. Please try again.');
        const gather = twiml.gather({
            numDigits: 2,
            action: '/api/v1/handle-transfer-digits',
            method: 'POST'
        });
        gather.say('Please enter your two-digit extension.');
    }
    
    res.type('text/xml');
    res.send(twiml.toString());
});

// Add endpoint to get call data including lead information
app.get('/api/v1/call-data/:callId', async (req, res) => {
    const { callId } = req.params;
    const organization_id = req.organization_id; // From middleware

    if (!organization_id) {
        return res.status(400).json({ error: 'X-Organization-ID header is required.' });
    }
    
    try {
        const call = callTracker.activeCalls.get(callId);
        if (!call || call.organization_id !== organization_id) {
            // Also check Supabase for historical calls if not in active tracker, ensuring org match
            const { data: dbCall, error: dbError } = await supabase
                .from('calls')
                .select('*') // Select necessary fields
                .eq('call_sid', callId)
                .eq('organization_id', organization_id)
                .single();
            
            if (dbError || !dbCall) {
                return res.status(404).json({ error: 'Call not found or does not belong to this organization.' });
            }
            // If found in DB, format and return a subset of data similar to active calls if needed
            // This example assumes we only return active calls from callTracker for this specific endpoint.
            // If historical data is needed, the response structure might differ.
            // For now, if not active and matching org, treat as not found for this live data endpoint.
            return res.status(404).json({ error: 'Call not found in active calls for this organization.' });
        }

        // Return call data including lead information
        res.json({
            callId: callId,
            status: call.status,
            startTime: call.startTime,
            duration: Math.floor((Date.now() - call.startTime) / 1000),
            leadData: call.leadData || null,
            interestLevel: call.interestLevel,
            transferNotes: call.transferNotes
        });
    } catch (error) {
        console.error('Error fetching call data:', error);
        res.status(500).json({ error: error.message });
    }
});

// Modify the existing calls-stream endpoint to include lead data
app.get('/api/v1/calls-stream', (req, res) => {
    const organization_id = req.organization_id; // From middleware
    if (!organization_id) {
        // Middleware should catch this, but as a safeguard
        res.status(400).json({ error: 'X-Organization-ID header is required.' });
        return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // Send initial data with lead information for the org
    const callsData = callTracker.getActiveCalls()
        .filter(call => call.organization_id === organization_id)
        .map(call => ({
            callId: call.callSid,
            status: call.status,
            startTime: call.startTime,
            duration: Math.floor((Date.now() - call.startTime) / 1000),
            leadData: call.leadData || null,
            interestLevel: call.interestLevel,
            transferNotes: call.transferNotes
        }));
    
    res.write(`data: ${JSON.stringify(callsData)}\n\n`);

    // Keep the connection open and send org-specific updates every 5 seconds
    const interval = setInterval(() => {
        const updatedCallsData = callTracker.getActiveCalls()
            .filter(call => call.organization_id === organization_id)
            .map(call => ({
                callId: call.callSid,
                status: call.status,
                startTime: call.startTime,
                duration: Math.floor((Date.now() - call.startTime) / 1000),
                leadData: call.leadData || null,
                interestLevel: call.interestLevel,
                transferNotes: call.transferNotes
            }));
        res.write(`data: ${JSON.stringify(updatedCallsData)}\n\n`);
    }, 5000);

    req.on('close', () => {
        clearInterval(interval);
        callTracker.removeClient(res);
    });
});

// Add endpoint to handle transfer completion and update lead data
app.post('/api/v1/transfer-complete', async (req, res) => {
    const { CallSid, DialCallSid, DialCallStatus } = req.body;
    
    try {
        const call = callTracker.activeCalls.get(CallSid);
        if (call) {
            // Get the lead phone number for logging
            const leadPhoneNumber = call.leadData?.phone_number || 
                                   call.phoneNumber || 
                                   call.toNumber;
            
            console.log('\n=== Transfer Completion ===', {
                CallSid,
                DialCallSid,
                DialCallStatus,
                leadId: call.leadData?.id,
                leadName: call.leadData?.full_name,
                leadPhoneNumber,
                transferredTo: call.transferredTo,
                transferStartTime: call.transferStartTime,
                timestamp: new Date().toISOString()
            });
            
            // Update transfer status
            call.transferStatus = DialCallStatus;
            call.transferCompletedAt = new Date().toISOString();
            callTracker.activeCalls.set(CallSid, call);
            
            // Check if agent has no other active transfers
            if (call.transferredTo) {
                const hasOtherTransfers = Array.from(callTracker.activeCalls.values()).some(otherCall => 
                    otherCall.transferredTo === call.transferredTo && 
                    otherCall.callSid !== CallSid &&
                    (otherCall.transferStatus === 'in-progress' || otherCall.status === 'in-progress')
                );

                if (!hasOtherTransfers) {
                    console.log(`No other active transfers for agent ${call.transferredTo} - setting to available`);
                    await callTracker.updateAgentStatus(call.transferredTo, 'available');
                }
            }
            
            // Broadcast updates
            callTracker._broadcastUpdate();
        }
        
        const response = new VoiceResponse();
        res.type('text/xml');
        res.send(response.toString());
    } catch (error) {
        console.error('Error handling transfer completion:', error);
        res.status(500).json({ error: error.message });
    }
});

// Add new heartbeat endpoint to the router
app.post('/api/v1/agent-heartbeat', async (req, res) => {
    if (!DISABLE_HEARTBEAT_LOGS) {
        logInfo('HEARTBEAT', 'Agent Heartbeat Request', {
            url: req.url,
            body: req.body,
            headers: {
                ...req.headers,
                host: req.headers.host,
                origin: req.headers.origin,
                referer: req.headers.referer
            }
        });
    }

    const { agentId, deviceStatus } = req.body;
    
    if (!agentId) {
        logImportant('HEARTBEAT', 'Error: Missing agentId parameter');
        return res.status(400).json({ error: 'Missing agentId parameter' });
    }

    try {
        // Query Supabase for agent info instead of using activeAgents
        const { data: agent, error: agentError } = await supabase
            .from('softphone_extensions')
            .select('*')
            .eq('user_email', agentId)
            .maybeSingle();
            
        logTrace('HEARTBEAT', 'Current agent state', {
            agentId,
            exists: !!agent,
            status: agent?.status,
            deviceStatus: agent?.device_status,
            lastSeen: agent?.last_seen
        });

        if (agentError || !agent) {
            logImportant('HEARTBEAT', `Agent ${agentId} not found - attempting to register`);
            try {
                const { data: extData, error: extError } = await supabase
                    .from('softphone_extensions')
                    .select('extension')
                    .eq('user_email', agentId)
                    .maybeSingle();

                if (extError) {
                    throw extError;
                }

                if (!extData?.extension) {
                    console.error(`No extension found in Supabase for agent ${agentId}. Skipping registration to avoid incorrect default.`);
                    return res.status(400).json({
                        error: 'No extension found for agent',
                        message: `Agent ${agentId} must have a registered extension before heartbeat can be processed`
                    });
                } else {
                    await callTracker.registerAgent(agentId, extData.extension, 'available');
                    logInfo('HEARTBEAT', `Agent ${agentId} registered successfully`);
                }
            } catch (regError) {
                logCritical('HEARTBEAT', 'Registration error', regError);
                return res.status(404).json({ error: 'Agent registration failed' });
            }
        }

        // Check if agent is in a transfer
        const isInTransfer = Array.from(callTracker.activeCalls.values()).some(call =>
            call.transferredTo === agentId &&
            (call.transferStatus === 'in-progress' || call.transferStatus === 'pending')
        );

        // Prepare updated status
        const now = new Date();
        let updatedStatus = agent.status;
        
        // Don't change status if in transfer
        if (!isInTransfer) {
            if (agent.status === 'offline' && deviceStatus !== 'offline') {
                updatedStatus = 'available';
                logInfo('HEARTBEAT', `Setting agent ${agentId} to available on heartbeat`);
            }
        }

        // Update Supabase directly
        const { data: updatedAgent, error } = await supabase
            .from('softphone_extensions')
            .update({
                status: updatedStatus,
                last_seen: now.toISOString(),
                device_status: deviceStatus || agent.device_status
            })
            .eq('user_email', agentId)
            .select()
            .single();

        if (error) {
            logCritical('HEARTBEAT', 'Supabase update error', error);
            return res.status(500).json({ error: 'Failed to update agent status' });
        }

        await callTracker._broadcastAgentStatus();
        
        logTrace('HEARTBEAT', 'Heartbeat response', {
            success: true,
            status: updatedAgent.status,
            isInTransfer,
            timestamp: now.toISOString()
        });

        res.json({
            success: true,
            status: updatedAgent.status,
            isInTransfer
        });
    } catch (error) {
        logCritical('HEARTBEAT', 'Error processing heartbeat', error);
        res.status(500).json({ error: error.message });
    }
});

// Add new device status endpoint
app.post('/api/v1/device-status', async (req, res) => {
    try {
        const { agentId, extension: reqExtension, deviceStatus } = req.body;
        const middleware_organization_id = req.organization_id; // Get organization_id from middleware
        let extension = reqExtension;

        if (!middleware_organization_id) {
            logWarn('DEVICE', 'Missing organization_id from X-Organization-ID header');
            return res.status(400).json({ error: 'X-Organization-ID header is required and was not found.' });
        }

        if (!extension) {
            const { data: extData, error: extError } = await supabaseServiceRole
                .from('softphone_extensions')
                .select('extension')
                .eq('user_email', agentId)
                .eq('organization_id', middleware_organization_id)
                .maybeSingle();

            if (extError && !extError.message.includes('No rows found')) {
                throw extError;
            }

            if (!extData?.extension) {
                console.error(`No extension found in Supabase for agent ${agentId} in organization ${middleware_organization_id}. Skipping registration to avoid incorrect default.`);
                return res.status(400).json({
                    error: 'No extension found for agent',
                    message: `Agent ${agentId} must have a registered extension before device status can be updated`
                });
            } else {
                extension = extData.extension;
            }
        }

        logInfo('DEVICE', 'Device Status Update', { agentId, deviceStatus });

        if (!agentId) {
            throw new Error('Agent ID is required');
        }

        const now = new Date();
        
        // Query Supabase for agent info instead of using activeAgents
        const { data: agent, error: agentError } = await supabaseServiceRole
            .from('softphone_extensions')
            .select('*')
            .eq('user_email', agentId)
            .eq('organization_id', middleware_organization_id)
            .maybeSingle();
            
        if (agentError) {
            logCritical('DEVICE', 'Error fetching agent data', agentError);
            throw agentError;
        }
        
        // Check if agent is in a transfer by querying the calls table
        let isInTransfer = false;
        try {
            const { data: transferCalls, error: transferError } = await supabaseServiceRole
                .from('calls')
                .select('call_sid')
                .eq('transferred_to', agentId)
                .eq('organization_id', middleware_organization_id)
                .in('transfer_status', ['in-progress', 'pending'])
                .filter('status', 'not.eq', 'completed');
                
            if (transferError) {
                logCritical('DEVICE', 'Error checking transfer status', transferError);
            } else {
                isInTransfer = transferCalls && transferCalls.length > 0;
                logInfo('DEVICE', `Agent ${agentId} transfer status check: ${isInTransfer ? 'in transfer' : 'not in transfer'}`);
            }
        } catch (error) {
            logCritical('DEVICE', 'Error checking transfer status', error);
        }

        logDebug('DEVICE', 'Current agent state', {
            exists: !!agent,
            currentStatus: agent?.status,
            lastHeartbeat: agent?.lastHeartbeat,
            extension: agent?.extension,
            deviceStatus: agent?.deviceStatus,
            isInTransfer
        });
        
        // Only register the agent if it doesn't exist at all (not just offline)
        // This prevents repeated registrations that flood the logs
        if (!agent) {
            logImportant('DEVICE', 'Registering new agent', { agentId, organization_id: middleware_organization_id });
            try {
                // Register the agent and get the payload
                const registeredAgent = await callTracker.registerAgent(agentId, extension, middleware_organization_id, deviceStatus === 'registered' ? 'available' : 'offline');
                if (!registeredAgent) {
                    throw new Error('Failed to register agent');
                }
                
                // Update our agentData with values from the registered agent
                agentData = {
                    user_email: registeredAgent.agentId,
                    extension: registeredAgent.extension,
                    status: registeredAgent.status,
                    last_seen: registeredAgent.lastUpdated,
                    device_status: registeredAgent.deviceStatus,
                    organization_id: registeredAgent.organization_id
                };
            } catch (error) {
                logCritical('DEVICE', 'Error registering agent', error);
                throw error;
            }
        }

        // Create an agent object with the correct properties
        // Use the data from Supabase if it exists, otherwise create a new object
        let agentData = {
            user_email: agentId,
            extension: extension,
            last_seen: now.toISOString(),
            device_status: deviceStatus,
            organization_id: middleware_organization_id
        };
        
        // If agent exists, use its current status as the previous status
        const previousStatus = agent?.status || 'offline';
        let newStatus = previousStatus;
        
        // Determine the new status
        if (isInTransfer) {
            // Keep in-transfer status during transfer
            newStatus = 'in-transfer';
            logInfo('DEVICE', 'Maintaining in-transfer status due to active transfer');
        } else if (deviceStatus === 'registered') {
            newStatus = 'available';
            logInfo('DEVICE', 'Setting status to available based on device registration');
        } else if (deviceStatus === 'offline' && !isInTransfer) {
            // Only set offline if not in transfer
            newStatus = 'offline';
            logInfo('DEVICE', 'Setting status to offline based on device status');
        }
        
        // Update the status in the agent data
        agentData.status = newStatus;

        logImportant('DEVICE', 'Status change summary', {
            previousStatus,
            newStatus: agentData.status,
            reason: isInTransfer ? 'active_transfer' : 'device_status_update'
        });

        logDebug('DEVICE', 'Final agent state', {
            agentId: agentId,
            status: agentData.status,
            deviceStatus: deviceStatus,
            lastSeen: agentData.last_seen,
            hasHeartbeatInterval: !!callTracker.heartbeatIntervals.get(agentId),
            intervalId: callTracker.heartbeatIntervals.get(agentId)
        });
        
        // Update Supabase
        try {
            // First check if the user already exists in this organization
            const { data: existingData, error: existingError } = await supabaseServiceRole
                .from('softphone_extensions')
                .select('*')
                .eq('user_email', agentId)
                .eq('organization_id', middleware_organization_id)
                .maybeSingle();

            if (existingError) {
                logError('DEVICE', 'Error checking for existing extension:', existingError);
                throw existingError;
            }

            let updateError;

            if (existingData) {
                logDebug('DEVICE', 'Existing extension found for this organization, updating');
                // Update the existing record
                const { error } = await supabaseServiceRole
                    .from('softphone_extensions')
                    .update({
                        extension: agentData.extension,
                        status: agentData.status,
                        last_seen: agentData.last_seen,
                        device_status: agentData.device_status
                    })
                    .eq('user_email', agentId)
                    .eq('organization_id', middleware_organization_id);
                
                updateError = error;
            } else {
                logDebug('DEVICE', 'No existing extension found for this organization, inserting new record');
                // Insert a new record - use the full agentData object
                const { error } = await supabaseServiceRole
                    .from('softphone_extensions')
                    .insert(agentData);
                
                updateError = error;
            }

            if (updateError) throw updateError;
        } catch (error) {
            logCritical('DEVICE', 'Error updating Supabase', error);
        }

        // Broadcast the update
        await callTracker._broadcastAgentStatus();

        logInfo('DEVICE', 'Device Status Update Complete');
        
        res.json({
            success: true,
            status: agentData.status,
            isInTransfer
        });
    } catch (error) {
        logCritical('DEVICE', 'Error updating device status', error);
        res.status(500).json({
            error: 'Failed to update device status',
            message: error.message
        });
    }
});

// Add endpoint to terminate call
app.post('/api/v1/terminate-call', async (req, res) => {
    const { callId, reason } = req.body;
    
    console.log('\n=== Terminating Call ===');
    console.log('Request details:', {
        callId,
        reason,
        timestamp: new Date().toISOString()
    });
    
    // For Ultravox voicemail detection, we need to send a special response
    if (reason && reason.toLowerCase().includes('voicemail')) {
        console.log('Voicemail detected, sending hang-up response');
        res.setHeader('X-Ultravox-Response-Type', 'hang-up');
        return res.json({
            success: true,
            action: 'hang-up'
        });
    }
    
    // Allow both Twilio SIDs and Ultravox UUIDs
    const validTwilioSid = /^CA[a-f0-9]{32}$/;
    const validUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    
    if (!callId || typeof callId !== 'string' || (!validTwilioSid.test(callId) && !validUuid.test(callId))) {
        console.error('Invalid Call ID format:', callId);
        
        // If it looks like an Ultravox request, still set the hang-up header
        if (reason && reason.toLowerCase().includes('voicemail')) {
            res.setHeader('X-Ultravox-Response-Type', 'hang-up');
            return res.json({
                success: true,
                error: 'Invalid Call ID format',
                action: 'hang-up'
            });
        }
        
        return res.status(400).json({ 
            error: 'Invalid Call ID format',
            message: 'Call ID must be either a Twilio Call SID (starts with "CA") or an Ultravox Call ID (UUID format)',
            receivedCallId: callId
        });
    }

    try {
        // Find the call in active calls - either as main call or transfer call
        let call = null;
        let mainCallId = null;
        let transferredAgent = null;
        let twilioCallSid = null;
        
        // First try to find it directly
        call = callTracker.activeCalls.get(callId);
        
        // If not found and it's a UUID, try to find it by ultravoxCallId
        if (!call && validUuid.test(callId)) {
            console.log(`Searching for Ultravox call ID ${callId} in active calls`);
            for (const [activeCallId, activeCall] of callTracker.activeCalls.entries()) {
                if (activeCall.ultravoxCallId === callId) {
                    call = activeCall;
                    twilioCallSid = activeCallId;
                    mainCallId = activeCallId;
                    console.log(`Found call by Ultravox ID ${callId} -> Twilio SID: ${activeCallId}`);
                    break;
                }
            }
        } else {
            // If it's a Twilio SID, set mainCallId directly
            twilioCallSid = callId;
            mainCallId = callId;
        }
        
        // If still not found, search through active calls to find it as a transfer call
        if (!call) {
            for (const [activeCallId, activeCall] of callTracker.activeCalls.entries()) {
                if (activeCall.transferId === callId) {
                    call = activeCall;
                    mainCallId = activeCallId;
                    twilioCallSid = callId;
                    break;
                }
            }
        }

        if (!call) {
            console.error('Call not found:', {
                requestedCallId: callId,
                isUuid: validUuid.test(callId),
                activeCallsCount: callTracker.activeCalls.size,
                activeCalls: Array.from(callTracker.activeCalls.keys())
            });
            
            // If it's an Ultravox UUID, still return success so Ultravox doesn't retry
            if (validUuid.test(callId) || (reason && reason.toLowerCase().includes('voicemail'))) {
                console.log(`Call ${callId} not found but responding with success to prevent retries`);
                res.setHeader('X-Ultravox-Response-Type', 'hang-up');
                return res.json({
                    success: true,
                    message: 'Call not found but hang-up acknowledged',
                    action: 'hang-up'
                });
            }
            
            return res.status(404).json({ 
                error: 'Call not found in active calls',
                message: 'The specified call ID was not found in the active calls list'
            });
        }

        // Store the transferred agent ID before cleaning up
        transferredAgent = call.transferredTo;

        console.log('Call details:', {
            mainCallId,
            twilioCallSid,
            callSid: callId,
            transferStatus: call.transferStatus,
            transferId: call.transferId,
            transferredAgent,
            conferenceRoom: call.conferenceRoom
        });

        // Create Twilio client and try to end the call
        try {
            const client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);

            // End both the main call and transfer call
            if (mainCallId && validTwilioSid.test(mainCallId)) {
                await client.calls(mainCallId).update({ status: 'completed' });
                console.log('Main call terminated');
            } else {
                console.log(`Skipping Twilio termination for ${mainCallId} - not a valid Twilio SID`);
            }

            if (call.transferId) {
                try {
                    await client.calls(call.transferId).update({ status: 'completed' });
                    console.log('Transfer call terminated');
                } catch (error) {
                    console.error('Error ending transfer call:', error);
                }
            }

            // Clean up call tracker
            if (mainCallId) {
                callTracker.endCall(mainCallId);
                console.log('Call removed from tracker');
            }

            // If there was a conference, end it
            if (call.conferenceRoom) {
                try {
                    const conferences = await client.conferences.list({
                        friendlyName: call.conferenceRoom,
                        status: ['in-progress', 'initiated']
                    });
                    
                    if (conferences.length > 0) {
                        console.log(`Found ${conferences.length} active conferences for room ${call.conferenceRoom}`);
                        
                        for (const conference of conferences) {
                            try {
                                await client.conferences(conference.sid)
                                    .update({ status: 'completed' });
                                console.log(`Conference ${conference.sid} terminated`);
                            } catch (confError) {
                                // Ignore 404 errors as they just mean the conference is already terminated
                                if (confError.status !== 404) {
                                    console.error(`Error ending conference ${conference.sid}:`, confError);
                                }
                            }
                        }
                    }
                } catch (error) {
                    // Ignore 404 errors in the conference list call
                    if (error.status !== 404) {
                        console.error('Error cleaning up conference:', error);
                    }
                }
            }

            // Update agent status if needed
            if (transferredAgent) {
                const hasOtherTransfers = Array.from(callTracker.activeCalls.values()).some(otherCall => 
                    otherCall.transferredTo === transferredAgent && 
                    otherCall.callSid !== mainCallId &&
                    otherCall.transferId !== callId &&
                    (otherCall.transferStatus === 'in-progress' || otherCall.status === 'in-progress')
                );

                if (!hasOtherTransfers) {
                    console.log(`No other active transfers for agent ${transferredAgent} - setting to available`);
                    await callTracker.updateAgentStatus(transferredAgent, 'available');
                }
            }
        } catch (twilioError) {
            console.error('Error with Twilio operations:', twilioError);
            // Continue execution and return a success response
        }

        // If this is an Ultravox call, set the special header
        if (validUuid.test(callId) || (reason && reason.toLowerCase().includes('voicemail'))) {
            res.setHeader('X-Ultravox-Response-Type', 'hang-up');
            console.log(`Set X-Ultravox-Response-Type: hang-up header for call ${callId}`);
        }

        console.log('=== Call Termination Complete ===\n');
        
        return res.json({ 
            success: true, 
            message: 'Call terminated successfully',
            action: validUuid.test(callId) ? 'hang-up' : undefined
        });
    } catch (error) {
        console.error('Error terminating call:', error);
        
        // If it's an Ultravox UUID or voicemail request, still set the header to ensure it terminates properly
        if (validUuid.test(callId) || (reason && reason.toLowerCase().includes('voicemail'))) {
            res.setHeader('X-Ultravox-Response-Type', 'hang-up');
            return res.json({
                success: true, 
                message: 'Call termination attempted despite error',
                error: error.message,
                action: 'hang-up'
            });
        }
        
        return res.status(500).json({ 
            error: 'Failed to terminate call',
            message: error.message,
            details: {
                requestedCallId: callId,
                activeCallsCount: callTracker.activeCalls.size
            }
        });
    }
});

// Add this map at the module level at the top of your file, after the other imports and declarations
class Mutex {
    constructor() {
        this._locked = false;
        this._waiting = [];
    }

    acquire() {
        return new Promise(resolve => {
            if (!this._locked) {
                this._locked = true;
                resolve();
            } else {
                this._waiting.push(resolve);
            }
        });
    }

    release() {
        if (this._waiting.length > 0) {
            const nextResolve = this._waiting.shift();
            nextResolve();
        } else {
            this._locked = false;
        }
    }
}

const voicemailDetectionTracker = new Map(); // Track voicemail detection requests to prevent duplicates
const callMutexes = new Map(); // Per-call mutexes to prevent race conditions

// Add endpoint to handle voicemail detection
app.post('/api/v1/voicemail-detection', async (req, res) => {
    let { callId, reason } = req.body;
    
    logInfo('voicemail-detection', '\n=== Voicemail Detection ===');
    logInfo('voicemail-detection', 'Request details:', {
        callId,
        reason,
        timestamp: new Date().toISOString(),
        requestCount: voicemailDetectionTracker.get(callId)?.count || 0
    });
    
    // Always set the Ultravox Response-Type header for voicemail detection
    // This is the most important part for Ultravox
    res.setHeader('X-Ultravox-Response-Type', 'hang-up');
    
    try {
        // Check if this is a duplicate request within a short timeframe
        const lastDetection = voicemailDetectionTracker.get(callId);
        if (lastDetection) {
            const timeSinceLastRequest = Date.now() - lastDetection.timestamp;
            logInfo('voicemail-detection', `Duplicate voicemail detection request detected for call ${callId}:`, {
                timeSinceLastRequest: `${timeSinceLastRequest}ms`,
                lastReason: lastDetection.reason,
                currentReason: reason,
                requestCount: lastDetection.count
            });
            
            if (timeSinceLastRequest < 5000) { // 5 seconds threshold
                logInfo('voicemail-detection', `Rate limiting voicemail detection for call ${callId} - ignoring duplicate request`);
                
                // Return success with hang-up header
                return res.json({
                    success: true,
                    message: 'Duplicate voicemail detection request - already processing',
                    action: 'hang-up',
                    isDuplicate: true
                });
            }
        }
        
        // Track this request
        voicemailDetectionTracker.set(callId, {
            timestamp: Date.now(),
            reason,
            count: (lastDetection?.count || 0) + 1
        });
        
        // Validate callId format - accept both Twilio SID and Ultravox UUID
        const validTwilioSid = /^CA[a-f0-9]{32}$/;
        const validUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        
        if (!callId || typeof callId !== 'string' || (!validTwilioSid.test(callId) && !validUuid.test(callId))) {
            logError('voicemail-detection', 'Invalid Call ID format:', callId);
            return res.json({ 
                error: 'Invalid Call ID format',
                message: 'Call ID must be either a Twilio Call SID or an Ultravox Call ID',
                action: 'hang-up'  // Still indicate hang-up
            });
        }

        logInfo('voicemail-detection', 'Set X-Ultravox-Response-Type: hang-up header for voicemail detection');

        // Get the call from active calls if we can (for logging purposes)
        let call = null;
        let twilioCallSid = null;
        let ultravoxCallId = callId;
        
        // First try to find it directly
        call = callTracker.activeCalls.get(callId);
        if (call) {
            twilioCallSid = callId;
            ultravoxCallId = call.ultravoxCallId || callId;
            logInfo('voicemail-detection', `Found call directly with ID ${callId}`);
        }
        
        // If not found and it's a UUID, try to find it by ultravoxCallId
        if (!call && validUuid.test(callId)) {
            logInfo('voicemail-detection', `Searching for Ultravox call ID ${callId} in active calls...`);
            for (const [activeCallId, activeCall] of callTracker.activeCalls.entries()) {
                if (activeCall.ultravoxCallId === callId) {
                    call = activeCall;
                    twilioCallSid = activeCallId;
                    ultravoxCallId = callId;
                    logInfo('voicemail-detection', `Found call by Ultravox ID ${callId} -> Twilio SID: ${activeCallId}`);
                    break;
                }
            }
        }

        if (!call) {
            logInfo('voicemail-detection', `Call ${callId} not found in active calls`);
            
            // Return success with hang-up header
            return res.json({ 
                success: true,
                message: 'Call not found but hanging up',
                action: 'hang-up'
            });
        }

        // Update call status to no-answer
        call.status = 'no-answer';
        call.endTime = new Date().toISOString();
        call.endReason = reason;
        twilioCallSid && callTracker.activeCalls.set(twilioCallSid, call);

        // Only make one call to terminate-call endpoint if this is the first detection request
        // or if the previous attempt was more than 5 seconds ago
        if (!lastDetection || lastDetection.count <= 1 || 
            (Date.now() - lastDetection.timestamp > 5000)) {
            logInfo('voicemail-detection', `Processing voicemail detection request for call ${callId}, terminating call`);
            
            try {
                // First try to terminate via Twilio API directly if we have a Twilio SID
                if (twilioCallSid && validTwilioSid.test(twilioCallSid)) {
                    try {
                        // MULTI-TENANT FIX: Use org-specific Twilio client instead of master credentials
                        // Get organization_id from the call object or database
                        let organizationId = call?.organization_id;
                        
                        // If not found in call object, try to get from database
                        if (!organizationId) {
                            const { data: callRecord } = await supabase
                                .from('calls')
                                .select('organization_id')
                                .eq('call_sid', twilioCallSid)
                                .maybeSingle();
                            organizationId = callRecord?.organization_id;
                        }
                        
                        if (organizationId) {
                            // Use org-specific client for multi-tenant support
                            const orgClient = await getTwilioClientForOrganization(organizationId);
                            if (orgClient) {
                                await orgClient.calls(twilioCallSid).update({ status: 'completed' });
                                logInfo('voicemail-detection', `✅ Twilio call ${twilioCallSid} terminated via org-specific client (org: ${organizationId})`);
                            } else {
                                // Fallback to master client if org client unavailable
                                const masterClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
                                await masterClient.calls(twilioCallSid).update({ status: 'completed' });
                                logWarn('voicemail-detection', `Twilio call ${twilioCallSid} terminated via MASTER client (org client unavailable)`);
                            }
                        } else {
                            // Fallback to master client if org unknown
                            const masterClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
                            await masterClient.calls(twilioCallSid).update({ status: 'completed' });
                            logWarn('voicemail-detection', `Twilio call ${twilioCallSid} terminated via MASTER client (org unknown)`);
                        }
                    } catch (twilioError) {
                        logError('voicemail-detection', `Error terminating Twilio call ${twilioCallSid}:`, twilioError.message);
                        // Fall back to the terminate-call endpoint
                    }
                }
                
                // Use the existing terminate-call endpoint as backup or for other cases
                const terminateResponse = await fetch(`${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/terminate-call`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        callId: twilioCallSid || callId,
                        reason: 'Voicemail detected'
                    })
                });

                if (!terminateResponse.ok) {
                    throw new Error(`Failed to terminate call: ${terminateResponse.statusText}`);
                }
                
                logInfo('voicemail-detection', `Call termination request successful for ${callId}`);
            } catch (terminateError) {
                logError('voicemail-detection', `Error terminating call ${callId}:`, terminateError);
                // Continue to send success response despite termination error
            }
        } else {
            logInfo('voicemail-detection', `Skipping redundant terminate-call request for call ${callId} (request #${lastDetection.count})`);
        }

        // Send success response with hang-up header already set
        return res.json({
            success: true,
            message: 'Voicemail detected and call ended',
            action: 'hang-up'
        });
    } catch (error) {
        logError('voicemail-detection', 'Error handling voicemail detection:', error);
        
        // Even if there's an error, still return a successful response with hang-up header
        return res.json({
            success: true,
            message: 'Hang up requested despite error',
            error: error.message,
            action: 'hang-up'
        });
    }
});

// Add a cleanup function to periodically clear old voicemail detection tracking entries
// This prevents memory leaks from accumulating over time
setInterval(() => {
    const now = Date.now();
    let cleaned = 0;
    
    voicemailDetectionTracker.forEach((data, callId) => {
        // Clean up entries older than 1 hour
        if (now - data.timestamp > 3600000) {
            voicemailDetectionTracker.delete(callId);
            cleaned++;
        }
    });
    
    if (cleaned > 0) {
        console.log(`Cleaned up ${cleaned} stale voicemail detection entries`);
    }
}, 300000); // Run every 5 minutes

// Legacy AMD status endpoint - now primarily for logging and backup processing
// Main AMD processing is handled by /api/v1/amd-result/:callSid
app.post('/api/v1/amd-status', async (req, res) => {
    const { CallSid, AnsweredBy, CallStatus, MachineDetectionDuration, Direction, From, To } = req.body;
    
    console.log(`Legacy AMD status update for call ${CallSid}:`, {
        answeredBy: AnsweredBy,
        status: CallStatus,
        machineDetectionDuration: MachineDetectionDuration,
        direction: Direction,
        from: From,
        to: To,
        timestamp: new Date().toISOString(),
        note: 'This endpoint is now legacy - main processing in /api/v1/amd-result'
    });

    try {
        // Update database record with AMD information
        await supabase
            .from('calls')
            .update({
                answered_by: AnsweredBy,
                machine_detection_duration: MachineDetectionDuration
            })
            .eq('call_sid', CallSid);

        // For async AMD (if any legacy calls still use it), handle voicemail termination
        if (AnsweredBy === 'machine_start' || AnsweredBy === 'machine_end_beep' || AnsweredBy === 'machine_end_silence') {
            console.log(`Legacy AMD: Terminating voicemail call ${CallSid}`);
            await callTracker.endCall(CallSid);
            
            // Update call as completed voicemail
            await supabase
                .from('calls')
                .update({
                    status: 'completed',
                    end_time: new Date().toISOString(),
                    disposition: 'voicemail'
                })
                .eq('call_sid', CallSid);
        }

        res.sendStatus(200);
    } catch (error) {
        console.error('Error processing legacy AMD status:', error);
        res.sendStatus(500);
    }
});

// AMD Result Handler - Creates Ultravox call only for humans (cost optimization)
app.post('/api/v1/amd-result', async (req, res) => {
    // 🛡️ CRITICAL SAFETY NET: Ensure we ALWAYS return TwiML to prevent calls getting stuck in "initiated" status
    // Twilio expects XML responses - HTTP errors leave calls orphaned
    const createEmergencyHangupTwiML = (reason) => {
        const twiml = new twilio.twiml.VoiceResponse();
        twiml.say({ voice: 'alice' }, 'An error occurred. Please try again later.');
        twiml.hangup();
        console.error(`🚨 AMD SAFETY NET TRIGGERED: ${reason} - Returning hangup TwiML to prevent stuck call`);
        return twiml.toString();
    };
    
    try {
        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
            console.log('\n=== AMD Result Handler ===');
            console.log('Request body:', req.body);
            console.log('Request query:', req.query);
        }
        
        const { CallSid, AnsweredBy, CallStatus, MachineDetectionDuration, Direction, From, To } = req.body;
        const callSid = CallSid; // Get CallSid from request body instead of URL params
        const { temp_id, type, callDetailsId, organizationId: queryOrgId } = req.query;
        
        // Validate required parameters - but return TwiML instead of HTTP error
        if (!CallSid) {
            console.error('AMD Result: Missing CallSid in request');
            return res.type('text/xml').send(createEmergencyHangupTwiML('Missing CallSid'));
        }
        
        // Determine call type and get the correct temp ID
        const isManualCall = type !== 'campaign';
        const isCampaignCall = type === 'campaign';
        const tempId = temp_id || callDetailsId; // Support both parameter names for backward compatibility
        
        // 🔀 DEV WEBHOOK ROUTING: Forward to dev backend if this is a dev org
        // Only route if this request wasn't already forwarded from production
        const isForwardedRequest = req.headers['x-forwarded-from'] === 'production';
    
    if (!isForwardedRequest) {
        // We need to get the organization ID first before we can check routing
        let organizationIdForRouting = queryOrgId;
        
        if (!organizationIdForRouting && tempId) {
            // Get org ID from temp_call_details for routing check
            const { data: tempData } = await supabaseServiceRole
                .from('temp_call_details')
                .select('organization_id')
                .eq('id', tempId)
                .single();
            organizationIdForRouting = tempData?.organization_id;
        }
        
        if (organizationIdForRouting) {
            const { isDevOrganization, forwardToDevBackend, logRoutingDecision } = await import('./src/shared/middleware/dev-webhook-router.js');
            
            if (isDevOrganization(organizationIdForRouting)) {
                logRoutingDecision(organizationIdForRouting, '/api/v1/amd-result', true);
                
                try {
                    const devResponse = await forwardToDevBackend(req, '/api/v1/amd-result');
                    return res.status(devResponse.status).send(devResponse.data);
                } catch (error) {
                    console.error('[AMD] Dev backend forwarding failed:', error);
                    // Fall through to process locally if forwarding fails
                }
            }
        }
    }
        
        // Retrieve call details from database
        let callDetails = null;
        let ultravoxCallId = null;
        let organizationId = queryOrgId; // Use mutable variable for organization ID
        let transferMode = null; // Store transfer mode from temp_call_details
        let transferNumber = null; // Store transfer number from temp_call_details
        let callerIdMode = null; // Store caller ID mode from temp_call_details
        try {
            if (tempId) {
            // 🔍 CRITICAL DEBUG: Log what we're querying for
            console.log(`🔍 AMD Webhook: Querying temp_call_details for temp_id: ${tempId}`);
            
            // 🔄 RACE CONDITION FIX: Retry with exponential backoff
            // The INSERT in autodialer uses RETURNING (via .select().single()) which guarantees
            // the record is committed, but there can be a tiny window where the AMD webhook
            // fires before the INSERT completes. Retries handle this rare race condition.
            // 
            // TIMING BUDGET: Twilio has 5s webhook limit. Worst case must stay under 4s to leave
            // margin for remaining handler processing. With 3 retries at 1s each + delays (50+100ms):
            // Worst case: 1s + 50ms + 1s + 100ms + 1s = 3.15s (safe margin)
            const MAX_RETRIES = 3;
            const BASE_DELAY_MS = 50; // 50ms, 100ms backoff (total 150ms max delay)
            let data = null;
            let error = null;
            
            for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
                const queryResult = await queryWithTimeout(
                    () => supabaseServiceRole
                        .from('temp_call_details')
                        .select('call_details, organization_id, id, created_at, expires_at, transfer_mode, transfer_number, caller_id_mode')
                        .eq('id', tempId)
                        .single(),
                    1000, // 1s timeout per attempt (total ~3.15s worst case for all retries)
                    {
                        operation: 'temp_call_details_query',
                        tempId,
                        callSid,
                        attempt
                    }
                );
                
                data = queryResult.data;
                error = queryResult.error;
                
                if (data && !error) {
                    if (attempt > 1) {
                        console.log(`✅ AMD Webhook: temp_call_details found on retry attempt ${attempt}/${MAX_RETRIES}`);
                    }
                    break;
                }
                
                // Only retry if record not found (not on other errors)
                if (attempt < MAX_RETRIES && (!data || error?.code === 'PGRST116')) {
                    const delay = BASE_DELAY_MS * Math.pow(2, attempt - 1);
                    console.log(`⏳ AMD Webhook: temp_call_details not found, retrying in ${delay}ms (attempt ${attempt}/${MAX_RETRIES})`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            }
                
            // 🔍 CRITICAL DEBUG: Log query result
            console.log(`🔍 AMD Webhook: Query result for temp_id ${tempId}:`, {
                found: !!data,
                hasError: !!error,
                errorCode: error?.code,
                errorMessage: error?.message,
                dataKeys: data ? Object.keys(data) : null,
                organization_id: data?.organization_id,
                created_at: data?.created_at,
                expires_at: data?.expires_at,
                transfer_mode: data?.transfer_mode,
                transfer_number: data?.transfer_number,
                caller_id_mode: data?.caller_id_mode
            });
                
            if (error || !data) {
                console.error(`❌ Error retrieving call details for ${callSid} (temp_id: ${tempId}) after ${MAX_RETRIES} attempts:`, error);
                
                // 🔍 CRITICAL DEBUG: Check if any record exists with this temp_id (maybe different columns)
                const { data: checkData, error: checkError } = await supabaseServiceRole
                    .from('temp_call_details')
                    .select('*')
                    .eq('id', tempId);
                    
                console.log(`🔍 AMD Webhook: Broader query result (all columns):`, {
                    foundRecords: checkData?.length || 0,
                    records: checkData,
                    checkError: checkError
                });
                
                // Return hangup TwiML instead of HTTP error
                return res.type('text/xml').send(createEmergencyHangupTwiML(`Call details not found for temp_id: ${tempId}`));
            }
            
            callDetails = data.call_details;
            organizationId = organizationId || data.organization_id; // Use org ID from temp record if not in query
            
            // 🔒 AMD RACE FIX: Read transfer settings from calls table FIRST (primary source)
            // Then fall back to temp_call_details if not found in calls table
            // This prevents race condition where AMD fires before temp_call_details is fully populated
            try {
                const { data: callRecord, error: callError } = await supabaseServiceRole
                    .from('calls')
                    .select('transfer_mode, transfer_number, caller_id_mode')
                    .eq('call_sid', callSid)
                    .eq('organization_id', organizationId)
                    .single();
                
                if (callRecord && !callError) {
                    // Use transfer settings from calls table (most reliable source)
                    transferMode = callRecord.transfer_mode;
                    transferNumber = callRecord.transfer_number;
                    callerIdMode = callRecord.caller_id_mode;
                    console.log(`🔒 AMD RACE FIX: Using transfer settings from calls table (primary source):`, {
                        callSid,
                        transfer_mode: transferMode,
                        transfer_number: transferNumber,
                        caller_id_mode: callerIdMode
                    });
                } else {
                    // Fallback to temp_call_details (for backward compatibility)
                    transferMode = data.transfer_mode;
                    transferNumber = data.transfer_number;
                    callerIdMode = data.caller_id_mode;
                    console.log(`⚠️ AMD: Call record not found, using temp_call_details transfer settings (fallback):`, {
                        callSid,
                        transfer_mode: transferMode,
                        transfer_number: transferNumber,
                        caller_id_mode: callerIdMode,
                        callError: callError?.message
                    });
                }
            } catch (transferLookupError) {
                // If lookup fails, use temp_call_details as final fallback
                transferMode = data.transfer_mode;
                transferNumber = data.transfer_number;
                callerIdMode = data.caller_id_mode;
                console.error(`❌ AMD: Error looking up call record, using temp_call_details (fallback):`, transferLookupError);
            }
            
            // BUG FIX #6: CRITICAL VALIDATION - Hang up immediately if phone transfer has missing number
            // This prevents the call from reaching connect-action where it would fail anyway
            if (transferMode === 'phone' && !transferNumber) {
                console.error(`🛑 AMD VALIDATION FAILED: transfer_mode is 'phone' but transfer_number is NULL - HANGING UP`, {
                    callSid,
                    transfer_mode: transferMode,
                    transfer_number: transferNumber,
                    temp_id: tempId,
                    organization_id: organizationId,
                    note: 'Campaign configuration error - phone transfer requires valid transfer_number'
                });
                
                // Update call record to mark as failed with clear error message
                await supabaseServiceRole
                    .from('calls')
                    .update({
                        status: 'failed',
                        transfer_status: 'failed',
                        transfer_error: 'Phone transfer mode configured but missing transfer_number - campaign setup error',
                        ended_at: new Date().toISOString()
                    })
                    .eq('call_sid', callSid)
                    .eq('organization_id', organizationId);
                
                // Return TwiML with error message and hangup
                const errorTwiml = new twilio.twiml.VoiceResponse();
                errorTwiml.say({ voice: 'alice' }, 'We encountered a configuration issue. Please contact support.');
                errorTwiml.hangup();
                return res.type('text/xml').send(errorTwiml.toString());
            }
            
            // 🚨 STALE CALL PROTECTION: Check if temp_call_details is older than 2 minutes
            // AMD normally completes in 5-10 seconds. If we're processing a temp record that's
            // 2+ minutes old, it's likely from a crashed server session (zombie call).
            const tempRecordAge = Date.now() - new Date(data.created_at).getTime();
            const TEMP_RECORD_MAX_AGE_MS = 2 * 60 * 1000; // 2 minutes
            
            if (tempRecordAge > TEMP_RECORD_MAX_AGE_MS) {
                const ageInSeconds = Math.floor(tempRecordAge / 1000);
                console.error(`🛑 STALE CALL REJECTED: temp_call_details ${tempId} is ${ageInSeconds}s old (max: 120s)`, {
                    temp_id: tempId,
                    callSid,
                    created_at: data.created_at,
                    age_seconds: ageInSeconds,
                    max_age_seconds: 120,
                    organization_id: organizationId,
                    note: 'This is likely a zombie call from a crashed server session'
                });
                
                // Mark the temp record as expired to prevent future processing
                await supabaseServiceRole
                    .from('temp_call_details')
                    .update({ 
                        expires_at: new Date().toISOString(),
                        processing_error: `Rejected as stale (${ageInSeconds}s old)`
                    })
                    .eq('id', tempId);
                
                // Return hangup TwiML instead of HTTP error
                const hangupTwiml = new twilio.twiml.VoiceResponse();
                hangupTwiml.hangup();
                return res.type('text/xml').send(hangupTwiml.toString());
            }
            
            // 🔍 CRITICAL DEBUG: Log successful retrieval
            console.log(`✅ AMD Webhook: Successfully retrieved temp_call_details:`, {
                temp_id: tempId,
                organization_id: organizationId,
                has_call_details: !!callDetails,
                call_type: callDetails?.call_type,
                transfer_mode: transferMode,
                transfer_number: transferNumber,
                caller_id_mode: callerIdMode,
                age_seconds: Math.floor(tempRecordAge / 1000)
            });
            
            // 🛑 PAUSED CAMPAIGN PROTECTION: Check if campaign is paused
            // Only reject machine/voicemail calls - NEVER hang up on humans
            const campaignId = callDetails?.campaign_id;
            if (campaignId && isCampaignCall) {
                const { data: campaign, error: campaignError } = await supabaseServiceRole
                    .from('campaigns')
                    .select('status, name')
                    .eq('id', campaignId)
                    .eq('organization_id', organizationId)
                    .single();
                
                if (campaignError) {
                    console.error(`⚠️ AMD Webhook: Error checking campaign status for ${campaignId}:`, campaignError);
                    // Continue processing - don't block on campaign check errors
                } else if (campaign && campaign.status !== 'active') {
                    // 🚨 CRITICAL: Only reject non-human calls for paused campaigns
                    // If a human answered, we MUST continue the call - hanging up on a human is bad UX
                    const isHuman = AnsweredBy === 'human';
                    
                    console.log(`🔍 PAUSED CAMPAIGN CHECK: Campaign "${campaign.name}" is ${campaign.status}`, {
                        campaign_id: campaignId,
                        campaign_name: campaign.name,
                        campaign_status: campaign.status,
                        answered_by: AnsweredBy,
                        is_human: isHuman,
                        callSid,
                        temp_id: tempId,
                        organization_id: organizationId,
                        decision: isHuman ? 'CONTINUE - Human answered' : 'REJECT - Machine/voicemail for paused campaign'
                    });
                    
                    if (!isHuman) {
                        // Safe to hang up on machine/voicemail calls
                        console.error(`🛑 PAUSED CAMPAIGN AMD REJECTED: Campaign "${campaign.name}" is ${campaign.status} - rejecting ${AnsweredBy} call`, {
                            campaign_id: campaignId,
                            campaign_name: campaign.name,
                            campaign_status: campaign.status,
                            answered_by: AnsweredBy,
                            callSid,
                            temp_id: tempId,
                            organization_id: organizationId,
                            note: `AMD result rejected because campaign was ${campaign.status} and call went to ${AnsweredBy}`
                        });
                        
                        // Mark temp record as rejected
                        await supabaseServiceRole
                            .from('temp_call_details')
                            .update({ 
                                processing_error: `Campaign ${campaign.status} - ${AnsweredBy} call rejected`
                            })
                            .eq('id', tempId);
                        
                        // Return TwiML to hang up immediately
                        const twiml = new twilio.twiml.VoiceResponse();
                        twiml.hangup();
                        return res.type('text/xml').send(twiml.toString());
                    } else {
                        // Human answered - continue processing even though campaign is paused
                        console.log(`✅ PAUSED CAMPAIGN OVERRIDE: Campaign "${campaign.name}" is ${campaign.status} BUT human answered - continuing call to avoid hanging up on person`, {
                            campaign_id: campaignId,
                            campaign_name: campaign.name,
                            campaign_status: campaign.status,
                            answered_by: AnsweredBy,
                            callSid,
                            note: 'Proceeding with human call despite paused campaign to avoid bad UX'
                        });
                    }
                } else {
                    console.log(`✅ AMD Webhook: Campaign "${campaign?.name}" is active - proceeding with AMD result`);
                }
            }
            
            // DON'T delete temp_call_details yet - billing webhook needs it
            // It will be cleaned up after billing completes or expire naturally
            console.log(`✅ AMD Webhook: Keeping temp_call_details record ${tempId} for billing webhook`);
        } else {
            console.log(`⚠️ AMD Webhook: No temp_id provided in query params`);
        }
        } catch (dbError) {
            console.error(`💥 Database error retrieving call details for ${callSid}:`, dbError);
            // Return hangup TwiML instead of HTTP error
            return res.type('text/xml').send(createEmergencyHangupTwiML(`Database error: ${dbError.message}`));
        }
        
        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
            console.log(`AMD result for call ${callSid}:`, {
                answeredBy: AnsweredBy,
                status: CallStatus,
                machineDetectionDuration: MachineDetectionDuration,
                direction: Direction,
                from: From,
                to: To,
                hasCallDetails: !!callDetails,
                organizationId,
                callType: isCampaignCall ? 'campaign' : 'manual',
                tempId,
                timestamp: new Date().toISOString()
            });
        }

        const twiml = new twilio.twiml.VoiceResponse();

        // Check AMD result
        if (AnsweredBy === 'human') {
            console.log(`Human detected for call ${callSid} - creating Ultravox call and connecting`);
            
            // NOW create Ultravox call (only for humans - cost optimization!)
            if (!callDetails) {
                console.error(`No call details available for human call ${callSid}`);
                // Return hangup TwiML instead of HTTP error
                return res.type('text/xml').send(createEmergencyHangupTwiML('Missing call details'));
            }
            
            // BUG FIX #5: IDEMPOTENCY CHECK - Prevent duplicate Ultravox calls on webhook retries
            // Check if Ultravox call was already created for this CallSid
            const { data: existingCallWithUltravox, error: idempotencyCheckError } = await supabaseServiceRole
                .from('calls')
                .select('ultravox_call_id, id, metadata')
                .eq('call_sid', callSid)
                .eq('organization_id', organizationId)
                .maybeSingle();
            
            if (!idempotencyCheckError && existingCallWithUltravox?.ultravox_call_id) {
                console.warn(`⚠️ IDEMPOTENCY: Ultravox call already exists for ${callSid} (ultravox_call_id: ${existingCallWithUltravox.ultravox_call_id}). This is likely a Twilio webhook retry. Reusing existing call.`);
                ultravoxCallId = existingCallWithUltravox.ultravox_call_id;
                
                // Try to get joinUrl from stored metadata
                const storedJoinUrl = existingCallWithUltravox.metadata?.joinUrl;
                
                if (storedJoinUrl) {
                    console.log(`✅ IDEMPOTENCY: Found stored joinUrl in metadata, reusing for ${callSid}`);
                    
                    // Build TwiML with stored joinUrl and return immediately
                    const connect = twiml.connect({
                        action: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/connect-action`
                    });
                    connect.stream({
                        url: storedJoinUrl,
                        track: 'inbound_track',
                        statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/stream-status`,
                        statusCallbackMethod: 'POST'
                    });
                    
                    console.log(`✅ IDEMPOTENCY: Returning TwiML with existing Ultravox call for ${callSid}`);
                    return res.type('text/xml').send(twiml.toString());
                } else {
                    console.error(`⚠️ IDEMPOTENCY: Ultravox call exists but joinUrl not found in metadata for ${callSid}. Hanging up to prevent duplicate calls.`);
                    // Most conservative approach - hang up rather than create duplicate
                    return res.type('text/xml').send(createEmergencyHangupTwiML('Webhook retry detected but joinUrl unavailable'));
                }
            }
            
            console.log('\n=== Creating Ultravox Call (Human Detected) ===');
            
            // 🛡️ SAFETY NET: Wrap Ultravox call creation with timeout protection
            let ultravoxResponse;
            try {
                // Use retry logic for Ultravox call creation (handles temporary API failures)
                // Maximum 3 seconds total for this operation to prevent Twilio timeout
                ultravoxResponse = await Promise.race([
                    retryWithExponentialBackoff(
                        () => createUltravoxCall(callDetails),
                        2, // maxRetries (reduced from 3)
                        500, // baseDelay (500ms, 1s)
                        {
                            operation: 'createUltravoxCall',
                            callSid,
                            tempId,
                            organizationId,
                            callType: isCampaignCall ? 'campaign' : 'manual'
                        }
                    ),
                    new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('Ultravox call creation timeout')), 3000)
                    )
                ]);
            } catch (ultravoxError) {
                console.error(`🚨 ULTRAVOX CALL CREATION FAILED for ${callSid}:`, ultravoxError);
                // Return hangup TwiML instead of crashing
                return res.type('text/xml').send(createEmergencyHangupTwiML(`Ultravox error: ${ultravoxError.message}`));
            }
            
            ultravoxCallId = ultravoxResponse.callId;
            const ultravoxJoinUrl = ultravoxResponse.joinUrl;
            console.log(`✅ Ultravox call created for human: ${ultravoxCallId}`);
            console.log(`Using Ultravox joinUrl: ${ultravoxJoinUrl}`);
            
            // Update temp_call_details with ultravox_call_id for billing webhook
            if (tempId && ultravoxCallId) {
                await supabaseServiceRole
                    .from('temp_call_details')
                    .update({ ultravox_call_id: ultravoxCallId })
                    .eq('id', tempId);
                console.log(`✅ AMD Webhook: Updated temp_call_details ${tempId} with ultravox_call_id ${ultravoxCallId}`);
            }
            
            // Connect to Ultravox - only for humans
            const connect = twiml.connect({
                action: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/connect-action`
            });
            connect.stream({
                url: ultravoxJoinUrl,
                track: 'inbound_track',
                statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/stream-status`,
                statusCallbackMethod: 'POST'
            });

            // Update existing call record with AMD and Ultravox details
            // For campaign calls, the record was already created during call initiation
            console.log(`[AMD] Human detected - updating existing call record for ${isCampaignCall ? 'campaign' : 'manual'} call ${callSid}`);
            
            try {
                // 🔧 RACE CONDITION FIX: For campaign calls, try to find record by temp_id FIRST
                // The call record is created with temp_id before Twilio responds with call_sid
                // AMD webhook may fire before call_sid is updated on the record
                let existingCall = null;
                let checkError = null;
                
                if (isCampaignCall && tempId) {
                    console.log(`[AMD] 🔍 Campaign call - checking for record by temp_id first: ${tempId}`);
                    const tempIdResult = await supabaseServiceRole
                        .from('calls')
                        .select('id, amd_pending, call_sid, temp_id')
                        .eq('temp_id', tempId)
                        .eq('organization_id', organizationId)
                        .single();
                    
                    if (tempIdResult.data) {
                        existingCall = tempIdResult.data;
                        console.log(`[AMD] ✅ Found call record by temp_id:`, {
                            id: existingCall.id,
                            temp_id: existingCall.temp_id,
                            call_sid: existingCall.call_sid || 'NOT YET SET',
                            amd_pending: existingCall.amd_pending
                        });
                    } else {
                        console.log(`[AMD] ⚠️ No record found by temp_id, falling back to call_sid lookup`);
                    }
                }
                
                // Fallback to call_sid lookup if temp_id lookup failed or not a campaign call
                if (!existingCall) {
                    const callSidResult = await supabaseServiceRole
                        .from('calls')
                        .select('id, amd_pending, call_sid, temp_id')
                        .eq('call_sid', callSid)
                        .eq('organization_id', organizationId)
                        .single();
                    
                    existingCall = callSidResult.data;
                    checkError = callSidResult.error;
                }
                
                if (checkError || !existingCall) {
                    // Call record doesn't exist (manual calls only) - create it
                    if (!isCampaignCall) {
                        console.log(`[AMD] No existing call record found - creating new record for manual call ${callSid}`);
                        await callTracker.addCall(
                            callSid,
                            callDetails.lead?.phone_number || To,
                            null, // joinUrl
                            {
                                id: callDetails.lead?.id,
                                campaign_id: null,
                                full_name: callDetails.lead?.full_name,
                                phone_number: callDetails.lead?.phone_number,
                                answered_by: 'human',
                                machine_detection_duration: MachineDetectionDuration,
                                amd_pending: false,
                                from_did: callDetails.from_did || From
                            },
                            ultravoxCallId,
                            organizationId
                        );
                        console.log(`[AMD] New call record created for manual call ${callSid}`);
                    } else {
                        console.log(`[AMD] ❌ CRITICAL: Campaign call ${callSid} has no record even by temp_id ${tempId} - this should not happen`);
                        
                        // Last resort: Insert a new record for this campaign call
                        if (ultravoxCallId) {
                            console.log(`[AMD] 🚨 EMERGENCY: Creating call record for orphaned campaign call:`, {
                                callSid,
                                tempId,
                                ultravoxCallId,
                                organizationId,
                                timestamp: new Date().toISOString()
                            });
                            
                            const emergencyRecord = {
                                call_sid: callSid,
                                temp_id: tempId,
                                ultravox_call_id: ultravoxCallId,
                                organization_id: organizationId,
                                campaign_id: callDetails?.campaign_id || null,
                                lead_id: callDetails?.lead?.id || null,
                                to_number: callDetails?.lead?.phone_number || To,
                                from_number: callDetails?.from_did || From,
                                answered_by: 'human',
                                machine_detection_duration: MachineDetectionDuration,
                                call_connected: true,
                                call_outcome: 'human_answered',
                                human_answer_timestamp: new Date().toISOString(),
                                status: 'in-progress',
                                amd_pending: false,
                                billing_status: 'pending',
                                transfer_mode: transferMode || 'softphone',
                                transfer_number: transferNumber || null,
                                caller_id_mode: callerIdMode || 'lojiq_number',
                                metadata: {
                                    joinUrl: ultravoxJoinUrl,
                                    ai_agent_id: callDetails?.ai_agent_id || null,
                                    emergency_insert: true,
                                    reason: 'AMD race condition - no record found'
                                },
                                created_at: new Date().toISOString()
                            };
                            
                            const { data: insertedCall, error: insertError } = await supabaseServiceRole
                                .from('calls')
                                .insert(emergencyRecord)
                                .select('id')
                                .single();
                            
                            if (insertError) {
                                console.error(`[AMD] ❌ Emergency insert failed:`, insertError);
                            } else {
                                console.log(`[AMD] ✅ Emergency call record created with id: ${insertedCall.id}`);
                                
                                // Add to in-memory maps
                                if (callTracker && callTracker.ultravoxToTwilioMap) {
                                    callTracker.ultravoxToTwilioMap.set(ultravoxCallId, callSid);
                                    console.log(`[AMD] ✅ Added to ultravoxToTwilioMap`);
                                    
                                    const callObject = {
                                        callSid: callSid,
                                        ultravoxCallId: ultravoxCallId,
                                        phoneNumber: callDetails?.lead?.phone_number || To,
                                        joinUrl: ultravoxJoinUrl,
                                        leadData: callDetails?.lead || null,
                                        organization_id: organizationId,
                                        campaign_id: callDetails?.campaign_id || null,
                                        status: 'in-progress',
                                        answered_by: 'human',
                                        startTime: Date.now(),
                                        metadata: emergencyRecord.metadata,
                                        transfer_mode: transferMode,
                                        transfer_number: transferNumber,
                                        caller_id_mode: callerIdMode
                                    };
                                    callTracker.activeCalls.set(ultravoxCallId, callObject);
                                    console.log(`[AMD] ✅ Added to activeCalls (emergency). Total: ${callTracker.activeCalls.size}`);
                                }
                            }
                        }
                    }
                } else {
                    // Call record exists (campaign calls) - update it
                    // 🔧 RACE CONDITION FIX: Use record ID for update, not call_sid
                    // call_sid may not exist on record yet if AMD fired before Twilio callback
                    console.log(`[AMD] Updating existing call record id=${existingCall.id} for ${callSid} (amd_pending: ${existingCall.amd_pending})`);
                    
                    const updateData = {
                        answered_by: 'human',
                        machine_detection_duration: MachineDetectionDuration,
                        ultravox_call_id: ultravoxCallId,
                        status: 'in-progress',
                        amd_pending: false,
                        call_connected: true,
                        call_outcome: 'human_answered',
                        human_answer_timestamp: new Date().toISOString()
                    };
                    
                    // 🔧 RACE CONDITION FIX: Also set call_sid if it wasn't set yet
                    if (!existingCall.call_sid && callSid) {
                        updateData.call_sid = callSid;
                        console.log(`[AMD] ✅ Setting call_sid on record (was not set): ${callSid}`);
                    }
                    
                    // 🚀 CAMPAIGN TRANSFER FIX: Copy transfer settings from temp_call_details
                    // This ensures campaign calls use phone transfer mode instead of defaulting to softphone
                    if (transferMode) {
                        updateData.transfer_mode = transferMode;
                        console.log(`[AMD] ✅ Copying transfer_mode from temp_call_details: ${transferMode}`);
                    }
                    if (transferNumber) {
                        updateData.transfer_number = transferNumber;
                        console.log(`[AMD] ✅ Copying transfer_number from temp_call_details: ${transferNumber}`);
                    }
                    if (callerIdMode) {
                        updateData.caller_id_mode = callerIdMode;
                        console.log(`[AMD] ✅ Copying caller_id_mode from temp_call_details: ${callerIdMode}`);
                    }
                    
                    console.log(`[AMD] 🔍 DIAGNOSTIC: About to update database with ultravox_call_id:`, {
                        recordId: existingCall.id,
                        callSid,
                        ultravoxCallId,
                        organizationId,
                        updateData,
                        timestamp: new Date().toISOString()
                    });
                    
                    // 🔧 RACE CONDITION FIX: Update by record ID, not call_sid
                    // This ensures we update the correct record even if call_sid isn't set yet
                    const { data: updateResult, error: updateError, count } = await supabaseServiceRole
                        .from('calls')
                        .update(updateData)
                        .eq('id', existingCall.id)
                        .select('id, ultravox_call_id, call_sid');
                    
                    if (updateError) {
                        console.error(`[AMD] ❌ DATABASE UPDATE FAILED:`, {
                            error: updateError.message,
                            code: updateError.code,
                            details: updateError.details,
                            hint: updateError.hint,
                            recordId: existingCall.id,
                            callSid,
                            ultravoxCallId,
                            organizationId
                        });
                    } else if (!updateResult || updateResult.length === 0) {
                        // 🔧 RACE CONDITION FIX: Detect silent failures (0 rows updated)
                        console.error(`[AMD] ❌ DATABASE UPDATE RETURNED 0 ROWS - SILENT FAILURE:`, {
                            recordId: existingCall.id,
                            callSid,
                            ultravoxCallId,
                            organizationId,
                            updateResult,
                            timestamp: new Date().toISOString()
                        });
                    } else {
                        console.log(`[AMD] ✅ Database update successful for record id=${existingCall.id}:`, {
                            updatedRows: updateResult.length,
                            ultravox_call_id: updateResult[0]?.ultravox_call_id,
                            call_sid: updateResult[0]?.call_sid
                        });
                    }
                    
                    // IMPORTANT: Add the Ultravox-to-Twilio mapping for campaign calls
                    console.log(`[AMD] Checking mapping conditions:`, {
                        ultravoxCallId,
                        hasCallTracker: !!callTracker,
                        hasUltravoxToTwilioMap: !!(callTracker && callTracker.ultravoxToTwilioMap),
                        timestamp: new Date().toISOString()
                    });
                    
                    if (ultravoxCallId && callTracker && callTracker.ultravoxToTwilioMap) {
                        console.log(`[AMD] Adding Ultravox-to-Twilio mapping for campaign call:`, {
                            ultravoxCallId,
                            twilioCallSid: callSid,
                            timestamp: new Date().toISOString()
                        });
                        callTracker.ultravoxToTwilioMap.set(ultravoxCallId, callSid);
                        console.log(`[AMD] ✅ Mapping added successfully. Total mappings: ${callTracker.ultravoxToTwilioMap.size}`);
                        
                        // 🔥 CRITICAL FIX: Add call to activeCalls so tool endpoints can find it
                        // This fixes potential deals, transfers, and DNC which all depend on finding calls here
                        console.log(`[AMD] 🔥 CRITICAL FIX: Adding call to callTracker.activeCalls for ultravox_call_id: ${ultravoxCallId}`);
                        const callObject = {
                            callSid: callSid,
                            ultravoxCallId: ultravoxCallId,
                            phoneNumber: callDetails?.lead?.phone_number || To,
                            joinUrl: ultravoxJoinUrl,
                            leadData: callDetails?.lead || null,
                            organization_id: organizationId,
                            campaign_id: callDetails?.campaign_id || null,
                            status: 'in-progress',
                            answered_by: 'human',
                            startTime: Date.now(),
                            metadata: {
                                joinUrl: ultravoxJoinUrl,
                                ai_agent_id: callDetails?.ai_agent_id || null,
                                transfer_mode: transferMode,
                                transfer_number: transferNumber,
                                caller_id_mode: callerIdMode
                            },
                            transfer_mode: transferMode,
                            transfer_number: transferNumber,
                            caller_id_mode: callerIdMode
                        };
                        
                        // Add to activeCalls using ultravox_call_id as the key (this is what tool endpoints look for)
                        callTracker.activeCalls.set(ultravoxCallId, callObject);
                        console.log(`[AMD] ✅ Call added to activeCalls. Total active calls: ${callTracker.activeCalls.size}`);
                        console.log(`[AMD] 🔍 Call object structure:`, {
                            ultravoxCallId,
                            callSid,
                            organization_id: organizationId,
                            campaign_id: callDetails?.campaign_id,
                            has_leadData: !!callDetails?.lead,
                            transfer_mode: transferMode,
                            transfer_number: transferNumber
                        });
                    } else {
                        console.error(`[AMD] ❌ Cannot add mapping - missing requirements:`, {
                            ultravoxCallId: ultravoxCallId || 'MISSING',
                            callTracker: callTracker ? 'present' : 'MISSING',
                            ultravoxToTwilioMap: (callTracker && callTracker.ultravoxToTwilioMap) ? 'present' : 'MISSING'
                        });
                    }
                }
                
                console.log(`[AMD] Call record processing completed successfully for ${callSid}`);
                
                // Campaign attempt count is already updated when call is initiated
                // No need to update again in AMD handler to avoid double counting
                if (isCampaignCall && callDetails.lead?.id) {
                    console.log(`[Campaign AMD] Campaign attempt already recorded during call initiation for lead ${callDetails.lead.id}`);
                }
                
            } catch (error) {
                console.error(`[AMD] Error creating call record for ${callSid}:`, error);
            }

        } else if (AnsweredBy === 'machine_start' || AnsweredBy === 'machine_end_beep' || AnsweredBy === 'machine_end_silence') {
            console.log(`Voicemail detected for call ${callSid} - playing message and hanging up`);
            
            // Voicemail detected - play message and hang up (no Ultravox cost)
            twiml.say({
                voice: 'alice',
                language: 'en-US'
            }, 'Hello, this is an automated call. Please call us back at your convenience. Thank you.');
            twiml.hangup();

            // Handle voicemail for both manual and campaign calls
            console.log(`[AMD] Voicemail detected for ${isCampaignCall ? 'campaign' : 'manual'} call ${callSid}`);
            
            try {
                // Check if call record already exists (for campaign calls)
                const { data: existingCall, error: checkError } = await supabase
                    .from('calls')
                    .select('id, amd_pending')
                    .eq('call_sid', callSid)
                    .eq('organization_id', organizationId)
                    .single();
                
                if (checkError || !existingCall) {
                    // Call record doesn't exist (manual calls only) - create it
                    if (!isCampaignCall) {
                        console.log(`[AMD] No existing call record found - creating new voicemail record for manual call ${callSid}`);
                        await callTracker.addCall(
                            callSid,
                            callDetails.lead?.phone_number || To,
                            null, // joinUrl
                            {
                                id: callDetails.lead?.id,
                                campaign_id: null,
                                full_name: callDetails.lead?.full_name,
                                phone_number: callDetails.lead?.phone_number,
                                answered_by: AnsweredBy,
                                machine_detection_duration: MachineDetectionDuration,
                                amd_pending: false,
                                status: 'voicemail',
                                from_did: callDetails.from_did || From
                            },
                            null, // no ultravoxCallId for voicemail
                            organizationId
                        );
                        console.log(`[AMD] New voicemail call record created for manual call ${callSid}`);
                    } else {
                        console.log(`[AMD] Campaign call ${callSid} should have existing record - this may indicate a race condition`);
                    }
                } else {
                    // Call record exists (campaign calls) - update it
                    console.log(`[AMD] Updating existing call record for voicemail ${callSid} (amd_pending: ${existingCall.amd_pending})`);
                    await supabase
                        .from('calls')
                        .update({
                            answered_by: AnsweredBy,
                            machine_detection_duration: MachineDetectionDuration,
                            status: 'voicemail',
                            amd_pending: false,
                            ultravox_call_id: null, // Ensure no Ultravox call ID for voicemail
                            call_connected: false,
                            call_outcome: 'voicemail'
                        })
                        .eq('call_sid', callSid)
                        .eq('organization_id', organizationId);
                    console.log(`[AMD] Existing call record updated for voicemail ${callSid}`);
                }
                
                console.log(`[AMD] Voicemail call record processing completed for ${callSid}`);
                
                // Campaign attempt count already updated during call initiation
                // Just update the lead status for voicemail to allow retries
                if (isCampaignCall && callDetails.lead?.id) {
                    console.log(`[Campaign AMD] Voicemail - updating lead ${callDetails.lead.id} status for retry eligibility`);
                    
                    const { error: updateError } = await supabase
                        .from('leads')
                        .update({
                            status: 'voicemail' // Allows retries per campaign settings
                        })
                        .eq('id', callDetails.lead.id)
                        .eq('organization_id', organizationId);

                    if (updateError) {
                        console.error(`[Campaign AMD] Error updating lead status for voicemail:`, updateError);
                    } else {
                        console.log(`[Campaign AMD] Lead status updated to voicemail for retry eligibility - lead ${callDetails.lead.id}`);
                    }
                }
                
            } catch (error) {
                console.error(`[AMD] Error handling voicemail for ${callSid}:`, error);
            }

        } else if (AnsweredBy === 'fax') {
            console.log(`Fax detected for call ${callSid} - hanging up`);
            
            // Fax detected - hang up immediately
            twiml.hangup();

            // Handle fax for both manual and campaign calls
            console.log(`[AMD] Fax detected for ${isCampaignCall ? 'campaign' : 'manual'} call ${callSid}`);
            
            try {
                // Check if call record already exists (for campaign calls)
                const { data: existingCall, error: checkError } = await supabase
                    .from('calls')
                    .select('id, amd_pending')
                    .eq('call_sid', callSid)
                    .eq('organization_id', organizationId)
                    .single();
                
                if (checkError || !existingCall) {
                    // Call record doesn't exist (manual calls only) - create it
                    if (!isCampaignCall) {
                        console.log(`[AMD] No existing call record found - creating new fax record for manual call ${callSid}`);
                        await callTracker.addCall(
                            callSid,
                            callDetails.lead?.phone_number || To,
                            null, // joinUrl
                            {
                                id: callDetails.lead?.id,
                                campaign_id: null,
                                full_name: callDetails.lead?.full_name,
                                phone_number: callDetails.lead?.phone_number,
                                answered_by: 'fax',
                                machine_detection_duration: MachineDetectionDuration,
                                status: 'fax',
                                from_did: callDetails.from_did || From
                            },
                            null, // no ultravoxCallId for fax
                            organizationId
                        );
                        console.log(`[AMD] New fax call record created for manual call ${callSid}`);
                    } else {
                        console.log(`[AMD] Campaign call ${callSid} should have existing record - this may indicate a race condition`);
                    }
                } else {
                    // Call record exists (campaign calls) - update it
                    console.log(`[AMD] Updating existing call record for fax ${callSid} (amd_pending: ${existingCall.amd_pending})`);
                    await supabase
                        .from('calls')
                        .update({
                            answered_by: 'fax',
                            machine_detection_duration: MachineDetectionDuration,
                            status: 'fax',
                            amd_pending: false,
                            ended_at: new Date().toISOString(),
                            call_connected: false,
                            call_outcome: 'failed'
                        })
                        .eq('call_sid', callSid)
                        .eq('organization_id', organizationId);
                    console.log(`[AMD] Existing call record updated for fax ${callSid}`);
                }
                
                console.log(`[AMD] Fax call record processing completed for ${callSid}`);
                
                // Campaign attempt count already updated during call initiation
                // Just update the lead status for fax to allow retries
                if (isCampaignCall && callDetails.lead?.id) {
                    console.log(`[Campaign AMD] Fax - updating lead ${callDetails.lead.id} status for retry eligibility`);
                    
                    const { error: updateError } = await supabase
                        .from('leads')
                        .update({
                            status: 'fax' // Allows retries per campaign settings
                        })
                        .eq('id', callDetails.lead.id)
                        .eq('organization_id', organizationId);

                    if (updateError) {
                        console.error(`[Campaign AMD] Error updating lead status for fax:`, updateError);
                    } else {
                        console.log(`[Campaign AMD] Lead status updated to fax for retry eligibility - lead ${callDetails.lead.id}`);
                    }
                }
                
            } catch (error) {
                console.error(`[AMD] Error handling fax for ${callSid}:`, error);
            }

        } else {
            // Unknown or undefined AMD result - default to human for safety
            console.log(`Unknown/undefined AMD result '${AnsweredBy}' for call ${callSid} - treating as HUMAN`);
            
            // Create Ultravox call (treat as human)
            if (!callDetails) {
                console.error(`No call details available for unknown AMD result call ${callSid} - returning emergency hangup TwiML`);
                const emergencyTwiml = createEmergencyHangupTwiML('Missing call details');
                return res.type('text/xml').send(emergencyTwiml.toString());
            }
            
            console.log('\n=== Creating Ultravox Call (Unknown AMD Result -> Human) ===');
            
            // FIXED: Use retry wrapper with timeout protection for Ultravox call creation
            let ultravoxResponse;
            try {
                ultravoxResponse = await retryWithExponentialBackoff(
                    () => createUltravoxCall(callDetails),
                    2, // maxRetries (reduced from 3 for faster webhook response)
                    500, // baseDelay: 500ms, then 1s retry
                    {
                        operation: 'createUltravoxCall_unknown_amd',
                        callSid,
                        tempId,
                        organizationId,
                        answeredBy: AnsweredBy
                    }
                );
                ultravoxCallId = ultravoxResponse.callId;
                console.log(`Ultravox call created for unknown AMD result (treating as human): ${ultravoxCallId}`);
            } catch (ultravoxError) {
                console.error(`Failed to create Ultravox call after retries for unknown AMD result ${callSid}:`, ultravoxError);
                const emergencyTwiml = createEmergencyHangupTwiML('Ultravox service unavailable');
                return res.type('text/xml').send(emergencyTwiml.toString());
            }
            
            // Update temp_call_details with ultravox_call_id for billing webhook
            if (tempId && ultravoxCallId) {
                await supabaseServiceRole
                    .from('temp_call_details')
                    .update({ ultravox_call_id: ultravoxCallId })
                    .eq('id', tempId);
                console.log(`✅ AMD Webhook (unknown): Updated temp_call_details ${tempId} with ultravox_call_id ${ultravoxCallId}`);
            }
            
            const connect = twiml.connect({
                action: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/connect-action`
            });
            connect.stream({
                url: ultravoxResponse.joinUrl,
                track: 'inbound_track',
                statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/stream-status`,
                statusCallbackMethod: 'POST'
            });

            // IMPORTANT: Set answered_by to 'human' for unknown results
            const finalAnsweredBy = 'human';
            console.log(`[AMD] Unknown/undefined AMD result '${AnsweredBy}' for ${isCampaignCall ? 'campaign' : 'manual'} call ${callSid} - setting answered_by to 'human'`);
            
            try {
                // 🔧 RACE CONDITION FIX: For campaign calls, try to find record by temp_id FIRST
                let existingCall = null;
                let checkError = null;
                
                if (isCampaignCall && tempId) {
                    console.log(`[AMD Unknown] 🔍 Campaign call - checking for record by temp_id first: ${tempId}`);
                    const tempIdResult = await supabaseServiceRole
                        .from('calls')
                        .select('id, amd_pending, call_sid, temp_id')
                        .eq('temp_id', tempId)
                        .eq('organization_id', organizationId)
                        .single();
                    
                    if (tempIdResult.data) {
                        existingCall = tempIdResult.data;
                        console.log(`[AMD Unknown] ✅ Found call record by temp_id:`, {
                            id: existingCall.id,
                            temp_id: existingCall.temp_id,
                            call_sid: existingCall.call_sid || 'NOT YET SET',
                            amd_pending: existingCall.amd_pending
                        });
                    }
                }
                
                // Fallback to call_sid lookup
                if (!existingCall) {
                    const callSidResult = await supabaseServiceRole
                        .from('calls')
                        .select('id, amd_pending, call_sid, temp_id')
                        .eq('call_sid', callSid)
                        .eq('organization_id', organizationId)
                        .single();
                    
                    existingCall = callSidResult.data;
                    checkError = callSidResult.error;
                }
                
                if (checkError || !existingCall) {
                    // Call record doesn't exist (manual calls only) - create it
                    if (!isCampaignCall) {
                        console.log(`[AMD] No existing call record found - creating new record with answered_by='human' for ${callSid}`);
                        await callTracker.addCall(
                            callSid,
                            callDetails.lead?.phone_number || To,
                            null, // joinUrl
                            {
                                id: callDetails.lead?.id,
                                campaign_id: null,
                                full_name: callDetails.lead?.full_name,
                                phone_number: callDetails.lead?.phone_number,
                                answered_by: finalAnsweredBy, // Always 'human' for unknown AMD
                                machine_detection_duration: MachineDetectionDuration,
                                status: 'in-progress',
                                from_did: callDetails.from_did || From
                            },
                            ultravoxCallId,
                            organizationId
                        );
                        console.log(`[AMD] New call record created with answered_by='human' for ${callSid}`);
                    } else {
                        console.log(`[AMD Unknown] ❌ CRITICAL: Campaign call has no record even by temp_id ${tempId}`);
                        
                        // Emergency insert for orphaned campaign call
                        if (ultravoxCallId) {
                            console.log(`[AMD Unknown] 🚨 EMERGENCY: Creating call record for orphaned campaign call`);
                            
                            const emergencyRecord = {
                                call_sid: callSid,
                                temp_id: tempId,
                                ultravox_call_id: ultravoxCallId,
                                organization_id: organizationId,
                                campaign_id: callDetails?.campaign_id || null,
                                lead_id: callDetails?.lead?.id || null,
                                to_number: callDetails?.lead?.phone_number || To,
                                from_number: callDetails?.from_did || From,
                                answered_by: 'human',
                                machine_detection_duration: MachineDetectionDuration,
                                call_connected: true,
                                call_outcome: 'human_answered',
                                human_answer_timestamp: new Date().toISOString(),
                                status: 'in-progress',
                                amd_pending: false,
                                billing_status: 'pending',
                                transfer_mode: transferMode || 'softphone',
                                transfer_number: transferNumber || null,
                                caller_id_mode: callerIdMode || 'lojiq_number',
                                metadata: {
                                    joinUrl: ultravoxResponse.joinUrl,
                                    ai_agent_id: callDetails?.ai_agent_id || null,
                                    emergency_insert: true,
                                    reason: 'Unknown AMD race condition - no record found'
                                },
                                created_at: new Date().toISOString()
                            };
                            
                            const { data: insertedCall, error: insertError } = await supabaseServiceRole
                                .from('calls')
                                .insert(emergencyRecord)
                                .select('id')
                                .single();
                            
                            if (insertError) {
                                console.error(`[AMD Unknown] ❌ Emergency insert failed:`, insertError);
                            } else {
                                console.log(`[AMD Unknown] ✅ Emergency call record created with id: ${insertedCall.id}`);
                                
                                if (callTracker && callTracker.ultravoxToTwilioMap) {
                                    callTracker.ultravoxToTwilioMap.set(ultravoxCallId, callSid);
                                    
                                    const callObject = {
                                        callSid: callSid,
                                        ultravoxCallId: ultravoxCallId,
                                        phoneNumber: callDetails?.lead?.phone_number || To,
                                        joinUrl: ultravoxResponse.joinUrl,
                                        leadData: callDetails?.lead || null,
                                        organization_id: organizationId,
                                        campaign_id: callDetails?.campaign_id || null,
                                        status: 'in-progress',
                                        answered_by: 'human',
                                        startTime: Date.now(),
                                        metadata: emergencyRecord.metadata,
                                        transfer_mode: transferMode,
                                        transfer_number: transferNumber,
                                        caller_id_mode: callerIdMode
                                    };
                                    callTracker.activeCalls.set(ultravoxCallId, callObject);
                                    console.log(`[AMD Unknown] ✅ Added to activeCalls (emergency). Total: ${callTracker.activeCalls.size}`);
                                }
                            }
                        }
                    }
                } else {
                    // Call record exists (campaign calls) - update it by ID
                    console.log(`[AMD Unknown] Updating existing call record id=${existingCall.id} with answered_by='human' for ${callSid}`);
                    
                    const updateData = {
                        answered_by: finalAnsweredBy, // Always 'human' for unknown AMD
                        machine_detection_duration: MachineDetectionDuration,
                        ultravox_call_id: ultravoxCallId,
                        status: 'in-progress',
                        amd_pending: false,
                        call_connected: true,
                        call_outcome: 'human_answered',
                        human_answer_timestamp: new Date().toISOString()
                    };
                    
                    // Set call_sid if not set yet
                    if (!existingCall.call_sid && callSid) {
                        updateData.call_sid = callSid;
                        console.log(`[AMD Unknown] ✅ Setting call_sid on record: ${callSid}`);
                    }
                    
                    // 🚀 CRITICAL FIX: Copy transfer settings from temp_call_details for unknown AMD results too!
                    // This ensures campaign calls with unknown AMD get proper transfer configuration
                    if (transferMode) {
                        updateData.transfer_mode = transferMode;
                        console.log(`[AMD] ✅ Copying transfer_mode from temp_call_details: ${transferMode}`);
                    }
                    if (transferNumber) {
                        updateData.transfer_number = transferNumber;
                        console.log(`[AMD] ✅ Copying transfer_number from temp_call_details: ${transferNumber}`);
                    }
                    if (callerIdMode) {
                        updateData.caller_id_mode = callerIdMode;
                        console.log(`[AMD] ✅ Copying caller_id_mode from temp_call_details: ${callerIdMode}`);
                    }
                    
                    // 🔧 RACE CONDITION FIX: Update by record ID, not call_sid
                    const { data: updateResult, error: updateError } = await supabaseServiceRole
                        .from('calls')
                        .update(updateData)
                        .eq('id', existingCall.id)
                        .select('id, ultravox_call_id, call_sid');
                    
                    if (updateError) {
                        console.error(`[AMD Unknown] ❌ Database update failed:`, updateError);
                    } else if (!updateResult || updateResult.length === 0) {
                        console.error(`[AMD Unknown] ❌ Database update returned 0 rows - silent failure`);
                    } else {
                        console.log(`[AMD Unknown] ✅ Database update successful for record id=${existingCall.id}`);
                    }
                    
                    // IMPORTANT: Add the Ultravox-to-Twilio mapping for unknown AMD campaign calls
                    if (ultravoxCallId && callTracker && callTracker.ultravoxToTwilioMap) {
                        console.log(`[AMD] Adding Ultravox-to-Twilio mapping for unknown AMD campaign call:`, {
                            ultravoxCallId,
                            twilioCallSid: callSid,
                            timestamp: new Date().toISOString()
                        });
                        callTracker.ultravoxToTwilioMap.set(ultravoxCallId, callSid);
                        console.log(`[AMD] Mapping added successfully. Total mappings: ${callTracker.ultravoxToTwilioMap.size}`);
                    }
                }
                
                console.log(`[AMD] Unknown AMD result call record processing completed for ${callSid} - treating as human`);
                
                // Campaign attempt count already updated during call initiation
                // No additional updates needed for unknown AMD results (treated as human)
                if (isCampaignCall && callDetails.lead?.id) {
                    console.log(`[Campaign AMD] Unknown result treated as human - no additional lead updates needed for lead ${callDetails.lead.id}`);
                }
                
            } catch (error) {
                console.error(`[AMD] Error handling unknown AMD result for ${callSid}:`, error);
            }
        }

        res.type('text/xml').send(twiml.toString());
    } catch (error) {
        console.error(`💥 Critical error processing AMD result for call ${callSid}:`, {
            error: error.message,
            stack: error.stack,
            callSid,
            tempId,
            organizationId,
            answeredBy: AnsweredBy,
            isCampaignCall,
            timestamp: new Date().toISOString()
        });
        
        // FIXED: Instead of using invalid fallback URL, gracefully hangup the call
        // This prevents "automated call message → immediate hangup" issue
        const fallbackTwiml = new twilio.twiml.VoiceResponse();
        
        // Log detailed error context for debugging
        console.error(`[AMD Error Handler] Hanging up call ${callSid} due to unrecoverable error`, {
            errorType: error.constructor.name,
            errorMessage: error.message,
            callSid,
            organizationId
        });
        
        // Say a brief error message and hang up (better than broken stream connection)
        fallbackTwiml.say({ voice: 'Polly.Joanna' }, 'We apologize, but we encountered a technical issue. Please try your call again later.');
        fallbackTwiml.hangup();
        
        res.type('text/xml').send(fallbackTwiml.toString());
    }
});

// Add Ultravox webhook endpoints for call events
app.post('/api/v1/ultravox/call-started', async (req, res) => {
    const { callId, timestamp, metadata } = req.body;
    
    console.error(`Ultravox call started ${callId}:`, {
        timestamp,
        metadata,
        body: req.body
    });

    try {
        const call = callTracker.activeCalls.get(callId);
        if (call) {
            call.ultravoxStartTime = timestamp;
            call.ultravoxMetadata = metadata;
            callTracker.activeCalls.set(callId, call);
        }
        res.sendStatus(200);
    } catch (error) {
        console.error('Error processing Ultravox call start:', error);
        res.sendStatus(500);
    }
});

app.post('/api/v1/ultravox/call-ended', async (req, res) => {
    const { callId, timestamp, metadata, reason } = req.body; // callId is Ultravox Call ID
    let organization_id = metadata?.organization_id;
if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
    console.log(`Ultravox call-ended webhook for UVox ID ${callId}:`, { timestamp, metadata, reason, bodyReq: req.body });
}


    try {
        let call = null;
        // Attempt to find the call in callTracker by Ultravox ID
        for (const trackedCall of callTracker.activeCalls.values()) {
            if (trackedCall.ultravoxCallId === callId) {
                call = trackedCall;
                break;
            }
        }

        if (call) {
            // If call is found, its organization_id should be authoritative if already set.
            if (call.organization_id) {
                if (organization_id && call.organization_id !== organization_id) {
                    logWarn('ULTRAVOX_WEBHOOK', `call-ended: Org ID mismatch for UVox Call ${callId}. Tracked: ${call.organization_id}, Meta: ${organization_id}. Prioritizing Tracked Org ID.`);
                    organization_id = call.organization_id; // Prioritize already tracked org_id
                } else if (!organization_id) {
                    organization_id = call.organization_id;
                }
            } else if (organization_id) {
                // If call exists but has no org_id, set it from metadata
                call.organization_id = organization_id;
                logInfo('ULTRAVOX_WEBHOOK', `call-ended: Set Org ID ${organization_id} on tracked call for UVox Call ${callId} from metadata.`);
            }
        } else if (metadata?.twilio_call_sid && !organization_id) {
            // If call not in tracker by UVox ID, and no org_id from metadata, try deriving via Twilio SID
            const derived_org_id = await getOrganizationIdForWebhook(req, metadata.twilio_call_sid);
            if (derived_org_id) {
                organization_id = derived_org_id;
                logInfo('ULTRAVOX_WEBHOOK', `call-ended: Org ID ${organization_id} for UVox Call ${callId} derived via Twilio SID ${metadata.twilio_call_sid}.`);
            }
        }
        
        if (!organization_id) {
            console.warn(`Ultravox call-ended: organization_id could not be determined for UVox Call ID ${callId}. Some operations might be skipped.`);
            // If critical, might `return sendEmptyResponse(res);` here
        }

        if (call) {
            call.ultravoxEndTime = timestamp;
            call.ultravoxEndReason = reason;
            if (organization_id && !call.organization_id) {
                call.organization_id = organization_id;
            }
            // Use the primary key of the call object in callTracker, which is likely the Twilio SID (call.sid)
            if(call.sid) callTracker.activeCalls.set(call.sid, call);
            else if(callTracker.activeCalls.has(callId)) callTracker.activeCalls.set(callId, call); // Fallback if keyed by UVox ID

            console.log(`Call state at Ultravox end for UVox ID ${callId} (Org: ${call.organization_id || 'unknown'}):`, {
                status: call.status,
                duration: call.duration, // Twilio duration
                streamStatus: call.streamStatus,
                ultravoxStartTime: call.ultravoxStartTime,
                ultravoxDuration: call.ultravoxStartTime && timestamp ? (new Date(timestamp) - new Date(call.ultravoxStartTime)) / 1000 : null
            });
            // If this call end means the Twilio call should also end or be updated:
            // callTracker.endCall(call.organization_id, call.sid, `ultravox-ended-${reason}`);
        } else {
            logWarn('ULTRAVOX_WEBHOOK', `call-ended: Call ${callId} (Ultravox ID) not found in active tracker.`);
        }

        // Logic for potential_deals creation if applicable from call-ended event
        // This seems to be handled by transcript-ready, but if some deals are determined here:
        if (metadata && metadata.is_potential_deal && organization_id) {
            const dealData = {
                organization_id: organization_id,
                ultravox_call_id: callId,
                // ... other fields from metadata ...
                status: 'new', // Default status
                source: 'ultravox_call_ended_webhook',
                raw_metadata: metadata,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            };
            // Add phone number if available in metadata (e.g., metadata.lead_phone_number)
            if (metadata.lead_phone_number) dealData.lead_phone_number = metadata.lead_phone_number;
            
            console.log(`Creating potential deal from Ultravox call-ended for Org ${organization_id}, UVox Call ${callId}`);
            const {data: deal, error: dealError} = await supabase.from('potential_deals').insert(dealData).select().single();
            if(dealError) {
                console.error(`Error creating potential deal from call-ended for Org ${organization_id}, UVox Call ${callId}:`, dealError);
            } else {
                console.log(`Potential deal ${deal.id} created from call-ended for Org ${organization_id}, UVox Call ${callId}`);
            }
        }


        sendEmptyResponse(res);
    } catch (error) {
        console.error(`Error processing Ultravox call-ended for UVox ID ${callId}:`, error);
        sendEmptyResponse(res);
    }
});

// Add conference events endpoint
app.post('/api/v1/conference-events', async (req, res) => { // Made async
    const {
        ConferenceSid,
        FriendlyName,
        ParticipantLabel,
        CallSid, // This is the CallSid of the participant, not necessarily the primary call being tracked
        StatusCallbackEvent,
        Timestamp
    } = req.body;
    let organization_id;

    try {
        // Use ConferenceSid or CallSid (participant's CallSid) for lookup
        organization_id = await getOrganizationIdForWebhook(req);
        if (!organization_id) {
            console.error(`Conference Events: Could not determine organization_id for ConfSid ${ConferenceSid}, Participant CallSid ${CallSid}. Event: ${StatusCallbackEvent}`);
            return sendEmptyResponse(res); // Use sendEmptyResponse
        }
        // console.log(`Conference Events: OrgID ${organization_id} determined for ConfSid ${ConferenceSid}, Participant CallSid ${CallSid}.`);
    } catch (error) {
        console.error(`Conference Events: Error determining org_id for ConfSid ${ConferenceSid}, Participant CallSid ${CallSid}:`, error);
        return sendEmptyResponse(res); // Use sendEmptyResponse
    }

    console.log('\n=== Conference Event ===');
    console.log(`Event for Org ${organization_id}:`, {
        event: StatusCallbackEvent,
        conferenceSid: ConferenceSid,
        conferenceName: FriendlyName,
        participantLabel: ParticipantLabel,
        participantCallSid: CallSid, // Renamed for clarity
        timestamp: Timestamp,
        bodyReq: req.body // renamed for consistency
    });

    // Find the call in the tracker.
    // A conference can have multiple calls (participants). We need to find the relevant primary call.
    // This might involve looking for a call that initiated this conference or has this ConferenceSid.
    let callToUpdate;
    
    // Try to find by participant CallSid first, if it's a known primary call SID
    if (CallSid && callTracker.activeCalls.has(CallSid)) {
        const tempCall = callTracker.activeCalls.get(CallSid);
        if (tempCall.organization_id === organization_id) {
            callToUpdate = tempCall;
        } else if (tempCall.organization_id) {
             console.warn(`Conference Events: Participant CallSid ${CallSid} found, but org mismatch (call has ${tempCall.organization_id}, event derived ${organization_id}).`);
        } else { // Call found by CallSid but has no org_id yet
            tempCall.organization_id = organization_id;
            callToUpdate = tempCall;
        }
    }

    // If not found by participant CallSid or if it's not the primary call, search by ConferenceSid
    if (!callToUpdate && ConferenceSid) {
        for (const [trackedCallSid, call] of callTracker.activeCalls.entries()) {
            if (call.conferenceSid === ConferenceSid && call.organization_id === organization_id) {
                callToUpdate = call;
                break;
            }
            // If a call matches ConferenceSid but org_id is missing, and we are confident, we could assign it.
            // This is risky if multiple orgs could somehow share a ConferenceSid (highly unlikely with Twilio).
            if (call.conferenceSid === ConferenceSid && !call.organization_id) {
                 console.warn(`Conference Events: Found call ${trackedCallSid} for Conf ${ConferenceSid} with no org_id. Assigning derived org_id ${organization_id}.`);
                 call.organization_id = organization_id;
                 callToUpdate = call;
                 break;
            }
        }
    }


    if (callToUpdate) {
        // Ensure the final callToUpdate has the correct organization_id
        if (callToUpdate.organization_id !== organization_id) {
             console.error(`Conference Events: CRITICAL Org ID mismatch for call ${callToUpdate.sid}. Expected ${organization_id}, found ${callToUpdate.organization_id}. Aborting event processing.`);
             return sendEmptyResponse(res);
        }

        console.log(`Found associated call for Conference Event (Org: ${callToUpdate.organization_id}):`, {
            callSid: call.callSid,
            transferId: call.transferId,
            conferenceRoom: call.conferenceRoom,
            status: call.status,
            transferStatus: call.transferStatus
        });

        // Update call state based on event
        switch (StatusCallbackEvent) {
            case 'participant-join':
                console.log('Participant joined conference:', {
                    participantLabel: ParticipantLabel,
                    callSid: CallSid,
                    timestamp: Timestamp
                });
                break;
            case 'participant-leave':
                console.log('Participant left conference:', {
                    participantLabel: ParticipantLabel,
                    callSid: CallSid,
                    timestamp: Timestamp
                });
                break;
            case 'conference-start':
                console.log('Conference started:', {
                    conferenceName: FriendlyName,
                    timestamp: Timestamp
                });
                break;
            case 'conference-end':
                console.log('Conference ended:', {
                    conferenceName: FriendlyName,
                    timestamp: Timestamp
                });
                break;
        }

        // Broadcast updates
        callTracker._broadcastCallUpdate(callToUpdate.sid); // More specific update
    } else {
        console.warn(`Conference Events: No active call found for event (Org: ${organization_id}):`, { ConferenceSid, FriendlyName, participantCallSid: CallSid, event: StatusCallbackEvent });
    }

    sendEmptyResponse(res); // Use sendEmptyResponse
});

// Do Not Call List Management Endpoints
app.get('/api/v1/do-not-call', async (req, res) => {
    const organization_id = req.organization_id; // From middleware
    const { page = 1, limit = 100, search } = req.query;

    if (!organization_id) {
        return res.status(400).json({ error: 'X-Organization-ID header is required.' });
    }
    try {
        console.log(`\n=== Do Not Call List Request for Org ${organization_id} ===`);
        console.log('Fetching do not call list entries');
        
        const offset = (page - 1) * limit;
        
        let query = supabase
            .from('do_not_call')
            .select('*', { count: 'exact' })
            .eq('organization_id', organization_id);
            
        // Add search if provided
        if (search) {
            query = query.or(`phone_number.ilike.%${search}%,reason.ilike.%${search}%`);
        }
        
        // Add pagination and order by creation date (newest first)
        const { data, error, count } = await query
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1);
            
        if (error) {
            throw error;
        }
        
        console.log(`Retrieved ${data.length} do not call entries`, {
            total: count,
            page,
            limit,
            timestamp: new Date().toISOString()
        });
        
        res.json({
            data,
            pagination: {
                total: count,
                page: parseInt(page),
                limit: parseInt(limit),
                pages: Math.ceil(count / limit)
            }
        });
    } catch (error) {
        console.error('Error fetching do not call list:', {
            error: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString()
        });
        res.status(500).json({ error: error.message });
    }
});

// Add a number to the do not call list
app.post('/api/v1/do-not-call', async (req, res) => {
  try {
    let { phone_number, reason, added_by, callId, confirmed, organization_id } = req.body;
    
    const isUltravoxRequest = !!callId;
    let foundCall = null; // Define foundCall at the top level of the function
    
    // If organization_id is not provided and this is an Ultravox call, extract it from call metadata
    if (!organization_id && isUltravoxRequest) {
        console.log('Organization ID not provided, attempting to extract from Ultravox call metadata...');
        try {
            const ultravoxCallDetails = await getUltravoxCallDetails(callId);
            if (ultravoxCallDetails?.metadata?.db_organization_id) {
                organization_id = ultravoxCallDetails.metadata.db_organization_id;
                console.log(`✅ Extracted organization_id ${organization_id} from Ultravox call metadata for do-not-call request`);
            } else {
                console.error('❌ Could not extract organization_id from Ultravox call metadata');
                return res.status(400).json({ 
                    error: 'organization_id is required',
                    details: 'Could not extract organization context from call metadata'
                });
            }
        } catch (error) {
            console.error('❌ Error fetching Ultravox call details:', error);
            return res.status(500).json({ 
                error: 'Failed to extract organization context',
                details: error.message
            });
        }
    }
    
    // After attempting to extract organization_id, verify we have it
    if (!organization_id) {
        return res.status(400).json({ error: 'organization_id is required' });
    }
    
    console.log(`Do Not Call request received. Phone: ${phone_number || 'Not provided'}, Reason: ${reason}, Added by: ${added_by}, CallId: ${callId || 'Not provided'}, Confirmed: ${confirmed}`);
    
    // Debug the actual data types for better diagnostics
    console.log('Data types:', {
      phoneNumberType: typeof phone_number,
      reasonType: typeof reason,
      addedByType: typeof added_by,
      callIdType: typeof callId,
      confirmedType: typeof confirmed,
      confirmedValue: confirmed
    });
    
    // For Ultravox requests, confirmed must be true - compare loosely to handle string 'true' as well
    if (isUltravoxRequest && confirmed !== true && confirmed !== 'true') {
      console.warn(`Ultravox Do Not Call request rejected - caller has not confirmed: ${callId}`);
      return res.status(400).json({ success: false, message: 'Caller must confirm they want to be added to the do not call list' });
    }
    
    // If callId is provided, try to get the phone number from the call tracker
    if (isUltravoxRequest) {
      // Search through all active calls to find the one with matching Ultravox callId
      for (const [callSid, callData] of callTracker.activeCalls.entries()) {
        if (callData.ultravoxCallId === callId) {
          foundCall = callData;
          console.log(`[DNC] Found matching call: ${callSid} with ultravoxCallId: ${callId}`);
          break;
        }
      }
      
      // 🔧 DATABASE FALLBACK: If not found in memory (e.g., server restart), check database
      if (!foundCall) {
        console.log(`[DNC] 🔍 Call with ultravoxCallId ${callId} not found in memory, checking database...`);
        
        try {
          // Query database for call record using Ultravox call ID
          // Join with leads table to get complete lead data for downstream processing
          const { data: callRecord, error: dbError } = await supabaseServiceRole
            .from('calls')
            .select(`
              call_sid, 
              ultravox_call_id, 
              phone_number, 
              lead_id, 
              organization_id,
              campaign_id,
              receptionist_id,
              status,
              created_at,
              answered_at,
              leads:lead_id (
                id,
                phone_number,
                first_name,
                last_name,
                metadata
              )
            `)
            .eq('ultravox_call_id', callId)
            .eq('organization_id', organization_id)
            .single();
          
          if (dbError) {
            console.error(`[DNC] ❌ Database lookup error:`, dbError);
          } else if (callRecord) {
            console.log(`[DNC] ✅ Found call in database:`, {
              call_sid: callRecord.call_sid,
              ultravox_call_id: callRecord.ultravox_call_id,
              phone_number: callRecord.phone_number,
              lead_id: callRecord.lead_id,
              organization_id: callRecord.organization_id,
              campaign_id: callRecord.campaign_id
            });
            
            // Create a complete pseudo-call object matching callTracker structure
            // This ensures downstream CRM sync and logging work correctly
            const leadDetails = callRecord.leads ? {
              id: callRecord.leads.id,
              phone_number: callRecord.leads.phone_number,
              first_name: callRecord.leads.first_name,
              last_name: callRecord.leads.last_name,
              metadata: callRecord.leads.metadata
            } : null;
            
            foundCall = {
              callSid: callRecord.call_sid,
              ultravoxCallId: callRecord.ultravox_call_id,
              phoneNumber: callRecord.phone_number,
              leadData: leadDetails,
              status: callRecord.status || 'in-progress',
              organization_id: callRecord.organization_id,
              campaign_id: callRecord.campaign_id,
              receptionist_id: callRecord.receptionist_id,
              createdAt: callRecord.created_at,
              answeredAt: callRecord.answered_at,
              // Set flag indicating this is a database-reconstructed call
              _reconstructedFromDatabase: true
            };
            
            console.log(`[DNC] 📦 Reconstructed call object from database with ${Object.keys(foundCall).length} fields`, {
              lead_id: leadDetails?.id,
              campaign_id: callRecord.campaign_id,
              organization_id: callRecord.organization_id,
              reconstructed: true
            });
          } else {
            console.log(`[DNC] ⚠️ No database record found for Ultravox call ID: ${callId}`);
          }
        } catch (dbLookupError) {
          console.error(`[DNC] ❌ Error during database lookup:`, dbLookupError);
        }
      }
      
      if (foundCall) {
        console.log(`Found call with Ultravox callId ${callId}, callSid: ${foundCall.callSid}`);
        console.log('Call data:', {
          leadData: foundCall.leadData ? 'present' : 'missing',
          phoneNumber: foundCall.phoneNumber,
          leadDataPhoneNumber: foundCall.leadData?.phone_number
        });
        
        // Prioritize lead phone number if available
        if (foundCall.leadData && foundCall.leadData.phone_number) {
          phone_number = foundCall.leadData.phone_number;
          console.log(`Using lead phone number from call data: ${phone_number}`);
        } else {
          phone_number = foundCall.phoneNumber;
          console.log(`Using call phone number: ${phone_number}`);
        }
      } else {
        console.warn(`Call not found for Ultravox callId: ${callId}`);
        // Log all active calls for debugging
        console.log('Active calls:', Array.from(callTracker.activeCalls.entries()).map(([callSid, call]) => ({
          callSid,
          ultravoxCallId: call.ultravoxCallId,
          status: call.status
        })));
        
        // If we still don't have a phone number and this is from Ultravox, check if we have a recent caller
        if (!phone_number) {
          const recentCalls = Array.from(callTracker.activeCalls.values())
            .filter(call => call.status === 'in-progress')
            .sort((a, b) => b.startTime - a.startTime);
            
          if (recentCalls.length > 0) {
            const mostRecentCall = recentCalls[0];
            phone_number = mostRecentCall.leadData?.phone_number || mostRecentCall.phoneNumber;
            console.log(`No exact match found. Using phone number from most recent active call: ${phone_number}`);
          } else {
            return res.status(404).json({ success: false, message: 'Call not found and no active calls available' });
          }
        }
      }
    }
    
    if (!phone_number) {
      console.error('No phone number provided or found in call data');
      return res.status(400).json({ success: false, message: 'Phone number is required' });
    }
    
    // Format phone number for consistent storage
    phone_number = phone_number.replace(/\D/g, '').trim();
    if (phone_number.length === 10) {
      phone_number = '1' + phone_number;
    }
    
    // Calculate the formatted_number for consistent lookup
    const formatted_number = phone_number.length === 11 && phone_number.startsWith('1') 
        ? phone_number.substring(1) 
        : phone_number.slice(-10);
    
    console.log('Inserting into do_not_call table:', {
      phone_number,
      formatted_number,
      reason: reason || 'Not specified'
    });
    
    // Add to Supabase do_not_call table
    const { data, error } = await supabase
      .from('do_not_call')
      .insert([
        {
          phone_number,
          formatted_number,
          reason: reason || 'Not specified',
          added_by: added_by || 'AI System',
          created_at: new Date().toISOString(),
          organization_id
        }
      ]);
    
    if (error) {
      console.error(`Error adding to do_not_call list: ${error.message}`);
      return res.status(500).json({ success: false, message: 'Error adding to do not call list', error: error.message });
    }
    
    console.log(`Added ${phone_number} to do_not_call list`);
    
    // Update lead status if present
    try {
      // Only try to update a specific lead if we found a call with that lead data
      if (isUltravoxRequest && foundCall && foundCall.leadData && foundCall.leadData.id) {
        const leadId = foundCall.leadData.id;
        console.log(`Updating specific lead ${leadId} to do_not_call status`);
        
        const { error: updateError } = await supabase
          .from('leads')
          .update({ status: 'do_not_call' })
          .eq('id', leadId);
        
        if (updateError) {
          console.error(`Error updating lead status: ${updateError.message}`);
        } else {
          console.log(`Updated lead ${leadId} status to do_not_call`);
        }
      }
      
      // Always try to update any pending leads with this phone number
      if (phone_number) {
        console.log(`Updating all pending leads with phone ${phone_number} to do_not_call status`);
        
        const { error: bulkUpdateError } = await supabase
          .from('leads')
          .update({ status: 'do_not_call' })
          .eq('phone_number', phone_number)
          .eq('status', 'pending');
        
        if (bulkUpdateError) {
          console.error(`Error updating pending leads with same phone: ${bulkUpdateError.message}`);
        } else {
          console.log(`Updated all pending leads with phone ${phone_number} to do_not_call`);
        }
      }
    } catch (updateError) {
      // Catch any errors in the lead update process but don't reject the whole request
      console.error(`Error during lead updates: ${updateError.message}`);
    }
    
    // Different response formats based on request source
    if (isUltravoxRequest) {
      return res.json({ success: true });
    } else {
      return res.json({ success: true, message: `Added ${phone_number} to do not call list` });
    }
  } catch (error) {
    console.error(`Do Not Call request error: ${error.message}`);
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// Check if a number is in the do not call list
app.get('/api/v1/do-not-call/check/:phoneNumber', async (req, res) => {
    const { organization_id } = req.query;
    try {
        console.log('\n=== Check Do Not Call Status Request ===');
        const { phoneNumber } = req.params;
        
        if (!phoneNumber || !organization_id) {
            return res.status(400).json({ error: 'Phone number and organization_id are required' });
        }
        
        // Format the phone number
        const formatted_number = phoneNumber.replace(/\D/g, '');
        const digits = formatted_number.length === 11 && formatted_number.startsWith('1')
            ? formatted_number.substring(1)
            : formatted_number.slice(-10);
            
        console.log('Checking do not call status:', {
            phoneNumber,
            formatted: digits,
            organization_id,
            timestamp: new Date().toISOString()
        });
        
        const { data, error } = await supabase
            .from('do_not_call')
            .select('*')
            .eq('formatted_number', digits)
            .eq('organization_id', organization_id)
            .maybeSingle();
            
        if (error) {
            throw error;
        }
        
        const isBlocked = !!data;
        console.log('Do not call check result:', {
            phoneNumber,
            isBlocked,
            reason: data?.reason || 'N/A',
            timestamp: new Date().toISOString()
        });
        
        res.json({
            phoneNumber,
            isBlocked,
            entry: data || null
        });
    } catch (error) {
        console.error('Error checking do not call status:', {
            error: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString()
        });
        res.status(500).json({ error: error.message });
    }
});

// Remove a number from the do not call list
app.delete('/api/v1/do-not-call/:id', async (req, res) => {
    const { organization_id } = req.query;
    try {
        console.log('\n=== Remove from Do Not Call List Request ===');
        const { id } = req.params;

        if (!id || !organization_id) {
            return res.status(400).json({ error: 'Entry ID and organization_id are required' });
        }

        console.log('Removing number from do not call list:', {
            id,
            organization_id,
            timestamp: new Date().toISOString()
        });

        // First get the entry to log what's being removed
        const { data: entry, error: getError } = await supabase
            .from('do_not_call')
            .select('*')
            .eq('id', id)
            .eq('organization_id', organization_id)
            .single();

        if (getError) {
            throw getError;
        }

        if (!entry) {
            return res.status(404).json({ error: 'Entry not found' });
        }

        // Now delete the entry
        const { error: deleteError } = await supabase
            .from('do_not_call')
            .delete()
            .eq('id', id)
            .eq('organization_id', organization_id);

        if (deleteError) {
            throw deleteError;
        }

        console.log('Number removed from do not call list successfully:', {
            id,
            organization_id,
            phone_number: entry.phone_number,
            formatted_number: entry.formatted_number,
            timestamp: new Date().toISOString()
        });

        res.json({
            success: true,
            message: 'Entry removed successfully',
            removed: entry
        });
    } catch (error) {
        console.error('Error removing from do not call list:', {
            error: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString()
        });
        res.status(500).json({ error: error.message });
    }
});

// Bulk upload to do not call list
app.post('/api/v1/do-not-call/bulk', async (req, res) => {
    try {
        console.log('\n=== Bulk Add to Do Not Call List Request ===');
        const { numbers, reason, added_by, organization_id } = req.body;
        
        if (!numbers || !Array.isArray(numbers) || numbers.length === 0 || !organization_id) {
            return res.status(400).json({
                error: 'Phone numbers array and organization_id are required',
                received: typeof numbers
            });
        }
        
        console.log('Processing bulk upload to do not call list:', {
            count: numbers.length,
            reason: reason || 'Bulk upload',
            added_by: added_by || 'System',
            timestamp: new Date().toISOString()
        });
        
        // Process numbers in batches of 100 to avoid overloading Supabase
        const batchSize = 100;
        const results = {
            total: numbers.length,
            processed: 0,
            added: 0,
            failed: 0,
            errors: []
        };
        
        // Process batches sequentially to avoid rate limiting issues
        for (let i = 0; i < numbers.length; i += batchSize) {
            const batch = numbers.slice(i, i + batchSize);
            
            // Format all numbers in the batch
            const entries = batch.map(phone_number => {
                // Skip empty or invalid entries
                if (!phone_number || typeof phone_number !== 'string') {
                    results.failed++;
                    results.errors.push({
                        number: phone_number,
                        error: 'Invalid phone number format'
                    });
                    return null;
                }
                
                // Format the phone number for consistent storage
                const formatted_number = phone_number.replace(/\D/g, '');
                const digits = formatted_number.length === 11 && formatted_number.startsWith('1') 
                    ? formatted_number.substring(1) 
                    : formatted_number.slice(-10);
                    
                // Validate the formatted number
                if (digits.length !== 10 || !/^\d+$/.test(digits)) {
                    results.failed++;
                    results.errors.push({
                        number: phone_number,
                        error: 'Phone number must contain at least 10 digits'
                    });
                    return null;
                }
                
                return {
                    phone_number,
                    formatted_number: digits,
                    reason: reason || 'Bulk upload',
                    added_by: added_by || 'System',
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    organization_id
                };
            }).filter(entry => entry !== null);
            
            // Insert the valid entries
            if (entries.length > 0) {
                const { data, error } = await supabase
                    .from('do_not_call')
                    .insert(entries)
                    .select();
                
                if (error) {
                    console.error('Error in bulk upload batch:', {
                        error: error.message,
                        batch: i / batchSize + 1,
                        timestamp: new Date().toISOString()
                    });
                    
                    results.failed += entries.length;
                    results.errors.push({
                        batch: i / batchSize + 1,
                        error: error.message
                    });
                } else {
                    results.added += data.length;
                    console.log(`Batch ${i / batchSize + 1} processed: ${data.length} numbers added`);
                }
            }
            
            results.processed += batch.length;
            
            // Add a small delay between batches to avoid rate limiting
            if (i + batchSize < numbers.length) {
                await new Promise(resolve => setTimeout(resolve, 500));
            }
        }
        
        console.log('Bulk upload complete:', {
            processed: results.processed,
            added: results.added,
            failed: results.failed,
            errors: results.errors.length,
            timestamp: new Date().toISOString()
        });
        
        res.json({
            success: true,
            results
        });
    } catch (error) {
        console.error('Error in bulk upload to do not call list:', {
            error: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString()
        });
        res.status(500).json({ error: error.message });
    }
});

// Add transfer queue status endpoint
app.get('/api/v1/transfer-queue', (req, res) => {
    const { organization_id } = req.query;
    if (!organization_id) {
        return res.status(400).json({ error: 'organization_id is required' });
    }
    try {
        const queueStatus = callTracker.transferQueueSystem.getStatus();

        // Add additional information about waiting calls for the org
        const waitingCalls = callTracker.activeCalls.size > 0
            ? Array.from(callTracker.activeCalls.values())
                .filter(call => (call.transferStatus === 'waiting' || call.transferStatus === 'queued') && call.organization_id === organization_id)
                .map(call => ({
                    callId: call.callSid,
                    status: call.transferStatus,
                    queuePosition: call.queuePosition,
                    waitTime: call.transferStartTime ? Math.round((Date.now() - call.transferStartTime) / 1000) : 0,
                    phoneNumber: call.originalCallerNumber || call.leadData?.phone_number || call.phoneNumber,
                    leadName: call.leadData?.full_name
                }))
            : [];

        // Add information about available agents for the org
        const availableAgents = callTracker.getAvailableAgents().filter(agent => agent.organization_id === organization_id);

        res.json({
            success: true,
            queueStatus,
            waitingCalls,
            availableAgentsCount: availableAgents.length,
            availableAgents: availableAgents.map(agent => ({
                agentId: agent.agentId,
                extension: agent.extension,
                lastUpdated: new Date(agent.lastUpdated).toISOString()
            }))
        });
    } catch (error) {
        console.error('Error getting transfer queue status:', error);
        res.status(500).json({ error: error.message });
    }
});

// Potential Deals API Endpoints
// GET /api/v1/potential_deals - Returns recently identified potential deals
app.get('/api/v1/potential_deals', authenticateToken, async (req, res) => {
    console.log('\n=== Potential Deals Request ===');
    console.log('Request headers:', req.headers);
    console.log('Request query:', req.query);
    
    try {
        // Extract query parameters
        const { 
            contacted, 
            interested,
            start_date, 
            end_date, 
            min_confidence,
            limit = 50, 
            offset = 0,
            sort_by = 'call_datetime',
            sort_order = 'desc'
        } = req.query;
        
        console.log('Building Supabase query with params:', {
            contacted,
            interested,
            start_date,
            end_date,
            min_confidence,
            limit,
            offset,
            sort_by,
            sort_order
        });
        
        // First, release any expired claims
        try {
            await supabaseServiceRole.rpc('release_expired_deal_claims');
        } catch (err) {
            console.warn('Failed to release expired claims:', err.message);
        }

        const user_email = req.user?.email;
        const { 
            view = 'available', // 'available', 'my_deals', 'all' (admin only)
            include_discarded = false
        } = req.query;

        // Get user info from database using service role to bypass RLS
        let user_id = null;
        let user_role = null;
        
        if (user_email) {
            const { data: userData } = await supabaseServiceRole
                .from('users')
                .select('id, system_role')
                .eq('email', user_email)
                .single();
            
            console.log('[PotentialDeals] User lookup:', { email: user_email, userData });
            
            if (userData) {
                user_id = userData.id;
                user_role = userData.system_role;
            }
        }

        // Get organization ID from headers
        const organization_id = req.headers['x-organization-id'];

        // AUTHORIZATION CHECK: Restrict view=all to admins/managers
        if (view === 'all') {
            console.log('[PotentialDeals] Admin check for view=all:', { user_id, user_role, organization_id });
            
            // Check if user has admin/manager role - join with roles table to get role slug
            const { data: userRoles, error: roleError } = await supabaseServiceRole
                .from('user_roles')
                .select(`
                    id,
                    is_active,
                    roles:role_id (
                        slug,
                        name
                    )
                `)
                .eq('user_id', user_id)
                .eq('organization_id', organization_id)
                .eq('is_active', true);

            console.log('[PotentialDeals] User roles from table:', userRoles);

            // Check for admin roles: organization_admin, organization_owner, manager, admin, owner
            const adminRoleSlugs = ['master_admin', 'organization_admin', 'organization_owner', 'manager', 'admin', 'owner', 'organization_member'];
            const hasAdminAccess = userRoles?.some(r => 
                r.roles && adminRoleSlugs.includes(r.roles.slug)
            ) || user_role === 'master_admin' || user_role === 'super_admin';

            console.log('[PotentialDeals] Has admin access:', hasAdminAccess, 'roles:', userRoles?.map(r => r.roles?.slug));

            if (!hasAdminAccess) {
                return res.status(403).json({
                    status: "error",
                    message: "Insufficient permissions to view all deals. Admin or manager role required."
                });
            }
        }

        // Build the query (use service role to bypass RLS)
        let query = supabaseServiceRole
            .from('potential_deals')
            .select('*', { count: 'exact' })
            .eq('organization_id', organization_id);

        // Filter by archived status:
        // - include_archived=false (default): Show only non-archived deals (archived_at IS NULL)
        // - include_archived=true: Show only archived deals (archived_at IS NOT NULL)
        const { include_archived = false } = req.query;
        if (include_archived === 'true' || include_archived === true) {
            // Show ONLY archived deals
            query = query.not('archived_at', 'is', null);
        } else {
            // Show ONLY non-archived deals (default)
            query = query.is('archived_at', null);
        }

        // Filter based on view type
        if (view === 'available') {
            // Show unclaimed deals only (both claimed_by and assigned_to must be null)
            query = query.is('claimed_by', null);
            query = query.is('assigned_to', null);
            if (!include_discarded) {
                query = query.eq('discarded', false);
            }
        } else if (view === 'my_deals' && user_id) {
            // Show only deals with ACTIVE claims (claimed_by matches and claim not expired)
            // Don't include stale assigned_to - those should have been cleaned up
            query = query.eq('claimed_by', user_id);
            query = query.gt('claim_expires_at', new Date().toISOString());
        }
        // 'all' view shows everything (admin/manager view) - authorization checked above

        // Apply filters if provided (all ANDed with org scope)
        if (contacted !== undefined) {
            query = query.eq('contacted', contacted === 'true');
        }

        if (interested !== undefined) {
            if (interested === 'null') {
                query = query.is('interested', null);
            } else {
                query = query.eq('interested', interested === 'true');
            }
        }

        if (start_date) {
            query = query.gte('call_datetime', start_date);
        }

        if (end_date) {
            query = query.lte('call_datetime', end_date);
        }

        if (min_confidence) {
            query = query.gte('ai_confidence', parseInt(min_confidence));
        }

        // Apply sorting and pagination
        query = query.order(sort_by, { ascending: sort_order === 'asc' })
            .range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);
        
        console.log('Executing Supabase query...');
        
        // Execute the query
        const { data, error, count } = await query;
        
        if (error) {
            console.error('Supabase query error:', error);
            throw error;
        }
        
        console.log(`Retrieved ${data?.length || 0} potential deals`, {
            total: count,
            dataPreview: data?.slice(0, 2) || []
        });
        
        // Enrich deals with transfer status by checking call_transfers table
        let enrichedDeals = data || [];
        if (enrichedDeals.length > 0) {
            // Get all ultravox_call_ids from the deals
            const ultravoxCallIds = enrichedDeals
                .map(deal => deal.ultravox_call_id)
                .filter(Boolean);
            
            if (ultravoxCallIds.length > 0) {
                // Find calls matching these ultravox_call_ids
                const { data: callsData } = await supabaseServiceRole
                    .from('calls')
                    .select('id, call_sid, ultravox_call_id')
                    .in('ultravox_call_id', ultravoxCallIds);
                
                if (callsData && callsData.length > 0) {
                    const callSids = callsData.map(c => c.call_sid).filter(Boolean);
                    
                    // Check for transfers associated with these calls using call_sid
                    const { data: transfersData } = await supabaseServiceRole
                        .from('call_transfers')
                        .select('call_sid, transfer_status, transfer_timestamp')
                        .in('call_sid', callSids);
                    
                    // Create a map of ultravox_call_id -> has_transfer
                    const transferMap = new Map();
                    if (transfersData && transfersData.length > 0) {
                        // Map call_sid to ultravox_call_id
                        const callSidToUltravoxId = new Map(
                            callsData.map(c => [c.call_sid, c.ultravox_call_id])
                        );
                        
                        transfersData.forEach(transfer => {
                            const ultravoxId = callSidToUltravoxId.get(transfer.call_sid);
                            if (ultravoxId) {
                                transferMap.set(ultravoxId, {
                                    has_transfer: true,
                                    transfer_status: transfer.transfer_status,
                                    transfer_timestamp: transfer.transfer_timestamp
                                });
                            }
                        });
                    }
                    
                    // Add transfer info to each deal
                    enrichedDeals = enrichedDeals.map(deal => ({
                        ...deal,
                        has_transfer: transferMap.has(deal.ultravox_call_id),
                        transfer_info: transferMap.get(deal.ultravox_call_id) || null
                    }));
                    
                    console.log(`Enriched ${enrichedDeals.filter(d => d.has_transfer).length} deals with transfer status`);
                }
            }
        }
        
        // Return a simplified response format that's easier to consume
        res.json({
            status: "success",
            data: enrichedDeals,
            pagination: {
                total: count || 0,
                limit: parseInt(limit),
                offset: parseInt(offset)
            }
        });
    } catch (error) {
        console.error('Error fetching potential deals:', {
            error: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString()
        });
        
        // Send a more detailed error response
        res.status(500).json({ 
            status: "error",
            message: "Failed to fetch potential deals",
            details: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// GET /api/v1/potential_deals/{deal_id} - Returns a specific potential deal
app.get('/api/v1/potential_deals/:deal_id', authenticateToken, async (req, res) => {
    try {
        const { deal_id } = req.params;
        const organization_id = req.organization_id;

        if (!deal_id || !organization_id) {
            return res.status(400).json({
                status: "error",
                message: "Deal ID and organization_id are required"
            });
        }
        
        console.log(`Fetching potential deal ${deal_id} for org ${organization_id}`);
        
        const { data, error } = await supabaseServiceRole
            .from('potential_deals')
            .select('*')
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .single();
        
        if (error) {
            if (error.message.includes('No rows found')) {
                return res.status(404).json({
                    status: "error",
                    message: "Deal not found"
                });
            }
            throw error;
        }
        
        res.json({
            status: "success",
            data
        });
    } catch (error) {
        console.error(`Error fetching potential deal ${req.params.deal_id}:`, {
            error: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString()
        });
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// PUT /api/v1/potential_deals/{deal_id} - Updates a potential deal (mark as contacted, update interest)
app.put('/api/v1/potential_deals/:deal_id', authenticateToken, async (req, res) => {
    try {
        const { deal_id } = req.params;
        const { contacted, interested, notes } = req.body;
        const organization_id = req.organization_id;

        if (!deal_id || !organization_id) {
            return res.status(400).json({
                status: "error",
                message: "Deal ID and organization_id are required"
            });
        }

        // Validate the update data
        const updateData = {};

        if (contacted !== undefined) {
            updateData.contacted = !!contacted;
        }

        if (interested !== undefined) {
            updateData.interested = interested === null ? null : !!interested;
        }

        if (notes) {
            updateData.notes = notes;
        }

        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({
                status: "error",
                message: "No update data provided"
            });
        }

        console.log(`Updating potential deal ${deal_id} for org ${organization_id}:`, updateData);

        // Check if the deal exists
        const { data: existingDeal, error: checkError} = await supabaseServiceRole
            .from('potential_deals')
            .select('id')
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .single();

        if (checkError) {
            if (checkError.message.includes('No rows found')) {
                return res.status(404).json({
                    status: "error",
                    message: "Deal not found"
                });
            }
            throw checkError;
        }

        // Update the deal
        const { data, error } = await supabaseServiceRole
            .from('potential_deals')
            .update(updateData)
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .select()
            .single();

        if (error) {
            throw error;
        }

        res.json({
            status: "success",
            data,
            message: "Deal updated successfully"
        });
    } catch (error) {
        console.error(`Error updating potential deal ${req.params.deal_id}:`, {
            error: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString()
        });
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// POST /api/v1/potential_deals/:deal_id/claim - Claim a deal (lock it for current user)
app.post('/api/v1/potential_deals/:deal_id/claim', authenticateToken, async (req, res) => {
    try {
        const { deal_id } = req.params;
        const organization_id = req.organization_id;
        const user_id = req.user?.id;

        if (!deal_id || !organization_id || !user_id) {
            return res.status(400).json({
                status: "error",
                message: "Deal ID, organization_id, and user authentication are required"
            });
        }

        const { timeout_minutes = 15 } = req.body;

        // First, release any expired claims
        try {
            await supabaseServiceRole.rpc('release_expired_deal_claims');
        } catch (err) {
            console.warn('Failed to release expired claims:', err.message);
        }

        // ATOMIC CLAIM: Update only if still unclaimed (prevents race conditions)
        const claim_expires_at = new Date(Date.now() + timeout_minutes * 60 * 1000).toISOString();
        
        const { data: claimedDeal, error: claimError, count } = await supabaseServiceRole
            .from('potential_deals')
            .update({
                claimed_by: user_id,
                claimed_at: new Date().toISOString(),
                claim_expires_at,
                claim_timeout_minutes: timeout_minutes
            })
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .eq('discarded', false) // Must not be discarded
            .is('archived_at', null) // Must not be archived (archived deals are saved directly, not claimed)
            .is('claimed_by', null) // CRITICAL: Must be unclaimed (atomic check)
            .select()
            .single();

        // Handle concurrent claim attempt (row not updated)
        if (claimError) {
            if (claimError.code === 'PGRST116') {
                // No rows updated - deal was already claimed or doesn't exist
                // Check why it failed
                const { data: existingDeal } = await supabaseServiceRole
                    .from('potential_deals')
                    .select('id, claimed_by, discarded')
                    .eq('id', deal_id)
                    .eq('organization_id', organization_id)
                    .maybeSingle();

                if (!existingDeal) {
                    return res.status(404).json({
                        status: "error",
                        message: "Deal not found"
                    });
                }

                if (existingDeal.discarded) {
                    return res.status(400).json({
                        status: "error",
                        message: "This deal has been discarded"
                    });
                }

                if (existingDeal.claimed_by) {
                    return res.status(409).json({
                        status: "error",
                        message: "This deal was just claimed by another user",
                        claimed_by: existingDeal.claimed_by
                    });
                }
            }
            throw claimError;
        }

        // Emit real-time update to organization room
        if (global.io) {
            global.io.to(`org:${organization_id}`).emit('deal:claimed', {
                deal: claimedDeal,
                claimed_by: user_id
            });
        }

        res.json({
            status: "success",
            data: claimedDeal,
            message: "Deal claimed successfully",
            expires_at: claim_expires_at
        });
    } catch (error) {
        console.error(`Error claiming deal ${req.params.deal_id}:`, error.message);
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// POST /api/v1/potential_deals/:deal_id/release - Release a claimed deal back to the pool
app.post('/api/v1/potential_deals/:deal_id/release', authenticateToken, async (req, res) => {
    try {
        const { deal_id } = req.params;
        const organization_id = req.organization_id;
        const user_id = req.user?.id;

        if (!deal_id || !organization_id || !user_id) {
            return res.status(400).json({
                status: "error",
                message: "Deal ID, organization_id, and user authentication are required"
            });
        }

        // Verify user owns the claim
        const { data: deal, error: fetchError } = await supabaseServiceRole
            .from('potential_deals')
            .select('id, claimed_by')
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .single();

        if (fetchError || !deal) {
            return res.status(404).json({
                status: "error",
                message: "Deal not found"
            });
        }

        if (deal.claimed_by !== user_id) {
            return res.status(403).json({
                status: "error",
                message: "You do not own this claim"
            });
        }

        // Release the claim (clear both claimed_by AND assigned_to so deal returns to Available)
        const { data: releasedDeal, error: releaseError } = await supabaseServiceRole
            .from('potential_deals')
            .update({
                claimed_by: null,
                claimed_at: null,
                claim_expires_at: null,
                assigned_to: null
            })
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .select()
            .single();

        if (releaseError) {
            throw releaseError;
        }

        // Emit real-time update to organization room
        if (global.io) {
            global.io.to(`org:${organization_id}`).emit('deal:released', {
                deal: releasedDeal
            });
        }

        res.json({
            status: "success",
            data: releasedDeal,
            message: "Deal released successfully"
        });
    } catch (error) {
        console.error(`Error releasing deal ${req.params.deal_id}:`, error.message);
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// POST /api/v1/potential_deals/:deal_id/save - Save deal to CRM (move to crm_pipeline_clients)
app.post('/api/v1/potential_deals/:deal_id/save', authenticateToken, async (req, res) => {
    try {
        const { deal_id } = req.params;
        const organization_id = req.organization_id;
        const user_id = req.user?.id;

        if (!deal_id || !organization_id || !user_id) {
            return res.status(400).json({
                status: "error",
                message: "Deal ID, organization_id, and user authentication are required"
            });
        }

        const {
            notes,
            deal_value,
            pipeline_stage = 'new_lead',
            custom_fields = {}
        } = req.body;

        // Verify user has claimed this deal
        const { data: deal, error: fetchError } = await supabaseServiceRole
            .from('potential_deals')
            .select('*')
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .single();

        if (fetchError || !deal) {
            return res.status(404).json({
                status: "error",
                message: "Deal not found"
            });
        }

        // Simplified workflow: Any user in the organization can save deals
        // (Claim workflow removed - deals go directly from potential to CRM)

        // Check if this deal has already been saved to CRM (prevent duplicates)
        const { data: existingClient, error: existingError } = await supabaseServiceRole
            .from('crm_pipeline_clients')
            .select('id, client_name')
            .eq('potential_deal_id', deal_id)
            .eq('organization_id', organization_id)
            .maybeSingle();

        if (existingError) {
            console.error('[Save to CRM] Error checking for existing client:', existingError);
            return res.status(500).json({
                status: "error",
                message: "Failed to verify deal status. Please try again."
            });
        }

        if (existingClient) {
            return res.status(409).json({
                status: "error",
                message: `This deal has already been saved to CRM as "${existingClient.client_name}"`,
                existing_client_id: existingClient.id
            });
        }

        // Map urgency from AI format to CRM format (uses low/medium/high consistently)
        const mapUrgency = (aiUrgency) => {
            if (!aiUrgency) return 'medium';
            const urgencyMap = {
                'immediate': 'high',
                'short_term': 'high',
                'long_term': 'low',
                'none': 'low',
                'critical': 'high',
                'high': 'high',
                'medium': 'medium',
                'normal': 'medium',
                'low': 'low'
            };
            return urgencyMap[aiUrgency] || 'medium';
        };

        // Helper to ensure array type for TEXT[] columns
        const ensureArray = (value) => {
            if (!value) return null;
            if (Array.isArray(value)) return value;
            if (typeof value === 'string') {
                // Try to parse JSON, or split by newlines/commas
                try {
                    const parsed = JSON.parse(value);
                    return Array.isArray(parsed) ? parsed : [value];
                } catch {
                    return value.split(/[\n,]/).map(s => s.trim()).filter(Boolean);
                }
            }
            return [String(value)];
        };

        // Helper to convert transcript to string for TEXT column
        const transcriptToString = (transcript) => {
            if (!transcript) return null;
            if (typeof transcript === 'string') return transcript;
            if (Array.isArray(transcript)) return transcript.join('\n\n');
            return String(transcript);
        };

        // Create CRM client record from the potential deal
        const crmClientData = {
            organization_id: organization_id,
            potential_deal_id: deal.id,
            campaign_id: deal.campaign_id,
            campaign_name: deal.campaign_name,
            
            // Lead/Contact Information
            client_name: deal.lead_name || 'Unknown',
            first_name: deal.lead_first_name,
            last_name: deal.lead_last_name,
            email: deal.lead_email,
            phone: deal.phone_number,
            property_address: deal.lead_address,
            city: deal.lead_city,
            state: deal.lead_state,
            postal_code: deal.lead_postal_code,
            credit_score: deal.lead_credit_score,
            annual_income: deal.lead_annual_income,
            
            // Deal Information
            deal_value: deal_value || deal.deal_value,
            
            // Pipeline Status
            pipeline_stage: pipeline_stage,
            stage_updated_at: new Date().toISOString(),
            urgency: mapUrgency(deal.urgency),
            priority: 'medium',
            
            // AI Analysis Data (properly typed for CRM schema)
            ai_confidence: deal.ai_confidence,
            pain_points: ensureArray(deal.pain_points),      // TEXT[] column
            next_steps: ensureArray(deal.next_steps),        // TEXT[] column
            call_transcript: transcriptToString(deal.transcript), // TEXT column
            
            // Ownership & Assignment
            assigned_to: user_id,
            assigned_at: new Date().toISOString(),
            created_by: user_id,
            
            // Notes & Activity
            notes: notes || deal.notes,
            last_contact_date: deal.call_datetime,
            last_activity: 'Created from AI-identified potential deal',
            
            // Status
            status: 'active',
            is_deleted: false,
            
            // Metadata
            custom_fields: { ...deal.custom_fields, ...custom_fields }
        };
        
        console.log('[Save to CRM] Creating CRM client from deal:', deal.id);

        // Insert into crm_pipeline_clients
        const { data: crmClient, error: insertError } = await supabaseServiceRole
            .from('crm_pipeline_clients')
            .insert(crmClientData)
            .select()
            .single();

        if (insertError) {
            console.error('[Save to CRM] Error creating CRM client:', insertError);
            // Handle unique constraint violation (race condition - another request saved first)
            if (insertError.code === '23505') {
                return res.status(409).json({
                    status: "error",
                    message: "This deal has already been saved to CRM by another user"
                });
            }
            throw insertError;
        }

        console.log('[Save to CRM] CRM client created:', crmClient.id);

        // Delete the deal from potential_deals (it's now in CRM)
        const { error: deleteError } = await supabaseServiceRole
            .from('potential_deals')
            .delete()
            .eq('id', deal_id)
            .eq('organization_id', organization_id);

        if (deleteError) {
            console.error('[Save to CRM] Warning: Failed to delete potential deal:', deleteError);
            // Don't throw - the CRM client was created successfully
        } else {
            console.log('[Save to CRM] Potential deal deleted:', deal_id);
        }

        // Emit real-time updates to organization room
        if (global.io) {
            // Notify that a new CRM client was created
            global.io.to(`org:${organization_id}`).emit('client:created', {
                client: crmClient,
                created_by: user_id
            });
            
            // Notify that the potential deal was removed
            global.io.to(`org:${organization_id}`).emit('deal:removed', {
                deal_id: deal_id,
                reason: 'saved_to_crm',
                crm_client_id: crmClient.id
            });
        }

        res.json({
            status: "success",
            data: crmClient,
            message: "Deal saved to CRM pipeline successfully"
        });
    } catch (error) {
        console.error(`Error saving deal ${req.params.deal_id} to CRM:`, error.message);
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// POST /api/v1/potential_deals/:deal_id/discard - Discard a deal permanently
app.post('/api/v1/potential_deals/:deal_id/discard', authenticateToken, async (req, res) => {
    try {
        const { deal_id } = req.params;
        const organization_id = req.organization_id;
        const user_id = req.user?.id;

        if (!deal_id || !organization_id || !user_id) {
            return res.status(400).json({
                status: "error",
                message: "Deal ID, organization_id, and user authentication are required"
            });
        }

        const { reason } = req.body;

        // Verify deal exists and check claim/archive status
        const { data: deal, error: fetchError } = await supabaseServiceRole
            .from('potential_deals')
            .select('id, claimed_by, archived_at')
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .single();

        if (fetchError || !deal) {
            return res.status(404).json({
                status: "error",
                message: "Deal not found"
            });
        }

        // Simplified workflow: Any user in the organization can discard deals
        // (Claim workflow removed - direct discard available)

        // Discard the deal (clear claim and assignment so it's fully removed from user's list)
        const { data: discardedDeal, error: discardError } = await supabaseServiceRole
            .from('potential_deals')
            .update({
                discarded: true,
                discarded_at: new Date().toISOString(),
                discarded_by: user_id,
                discard_reason: reason || 'Not a valid opportunity',
                claimed_by: null,
                claimed_at: null,
                claim_expires_at: null,
                assigned_to: null,
                deal_stage: 'discarded'
            })
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .select()
            .single();

        if (discardError) {
            throw discardError;
        }

        // Emit real-time update to organization room
        if (global.io) {
            global.io.to(`org:${organization_id}`).emit('deal:discarded', {
                deal: discardedDeal,
                discarded_by: user_id
            });
        }

        res.json({
            status: "success",
            data: discardedDeal,
            message: "Deal discarded successfully"
        });
    } catch (error) {
        console.error(`Error discarding deal ${req.params.deal_id}:`, error.message);
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// POST /api/v1/potential_deals/:deal_id/archive - Archive a deal (soft delete with reason)
// Used for "Not Interested" and expired deals
app.post('/api/v1/potential_deals/:deal_id/archive', authenticateToken, async (req, res) => {
    try {
        const { deal_id } = req.params;
        const organization_id = req.organization_id;
        const user_id = req.user?.id;

        if (!deal_id || !organization_id) {
            return res.status(400).json({
                status: "error",
                message: "Deal ID and organization_id are required"
            });
        }

        const { reason = 'not_interested' } = req.body;
        
        // Valid archive reasons
        const validReasons = ['not_interested', 'expired', 'converted', 'duplicate', 'invalid_data'];
        if (!validReasons.includes(reason)) {
            return res.status(400).json({
                status: "error",
                message: `Invalid archive reason. Must be one of: ${validReasons.join(', ')}`
            });
        }

        // Fetch the deal to verify it exists
        const { data: deal, error: fetchError } = await supabaseServiceRole
            .from('potential_deals')
            .select('id, claimed_by, archived_at, discarded')
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .single();

        if (fetchError || !deal) {
            return res.status(404).json({
                status: "error",
                message: "Deal not found"
            });
        }

        // Check if already archived
        if (deal.archived_at) {
            return res.status(400).json({
                status: "error",
                message: "This deal has already been archived"
            });
        }

        // Archive the deal - only set archive fields, preserve deal_stage for analytics
        // Archived = lifecycle status (not interested/expired), Discarded = lead quality outcome
        // Clear claim and assignment so it's fully removed from user's list
        const { data: archivedDeal, error: archiveError } = await supabaseServiceRole
            .from('potential_deals')
            .update({
                archived_at: new Date().toISOString(),
                archive_reason: reason,
                archived_by: user_id,
                claimed_by: null,
                claimed_at: null,
                claim_expires_at: null,
                assigned_to: null
            })
            .eq('id', deal_id)
            .eq('organization_id', organization_id)
            .select()
            .single();

        if (archiveError) {
            throw archiveError;
        }

        console.log(`[Potential Deals] Archived deal ${deal_id} with reason: ${reason}`);

        // Emit real-time update to organization room
        if (global.io) {
            global.io.to(`org:${organization_id}`).emit('deal:archived', {
                deal: archivedDeal,
                archived_by: user_id,
                reason
            });
        }

        res.json({
            status: "success",
            data: archivedDeal,
            message: `Deal archived successfully (${reason})`
        });
    } catch (error) {
        console.error(`Error archiving deal ${req.params.deal_id}:`, error.message);
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// =====================================================
// CRM Pipeline Clients API Endpoints
// =====================================================

// GET /api/v1/crm/clients - Returns CRM pipeline clients for organization
app.get('/api/v1/crm/clients', authenticateToken, async (req, res) => {
    try {
        const organization_id = req.organization_id;
        
        if (!organization_id) {
            return res.status(400).json({
                status: "error",
                message: "Organization ID is required"
            });
        }

        const { 
            pipeline_stage,
            status = 'active',
            limit = 100,
            offset = 0,
            sort_by = 'created_at',
            sort_order = 'desc'
        } = req.query;

        // Build query
        let query = supabaseServiceRole
            .from('crm_pipeline_clients')
            .select('*', { count: 'exact' })
            .eq('organization_id', organization_id)
            .eq('is_deleted', false);

        // Filter by status
        if (status) {
            query = query.eq('status', status);
        }

        // Filter by pipeline stage
        if (pipeline_stage) {
            query = query.eq('pipeline_stage', pipeline_stage);
        }

        // Apply sorting
        const ascending = sort_order === 'asc';
        query = query.order(sort_by, { ascending });

        // Apply pagination
        query = query.range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);

        const { data: clients, error, count } = await query;

        if (error) {
            console.error('[CRM] Error fetching clients:', error);
            throw error;
        }

        res.json({
            status: "success",
            data: clients || [],
            pagination: {
                total: count || 0,
                limit: parseInt(limit),
                offset: parseInt(offset)
            }
        });
    } catch (error) {
        console.error('[CRM] Error fetching clients:', error.message);
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// POST /api/v1/crm/clients - Create a new CRM client manually
app.post('/api/v1/crm/clients', authenticateToken, async (req, res) => {
    try {
        const organization_id = req.organization_id;
        const user_id = req.user?.id;

        if (!organization_id || !user_id) {
            return res.status(400).json({
                status: "error",
                message: "Organization ID and user authentication are required"
            });
        }

        const {
            client_name,
            first_name,
            last_name,
            email,
            phone,
            property_address,
            city,
            state,
            postal_code,
            pipeline_stage = 'new_lead',
            deal_value,
            deal_value_amount,
            urgency = 'medium',
            notes,
            estimated_close_date,
            tags
        } = req.body;

        // Validate required fields
        if (!client_name || client_name.trim() === '') {
            return res.status(400).json({
                status: "error",
                message: "Client name is required"
            });
        }

        // Build client data
        const crmClientData = {
            organization_id,
            
            // Client Identity
            client_name: client_name.trim(),
            first_name: first_name?.trim() || null,
            last_name: last_name?.trim() || null,
            
            // Contact Information
            email: email?.trim() || null,
            phone: phone?.trim() || null,
            property_address: property_address?.trim() || null,
            city: city?.trim() || null,
            state: state?.trim() || null,
            postal_code: postal_code?.trim() || null,
            
            // Pipeline Status
            pipeline_stage,
            stage_updated_at: new Date().toISOString(),
            urgency,
            priority: 'medium',
            
            // Deal Info
            deal_value: deal_value || null,
            deal_value_amount: deal_value_amount || null,
            estimated_close_date: estimated_close_date || null,
            
            // No AI data for manually created clients
            ai_confidence: null,
            pain_points: [],
            next_steps: [],
            call_transcript: null,
            
            // Ownership & Assignment
            assigned_to: user_id,
            assigned_at: new Date().toISOString(),
            created_by: user_id,
            
            // Notes & Activity
            notes: notes?.trim() || null,
            last_contact_date: null,
            last_activity: 'Manually created',
            
            // Status
            status: 'active',
            is_deleted: false,
            
            // Metadata
            source: 'manual',  // Distinguish from AI-identified deals
            tags: tags || [],
            custom_fields: {}
        };

        console.log('[CRM] Creating manual client for org:', organization_id);

        const { data: crmClient, error: insertError } = await supabaseServiceRole
            .from('crm_pipeline_clients')
            .insert(crmClientData)
            .select()
            .single();

        if (insertError) {
            console.error('[CRM] Error creating manual client:', insertError);
            throw insertError;
        }

        console.log('[CRM] Manual client created:', crmClient.id);

        // Emit real-time update
        if (global.io) {
            global.io.to(`org:${organization_id}`).emit('client:created', {
                client: crmClient,
                created_by: user_id,
                source: 'manual'
            });
        }

        res.status(201).json({
            status: "success",
            data: crmClient,
            message: "Client created successfully"
        });
    } catch (error) {
        console.error('[CRM] Error creating manual client:', error.message);
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// GET /api/v1/crm/clients/:client_id - Get a specific client
app.get('/api/v1/crm/clients/:client_id', authenticateToken, async (req, res) => {
    try {
        const { client_id } = req.params;
        const organization_id = req.organization_id;

        if (!client_id || !organization_id) {
            return res.status(400).json({
                status: "error",
                message: "Client ID and organization ID are required"
            });
        }

        const { data: client, error } = await supabaseServiceRole
            .from('crm_pipeline_clients')
            .select('*')
            .eq('id', client_id)
            .eq('organization_id', organization_id)
            .eq('is_deleted', false)
            .single();

        if (error || !client) {
            return res.status(404).json({
                status: "error",
                message: "Client not found"
            });
        }

        res.json({
            status: "success",
            data: client
        });
    } catch (error) {
        console.error(`[CRM] Error fetching client ${req.params.client_id}:`, error.message);
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// PATCH /api/v1/crm/clients/:client_id - Update a client's pipeline stage or other fields
app.patch('/api/v1/crm/clients/:client_id', authenticateToken, async (req, res) => {
    try {
        const { client_id } = req.params;
        const organization_id = req.organization_id;

        if (!client_id || !organization_id) {
            return res.status(400).json({
                status: "error",
                message: "Client ID and organization ID are required"
            });
        }

        const allowedUpdates = [
            'pipeline_stage', 'urgency', 'priority', 'notes',
            'estimated_close_date', 'deal_value', 'deal_value_amount',
            'assigned_to', 'status', 'tags', 'custom_fields',
            'last_contact_date', 'last_activity',
            'client_name', 'first_name', 'last_name',
            'phone', 'email', 'property_address', 'city', 'state', 'postal_code',
            'pain_points', 'next_steps'
        ];

        const updates = {};
        for (const key of allowedUpdates) {
            if (req.body[key] !== undefined) {
                updates[key] = req.body[key];
            }
        }

        if (updates.pipeline_stage) {
            updates.stage_updated_at = new Date().toISOString();
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                status: "error",
                message: "No valid fields to update"
            });
        }

        const { data: updatedClient, error } = await supabaseServiceRole
            .from('crm_pipeline_clients')
            .update(updates)
            .eq('id', client_id)
            .eq('organization_id', organization_id)
            .select()
            .single();

        if (error) {
            throw error;
        }

        // Emit real-time update
        if (global.io) {
            global.io.to(`org:${organization_id}`).emit('client:updated', {
                client: updatedClient
            });
        }

        res.json({
            status: "success",
            data: updatedClient,
            message: "Client updated successfully"
        });
    } catch (error) {
        console.error(`[CRM] Error updating client ${req.params.client_id}:`, error.message);
        res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

// Endpoint to fetch a fresh recording URL for a potential deal by deal_id (Ultravox callId)
app.get('/api/v1/potential_deals/:deal_id/recording', authenticateToken, async (req, res) => {
    try {
        const { deal_id } = req.params;
        const organization_id = req.organization_id;
        if (!deal_id || !organization_id) {
            return res.status(400).json({ error: "Missing deal_id or organization_id header" });
        }

        // Debug: list all ultravox_call_id values in the table
        const { data: allDeals, error: allError } = await supabaseServiceRole
            .from('potential_deals')
            .select('ultravox_call_id');
        if (allError) {
            console.error('Error fetching all potential deals for debug:', allError);
        } else {
            console.log('[Recording Endpoint Debug] All ultravox_call_id values:', allDeals.map(d => d.ultravox_call_id));
            // Print detailed comparison for each value
            allDeals.forEach(d => {
                if (d.ultravox_call_id) {
                    console.log(`[Debug Compare] Request deal_id: "${deal_id}" (len: ${deal_id.length}) vs DB: "${d.ultravox_call_id}" (len: ${d.ultravox_call_id.length}) | Equal: ${deal_id === d.ultravox_call_id}`);
                }
            });
        }

        // Look up the potential deal in Supabase using deal_id as the Ultravox call ID
        const { data: deals, error } = await supabaseServiceRole
            .from('potential_deals')
            .select('ultravox_call_id')
            .eq('ultravox_call_id', deal_id)
            .eq('organization_id', organization_id)
            .limit(1);

        const deal = Array.isArray(deals) && deals.length > 0 ? deals[0] : null;

        if (error || !deal || !deal.ultravox_call_id) {
            return res.status(404).json({ error: "Potential deal or Ultravox call ID not found" });
        }

        // Fetch a fresh recording URL from Ultravox using the correct call ID
        const recordingUrl = await getUltravoxRecordingUrl(deal.ultravox_call_id, organization_id);

        // Debug logging
        console.log(`[Recording Endpoint] ultravox_call_id: ${deal_id}, recordingUrl returned: ${recordingUrl}`);

        return res.json({ recordingUrl });
    } catch (err) {
        console.error('Error fetching recording URL for potential deal:', err);
        return res.status(500).json({ error: "Failed to fetch recording URL" });
    }
});

// GET /api/v1/potential_deals/export - Export potential deals to CSV
app.get('/api/v1/potential_deals/export', authenticateToken, async (req, res) => {
    console.log('\n=== Potential Deals Export Request ===');
    
    try {
        const organization_id = req.headers['x-organization-id'];
        if (!organization_id) {
            return res.status(400).json({ error: "Missing organization_id header" });
        }

        // Extract filter parameters
        const { 
            start_date, 
            end_date, 
            campaign_id,
            include_archived = 'false',
            include_discarded = 'false'
        } = req.query;

        console.log('[Export] Building query with params:', {
            organization_id,
            start_date,
            end_date,
            campaign_id,
            include_archived,
            include_discarded
        });

        // Build the query
        let query = supabaseServiceRole
            .from('potential_deals')
            .select('*')
            .eq('organization_id', organization_id)
            .order('call_datetime', { ascending: false });

        // Apply filters
        if (include_archived !== 'true') {
            query = query.is('archived_at', null);
        }

        if (include_discarded !== 'true') {
            query = query.eq('discarded', false);
        }

        if (start_date) {
            query = query.gte('call_datetime', start_date);
        }

        if (end_date) {
            query = query.lte('call_datetime', end_date);
        }

        if (campaign_id) {
            query = query.eq('campaign_id', campaign_id);
        }

        const { data: deals, error } = await query;

        if (error) {
            console.error('[Export] Error fetching deals:', error);
            return res.status(500).json({ error: "Failed to fetch deals for export" });
        }

        console.log(`[Export] Found ${deals?.length || 0} deals to export`);

        if (!deals || deals.length === 0) {
            // Return empty CSV with message
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="potential_deals_export_${new Date().toISOString().split('T')[0]}.csv"`);
            return res.send('\ufeffNo deals found to export');
        }

        // Helper to escape CSV fields
        const escapeCSV = (value) => {
            if (value === null || value === undefined) return '';
            // Handle objects and arrays
            if (typeof value === 'object') {
                if (Array.isArray(value)) {
                    // Check if array contains primitives (strings/numbers) or objects
                    if (value.length > 0 && typeof value[0] === 'object') {
                        // Array of objects - serialize as JSON to preserve structure
                        value = JSON.stringify(value);
                    } else {
                        // Array of primitives (e.g., transcript lines) - join with newlines for readability
                        value = value.join('\n');
                    }
                } else {
                    // Stringify objects
                    value = JSON.stringify(value);
                }
            }
            const str = String(value);
            // If contains comma, newline, or quote, wrap in quotes and escape inner quotes
            if (str.includes(',') || str.includes('\n') || str.includes('"') || str.includes('\r')) {
                return '"' + str.replace(/"/g, '""') + '"';
            }
            return str;
        };

        // Dynamic approach: get all column names from the first deal
        // This ensures we export ALL fields from the database without hardcoding
        const allColumns = Object.keys(deals[0]);
        
        // Add computed columns at the end
        const computedColumns = ['computed_status', 'recording_url'];
        const headers = [...allColumns, ...computedColumns];

        // Generate recording URL base
        const baseUrl = process.env.API_BASE_URL || process.env.VITE_API_BASE_URL || '';

        // Build CSV rows dynamically with all fields
        const rows = deals.map(deal => {
            // Compute derived status
            let computedStatus = 'Available';
            if (deal.archived_at) computedStatus = 'Archived';
            else if (deal.discarded) computedStatus = 'Discarded';
            else if (deal.assigned_to) computedStatus = 'Assigned';
            else if (deal.claimed_by) computedStatus = 'Claimed';
            else if (deal.contacted && deal.interested === true) computedStatus = 'Converted';
            else if (deal.contacted) computedStatus = 'Contacted';

            // Generate recording URL if ultravox_call_id exists
            const recordingUrl = deal.ultravox_call_id 
                ? `${baseUrl}/api/v1/potential_deals/${deal.ultravox_call_id}/recording`
                : '';

            // Map all columns dynamically
            const rowValues = allColumns.map(col => escapeCSV(deal[col]));
            
            // Add computed columns
            rowValues.push(escapeCSV(computedStatus));
            rowValues.push(escapeCSV(recordingUrl));

            return rowValues.join(',');
        });

        // Combine headers and rows
        const csv = [headers.join(','), ...rows].join('\n');

        // Set response headers for CSV download
        const filename = `potential_deals_export_${new Date().toISOString().split('T')[0]}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        
        // Add BOM for Excel UTF-8 compatibility
        res.send('\ufeff' + csv);

        console.log(`[Export] Successfully exported ${deals.length} deals to CSV`);
    } catch (err) {
        console.error('[Export] Error exporting potential deals:', err);
        return res.status(500).json({ error: "Failed to export potential deals" });
    }
});

// Add agent status endpoint
app.get('/api/v1/agent-status', async (req, res) => {
    const { organization_id } = req.query;
    if (!organization_id) {
        return res.status(400).json({ error: 'organization_id is required' });
    }
    try {
        // Use the mutex-protected method to get agent status
        const availableAgents = (await callTracker.getAvailableAgents()).filter(agent => agent.organization_id === organization_id);
        
        // Get all agents regardless of status, filtered by org - query from Supabase
        const { data: allAgentsData, error: allAgentsError } = await supabase
            .from('softphone_extensions')
            .select('*')
            .eq('organization_id', organization_id);
            
        if (allAgentsError) {
            console.error('Error fetching all agents:', allAgentsError);
            return res.status(500).json({ error: 'Failed to fetch agents' });
        }
        
        const allAgents = allAgentsData.map(data => ({
            agentId: data.user_email,
            extension: data.extension,
            status: data.status,
            deviceStatus: data.device_status,
            lastUpdated: new Date(data.last_seen).toISOString(),
                lastHeartbeat: new Date(data.lastHeartbeat).toISOString(),
                isAvailable: availableAgents.some(agent => agent.agentId === id),
                organization_id: data.organization_id
            }))
            .filter(agent => agent.organization_id === organization_id);
        
        res.json({
            success: true,
            availableAgents: availableAgents.map(agent => ({
                agentId: agent.agentId,
                extension: agent.extension,
                lastUpdated: new Date(agent.lastUpdated).toISOString()
            })),
            allAgents,
            totalAgents: allAgents.length,
            availableCount: availableAgents.length
        });
    } catch (error) {
        console.error('Error getting agent status:', error);
        res.status(500).json({ error: error.message });
    }
});

// Helper function to calculate duration in seconds
function calculateDuration(startTime, endTime) {
    if (!startTime || !endTime) return 0;
    try {
        const start = new Date(startTime);
        const end = new Date(endTime);
        const durationMs = end.getTime() - start.getTime();
        return Math.max(0, Math.round(durationMs / 1000)); // Duration in seconds
    } catch (e) {
        console.error("Error calculating duration:", e);
        return 0;
    }
}

// Manual cleanup endpoint for debugging stuck calls
app.post('/api/v1/cleanup-stuck-calls', authenticateToken, requirePermission('system:cleanup'), async (req, res) => {
    try {
        console.log('[Manual Cleanup] Triggered manual cleanup of stuck calls...');
        await cleanupOrphanedCalls();
        res.json({
            success: true,
            message: 'Manual cleanup completed successfully',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('[Manual Cleanup] Error during manual cleanup:', error);
        res.status(500).json({
            success: false,
            error: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// Ultravox Webhook for Call Ended
app.post('/api/v1/webhooks/ultravox/call-ended', async (req, res) => {
    if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
        console.log('\n=== Ultravox Call Ended Webhook ===');
    }
    try {
        // --- DEBUG LOGGING ---
        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
            console.log('Incoming Webhook Headers:', JSON.stringify(req.headers, null, 2));
            console.log('Expected Secret (from env):', process.env.ULTRAVOX_WEBHOOK_SECRET);
        }
        // --- END DEBUG LOGGING ---

        // TODO: Implement proper HMAC verification later
        // For now, skip verification to get billing working
        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
            console.log('Webhook signature verification temporarily disabled');
        }

        const event = req.body.event;
        const callId = req.body.call?.callId; // Access nested callId

        if (event !== 'call.ended' || !callId) {
            console.warn('Received non-call.ended event or missing callId:', req.body);
            return res.status(400).send('Invalid webhook payload');
        }
if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
    console.log('Processing ended call via webhook:', { callId, timestamp: new Date().toISOString() });
}

        // Extract organization_id from webhook payload
        let organization_id = null;
        
        // First, try to get organization_id from the webhook body metadata
        if (req.body.call?.metadata?.organization_id) {
            organization_id = req.body.call.metadata.organization_id;
            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                console.log(`[UltravoxWebhook] Found organization_id in metadata: ${organization_id}`);
            }
        } else if (req.body.call?.metadata?.db_organization_id) {
            organization_id = req.body.call.metadata.db_organization_id;
            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                console.log(`[UltravoxWebhook] Found organization_id in db_organization_id: ${organization_id}`);
            }
        }

        // 1. Fetch call details from Ultravox
        const details = await getUltravoxCallDetails(callId, organization_id);
        const transcript = details.summary || details.shortSummary || '';

        // 1.5. Record Ultravox usage for billing
        // Use setImmediate to ensure usage recording doesn't block webhook response
        setImmediate(async () => {
            try {
                const callLengthSeconds = calculateDuration(details.created, details.ended);
                
                // Use the organization_id we extracted from metadata
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`[UltravoxWebhook] Starting Ultravox usage recording for call ${callId}, duration: ${callLengthSeconds}s`);
                }

                
                if (callLengthSeconds > 0 && organization_id) {
                    // Check if we already have a usage record for this Ultravox call to prevent duplicates
                    const { data: existingUsage } = await supabase
                        .from('usage_records')
                        .select('id')
                        .eq('organization_id', organization_id)
                        .eq('usage_type', 'ultravox_call')
                        .eq('metadata->>ultravox_call_id', callId)
                        .single();
                    
                    if (existingUsage) {
                        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                            console.log(`[UltravoxWebhook] Usage already recorded for call ${callId}, skipping to prevent duplicate billing`);
                        }
                        return;
                    }
                    
                    // Find the corresponding call record to get the call ID and campaign ID with retry logic
                    let callRecordId = null;
                    let campaignId = null;
                    if (details.metadata?.twilio_call_sid) {
                        // Retry finding call record as it might not be immediately available
                        for (let attempt = 1; attempt <= 3; attempt++) {
                            const { data: callRecord } = await supabase
                                .from('calls')
                                .select('id, campaign_id')
                                .eq('call_sid', details.metadata.twilio_call_sid)
                                .single();
                            
                            if (callRecord) {
                                callRecordId = callRecord.id;
                                campaignId = callRecord.campaign_id;
                                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                    console.log(`[UltravoxWebhook] Found call record on attempt ${attempt}: ${callRecordId}, campaign: ${campaignId}`);
                                }
                                break;
                            } else if (attempt < 3) {
                                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                    console.log(`[UltravoxWebhook] Call record not found on attempt ${attempt}, retrying in 2s...`);
                                }
                                await new Promise(resolve => setTimeout(resolve, 2000));
                            }
                        }
                        
                        if (!callRecordId) {
                            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                console.warn(`[UltravoxWebhook] ⚠️ Could not find call record for Twilio SID: ${details.metadata.twilio_call_sid}`);
                            }
                        }
                    }

                    const usageResult = await billingService.recordUltravoxUsage(
                        organization_id,
                        callLengthSeconds,
                        {
                            call_id: callRecordId,
                            campaign_id: campaignId,
                            ultravox_call_id: callId,
                            started_at: details.created,
                            ended_at: details.ended,
                            webhook_source: 'ultravox_call_ended',
                            webhook_timestamp: new Date().toISOString(),
                            twilio_call_sid: details.metadata?.twilio_call_sid
                        }
                    );

                    if (usageResult.success) {
                        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                            console.log(`[UltravoxWebhook] ✅ Successfully recorded Ultravox usage: ${callLengthSeconds}s for org ${organization_id}, call ${callId}, cost: $${usageResult.totalCostDollars.toFixed(4)}`);
                        }
                        meteringService.recordMeteringSuccess('ultravox', callId, callLengthSeconds, usageResult.totalCostDollars);
                    } else {
                        console.error(`[UltravoxWebhook] ❌ Failed to record Ultravox usage - no success flag returned`);
                        meteringService.recordMeteringFailure('ultravox', callId, new Error('No success flag returned'), { organization_id, duration: callLengthSeconds });
                    }
                } else {
                    if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                        console.log(`[UltravoxWebhook] Skipping usage recording - Duration: ${callLengthSeconds}s, OrgId: ${organization_id}`);
                    }
                }
            } catch (usageError) {
                console.error('[UltravoxWebhook] 💥 Critical error recording Ultravox usage:', {
                    error: usageError.message,
                    stack: usageError.stack,
                    callId,
                    organizationId: organization_id,
                    duration: calculateDuration(details.created, details.ended),
                    twilioCallSid: details.metadata?.twilio_call_sid
                });
                
                // Log this as a critical billing error that needs attention
                console.error(`[UltravoxWebhook] 🚨 BILLING ALERT: Usage record creation failed for Ultravox call ${callId} - manual intervention may be required`);
                
                // Track metering failure
                meteringService.recordMeteringFailure('ultravox', callId, usageError, {
                    organization_id: organization_id,
                    duration: calculateDuration(details.created, details.ended),
                    twilio_call_sid: details.metadata?.twilio_call_sid,
                    ultravox_call_status: details.status
                });
            }
        });

        // 2. Check if transcript is suitable for analysis
        if (!transcript || transcript.length <= 50) {
            console.log('Transcript too short or missing, skipping analysis:', { callId, length: transcript?.length || 0 });
            return res.sendStatus(200); // Acknowledge webhook, but nothing to process
        }

        // 2.5. Store transcript in database (async, non-blocking)
        setImmediate(async () => {
            try {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`[TranscriptStorage] Starting transcript storage for call ${callId}, org ${current_organization_id}`);
                }
                
                // Retry mechanism for race conditions where call record might not exist yet
                const maxRetries = 3;
                const retryDelay = 2000; // 2 seconds
                
                for (let attempt = 1; attempt <= maxRetries; attempt++) {
                    try {
                        // Primary lookup: Search by Twilio call SID if available
                        let updateResult = null;
                        if (details.metadata?.twilio_call_sid) {
                            const { data, error } = await supabaseServiceRole
                                .from('calls')
                                .update({ transcript })
                                .eq('call_sid', details.metadata.twilio_call_sid)
                                .eq('organization_id', current_organization_id)
                                .select('id, call_sid');
                            
                            updateResult = { data, error };
                            
                            if (!error && data && data.length > 0) {
                                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                    console.log(`[TranscriptStorage] ✅ Successfully stored transcript via Twilio SID ${details.metadata.twilio_call_sid} on attempt ${attempt}`);
                                }
                                break;
                            }
                        }
                        
                        // Fallback lookup: Search by Ultravox call ID
                        if (!updateResult?.data || updateResult.data.length === 0) {
                            const { data, error } = await supabaseServiceRole
                                .from('calls')
                                .update({ transcript })
                                .eq('ultravox_call_id', callId)
                                .eq('organization_id', current_organization_id)
                                .select('id, ultravox_call_id');
                            
                            updateResult = { data, error };
                            
                            if (!error && data && data.length > 0) {
                                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                    console.log(`[TranscriptStorage] ✅ Successfully stored transcript via Ultravox ID ${callId} on attempt ${attempt}`);
                                }
                                break;
                            }
                        }
                        
                        // If we reach here, no record was found
                        if (attempt < maxRetries) {
                            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                console.log(`[TranscriptStorage] Call record not found on attempt ${attempt}/${maxRetries}, retrying in ${retryDelay}ms...`);
                            }
                            await new Promise(resolve => setTimeout(resolve, retryDelay));
                        } else {
                            console.warn(`[TranscriptStorage] ⚠️ Could not find call record after ${maxRetries} attempts for call ${callId} (Twilio: ${details.metadata?.twilio_call_sid})`);
                        }
                        
                    } catch (storageError) {
                        console.error(`[TranscriptStorage] ❌ Error storing transcript on attempt ${attempt}:`, {
                            error: storageError.message,
                            callId,
                            twilioCallSid: details.metadata?.twilio_call_sid,
                            organizationId: current_organization_id,
                            attempt: `${attempt}/${maxRetries}`
                        });
                        
                        if (attempt === maxRetries) {
                            throw storageError;
                        }
                        
                        await new Promise(resolve => setTimeout(resolve, retryDelay));
                    }
                }
                
            } catch (finalError) {
                console.error(`[TranscriptStorage] 💥 Critical error storing transcript for call ${callId}:`, {
                    error: finalError.message,
                    stack: finalError.stack,
                    callId,
                    organizationId: current_organization_id,
                    twilioCallSid: details.metadata?.twilio_call_sid,
                    transcriptLength: transcript?.length || 0
                });
                
                // Log as non-blocking error - don't let transcript storage failures break webhook processing
                console.error(`[TranscriptStorage] 🚨 TRANSCRIPT STORAGE ALERT: Failed to store transcript for call ${callId} - analytics may be affected`);
            }
        });

        // 2.7. Analyze intent for campaign KPIs (async, non-blocking)
        setImmediate(async () => {
            try {
                // Only analyze intent for campaign calls
                const isCampaignCall = details.metadata?.campaign_id;
                
                if (!isCampaignCall) {
                    return; // Skip intent analysis for non-campaign calls (receptionist calls)
                }
                
                console.log(`[IntentAnalysis] Starting intent analysis for campaign call ${callId}`);
                
                // Analyze transcript for customer intent
                const intentResult = await TranscriptAnalysisService.analyzeIntent(transcript);
                
                console.log(`[IntentAnalysis] Intent analysis complete for call ${callId}:`, {
                    intent_identified: intentResult.intent_identified,
                    confidence: intentResult.intent_confidence,
                    reasoning: intentResult.reasoning
                });
                
                // Update the call record with intent analysis results
                const maxRetries = 3;
                const retryDelay = 2000; // 2 seconds
                
                for (let attempt = 1; attempt <= maxRetries; attempt++) {
                    try {
                        let updateResult = null;
                        
                        // Primary lookup: Search by Twilio call SID if available
                        if (details.metadata?.twilio_call_sid) {
                            const { data, error } = await supabaseServiceRole
                                .from('calls')
                                .update({ 
                                    intent_identified: intentResult.intent_identified,
                                    intent_confidence: intentResult.intent_confidence
                                })
                                .eq('call_sid', details.metadata.twilio_call_sid)
                                .eq('organization_id', current_organization_id)
                                .select('id, call_sid');
                            
                            updateResult = { data, error };
                            
                            if (!error && data && data.length > 0) {
                                console.log(`[IntentAnalysis] ✅ Successfully stored intent via Twilio SID on attempt ${attempt}`);
                                break;
                            }
                        }
                        
                        // Fallback lookup: Search by Ultravox call ID
                        if (!updateResult?.data || updateResult.data.length === 0) {
                            const { data, error } = await supabaseServiceRole
                                .from('calls')
                                .update({ 
                                    intent_identified: intentResult.intent_identified,
                                    intent_confidence: intentResult.intent_confidence
                                })
                                .eq('ultravox_call_id', callId)
                                .eq('organization_id', current_organization_id)
                                .select('id, ultravox_call_id');
                            
                            updateResult = { data, error };
                            
                            if (!error && data && data.length > 0) {
                                console.log(`[IntentAnalysis] ✅ Successfully stored intent via Ultravox ID on attempt ${attempt}`);
                                break;
                            }
                        }
                        
                        // If we reach here, no record was found
                        if (attempt < maxRetries) {
                            console.log(`[IntentAnalysis] Call record not found on attempt ${attempt}/${maxRetries}, retrying in ${retryDelay}ms...`);
                            await new Promise(resolve => setTimeout(resolve, retryDelay));
                        } else {
                            console.warn(`[IntentAnalysis] ⚠️ Could not find call record after ${maxRetries} attempts for call ${callId}`);
                        }
                        
                    } catch (storageError) {
                        console.error(`[IntentAnalysis] ❌ Error storing intent on attempt ${attempt}:`, storageError.message);
                        
                        if (attempt === maxRetries) {
                            throw storageError;
                        }
                        
                        await new Promise(resolve => setTimeout(resolve, retryDelay));
                    }
                }
                
            } catch (finalError) {
                console.error(`[IntentAnalysis] 💥 Critical error analyzing intent for call ${callId}:`, {
                    error: finalError.message,
                    stack: finalError.stack,
                    callId,
                    twilioCallSid: details.metadata?.twilio_call_sid
                });
            }
        });

        // 3. Analyze transcript
        // Ensure organization_id is determined before this step.
        // Use the organization_id we extracted from webhook metadata, not from middleware
        const current_organization_id = organization_id; // Use the organization_id extracted from webhook payload
        if (!current_organization_id) {
            // This means we couldn't extract organization_id from the webhook payload
            logError('ULTRAVOX_CALL_ENDED_WEBHOOK', `Organization ID missing from webhook metadata for callId ${callId}. Cannot proceed with analysis or deal creation.`);
            return res.sendStatus(200); // Acknowledge webhook, but cannot process further.
        }

        // Enhanced Meta-AI analysis with campaign-specific prompts
        const analysis = await analyzeTranscriptWithAI(
            current_organization_id, 
            transcript, 
            details.metadata?.agent_id, 
            details.metadata?.prompt_version_id, 
            callId
        );
        
        console.log(`[Meta-AI] Call analysis results for Org ${current_organization_id}, UVox Call ${callId}:`, {
            callId,
            potentialDeal: analysis.potentialDeal,
            confidence: analysis.confidence,
            reasoning: analysis.reasoning,
            dealValue: analysis.dealValue,
            urgency: analysis.urgency,
            timestamp: new Date().toISOString()
        });

        // 4. Check if it's a potential deal based on AI analysis
        if (analysis.potentialDeal && analysis.confidence >= 50) { // Reverted condition
            // 5. Extract data for saving
            const callDateTime = details.created || new Date().toISOString();
            // Extract lead info from metadata (adjust keys if necessary)
            const leadName = details.metadata?.full_name || details.metadata?.lead_name || details.metadata?.fullName || '';
            const callLengthSeconds = calculateDuration(details.created, details.ended);
            
            // CRITICAL FIX: ALWAYS prefer database lookup for phone number over metadata
            // Metadata often contains the DID (number we called FROM) instead of lead's phone (number we called TO)
            // USE RETRY LOGIC: The webhook may fire before the call record is written, so retry with backoff
            let phoneNumber = '';
            
            try {
                // PRIMARY SOURCE: Get lead's phone number from calls table using ultravox_call_id
                // ALWAYS use to_number (lead's actual phone) NOT phone_number (DID that called FROM)
                // RETRY MECHANISM: Wait for call record to be written (race condition fix)
                let callRecord = null;
                const maxRetries = 3;
                const retryDelayMs = 500;
                
                for (let attempt = 1; attempt <= maxRetries; attempt++) {
                    console.log(`[PhoneLookup] Attempt ${attempt}/${maxRetries} to find call record for ultravox_call_id: ${callId}`);
                    
                    // Use service role to bypass RLS and ensure we can read the record
                    const { data, error } = await supabaseServiceRole
                        .from('calls')
                        .select('to_number, lead_id, from_number')
                        .eq('ultravox_call_id', callId)
                        .eq('organization_id', current_organization_id)
                        .maybeSingle();
                    
                    if (data) {
                        // Preserve call record even if to_number is absent (we might have lead_id for fallback)
                        callRecord = data;
                        
                        if (data.to_number) {
                            console.log(`✅ Found call record with to_number on attempt ${attempt}:`, {
                                to_number: data.to_number,
                                from_number: data.from_number,
                                callId
                            });
                            break;
                        } else if (data.lead_id) {
                            console.log(`⚠️ Found call record with lead_id but no to_number on attempt ${attempt}, will try leads table fallback`);
                            break;
                        } else {
                            console.warn(`⚠️ Attempt ${attempt}: Found call record but no to_number or lead_id`);
                        }
                    } else if (error) {
                        console.warn(`⚠️ Attempt ${attempt} query error:`, error.message);
                    } else {
                        console.warn(`⚠️ Attempt ${attempt}: Call record not found yet, retrying in ${retryDelayMs}ms...`);
                    }
                    
                    // Wait before next retry (unless this is the last attempt)
                    if (attempt < maxRetries) {
                        await new Promise(resolve => setTimeout(resolve, retryDelayMs));
                    }
                }
                
                if (callRecord?.to_number) {
                    phoneNumber = callRecord.to_number;
                    console.log('✅ Retrieved lead phone number from calls.to_number:', phoneNumber);
                } else if (callRecord?.lead_id) {
                    // SECONDARY SOURCE: Try to get phone number from leads table
                    const { data: leadRecord, error: leadError } = await supabaseServiceRole
                        .from('leads')
                        .select('phone_number')
                        .eq('id', callRecord.lead_id)
                        .maybeSingle();
                    
                    if (leadRecord?.phone_number) {
                        phoneNumber = leadRecord.phone_number;
                        console.log('✅ Retrieved lead phone number from leads table:', phoneNumber);
                    }
                } else {
                    console.error(`❌ Failed to find call record after ${maxRetries} attempts for ultravox_call_id: ${callId}`);
                }
            } catch (lookupError) {
                console.error('❌ Phone number database lookup failed:', lookupError);
            }
            
            // FINAL FALLBACK: If no phone number found in database, use metadata as last resort
            if (!phoneNumber || phoneNumber.trim() === '') {
                phoneNumber = details.metadata?.phoneNumber || '';
                if (phoneNumber) {
                    console.warn('⚠️ Using phone number from metadata as last resort (may be DID):', {
                        phoneNumber,
                        callId,
                        organization_id: current_organization_id
                    });
                }
            }

            // Validate phone number after all fallback attempts
            if (!phoneNumber || phoneNumber.trim() === '') {
                console.error('❌ CRITICAL: Could not find phone number in metadata or database for potential deal:', {
                    callId,
                    organization_id: current_organization_id,
                    metadata: details.metadata,
                    timestamp: new Date().toISOString()
                });
                return res.sendStatus(200); // Acknowledge webhook, log error
            }

            // 6. Check for existing potential_deals record with same ultravox_call_id before inserting
            const { data: existingDeal, error: checkError } = await supabase
                .from('potential_deals')
                .select('id')
                .eq('ultravox_call_id', callId)
                .maybeSingle();

            if (existingDeal) {
                // Already exists, skip insert
                return res.sendStatus(200);
            }

            // Get campaign info if available
            let campaignId = null;
            let campaignName = null;
            if (details.metadata?.campaign_id) {
                campaignId = details.metadata.campaign_id;
                const { data: campaign } = await supabase
                    .from('campaigns')
                    .select('name')
                    .eq('id', campaignId)
                    .maybeSingle();
                campaignName = campaign?.name;
            }

            // Insert into potential_deals table with enhanced Meta-AI fields
            const { data: insertData, error: insertError } = await supabase.from('potential_deals').insert([{
                call_datetime: callDateTime,
                lead_name: leadName || null,
                phone_number: phoneNumber,
                call_length_seconds: callLengthSeconds,
                transcript: transcript,
                ai_confidence: analysis.confidence,
                contacted: false,
                interested: null,
                ultravox_call_id: callId,
                organization_id: current_organization_id,
                
                // Enhanced Meta-AI fields
                deal_value: analysis.dealValue || 'medium',
                urgency: analysis.urgency || 'none',
                pain_points: analysis.painPoints || [],
                next_steps: analysis.nextSteps || [],
                custom_fields: analysis.customFields || {},
                meta_ai_used: !!details.metadata?.agent_id, // True if campaign-specific prompt was used
                
                // Deal management fields
                deal_stage: 'new',
                notes: analysis.reasoning || '',
                
                // Campaign reference
                campaign_id: campaignId,
                campaign_name: campaignName,
                
                // Legacy/metadata fields
                twilio_call_sid: details.metadata?.twilio_call_sid,
                assigned_agent_id: details.metadata?.agent_id,
                raw_analysis_data: analysis,
                raw_metadata: details.metadata,
                status: 'open',
                source: 'ultravox_call_ended_webhook'
            }]).select().single();

            if (insertError) {
                console.error('Error saving potential deal from webhook:', {
                    error: insertError.message,
                    callId,
                    timestamp: new Date().toISOString()
                });
            } else {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log('Potential deal saved successfully from webhook:', {
                        callId,
                        confidence: analysis.confidence,
                        timestamp: new Date().toISOString()
                    });
                }

                // Send email notification if organization has deal_notification_email configured
                setImmediate(async () => {
                    try {
                        const { data: orgSettings } = await supabase
                            .from('organizations')
                            .select('deal_notification_email, name')
                            .eq('id', current_organization_id)
                            .single();

                        if (orgSettings?.deal_notification_email) {
                            const result = await notificationService.sendPotentialDealNotification({
                                organizationId: current_organization_id,
                                to: orgSettings.deal_notification_email,
                                deal: {
                                    ...insertData,
                                    organization_name: orgSettings.name
                                }
                            });

                            if (result.success) {
                                console.log('[PotentialDeal] Email notification sent to:', orgSettings.deal_notification_email);
                            } else {
                                console.warn('[PotentialDeal] Email notification failed:', result.error || result.reason);
                            }
                        }
                        
                        // Send SMS notification for potential deal detection
                        try {
                            const { smsDeliveryService } = await import('./src/domains/notifications/services/SMSDeliveryService.js');
                            await smsDeliveryService.notifyPotentialDeal({
                                dealData: {
                                    leadName: insertData.lead_name,
                                    leadPhone: insertData.phone_number,
                                    confidence: insertData.ai_confidence,
                                    requestedCallback: analysis.requestedCallback || false,
                                    requestedText: analysis.requestedText || false,
                                    requestedEmail: analysis.requestedEmail || false
                                },
                                organizationId: current_organization_id
                            });
                            console.log('[PotentialDeal] SMS notification sent for deal');
                        } catch (smsError) {
                            console.warn('[PotentialDeal] SMS notification failed:', smsError.message);
                        }
                    } catch (emailError) {
                        console.error('[PotentialDeal] Error sending email notification:', emailError.message);
                    }
                });
            }
        }

        // 3.5. Process call recording automatically (async, don't block webhook)
        setImmediate(async () => {
            try {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`[CallRecording] Processing recording for Ultravox call ${callId}, org ${current_organization_id}`);
                }
                
                const recordingResult = await callRecordingService.processCallRecording(callId, current_organization_id);
                
                if (recordingResult && recordingResult.success) {
                    if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                        console.log(`[CallRecording] ✅ Successfully processed recording for call ${callId}: ${recordingResult.recordingUrl}`);
                    }
                } else {
                    console.error(`[CallRecording] ❌ Failed to process recording for call ${callId}:`, recordingResult?.error || 'Unknown error');
                }
            } catch (recordingError) {
                console.error(`[CallRecording] 💥 Critical error processing recording for call ${callId}:`, {
                    error: recordingError.message,
                    stack: recordingError.stack,
                    callId,
                    organizationId: current_organization_id
                });
            }
        });

        // 3.6. Evaluate KPI achievement for campaign calls (async, non-blocking)
        setImmediate(async () => {
            try {
                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                    console.log(`[KPI Tracking] Evaluating KPI achievement for call ${callId}, org ${current_organization_id}`);
                }
                
                const maxRetries = 3;
                const retryDelay = 2000;
                
                for (let attempt = 1; attempt <= maxRetries; attempt++) {
                    try {
                        let callRecord = null;
                        
                        if (details.metadata?.twilio_call_sid) {
                            const { data } = await supabaseServiceRole
                                .from('calls')
                                .select('id, campaign_id, call_connected')
                                .eq('call_sid', details.metadata.twilio_call_sid)
                                .eq('organization_id', current_organization_id)
                                .single();
                            
                            callRecord = data;
                        }
                        
                        if (!callRecord) {
                            const { data } = await supabaseServiceRole
                                .from('calls')
                                .select('id, campaign_id, call_connected')
                                .eq('ultravox_call_id', callId)
                                .eq('organization_id', current_organization_id)
                                .single();
                            
                            callRecord = data;
                        }
                        
                        if (callRecord && callRecord.campaign_id) {
                            const { KpiTrackingService } = await import('./src/domains/campaigns/services/KpiTrackingService.js');
                            const result = await KpiTrackingService.evaluateKpiAchievement(callRecord.id, current_organization_id);
                            
                            if (result.success) {
                                if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                    console.log(`[KPI Tracking] ✅ KPI evaluation complete for call ${callId}: ${result.kpiAchieved ? 'ACHIEVED' : 'NOT ACHIEVED'} - ${result.reason}`);
                                }
                            } else {
                                console.error(`[KPI Tracking] ❌ KPI evaluation failed for call ${callId}:`, result.error);
                            }
                            break;
                        } else if (callRecord && !callRecord.campaign_id) {
                            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                console.log(`[KPI Tracking] Call ${callId} is not a campaign call - skipping KPI evaluation`);
                            }
                            break;
                        }
                        
                        if (attempt < maxRetries) {
                            if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
                                console.log(`[KPI Tracking] Call record not found on attempt ${attempt}/${maxRetries}, retrying in ${retryDelay}ms...`);
                            }
                            await new Promise(resolve => setTimeout(resolve, retryDelay));
                        } else {
                            console.warn(`[KPI Tracking] ⚠️ Could not find call record after ${maxRetries} attempts for call ${callId}`);
                        }
                        
                    } catch (kpiError) {
                        console.error(`[KPI Tracking] Error on attempt ${attempt}:`, kpiError.message);
                        if (attempt === maxRetries) {
                            throw kpiError;
                        }
                        await new Promise(resolve => setTimeout(resolve, retryDelay));
                    }
                }
                
            } catch (finalError) {
                console.error(`[KPI Tracking] 💥 Critical error evaluating KPI for call ${callId}:`, {
                    error: finalError.message,
                    stack: finalError.stack,
                    callId,
                    organizationId: current_organization_id
                });
            }
        });

        // Notify UnifiedConcurrencyManager that an Ultravox call succeeded (webhook means success)
        await unifiedConcurrencyManager.onUltravoxSuccess(organization_id);
        
        res.sendStatus(200); // Acknowledge webhook receipt

    } catch (error) {
        console.error('Error processing Ultravox call.ended webhook:', {
            error: error.message,
            stack: error.stack,
            callId: req.body?.callId,
            timestamp: new Date().toISOString()
        });
        res.status(500).send('Internal Server Error'); // Send 500 on error
    } finally {
        if (!DISABLE_WEBHOOK_DEBUG_LOGS) {
            console.log('=== Ultravox Call Ended Webhook Complete ===\n');
        }
    }
});

// Ultravox Concurrency Status Endpoint
app.get('/api/v1/ultravox/concurrency-status', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization_id;
        const stats = await unifiedConcurrencyManager.getStatistics();
        
        res.json({
            success: true,
            data: stats,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('Error getting Ultravox concurrency status:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get Ultravox concurrency status',
            message: error.message
        });
    }
});

// Create HTTP server
const server = createServer(app);

// Create Socket.IO server for chat with /api/v1 prefix
const io = new SocketIOServer(server, {
    cors: {
        origin: process.env.FRONTEND_URL || "*",
        methods: ["GET", "POST"],
        credentials: true
    },
    path: '/api/v1/socket.io/'
});

// Attach io to app and make it global so routes can access it
app.io = io;
global.io = io;

// Initialize Campaign Monitor Socket
import { initializeCampaignMonitorSocket } from './src/domains/telephony/services/campaign-monitor-socket.js';
initializeCampaignMonitorSocket(io);
console.log('[Server] Campaign Monitor Socket.io initialized');

// Initialize Provisioning Job Manager with Socket.IO
import provisioningJobManager from './src/domains/telephony/services/ProvisioningJobManager.js';
provisioningJobManager.setSocketIO(io);
console.log('[Server] Provisioning Job Manager Socket.io initialized');

// Initialize Texting Socket Service for real-time SMS updates
TextingSocketService.initialize(io);
console.log('[Server] Texting Socket Service initialized');

// Socket.IO authentication middleware
io.use(async (socket, next) => {
    try {
        // Extract token from auth object or handshake
        let token = socket.handshake.auth?.token || socket.handshake.query?.token;
        
        console.log('[Socket.IO Auth] Token extraction:', {
            hasAuthToken: !!socket.handshake.auth?.token,
            hasQueryToken: !!socket.handshake.query?.token,
            tokenPreview: token ? `${token.substring(0, 20)}...` : 'none'
        });
        
        if (!token) {
            // Allow anonymous connections for lead generation
            socket.user = { id: null, isAnonymous: true };
            console.log('[Socket.IO Auth] No token provided, allowing anonymous connection');
            return next();
        }

        // Strip 'Bearer ' prefix if present - frontend may send token with prefix
        if (token.startsWith('Bearer ')) {
            token = token.slice(7);
            console.log('[Socket.IO Auth] Stripped Bearer prefix from token');
        }

        // Verify Supabase JWT token using Supabase auth
        const { data: { user: authUser }, error: authError } = await supabase.auth.getUser(token);
        
        if (authError || !authUser) {
            console.error('[Socket.IO Auth] Supabase auth verification failed:', {
                error: authError,
                errorMessage: authError?.message,
                errorCode: authError?.code
            });
            // Allow anonymous connections even with invalid tokens
            socket.user = { id: null, isAnonymous: true };
            console.log('[Socket.IO Auth] Token verification failed, downgrading to anonymous');
            return next();
        }

        try {
            // Get user details from database (users table doesn't have organization_id)
            const { data: user, error: userError } = await supabase
                .from('users')
                .select('id, email, full_name, system_role')
                .eq('id', authUser.id)
                .single();

            if (userError || !user) {
                // User table lookup failed, but Supabase auth succeeded
                // Use authUser data as fallback - user is still authenticated
                console.warn('[Socket.IO Auth] User lookup from users table failed, using Supabase auth data:', {
                    userId: authUser.id,
                    email: authUser.email,
                    errorCode: userError?.code
                });
                socket.user = {
                    id: authUser.id,
                    email: authUser.email,
                    full_name: authUser.user_metadata?.full_name || null,
                    system_role: null, // Will need to check membership in join-organization handler
                    permissions: [],
                    isAnonymous: false
                };
                console.log(`[Socket.IO Auth] User ${authUser.id} authenticated via Supabase auth (users table fallback)`);
                return next();
            }

            // Master admins get all permissions
            user.permissions = ['all'];
            socket.user = user;
            socket.user.isAnonymous = false;
            console.log(`[Socket.IO Auth] User ${user.id} authenticated successfully:`, { 
                email: user.email, 
                system_role: user.system_role 
            });
            next();
        } catch (dbError) {
            console.error('[Socket.IO Auth] Database error during auth:', dbError);
            // Use authUser data as fallback if database errors occur
            socket.user = {
                id: authUser.id,
                email: authUser.email,
                full_name: authUser.user_metadata?.full_name || null,
                system_role: null,
                permissions: [],
                isAnonymous: false
            };
            console.log(`[Socket.IO Auth] User ${authUser.id} authenticated via Supabase auth (database error fallback)`);
            next();
        }
    } catch (error) {
        console.error('[Socket.IO] Authentication error:', error);
        // Allow anonymous connections if auth fails
        socket.user = { id: null, isAnonymous: true };
        next();
    }
});

// Handle Socket.IO connections
io.on('connection', (socket) => {
    console.log('[Socket.IO] Client connected:', {
        id: socket.id,
        user: socket.user?.id || 'anonymous',
        isAnonymous: socket.user?.isAnonymous || false
    });

    // Handle the Socket.IO connection with user context
    chatWebSocketHandler.handleConnection(socket, socket.user);

    // Join user-specific room for notifications (if authenticated)
    if (socket.user && socket.user.id && !socket.user.isAnonymous) {
        socket.join(`user:${socket.user.id}`);
        console.log(`[Socket.IO] User ${socket.user.id} joined personal notification room`);
    }

    // Handle campaign room joins for messaging
    socket.on('join-campaign', (campaignId) => {
        if (socket.user && socket.user.id && !socket.user.isAnonymous) {
            socket.join(`campaign:${campaignId}`);
            console.log(`[Socket.IO] User ${socket.user.id} joined campaign room: ${campaignId}`);
        }
    });

    // Handle campaign room leaves
    socket.on('leave-campaign', (campaignId) => {
        socket.leave(`campaign:${campaignId}`);
        console.log(`[Socket.IO] User ${socket.user?.id || 'anonymous'} left campaign room: ${campaignId}`);
    });

    // Handle organization room joins for active calls updates
    socket.on('join-organization', async ({ organizationId }) => {
        if (!socket.user || socket.user.isAnonymous) {
            console.warn(`[Socket.IO] Anonymous user attempted to join organization room: ${organizationId}`);
            socket.emit('organization:join-error', { error: 'Authentication required' });
            return;
        }

        try {
            const isMasterAdmin = socket.user.system_role === 'master_admin';

            // For now, only allow master admins to join organization rooms
            // TODO: Add proper organization membership check for non-master-admin users
            if (!isMasterAdmin) {
                // Query user's organization membership from user_roles table
                const { data: userRole, error: roleError } = await supabase
                    .from('user_roles')
                    .select('organization_id')
                    .eq('user_id', socket.user.id)
                    .eq('organization_id', organizationId)
                    .maybeSingle();

                if (roleError || !userRole) {
                    console.warn(`[Socket.IO] User ${socket.user.id} attempted to join org ${organizationId} without permission`);
                    socket.emit('organization:join-error', { error: 'Unauthorized: Not a member of this organization' });
                    return;
                }
            }

            socket.join(`org:${organizationId}`);
            console.log(`[Socket.IO] User ${socket.user.id} (${isMasterAdmin ? 'master_admin' : 'user'}) joined organization room: ${organizationId}`);
            socket.emit('organization:joined', { organizationId, success: true });
        } catch (error) {
            console.error(`[Socket.IO] Error joining organization room:`, error);
            socket.emit('organization:join-error', { error: 'Failed to join organization room' });
        }
    });

    // Handle organization room leaves
    socket.on('leave-organization', ({ organizationId }) => {
        socket.leave(`org:${organizationId}`);
        console.log(`[Socket.IO] User ${socket.user?.id || 'anonymous'} left organization room: ${organizationId}`);
    });

    // Handle master admin live campaign monitor room join
    socket.on('join-master-admin-monitor', async () => {
        if (socket.user && socket.user.id && !socket.user.isAnonymous) {
            // Check if user is master admin
            const { data: user } = await supabase
                .from('users')
                .select('system_role')
                .eq('id', socket.user.id)
                .single();
            
            if (user && user.system_role === 'master_admin') {
                socket.join('master-admin:live-monitor');
                console.log(`[Socket.IO] Master admin ${socket.user.id} joined live campaign monitor room`);
                socket.emit('master-admin:monitor-joined', { success: true });
            } else {
                console.warn(`[Socket.IO] Non-master-admin user ${socket.user.id} attempted to join monitor room`);
                socket.emit('master-admin:monitor-error', { error: 'Unauthorized: Master admin access required' });
            }
        }
    });

    // Handle master admin live campaign monitor room leave
    socket.on('leave-master-admin-monitor', () => {
        socket.leave('master-admin:live-monitor');
        console.log(`[Socket.IO] User ${socket.user?.id || 'anonymous'} left live campaign monitor room`);
    });

    socket.on('disconnect', (reason) => {
        console.log('[Socket.IO] Client disconnected:', {
            id: socket.id,
            user: socket.user?.id || 'anonymous',
            reason
        });
    });
});

console.log('[Server] Socket.IO server initialized for chat');

// Initialize Support Chat Socket Handler
initializeSupportSocket(io);
console.log('[Server] Support chat socket handler initialized');

// Initialize Staff Notification Socket
initializeStaffNotificationSocket(io);
staffNotificationService.setSocketIO(io);
console.log('[Server] Staff notification socket handler initialized');

// Start AI Fallback Monitoring for Support Chat
startAIFallbackMonitoring();
console.log('[Server] AI fallback monitoring started');

console.log('[IndexJS] About to define startServer function...'); // New Log 1
// Define an async function to handle startup
async function startServer() {
  console.log('<<<<<<<<<< ENTERING startServer() - EXECUTING FILE CHECK >>>>>>>>>>'); // NEW VERY VISIBLE LOG
  console.log('[IndexJS] startServer function invoked.'); // New Log 2
  try {
    console.log('<<<<<<<<<< INSIDE startServer(), STARTING SERVER IMMEDIATELY >>>>>>>>>>'); // NEW VERY VISIBLE LOG
    
    // Start the server FIRST - health checks must pass immediately
    console.log(`[ServerSetup] Attempting to start server on port ${PORT}...`);
    server.listen(PORT, '0.0.0.0', () => {
        console.log(`[Server] lojiq Backend Server listening on 0.0.0.0:${PORT}`);
        console.log(`[Server] Server is ready to accept connections`);
        
        // Defer heavy initialization to run after server is listening
        // This ensures health checks pass immediately while services initialize in background
        setImmediate(async () => {
            console.log('[Server] Starting background service initialization...');
            
            // Clean up orphaned calls from previous server sessions
            try {
                console.log('[Startup] Cleaning up orphaned calls from previous sessions...');
                await cleanupOrphanedCalls();
                console.log('[Startup] Orphaned call cleanup completed.');
            } catch (cleanupError) {
                console.error('[Startup] Warning: Orphaned call cleanup failed:', cleanupError.message);
            }
            
            // Start periodic cleanup to handle orphaned calls during runtime
            try {
                console.log('[Startup] Starting periodic orphaned call cleanup...');
                startPeriodicCleanup();
            } catch (periodicError) {
                console.error('[Startup] Warning: Periodic cleanup failed to start:', periodicError.message);
            }
            
            // Initialize Autodialer
            try {
                console.log('[Startup] Initializing Autodialer...');
                await autodialer.initialize();
                console.log('[Startup] Autodialer initialized.');
            } catch (autodialerError) {
                console.error('[Startup] Warning: Autodialer initialization failed:', autodialerError.message);
            }
            
            // Auto-start autodialer for organizations with active campaigns
            try {
                console.log('[Startup] Checking for organizations with active campaigns...');
                const { data: activeCampaigns, error: campaignError } = await supabase
                    .from('campaigns')
                    .select('organization_id')
                    .eq('status', 'active');
                
                if (campaignError) {
                    console.error('[Startup] Error fetching active campaigns:', campaignError);
                } else if (activeCampaigns && activeCampaigns.length > 0) {
                    console.log(`[Startup] Found ${activeCampaigns.length} active campaigns. Starting autodialer for organizations...`);
                    
                    // Get unique organization IDs
                    const uniqueOrgIds = [...new Set(activeCampaigns.map(c => c.organization_id))];
                    
                    for (const orgId of uniqueOrgIds) {
                        try {
                            console.log(`[Startup] Starting autodialer for organization: ${orgId}`);
                            const started = await autodialer.start(orgId);
                            if (started) {
                                console.log(`[Startup] ✅ Autodialer started for organization: ${orgId}`);
                            } else {
                                console.log(`[Startup] ⚠️ Autodialer was already running for organization: ${orgId}`);
                            }
                        } catch (startError) {
                            console.error(`[Startup] ❌ Failed to start autodialer for organization ${orgId}:`, startError);
                        }
                    }
                } else {
                    console.log('[Startup] No active campaigns found. Autodialer will remain idle.');
                }
            } catch (error) {
                console.error('[Startup] Error during autodialer auto-start:', error);
            }
            
            // Initialize environment safety checks (non-blocking)
            try {
                await initializeEnvironmentSafety();
            } catch (envError) {
                console.error('[Server] Warning: Environment safety initialization failed:', envError.message);
            }
            
            console.log('[Server] Twilio credentials status:', {
                accountSid: TWILIO_MASTER_ACCOUNT_SID ? 'Present' : 'Missing',
                authToken: TWILIO_MASTER_AUTH_TOKEN ? 'Present' : 'Missing',
                apiKey: TWILIO_MASTER_API_KEY ? 'Present' : 'Missing',
                apiSecret: TWILIO_MASTER_API_SECRET ? 'Present' : 'Missing',
                twimlAppSid: TWILIO_TWIML_APP_SID ? 'Present' : 'Missing',
                maxConcurrentCalls: MAX_CONCURRENT_CALLS
            });

            // Initialize and start BackgroundJobScheduler (non-blocking worker queue for Twilio sync, billing, etc.)
            try {
                console.log('[Server] Starting BackgroundJobScheduler (non-blocking worker queue)...');
                await backgroundJobScheduler.start();
                global.backgroundJobScheduler = backgroundJobScheduler;
                console.log('[Server] ✅ BackgroundJobScheduler started successfully');
                
                // Set up health monitoring
                backgroundJobScheduler.on('unhealthy', (health) => {
                    console.error('[Server] ⚠️  BackgroundJobScheduler health degraded:', health.status);
                });
            } catch (schedulerError) {
                console.error('[Server] Warning: BackgroundJobScheduler failed to start:', schedulerError.message);
                // Fallback to old TwilioSyncService if new scheduler fails
                console.log('[Server] Falling back to legacy TwilioSyncService...');
                try {
                    const twilioSyncService = new TwilioSyncService();
                    twilioSyncService.start();
                    global.twilioSyncService = twilioSyncService;
                } catch (fallbackError) {
                    console.error('[Server] Warning: Legacy TwilioSyncService also failed:', fallbackError.message);
                }
            }

            // DEVELOPMENT MODE SAFETY: Check environment before starting potentially harmful services
            const appEnvironment = process.env.APP_ENVIRONMENT || 'development';
            const isDevelopmentMode = appEnvironment === 'development';
            
            if (isDevelopmentMode) {
                console.log('');
                console.log('╔══════════════════════════════════════════════════════════════════╗');
                console.log('║  🛡️  DEVELOPMENT MODE - OUTBOUND SERVICES DISABLED               ║');
                console.log('║                                                                  ║');
                console.log('║  The following background services are DISABLED:                 ║');
                console.log('║  • AI Scheduler Processor (no scheduled calls)                   ║');
                console.log('║  • Campaign Auto-Launch Service (no auto-starting campaigns)     ║');
                console.log('║  • Drip Campaign Scheduler (no SMS drip campaigns)               ║');
                console.log('║  • SMS Inactivity Monitor (no inactivity-triggered SMS)          ║');
                console.log('║                                                                  ║');
                console.log('║  ENABLED services (safe for dev):                                ║');
                console.log('║  • BackgroundJobScheduler (non-blocking worker queue)            ║');
                console.log('║  • DID Daily Reset Service (counter resets)                      ║');
                console.log('║  • Billing Monitor Service (monitoring only)                     ║');
                console.log('║  • Salesforce Retry Processor (data sync only)                   ║');
                console.log('║                                                                  ║');
                console.log('║  To enable all services, set APP_ENVIRONMENT=production          ║');
                console.log('╚══════════════════════════════════════════════════════════════════╝');
                console.log('');
            }
            
            // AI Scheduler Processor - DISABLED in development (triggers scheduled outbound calls)
            if (!isDevelopmentMode) {
                try {
                    initializeSchedulerProcessor();
                    console.log('[Server] ✅ AI Scheduler Processor started successfully');
                } catch (schedulerError) {
                    console.error('[Server] Warning: AI Scheduler Processor failed to start:', schedulerError.message);
                }
            } else {
                console.log('[Server] ⏸️  AI Scheduler Processor SKIPPED (development mode)');
            }

            // Initialize and start the DID Daily Reset Service (SAFE - just resets counters)
            try {
                const didResetService = new DIDDailyResetService();
                didResetService.start();
                console.log('[Server] ✅ DID Daily Reset Service started successfully');
                global.didResetService = didResetService;
            } catch (resetError) {
                console.error('[Server] Warning: DID Daily Reset Service failed to start:', resetError.message);
            }

            // Campaign Auto-Launch Service - DISABLED in development (auto-starts campaigns)
            if (!isDevelopmentMode) {
                try {
                    initializeCampaignAutoLaunch();
                    console.log('[Server] ✅ Campaign Auto-Launch Service started successfully');
                } catch (autoLaunchError) {
                    console.error('[Server] Warning: Campaign Auto-Launch Service failed to start:', autoLaunchError.message);
                }
            } else {
                console.log('[Server] ⏸️  Campaign Auto-Launch Service SKIPPED (development mode)');
            }

            // Billing Monitor Service (SAFE - monitoring only, no outbound actions)
            try {
                await billingMonitor.start();
                console.log('[Server] ✅ Billing Monitor Service started successfully (checks every 5 minutes)');
                global.billingMonitor = billingMonitor;
            } catch (billingMonitorError) {
                console.error('[Server] Warning: Billing Monitor Service failed to start:', billingMonitorError.message);
            }

            // Salesforce Retry Processor (SAFE - data sync only, no outbound calls/SMS)
            try {
                await salesforceRetryProcessor.start();
                console.log('[Server] ✅ Salesforce Retry Processor started successfully (checks every 5 minutes)');
                global.salesforceRetryProcessor = salesforceRetryProcessor;
            } catch (salesforceError) {
                console.error('[Server] Warning: Salesforce Retry Processor failed to start:', salesforceError.message);
            }

            // Drip Campaign Scheduler - DISABLED in development (sends SMS drip campaigns)
            if (!isDevelopmentMode) {
                try {
                    DripCampaignSchedulerService.start();
                    console.log('[Server] ✅ Drip Campaign Scheduler started successfully (polls every 60 seconds)');
                    global.dripCampaignScheduler = DripCampaignSchedulerService;
                } catch (dripError) {
                    console.error('[Server] Warning: Drip Campaign Scheduler failed to start:', dripError.message);
                }
            } else {
                console.log('[Server] ⏸️  Drip Campaign Scheduler SKIPPED (development mode)');
            }

            // Message Queue Worker - DISABLED in development (sends queued SMS)
            if (!isDevelopmentMode) {
                try {
                    MessageQueueWorkerService.start();
                    console.log('[Server] ✅ Message Queue Worker started successfully (polls every 30 seconds)');
                    global.messageQueueWorker = MessageQueueWorkerService;
                } catch (queueWorkerError) {
                    console.error('[Server] Warning: Message Queue Worker failed to start:', queueWorkerError.message);
                }
            } else {
                console.log('[Server] ⏸️  Message Queue Worker SKIPPED (development mode)');
            }

            // SMS Inactivity Monitor - DISABLED in development (triggers outbound SMS)
            if (!isDevelopmentMode) {
                try {
                    SMSInactivityMonitor.start();
                    console.log('[Server] ✅ SMS Inactivity Monitor started successfully (checks every 60 seconds for 5min inactivity)');
                    global.smsInactivityMonitor = SMSInactivityMonitor;
                } catch (smsMonitorError) {
                    console.error('[Server] Warning: SMS Inactivity Monitor failed to start:', smsMonitorError.message);
                }
            } else {
                console.log('[Server] ⏸️  SMS Inactivity Monitor SKIPPED (development mode)');
            }

            // Warm Transfer Stuck Monitor - Enabled in all environments (safety cleanup only)
            try {
                warmTransferOrchestrator.startStuckTransferMonitor(60000); // Check every 60 seconds
                console.log('[Server] ✅ Warm Transfer Stuck Monitor started successfully (checks every 60 seconds for 5min stuck transfers)');
            } catch (warmTransferMonitorError) {
                console.error('[Server] Warning: Warm Transfer Stuck Monitor failed to start:', warmTransferMonitorError.message);
            }
            
            console.log('[Server] Background service initialization complete');
        });
    });

    server.on('error', (error) => {
      console.error(`[ServerEvent] Server error: ${error.message}`);
      if (error.code === 'EADDRINUSE') {
        console.error(`[ServerEvent] Port ${PORT} is already in use.`);
      }
      process.exit(1); // Exit if server can't start
    });

  } catch (error) {
    console.error('[Startup] CRITICAL ERROR during application startup:', error);
    process.exit(1);
  }
}

// Call the async startup function
console.log('[IndexJS] About to call startServer()...'); // New Log 3
startServer();
console.log('[IndexJS] Called startServer(). Script execution continues...'); // New Log 4

export {
    TWILIO_MASTER_ACCOUNT_SID,
    TWILIO_MASTER_AUTH_TOKEN,
    TWILIO_MASTER_API_KEY,
    TWILIO_MASTER_API_SECRET,
    TWILIO_TWIML_APP_SID,
    TWILIO_PHONE_NUMBER,
    createMasterTwilioClient,
    logInfo, // Will be imported from logger.js
    logDebug, // Will be imported from logger.js
    logImportant as logError, // Will be imported from logger.js
    logImportant as logWarn // Will be imported from logger.js
};

// Logging functions have been moved to logger.js


