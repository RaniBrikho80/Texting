// calendar-integration-routes.js
// API endpoints for Calendar Platform Integration System
// Enhances existing AI Scheduler with Google Calendar, Outlook, and Calendly support
// Endpoints: /api/v1/calendar-integration

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requirePermission } from '../../../shared/middleware/rbac.js';
import CalendarIntegrationService from '../services/CalendarIntegrationService.js';
import GoogleCalendarService from '../services/calendar-platforms/GoogleCalendarService.js';
import MicrosoftGraphCalendarService from '../services/calendar-platforms/MicrosoftGraphCalendarService.js';
import CalendlyService from '../services/calendar-platforms/CalendlyService.js';

const router = express.Router();

// Supabase setup
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// --- GET /api/v1/calendar-integration/status ---
// Get calendar integration status for organization
router.get('/status', authenticateToken, requirePermission('ai_scheduler:view'), async (req, res) => {
    try {
        const { organization_id } = req.query;
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        const status = await CalendarIntegrationService.getIntegrationStatus(organization_id);
        res.json(status);

    } catch (error) {
        console.error('Error getting integration status:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- POST /api/v1/calendar-integration/check-conflicts ---
// Check for scheduling conflicts before creating AI scheduler entry
router.post('/check-conflicts', authenticateToken, requirePermission('ai_scheduler:create'), async (req, res) => {
    try {
        const { organization_id, scheduled_utc, duration_minutes, lead_name } = req.body;
        
        if (!organization_id || !scheduled_utc) {
            return res.status(400).json({ error: 'organization_id and scheduled_utc are required' });
        }

        const validation = await CalendarIntegrationService.validateAIScheduleWithCalendar(
            organization_id, 
            scheduled_utc, 
            lead_name, 
            duration_minutes
        );

        res.json({
            valid: validation.valid,
            conflicts: validation.conflicts,
            suggestedTimes: validation.suggestedTimes,
            message: validation.message,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('Error checking conflicts:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- POST /api/v1/calendar-integration/sync-ai-call ---
// Sync an existing AI scheduled call to external calendars
router.post('/sync-ai-call', authenticateToken, requirePermission('ai_scheduler:update'), async (req, res) => {
    try {
        const { ai_scheduler_id, organization_id, target_platforms } = req.body;
        
        if (!ai_scheduler_id || !organization_id) {
            return res.status(400).json({ error: 'ai_scheduler_id and organization_id are required' });
        }

        // Get the AI scheduled call details
        const { data: aiCall, error: callError } = await supabase
            .from('ai_scheduler')
            .select('*')
            .eq('scheduler_id', ai_scheduler_id)
            .eq('organization_id', organization_id)
            .single();

        if (callError || !aiCall) {
            return res.status(404).json({ error: 'AI scheduled call not found' });
        }

        // Sync to external calendars
        const syncResult = await CalendarIntegrationService.syncAICallToExternalCalendars(
            aiCall, 
            target_platforms
        );

        res.json({
            success: syncResult.success,
            syncedPlatforms: syncResult.syncedPlatforms,
            results: syncResult.results,
            aiCallId: ai_scheduler_id
        });

    } catch (error) {
        console.error('Error syncing AI call:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- GET /api/v1/calendar-integration/platforms ---
// Get supported calendar platforms and their connection status
router.get('/platforms', authenticateToken, async (req, res) => {
    try {
        const { organization_id } = req.query;
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        const { data: integrations, error } = await supabase
            .from('calendar_integrations')
            .select('platform, display_name, email, sync_enabled, last_sync_at, created_at')
            .eq('organization_id', organization_id);

        if (error) {
            throw error;
        }

        const supportedPlatforms = [
            {
                platform: 'google',
                name: 'Google Calendar',
                description: 'Sync with Google Calendar for comprehensive scheduling',
                connected: integrations?.some(i => i.platform === 'google') || false,
                integration: integrations?.find(i => i.platform === 'google') || null
            },
            {
                platform: 'microsoft',
                name: 'Microsoft Outlook',
                description: 'Integrate with Outlook calendar and Office 365',
                connected: integrations?.some(i => i.platform === 'microsoft') || false,
                integration: integrations?.find(i => i.platform === 'microsoft') || null
            },
            {
                platform: 'calendly',
                name: 'Calendly',
                description: 'Connect with Calendly for appointment scheduling',
                connected: integrations?.some(i => i.platform === 'calendly') || false,
                integration: integrations?.find(i => i.platform === 'calendly') || null
            }
        ];

        res.json({
            platforms: supportedPlatforms,
            totalConnected: integrations?.length || 0
        });

    } catch (error) {
        console.error('Error getting platforms:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- Platform-specific OAuth initiation routes ---

// --- GET /api/v1/calendar-integration/auth/google ---
// Initiate Google Calendar OAuth flow
router.get('/auth/google', authenticateToken, async (req, res) => {
    try {
        const { organization_id } = req.query;
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        const googleService = new GoogleCalendarService();
        const authUrl = await googleService.getAuthUrl(organization_id, req.user.id);
        res.json({ authUrl });

    } catch (error) {
        console.error('Error initiating Google auth:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- GET /api/v1/calendar-integration/auth/microsoft ---
// Initiate Microsoft Graph Calendar OAuth flow
router.get('/auth/microsoft', authenticateToken, async (req, res) => {
    try {
        const { organization_id } = req.query;
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        const microsoftService = new MicrosoftGraphCalendarService();
        const authUrl = await microsoftService.getAuthUrl(organization_id, req.user.id);
        res.json({ authUrl });

    } catch (error) {
        console.error('Error initiating Microsoft auth:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- GET /api/v1/calendar-integration/auth/outlook ---
// Initiate Outlook Calendar OAuth flow
router.get('/auth/outlook', authenticateToken, async (req, res) => {
    try {
        const { organization_id } = req.query;
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        const microsoftService = new MicrosoftGraphCalendarService();
        const authUrl = await microsoftService.getAuthUrl(organization_id, req.user.id);
        res.json({ authUrl });

    } catch (error) {
        console.error('Error initiating Outlook auth:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- GET /api/v1/calendar-integration/auth/calendly ---
// Initiate Calendly OAuth flow
router.get('/auth/calendly', authenticateToken, async (req, res) => {
    try {
        const { organization_id } = req.query;
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        const authUrl = await CalendlyService.getAuthUrl(organization_id, req.user.id);
        res.json({ authUrl });

    } catch (error) {
        console.error('Error initiating Calendly auth:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- POST /api/v1/calendar-integration/callback/:platform ---
// Handle OAuth callbacks from calendar platforms
router.post('/callback/:platform', async (req, res) => {
    try {
        const { platform } = req.params;
        const { code, state, organization_id, user_id } = req.body;

        if (!code || !organization_id || !user_id) {
            return res.status(400).json({ error: 'Missing required callback parameters' });
        }

        let result;
        switch (platform) {
            case 'google':
                const googleService = new GoogleCalendarService();
                result = await googleService.handleCallback(code, state);
                break;
            case 'outlook':
            case 'microsoft':
                const microsoftService = new MicrosoftGraphCalendarService();
                result = await microsoftService.handleCallback(code, state);
                break;
            case 'calendly':
                result = await CalendlyService.handleCallback(code, state, organization_id, user_id);
                break;
            default:
                return res.status(400).json({ error: 'Unsupported platform' });
        }

        if (result.success) {
            res.json({
                success: true,
                message: `${platform} calendar connected successfully`,
                integration: result.integration
            });
        } else {
            res.status(400).json({
                success: false,
                error: result.error
            });
        }

    } catch (error) {
        console.error(`Error handling ${req.params.platform} callback:`, error);
        res.status(500).json({ error: error.message });
    }
});

// --- DELETE /api/v1/calendar-integration/:platform ---
// Disconnect a calendar platform
router.delete('/:platform', authenticateToken, requirePermission('ai_scheduler:update'), async (req, res) => {
    try {
        const { platform } = req.params;
        const { organization_id } = req.body;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        // Find the integration ID first
        const { data: integration, error: findError } = await supabase
            .from('calendar_integrations')
            .select('id')
            .eq('organization_id', organization_id)
            .eq('platform', platform)
            .single();

        if (findError || !integration) {
            return res.status(404).json({ error: `${platform} integration not found` });
        }

        // Use the service method to securely remove the integration and its encrypted tokens
        const result = await CalendarIntegrationService.removeIntegration(integration.id);

        if (result.success) {
            res.json({
                success: true,
                message: `${platform} calendar disconnected successfully`
            });
        } else {
            res.status(500).json({
                success: false,
                error: result.error
            });
        }

    } catch (error) {
        console.error(`Error disconnecting ${req.params.platform}:`, error);
        res.status(500).json({ error: error.message });
    }
});

// --- GET /api/v1/calendar-integration/events ---
// Get synced calendar events for organization
router.get('/events', authenticateToken, requirePermission('ai_scheduler:view'), async (req, res) => {
    try {
        const { organization_id, start_date, end_date, platform } = req.query;
        
        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required' });
        }

        let query = supabase
            .from('calendar_events')
            .select(`
                *,
                calendar_integrations!inner(platform, display_name)
            `)
            .eq('organization_id', organization_id)
            .order('start_time', { ascending: true });

        if (start_date) {
            query = query.gte('start_time', start_date);
        }
        if (end_date) {
            query = query.lte('start_time', end_date);
        }
        if (platform) {
            query = query.eq('platform', platform);
        }

        const { data: events, error } = await query;

        if (error) {
            throw error;
        }

        res.json({
            events: events || [],
            count: events?.length || 0
        });

    } catch (error) {
        console.error('Error fetching calendar events:', error);
        res.status(500).json({ error: error.message });
    }
});

export default router;

/*
API Documentation:

Calendar Integration Enhancement for AI Scheduler

GET    /api/v1/calendar-integration/status
  - Query: organization_id
  - Returns: Integration status and connected platforms

POST   /api/v1/calendar-integration/check-conflicts
  - Body: { organization_id, scheduled_utc, duration_minutes?, lead_name? }
  - Returns: Conflict analysis and alternative time suggestions

POST   /api/v1/calendar-integration/sync-ai-call
  - Body: { ai_scheduler_id, organization_id, target_platforms? }
  - Returns: Sync results for pushing AI calls to external calendars

GET    /api/v1/calendar-integration/platforms
  - Query: organization_id
  - Returns: Supported platforms and connection status

OAuth Flow Endpoints:
GET    /api/v1/calendar-integration/auth/google
GET    /api/v1/calendar-integration/auth/outlook  
GET    /api/v1/calendar-integration/auth/calendly
POST   /api/v1/calendar-integration/callback/:platform

Management:
DELETE /api/v1/calendar-integration/:platform
GET    /api/v1/calendar-integration/events

Features:
- Preserves existing AI scheduler functionality
- Adds calendar conflict detection before scheduling
- Optional sync of AI calls to external calendars
- Support for Google Calendar, Outlook, Calendly
- Comprehensive conflict resolution with alternative time suggestions
*/