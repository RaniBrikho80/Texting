import { EventEmitter } from 'events';
import TwilioSyncWorker from './TwilioSyncWorker.js';
import { queueManager } from './WorkerQueue.js';
import { createClient } from '@supabase/supabase-js';
import { endOfDayDealsService } from '../../domains/notifications/services/EndOfDayDealsService.js';

const TWILIO_SYNC_INTERVAL = 60000; // 60 seconds - prevents overlap (syncs can take 25-30s)
const HEALTH_CHECK_INTERVAL = 30000;
const DEAL_ARCHIVE_INTERVAL = 60 * 60 * 1000; // Run hourly
const A2P_STATUS_POLL_INTERVAL = 5 * 60 * 1000; // Run every 5 minutes

const END_OF_DAY_DEALS_CHECK_INTERVAL = 15 * 60 * 1000; // Run every 15 minutes to check for organizations at end of business

const SLA_MONITOR_INTERVAL = 10 * 60 * 1000; // Run every 10 minutes for 2-hour SLA

// SLA thresholds in MINUTES for 2-hour SLA
// Work items must be completed within 2 hours
const SLA_THRESHOLDS = {
    NORMAL: 0,       // Under 30 minutes
    HIGH: 30,        // 30+ minutes - getting close
    URGENT: 60,      // 1+ hour - halfway to breach
    BREACH: 120,     // 2+ hours - SLA BREACHED
    CRITICAL_BREACH: 240 // 4+ hours - severely overdue
};

// Alert deduplication cooldown - shorter for 2-hour SLA
const ALERT_DEDUP_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes (alerts every 10 min after breach)



// Maximum snooze duration in minutes (4 hours cap)
const MAX_SNOOZE_DURATION_MINUTES = 240;


// Check if we're in development mode
const isDevelopmentMode = (process.env.APP_ENVIRONMENT || 'development') === 'development';

// Initialize Supabase client for background jobs
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = supabaseUrl && supabaseServiceKey 
    ? createClient(supabaseUrl, supabaseServiceKey)
    : null;

class BackgroundJobScheduler extends EventEmitter {
    constructor() {
        super();
        this.isRunning = false;
        this.intervals = [];
        this.workers = {};
        this.lastHealthCheck = null;
        this.twilioSyncEnabled = !isDevelopmentMode; // Disable in dev mode by default
        
        this.stats = {
            startedAt: null,
            jobsScheduled: 0,
            jobsCompleted: 0,
            jobsFailed: 0,
            jobsSkipped: 0,
            currentlyRunning: new Set()
        };
    }

    async start() {
        if (this.isRunning) {
            console.log('[BackgroundJobScheduler] Already running');
            return;
        }

        console.log('[BackgroundJobScheduler] Starting background job scheduler...');
        this.isRunning = true;
        this.stats.startedAt = new Date();

        // Skip TwilioSyncWorker initialization in development mode
        if (!this.twilioSyncEnabled) {
            console.log('[BackgroundJobScheduler] TwilioSyncWorker DISABLED (development mode - prevents credential errors)');
        } else {
            try {
                this.workers.twilioSync = new TwilioSyncWorker();
                console.log('[BackgroundJobScheduler] TwilioSyncWorker initialized');
            } catch (error) {
                console.error('[BackgroundJobScheduler] Failed to initialize TwilioSyncWorker:', error.message);
                // Don't fail the entire scheduler, just log and continue
                console.log('[BackgroundJobScheduler] Continuing without TwilioSyncWorker');
            }
        }

        // Only schedule Twilio sync if the worker was initialized
        if (this.workers.twilioSync) {
            this.scheduleTwilioSync();
        }
        
        this.scheduleHealthCheck();
        
        // Schedule deal auto-archive job (production only - prevents unwanted archiving in dev)
        if (!isDevelopmentMode) {
            this.scheduleDealAutoArchive();
        } else {
            console.log('[BackgroundJobScheduler] Deal auto-archive DISABLED (development mode)');
        }

        // Schedule A2P status polling - runs in both dev and prod to keep registration status updated
        this.scheduleA2PStatusPolling();


        // Schedule end-of-day deals summary notifications
        this.scheduleEndOfDayDealsSummary();



        // Schedule SLA monitoring for prompt engineer work queue
        this.scheduleSLAMonitoring();

        console.log('[BackgroundJobScheduler] Background job scheduler started');
        this.emit('started');
    }

