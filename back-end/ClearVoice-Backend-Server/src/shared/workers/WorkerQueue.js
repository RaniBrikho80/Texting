import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { EventEmitter } from 'events';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

class JobQueue extends EventEmitter {
    constructor(name, options = {}) {
        super();
        this.name = name;
        this.jobs = [];
        this.processing = false;
        this.concurrency = options.concurrency || 1;
        this.activeJobs = 0;
        this.jobTimeout = options.jobTimeout || 60000;
        this.retryAttempts = options.retryAttempts || 3;
        this.retryDelay = options.retryDelay || 5000;
        this.stats = {
            completed: 0,
            failed: 0,
            timedOut: 0,
            waiting: 0
        };
    }

    async add(jobName, data, options = {}) {
        const job = {
            id: `${this.name}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: jobName,
            data,
            attempts: 0,
            maxAttempts: options.attempts || this.retryAttempts,
            timeout: options.timeout || this.jobTimeout,
            priority: options.priority || 0,
            createdAt: Date.now(),
            delay: options.delay || 0
        };

        if (job.delay > 0) {
            setTimeout(() => {
                this.jobs.push(job);
                this.stats.waiting = this.jobs.length;
                this.processQueue();
            }, job.delay);
        } else {
            this.jobs.push(job);
            this.stats.waiting = this.jobs.length;
            this.processQueue();
        }

        return job;
    }

    async processQueue() {
        if (this.activeJobs >= this.concurrency || this.jobs.length === 0) {
            return;
        }

        this.jobs.sort((a, b) => b.priority - a.priority);
        
        while (this.activeJobs < this.concurrency && this.jobs.length > 0) {
            const job = this.jobs.shift();
            this.stats.waiting = this.jobs.length;
            this.activeJobs++;
            this.executeJob(job);
        }
    }

    async executeJob(job) {
        job.attempts++;
        job.startedAt = Date.now();

        const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => {
                reject(new Error(`Job ${job.id} timed out after ${job.timeout}ms`));
            }, job.timeout);
        });

        try {
            const processorPromise = this.processor ? this.processor(job) : Promise.resolve();
            await Promise.race([processorPromise, timeoutPromise]);
            
            job.completedAt = Date.now();
            job.duration = job.completedAt - job.startedAt;
            this.stats.completed++;
            this.emit('completed', job);

        } catch (error) {
            job.failedAt = Date.now();
            job.error = error.message;

            if (error.message.includes('timed out')) {
                this.stats.timedOut++;
                console.error(`[WorkerQueue] Job ${job.name} timed out after ${job.timeout}ms`);
            }

            if (job.attempts < job.maxAttempts) {
                console.log(`[WorkerQueue] Retrying job ${job.name} (attempt ${job.attempts + 1}/${job.maxAttempts})`);
                setTimeout(() => {
                    this.jobs.push(job);
                    this.stats.waiting = this.jobs.length;
                    this.processQueue();
                }, this.retryDelay * job.attempts);
            } else {
                this.stats.failed++;
                this.emit('failed', job, error);
                console.error(`[WorkerQueue] Job ${job.name} failed after ${job.maxAttempts} attempts:`, error.message);
            }
        } finally {
            this.activeJobs--;
            setImmediate(() => this.processQueue());
        }
    }

    process(processor) {
        this.processor = processor;
    }

    getStats() {
        return {
            ...this.stats,
            active: this.activeJobs,
            waiting: this.jobs.length
        };
    }

    drain() {
        this.jobs = [];
        this.stats.waiting = 0;
    }
}

class WorkerThreadQueue extends EventEmitter {
    constructor(name, workerScript, options = {}) {
        super();
        this.name = name;
        this.workerScript = workerScript;
        this.options = options;
        this.worker = null;
        this.pendingJobs = new Map();
        this.jobIdCounter = 0;
        this.isRunning = false;
        this.stats = {
            completed: 0,
            failed: 0,
            timedOut: 0,
            active: 0
        };
    }

    async start() {
        if (this.isRunning) return;

        return new Promise((resolve, reject) => {
            try {
                this.worker = new Worker(this.workerScript, {
                    workerData: { queueName: this.name, options: this.options }
                });

                this.worker.on('message', (message) => {
                    if (message.type === 'ready') {
                        this.isRunning = true;
                        console.log(`[WorkerThreadQueue] Worker ${this.name} started`);
                        resolve();
                    } else if (message.type === 'jobComplete') {
                        this.handleJobComplete(message);
                    } else if (message.type === 'jobFailed') {
                        this.handleJobFailed(message);
                    } else if (message.type === 'log') {
                        console.log(`[Worker:${this.name}]`, message.data);
                    }
                });

                this.worker.on('error', (error) => {
                    console.error(`[WorkerThreadQueue] Worker ${this.name} error:`, error);
                    this.emit('error', error);
                });

                this.worker.on('exit', (code) => {
                    this.isRunning = false;
                    if (code !== 0) {
                        console.error(`[WorkerThreadQueue] Worker ${this.name} exited with code ${code}`);
                    }
                    for (const [jobId, { reject }] of this.pendingJobs) {
                        reject(new Error('Worker exited unexpectedly'));
                    }
                    this.pendingJobs.clear();
                });

            } catch (error) {
                reject(error);
            }
        });
    }

    async add(jobName, data, options = {}) {
        if (!this.isRunning) {
            throw new Error(`Worker ${this.name} is not running`);
        }

        const jobId = `${this.name}-${++this.jobIdCounter}`;
        const timeout = options.timeout || 60000;

        return new Promise((resolve, reject) => {
            const timeoutId = setTimeout(() => {
                this.pendingJobs.delete(jobId);
                this.stats.timedOut++;
                reject(new Error(`Job ${jobId} timed out after ${timeout}ms`));
            }, timeout);

            this.pendingJobs.set(jobId, { resolve, reject, timeoutId });
            this.stats.active++;

            this.worker.postMessage({
                type: 'job',
                jobId,
                jobName,
                data,
                options
            });
        });
    }

    handleJobComplete(message) {
        const pending = this.pendingJobs.get(message.jobId);
        if (pending) {
            clearTimeout(pending.timeoutId);
            this.pendingJobs.delete(message.jobId);
            this.stats.completed++;
            this.stats.active--;
            pending.resolve(message.result);
            this.emit('completed', message.jobId, message.result);
        }
    }

    handleJobFailed(message) {
        const pending = this.pendingJobs.get(message.jobId);
        if (pending) {
            clearTimeout(pending.timeoutId);
            this.pendingJobs.delete(message.jobId);
            this.stats.failed++;
            this.stats.active--;
            pending.reject(new Error(message.error));
            this.emit('failed', message.jobId, message.error);
        }
    }

    async stop() {
        if (!this.isRunning) return;

        this.worker.postMessage({ type: 'shutdown' });
        await new Promise(resolve => {
            this.worker.once('exit', resolve);
            setTimeout(() => {
                this.worker.terminate();
                resolve();
            }, 5000);
        });
        this.isRunning = false;
    }

    getStats() {
        return { ...this.stats };
    }
}

class QueueManager {
    constructor() {
        this.queues = new Map();
        this.workerQueues = new Map();
    }

    createQueue(name, options = {}) {
        if (this.queues.has(name)) {
            return this.queues.get(name);
        }
        const queue = new JobQueue(name, options);
        this.queues.set(name, queue);
        console.log(`[QueueManager] Created queue: ${name}`);
        return queue;
    }

    createWorkerQueue(name, workerScript, options = {}) {
        if (this.workerQueues.has(name)) {
            return this.workerQueues.get(name);
        }
        const queue = new WorkerThreadQueue(name, workerScript, options);
        this.workerQueues.set(name, queue);
        console.log(`[QueueManager] Created worker queue: ${name}`);
        return queue;
    }

    getQueue(name) {
        return this.queues.get(name) || this.workerQueues.get(name);
    }

    getAllStats() {
        const stats = {};
        for (const [name, queue] of this.queues) {
            stats[name] = queue.getStats();
        }
        for (const [name, queue] of this.workerQueues) {
            stats[`worker:${name}`] = queue.getStats();
        }
        return stats;
    }

    async shutdown() {
        console.log('[QueueManager] Shutting down all queues...');
        for (const queue of this.queues.values()) {
            queue.drain();
        }
        for (const queue of this.workerQueues.values()) {
            await queue.stop();
        }
        console.log('[QueueManager] All queues shut down');
    }
}

const queueManager = new QueueManager();

export { JobQueue, WorkerThreadQueue, QueueManager, queueManager };
export default queueManager;
