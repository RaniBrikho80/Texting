import twilio from 'twilio';
import { createClient } from '@supabase/supabase-js';
import { decrypt } from '../../../shared/encryption.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

class TwilioCPSService {
    constructor() {
        this.masterClient = null;
        this.initializeMasterClient();
    }

    initializeMasterClient() {
        const masterSid = process.env.TWILIO_MASTER_ACCOUNT_SID;
        const masterToken = process.env.TWILIO_MASTER_AUTH_TOKEN;

        if (masterSid && masterToken) {
            try {
                this.masterClient = twilio(masterSid, masterToken);
                logInfo('TwilioCPSService', 'Master Twilio client initialized');
            } catch (error) {
                logError('TwilioCPSService', 'Failed to initialize master Twilio client', { error: error.message });
            }
        } else {
            logWarn('TwilioCPSService', 'Master Twilio credentials not configured');
        }
    }

    async getTwilioClientForOrganization(organizationId) {
        const { data: orgCredentials, error } = await supabase
            .from('organizations')
            .select('twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
            .eq('id', organizationId)
            .single();

        if (error || !orgCredentials || !orgCredentials.twilio_account_sid) {
            throw new Error(`Twilio credentials not configured for organization ${organizationId}`);
        }

        if (orgCredentials.twilio_api_key && orgCredentials.twilio_api_secret) {
            let decryptedApiSecret = orgCredentials.twilio_api_secret;
            try {
                decryptedApiSecret = decrypt(orgCredentials.twilio_api_secret);
            } catch (e) {
                logWarn('TwilioCPSService', `Failed to decrypt API secret, using as-is for org ${organizationId}`);
            }
            return twilio(
                orgCredentials.twilio_api_key,
                decryptedApiSecret,
                { accountSid: orgCredentials.twilio_account_sid }
            );
        }

        if (orgCredentials.twilio_auth_token) {
            let decryptedAuthToken = orgCredentials.twilio_auth_token;
            try {
                decryptedAuthToken = decrypt(orgCredentials.twilio_auth_token);
            } catch (e) {
                logWarn('TwilioCPSService', `Failed to decrypt auth token, using as-is for org ${organizationId}`);
            }
            return twilio(orgCredentials.twilio_account_sid, decryptedAuthToken);
        }

        throw new Error(`No valid Twilio credentials found for organization ${organizationId}`);
    }

    async getCPSLimitFromTwilio(organizationId) {
        try {
            const { data: org, error } = await supabase
                .from('organizations')
                .select('twilio_account_sid')
                .eq('id', organizationId)
                .single();

            if (error || !org?.twilio_account_sid) {
                return { success: false, error: 'Organization not found or no Twilio sub-account configured' };
            }

            if (!this.masterClient) {
                return { success: false, error: 'Master Twilio client not configured' };
            }

            const account = await this.masterClient.api.accounts(org.twilio_account_sid).fetch();
            
            const cpsLimit = account.callsPerSecond || 1;

            logInfo('TwilioCPSService', `Fetched CPS limit from Twilio for org ${organizationId}`, { 
                cpsLimit,
                accountSid: org.twilio_account_sid
            });

            return { 
                success: true, 
                cpsLimit,
                accountSid: org.twilio_account_sid,
                accountStatus: account.status,
                friendlyName: account.friendlyName
            };
        } catch (error) {
            logError('TwilioCPSService', `Failed to fetch CPS limit from Twilio for org ${organizationId}`, { 
                error: error.message 
            });
            return { success: false, error: error.message };
        }
    }

    async setCPSLimitInTwilio(organizationId, cpsLimit) {
        try {
            const { data: org, error } = await supabase
                .from('organizations')
                .select('twilio_account_sid, name')
                .eq('id', organizationId)
                .single();

            if (error || !org?.twilio_account_sid) {
                return { success: false, error: 'Organization not found or no Twilio sub-account configured' };
            }

            if (!this.masterClient) {
                return { success: false, error: 'Master Twilio client not configured' };
            }

            if (!Number.isInteger(cpsLimit) || cpsLimit < 1 || cpsLimit > 100) {
                return { success: false, error: 'CPS limit must be an integer between 1 and 100' };
            }

            const updatedAccount = await this.masterClient.api.accounts(org.twilio_account_sid).update({
                CallsPerSecond: cpsLimit
            });

            // Verify the update was applied by checking the returned account
            if (updatedAccount.callsPerSecond !== cpsLimit) {
                logWarn('TwilioCPSService', `Twilio CPS update may not have persisted for org ${organizationId}`, {
                    requested: cpsLimit,
                    returned: updatedAccount.callsPerSecond
                });
            }

            logInfo('TwilioCPSService', `Set CPS limit in Twilio for org ${organizationId}`, { 
                cpsLimit,
                organizationName: org.name,
                accountSid: org.twilio_account_sid
            });

            return { 
                success: true, 
                cpsLimit,
                accountSid: org.twilio_account_sid
            };
        } catch (error) {
            logError('TwilioCPSService', `Failed to set CPS limit in Twilio for org ${organizationId}`, { 
                error: error.message 
            });
            return { success: false, error: error.message };
        }
    }

    async syncAllOrganizationsCPS() {
        try {
            const { data: organizations, error } = await supabase
                .from('organizations')
                .select('id, name, twilio_account_sid, twilio_cps_limit')
                .not('twilio_account_sid', 'is', null);

            if (error) {
                return { success: false, error: 'Failed to fetch organizations' };
            }

            const results = {
                total: organizations.length,
                synced: 0,
                failed: 0,
                details: []
            };

            for (const org of organizations) {
                const result = await this.getCPSLimitFromTwilio(org.id);
                
                if (result.success) {
                    const previousCps = org.twilio_cps_limit || 1;
                    
                    if (result.cpsLimit !== previousCps) {
                        const { error: updateError } = await supabase
                            .from('organizations')
                            .update({ 
                                twilio_cps_limit: result.cpsLimit,
                                cps_verified_with_twilio: true,
                                cps_last_updated_at: new Date().toISOString()
                            })
                            .eq('id', org.id);

                        if (!updateError) {
                            await supabase.from('cps_audit_log').insert({
                                organization_id: org.id,
                                previous_cps: previousCps,
                                new_cps: result.cpsLimit,
                                change_reason: 'Auto-synced from Twilio sub-account',
                                verified_with_twilio: true
                            });
                        }
                    } else {
                        await supabase
                            .from('organizations')
                            .update({ 
                                cps_verified_with_twilio: true,
                                cps_last_updated_at: new Date().toISOString()
                            })
                            .eq('id', org.id);
                    }

                    results.synced++;
                    results.details.push({
                        organizationId: org.id,
                        name: org.name,
                        success: true,
                        previousCps: previousCps,
                        currentCps: result.cpsLimit
                    });
                } else {
                    results.failed++;
                    results.details.push({
                        organizationId: org.id,
                        name: org.name,
                        success: false,
                        error: result.error
                    });
                }
            }

            logInfo('TwilioCPSService', 'Completed CPS sync for all organizations', {
                total: results.total,
                synced: results.synced,
                failed: results.failed
            });

            return { success: true, results };
        } catch (error) {
            logError('TwilioCPSService', 'Failed to sync all organizations CPS', { error: error.message });
            return { success: false, error: error.message };
        }
    }

    async pushCPSToTwilio(organizationId, cpsLimit, userId = null, reason = null) {
        try {
            const twilioResult = await this.setCPSLimitInTwilio(organizationId, cpsLimit);
            
            if (!twilioResult.success) {
                return twilioResult;
            }

            const { data: currentOrg } = await supabase
                .from('organizations')
                .select('twilio_cps_limit')
                .eq('id', organizationId)
                .single();

            const previousCps = currentOrg?.twilio_cps_limit || 1;

            await supabase
                .from('organizations')
                .update({ 
                    twilio_cps_limit: cpsLimit,
                    cps_verified_with_twilio: true,
                    cps_last_updated_at: new Date().toISOString(),
                    cps_last_updated_by: userId
                })
                .eq('id', organizationId);

            if (cpsLimit !== previousCps) {
                await supabase.from('cps_audit_log').insert({
                    organization_id: organizationId,
                    previous_cps: previousCps,
                    new_cps: cpsLimit,
                    changed_by: userId,
                    change_reason: reason || 'CPS limit pushed to Twilio by admin',
                    verified_with_twilio: true
                });
            }

            logInfo('TwilioCPSService', `Successfully pushed CPS limit to Twilio`, {
                organizationId,
                previousCps,
                newCps: cpsLimit
            });

            return { 
                success: true, 
                previousCps,
                newCps: cpsLimit
            };
        } catch (error) {
            logError('TwilioCPSService', 'Failed to push CPS to Twilio', { 
                organizationId,
                error: error.message 
            });
            return { success: false, error: error.message };
        }
    }
}

export default new TwilioCPSService();