    scheduleTwilioSync() {
        const jobName = 'twilio-sync';

        const runJob = async () => {
            if (!this.isRunning) return;

            if (!this.workers.twilioSync) {
                console.error(`[BackgroundJobScheduler] Cannot run ${jobName} - worker not initialized`);
                this.stats.jobsFailed++;
                this.emit('workerMissing', { job: jobName });
                return;
            }

            if (this.stats.currentlyRunning.has(jobName)) {
                console.log(`[BackgroundJobScheduler] Skipping ${jobName} - already running`);
                this.stats.jobsSkipped++;
                return;
            }

            this.stats.currentlyRunning.add(jobName);
            this.stats.jobsScheduled++;

            setImmediate(async () => {
                try {
                    const result = await this.workers.twilioSync.performSync();
                    
                    if (result.success) {
                        this.stats.jobsCompleted++;
                        this.emit('jobComplete', { job: jobName, result });
                    } else {
                        this.stats.jobsFailed++;
                        this.emit('jobFailed', { job: jobName, result });
                    }
                } catch (error) {
                    this.stats.jobsFailed++;
                    console.error(`[BackgroundJobScheduler] ${jobName} error:`, error.message);
                    this.emit('jobError', { job: jobName, error: error.message });
                } finally {
                    this.stats.currentlyRunning.delete(jobName);
                }
            });
        };

        runJob();

        const interval = setInterval(runJob, TWILIO_SYNC_INTERVAL);
        this.intervals.push({ name: jobName, interval });
        console.log(`[BackgroundJobScheduler] Scheduled ${jobName} every ${TWILIO_SYNC_INTERVAL / 1000}s`);
    }

    scheduleHealthCheck() {
        const checkHealth = () => {
            if (!this.isRunning) return;

            this.lastHealthCheck = new Date();
            
            const health = this.getHealth();
            
            if (health.status === 'unhealthy') {
                console.warn('[BackgroundJobScheduler] Health check UNHEALTHY:', health);
                this.emit('unhealthy', health);
            }
        };

        checkHealth();

        const interval = setInterval(checkHealth, HEALTH_CHECK_INTERVAL);
        this.intervals.push({ name: 'health-check', interval });
    }

    /**
     * Auto-archive unclaimed potential deals after 24 hours
     * This runs hourly and archives any deals that:
     * - Have not been claimed (claimed_by is null)
     * - Are not already archived (archived_at is null)
     * - Are not discarded (discarded is false)
     * - Were created more than 24 hours ago
     * 
     * Note: Requires the archived_at column to exist in potential_deals table.
     * Run database migration 20250202_crm_pipeline_and_deal_enhancements.sql if missing.
     */
    scheduleDealAutoArchive() {
        const jobName = 'deal-auto-archive';

        const runJob = async () => {
            if (!this.isRunning) return;

            if (!supabase) {
                console.warn(`[BackgroundJobScheduler] Cannot run ${jobName} - Supabase not initialized`);
                return;
            }

            if (this.stats.currentlyRunning.has(jobName)) {
                console.log(`[BackgroundJobScheduler] Skipping ${jobName} - already running`);
                this.stats.jobsSkipped++;
                return;
            }

            this.stats.currentlyRunning.add(jobName);
            this.stats.jobsScheduled++;

            try {
                // Calculate 24 hours ago
                const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
                
                console.log(`[${jobName}] Starting auto-archive check for deals older than ${twentyFourHoursAgo}`);

                // Find unclaimed, unarchived deals older than 24 hours
                const { data: expiredDeals, error: fetchError } = await supabase
                    .from('potential_deals')
                    .select('id, organization_id, lead_name, phone_number, created_at')
                    .is('claimed_by', null)
                    .is('archived_at', null)
                    .eq('discarded', false)
                    .lt('created_at', twentyFourHoursAgo)
                    .limit(100); // Process in batches of 100

                if (fetchError) {
                    // Check if error is due to missing column (migration not applied)
                    if (fetchError.message?.includes('archived_at does not exist')) {
                        console.log(`[${jobName}] Column 'archived_at' missing - migration 20250202_crm_pipeline_and_deal_enhancements.sql needs to be applied`);
                        this.stats.jobsSkipped++;
                        return;
                    }
                    throw new Error(`Failed to fetch expired deals: ${fetchError.message}`);
                }

                if (!expiredDeals || expiredDeals.length === 0) {
                    console.log(`[${jobName}] No expired deals to archive`);
                    this.stats.jobsCompleted++;
                    this.emit('jobComplete', { job: jobName, result: { archived: 0 } });
                    return;
                }

                console.log(`[${jobName}] Found ${expiredDeals.length} deals to auto-archive`);

                // Archive each expired deal - only set archive fields, preserve deal_stage
                const dealIds = expiredDeals.map(d => d.id);
                const { data: archivedDeals, error: archiveError } = await supabase
                    .from('potential_deals')
                    .update({
                        archived_at: new Date().toISOString(),
                        archive_reason: 'expired'
                    })
                    .in('id', dealIds)
                    .select('id, organization_id');

                if (archiveError) {
                    throw new Error(`Failed to archive deals: ${archiveError.message}`);
                }

                const archivedCount = archivedDeals?.length || 0;
                console.log(`[${jobName}] Successfully auto-archived ${archivedCount} deals`);

                // Emit socket events to notify connected clients
                if (global.io && archivedDeals) {
                    // Group by organization for efficient socket emissions
                    const dealsByOrg = archivedDeals.reduce((acc, deal) => {
                        if (!acc[deal.organization_id]) {
                            acc[deal.organization_id] = [];
                        }
                        acc[deal.organization_id].push(deal.id);
                        return acc;
                    }, {});

                    // Emit to each organization's room
                    for (const [orgId, dealIdList] of Object.entries(dealsByOrg)) {
                        global.io.to(`org:${orgId}`).emit('deals:auto-archived', {
                            deal_ids: dealIdList,
                            reason: 'expired',
                            count: dealIdList.length
                        });
                    }
                }

                this.stats.jobsCompleted++;
                this.emit('jobComplete', { job: jobName, result: { archived: archivedCount } });

            } catch (error) {
                this.stats.jobsFailed++;
                console.error(`[BackgroundJobScheduler] ${jobName} error:`, error.message);
                this.emit('jobError', { job: jobName, error: error.message });
            } finally {
                this.stats.currentlyRunning.delete(jobName);
            }
        };

        // Run immediately on startup
        runJob();

        // Then run hourly
        const interval = setInterval(runJob, DEAL_ARCHIVE_INTERVAL);
        this.intervals.push({ name: jobName, interval });
        console.log(`[BackgroundJobScheduler] Scheduled ${jobName} every ${DEAL_ARCHIVE_INTERVAL / 1000 / 60} minutes`);
    }

