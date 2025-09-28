// GoogleCalendarService.js
// Google Calendar API integration for AI Scheduler enhancement
// Handles OAuth flow, event sync, and conflict detection

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../../shared/logger.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
});

class GoogleCalendarService {
    constructor() {
        this.clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
        this.clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
        this.redirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI || `${process.env.APP_BASE_URL}/api/v1/calendar-integration/callback/google`;
        this.scopes = [
            'https://www.googleapis.com/auth/calendar.readonly',
            'https://www.googleapis.com/auth/calendar.events'
        ];
    }

    /**
     * Generate Google Calendar OAuth authorization URL
     */
    async getAuthUrl(organizationId, userId) {
        try {
            if (!this.clientId) {
                throw new Error('Google Calendar Client ID not configured');
            }

            // Generate state parameter for security
            const state = Buffer.from(JSON.stringify({
                organizationId,
                userId,
                timestamp: Date.now()
            })).toString('base64');

            const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
            authUrl.searchParams.set('client_id', this.clientId);
            authUrl.searchParams.set('redirect_uri', this.redirectUri);
            authUrl.searchParams.set('response_type', 'code');
            authUrl.searchParams.set('scope', this.scopes.join(' '));
            authUrl.searchParams.set('state', state);
            authUrl.searchParams.set('access_type', 'offline');
            authUrl.searchParams.set('prompt', 'consent');

            logInfo('GOOGLE_CALENDAR', `Generated auth URL for org ${organizationId}`);
            return authUrl.toString();

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error generating auth URL:', error);
            throw error;
        }
    }

    /**
     * Handle OAuth callback and store credentials
     */
    async handleCallback(code, state, organizationId, userId) {
        try {
            // Verify state parameter
            const stateData = JSON.parse(Buffer.from(state, 'base64').toString());
            if (stateData.organizationId !== organizationId || stateData.userId !== userId) {
                throw new Error('Invalid state parameter');
            }

            if (!this.clientId || !this.clientSecret) {
                throw new Error('Google Calendar credentials not configured');
            }

            // Exchange authorization code for tokens
            const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: new URLSearchParams({
                    client_id: this.clientId,
                    client_secret: this.clientSecret,
                    code,
                    grant_type: 'authorization_code',
                    redirect_uri: this.redirectUri,
                }),
            });

            if (!tokenResponse.ok) {
                const errorData = await tokenResponse.text();
                throw new Error(`Token exchange failed: ${errorData}`);
            }

            const tokens = await tokenResponse.json();

