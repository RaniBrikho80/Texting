// MicrosoftGraphCalendarService.js
// Microsoft Graph Calendar API integration for AI Scheduler enhancement
// Handles OAuth flow, event sync, and conflict detection
// Uses secure OAuth token encryption via CalendarIntegrationService

import crypto from 'crypto';
import { logInfo, logError, logWarn, logDebug } from '../../../../shared/logger.js';
import { storeOAuthTokens, getOAuthTokens, updateOAuthTokens } from './OAuthTokenUtils.js';

class MicrosoftGraphCalendarService {
    constructor() {
        this.clientId = process.env.MICROSOFT_GRAPH_CLIENT_ID;
        this.clientSecret = process.env.MICROSOFT_GRAPH_CLIENT_SECRET;
        this.redirectUri = process.env.MICROSOFT_GRAPH_REDIRECT_URI || `${process.env.APP_BASE_URL}/api/v1/calendar-integration/callback/microsoft`;
        this.scopes = [
            'https://graph.microsoft.com/Calendars.Read',
            'https://graph.microsoft.com/Calendars.ReadWrite',
            'https://graph.microsoft.com/User.Read'
        ];
        
        // Production-ready OAuth state validation (same security as Google Calendar)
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
            logError('MICROSOFT_GRAPH', 'Error generating secure state:', error);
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
            
            // Verify HMAC signature to prevent tampering
            const payloadString = JSON.stringify(payload);
            const expectedSignature = crypto.createHmac('sha256', this.stateSecret)
                .update(payloadString)
                .digest('hex');
            
            // Use timing-safe comparison to prevent timing attacks
            if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expectedSignature, 'hex'))) {
                throw new Error('Invalid state signature');
            }
            
            // Check timestamp (10-minute expiry window)
            const now = Date.now();
            const stateAge = now - payload.timestamp;
            if (stateAge > 10 * 60 * 1000) { // 10 minutes
                throw new Error('State has expired');
            }
            
            // Verify and consume nonce from database (prevents replay attacks)
            const nonceValid = await this.verifyAndConsumeOAuthNonce(
                payload.nonce, 
                payload.organizationId, 
                payload.userId
            );
            
            if (!nonceValid) {
                throw new Error('Invalid or already used nonce');
            }
            
            logDebug('MICROSOFT_GRAPH', `OAuth state validated successfully: ${payload.nonce}`);
            return {
                organizationId: payload.organizationId,
                userId: payload.userId
            };
            
        } catch (error) {
            logError('MICROSOFT_GRAPH', 'State validation failed:', error);
            throw error;
        }
    }

    /**
     * Store OAuth nonce in database for multi-instance compatibility
     */
    async storeOAuthNonce(nonce, organizationId, userId, timestamp) {
        try {
            const { createClient } = await import('@supabase/supabase-js');
            const supabase = createClient(
                process.env.SUPABASE_URL,
                process.env.SUPABASE_SERVICE_ROLE_KEY
            );

            const expiresAt = new Date(timestamp + 10 * 60 * 1000); // 10 minutes

            const { error } = await supabase
                .from('oauth_nonces')
                .insert({
                    nonce,
                    organization_id: organizationId,
                    user_id: userId,
                    expires_at: expiresAt.toISOString(),
                    provider: 'microsoft'
                });

            if (error) {
                logError('MICROSOFT_GRAPH', 'Failed to store OAuth nonce:', error);
                throw error;
            }

            logDebug('MICROSOFT_GRAPH', `OAuth nonce stored: ${nonce}`);

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error storing OAuth nonce:', error);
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
                .eq('provider', 'microsoft')
                .gt('expires_at', new Date().toISOString())
                .select('nonce');

            if (deleteError) {
                logError('MICROSOFT_GRAPH', 'Failed to consume OAuth nonce:', deleteError);
                return false;
            }

            // Verify exactly one nonce was consumed (prevents replay attacks)
            if (count !== 1 || !deletedRows || deletedRows.length !== 1) {
                logDebug('MICROSOFT_GRAPH', `OAuth nonce verification failed - invalid/expired/already used: ${nonce}`);
                return false;
            }

            logDebug('MICROSOFT_GRAPH', `OAuth nonce verified and consumed atomically: ${nonce}`);
            return true;

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error verifying OAuth nonce:', error);
            return false;
        }
    }

    /**
     * Generate Microsoft Graph OAuth authorization URL
     */
    async getAuthUrl(organizationId, userId) {
        try {
            if (!this.clientId) {
                throw new Error('Microsoft Graph Client ID not configured');
            }

            // Generate cryptographically secure state with server-side nonce validation
            const state = await this.generateSecureState(organizationId, userId);

            const authUrl = new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
            authUrl.searchParams.set('client_id', this.clientId);
            authUrl.searchParams.set('redirect_uri', this.redirectUri);
            authUrl.searchParams.set('response_type', 'code');
            authUrl.searchParams.set('scope', this.scopes.join(' '));
            authUrl.searchParams.set('state', state);
            authUrl.searchParams.set('response_mode', 'query');
            authUrl.searchParams.set('prompt', 'consent'); // Ensure we get refresh token

            logInfo('MICROSOFT_GRAPH', `Generated auth URL for organization ${organizationId}, user ${userId}`);
            return authUrl.toString();

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error generating auth URL:', error);
            throw error;
        }
    }

    /**
     * Handle OAuth callback and exchange code for tokens
     */
    async handleCallback(code, state) {
        try {
            logInfo('MICROSOFT_GRAPH', 'Processing OAuth callback');

            // Validate state and extract organization/user info
            const { organizationId, userId } = await this.validateSecureState(state);

            if (!code) {
                throw new Error('Authorization code is required');
            }

            // Exchange authorization code for access token
            const tokenResponse = await this.exchangeCodeForTokens(code);
            
            // Get user info from Microsoft Graph
            const userInfo = await this.getUserInfo(tokenResponse.access_token);

            // Store encrypted tokens using CalendarIntegrationService
            const integrationService = new CalendarIntegrationService();
            await integrationService.storeCalendarTokens(
                organizationId,
                userId,
                'microsoft',
                {
                    access_token: tokenResponse.access_token,
                    refresh_token: tokenResponse.refresh_token,
                    expires_at: Date.now() + (tokenResponse.expires_in * 1000),
                    scope: tokenResponse.scope,
                    token_type: tokenResponse.token_type
                },
                {
                    email: userInfo.mail || userInfo.userPrincipalName,
                    name: userInfo.displayName,
                    id: userInfo.id
                }
            );

            // Trigger initial calendar sync
            await this.syncCalendarEvents(organizationId, userId);

            logInfo('MICROSOFT_GRAPH', `OAuth callback completed for user ${userId} in organization ${organizationId}`);
            return {
                success: true,
                email: userInfo.mail || userInfo.userPrincipalName,
                name: userInfo.displayName
            };

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'OAuth callback failed:', error);
            throw error;
        }
    }

    /**
     * Exchange authorization code for access/refresh tokens
     */
    async exchangeCodeForTokens(code) {
        try {
            const tokenUrl = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
            
            const params = new URLSearchParams({
                client_id: this.clientId,
                client_secret: this.clientSecret,
                code: code,
                grant_type: 'authorization_code',
                redirect_uri: this.redirectUri,
                scope: this.scopes.join(' ')
            });

            const response = await fetch(tokenUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: params
            });

            if (!response.ok) {
                const errorData = await response.text();
                throw new Error(`Token exchange failed: ${response.status} ${errorData}`);
            }

            const tokens = await response.json();
            
            if (!tokens.access_token) {
                throw new Error('No access token in response');
            }

            logDebug('MICROSOFT_GRAPH', 'Successfully exchanged code for tokens');
            return tokens;

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error exchanging code for tokens:', error);
            throw error;
        }
    }

    /**
     * Get user information from Microsoft Graph
     */
    async getUserInfo(accessToken) {
        try {
            const response = await fetch('https://graph.microsoft.com/v1.0/me', {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                const errorData = await response.text();
                throw new Error(`Failed to get user info: ${response.status} ${errorData}`);
            }

            const userInfo = await response.json();
            logDebug('MICROSOFT_GRAPH', `Retrieved user info for: ${userInfo.mail || userInfo.userPrincipalName}`);
            return userInfo;

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error getting user info:', error);
            throw error;
        }
    }

    /**
     * Sync calendar events from Microsoft Graph
     */
    async syncCalendarEvents(organizationId, userId) {
        try {
            logInfo('MICROSOFT_GRAPH', `Starting calendar sync for user ${userId} in organization ${organizationId}`);

            // Get stored tokens
            const integrationService = new CalendarIntegrationService();
            const tokens = await integrationService.getCalendarTokens(organizationId, userId, 'microsoft');
            
            if (!tokens) {
                throw new Error('No Microsoft Graph tokens found for user');
            }

            // Refresh token if needed
            const validTokens = await this.ensureValidTokens(tokens, organizationId, userId);

            // Get calendar events from last 30 days to next 30 days
            const startTime = new Date();
            startTime.setDate(startTime.getDate() - 30);
            const endTime = new Date();
            endTime.setDate(endTime.getDate() + 30);

            const events = await this.getCalendarEvents(validTokens.access_token, startTime, endTime);
            
            // Store events in database via CalendarIntegrationService
            await integrationService.storeCalendarEvents(organizationId, userId, 'microsoft', events);

            logInfo('MICROSOFT_GRAPH', `Synced ${events.length} calendar events for user ${userId}`);
            return events;

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Calendar sync failed:', error);
            throw error;
        }
    }

    /**
     * Get calendar events from Microsoft Graph API
     */
    async getCalendarEvents(accessToken, startTime, endTime) {
        try {
            const url = new URL('https://graph.microsoft.com/v1.0/me/events');
            url.searchParams.set('$filter', `start/dateTime ge '${startTime.toISOString()}' and end/dateTime le '${endTime.toISOString()}'`);
            url.searchParams.set('$select', 'id,subject,start,end,location,attendees,showAs,sensitivity');
            url.searchParams.set('$orderby', 'start/dateTime');

            const response = await fetch(url.toString(), {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                const errorData = await response.text();
                throw new Error(`Failed to get calendar events: ${response.status} ${errorData}`);
            }

            const data = await response.json();
            return data.value || [];

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error getting calendar events:', error);
            throw error;
        }
    }

    /**
     * Ensure tokens are valid, refresh if necessary
     */
    async ensureValidTokens(tokens, organizationId, userId) {
        try {
            // Check if token is expiring within 5 minutes
            const now = Date.now();
            const expiresAt = tokens.expires_at || 0;
            const fiveMinutes = 5 * 60 * 1000;

            if (expiresAt - now > fiveMinutes) {
                // Token is still valid
                return tokens;
            }

            logDebug('MICROSOFT_GRAPH', 'Access token expired or expiring, refreshing...');

            // Refresh the token
            const refreshedTokens = await this.refreshAccessToken(tokens.refresh_token);
            
            // Update stored tokens
            const integrationService = new CalendarIntegrationService();
            await integrationService.storeCalendarTokens(
                organizationId,
                userId,
                'microsoft',
                {
                    access_token: refreshedTokens.access_token,
                    refresh_token: refreshedTokens.refresh_token || tokens.refresh_token,
                    expires_at: Date.now() + (refreshedTokens.expires_in * 1000),
                    scope: refreshedTokens.scope || tokens.scope,
                    token_type: refreshedTokens.token_type || tokens.token_type
                }
            );

            return refreshedTokens;

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error ensuring valid tokens:', error);
            throw error;
        }
    }

    /**
     * Refresh access token using refresh token
     */
    async refreshAccessToken(refreshToken) {
        try {
            const tokenUrl = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
            
            const params = new URLSearchParams({
                client_id: this.clientId,
                client_secret: this.clientSecret,
                refresh_token: refreshToken,
                grant_type: 'refresh_token',
                scope: this.scopes.join(' ')
            });

            const response = await fetch(tokenUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: params
            });

            if (!response.ok) {
                const errorData = await response.text();
                throw new Error(`Token refresh failed: ${response.status} ${errorData}`);
            }

            const tokens = await response.json();
            
            if (!tokens.access_token) {
                throw new Error('No access token in refresh response');
            }

            logDebug('MICROSOFT_GRAPH', 'Successfully refreshed access token');
            return tokens;

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error refreshing access token:', error);
            throw error;
        }
    }

    /**
     * Check for calendar conflicts during a specific time range
     */
    async checkForConflicts(organizationId, userId, startTime, endTime) {
        try {
            // Get stored tokens
            const integrationService = new CalendarIntegrationService();
            const tokens = await integrationService.getCalendarTokens(organizationId, userId, 'microsoft');
            
            if (!tokens) {
                logDebug('MICROSOFT_GRAPH', 'No Microsoft Graph tokens found for conflict check');
                return [];
            }

            // Ensure tokens are valid
            const validTokens = await this.ensureValidTokens(tokens, organizationId, userId);

            // Get events in the specified time range
            const events = await this.getCalendarEvents(validTokens.access_token, startTime, endTime);

            // Filter for busy events (not free/tentative)
            const conflicts = events.filter(event => {
                const showAs = event.showAs || 'busy';
                return showAs === 'busy' || showAs === 'outOfOffice';
            });

            logDebug('MICROSOFT_GRAPH', `Found ${conflicts.length} potential conflicts for user ${userId}`);
            return conflicts;

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error checking for conflicts:', error);
            return []; // Return empty array on error to not block scheduling
        }
    }

    /**
     * Disconnect Microsoft Graph calendar integration
     */
    async disconnect(organizationId, userId) {
        try {
            const integrationService = new CalendarIntegrationService();
            await integrationService.removeCalendarIntegration(organizationId, userId, 'microsoft');
            
            logInfo('MICROSOFT_GRAPH', `Disconnected Microsoft Graph calendar for user ${userId} in organization ${organizationId}`);
            return { success: true };

        } catch (error) {
            logError('MICROSOFT_GRAPH', 'Error disconnecting Microsoft Graph calendar:', error);
            throw error;
        }
    }
}

export default MicrosoftGraphCalendarService;