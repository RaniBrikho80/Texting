import { EventEmitter } from 'events';
import TwilioSyncWorker from './TwilioSyncWorker.js';
import { queueManager } from './WorkerQueue.js';
import { createClient } from '@supabase/supabase-js';

const TWILIO_SYNC_INTERVAL = 15000;
const HEALTH_CHECK_INTERVAL = 30000;
const DEAL_ARCHIVE_INTERVAL = 60 * 60 * 1000; // Run hourly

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
