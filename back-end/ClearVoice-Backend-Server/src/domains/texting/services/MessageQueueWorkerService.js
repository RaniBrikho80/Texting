import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import MessageQueueService from './MessageQueueService.js';

class MessageQueueWorkerService {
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

        this.messageQueueService = MessageQueueService;
        this.isRunning = false;
        this.pollInterval = 30000;
        this.intervalId = null;
        this.batchSize = 20;
    }

    start() {
        if (this.isRunning) {
            logWarn('MessageQueueWorker', 'Worker already running');
            return;
        }

        this.isRunning = true;
        logInfo('MessageQueueWorker', 'Starting message queue worker', {
            pollInterval: this.pollInterval,
            batchSize: this.batchSize
        });

        this.processAllQueues();
        this.intervalId = setInterval(() => this.processAllQueues(), this.pollInterval);
    }

    stop() {
        if (!this.isRunning) {
            return;
        }

        logInfo('MessageQueueWorker', 'Stopping message queue worker');
        clearInterval(this.intervalId);
        this.isRunning = false;
    }

    async processAllQueues() {
        try {
            logDebug('MessageQueueWorker', 'Processing all organization queues');

            const { data: orgsWithPendingMessages, error } = await this.supabase
                .from('texting_message_queue')
                .select('organization_id')
                .eq('status', 'pending')
                .lte('earliest_send_at', new Date().toISOString())
                .order('priority', { ascending: false })
                .limit(100);

            if (error) {
                throw error;
            }

            if (!orgsWithPendingMessages || orgsWithPendingMessages.length === 0) {
                logDebug('MessageQueueWorker', 'No pending messages in any queue');
                return;
            }

            const uniqueOrgIds = [...new Set(orgsWithPendingMessages.map(m => m.organization_id))];

            logInfo('MessageQueueWorker', `Processing queues for ${uniqueOrgIds.length} organizations`);

            let totalProcessed = 0;

            for (const organizationId of uniqueOrgIds) {
                try {
                    const result = await this.messageQueueService.processQueue(
                        organizationId,
                        this.batchSize
                    );

                    if (result && result.processed) {
                        totalProcessed += result.processed;
                    }

                } catch (error) {
                    logError('MessageQueueWorker', 'Failed to process queue for org', {
                        organizationId,
                        error: error.message
                    });
                }
            }

            logInfo('MessageQueueWorker', 'Queue processing cycle complete', {
                organizationsProcessed: uniqueOrgIds.length,
                messagesProcessed: totalProcessed
            });

        } catch (error) {
            logError('MessageQueueWorker', 'Error in worker loop', {
                error: error.message,
                stack: error.stack
            });
        }
    }

    async getWorkerStatus() {
        try {
            const { data: queueStats, error } = await this.supabase
                .from('texting_message_queue')
                .select('status, organization_id')
                .order('created_at', { ascending: false })
                .limit(1000);

            if (error) {
                throw error;
            }

            const stats = {
                isRunning: this.isRunning,
                pollInterval: this.pollInterval,
                batchSize: this.batchSize,
                queues: {}
            };

            if (queueStats) {
                queueStats.forEach(entry => {
                    if (!stats.queues[entry.organization_id]) {
                        stats.queues[entry.organization_id] = {
                            pending: 0,
                            processing: 0,
                            sent: 0,
                            failed: 0,
                            cancelled: 0
                        };
                    }
                    if (stats.queues[entry.organization_id].hasOwnProperty(entry.status)) {
                        stats.queues[entry.organization_id][entry.status]++;
                    }
                });
            }

            return stats;

        } catch (error) {
            logError('MessageQueueWorker', 'Failed to get worker status', {
                error: error.message
            });
            return {
                isRunning: this.isRunning,
                error: error.message
            };
        }
    }
}

export default new MessageQueueWorkerService();
