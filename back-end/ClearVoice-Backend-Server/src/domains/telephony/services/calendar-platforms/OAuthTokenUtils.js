// OAuthTokenUtils.js
// Shared OAuth token storage and encryption utilities for calendar services
// Breaks circular dependency between CalendarIntegrationService and platform services

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../../shared/logger.js';
import { encryptOAuthTokens, decryptOAuthTokens } from '../../../../shared/encryption.js';

// Initialize Supabase client
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for OAuth token utilities');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
});

/**
 * Store OAuth tokens securely with encryption
 */
export async function storeOAuthTokens(organizationId, userId, platform, tokenData, userInfo) {
    try {
        const encryptedTokens = encryptOAuthTokens(tokenData);
        
        const integrationData = {
            organization_id: organizationId,
            user_id: userId,
            platform: platform,
            encrypted_tokens: encryptedTokens,
            email: userInfo.email,
            display_name: userInfo.name,
            is_active: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        const { data, error } = await supabase
            .from('calendar_integrations')
            .upsert(integrationData, {
                onConflict: 'organization_id,platform',
                ignoreDuplicates: false
            })
            .select('id');

        if (error) {
            logError('OAUTH_TOKENS', 'Error storing OAuth tokens:', error);
            return { success: false, error: error.message };
        }

        logInfo('OAUTH_TOKENS', `OAuth tokens stored successfully for ${platform} platform`);
        return { 
            success: true, 
            integrationId: data[0].id,
            platform: platform
        };

    } catch (error) {
        logError('OAUTH_TOKENS', 'Error storing OAuth tokens:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Retrieve and decrypt OAuth tokens
 */
export async function getOAuthTokens(integrationId) {
    try {
        const { data, error } = await supabase
            .from('calendar_integrations')
            .select('*')
            .eq('id', integrationId)
            .eq('is_active', true)
            .single();

        if (error) {
            logError('OAUTH_TOKENS', 'Error retrieving OAuth tokens:', error);
            return { success: false, error: error.message };
        }

        if (!data) {
            return { success: false, error: 'Integration not found or inactive' };
        }

        const decryptedTokens = decryptOAuthTokens(data.encrypted_tokens);
        
        return {
            success: true,
            tokens: decryptedTokens,
            integration: data
        };

    } catch (error) {
        logError('OAUTH_TOKENS', 'Error retrieving OAuth tokens:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Update OAuth tokens with new refresh token
 */
export async function updateOAuthTokens(integrationId, newTokenData) {
    try {
        const encryptedTokens = encryptOAuthTokens(newTokenData);
        
        const { data, error } = await supabase
            .from('calendar_integrations')
            .update({
                encrypted_tokens: encryptedTokens,
                updated_at: new Date().toISOString(),
                last_sync_at: new Date().toISOString()
            })
            .eq('id', integrationId)
            .select('id');

        if (error) {
            logError('OAUTH_TOKENS', 'Error updating OAuth tokens:', error);
            return { success: false, error: error.message };
        }

        logInfo('OAUTH_TOKENS', 'OAuth tokens updated successfully');
        return { success: true, integrationId: data[0].id };

    } catch (error) {
        logError('OAUTH_TOKENS', 'Error updating OAuth tokens:', error);
        return { success: false, error: error.message };
    }
}