    /**
     * Poll A2P registration statuses for all organizations with active registrations
     * This updates Trust Hub profiles, brand registrations, and campaign statuses
     * Runs every 5 minutes to keep status information current
     */
    async scheduleA2PStatusPolling() {
        const jobName = 'a2p-status-poll';

        const runJob = async () => {
            if (!this.isRunning) return;

            if (!supabase) {
                console.warn(`[BackgroundJobScheduler] Cannot run ${jobName} - Supabase not initialized`);
                return;
            }

            if (this.stats.currentlyRunning.has(jobName)) {
                console.log(`[BackgroundJobScheduler] Skipping ${jobName} - already running`);
                this.stats.jobsSkipped++;
                return;
            }

            this.stats.currentlyRunning.add(jobName);
            this.stats.jobsScheduled++;

            try {
                console.log(`[${jobName}] Starting A2P status polling for all active registrations`);

                // Find all organizations with A2P registrations that need polling
                // Only poll registrations that are in progress (not yet approved or failed)
                const { data: registrations, error: fetchError } = await supabase
                    .from('texting_a2p_registrations')
                    .select('organization_id, overall_status, last_polled_at')
                    .in('overall_status', ['brand_submitted', 'brand_approved', 'campaign_submitted'])
                    .limit(50); // Process in batches

                if (fetchError) {
                    throw new Error(`Failed to fetch A2P registrations: ${fetchError.message}`);
                }

                if (!registrations || registrations.length === 0) {
                    console.log(`[${jobName}] No active A2P registrations to poll`);
                    this.stats.jobsCompleted++;
                    this.emit('jobComplete', { job: jobName, result: { polled: 0 } });
                    return;
                }

                console.log(`[${jobName}] Found ${registrations.length} active A2P registrations to poll`);

                // Dynamically import A2PRegistrationService to avoid circular dependencies
                // Note: The service exports a singleton instance, not the class
                const { default: a2pService } = await import('../../domains/texting/services/A2PRegistrationService.js');

                let polledCount = 0;
                let updatedCount = 0;
                let errorCount = 0;

                // Poll each registration (with rate limiting to avoid hitting Twilio limits)
                for (const reg of registrations) {
                    try {
                        // Skip if polled within the last 4 minutes (avoid excessive polling)
                        if (reg.last_polled_at) {
                            const lastPolled = new Date(reg.last_polled_at);
                            const fourMinutesAgo = new Date(Date.now() - 4 * 60 * 1000);
                            if (lastPolled > fourMinutesAgo) {
                                console.log(`[${jobName}] Skipping org ${reg.organization_id} - recently polled`);
                                continue;
                            }
                        }

                        const result = await a2pService.pollTwilioStatus(reg.organization_id);
                        polledCount++;
                        
                        if (result) {
                            updatedCount++;
                        }

                        // Small delay between polls to avoid rate limiting
                        await new Promise(resolve => setTimeout(resolve, 500));

                    } catch (pollError) {
                        errorCount++;
                        console.error(`[${jobName}] Error polling org ${reg.organization_id}:`, pollError.message);
                    }
                }

                console.log(`[${jobName}] Completed: polled=${polledCount}, updated=${updatedCount}, errors=${errorCount}`);

                this.stats.jobsCompleted++;
                this.emit('jobComplete', { 
                    job: jobName, 
                    result: { polled: polledCount, updated: updatedCount, errors: errorCount } 
                });

            } catch (error) {
                this.stats.jobsFailed++;
                console.error(`[BackgroundJobScheduler] ${jobName} error:`, error.message);
                this.emit('jobError', { job: jobName, error: error.message });
            } finally {
                this.stats.currentlyRunning.delete(jobName);
            }
        };

        // Run after a 30 second delay on startup (let other services initialize first)
        setTimeout(() => {
            runJob();
        }, 30000);

        // Then run every 5 minutes
        const interval = setInterval(runJob, A2P_STATUS_POLL_INTERVAL);
        this.intervals.push({ name: jobName, interval });
        console.log(`[BackgroundJobScheduler] Scheduled ${jobName} every ${A2P_STATUS_POLL_INTERVAL / 1000 / 60} minutes`);
    }


