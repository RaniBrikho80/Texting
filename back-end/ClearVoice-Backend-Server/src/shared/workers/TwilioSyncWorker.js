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
            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log('[TwilioSyncWorker] Circuit breaker is OPEN, skipping sync');
            }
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
            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`[TwilioSyncWorker] Starting sync ${syncId}...`);
            }

            const organizations = await this.fetchOrganizations(abortController);
            if (abortController.aborted) {
                return { success: false, reason: 'aborted' };
            }

            if (!organizations || organizations.length === 0) {
                if (!DISABLE_TWILIO_SYNC_LOGS) {
                    console.log('[TwilioSyncWorker] No organizations with Twilio credentials');
                }
                return { success: true, orgsProcessed: 0 };
            }

            const activeOrganizations = this.filterBlacklistedOrganizations(organizations);
            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`[TwilioSyncWorker] Processing ${activeOrganizations.length} organizations (${organizations.length - activeOrganizations.length} blacklisted)`);
            }

            let processedCount = 0;
            let errorCount = 0;

            for (let i = 0; i < activeOrganizations.length; i += ORG_BATCH_SIZE) {
                if (abortController.aborted) {
                    if (!DISABLE_TWILIO_SYNC_LOGS) {
                        console.log('[TwilioSyncWorker] Sync aborted, stopping batch processing');
                    }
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

            const blacklistedCount = Array.from(this.failedOrganizations.values()).filter(f => f.blacklisted).length;
            if (processedCount > 0 || blacklistedCount === 0) {
                console.log(`[TwilioSyncWorker] Sync completed in ${duration}ms - ${processedCount} orgs synced, ${blacklistedCount} blacklisted`);
            } else if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`[TwilioSyncWorker] Sync completed in ${duration}ms - all ${blacklistedCount} orgs have credential issues (blacklisted)`);
            }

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
                let deletedCount = 0;
                let skippedCount = 0;
                
                for (let i = 0; i < toDelete.length; i += DB_BATCH_SIZE) {
                    const batch = toDelete.slice(i, i + DB_BATCH_SIZE);
                    
                    // First, check which phone numbers are referenced by receptionist_configs
                    const { data: referencedNumbers } = await withTimeout(
                        this.supabase
                            .from('receptionist_configs')
                            .select('phone_number_id')
                            .in('phone_number_id', batch),
                        SUPABASE_QUERY_TIMEOUT,
                        `Check receptionist refs for ${org.name}`
                    ).catch(() => ({ data: null }));
                    
                    // Filter out phone numbers that are still referenced
                    const referencedIds = new Set(referencedNumbers?.map(r => r.phone_number_id) || []);
                    const safeToDelete = batch.filter(id => !referencedIds.has(id));
                    skippedCount += batch.length - safeToDelete.length;
                    
                    if (safeToDelete.length > 0) {
                        const { error: deleteError } = await withTimeout(
                            this.supabase
                                .from('phone_numbers')
                                .delete()
                                .in('id', safeToDelete),
                            SUPABASE_QUERY_TIMEOUT,
                            `Delete batch for ${org.name}`
                        );

                        if (deleteError) {
                            // Handle remaining foreign key errors gracefully
                            if (deleteError.message?.includes('foreign key constraint')) {
                                if (!DISABLE_TWILIO_SYNC_LOGS) {
                                    console.log(`[TwilioSyncWorker] Some numbers in ${org.name} are still in use, skipping deletion`);
                                }
                            } else {
                                console.error(`[TwilioSyncWorker] Delete error for ${org.name}:`, deleteError.message);
                            }
                        } else {
                            deletedCount += safeToDelete.length;
                        }
                    }
                }

                if (!DISABLE_TWILIO_SYNC_LOGS && (deletedCount > 0 || skippedCount > 0)) {
                    console.log(`[TwilioSyncWorker] ${org.name}: Deleted ${deletedCount} stale numbers, skipped ${skippedCount} (still in use)`);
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
                const previousCount = failureInfo.count;
                failureInfo.count++;
                failureInfo.lastFailure = Date.now();
                
                if (failureInfo.count >= this.maxAuthFailures) {
                    failureInfo.blacklisted = true;
                    console.warn(`[TwilioSyncWorker] Blacklisting "${org.name}" - Twilio credentials invalid or expired (after ${failureInfo.count} failures)`);
                } else if (previousCount === 0 && !DISABLE_TWILIO_SYNC_LOGS) {
                    console.log(`[TwilioSyncWorker] "${org.name}" has invalid Twilio credentials, will retry ${this.maxAuthFailures - failureInfo.count} more times`);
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
