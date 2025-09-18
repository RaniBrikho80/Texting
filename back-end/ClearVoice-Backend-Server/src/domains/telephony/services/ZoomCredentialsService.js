import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import crypto from 'crypto';
import axios from 'axios';

/**
 * ZoomCredentialsService - Secure credential management for Zoom API integration
 * 
 * This service provides:
 * - Secure credential storage and retrieval with encryption
 * - Organization-scoped operations ensuring credentials are isolated per organization
 * - CRUD operations for managing Zoom credentials (Account ID, Client ID, Client Secret, Secret Token)
 * - Validation to ensure all required credentials are present before allowing operations
 * - OAuth token management with automatic refresh
 * - Error handling with proper logging using existing logging patterns
 * 
 * @class ZoomCredentialsService
 */
class ZoomCredentialsService {
    constructor() {
        // Initialize Supabase client with fallback for testing
        const supabaseUrl = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTczOTMwNTUyMSwiZXhwIjoyMDU0ODgxNTIxfQ.9uVyS_l0h4NIWRQlhRDQuggOtHBGtZPc8boInaTTKMw';

        try {
            this.supabase = createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } catch (error) {
            logWarn('ZoomCredentialsService', 'Failed to initialize Supabase client', error);
            this.supabase = null;
        }
        
        // Token cache to avoid excessive database queries
        this.tokenCache = new Map();
        this.tokenCacheTTL = 5 * 60 * 1000; // 5 minutes
        
        // Zoom API configuration
        this.zoomApiBase = 'https://api.zoom.us/v2';
        this.zoomOAuthBase = 'https://zoom.us/oauth';
        
        logInfo('ZoomCredentialsService', 'Service initialized');
    }

