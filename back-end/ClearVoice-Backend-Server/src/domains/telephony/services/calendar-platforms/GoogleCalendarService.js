// GoogleCalendarService.js
// Google Calendar API integration for AI Scheduler enhancement
// Handles OAuth flow, event sync, and conflict detection
// Uses secure OAuth token encryption via CalendarIntegrationService

import crypto from 'crypto';
import { logInfo, logError, logWarn, logDebug } from '../../../../shared/logger.js';
import CalendarIntegrationService from '../CalendarIntegrationService.js';

class GoogleCalendarService {
    constructor() {
        this.clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
        this.clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
        this.redirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI || `${process.env.APP_BASE_URL}/api/v1/calendar-integration/callback/google`;
        this.scopes = [
            'https://www.googleapis.com/auth/calendar.readonly',
            'https://www.googleapis.com/auth/calendar.events'
        ];
        
        // Production-ready OAuth state validation
        this.stateSecret = process.env.OAUTH_STATE_SECRET;
        if (!this.stateSecret || this.stateSecret.length < 32) {
            throw new Error('OAUTH_STATE_SECRET is required and must be at least 32 characters for production security');
        }
    }

    /**
     * Generate cryptographically secure OAuth state with database-backed nonce storage
     */
    async generateSecureState(organizationId, userId) {
        try {
            // Generate cryptographically secure nonce
            const nonce = crypto.randomBytes(16).toString('hex');
            const timestamp = Date.now();
            
            // Create state payload with only essential data
            const statePayload = {
                organizationId,
                userId,
                nonce,
                timestamp
            };
            
            // Create HMAC signature of the payload to prevent tampering
            const payloadString = JSON.stringify(statePayload);
            const signature = crypto.createHmac('sha256', this.stateSecret)
                .update(payloadString)
                .digest('hex');
            
            // Store nonce in database with 10-minute expiration for multi-instance compatibility
            await this.storeOAuthNonce(nonce, organizationId, userId, timestamp);
            
            // Return base64-encoded signed state
            const signedState = {
                payload: statePayload,
                signature
            };
            
            return Buffer.from(JSON.stringify(signedState)).toString('base64');
            
        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error generating secure state:', error);
            throw new Error('Failed to generate secure OAuth state');
        }
    }