    scheduleEndOfDayDealsSummary() {
        const jobName = 'end-of-day-deals-summary';

        const runJob = async () => {
            if (!this.isRunning) return;

            if (this.stats.currentlyRunning.has(jobName)) {
                console.log(`[BackgroundJobScheduler] Skipping ${jobName} - already running`);
                this.stats.jobsSkipped++;
                return;
            }

            this.stats.currentlyRunning.add(jobName);
            this.stats.jobsScheduled++;

            try {
                console.log(`[${jobName}] Checking for organizations ready for end-of-day deals summary...`);

                const results = await endOfDayDealsService.processAllOrganizations();

                const successCount = results.filter(r => r.success).length;
                const skippedCount = results.filter(r => r.skipped).length;
                const failedCount = results.filter(r => !r.success && !r.skipped).length;

                console.log(`[${jobName}] Completed: sent=${successCount}, skipped=${skippedCount}, failed=${failedCount}`);

                this.stats.jobsCompleted++;
                this.emit('jobComplete', { 
                    job: jobName, 
                    result: { sent: successCount, skipped: skippedCount, failed: failedCount } 
                });

            } catch (error) {
                this.stats.jobsFailed++;
                console.error(`[BackgroundJobScheduler] ${jobName} error:`, error.message);
                this.emit('jobError', { job: jobName, error: error.message });
            } finally {
                this.stats.currentlyRunning.delete(jobName);
            }
        };

        // Run after a 60 second delay on startup
        setTimeout(() => {
            runJob();
        }, 60000);

        // Then run every 15 minutes to catch organizations at their end-of-business time
        const interval = setInterval(runJob, END_OF_DAY_DEALS_CHECK_INTERVAL);
        this.intervals.push({ name: jobName, interval });
        console.log(`[BackgroundJobScheduler] Scheduled ${jobName} every ${END_OF_DAY_DEALS_CHECK_INTERVAL / 1000 / 60} minutes`);
    }


    scheduleSLAMonitoring() {
        const jobName = 'sla-monitoring';

        const runJob = async () => {
            if (!this.isRunning) return;

            if (this.stats.currentlyRunning.has(jobName)) {
                console.log(`[BackgroundJobScheduler] Skipping ${jobName} - already running`);
                this.stats.jobsSkipped++;
                return;
            }

            if (!supabase) {
                console.log(`[BackgroundJobScheduler] Skipping ${jobName} - Supabase not initialized`);
                this.stats.jobsSkipped++;
                return;
            }

            this.stats.currentlyRunning.add(jobName);
            this.stats.jobsScheduled++;

            setImmediate(async () => {
                try {
                    const result = await this.checkSLABreaches();
                    
                    if (result.success) {
                        this.stats.jobsCompleted++;
                        this.emit('jobComplete', { job: jobName, result });
                    } else {
                        this.stats.jobsFailed++;
                        this.emit('jobFailed', { job: jobName, result });
                    }
                } catch (error) {
                    this.stats.jobsFailed++;
                    console.error(`[BackgroundJobScheduler] ${jobName} error:`, error.message);
                    this.emit('jobError', { job: jobName, error: error.message });
                } finally {
                    this.stats.currentlyRunning.delete(jobName);
                }
            });
        };

        // Run after a 60 second delay on startup (let services initialize)
        setTimeout(() => {
            runJob();
        }, 60000);


        // Then run every 10 minutes

        // Then run every 15 minutes

        const interval = setInterval(runJob, SLA_MONITOR_INTERVAL);
        this.intervals.push({ name: jobName, interval });
        console.log(`[BackgroundJobScheduler] Scheduled ${jobName} every ${SLA_MONITOR_INTERVAL / 1000 / 60} minutes`);
    }