    /**
     * Store encrypted credentials for an organization
     * @param {string} organizationId - Organization ID
     * @param {Object} credentials - Credential data
     * @param {string} credentials.account_id - Zoom Account ID
     * @param {string} credentials.client_id - OAuth Client ID
     * @param {string} credentials.client_secret - OAuth Client Secret
     * @param {string} credentials.secret_token - Secret Token for webhooks
     * @param {string} [credentials.created_by] - User ID of creator
     * @returns {Promise<Object>} Result object with success status and data
     */
    async setCredentials(organizationId, credentials) {
        try {
            logInfo('ZoomCredentialsService', `Setting credentials for organization ${organizationId}`);

            // Input validation
            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            if (!credentials.account_id || !credentials.client_id || !credentials.client_secret || !credentials.secret_token) {
                throw new Error('All credential fields are required: account_id, client_id, client_secret, secret_token');
            }

            // Prepare credential data for database storage
            const credentialData = {
                organization_id: organizationId,
                zoom_account_id: credentials.account_id.trim(),
                zoom_client_id: credentials.client_id.trim(),
                zoom_client_secret: credentials.client_secret.trim(), // Will be encrypted by database function
                zoom_secret_token: credentials.secret_token.trim(), // Will be encrypted by database function
                api_enabled: true,
                phone_api_enabled: credentials.phone_api_enabled || false,
                team_chat_api_enabled: credentials.team_chat_api_enabled || true, // Default to true for team chat
                webhook_url: credentials.webhook_url || null,
                webhook_verification_token: credentials.webhook_verification_token || null,
                verification_status: 'pending',
                created_by: credentials.created_by || null,
                updated_at: new Date().toISOString()
            };

            // Use database encryption for sensitive fields by calling the encrypt function
            // Note: We'll encrypt in the application layer for better control
            const encryptedClientSecret = await this._encryptValue(credentials.client_secret);
            const encryptedSecretToken = await this._encryptValue(credentials.secret_token);
            
            credentialData.zoom_client_secret = encryptedClientSecret;
            credentialData.zoom_secret_token = encryptedSecretToken;
            
            // Encrypt webhook verification token if provided
            if (credentials.webhook_verification_token) {
                credentialData.webhook_verification_token = await this._encryptValue(credentials.webhook_verification_token);
            }

            const { data, error } = await this.supabase
                .from('zoom_credentials')
                .upsert(credentialData, { onConflict: 'organization_id' })
                .select()
                .single();

            if (error) {
                logError('ZoomCredentialsService', 'Failed to store credentials', error);
                throw new Error(`Failed to store credentials: ${error.message}`);
            }

            // Clear token cache for this organization
            this.tokenCache.delete(organizationId);

            logInfo('ZoomCredentialsService', `Credentials stored successfully for organization ${organizationId}`, {
                credentialId: data.id,
                phoneApiEnabled: data.phone_api_enabled,
                teamChatApiEnabled: data.team_chat_api_enabled
            });

            return { 
                success: true, 
                data: this._sanitizeCredentials(data) 
            };

        } catch (error) {
            logError('ZoomCredentialsService', 'setCredentials failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Retrieve and decrypt credentials for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object|null>} Decrypted credentials or null if not found
     */
    async getCredentials(organizationId) {
        try {
            logDebug('ZoomCredentialsService', `Getting credentials for organization ${organizationId}`);

            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            const { data, error } = await this.supabase
                .from('zoom_credentials')
                .select('*')
                .eq('organization_id', organizationId)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    logDebug('ZoomCredentialsService', `No credentials found for organization ${organizationId}`);
                    return null;
                }
                logError('ZoomCredentialsService', 'Error retrieving credentials', error);
                throw new Error(`Failed to retrieve credentials: ${error.message}`);
            }

            if (!data) {
                return null;
            }

            // Decrypt sensitive fields
            const decryptedCredentials = {
                ...data,
                zoom_client_secret: await this._decryptValue(data.zoom_client_secret),
                zoom_secret_token: await this._decryptValue(data.zoom_secret_token)
            };

            // Decrypt webhook verification token if present
            if (data.webhook_verification_token) {
                decryptedCredentials.webhook_verification_token = await this._decryptValue(data.webhook_verification_token);
            }

            // Decrypt access and refresh tokens if present
            if (data.zoom_access_token) {
                decryptedCredentials.zoom_access_token = await this._decryptValue(data.zoom_access_token);
            }
            if (data.zoom_refresh_token) {
                decryptedCredentials.zoom_refresh_token = await this._decryptValue(data.zoom_refresh_token);
            }

            logDebug('ZoomCredentialsService', `Credentials retrieved and decrypted for organization ${organizationId}`);
            return decryptedCredentials;

        } catch (error) {
            logError('ZoomCredentialsService', 'getCredentials failed', error);
            throw error;
        }
    }

    /**
     * Check if organization has valid credentials configured
     * @param {string} organizationId - Organization ID
     * @returns {Promise<boolean>} True if valid credentials exist
     */
    async hasValidCredentials(organizationId) {
        try {
            logDebug('ZoomCredentialsService', `Checking credential validity for organization ${organizationId}`);

            const credentials = await this.getCredentials(organizationId);
            
            if (!credentials) {
                return false;
            }

            // Check if all required fields are present
            const hasRequiredFields = !!(
                credentials.zoom_account_id &&
                credentials.zoom_client_id &&
                credentials.zoom_client_secret &&
                credentials.zoom_secret_token &&
                credentials.api_enabled
            );

            // Check if credentials are not expired
            const isNotExpired = credentials.verification_status !== 'expired';

            // Check if verification is successful
            const isVerified = credentials.verification_status === 'verified';

            const isValid = hasRequiredFields && isNotExpired && isVerified;

            logDebug('ZoomCredentialsService', `Credential validity check for organization ${organizationId}`, {
                hasRequiredFields,
                isNotExpired,
                isVerified,
                isValid,
                verificationStatus: credentials.verification_status
            });

            return isValid;

        } catch (error) {
            logError('ZoomCredentialsService', 'hasValidCredentials failed', error);
            return false;
        }
    }

    /**
     * Delete credentials for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Result object with success status
     */
    async deleteCredentials(organizationId) {
        try {
            logInfo('ZoomCredentialsService', `Deleting credentials for organization ${organizationId}`);

            if (!organizationId) {
                throw new Error('Organization ID is required');
            }

            const { error } = await this.supabase
                .from('zoom_credentials')
                .delete()
                .eq('organization_id', organizationId);

            if (error) {
                logError('ZoomCredentialsService', 'Error deleting credentials', error);
                throw new Error(`Failed to delete credentials: ${error.message}`);
            }

            // Clear token cache
            this.tokenCache.delete(organizationId);

            logInfo('ZoomCredentialsService', `Credentials deleted successfully for organization ${organizationId}`);
            return { success: true };

        } catch (error) {
            logError('ZoomCredentialsService', 'deleteCredentials failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Test credentials by attempting to authenticate with Zoom API
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Test result with success status and details
     */
    async testCredentials(organizationId) {
        try {
            logInfo('ZoomCredentialsService', `Testing credentials for organization ${organizationId}`);

            const credentials = await this.getCredentials(organizationId);
            if (!credentials) {
                return { 
                    success: false, 
                    error: 'No credentials found for organization',
                    verificationStatus: 'failed'
                };
            }

            // Attempt to get an access token using Server-to-Server OAuth
            const tokenResult = await this._getServerToServerToken(credentials);
            
            if (!tokenResult.success) {
                // Update verification status to failed
                await this._updateVerificationStatus(organizationId, 'failed', {
                    test_error: tokenResult.error,
                    test_timestamp: new Date().toISOString()
                });

                return {
                    success: false,
                    error: tokenResult.error,
                    verificationStatus: 'failed'
                };
            }

            // Test the token by making a simple API call
            const apiTestResult = await this._testZoomApiAccess(tokenResult.accessToken);
            
            if (apiTestResult.success) {
                // Store the access token for future use
                await this._storeAccessToken(organizationId, tokenResult.accessToken, tokenResult.expiresAt);

                // Update verification status to verified
                await this._updateVerificationStatus(organizationId, 'verified', {
                    test_success: true,
                    test_timestamp: new Date().toISOString(),
                    api_features_available: apiTestResult.features
                });

                logInfo('ZoomCredentialsService', `Credentials test successful for organization ${organizationId}`, {
                    features: apiTestResult.features
                });

                return {
                    success: true,
                    verificationStatus: 'verified',
                    features: apiTestResult.features,
                    tokenExpiresAt: tokenResult.expiresAt
                };
            } else {
                await this._updateVerificationStatus(organizationId, 'failed', {
                    api_test_error: apiTestResult.error,
                    test_timestamp: new Date().toISOString()
                });

                return {
                    success: false,
                    error: `API test failed: ${apiTestResult.error}`,
                    verificationStatus: 'failed'
                };
            }

        } catch (error) {
            logError('ZoomCredentialsService', 'testCredentials failed', error);
            
            // Update verification status to failed
            try {
                await this._updateVerificationStatus(organizationId, 'failed', {
                    exception_error: error.message,
                    test_timestamp: new Date().toISOString()
                });
            } catch (updateError) {
                logError('ZoomCredentialsService', 'Failed to update verification status', updateError);
            }

            return { 
                success: false, 
                error: error.message,
                verificationStatus: 'failed'
            };
        }
    }

    /**
     * Get a valid access token for organization (with automatic refresh)
     * @param {string} organizationId - Organization ID
     * @returns {Promise<string|null>} Valid access token or null if unavailable
     */
    async getValidAccessToken(organizationId) {
        try {
            logDebug('ZoomCredentialsService', `Getting valid access token for organization ${organizationId}`);

            // Check cache first
            const cacheKey = `token:${organizationId}`;
            const cachedToken = this.tokenCache.get(cacheKey);
            
            if (cachedToken && cachedToken.expiresAt > new Date()) {
                logDebug('ZoomCredentialsService', `Using cached token for organization ${organizationId}`);
                return cachedToken.accessToken;
            }

            // Get credentials from database
            const credentials = await this.getCredentials(organizationId);
            if (!credentials || !credentials.api_enabled) {
                logWarn('ZoomCredentialsService', `No valid credentials found for organization ${organizationId}`);
                return null;
            }

            // Check if stored token is still valid
            if (credentials.zoom_access_token && credentials.token_expires_at) {
                const expiresAt = new Date(credentials.token_expires_at);
                const bufferTime = 5 * 60 * 1000; // 5 minutes buffer
                
                if (expiresAt.getTime() > Date.now() + bufferTime) {
                    // Token is still valid, cache and return
                    this.tokenCache.set(cacheKey, {
                        accessToken: credentials.zoom_access_token,
                        expiresAt
                    });
                    
                    logDebug('ZoomCredentialsService', `Using stored valid token for organization ${organizationId}`);
                    return credentials.zoom_access_token;
                }
            }

            // Token expired or not present, get new one
            logInfo('ZoomCredentialsService', `Refreshing access token for organization ${organizationId}`);
            const tokenResult = await this._getServerToServerToken(credentials);
            
            if (!tokenResult.success) {
                logError('ZoomCredentialsService', `Failed to refresh token for organization ${organizationId}`, tokenResult.error);
                return null;
            }

            // Store new token in database
            await this._storeAccessToken(organizationId, tokenResult.accessToken, tokenResult.expiresAt);

            // Cache the token
            this.tokenCache.set(cacheKey, {
                accessToken: tokenResult.accessToken,
                expiresAt: tokenResult.expiresAt
            });

            logInfo('ZoomCredentialsService', `Access token refreshed successfully for organization ${organizationId}`);
            return tokenResult.accessToken;

        } catch (error) {
            logError('ZoomCredentialsService', 'getValidAccessToken failed', error);
            return null;
        }
    }

    /**
     * Update credential verification status
     * @param {string} organizationId - Organization ID
     * @param {string} status - Verification status (pending, verified, failed, expired)
     * @param {Object} [errorDetails] - Additional error details
     * @returns {Promise<Object>} Result object
     */
    async updateVerificationStatus(organizationId, status, errorDetails = null) {
        try {
            return await this._updateVerificationStatus(organizationId, status, errorDetails);
        } catch (error) {
            logError('ZoomCredentialsService', 'updateVerificationStatus failed', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get credential status for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Credential status information
     */
    async getCredentialStatus(organizationId) {
        try {
            logDebug('ZoomCredentialsService', `Getting credential status for organization ${organizationId}`);

            const { data, error } = await this.supabase
                .from('zoom_credentials')
                .select(`
                    id,
                    organization_id,
                    zoom_account_id,
                    zoom_client_id,
                    api_enabled,
                    phone_api_enabled,
                    team_chat_api_enabled,
                    webhook_url,
                    verification_status,
                    last_verified_at,
                    token_expires_at,
                    last_token_refresh,
                    refresh_attempts,
                    error_details,
                    created_at,
                    updated_at
                `)
                .eq('organization_id', organizationId)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    return {
                        success: true,
                        data: {
                            hasCredentials: false,
                            verificationStatus: 'not_configured',
                            apiEnabled: false
                        }
                    };
                }
                throw new Error(`Failed to get credential status: ${error.message}`);
            }

            const status = {
                hasCredentials: true,
                credentialId: data.id,
                zoomAccountId: data.zoom_account_id,
                zoomClientId: data.zoom_client_id,
                apiEnabled: data.api_enabled,
                phoneApiEnabled: data.phone_api_enabled,
                teamChatApiEnabled: data.team_chat_api_enabled,
                webhookUrl: data.webhook_url,
                verificationStatus: data.verification_status,
                lastVerifiedAt: data.last_verified_at,
                tokenExpiresAt: data.token_expires_at,
                lastTokenRefresh: data.last_token_refresh,
                refreshAttempts: data.refresh_attempts,
                errorDetails: data.error_details,
                createdAt: data.created_at,
                updatedAt: data.updated_at,
                isValid: await this.hasValidCredentials(organizationId)
            };

            return { success: true, data: status };

        } catch (error) {
            logError('ZoomCredentialsService', 'getCredentialStatus failed', error);
            return { success: false, error: error.message };
        }
    }

    // ====================================
    // PRIVATE HELPER METHODS
    // ====================================

    /**
     * Encrypt a value using AES-256-GCM
     * @private
     * @param {string} value - Value to encrypt
     * @returns {Promise<string>} Encrypted value as JSON string
     */
    async _encryptValue(value) {
        try {
            const encryptionKey = process.env.ZOOM_ENCRYPTION_KEY || 'default-key-change-in-production';
            const algorithm = 'aes-256-gcm';
            
            const salt = crypto.randomBytes(16);
            const key = crypto.pbkdf2Sync(encryptionKey, salt, 100000, 32, 'sha256');
            const iv = crypto.randomBytes(16);
            
            const cipher = crypto.createCipher(algorithm, key);
            let encrypted = cipher.update(value, 'utf8', 'hex');
            encrypted += cipher.final('hex');
            
            const authTag = cipher.getAuthTag();
            
            return JSON.stringify({
                encrypted,
                salt: salt.toString('hex'),
                iv: iv.toString('hex'),
                authTag: authTag.toString('hex'),
                algorithm
            });
        } catch (error) {
            logError('ZoomCredentialsService', 'Encryption failed', error);
            throw new Error('Failed to encrypt credential value');
        }
    }

    /**
     * Decrypt a value using AES-256-GCM
     * @private
     * @param {string} encryptedValue - Encrypted value as JSON string
     * @returns {Promise<string>} Decrypted value
     */
    async _decryptValue(encryptedValue) {
        try {
            if (!encryptedValue) {
                return null;
            }

            const encryptionKey = process.env.ZOOM_ENCRYPTION_KEY || 'default-key-change-in-production';
            
            const encryptedData = JSON.parse(encryptedValue);
            const { encrypted, salt, iv, authTag, algorithm } = encryptedData;
            
            const saltBuffer = Buffer.from(salt, 'hex');
            const ivBuffer = Buffer.from(iv, 'hex');
            const authTagBuffer = Buffer.from(authTag, 'hex');
            
            const key = crypto.pbkdf2Sync(encryptionKey, saltBuffer, 100000, 32, 'sha256');
            
            const decipher = crypto.createDecipher(algorithm, key);
            decipher.setAuthTag(authTagBuffer);
            
            let decrypted = decipher.update(encrypted, 'hex', 'utf8');
            decrypted += decipher.final('utf8');
            
            return decrypted;
        } catch (error) {
            logError('ZoomCredentialsService', 'Decryption failed', error);
            throw new Error('Failed to decrypt credential value');
        }
    }

    /**
     * Get Server-to-Server OAuth token from Zoom
     * @private
     * @param {Object} credentials - Zoom credentials
     * @returns {Promise<Object>} Token result
     */
    async _getServerToServerToken(credentials) {
        try {
            logDebug('ZoomCredentialsService', 'Getting Server-to-Server OAuth token');

            const tokenUrl = 'https://zoom.us/oauth/token';
            const auth = Buffer.from(`${credentials.zoom_client_id}:${credentials.zoom_client_secret}`).toString('base64');

            const response = await axios.post(tokenUrl, 
                'grant_type=account_credentials&account_id=' + encodeURIComponent(credentials.zoom_account_id),
                {
                    headers: {
                        'Authorization': `Basic ${auth}`,
                        'Content-Type': 'application/x-www-form-urlencoded'
                    },
                    timeout: 30000
                }
            );

            if (response.data && response.data.access_token) {
                const expiresAt = new Date(Date.now() + (response.data.expires_in * 1000));
                
                logDebug('ZoomCredentialsService', 'Server-to-Server token obtained successfully', {
                    expiresIn: response.data.expires_in,
                    expiresAt: expiresAt.toISOString()
                });

                return {
                    success: true,
                    accessToken: response.data.access_token,
                    expiresAt,
                    tokenType: response.data.token_type || 'bearer'
                };
            } else {
                return {
                    success: false,
                    error: 'Invalid token response from Zoom'
                };
            }

        } catch (error) {
            logError('ZoomCredentialsService', 'Server-to-Server token request failed', error);
            
            let errorMessage = 'Failed to authenticate with Zoom';
            if (error.response) {
                if (error.response.status === 401) {
                    errorMessage = 'Invalid Zoom credentials - check Account ID, Client ID, and Client Secret';
                } else if (error.response.status === 400) {
                    errorMessage = 'Invalid request parameters for Zoom authentication';
                } else {
                    errorMessage = `Zoom API error: ${error.response.status} - ${error.response.statusText}`;
                }
            } else if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
                errorMessage = 'Unable to connect to Zoom API - check network connectivity';
            }

            return {
                success: false,
                error: errorMessage
            };
        }
    }

    /**
     * Test Zoom API access with a simple API call
     * @private
     * @param {string} accessToken - Access token
     * @returns {Promise<Object>} Test result
     */
    async _testZoomApiAccess(accessToken) {
        try {
            logDebug('ZoomCredentialsService', 'Testing Zoom API access');

            // Test with a simple user info call
            const response = await axios.get('https://api.zoom.us/v2/users/me', {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                timeout: 30000
            });

            if (response.data && response.data.id) {
                const features = [];
                
                // Check available features based on account type
                if (response.data.account_id) features.push('account_access');
                if (response.data.type >= 2) features.push('pro_features');
                
                // Test Team Chat API access
                try {
                    await axios.get('https://api.zoom.us/v2/chat/users/me/channels', {
                        headers: {
                            'Authorization': `Bearer ${accessToken}`,
                            'Content-Type': 'application/json'
                        },
                        timeout: 10000
                    });
                    features.push('team_chat');
                } catch (chatError) {
                    logWarn('ZoomCredentialsService', 'Team Chat API not accessible', chatError.message);
                }

                // Test Phone API access if available
                try {
                    await axios.get('https://api.zoom.us/v2/phone/users', {
                        headers: {
                            'Authorization': `Bearer ${accessToken}`,
                            'Content-Type': 'application/json'
                        },
                        timeout: 10000
                    });
                    features.push('phone_api');
                } catch (phoneError) {
                    logWarn('ZoomCredentialsService', 'Phone API not accessible', phoneError.message);
                }

                logDebug('ZoomCredentialsService', 'Zoom API test successful', { features });
                
                return {
                    success: true,
                    features,
                    userInfo: {
                        id: response.data.id,
                        email: response.data.email,
                        accountId: response.data.account_id,
                        type: response.data.type
                    }
                };
            } else {
                return {
                    success: false,
                    error: 'Invalid response from Zoom API'
                };
            }

        } catch (error) {
            logError('ZoomCredentialsService', 'Zoom API test failed', error);
            
            let errorMessage = 'API test failed';
            if (error.response) {
                if (error.response.status === 401) {
                    errorMessage = 'Access token is invalid or expired';
                } else if (error.response.status === 403) {
                    errorMessage = 'Insufficient permissions for Zoom API access';
                } else {
                    errorMessage = `API error: ${error.response.status} - ${error.response.data?.message || error.response.statusText}`;
                }
            }

            return {
                success: false,
                error: errorMessage
            };
        }
    }

    /**
     * Store access token in database
     * @private
     * @param {string} organizationId - Organization ID
     * @param {string} accessToken - Access token
     * @param {Date} expiresAt - Token expiration time
     * @returns {Promise<void>}
     */
    async _storeAccessToken(organizationId, accessToken, expiresAt) {
        try {
            const encryptedToken = await this._encryptValue(accessToken);
            
            const { error } = await this.supabase
                .from('zoom_credentials')
                .update({
                    zoom_access_token: encryptedToken,
                    token_expires_at: expiresAt.toISOString(),
                    last_token_refresh: new Date().toISOString(),
                    refresh_attempts: 0,
                    updated_at: new Date().toISOString()
                })
                .eq('organization_id', organizationId);

            if (error) {
                throw new Error(`Failed to store access token: ${error.message}`);
            }

            logDebug('ZoomCredentialsService', `Access token stored for organization ${organizationId}`);

        } catch (error) {
            logError('ZoomCredentialsService', 'Failed to store access token', error);
            throw error;
        }
    }

    /**
     * Update verification status in database
     * @private
     * @param {string} organizationId - Organization ID
     * @param {string} status - Verification status
     * @param {Object} [errorDetails] - Error details
     * @returns {Promise<Object>} Update result
     */
    async _updateVerificationStatus(organizationId, status, errorDetails = null) {
        try {
            const updateData = {
                verification_status: status,
                last_verified_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            };

            if (errorDetails) {
                updateData.error_details = errorDetails;
            }

            if (status === 'verified') {
                updateData.error_details = null; // Clear error details on success
            }

            const { data, error } = await this.supabase
                .from('zoom_credentials')
                .update(updateData)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to update verification status: ${error.message}`);
            }

            logDebug('ZoomCredentialsService', `Verification status updated to ${status} for organization ${organizationId}`);
            return { success: true, data: this._sanitizeCredentials(data) };

        } catch (error) {
            logError('ZoomCredentialsService', 'Failed to update verification status', error);
            throw error;
        }
    }

    /**
     * Sanitize credentials for safe return (remove sensitive data)
     * @private
     * @param {Object} credentials - Raw credential data
     * @returns {Object} Sanitized credentials
     */
    _sanitizeCredentials(credentials) {
        if (!credentials) return null;

        return {
            id: credentials.id,
            organization_id: credentials.organization_id,
            zoom_account_id: credentials.zoom_account_id,
            zoom_client_id: credentials.zoom_client_id,
            api_enabled: credentials.api_enabled,
            phone_api_enabled: credentials.phone_api_enabled,
            team_chat_api_enabled: credentials.team_chat_api_enabled,
            webhook_url: credentials.webhook_url,
            verification_status: credentials.verification_status,
            last_verified_at: credentials.last_verified_at,
            token_expires_at: credentials.token_expires_at,
            last_token_refresh: credentials.last_token_refresh,
            refresh_attempts: credentials.refresh_attempts,
            error_details: credentials.error_details,
            created_at: credentials.created_at,
            updated_at: credentials.updated_at,
            created_by: credentials.created_by,
            // Sensitive fields are excluded
            hasClientSecret: !!(credentials.zoom_client_secret),
            hasSecretToken: !!(credentials.zoom_secret_token),
            hasAccessToken: !!(credentials.zoom_access_token)
        };
    }

    /**
     * Check if access token needs refresh
     * @private
     * @param {Object} credentials - Credentials object
     * @returns {boolean} True if token needs refresh
     */
    _needsTokenRefresh(credentials) {
        if (!credentials.zoom_access_token || !credentials.token_expires_at) {
            return true;
        }

        const expiresAt = new Date(credentials.token_expires_at);
        const bufferTime = 5 * 60 * 1000; // 5 minutes buffer
        
        return expiresAt.getTime() <= Date.now() + bufferTime;
    }

    /**
     * Clear token cache for organization
     * @param {string} organizationId - Organization ID
     */
    clearTokenCache(organizationId) {
        const cacheKey = `token:${organizationId}`;
        this.tokenCache.delete(cacheKey);
        logDebug('ZoomCredentialsService', `Token cache cleared for organization ${organizationId}`);
    }

    /**
     * Get cache statistics
     * @returns {Object} Cache statistics
     */
    getCacheStats() {
        return {
            tokenCacheSize: this.tokenCache.size,
            tokenCacheTTL: this.tokenCacheTTL
        };
    }
}

// Export the class and a singleton getter
export { ZoomCredentialsService };

// Lazy singleton instance
let _instance = null;

export default {
    // Get singleton instance (created on first access)
    get instance() {
        if (!_instance) {
            _instance = new ZoomCredentialsService();
        }
        return _instance;
    },
    
    // Delegate methods to singleton instance
    async setCredentials(organizationId, credentials) {
        return this.instance.setCredentials(organizationId, credentials);
    },
    
    async getCredentials(organizationId) {
        return this.instance.getCredentials(organizationId);
    },
    
    async hasValidCredentials(organizationId) {
        return this.instance.hasValidCredentials(organizationId);
    },
    
    async deleteCredentials(organizationId) {
        return this.instance.deleteCredentials(organizationId);
    },
    
    async testCredentials(organizationId) {
        return this.instance.testCredentials(organizationId);
    },
    
    async getValidAccessToken(organizationId) {
        return this.instance.getValidAccessToken(organizationId);
    },
    
    async updateVerificationStatus(organizationId, status, errorDetails) {
        return this.instance.updateVerificationStatus(organizationId, status, errorDetails);
    },
    
    async getCredentialStatus(organizationId) {
        return this.instance.getCredentialStatus(organizationId);
    },
    
    clearTokenCache(organizationId) {
        return this.instance.clearTokenCache(organizationId);
    },
    
    getCacheStats() {
        return this.instance.getCacheStats();
    }
};