import express from 'express';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { logInfo, logError, logWarn, logDebug } from '../../../../logger.js';
import SalesforceCredentialsService from '../services/SalesforceCredentialsService.js';
import SalesforceIntegrationsService from '../services/SalesforceIntegrationsService.js';
import SalesforceSubmissionsService from '../services/SalesforceSubmissionsService.js';
import SalesforceApiService from '../services/SalesforceApiService.js';

const router = express.Router();

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Generate PKCE code verifier and challenge
 * @returns {Object} { codeVerifier, codeChallenge }
 */
function generatePKCE() {
    // Generate a random code verifier (43-128 characters)
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    
    // Create SHA-256 hash of the verifier
    const hash = crypto.createHash('sha256').update(codeVerifier).digest();
    
    // Base64url encode the hash to create the challenge
    const codeChallenge = hash.toString('base64url');
    
    return { codeVerifier, codeChallenge };
}

/**
 * Store PKCE verifier in database with 10-minute expiration
 * @param {string} organizationId 
 * @param {string} codeVerifier 
 * @param {string} state 
 */
async function storePKCEVerifier(organizationId, codeVerifier, state) {
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now
    
    // Delete any existing sessions for this organization
    await supabaseServiceRole
        .from('oauth_sessions')
        .delete()
        .eq('organization_id', organizationId);
    
    // Insert new session
    const { error } = await supabaseServiceRole
        .from('oauth_sessions')
        .insert({
            organization_id: organizationId,
            code_verifier: codeVerifier,
            state: state,
            expires_at: expiresAt.toISOString()
        });
    
    if (error) {
        throw new Error(`Failed to store PKCE verifier: ${error.message}`);
    }
}

/**
 * Retrieve and delete PKCE verifier from database
 * @param {string} organizationId 
 * @returns {string|null} codeVerifier or null if not found/expired
 */
async function retrievePKCEVerifier(organizationId) {
    // Fetch and delete in one operation
    const { data, error } = await supabaseServiceRole
        .from('oauth_sessions')
        .select('code_verifier, expires_at')
        .eq('organization_id', organizationId)
        .single();
    
    if (error || !data) {
        return null;
    }
    
    // Check if expired
    if (new Date(data.expires_at) < new Date()) {
        // Delete expired session
        await supabaseServiceRole
            .from('oauth_sessions')
            .delete()
            .eq('organization_id', organizationId);
        return null;
    }
    
    // Delete the session (one-time use)
    await supabaseServiceRole
        .from('oauth_sessions')
        .delete()
        .eq('organization_id', organizationId);
    
    return data.code_verifier;
}

/**
 * POST /api/v1/salesforce/admin/connect
 * Initiate Salesforce OAuth connection for an organization
 * Returns the OAuth authorization URL for the user to visit
 */
router.post('/connect', async (req, res) => {
    try {
        const { organizationId, clientId, clientSecret, instanceUrl } = req.body;

        if (!organizationId || !clientId || !clientSecret || !instanceUrl) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['organizationId', 'clientId', 'clientSecret', 'instanceUrl']
            });
        }

        // Store credentials (they will be encrypted automatically)
        const result = await SalesforceCredentialsService.saveCredentials(
            organizationId,
            {
                instanceUrl,
                clientId,
                clientSecret
            }
        );

        if (!result.success) {
            return res.status(500).json({
                error: 'Failed to store credentials',
                message: result.error
            });
        }

        // Generate PKCE parameters
        const { codeVerifier, codeChallenge } = generatePKCE();
        
        // Generate OAuth authorization URL with PKCE
        const callbackUrl = `${process.env.APP_BASE_URL || 'https://app.lojiq.ai'}/api/v1/salesforce/admin/callback`;
        const state = Buffer.from(JSON.stringify({ organizationId })).toString('base64');
        
        // Store code verifier in database (expires in 10 minutes)
        await storePKCEVerifier(organizationId, codeVerifier, state);
        
        const authUrl = `${instanceUrl}/services/oauth2/authorize?` +
            `response_type=code&` +
            `client_id=${encodeURIComponent(clientId)}&` +
            `redirect_uri=${encodeURIComponent(callbackUrl)}&` +
            `state=${state}&` +
            `code_challenge=${codeChallenge}&` +
            `code_challenge_method=S256&` +
            `prompt=consent`;

        logInfo('SalesforceAdminRoutes', 'OAuth connection initiated with PKCE (stored in DB)', { organizationId });

        res.json({
            success: true,
            authorizationUrl: authUrl,
            message: 'Please visit the authorization URL to complete the Salesforce connection'
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Connect error', { error });
        res.status(500).json({
            error: 'Failed to initiate connection',
            message: error.message
        });
    }
});

