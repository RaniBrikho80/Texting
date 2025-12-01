import { EventEmitter } from 'events';
import TwilioSyncWorker from './TwilioSyncWorker.js';
import { queueManager } from './WorkerQueue.js';

const TWILIO_SYNC_INTERVAL = 15000;
const HEALTH_CHECK_INTERVAL = 30000;

// Check if we're in development mode
const isDevelopmentMode = (process.env.APP_ENVIRONMENT || 'development') === 'development';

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
