import { createClient } from '@supabase/supabase-js';
import { getTwilioClientForOrganization } from './dids.js';
import { DISABLE_TWILIO_SYNC_LOGS } from '../../../shared/logging-config.js';

/**
 * Background service to continuously sync phone numbers from Twilio to Supabase
 * Runs every 10 seconds to ensure database stays in sync with Twilio
 */
export default class TwilioSyncService {
    constructor() {
        // Use SERVICE_ROLE_KEY to bypass RLS for background operations
        // Validate required environment variables
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
        }
        
        // Initialize Supabase client with service role key for backend operations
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
        this.syncInterval = null;
        this.isRunning = false;
        this.isSyncing = false; // JOB LOCK: Prevent overlapping syncs
        this.syncIntervalMs = 10000; // 10 seconds
        this.lastSyncTime = null;
        this.syncCount = 0;
        this.errorCount = 0;
        this.skippedSyncCount = 0; // Track how many syncs were skipped due to lock
        this.batchSize = 10; // Process organizations in batches to reduce memory usage
        
        // Track organizations with authentication failures to prevent log spam
        this.failedOrganizations = new Map(); // orgId -> { count, lastFailure, blacklisted }
        this.maxAuthFailures = 3; // Blacklist after 3 consecutive failures
        this.blacklistDuration = 300000; // 5 minutes in milliseconds
    }

    /**
     * Start the background sync service
     */
    start() {
        if (this.isRunning) {
            console.log('🔄 TwilioSyncService is already running');
            return;
        }

        console.log('🚀 Starting TwilioSyncService - syncing every 10 seconds...');
        this.isRunning = true;
        
        // Run initial sync immediately
        this.performSync();
        
        // Set up interval for continuous syncing
        this.syncInterval = setInterval(() => {
            this.performSync();
        }, this.syncIntervalMs);
    }

    /**
     * Stop the background sync service
     */
    stop() {
        if (!this.isRunning) {
            console.log('⏹️  TwilioSyncService is not running');
            return;
        }

        console.log('⏹️  Stopping TwilioSyncService...');
        this.isRunning = false;
        
        if (this.syncInterval) {
            clearInterval(this.syncInterval);
            this.syncInterval = null;
        }
        
        console.log('✅ TwilioSyncService stopped');
    }

    /**
     * Get service status
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            lastSyncTime: this.lastSyncTime,
            syncCount: this.syncCount,
            errorCount: this.errorCount,
            syncIntervalMs: this.syncIntervalMs
        };
    }

    /**
     * Perform a single sync operation
     */
    async performSync() {
        // JOB LOCK: Skip if already syncing to prevent overlapping syncs
        if (this.isSyncing) {
            this.skippedSyncCount++;
            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`⏭️  Skipping sync #${this.syncCount + 1} - previous sync still running (skipped ${this.skippedSyncCount} times)`);
            }
            return;
        }

        // Acquire lock
        this.isSyncing = true;
        const startTime = new Date();
        
        try {
            console.log(`\n🔄 [${startTime.toISOString()}] Starting Twilio sync #${this.syncCount + 1}...`);
            
            // Get all organizations with Twilio credentials
            const { data: organizations, error } = await this.supabase
                .from('organizations')
                .select('id, name, twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
                .not('twilio_account_sid', 'is', null);

            if (error) {
                throw new Error(`Error fetching organizations: ${error.message}`);
            }

            if (!organizations || organizations.length === 0) {
                console.log('ℹ️  No organizations found with Twilio credentials');
                return;
            }

            // Filter out blacklisted organizations
            const activeOrganizations = organizations.filter(org => {
                const failureInfo = this.failedOrganizations.get(org.id);
                if (!failureInfo || !failureInfo.blacklisted) return true;
                
                // Check if blacklist has expired
                const now = Date.now();
                if (now - failureInfo.lastFailure > this.blacklistDuration) {
                    // Reset blacklist
                    this.failedOrganizations.delete(org.id);
                    return true;
                }
                
                return false;
            });

            console.log(`📋 Found ${organizations.length} organizations with Twilio credentials (${organizations.length - activeOrganizations.length} blacklisted)`);

            // Process organizations in batches to reduce memory usage
            for (let i = 0; i < activeOrganizations.length; i += this.batchSize) {
                const batch = activeOrganizations.slice(i, i + this.batchSize);
                
                // Process batch concurrently
                await Promise.allSettled(
                    batch.map(org => this.syncOrganizationNumbers(org))
                );
            }

            this.lastSyncTime = new Date();
            this.syncCount++;
            this.skippedSyncCount = 0; // Reset skip counter on successful sync
            
            const duration = Date.now() - startTime.getTime();
            console.log(`✅ Sync #${this.syncCount} completed in ${duration}ms`);
            
        } catch (error) {
            console.error('❌ Error during sync:', error.message);
            this.errorCount++;
        } finally {
            // Always release lock
            this.isSyncing = false;
        }
    }

    /**
     * Sync phone numbers for a specific organization
     */
    async syncOrganizationNumbers(org) {
        if (!DISABLE_TWILIO_SYNC_LOGS) {
            console.log(`🔄 Syncing phone numbers for ${org.name}...`);
        }

        // Get Twilio client for this organization
        const twilioClient = await getTwilioClientForOrganization(org.id);
        
        if (!twilioClient) {
            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`⚠️  No Twilio client available for ${org.name}`);
            }
            return;
        }

        try {
            // Fetch all phone numbers from Twilio
            const twilioNumbers = await twilioClient.incomingPhoneNumbers.list();
            
            // Success - reset failure counter for this organization
            if (this.failedOrganizations.has(org.id)) {
                this.failedOrganizations.delete(org.id);
                console.log(`✅ Cleared failure record for ${org.name}`);
            }
            
            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`📞 Found ${twilioNumbers.length} numbers in Twilio for ${org.name}`);
            }

            // Get existing numbers from database
            const { data: existingNumbers, error: fetchError } = await this.supabase
                .from('phone_numbers')
                .select('*')
                .eq('organization_id', org.id);

            if (fetchError) {
                throw new Error(`Error fetching existing numbers: ${fetchError.message}`);
            }

            const existingNumbersMap = new Map(
                (existingNumbers || []).map(n => [n.phone_number, n])
            );

            // Process each Twilio number
            for (const twilioNumber of twilioNumbers) {
                const phoneNumber = twilioNumber.phoneNumber;
                const existingRecord = existingNumbersMap.get(phoneNumber);

                const numberData = {
                    phone_number: phoneNumber,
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
                    // These columns exist in the database
                    voice_url: twilioNumber.voiceUrl,
                    sms_url: twilioNumber.smsUrl,
                    // These columns don't exist in the phone_numbers table
                    // date_created: twilioNumber.dateCreated,
                    // voice_method: twilioNumber.voiceMethod,
                    // sms_method: twilioNumber.smsMethod,
                    updated_at: new Date().toISOString()
                };

                if (existingRecord) {
                    // Update existing record
                    const { error: updateError } = await this.supabase
                        .from('phone_numbers')
                        .update(numberData)
                        .eq('id', existingRecord.id);

                    if (updateError) {
                        console.error(`❌ Error updating ${phoneNumber}:`, updateError.message);
                    } else if (!DISABLE_TWILIO_SYNC_LOGS) {
                        console.log(`✅ Updated ${phoneNumber}`);
                    }
                } else {
                    // Insert new record
                    const { error: insertError } = await this.supabase
                        .from('phone_numbers')
                        .insert({
                            ...numberData,
                            id: crypto.randomUUID(),
                            created_at: new Date().toISOString()
                        });

                    if (insertError) {
                        console.error(`❌ Error inserting ${phoneNumber}:`, insertError.message);
                    } else if (!DISABLE_TWILIO_SYNC_LOGS) {
                        console.log(`✅ Added ${phoneNumber}`);
                    }
                }

                // Remove from map to track which numbers to delete
                existingNumbersMap.delete(phoneNumber);
            }

            // Delete numbers that no longer exist in Twilio
            for (const [phoneNumber, record] of existingNumbersMap) {
                const { error: deleteError } = await this.supabase
                    .from('phone_numbers')
                    .delete()
                    .eq('id', record.id);

                if (deleteError) {
                    console.error(`❌ Error deleting ${phoneNumber}:`, deleteError.message);
                } else if (!DISABLE_TWILIO_SYNC_LOGS) {
                    console.log(`🗑️  Removed ${phoneNumber} (no longer in Twilio)`);
                }
            }

            if (!DISABLE_TWILIO_SYNC_LOGS) {
                console.log(`✅ Sync completed for ${org.name}`);
            }
            
        } catch (error) {
            // Track authentication failures to prevent log spam
            const isAuthError = error.message && error.message.toLowerCase().includes('authenticate');
            
            if (isAuthError) {
                const failureInfo = this.failedOrganizations.get(org.id) || { count: 0, lastFailure: 0, blacklisted: false };
                failureInfo.count++;
                failureInfo.lastFailure = Date.now();
                
                // Blacklist after max failures
                if (failureInfo.count >= this.maxAuthFailures) {
                    failureInfo.blacklisted = true;
                    console.error(`🚫 Blacklisting ${org.name} after ${failureInfo.count} authentication failures (will retry in ${this.blacklistDuration / 1000 / 60} minutes)`);
                } else {
                    console.error(`❌ Error syncing ${org.name}: ${error.message} (${failureInfo.count}/${this.maxAuthFailures} failures)`);
                }
                
                this.failedOrganizations.set(org.id, failureInfo);
            } else {
                // Non-authentication error - log normally
                console.error(`❌ Error syncing ${org.name}: ${error.message}`);
            }
            
            throw new Error(`Twilio API error: ${error.message}`);
        }
    }
}