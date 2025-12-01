import { createClient } from '@supabase/supabase-js';
import { getTwilioClientForOrganization } from '../../domains/telephony/services/dids.js';
import { DISABLE_TWILIO_SYNC_LOGS } from '../logging-config.js';
import { withTimeout, CircuitBreaker } from './SupabaseClientWrapper.js';

const TWILIO_API_TIMEOUT = 15000;
const SUPABASE_QUERY_TIMEOUT = 10000;
const MAX_SYNC_DURATION = 60000;
const ORG_BATCH_SIZE = 3;
const DB_BATCH_SIZE = 25;

class TwilioSyncWorker {
    constructor() {
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
        }
        
        this.supabase = createClient(supabaseUrl, serviceRoleKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        });

        this.circuitBreaker = new CircuitBreaker('twilio-sync', {
            threshold: 3,
            resetTime: 120000
        });

        this.failedOrganizations = new Map();
        this.maxAuthFailures = 3;
        this.blacklistDuration = 300000;

        this.stats = {
            lastSyncTime: null,
            syncCount: 0,
            errorCount: 0,
            skippedCount: 0,
            totalOrgsProcessed: 0,
            totalNumbersSynced: 0,
            abortedSyncs: 0
        };
    }

    async performSync() {
        if (this.circuitBreaker.isOpen()) {
            console.log('[TwilioSyncWorker] Circuit breaker is OPEN, skipping sync');
            this.stats.skippedCount++;
            return { success: false, reason: 'circuit_breaker_open' };
        }

        const syncId = `sync-${Date.now()}`;
        const startTime = Date.now();
        let abortController = { aborted: false };

        const syncTimeout = setTimeout(() => {
            abortController.aborted = true;
            console.error(`[TwilioSyncWorker] Sync ${syncId} exceeded ${MAX_SYNC_DURATION}ms, aborting`);
            this.stats.abortedSyncs++;
        }, MAX_SYNC_DURATION);

        try {
            console.log(`[TwilioSyncWorker] Starting sync ${syncId}...`);

            const organizations = await this.fetchOrganizations(abortController);
            if (abortController.aborted) {
                return { success: false, reason: 'aborted' };
            }

            if (!organizations || organizations.length === 0) {
                console.log('[TwilioSyncWorker] No organizations with Twilio credentials');
                return { success: true, orgsProcessed: 0 };
            }

            const activeOrganizations = this.filterBlacklistedOrganizations(organizations);
            console.log(`[TwilioSyncWorker] Processing ${activeOrganizations.length} organizations (${organizations.length - activeOrganizations.length} blacklisted)`);

            let processedCount = 0;
            let errorCount = 0;

            for (let i = 0; i < activeOrganizations.length; i += ORG_BATCH_SIZE) {
                if (abortController.aborted) {
                    console.log('[TwilioSyncWorker] Sync aborted, stopping batch processing');
                    break;
                }

                const batch = activeOrganizations.slice(i, i + ORG_BATCH_SIZE);

                const results = await Promise.allSettled(
                    batch.map(org => this.syncOrganizationNumbersBatched(org, abortController))
                );

                for (const result of results) {
                    if (result.status === 'fulfilled') {
                        processedCount++;
                        this.stats.totalNumbersSynced += result.value?.numbersSynced || 0;
                    } else {
                        errorCount++;
                    }
                }

                await new Promise(resolve => setImmediate(resolve));
            }

            const duration = Date.now() - startTime;
            this.stats.lastSyncTime = new Date();
            this.stats.syncCount++;
            this.stats.totalOrgsProcessed += processedCount;

            console.log(`[TwilioSyncWorker] Sync ${syncId} completed in ${duration}ms - ${processedCount} orgs processed, ${errorCount} errors`);

            this.circuitBreaker.recordSuccess();

            return {
                success: true,
                duration,
                orgsProcessed: processedCount,
                errors: errorCount
            };

        } catch (error) {
            console.error(`[TwilioSyncWorker] Sync ${syncId} failed:`, error.message);
            this.stats.errorCount++;
            this.circuitBreaker.recordFailure(error);
            return { success: false, error: error.message };
        } finally {
            clearTimeout(syncTimeout);
        }
    }

    async fetchOrganizations(abortController) {
        try {
            const queryPromise = this.supabase
                .from('organizations')
                .select('id, name, twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
                .not('twilio_account_sid', 'is', null);

            const result = await withTimeout(queryPromise, SUPABASE_QUERY_TIMEOUT, 'Fetch organizations');

            if (result.error) {
                throw new Error(result.error.message);
            }

            return result.data || [];
        } catch (error) {
            console.error('[TwilioSyncWorker] Error fetching organizations:', error.message);
            throw error;
        }
    }

    filterBlacklistedOrganizations(organizations) {
        const now = Date.now();
        return organizations.filter(org => {
            const failureInfo = this.failedOrganizations.get(org.id);
            if (!failureInfo || !failureInfo.blacklisted) return true;
            
            if (now - failureInfo.lastFailure > this.blacklistDuration) {
                this.failedOrganizations.delete(org.id);
                return true;
            }
            
            return false;
        });
    }

    async syncOrganizationNumbersBatched(org, abortController) {
        if (abortController.aborted) {
            return { numbersSynced: 0, aborted: true };
        }

        if (!DISABLE_TWILIO_SYNC_LOGS) {
            console.log(`[TwilioSyncWorker] Syncing ${org.name}...`);
        }

        const twilioClient = await getTwilioClientForOrganization(org.id);
        if (!twilioClient) {
            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`[TwilioSyncWorker] No Twilio client for ${org.name}`);
            }
            return { numbersSynced: 0 };
        }

        try {
            const twilioNumbers = await withTimeout(
                twilioClient.incomingPhoneNumbers.list(),
                TWILIO_API_TIMEOUT,
                `Twilio list for ${org.name}`
            );

            if (this.failedOrganizations.has(org.id)) {
                this.failedOrganizations.delete(org.id);
            }

            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`[TwilioSyncWorker] Found ${twilioNumbers.length} numbers for ${org.name}`);
            }

            if (abortController.aborted) {
                return { numbersSynced: 0, aborted: true };
            }

            const { data: existingNumbers, error: fetchError } = await withTimeout(
                this.supabase
                    .from('phone_numbers')
                    .select('id, phone_number')
                    .eq('organization_id', org.id),
                SUPABASE_QUERY_TIMEOUT,
                `Fetch existing numbers for ${org.name}`
            );

            if (fetchError) {
                throw new Error(`Error fetching existing numbers: ${fetchError.message}`);
            }

            const existingMap = new Map((existingNumbers || []).map(n => [n.phone_number, n.id]));
            const twilioPhoneSet = new Set(twilioNumbers.map(n => n.phoneNumber));

            const toUpsert = [];
            for (const twilioNumber of twilioNumbers) {
                const existingId = existingMap.get(twilioNumber.phoneNumber);
                toUpsert.push({
                    id: existingId || crypto.randomUUID(),
                    phone_number: twilioNumber.phoneNumber,
                    organization_id: org.id,
                    friendly_name: twilioNumber.friendlyName,
                    capabilities: {
                        voice: twilioNumber.capabilities.voice,
                        sms: twilioNumber.capabilities.sms,
                        mms: twilioNumber.capabilities.mms,
                        fax: twilioNumber.capabilities.fax
                    },
                    status: twilioNumber.status,
                    twilio_sid: twilioNumber.sid,
                    voice_url: twilioNumber.voiceUrl,
                    sms_url: twilioNumber.smsUrl,
                    updated_at: new Date().toISOString(),
                    ...(existingId ? {} : { created_at: new Date().toISOString() })
                });
            }

            if (toUpsert.length > 0 && !abortController.aborted) {
                for (let i = 0; i < toUpsert.length; i += DB_BATCH_SIZE) {
                    const batch = toUpsert.slice(i, i + DB_BATCH_SIZE);
                    const { error: upsertError } = await withTimeout(
                        this.supabase
                            .from('phone_numbers')
                            .upsert(batch, { onConflict: 'id' }),
                        SUPABASE_QUERY_TIMEOUT,
                        `Upsert batch for ${org.name}`
                    );

                    if (upsertError) {
                        console.error(`[TwilioSyncWorker] Upsert error for ${org.name}:`, upsertError.message);
                    }

                    await new Promise(resolve => setImmediate(resolve));
                }
            }

            const toDelete = [];
            for (const [phoneNumber, id] of existingMap) {
                if (!twilioPhoneSet.has(phoneNumber)) {
                    toDelete.push(id);
                }
            }

            if (toDelete.length > 0 && !abortController.aborted) {
                for (let i = 0; i < toDelete.length; i += DB_BATCH_SIZE) {
                    const batch = toDelete.slice(i, i + DB_BATCH_SIZE);
                    const { error: deleteError } = await withTimeout(
                        this.supabase
                            .from('phone_numbers')
                            .delete()
                            .in('id', batch),
                        SUPABASE_QUERY_TIMEOUT,
                        `Delete batch for ${org.name}`
                    );

                    if (deleteError) {
                        console.error(`[TwilioSyncWorker] Delete error for ${org.name}:`, deleteError.message);
                    }
                }

                if (!DISABLE_TWILIO_SYNC_LOGS) {
                    console.log(`[TwilioSyncWorker] Deleted ${toDelete.length} stale numbers for ${org.name}`);
                }
            }

            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`[TwilioSyncWorker] Completed sync for ${org.name}`);
            }

            return { numbersSynced: toUpsert.length };

        } catch (error) {
            const isAuthError = error.message?.toLowerCase().includes('authenticate');
            
            if (isAuthError) {
                const failureInfo = this.failedOrganizations.get(org.id) || { count: 0, lastFailure: 0, blacklisted: false };
                failureInfo.count++;
                failureInfo.lastFailure = Date.now();
                
                if (failureInfo.count >= this.maxAuthFailures) {
                    failureInfo.blacklisted = true;
                    console.error(`[TwilioSyncWorker] Blacklisting ${org.name} after ${failureInfo.count} auth failures`);
                } else {
                    console.error(`[TwilioSyncWorker] Auth error for ${org.name} (${failureInfo.count}/${this.maxAuthFailures})`);
                }
                
                this.failedOrganizations.set(org.id, failureInfo);
            } else {
                console.error(`[TwilioSyncWorker] Error syncing ${org.name}:`, error.message);
            }
            
            throw error;
        }
    }

    getStats() {
        return {
            ...this.stats,
            circuitBreaker: this.circuitBreaker.getState(),
            blacklistedOrgs: Array.from(this.failedOrganizations.entries())
                .filter(([, info]) => info.blacklisted)
                .map(([id]) => id)
        };
    }
}

export default TwilioSyncWorker;
export { TwilioSyncWorker };