    async checkSLABreaches() {
        console.log('[BackgroundJobScheduler] Checking SLA breaches (2-hour SLA)...');
        
        try {
            // Check working hours - skip alerts outside business hours
            const isWithinHours = await this.checkWorkingHours();
            if (!isWithinHours) {
                console.log('[SLAMonitor] Outside working hours - skipping alerts');
                return { success: true, skipped: true, reason: 'outside_working_hours' };
            }
            
            // Get snoozed items to filter out
            const snoozedItems = await this.getSnoozedItemIds();
            

            // Track query errors for reporting
            const queryErrors = [];
            

            // Get all pending work queue items (items without prompts)
            const pendingItems = [];
            
            // Check campaigns without prompt_id
            const { data: campaigns, error: campaignsError } = await supabase
                .from('campaigns')
                .select('id, name, organization_id, created_at, prompt_id')
                .is('prompt_id', null);
            
            if (campaignsError) {
                console.error('[SLAMonitor] Error fetching campaigns:', campaignsError.message);

                queryErrors.push({ table: 'campaigns', error: campaignsError.message });

            } else if (campaigns) {
                campaigns.forEach(c => {
                    if (!snoozedItems.has(`campaign:${c.id}`)) {
                        pendingItems.push({ 
                            ...c, 
                            type: 'campaign',
                            age_minutes: this.calculateAgeMinutes(c.created_at)
                        });
                    }
                });
            }
            
            // Check receptionists without prompt_id
            const { data: receptionists, error: receptionistsError } = await supabase
                .from('receptionist_configs')
                .select('id, name, organization_id, created_at, prompt_id')
                .is('prompt_id', null);
            
            if (receptionistsError) {
                console.error('[SLAMonitor] Error fetching receptionists:', receptionistsError.message);

                queryErrors.push({ table: 'receptionist_configs', error: receptionistsError.message });

            } else if (receptionists) {
                receptionists.forEach(r => {
                    if (!snoozedItems.has(`receptionist:${r.id}`)) {
                        pendingItems.push({ 
                            ...r, 
                            type: 'receptionist',
                            age_minutes: this.calculateAgeMinutes(r.created_at)
                        });
                    }
                });
            }
            
            // Check ai_agents without prompt_id
            const { data: customAgents, error: customAgentsError } = await supabase
                .from('ai_agents')
                .select('id, name, organization_id, created_at, prompt_id')
                .is('prompt_id', null);
            
            if (customAgentsError) {
                console.error('[SLAMonitor] Error fetching custom_agents:', customAgentsError.message);

                queryErrors.push({ table: 'ai_agents', error: customAgentsError.message });

            } else if (customAgents) {
                customAgents.forEach(a => {
                    if (!snoozedItems.has(`custom_agent:${a.id}`)) {
                        pendingItems.push({ 
                            ...a, 
                            type: 'custom_agent',
                            age_minutes: this.calculateAgeMinutes(a.created_at)
                        });
                    }
                });
            }
            

            // If all queries failed, report failure
            if (queryErrors.length === 3) {
                console.error('[SLAMonitor] All queries failed - cannot determine SLA status');
                return { success: false, error: 'All queries failed', queryErrors };
            }
            

            // Calculate SLA status for each item (using minutes)
            const itemsWithSLA = pendingItems.map(item => ({
                ...item,
                sla_status: this.getSLAStatus(item.age_minutes),
                is_overdue: item.age_minutes >= SLA_THRESHOLDS.BREACH
            }));
            

            // Group by organization and SLA status - only breached items trigger alerts
            const breachedItems = itemsWithSLA.filter(i => i.sla_status === 'breach' || i.sla_status === 'critical_breach');
            
            const snoozedCount = snoozedItems.size;
            console.log(`[SLAMonitor] Found ${pendingItems.length} pending items (${snoozedCount} snoozed), ${breachedItems.length} breached (2h+)`);
            
            // If there are breached items, trigger alerts
            if (breachedItems.length > 0) {
                await this.triggerSLAAlerts(breachedItems);
            }
            
            return {
                success: queryErrors.length === 0,
                partialSuccess: queryErrors.length > 0 && queryErrors.length < 3,
                totalPending: pendingItems.length,
                snoozed: snoozedCount,
                breached: breachedItems.length,
                queryErrors: queryErrors.length > 0 ? queryErrors : undefined

            // Group by organization and SLA status
            const breachedItems = itemsWithSLA.filter(i => i.sla_status === 'breach' || i.sla_status === 'critical_breach');
            const urgentItems = itemsWithSLA.filter(i => i.sla_status === 'urgent');
            
            const snoozedCount = snoozedItems.size;
            console.log(`[SLAMonitor] Found ${pendingItems.length} pending items (${snoozedCount} snoozed), ${breachedItems.length} breached (2h+), ${urgentItems.length} urgent (1h+)`);
            
            // If there are breached items, trigger alerts
            if (breachedItems.length > 0) {
                await this.triggerSLAAlerts(breachedItems, urgentItems);
            }
            
            return {
                success: true,
                totalPending: pendingItems.length,
                snoozed: snoozedCount,
                breached: breachedItems.length,
                urgent: urgentItems.length

            };
        } catch (error) {
            console.error('[SLAMonitor] Error checking SLA breaches:', error);
            return { success: false, error: error.message };
        }
    }

    async checkWorkingHours() {
        try {
            // Dynamic import to avoid circular dependency

            const { default: shiftService } = await import('../../domains/admin/services/PromptEngineerShiftService.js');

            const { default: shiftService } = await import('../domains/admin/services/PromptEngineerShiftService.js');

            const config = await shiftService.getWorkingHoursConfig();
            return shiftService.isWithinWorkingHours(config);
        } catch (error) {
            console.log('[SLAMonitor] Could not check working hours, defaulting to enabled:', error.message);
            return true; // Default to enabled if check fails
        }
    }

    async getSnoozedItemIds() {
        try {
            const now = new Date().toISOString();
            const { data, error } = await supabase
                .from('work_item_snoozes')
                .select('item_type, item_id')
                .gt('snooze_until', now);
            
            if (error) {
                if (error.message.includes('does not exist')) {
                    return new Set();
                }
                throw error;
            }
            
            return new Set((data || []).map(s => `${s.item_type}:${s.item_id}`));
        } catch (error) {
            console.log('[SLAMonitor] Could not fetch snoozed items:', error.message);
            return new Set();
        }
    }

    calculateAgeMinutes(createdAt) {
        const created = new Date(createdAt);
        const now = new Date();
        const diffMs = now - created;
        return Math.floor(diffMs / (1000 * 60)); // Convert to minutes
    }

    getSLAStatus(ageMinutes) {
        // Thresholds are now in minutes for 2-hour SLA
        if (ageMinutes >= SLA_THRESHOLDS.CRITICAL_BREACH) return 'critical_breach'; // 4+ hours
        if (ageMinutes >= SLA_THRESHOLDS.BREACH) return 'breach';                   // 2+ hours
        if (ageMinutes >= SLA_THRESHOLDS.URGENT) return 'urgent';                   // 1+ hour
        if (ageMinutes >= SLA_THRESHOLDS.HIGH) return 'high';                       // 30+ minutes
        return 'normal';
    }


    async triggerSLAAlerts(breachedItems) {
        // Group breached items by organization
        const orgGroups = {};
        breachedItems.forEach(item => {
            if (!orgGroups[item.organization_id]) {
                orgGroups[item.organization_id] = { breached: [], orgName: null };
            }
            orgGroups[item.organization_id].breached.push(item);

    async triggerSLAAlerts(breachedItems, urgentItems) {
        // Group by organization
        const orgGroups = {};
        [...breachedItems, ...urgentItems].forEach(item => {
            if (!orgGroups[item.organization_id]) {
                orgGroups[item.organization_id] = { breached: [], urgent: [], orgName: null };
            }
            if (item.sla_status === 'breach' || item.sla_status === 'critical_breach') {
                orgGroups[item.organization_id].breached.push(item);
            } else {
                orgGroups[item.organization_id].urgent.push(item);
            }

        });

        // Get organization names for better alert messages
        const orgIds = Object.keys(orgGroups);
        if (orgIds.length > 0) {
            const { data: orgs } = await supabase
                .from('organizations')
                .select('id, name')
                .in('id', orgIds);
            
            orgs?.forEach(org => {
                if (orgGroups[org.id]) {
                    orgGroups[org.id].orgName = org.name;
                }
            });
        }

        // Check for existing recent alerts to prevent duplicates (30 min cooldown for 2h SLA)
        // Uses in-memory fallback if database table doesn't exist
        const cooldownAgo = new Date(Date.now() - ALERT_DEDUP_COOLDOWN_MS).toISOString();
        let recentlyAlertedOrgs = new Set();
        
        // Initialize in-memory tracking if not exists (fallback for missing table)
        if (!this.slaAlertCache) {
            this.slaAlertCache = new Map(); // orgId -> timestamp
        }
        
        // Clean old entries from in-memory cache
        const cooldownAgoMs = Date.now() - ALERT_DEDUP_COOLDOWN_MS;
        for (const [orgId, timestamp] of this.slaAlertCache.entries()) {
            if (timestamp < cooldownAgoMs) {
                this.slaAlertCache.delete(orgId);
            }
        }
        
        try {
            const { data: recentAlerts, error } = await supabase
                .from('sla_alert_log')
                .select('organization_id, created_at')
                .gte('created_at', cooldownAgo);
            
            if (!error && recentAlerts) {
                recentlyAlertedOrgs = new Set(recentAlerts.map(a => a.organization_id));
            } else {
                // Table doesn't exist - use in-memory cache instead
                console.log(`[SLAMonitor] Using in-memory dedup (table may not exist)`);
                recentlyAlertedOrgs = new Set(this.slaAlertCache.keys());
            }
        } catch (err) {
            // Table doesn't exist - use in-memory cache
            console.log(`[SLAMonitor] Using in-memory dedup: ${err.message}`);
            recentlyAlertedOrgs = new Set(this.slaAlertCache.keys());
        }
        
        // Get prompt engineers to notify (users with prompt_engineer or master_admin role)
        const { data: promptEngineers } = await supabase

            .from('users')

            .from('profiles')

            .select('id, phone_number, email, full_name')
            .in('system_role', ['prompt_engineer', 'master_admin'])
            .not('phone_number', 'is', null);
        
        // Create alerts and send SMS for organizations not recently alerted
        let alertsSent = 0;
        for (const [orgId, items] of Object.entries(orgGroups)) {
            if (recentlyAlertedOrgs.has(orgId)) {
                console.log(`[SLAMonitor] Skipping alert for org ${orgId} - recently alerted`);
                continue;
            }
            
            if (items.breached.length > 0) {
                const orgName = items.orgName || 'Unknown Organization';
                const oldestItem = items.breached.reduce((oldest, item) => 
                    item.age_minutes > oldest.age_minutes ? item : oldest, items.breached[0]);
                
                // Determine escalation tier based on oldest item age (thresholds in minutes)
                let escalationTier = 'standard';
                let severity = 'warning';
                if (oldestItem.age_minutes >= SLA_THRESHOLDS.CRITICAL_BREACH) {
                    escalationTier = 'critical';
                    severity = 'critical';
                } else if (oldestItem.age_minutes >= SLA_THRESHOLDS.BREACH) {
                    escalationTier = 'high';

                    severity = 'warning';
                }
                
                // Format age in hours and minutes for readability
                const ageHours = Math.floor(oldestItem.age_minutes / 60);
                const ageRemainderMins = oldestItem.age_minutes % 60;
                const ageDisplay = ageHours > 0 
                    ? `${ageHours}h ${ageRemainderMins}m` 
                    : `${ageRemainderMins}m`;
                
                const message = `[${escalationTier.toUpperCase()}] SLA Breach: ${orgName} has ${items.breached.length} item(s) waiting ${ageDisplay}+. Oldest: ${oldestItem.name || oldestItem.type}`;
                
                console.log(`[SLAMonitor] Alert: ${message}`);
                
                // Send SMS to prompt engineers
                if (promptEngineers && promptEngineers.length > 0) {
                    try {
                        const { SMSDeliveryService } = await import('../../domains/notifications/services/SMSDeliveryService.js');
                        const smsService = new SMSDeliveryService();
                        
                        for (const engineer of promptEngineers) {
                            if (engineer.phone_number) {
                                await smsService.sendDirectSMS(engineer.phone_number, message);
                                alertsSent++;
                            }
                        }
                    } catch (smsError) {
                        console.error('[SLAMonitor] Failed to send SMS alerts:', smsError.message);
                    }
                }
                
                // Update in-memory cache
                this.slaAlertCache.set(orgId, Date.now());
                
                // Try to log to database (if table exists)
                try {
                    await supabase.from('sla_alert_log').insert({
                        organization_id: orgId,
                        alert_type: 'sla_breach',
                        severity,
                        message,
                        breached_count: items.breached.length,
                        oldest_item_age_minutes: oldestItem.age_minutes
                    });
                } catch (logError) {
                    // Table may not exist, just log locally
                    console.log(`[SLAMonitor] Could not log to sla_alert_log: ${logError.message}`);

                    severity = 'high';
                }
                
                // Build SMS message
                const message = this.buildSLAAlertMessage(orgName, items.breached.length, items.urgent.length, oldestItem, escalationTier);
                
                // Send SMS to prompt engineers (if any have phone numbers)
                if (promptEngineers && promptEngineers.length > 0) {
                    for (const engineer of promptEngineers) {
                        if (engineer.phone_number) {
                            try {
                                await this.sendSLAAlertSMS(engineer.phone_number, message);
                                alertsSent++;
                                console.log(`[SLAMonitor] SMS sent to ${engineer.full_name || engineer.email}`);
                            } catch (smsError) {
                                console.error(`[SLAMonitor] Failed to send SMS to ${engineer.phone_number}:`, smsError.message);
                            }
                        }
                    }
                }
                
                // Log the alert to prevent duplicates
                try {
                    await supabase.from('sla_alert_log').insert({
                        organization_id: orgId,
                        organization_name: orgName,
                        alert_type: 'sla_breach',
                        severity,
                        escalation_tier: escalationTier,
                        breached_count: items.breached.length,
                        urgent_count: items.urgent.length,
                        oldest_age_minutes: oldestItem.age_minutes,
                        sms_sent_count: alertsSent,
                        created_at: new Date().toISOString()
                    });
                } catch (err) {
                    console.log(`[SLAMonitor] Could not log alert (table may not exist): ${err.message}`);
                }
                
                // Update in-memory cache to prevent duplicate alerts
                this.slaAlertCache.set(orgId, Date.now());
                
                // Also create staff notification for dashboard visibility
                const ageDisplay = this.formatAgeDisplay(oldestItem.age_minutes);
                try {
                    const { default: StaffNotificationService } = await import('../../../domains/notifications/services/StaffNotificationService.js');
                    const staffService = new StaffNotificationService();
                    await staffService.createNotification({
                        type: 'sla_breach',
                        title: `SLA Breach: ${orgName}`,
                        message: `${items.breached.length} items overdue (oldest: ${ageDisplay}). ${items.urgent.length} urgent.`,
                        severity: severity === 'critical' ? 'critical' : 'warning',
                        metadata: {
                            organizationId: orgId,
                            organizationName: orgName,
                            breachedCount: items.breached.length,
                            urgentCount: items.urgent.length,
                            oldestAgeMinutes: oldestItem.age_minutes,
                            escalationTier,
                            actionUrl: '/prompt-engineer'
                        }
                    });
                } catch (notifErr) {
                    console.log(`[SLAMonitor] Could not create staff notification: ${notifErr.message}`);

                }
            }
        }
        

        console.log(`[SLAMonitor] Sent ${alertsSent} SMS alerts to prompt engineers`);

        console.log(`[SLAMonitor] Sent ${alertsSent} SMS alerts`);
        return alertsSent;
    }

    formatAgeDisplay(ageMinutes) {
        if (ageMinutes >= 1440) { // 24 hours
            const days = Math.floor(ageMinutes / 1440);
            const hours = Math.floor((ageMinutes % 1440) / 60);
            return `${days}d ${hours}h`;
        } else if (ageMinutes >= 60) {
            const hours = Math.floor(ageMinutes / 60);
            const mins = ageMinutes % 60;
            return `${hours}h ${mins}m`;
        } else {
            return `${ageMinutes}m`;
        }
    }

    buildSLAAlertMessage(orgName, breachedCount, urgentCount, oldestItem, tier) {
        const tierEmoji = tier === 'critical' ? '🚨' : tier === 'high' ? '⚠️' : '📋';
        const ageDisplay = this.formatAgeDisplay(oldestItem.age_minutes);
        
        return `${tierEmoji} lojiq SLA Alert: ${orgName} has ${breachedCount} overdue item${breachedCount > 1 ? 's' : ''} (oldest: ${ageDisplay}). ${urgentCount > 0 ? `${urgentCount} urgent. ` : ''}Check PE workspace.`;
    }

    async sendSLAAlertSMS(phoneNumber, message) {
        try {
            // Use Twilio master account to send SMS alerts
            const accountSid = process.env.TWILIO_ACCOUNT_SID;
            const authToken = process.env.TWILIO_AUTH_TOKEN;
            const fromNumber = process.env.LOJIQ_NOTIFICATION_PHONE || process.env.TWILIO_PHONE_NUMBER;
            
            if (!accountSid || !authToken || !fromNumber) {
                console.log('[SLAMonitor] Twilio credentials not configured for SMS alerts');
                return false;
            }
            
            const twilio = await import('twilio');
            const client = twilio.default(accountSid, authToken);
            
            await client.messages.create({
                body: message,
                from: fromNumber,
                to: phoneNumber
            });
            
            return true;
        } catch (error) {
            console.error('[SLAMonitor] SMS send error:', error.message);
            throw error;
        }

    }

    getHealth() {
        const runningJobs = this.stats.currentlyRunning.size;
        const failureRate = this.stats.jobsScheduled > 0
            ? this.stats.jobsFailed / this.stats.jobsScheduled
            : 0;

        const workerStats = {};
        for (const [name, worker] of Object.entries(this.workers)) {
            if (worker.getStats) {
                workerStats[name] = worker.getStats();
            }
        }

        const circuitBreakerOpen = Object.values(workerStats).some(
            s => s.circuitBreaker?.state === 'OPEN'
        );

        return {
            status: circuitBreakerOpen || failureRate > 0.5 ? 'unhealthy' : 'healthy',
            isRunning: this.isRunning,
            startedAt: this.stats.startedAt,
            lastHealthCheck: this.lastHealthCheck,
            runningJobs,
            twilioSyncEnabled: this.twilioSyncEnabled,
            developmentMode: isDevelopmentMode,
            stats: {
                scheduled: this.stats.jobsScheduled,
                completed: this.stats.jobsCompleted,
                failed: this.stats.jobsFailed,
                skipped: this.stats.jobsSkipped,
                failureRate: Math.round(failureRate * 100) + '%'
            },
            workers: workerStats,
            queues: queueManager.getAllStats()
        };
    }

    stop() {
        if (!this.isRunning) {
            console.log('[BackgroundJobScheduler] Not running');
            return;
        }

        console.log('[BackgroundJobScheduler] Stopping...');
        this.isRunning = false;

        for (const { name, interval } of this.intervals) {
            clearInterval(interval);
            console.log(`[BackgroundJobScheduler] Cleared interval for ${name}`);
        }
        this.intervals = [];

        queueManager.shutdown();

        console.log('[BackgroundJobScheduler] Stopped');
        this.emit('stopped');
    }

    getStats() {
        return {
            ...this.stats,
            currentlyRunning: Array.from(this.stats.currentlyRunning),
            workers: Object.fromEntries(
                Object.entries(this.workers).map(([name, worker]) => [
                    name,
                    worker.getStats ? worker.getStats() : null
                ])
            )
        };
    }
}

const backgroundJobScheduler = new BackgroundJobScheduler();

export { BackgroundJobScheduler, backgroundJobScheduler };
export default backgroundJobScheduler;