    /**
     * Validate OAuth state and prevent CSRF attacks with database-backed nonce verification
     */
    async validateSecureState(state) {
        try {
            if (!state) {
                throw new Error('State parameter is required');
            }
            
            // Decode and parse state
            const stateString = Buffer.from(state, 'base64').toString();
            const signedState = JSON.parse(stateString);
            
            if (!signedState.payload || !signedState.signature) {
                throw new Error('Invalid state format');
            }
            
            const { payload, signature } = signedState;
            const { nonce, timestamp, organizationId, userId } = payload;
            
            // Verify signature to prevent tampering
            const payloadString = JSON.stringify(payload);
            const expectedSignature = crypto.createHmac('sha256', this.stateSecret)
                .update(payloadString)
                .digest('hex');
                
            if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expectedSignature, 'hex'))) {
                throw new Error('State signature verification failed');
            }
            
            // Check timestamp (10 minute window)
            if (Date.now() - timestamp > 10 * 60 * 1000) {
                throw new Error('OAuth state expired');
            }
            
            // Verify and consume nonce from database (anti-replay protection)
            const nonceConsumed = await this.verifyAndConsumeOAuthNonce(nonce, organizationId, userId);
            if (!nonceConsumed) {
                throw new Error('Invalid, expired, or already used OAuth nonce');
            }
            
            logDebug('GOOGLE_CALENDAR', `OAuth state validated successfully for org ${organizationId}, user ${userId}`);
            return { organizationId, userId };
            
        } catch (error) {
            logError('GOOGLE_CALENDAR', 'OAuth state validation failed:', error);
            throw error;
        }
    }

    /**
     * Store OAuth nonce in database with expiration for multi-instance compatibility
     */
    async storeOAuthNonce(nonce, organizationId, userId, timestamp) {
        try {
            const { createClient } = await import('@supabase/supabase-js');
            const supabase = createClient(
                process.env.SUPABASE_URL,
                process.env.SUPABASE_SERVICE_ROLE_KEY
            );

            const expiresAt = new Date(timestamp + (10 * 60 * 1000)); // 10 minutes from creation

            const { error } = await supabase
                .from('oauth_nonces')
                .insert({
                    nonce,
                    organization_id: organizationId,
                    user_id: userId,
                    expires_at: expiresAt.toISOString(),
                    created_at: new Date().toISOString()
                });

            if (error) {
                logError('GOOGLE_CALENDAR', 'Failed to store OAuth nonce:', error);
                throw new Error('Failed to store OAuth nonce');
            }

            logDebug('GOOGLE_CALENDAR', `OAuth nonce stored successfully: ${nonce}`);

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error storing OAuth nonce:', error);
            throw error;
        }
    }

    /**
     * Verify and consume OAuth nonce from database (atomic operation prevents replay)
     */
    async verifyAndConsumeOAuthNonce(nonce, organizationId, userId) {
        try {
            const { createClient } = await import('@supabase/supabase-js');
            const supabase = createClient(
                process.env.SUPABASE_URL,
                process.env.SUPABASE_SERVICE_ROLE_KEY
            );

            // Atomic nonce consumption: delete and verify exactly one row was affected
            const { data: deletedRows, error: deleteError, count } = await supabase
                .from('oauth_nonces')
                .delete({ count: 'exact' })
                .eq('nonce', nonce)
                .eq('organization_id', organizationId)
                .eq('user_id', userId)
                .gt('expires_at', new Date().toISOString())
                .select('nonce');

            if (deleteError) {
                logError('GOOGLE_CALENDAR', 'Failed to consume OAuth nonce:', deleteError);
                return false;
            }

            // Verify exactly one nonce was consumed (prevents replay attacks)
            if (count !== 1 || !deletedRows || deletedRows.length !== 1) {
                logDebug('GOOGLE_CALENDAR', `OAuth nonce verification failed - invalid/expired/already used: ${nonce}`);
                return false;
            }

            logDebug('GOOGLE_CALENDAR', `OAuth nonce verified and consumed atomically: ${nonce}`);
            return true;

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error verifying OAuth nonce:', error);
            return false;
        }
    }

    /**
     * Generate Google Calendar OAuth authorization URL with secure CSRF protection
     */
    async getAuthUrl(organizationId, userId) {
        try {
            if (!this.clientId) {
                throw new Error('Google Calendar Client ID not configured');
            }

            // Generate cryptographically secure state with server-side nonce validation
            const state = await this.generateSecureState(organizationId, userId);

            const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
            authUrl.searchParams.set('client_id', this.clientId);
            authUrl.searchParams.set('redirect_uri', this.redirectUri);
            authUrl.searchParams.set('response_type', 'code');
            authUrl.searchParams.set('scope', this.scopes.join(' '));
            authUrl.searchParams.set('state', state);
            authUrl.searchParams.set('access_type', 'offline');
            authUrl.searchParams.set('prompt', 'consent');

            logInfo('GOOGLE_CALENDAR', `Generated secure auth URL for org ${organizationId}`);
            return authUrl.toString();

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error generating auth URL:', error);
            throw error;
        }
    }

    /**
     * Handle OAuth callback with secure CSRF protection and store credentials securely
     */
    async handleCallback(code, state) {
        try {
            // Validate state parameter to prevent CSRF attacks and extract org/user IDs
            const { organizationId, userId } = await this.validateSecureState(state);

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

            // Prepare token data for secure storage
            const tokenData = {
                access_token: tokens.access_token,
                refresh_token: tokens.refresh_token,
                expires_at: tokens.expires_in ? new Date(Date.now() + (tokens.expires_in * 1000)).toISOString() : null
            };

            // Store integration securely using CalendarIntegrationService
            const storeResult = await CalendarIntegrationService.storeOAuthTokens(
                organizationId,
                userId,
                'google',
                tokenData,
                {
                    email: userInfo.email,
                    display_name: userInfo.name || userInfo.email,
                    sync_enabled: true,
                    sync_direction: 'bidirectional'
                }
            );

            if (!storeResult.success) {
                throw new Error(`Failed to store OAuth tokens: ${storeResult.error}`);
            }

            logInfo('GOOGLE_CALENDAR', `Successfully connected Google Calendar for org ${organizationId}, user ${userInfo.email}`);

            // Start initial sync
            this.performInitialSync(storeResult.integrationId);

            return {
                success: true,
                integration: {
                    id: storeResult.integrationId,
                    platform: 'google',
                    displayName: userInfo.name || userInfo.email,
                    email: userInfo.email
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
    async performInitialSync(integrationId) {
        try {
            logInfo('GOOGLE_CALENDAR', `Starting initial sync for integration ${integrationId}`);

            // Get calendar events from the past 7 days and next 30 days
            const timeMin = new Date(Date.now() - (7 * 24 * 60 * 60 * 1000)).toISOString();
            const timeMax = new Date(Date.now() + (30 * 24 * 60 * 60 * 1000)).toISOString();

            const events = await this.fetchGoogleCalendarEvents(integrationId, timeMin, timeMax);
            
            if (events && events.length > 0) {
                await this.storeCalendarEvents(integrationId, events);
                logInfo('GOOGLE_CALENDAR', `Initial sync completed: ${events.length} events processed`);
            } else {
                logInfo('GOOGLE_CALENDAR', 'Initial sync completed: no events found');
            }

        } catch (error) {
            logError('GOOGLE_CALENDAR', 'Error in initial sync:', error);
        }
    }

    /**
     * Fetch events from Google Calendar API using secure token retrieval
     */
    async fetchGoogleCalendarEvents(integrationId, timeMin, timeMax) {
        try {
            // Get decrypted OAuth tokens securely
            const tokenResult = await CalendarIntegrationService.getOAuthTokens(integrationId);
            if (!tokenResult.success) {
                throw new Error(`Failed to retrieve OAuth tokens: ${tokenResult.error}`);
            }

            const { tokens, metadata } = tokenResult;
            let accessToken = tokens.access_token;

            // Check if token needs refresh
            if (tokens.expires_at) {
                const now = new Date();
                const expiresAt = new Date(tokens.expires_at);
                
                if (now >= expiresAt) {
                    const refreshResult = await this.refreshAccessToken(integrationId, tokens.refresh_token);
                    if (!refreshResult.success) {
                        throw new Error('Failed to refresh access token');
                    }
                    accessToken = refreshResult.accessToken;
                }
            }

            const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
            url.searchParams.set('timeMin', timeMin);
            url.searchParams.set('timeMax', timeMax);
            url.searchParams.set('singleEvents', 'true');
            url.searchParams.set('orderBy', 'startTime');
            url.searchParams.set('maxResults', '1000');

            const response = await fetch(url.toString(), {
                headers: {
                    'Authorization': `Bearer ${accessToken}`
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
    async storeCalendarEvents(integrationId, googleEvents) {
        try {
            // Get integration metadata for organization ID
            const tokenResult = await CalendarIntegrationService.getOAuthTokens(integrationId);
            if (!tokenResult.success) {
                throw new Error(`Failed to retrieve integration metadata: ${tokenResult.error}`);
            }

            const { organizationId, metadata } = tokenResult;

            const eventsToInsert = googleEvents
                .filter(event => event.start && (event.start.dateTime || event.start.date))
                .map(event => ({
                    integration_id: integrationId,
                    organization_id: organizationId,
                    external_event_id: event.id,
                    platform: 'google',
                    title: event.summary || 'No Title',
                    description: event.description || '',
                    start_time: event.start.dateTime || event.start.date,
                    end_time: event.end.dateTime || event.end.date,
                    timezone: event.start.timeZone || 'UTC',
                    location: event.location || '',
                    attendees: event.attendees ? event.attendees.map(att => ({
                        email: att.email,
                        name: att.displayName || att.email,
                        status: att.responseStatus
                    })) : [],
                    organizer_email: event.organizer?.email || metadata.email,
                    status: event.status === 'cancelled' ? 'cancelled' : 'confirmed',
                    is_all_day: !event.start.dateTime,
                    sync_status: 'synced'
                }));

            if (eventsToInsert.length === 0) {
                return;
            }

            // Store events through CalendarIntegrationService or use direct storage
            // For now, using direct storage but could be enhanced to use service layer
            const { createClient } = await import('@supabase/supabase-js');
            const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
                auth: { autoRefreshToken: false, persistSession: false }
            });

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
     * Refresh access token using refresh token with secure storage
     */
    async refreshAccessToken(integrationId, refreshToken) {
        try {
            if (!refreshToken) {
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
                    refresh_token: refreshToken,
                    grant_type: 'refresh_token',
                }),
            });

            if (!response.ok) {
                throw new Error(`Token refresh failed: ${response.status}`);
            }

            const tokens = await response.json();
            
            // Prepare new token data for secure update
            const newTokenData = {
                access_token: tokens.access_token,
                expires_at: tokens.expires_in ? new Date(Date.now() + (tokens.expires_in * 1000)).toISOString() : null
            };

            // Include new refresh token if provided
            if (tokens.refresh_token) {
                newTokenData.refresh_token = tokens.refresh_token;
            }

            // Update tokens securely using CalendarIntegrationService
            const updateResult = await CalendarIntegrationService.updateOAuthTokens(integrationId, newTokenData);
            
            if (!updateResult.success) {
                throw new Error(`Failed to update OAuth tokens: ${updateResult.error}`);
            }

            logInfo('GOOGLE_CALENDAR', `Refreshed access token for integration ${integrationId}`);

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
     * Create an event in Google Calendar using secure token retrieval
     * Used for syncing AI scheduled calls to external calendar
     */
    async createCalendarEvent(integrationId, eventData) {
        try {
            // Get decrypted OAuth tokens securely
            const tokenResult = await CalendarIntegrationService.getOAuthTokens(integrationId);
            if (!tokenResult.success) {
                throw new Error(`Failed to retrieve OAuth tokens: ${tokenResult.error}`);
            }

            const { tokens } = tokenResult;
            let accessToken = tokens.access_token;

            // Check if token needs refresh
            if (tokens.expires_at) {
                const now = new Date();
                const expiresAt = new Date(tokens.expires_at);
                
                if (now >= expiresAt) {
                    const refreshResult = await this.refreshAccessToken(integrationId, tokens.refresh_token);
                    if (!refreshResult.success) {
                        throw new Error('Failed to refresh access token');
                    }
                    accessToken = refreshResult.accessToken;
                }
            }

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
                    'Authorization': `Bearer ${accessToken}`,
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