            // Get user profile information
            const userInfoResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
                headers: {
                    'Authorization': `Bearer ${tokens.access_token}`
                }
            });

            const userInfo = await userInfoResponse.json();

            // Store integration in database
            const expiresAt = new Date(Date.now() + (tokens.expires_in * 1000));
            
            const { data: integration, error: insertError } = await supabase
                .from('calendar_integrations')
                .upsert([{
                    organization_id: organizationId,
                    platform: 'google',
                    user_id: userId,
                    display_name: userInfo.name || userInfo.email,
                    email: userInfo.email,
                    access_token: tokens.access_token,
                    refresh_token: tokens.refresh_token,
                    token_expires_at: expiresAt.toISOString(),
                    calendar_id: 'primary', // Default to primary calendar
                    sync_enabled: true,
                    sync_direction: 'bidirectional',
                    last_sync_at: new Date().toISOString()
                }], {
                    onConflict: 'organization_id,platform,email'
                })
                .select()
                .single();

            if (insertError) {
                throw insertError;
            }

            logInfo('GOOGLE_CALENDAR', `Successfully connected Google Calendar for org ${organizationId}, user ${userInfo.email}`);

            // Start initial sync
            this.performInitialSync(integration);

            return {
                success: true,
                integration: {
                    id: integration.id,
                    platform: 'google',
                    displayName: integration.display_name,
                    email: integration.email
                }
            };

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error handling callback:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Perform initial calendar sync
     */
    async performInitialSync(integration) {
        try {
            logInfo('GOOGLE_CALENDAR', `Starting initial sync for integration ${integration.id}`);

            // Get calendar events from the past 7 days and next 30 days
            const timeMin = new Date(Date.now() - (7 * 24 * 60 * 60 * 1000)).toISOString();
            const timeMax = new Date(Date.now() + (30 * 24 * 60 * 60 * 1000)).toISOString();

            const events = await this.fetchGoogleCalendarEvents(integration, timeMin, timeMax);
            
            if (events && events.length > 0) {
                await this.storeCalendarEvents(integration, events);
                logInfo('GOOGLE_CALENDAR', `Initial sync completed: ${events.length} events processed`);
            } else {
                logInfo('GOOGLE_CALENDAR', 'Initial sync completed: no events found');
            }

            // Update last sync time
            await supabase
                .from('calendar_integrations')
                .update({ last_sync_at: new Date().toISOString() })
                .eq('id', integration.id);

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error in initial sync:', error);
        }
    }

    /**
     * Fetch events from Google Calendar API
     */
    async fetchGoogleCalendarEvents(integration, timeMin, timeMax) {
        try {
            // Check if token needs refresh
            const now = new Date();
            const expiresAt = new Date(integration.token_expires_at);
            
            if (now >= expiresAt) {
                const refreshResult = await this.refreshAccessToken(integration);
                if (!refreshResult.success) {
                    throw new Error('Failed to refresh access token');
                }
                integration.access_token = refreshResult.accessToken;
            }

            const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
            url.searchParams.set('timeMin', timeMin);
            url.searchParams.set('timeMax', timeMax);
            url.searchParams.set('singleEvents', 'true');
            url.searchParams.set('orderBy', 'startTime');
            url.searchParams.set('maxResults', '1000');

            const response = await fetch(url.toString(), {
                headers: {
                    'Authorization': `Bearer ${integration.access_token}`
                }
            });

            if (!response.ok) {
                throw new Error(`Google Calendar API error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json();
            return data.items || [];

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error fetching Google Calendar events:', error);
            throw error;
        }
    }

    /**
     * Store calendar events in our database
     */
    async storeCalendarEvents(integration, googleEvents) {
        try {
            const eventsToInsert = googleEvents
                .filter(event => event.start && (event.start.dateTime || event.start.date))
                .map(event => ({
                    integration_id: integration.id,
                    organization_id: integration.organization_id,
                    external_event_id: event.id,
                    platform: 'google',
                    title: event.summary || 'No Title',
                    description: event.description || '',
                    start_time: event.start.dateTime || event.start.date,
                    end_time: event.end.dateTime || event.end.date,
                    timezone: event.start.timeZone || integration.timezone || 'UTC',
                    location: event.location || '',
                    attendees: event.attendees ? event.attendees.map(att => ({
                        email: att.email,
                        name: att.displayName || att.email,
                        status: att.responseStatus
                    })) : [],
                    organizer_email: event.organizer?.email || integration.email,
                    status: event.status === 'cancelled' ? 'cancelled' : 'confirmed',
                    is_all_day: !event.start.dateTime,
                    sync_status: 'synced'
                }));

            if (eventsToInsert.length === 0) {
                return;
            }

            // Use upsert to handle existing events
            const { error } = await supabase
                .from('calendar_events')
                .upsert(eventsToInsert, {
                    onConflict: 'integration_id,external_event_id'
                });

            if (error) {
                throw error;
            }

            logDebug('GOOGLE_CALENDAR', `Stored ${eventsToInsert.length} Google Calendar events`);

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error storing calendar events:', error);
            throw error;
        }
    }

    /**
     * Refresh access token using refresh token
     */
    async refreshAccessToken(integration) {
        try {
            if (!integration.refresh_token) {
                throw new Error('No refresh token available');
            }

            const response = await fetch('https://oauth2.googleapis.com/token', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: new URLSearchParams({
                    client_id: this.clientId,
                    client_secret: this.clientSecret,
                    refresh_token: integration.refresh_token,
                    grant_type: 'refresh_token',
                }),
            });

            if (!response.ok) {
                throw new Error(`Token refresh failed: ${response.status}`);
            }

            const tokens = await response.json();
            const expiresAt = new Date(Date.now() + (tokens.expires_in * 1000));

            // Update stored tokens
            await supabase
                .from('calendar_integrations')
                .update({
                    access_token: tokens.access_token,
                    token_expires_at: expiresAt.toISOString(),
                    ...(tokens.refresh_token && { refresh_token: tokens.refresh_token })
                })
                .eq('id', integration.id);

            logInfo('GOOGLE_CALENDAR', `Refreshed access token for integration ${integration.id}`);

            return {
                success: true,
                accessToken: tokens.access_token
            };

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error refreshing access token:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Create an event in Google Calendar
     * Used for syncing AI scheduled calls to external calendar
     */
    async createCalendarEvent(integration, eventData) {
        try {
            // Prepare Google Calendar event format
            const googleEvent = {
                summary: eventData.title,
                description: eventData.description,
                start: {
                    dateTime: eventData.start_time,
                    timeZone: eventData.timezone || 'UTC'
                },
                end: {
                    dateTime: eventData.end_time,
                    timeZone: eventData.timezone || 'UTC'
                },
                location: eventData.location,
                attendees: eventData.attendees || [],
                reminders: {
                    useDefault: true
                }
            };

            const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${integration.access_token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(googleEvent)
            });

            if (!response.ok) {
                throw new Error(`Google Calendar event creation failed: ${response.status}`);
            }

            const createdEvent = await response.json();
            logInfo('GOOGLE_CALENDAR', `Created Google Calendar event: ${createdEvent.id}`);

            return {
                success: true,
                eventId: createdEvent.id,
                event: createdEvent
            };

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error creating calendar event:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }
}

export default new GoogleCalendarService();