/**
 * GET /api/v1/salesforce/admin/callback
 * OAuth callback endpoint - receives authorization code from Salesforce
 * Exchanges code for access/refresh tokens
 */
router.get('/callback', async (req, res) => {
    try {
        const { code, state, error, error_description } = req.query;

        // Handle OAuth errors from Salesforce
        if (error) {
            logError('SalesforceAdminRoutes', 'OAuth error from Salesforce', { 
                error,
                error_description,
                state 
            });
            return res.send(`
                <html>
                    <head><title>Salesforce Connection Error</title></head>
                    <body style="font-family: Arial; padding: 50px; text-align: center;">
                        <h1 style="color: red;">✗ Salesforce Connection Failed</h1>
                        <p style="font-size: 18px; color: #666;"><strong>Error:</strong> ${error}</p>
                        <p style="font-size: 16px; color: #666;">${error_description || 'No description provided'}</p>
                        <div style="margin-top: 30px; padding: 20px; background: #f5f5f5; border-radius: 8px; text-align: left;">
                            <h3>Common Solutions:</h3>
                            <ul>
                                <li><strong>Invalid Client ID:</strong> Make sure the Client ID matches your Salesforce Connected App's Consumer Key</li>
                                <li><strong>Redirect URI Mismatch:</strong> Verify your Salesforce Connected App has this callback URL: <code>https://app.lojiq.ai/api/v1/salesforce/admin/callback</code></li>
                                <li><strong>App Not Approved:</strong> Wait 2-10 minutes after creating the Connected App for Salesforce to activate it</li>
                            </ul>
                        </div>
                        <p style="margin-top: 30px;">You can close this window and try again.</p>
                    </body>
                </html>
            `);
        }

        if (!code || !state) {
            return res.status(400).send('Missing code or state parameter');
        }

        // Decode state to get organization ID
        const { organizationId } = JSON.parse(Buffer.from(state, 'base64').toString('utf-8'));

        // Retrieve stored PKCE verifier from database (one-time use)
        const codeVerifier = await retrievePKCEVerifier(organizationId);
        if (!codeVerifier) {
            logError('SalesforceAdminRoutes', 'PKCE verifier not found or expired', { organizationId });
            return res.status(400).send(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Salesforce Connection Failed</title>
                    <style>
                        body { font-family: Arial, sans-serif; padding: 40px; text-align: center; }
                        h1 { color: #c41e3a; }
                        p { color: #666; margin: 20px 0; }
                        .instructions { background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 30px auto; max-width: 600px; }
                        .button { display: inline-block; padding: 12px 24px; background: #0070f3; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }
                    </style>
                </head>
                <body>
                    <h1>⚠️ OAuth Session Expired</h1>
                    <p>Your connection session has expired. This can happen if you waited too long to authorize.</p>
                    <div class="instructions">
                        <strong>Please try again:</strong>
                        <ol style="text-align: left;">
                            <li>Go back to the Integrations page</li>
                            <li>Click "Connect Salesforce" again</li>
                            <li>Complete the authorization within 10 minutes</li>
                        </ol>
                    </div>
                    <a href="https://app.lojiq.ai/admin" class="button">Return to Dashboard</a>
                    <script>
                        // Auto-close after 3 seconds if opened in popup
                        if (window.opener) {
                            setTimeout(() => window.close(), 3000);
                        }
                    </script>
                </body>
                </html>
            `);
        }

        // Get stored credentials
        const credResult = await SalesforceCredentialsService.getCredentials(organizationId);
        if (!credResult.success) {
            return res.status(500).send('Failed to retrieve credentials');
        }

        const { clientId, clientSecret, instanceUrl } = credResult.credentials;

        // Exchange authorization code for tokens with PKCE verifier
        const callbackUrl = `${process.env.APP_BASE_URL || 'https://app.lojiq.ai'}/api/v1/salesforce/admin/callback`;
        
        const tokenResponse = await fetch(`${instanceUrl}/services/oauth2/token`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: new URLSearchParams({
                grant_type: 'authorization_code',
                code,
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: callbackUrl,
                code_verifier: codeVerifier
            })
        });

        if (!tokenResponse.ok) {
            const errorData = await tokenResponse.text();
            logError('SalesforceAdminRoutes', 'Token exchange failed', { 
                status: tokenResponse.status,
                error: errorData,
                organizationId
            });
            
            // Try to parse error message from Salesforce
            let errorMessage = 'Failed to exchange authorization code for tokens';
            try {
                const errorJson = JSON.parse(errorData);
                errorMessage = errorJson.error_description || errorJson.error || errorMessage;
            } catch (e) {
                // If not JSON, use the raw error data
                errorMessage = errorData || errorMessage;
            }
            
            return res.status(500).send(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Salesforce Connection Failed</title>
                    <style>
                        body { font-family: Arial, sans-serif; padding: 40px; text-align: center; }
                        h1 { color: #c41e3a; }
                        p { color: #666; margin: 20px 0; }
                        .error { background: #fee; padding: 20px; border-radius: 8px; margin: 30px auto; max-width: 600px; border: 1px solid #fcc; }
                        .error-details { font-family: monospace; font-size: 12px; color: #c00; margin-top: 10px; }
                        .button { display: inline-block; padding: 12px 24px; background: #0070f3; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }
                    </style>
                </head>
                <body>
                    <h1>✗ Salesforce Connection Failed</h1>
                    <div class="error">
                        <strong>Error from Salesforce:</strong>
                        <div class="error-details">${errorMessage}</div>
                    </div>
                    <p>Status Code: ${tokenResponse.status}</p>
                    <a href="https://app.lojiq.ai/admin" class="button">Return to Dashboard</a>
                    <script>
                        // Auto-close after 5 seconds if opened in popup
                        if (window.opener) {
                            setTimeout(() => window.close(), 5000);
                        }
                    </script>
                </body>
                </html>
            `);
        }

        const tokenData = await tokenResponse.json();
        const { access_token, refresh_token, instance_url } = tokenData;

        // Log the token response for debugging (excluding sensitive tokens)
        logInfo('SalesforceAdminRoutes', 'Token exchange response received', {
            organizationId,
            hasAccessToken: !!access_token,
            hasRefreshToken: !!refresh_token,
            instanceUrl: instance_url,
            tokenType: tokenData.token_type,
            scope: tokenData.scope
        });

        // CRITICAL: Validate that Salesforce returned a refresh token
        if (!refresh_token) {
            logError('SalesforceAdminRoutes', 'MISSING REFRESH TOKEN - Salesforce did not return a refresh token', {
                organizationId,
                tokenDataKeys: Object.keys(tokenData),
                scope: tokenData.scope,
                hint: 'Check Connected App OAuth scopes - must include "Perform requests at any time (refresh_token, offline_access)" AND uncheck "Require Secret for Web Server Flow"'
            });
            
            return res.status(500).send(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Salesforce Configuration Error</title>
                    <style>
                        body { font-family: Arial, sans-serif; padding: 40px; max-width: 800px; margin: 0 auto; }
                        h1 { color: #c41e3a; }
                        .error { background: #fee; padding: 20px; border-radius: 8px; margin: 30px 0; border: 1px solid #fcc; }
                        .fix-steps { background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 30px 0; }
                        .fix-steps ol { text-align: left; line-height: 1.8; }
                        .fix-steps li { margin: 10px 0; }
                        .highlight { background: #ffe; padding: 2px 6px; border: 1px solid #ee6; border-radius: 3px; font-family: monospace; }
                        .checkbox { color: #0a0; font-weight: bold; }
                        .unchecked { color: #c00; font-weight: bold; }
                        .button { display: inline-block; padding: 12px 24px; background: #0070f3; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }
                    </style>
                </head>
                <body>
                    <h1>⚠️ Salesforce Connected App Misconfigured</h1>
                    <div class="error">
                        <strong>Error:</strong> Salesforce did not return a refresh token.<br>
                        This means your Connected App is not configured correctly for OAuth.
                    </div>
                    
                    <div class="fix-steps">
                        <h2>How to Fix This:</h2>
                        <ol>
                            <li>In Salesforce, go to <strong>Setup → Apps → App Manager</strong></li>
                            <li>Find your Connected App and click <strong>Edit</strong></li>
                            <li>Scroll to <strong>OAuth Settings</strong> section</li>
                            <li>Under <strong>Selected OAuth Scopes</strong>, make sure you have:
                                <ul>
                                    <li><span class="checkbox">✓</span> <strong>Full access (full)</strong></li>
                                    <li><span class="checkbox">✓</span> <strong>Perform requests at any time (refresh_token, offline_access)</strong> ← CRITICAL!</li>
                                </ul>
                            </li>
                            <li>Make sure this checkbox is <span class="unchecked">UNCHECKED</span>:
                                <ul>
                                    <li><span class="unchecked">☐</span> Require Secret for Web Server Flow</li>
                                </ul>
                            </li>
                            <li>Make sure this checkbox is <span class="checkbox">CHECKED</span>:
                                <ul>
                                    <li><span class="checkbox">☑</span> Require Proof Key for Code Exchange (PKCE) Extension for Supported Authorization Flows</li>
                                </ul>
                            </li>
                            <li>Click <strong>Save</strong></li>
                            <li><strong>Wait 2-10 minutes</strong> for Salesforce to activate changes</li>
                            <li>Go back to lojiq and try connecting again</li>
                        </ol>
                    </div>
                    
                    <p><strong>Note:</strong> The "offline_access" scope is what allows lojiq to access Salesforce even when you're not logged in. Without it, the connection will fail.</p>
                    
                    <a href="https://app.lojiq.ai/admin" class="button">Return to Dashboard</a>
                    <script>
                        // Auto-close after 30 seconds if opened in popup
                        if (window.opener) {
                            setTimeout(() => window.close(), 30000);
                        }
                    </script>
                </body>
                </html>
            `);
        }

        // Calculate token expiration (typically 2 hours for Salesforce)
        const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

        // Update credentials with tokens
        const updateResult = await SalesforceCredentialsService.saveCredentials(
            organizationId,
            {
                instanceUrl: instance_url || instanceUrl,
                clientId,
                clientSecret,
                accessToken: access_token,
                refreshToken: refresh_token,
                expiresAt
            }
        );

        if (!updateResult.success) {
            logError('SalesforceAdminRoutes', 'Failed to update tokens', { 
                organizationId,
                error: updateResult.error 
            });
            return res.status(500).send('Failed to store tokens');
        }

        logInfo('SalesforceAdminRoutes', 'OAuth connection completed', { organizationId });

        // Redirect to success page
        res.send(`
            <html>
                <head><title>Salesforce Connected</title></head>
                <body style="font-family: Arial; padding: 50px; text-align: center;">
                    <h1 style="color: green;">✓ Salesforce Connected Successfully!</h1>
                    <p>Your organization is now connected to Salesforce.</p>
                    <p>You can close this window and return to lojiq.</p>
                </body>
            </html>
        `);
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Callback error', { error });
        res.status(500).send(`
            <html>
                <head><title>Connection Failed</title></head>
                <body style="font-family: Arial; padding: 50px; text-align: center;">
                    <h1 style="color: red;">✗ Connection Failed</h1>
                    <p>${error.message}</p>
                    <p>Please try again or contact support.</p>
                </body>
            </html>
        `);
    }
});

/**
 * DELETE /api/v1/salesforce/admin/disconnect
 * Disconnect Salesforce integration for an organization
 */
router.delete('/disconnect', async (req, res) => {
    try {
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                error: 'organizationId is required'
            });
        }

        const result = await SalesforceCredentialsService.deleteCredentials(organizationId);

        if (!result.success) {
            return res.status(500).json({
                error: 'Failed to disconnect',
                message: result.error
            });
        }

        logInfo('SalesforceAdminRoutes', 'Salesforce disconnected', { organizationId });

        res.json({
            success: true,
            message: 'Salesforce integration disconnected successfully'
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Disconnect error', { error });
        res.status(500).json({
            error: 'Failed to disconnect',
            message: error.message
        });
    }
});

/**
 * GET /api/v1/salesforce/admin/status
 * Get Salesforce connection status for an organization
 */
router.get('/status', async (req, res) => {
    try {
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                error: 'organizationId is required'
            });
        }

        const result = await SalesforceCredentialsService.getCredentials(organizationId);

        if (!result.success) {
            return res.json({
                connected: false,
                message: 'No Salesforce connection found'
            });
        }

        const { credentials } = result;

        // Test connection
        const testResult = await SalesforceApiService.query(
            organizationId,
            'SELECT Id FROM User LIMIT 1'
        );

        res.json({
            connected: true,
            instanceUrl: credentials.instanceUrl,
            tokenExpiry: credentials.tokenExpiresAt,
            connectionStatus: testResult.success ? 'active' : 'error',
            lastError: testResult.success ? null : testResult.error
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Status check error', { error });
        res.status(500).json({
            error: 'Failed to check status',
            message: error.message
        });
    }
});

/**
 * POST /api/v1/salesforce/admin/integrations
 * Create or update Salesforce integration for an AI agent
 */
router.post('/integrations', async (req, res) => {
    try {
        const { organizationId, agentId, config } = req.body;

        if (!organizationId || !agentId || !config) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['organizationId', 'agentId', 'config']
            });
        }

        const result = await SalesforceIntegrationsService.createOrUpdateIntegration(
            organizationId,
            agentId,
            config
        );

        if (!result.success) {
            return res.status(500).json({
                error: 'Failed to create/update integration',
                message: result.error
            });
        }

        res.json({
            success: true,
            integration: result.integration
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Create integration error', { error });
        res.status(500).json({
            error: 'Failed to create/update integration',
            message: error.message
        });
    }
});

/**
 * GET /api/v1/salesforce/admin/integrations
 * Get all Salesforce integrations for an organization
 */
router.get('/integrations', async (req, res) => {
    try {
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                error: 'organizationId is required'
            });
        }

        const result = await SalesforceIntegrationsService.getOrganizationIntegrations(organizationId);

        if (!result.success) {
            return res.status(500).json({
                error: 'Failed to get integrations',
                message: result.error
            });
        }

        res.json({
            success: true,
            integrations: result.integrations
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Get integrations error', { error });
        res.status(500).json({
            error: 'Failed to get integrations',
            message: error.message
        });
    }
});

/**
 * DELETE /api/v1/salesforce/admin/integrations/:integrationId
 * Delete a Salesforce integration
 */
router.delete('/integrations/:integrationId', async (req, res) => {
    try {
        const { integrationId } = req.params;

        const result = await SalesforceIntegrationsService.deleteIntegration(integrationId);

        if (!result.success) {
            return res.status(500).json({
                error: 'Failed to delete integration',
                message: result.error
            });
        }

        res.json({
            success: true,
            message: 'Integration deleted successfully'
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Delete integration error', { error });
        res.status(500).json({
            error: 'Failed to delete integration',
            message: error.message
        });
    }
});

/**
 * GET /api/v1/salesforce/admin/submissions
 * Get Salesforce submissions with filters and pagination
 */
router.get('/submissions', async (req, res) => {
    try {
        const {
            organizationId,
            status,
            agentId,
            startDate,
            endDate,
            limit = 50,
            offset = 0
        } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                error: 'organizationId is required'
            });
        }

        const result = await SalesforceSubmissionsService.getOrganizationSubmissions(
            organizationId,
            {
                status,
                agentId,
                startDate,
                endDate,
                limit: parseInt(limit),
                offset: parseInt(offset)
            }
        );

        if (!result.success) {
            return res.status(500).json({
                error: 'Failed to get submissions',
                message: result.error
            });
        }

        res.json({
            success: true,
            submissions: result.submissions,
            total: result.total,
            limit: result.limit,
            offset: result.offset
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Get submissions error', { error });
        res.status(500).json({
            error: 'Failed to get submissions',
            message: error.message
        });
    }
});

/**
 * GET /api/v1/salesforce/admin/stats
 * Get Salesforce integration statistics
 */
router.get('/stats', async (req, res) => {
    try {
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                error: 'organizationId is required'
            });
        }

        const [integrationStats, submissionStats] = await Promise.all([
            SalesforceIntegrationsService.getIntegrationStats(organizationId),
            SalesforceSubmissionsService.getSubmissionStats(organizationId, 30)
        ]);

        if (!integrationStats.success || !submissionStats.success) {
            return res.status(500).json({
                error: 'Failed to get statistics',
                message: integrationStats.error || submissionStats.error
            });
        }

        res.json({
            success: true,
            integrations: integrationStats.stats,
            submissions: submissionStats.stats
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Get stats error', { error });
        res.status(500).json({
            error: 'Failed to get statistics',
            message: error.message
        });
    }
});

/**
 * GET /api/v1/salesforce/admin/objects
 * Get available Salesforce objects for field mapping
 */
router.get('/objects', async (req, res) => {
    try {
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                error: 'organizationId is required'
            });
        }

        const result = await SalesforceApiService.getAvailableObjects(organizationId);

        if (!result.success) {
            return res.status(500).json({
                error: 'Failed to get Salesforce objects',
                message: result.error
            });
        }

        res.json({
            success: true,
            objects: result.objects
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Get objects error', { error });
        res.status(500).json({
            error: 'Failed to get Salesforce objects',
            message: error.message
        });
    }
});

/**
 * GET /api/v1/salesforce/admin/objects/:objectType/fields
 * Get fields for a specific Salesforce object
 */
router.get('/objects/:objectType/fields', async (req, res) => {
    try {
        const { objectType } = req.params;
        const { organizationId } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                error: 'organizationId is required'
            });
        }

        const result = await SalesforceApiService.getObjectFields(organizationId, objectType);

        if (!result.success) {
            return res.status(500).json({
                error: 'Failed to get object fields',
                message: result.error
            });
        }

        res.json({
            success: true,
            fields: result.fields
        });
    } catch (error) {
        logError('SalesforceAdminRoutes', 'Get object fields error', { error });
        res.status(500).json({
            error: 'Failed to get object fields',
            message: error.message
        });
    }
});

export default router;
