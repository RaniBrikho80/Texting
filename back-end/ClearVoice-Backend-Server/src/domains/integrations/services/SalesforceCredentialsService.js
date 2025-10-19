import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { logInfo, logError, logWarn, logDebug } from '../../../../logger.js';

/**
 * SalesforceCredentialsService
 * Manages organization-scoped Salesforce OAuth credentials with encryption
 */
class SalesforceCredentialsService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // Get encryption key from environment - REQUIRED for production
        if (!process.env.SALESFORCE_ENCRYPTION_KEY) {
            const error = 'SALESFORCE_ENCRYPTION_KEY is required but not set in environment variables. Set a 64-character hexadecimal key (32 bytes).';
            logError('SalesforceCredentialsService', error);
            throw new Error(error);
        }
        
        this.encryptionKey = process.env.SALESFORCE_ENCRYPTION_KEY.trim();
        
        // Validate encryption key length (must be at least 32 characters for sufficient entropy)
        if (this.encryptionKey.length < 32) {
            const error = 'SALESFORCE_ENCRYPTION_KEY must be at least 32 characters long. Generate a secure key with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"';
            logError('SalesforceCredentialsService', error);
            throw new Error(error);
        }
        
        // If the key is not exactly 64 hex characters, pad/hash it to ensure consistent 32-byte length
        if (!/^[0-9a-fA-F]{64}$/.test(this.encryptionKey)) {
            // Use SHA-256 to derive a consistent 32-byte key from the input
            const hash = crypto.createHash('sha256');
            hash.update(this.encryptionKey);
            this.encryptionKey = hash.digest('hex');
            logInfo('SalesforceCredentialsService', 'Encryption key normalized to 64-character hex format');
        } else {
            logInfo('SalesforceCredentialsService', 'Encryption key validated successfully');
        }
    }

    /**
     * Encrypt sensitive data using AES-256-GCM
     */
    encrypt(text) {
        try {
            const iv = crypto.randomBytes(16);
            const key = Buffer.from(this.encryptionKey, 'hex').slice(0, 32);
            const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
            
            let encrypted = cipher.update(text, 'utf8', 'hex');
            encrypted += cipher.final('hex');
            
            const authTag = cipher.getAuthTag();
            
            // Return format: iv:authTag:encryptedData
            return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
        } catch (error) {
            logError('SalesforceCredentialsService', 'Encryption failed', error);
            throw new Error('Failed to encrypt credentials');
        }
    }

    /**
     * Decrypt sensitive data
     */
    decrypt(encryptedText) {
        try {
            const parts = encryptedText.split(':');
            if (parts.length !== 3) {
                throw new Error('Invalid encrypted format');
            }
            
            const iv = Buffer.from(parts[0], 'hex');
            const authTag = Buffer.from(parts[1], 'hex');
            const encrypted = parts[2];
            
            const key = Buffer.from(this.encryptionKey, 'hex').slice(0, 32);
            const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
            decipher.setAuthTag(authTag);
            
            let decrypted = decipher.update(encrypted, 'hex', 'utf8');
            decrypted += decipher.final('utf8');
            
            return decrypted;
        } catch (error) {
            logError('SalesforceCredentialsService', 'Decryption failed', error);
            throw new Error('Failed to decrypt credentials');
        }
    }

    /**
     * Save Salesforce credentials for an organization
     */
    async saveCredentials(organizationId, credentials) {
        try {
            logInfo('SalesforceCredentialsService', 'Saving credentials', { organizationId });

            const {
                instanceUrl,
                clientId,
                clientSecret,
                accessToken,
                refreshToken,
                expiresAt
            } = credentials;

            // Validate required fields
            if (!instanceUrl || !clientId || !clientSecret) {
                throw new Error('Missing required credentials: instanceUrl, clientId, clientSecret');
            }

            // Encrypt sensitive fields
            const encryptedData = {
                salesforce_instance_url: instanceUrl,
                salesforce_client_id: this.encrypt(clientId),
                salesforce_client_secret: this.encrypt(clientSecret),
                salesforce_access_token: accessToken ? this.encrypt(accessToken) : null,
                salesforce_refresh_token: refreshToken ? this.encrypt(refreshToken) : null,
                token_expires_at: expiresAt || null,
                is_active: true,
                last_connection_test_status: 'pending'
            };

            // Upsert credentials (insert or update if exists)
            const { data, error } = await this.supabase
                .from('salesforce_credentials')
                .upsert({
                    organization_id: organizationId,
                    ...encryptedData,
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: 'organization_id'
                })
                .select()
                .single();

            if (error) throw error;

            logInfo('SalesforceCredentialsService', 'Credentials saved successfully', { organizationId });
            return { success: true, credentials: data };
        } catch (error) {
            logError('SalesforceCredentialsService', 'Failed to save credentials', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Get decrypted credentials for an organization
     */
    async getCredentials(organizationId) {
        try {
            logDebug('SalesforceCredentialsService', 'Fetching credentials', { organizationId });

            const { data, error } = await this.supabase
                .from('salesforce_credentials')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    // No credentials found
                    return { success: false, error: 'No Salesforce credentials found for this organization' };
                }
                throw error;
            }

            // Decrypt sensitive fields
            const decryptedCredentials = {
                id: data.id,
                organizationId: data.organization_id,
                instanceUrl: data.salesforce_instance_url,
                clientId: this.decrypt(data.salesforce_client_id),
                clientSecret: this.decrypt(data.salesforce_client_secret),
                accessToken: data.salesforce_access_token ? this.decrypt(data.salesforce_access_token) : null,
                refreshToken: data.salesforce_refresh_token ? this.decrypt(data.salesforce_refresh_token) : null,
                tokenExpiresAt: data.token_expires_at,
                isActive: data.is_active,
                lastConnectionTest: {
                    testedAt: data.last_connection_test_at,
                    status: data.last_connection_test_status,
                    errorMessage: data.connection_error_message
                }
            };

            logDebug('SalesforceCredentialsService', 'Credentials retrieved successfully', { organizationId });
            return { success: true, credentials: decryptedCredentials };
        } catch (error) {
            logError('SalesforceCredentialsService', 'Failed to get credentials', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Update access token after refresh
     */
    async updateAccessToken(organizationId, accessToken, expiresAt) {
        try {
            logInfo('SalesforceCredentialsService', 'Updating access token', { organizationId });

            const { error } = await this.supabase
                .from('salesforce_credentials')
                .update({
                    salesforce_access_token: this.encrypt(accessToken),
                    token_expires_at: expiresAt,
                    updated_at: new Date().toISOString()
                })
                .eq('organization_id', organizationId);

            if (error) throw error;

            logInfo('SalesforceCredentialsService', 'Access token updated successfully', { organizationId });
            return { success: true };
        } catch (error) {
            logError('SalesforceCredentialsService', 'Failed to update access token', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Refresh OAuth access token using refresh token
     */
    async refreshAccessToken(organizationId) {
        try {
            logInfo('SalesforceCredentialsService', 'Refreshing access token', { organizationId });

            // Get current credentials
            const credResult = await this.getCredentials(organizationId);
            if (!credResult.success) {
                throw new Error(credResult.error);
            }

            const { instanceUrl, clientId, clientSecret, refreshToken } = credResult.credentials;

            if (!refreshToken) {
                throw new Error('No refresh token available');
            }

            // Call Salesforce OAuth token endpoint
            const tokenEndpoint = `${instanceUrl}/services/oauth2/token`;
            const params = new URLSearchParams({
                grant_type: 'refresh_token',
                client_id: clientId,
                client_secret: clientSecret,
                refresh_token: refreshToken
            });

            const response = await fetch(tokenEndpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: params.toString()
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(`Salesforce OAuth error: ${errorData.error_description || errorData.error}`);
            }

            const tokenData = await response.json();

            // Calculate expiration time (Salesforce typically returns tokens valid for 2 hours)
            const expiresAt = new Date(Date.now() + (tokenData.expires_in || 7200) * 1000).toISOString();

            // Update token in database
            await this.updateAccessToken(organizationId, tokenData.access_token, expiresAt);

            logInfo('SalesforceCredentialsService', 'Access token refreshed successfully', { organizationId });
            return {
                success: true,
                accessToken: tokenData.access_token,
                expiresAt
            };
        } catch (error) {
            logError('SalesforceCredentialsService', 'Failed to refresh access token', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Test Salesforce connection
     */
    async testConnection(organizationId) {
        try {
            logInfo('SalesforceCredentialsService', 'Testing Salesforce connection', { organizationId });

            const credResult = await this.getCredentials(organizationId);
            if (!credResult.success) {
                throw new Error(credResult.error);
            }

            const { instanceUrl, accessToken } = credResult.credentials;

            if (!accessToken) {
                throw new Error('No access token available');
            }

            // Test connection by querying Salesforce API
            const response = await fetch(`${instanceUrl}/services/data/v58.0/sobjects`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });

            if (response.status === 401) {
                // Token expired, try to refresh
                logInfo('SalesforceCredentialsService', 'Token expired, attempting refresh', { organizationId });
                const refreshResult = await this.refreshAccessToken(organizationId);
                if (!refreshResult.success) {
                    throw new Error('Token expired and refresh failed');
                }
                // Retry with new token
                return await this.testConnection(organizationId);
            }

            if (!response.ok) {
                throw new Error(`Salesforce API error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json();

            // Update connection test status
            await this.supabase
                .from('salesforce_credentials')
                .update({
                    last_connection_test_at: new Date().toISOString(),
                    last_connection_test_status: 'success',
                    connection_error_message: null
                })
                .eq('organization_id', organizationId);

            logInfo('SalesforceCredentialsService', 'Connection test successful', { 
                organizationId,
                objectsAvailable: data.sobjects?.length 
            });

            return {
                success: true,
                message: 'Successfully connected to Salesforce',
                objectsAvailable: data.sobjects?.length || 0
            };
        } catch (error) {
            logError('SalesforceCredentialsService', 'Connection test failed', { organizationId, error });

            // Update connection test status
            await this.supabase
                .from('salesforce_credentials')
                .update({
                    last_connection_test_at: new Date().toISOString(),
                    last_connection_test_status: 'failed',
                    connection_error_message: error.message
                })
                .eq('organization_id', organizationId);

            return { success: false, error: error.message };
        }
    }

    /**
     * Delete credentials for an organization
     */
    async deleteCredentials(organizationId) {
        try {
            logInfo('SalesforceCredentialsService', 'Deleting credentials', { organizationId });

            const { error } = await this.supabase
                .from('salesforce_credentials')
                .delete()
                .eq('organization_id', organizationId);

            if (error) throw error;

            logInfo('SalesforceCredentialsService', 'Credentials deleted successfully', { organizationId });
            return { success: true };
        } catch (error) {
            logError('SalesforceCredentialsService', 'Failed to delete credentials', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Check if access token is expired or about to expire
     */
    isTokenExpired(expiresAt) {
        if (!expiresAt) return true;
        
        const expirationTime = new Date(expiresAt).getTime();
        const now = Date.now();
        const fiveMinutes = 5 * 60 * 1000;
        
        // Consider expired if within 5 minutes of expiration
        return (expirationTime - now) < fiveMinutes;
    }

    /**
     * Get valid access token, refreshing if necessary
     */
    async getValidAccessToken(organizationId) {
        try {
            const credResult = await this.getCredentials(organizationId);
            if (!credResult.success) {
                throw new Error(credResult.error);
            }

            const { accessToken, tokenExpiresAt } = credResult.credentials;

            // Check if token needs refresh
            if (this.isTokenExpired(tokenExpiresAt)) {
                logInfo('SalesforceCredentialsService', 'Token expired or expiring soon, refreshing', { organizationId });
                const refreshResult = await this.refreshAccessToken(organizationId);
                if (!refreshResult.success) {
                    throw new Error('Failed to refresh token: ' + refreshResult.error);
                }
                return { success: true, accessToken: refreshResult.accessToken };
            }

            return { success: true, accessToken };
        } catch (error) {
            logError('SalesforceCredentialsService', 'Failed to get valid access token', { organizationId, error });
            return { success: false, error: error.message };
        }
    }
}

export default new SalesforceCredentialsService();
