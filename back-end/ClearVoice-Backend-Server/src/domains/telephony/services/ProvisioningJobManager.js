import { v4 as uuidv4 } from 'uuid';

/**
 * ProvisioningJobManager - Manages background phone number provisioning jobs
 * Tracks job progress, status, and provides real-time updates via Socket.IO
 */
class ProvisioningJobManager {
    constructor() {
        // In-memory job storage: { jobId: jobData }
        this.jobs = new Map();
        this.io = null; // Will be set when Socket.IO instance is available
    }

    /**
     * Set Socket.IO instance for real-time updates
     */
    setSocketIO(io) {
        this.io = io;
        console.log('[ProvisioningJobManager] Socket.IO instance configured');
    }

    /**
     * Create a new provisioning job
     */
    createJob(organizationId, areaCodes) {
        const jobId = uuidv4();
        const job = {
            jobId,
            organizationId,
            status: 'running', // running, completed, failed
            areaCodes: [...areaCodes],
            totalCount: areaCodes.length,
            processedCount: 0,
            successfulNumbers: [],
            failedAreaCodes: [],
            startTime: new Date(),
            endTime: null,
            currentAreaCode: null,
            estimatedCompletionTime: null
        };

        this.jobs.set(jobId, job);
        console.log(`[ProvisioningJobManager] Created job ${jobId} for org ${organizationId} with ${areaCodes.length} area codes`);
        
        return job;
    }

    /**
     * Update job progress (called after each area code is processed)
     */
    updateProgress(jobId, currentAreaCode, success, phoneNumber = null, error = null) {
        const job = this.jobs.get(jobId);
        if (!job) {
            console.warn(`[ProvisioningJobManager] Job ${jobId} not found`);
            return;
        }

        job.processedCount++;
        job.currentAreaCode = currentAreaCode;

        if (success && phoneNumber) {
            job.successfulNumbers.push({ area_code: currentAreaCode, phone_number: phoneNumber });
        } else {
            job.failedAreaCodes.push({ area_code: currentAreaCode, error: error || 'Unknown error' });
        }

        // Calculate estimated completion time
        const elapsed = Date.now() - job.startTime.getTime();
        const avgTimePerAreaCode = elapsed / job.processedCount;
        const remaining = job.totalCount - job.processedCount;
        job.estimatedCompletionTime = new Date(Date.now() + (avgTimePerAreaCode * remaining));

        // Emit Socket.IO progress event
        if (this.io) {
            const progressData = {
                jobId: job.jobId,
                organizationId: job.organizationId,
                status: job.status,
                progress: {
                    current: job.processedCount,
                    total: job.totalCount,
                    percentage: Math.round((job.processedCount / job.totalCount) * 100),
                    currentAreaCode,
                    successCount: job.successfulNumbers.length,
                    failureCount: job.failedAreaCodes.length,
                    estimatedSecondsRemaining: Math.ceil((job.estimatedCompletionTime - Date.now()) / 1000)
                },
                lastUpdate: new Date()
            };

            // Emit to organization-specific room
            this.io.to(`org:${job.organizationId}`).emit('provisioning:progress', progressData);
            console.log(`[ProvisioningJobManager] Emitted progress for job ${jobId}: ${job.processedCount}/${job.totalCount}`);
        }

        return job;
    }

    /**
     * Mark job as completed
     */
    completeJob(jobId, status = 'completed') {
        const job = this.jobs.get(jobId);
        if (!job) return null;

        job.status = status;
        job.endTime = new Date();
        job.estimatedCompletionTime = null;

        // Emit completion event
        if (this.io) {
            const completionData = {
                jobId: job.jobId,
                organizationId: job.organizationId,
                status: job.status,
                summary: {
                    total: job.totalCount,
                    successful: job.successfulNumbers.length,
                    failed: job.failedAreaCodes.length,
                    duration: Math.ceil((job.endTime - job.startTime) / 1000)
                },
                successfulNumbers: job.successfulNumbers,
                failedAreaCodes: job.failedAreaCodes
            };

            this.io.to(`org:${job.organizationId}`).emit('provisioning:complete', completionData);
            console.log(`[ProvisioningJobManager] Job ${jobId} completed: ${job.successfulNumbers.length} successful, ${job.failedAreaCodes.length} failed`);
        }

        // Keep job in memory for 5 minutes for status queries
        setTimeout(() => {
            this.jobs.delete(jobId);
            console.log(`[ProvisioningJobManager] Cleaned up job ${jobId} from memory`);
        }, 5 * 60 * 1000);

        return job;
    }

    /**
     * Get job status
     */
    getJob(jobId) {
        return this.jobs.get(jobId);
    }

    /**
     * Get active job for an organization
     */
    getActiveJobForOrganization(organizationId) {
        for (const job of this.jobs.values()) {
            if (job.organizationId === organizationId && job.status === 'running') {
                return job;
            }
        }
        return null;
    }

    /**
     * Get all active jobs
     */
    getActiveJobs() {
        return Array.from(this.jobs.values()).filter(job => job.status === 'running');
    }
}

// Export singleton instance
const provisioningJobManager = new ProvisioningJobManager();
export default provisioningJobManager;
