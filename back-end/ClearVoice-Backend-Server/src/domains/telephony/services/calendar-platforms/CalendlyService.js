// CalendlyService.js
// Calendly API integration for AI Scheduler enhancement
// Handles OAuth flow and event sync with Calendly platform

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../../shared/logger.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
});

class CalendlyService {
    constructor() {
        this.clientId = process.env.CALENDLY_CLIENT_ID;
        this.clientSecret = process.env.CALENDLY_CLIENT_SECRET;
        this.redirectUri = process.env.CALENDLY_REDIRECT_URI || `${process.env.APP_BASE_URL}/api/v1/calendar-integration/callback/calendly`;
        this.apiUrl = 'https://api.calendly.com';
    }

    /**
     * Generate Calendly OAuth authorization URL
     */
    async getAuthUrl(organizationId, userId) {
        try {
            if (!this.clientId) {
                throw new Error('Calendly Client ID not configured');
            }

            // Generate state parameter for security
            const state = Buffer.from(JSON.stringify({
                organizationId,
                userId,
                timestamp: Date.now()
            })).toString('base64');

            const authUrl = new URL('https://auth.calendly.com/oauth/authorize');
            authUrl.searchParams.set('client_id', this.clientId);
            authUrl.searchParams.set('redirect_uri', this.redirectUri);
            authUrl.searchParams.set('response_type', 'code');
            authUrl.searchParams.set('state', state);

            logInfo('CALENDLY', `Generated auth URL for org ${organizationId}`);
            return authUrl.toString();

        } catch (error) {
            logError('CALENDLY', 'Error generating auth URL:', error);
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
                throw new Error('Calendly credentials not configured');
            }

            // Exchange authorization code for tokens
            const tokenResponse = await fetch('https://auth.calendly.com/oauth/token', {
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
            const userInfoResponse = await fetch(`${this.apiUrl}/users/me`, {
                headers: {
                    'Authorization': `Bearer ${tokens.access_token}`
                }
            });

            const userInfoData = await userInfoResponse.json();
            const userInfo = userInfoData.resource;

            // Store integration in database
            const expiresAt = new Date(Date.now() + (tokens.expires_in * 1000));
            
            const { data: integration, error: insertError } = await supabase
                .from('calendar_integrations')
                .upsert([{
                    organization_id: organizationId,
                    platform: 'calendly',
                    user_id: userId,
                    display_name: userInfo.name,
                    email: userInfo.email,
                    access_token: tokens.access_token,
                    refresh_token: tokens.refresh_token,
                    token_expires_at: expiresAt.toISOString(),
                    calendar_id: userInfo.uri, // Calendly user URI
                    sync_enabled: true,
                    sync_direction: 'inbound', // Calendly is typically inbound only (read appointments)
                    last_sync_at: new Date().toISOString()
                }], {
                    onConflict: 'organization_id,platform,email'
                })
                .select()
                .single();

            if (insertError) {
                throw insertError;
            }

            logInfo('CALENDLY', `Successfully connected Calendly for org ${organizationId}, user ${userInfo.email}`);

            // Start initial sync
            this.performInitialSync(integration);

            return {
                success: true,
                integration: {
                    id: integration.id,
                    platform: 'calendly',
                    displayName: integration.display_name,
                    email: integration.email
                }
            };

        } catch (error) {
            logError('CALENDLY', 'Error handling callback:', error);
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
            logInfo('CALENDLY', `Starting initial sync for integration ${integration.id}`);

            // Get scheduled events from the past 7 days and next 30 days
            const timeMin = new Date(Date.now() - (7 * 24 * 60 * 60 * 1000)).toISOString();
            const timeMax = new Date(Date.now() + (30 * 24 * 60 * 60 * 1000)).toISOString();

            const events = await this.fetchCalendlyEvents(integration, timeMin, timeMax);
            
            if (events && events.length > 0) {
                await this.storeCalendarEvents(integration, events);
                logInfo('CALENDLY', `Initial sync completed: ${events.length} events processed`);
            } else {
                logInfo('CALENDLY', 'Initial sync completed: no events found');
            }

            // Update last sync time
            await supabase
                .from('calendar_integrations')
                .update({ last_sync_at: new Date().toISOString() })
                .eq('id', integration.id);

        } catch (error) {
            logError('CALENDLY', 'Error in initial sync:', error);
        }
    }

    /**
     * Fetch events from Calendly API
     */
    async fetchCalendlyEvents(integration, timeMin, timeMax) {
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

            // Get scheduled events for the user
            const url = new URL(`${this.apiUrl}/scheduled_events`);
            url.searchParams.set('user', integration.calendar_id); // Using user URI
            url.searchParams.set('min_start_time', timeMin);
            url.searchParams.set('max_start_time', timeMax);
            url.searchParams.set('status', 'active');
            url.searchParams.set('sort', 'start_time:asc');

            const response = await fetch(url.toString(), {
                headers: {
                    'Authorization': `Bearer ${integration.access_token}`
                }
            });

            if (!response.ok) {
                throw new Error(`Calendly API error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json();
            return data.collection || [];

        } catch (error) {
            logError('CALENDLY', 'Error fetching Calendly events:', error);
            throw error;
        }
    }

    /**
     * Store calendar events in our database
     */
    async storeCalendarEvents(integration, calendlyEvents) {
        try {
            const eventsToInsert = calendlyEvents
                .filter(event => event.start_time && event.end_time)
                .map(event => ({
                    integration_id: integration.id,
                    organization_id: integration.organization_id,
                    external_event_id: event.uri,
                    platform: 'calendly',
                    title: event.name || 'Calendly Appointment',
                    description: `Calendly appointment: ${event.name || 'Meeting'}`,
                    start_time: event.start_time,
                    end_time: event.end_time,
                    timezone: 'UTC', // Calendly returns UTC times
                    location: event.location?.join(', ') || 'Online',
                    attendees: event.invitees_counter ? 
                        Array(event.invitees_counter.total).fill(null).map((_, i) => ({
                            email: `attendee${i+1}@example.com`, // Calendly doesn't expose attendee emails in basic API
                            name: `Attendee ${i+1}`
                        })) : [],
                    organizer_email: integration.email,
                    status: event.status === 'canceled' ? 'cancelled' : 'confirmed',
                    is_all_day: false,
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

            logDebug('CALENDLY', `Stored ${eventsToInsert.length} Calendly events`);

        } catch (error) {
            logError('CALENDLY', 'Error storing calendar events:', error);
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

            const response = await fetch('https://auth.calendly.com/oauth/token', {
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

            logInfo('CALENDLY', `Refreshed access token for integration ${integration.id}`);

            return {
                success: true,
                accessToken: tokens.access_token
            };

        } catch (error) {
            logError('CALENDLY', 'Error refreshing access token:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Note: Calendly typically doesn't support creating events via API in the same way
     * as Google Calendar or Outlook. This is a placeholder for potential future functionality
     * or for webhook-based integration where Calendly notifies us of new appointments.
     */
    async createCalendarEvent(integration, eventData) {
        logWarn('CALENDLY', 'Calendly does not support creating events via API - this is read-only integration');
        return {
            success: false,
            error: 'Calendly integration is read-only - cannot create events'
        };
    }
}

export default new CalendlyService();