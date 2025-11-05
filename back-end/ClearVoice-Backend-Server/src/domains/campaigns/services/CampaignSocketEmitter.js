import { logInfo, logDebug } from '../../../shared/logger.js';

/**
 * Campaign Socket.IO Emitter
 * Handles real-time campaign progress and stats updates via WebSocket
 * Reduces need for aggressive frontend polling
 */
class CampaignSocketEmitter {
    constructor() {
        // Track last emit time to batch rapid updates
        this.lastEmitTime = new Map();
        this.batchDelay = 500; // Batch updates within 500ms window
        this.pendingEmits = new Map();
    }

    /**
     * Get Socket.IO instance
     * @private
     */
    getIO() {
        if (!global.io) {
            logDebug('CampaignSocketEmitter', 'Socket.IO not available, skipping emit');
            return null;
        }
        return global.io;
    }

    /**
     * Emit campaign progress update to all listeners in campaign room
     * Batches rapid updates to prevent flooding
     * @param {string} campaignId - Campaign ID
     * @param {string} organizationId - Organization ID
     * @param {Object} progress - Progress data
     */
    emitCampaignProgress(campaignId, organizationId, progress) {
        const io = this.getIO();
        if (!io) return;

        const key = `progress-${campaignId}`;
        
        // Clear any pending emit
        if (this.pendingEmits.has(key)) {
            clearTimeout(this.pendingEmits.get(key));
        }

        // Batch updates: only emit after batchDelay ms of inactivity
        const timeout = setTimeout(() => {
            io.to(`campaign:${campaignId}`).emit('campaign:progress', {
                campaignId,
                organizationId,
                progress,
                timestamp: new Date().toISOString()
            });

            this.lastEmitTime.set(key, Date.now());
            this.pendingEmits.delete(key);

            logDebug('CampaignSocketEmitter', `Emitted progress for campaign ${campaignId}`);
        }, this.batchDelay);

        this.pendingEmits.set(key, timeout);
    }

    /**
     * Emit campaign stats update to all listeners in campaign room
     * Batches rapid updates to prevent flooding
     * @param {string} campaignId - Campaign ID
     * @param {string} organizationId - Organization ID
     * @param {Object} stats - Stats data
     */
    emitCampaignStats(campaignId, organizationId, stats) {
        const io = this.getIO();
        if (!io) return;

        const key = `stats-${campaignId}`;
        
        // Clear any pending emit
        if (this.pendingEmits.has(key)) {
            clearTimeout(this.pendingEmits.get(key));
        }

        // Batch updates: only emit after batchDelay ms of inactivity
        const timeout = setTimeout(() => {
            io.to(`campaign:${campaignId}`).emit('campaign:stats', {
                campaignId,
                organizationId,
                stats,
                timestamp: new Date().toISOString()
            });

            this.lastEmitTime.set(key, Date.now());
            this.pendingEmits.delete(key);

            logDebug('CampaignSocketEmitter', `Emitted stats for campaign ${campaignId}`);
        }, this.batchDelay);

        this.pendingEmits.set(key, timeout);
    }

    /**
     * Emit combined campaign data update (progress + stats)
     * Reduces number of Socket.IO messages by combining data
     * @param {string} campaignId - Campaign ID
     * @param {string} organizationId - Organization ID
     * @param {Object} data - Combined data object with progress and/or stats
     */
    emitCampaignUpdate(campaignId, organizationId, data) {
        const io = this.getIO();
        if (!io) return;

        const key = `update-${campaignId}`;
        
        // Clear any pending emit
        if (this.pendingEmits.has(key)) {
            clearTimeout(this.pendingEmits.get(key));
        }

        // Batch updates: only emit after batchDelay ms of inactivity
        const timeout = setTimeout(() => {
            io.to(`campaign:${campaignId}`).emit('campaign:update', {
                campaignId,
                organizationId,
                ...data,
                timestamp: new Date().toISOString()
            });

            this.lastEmitTime.set(key, Date.now());
            this.pendingEmits.delete(key);

            logDebug('CampaignSocketEmitter', `Emitted combined update for campaign ${campaignId}`);
        }, this.batchDelay);

        this.pendingEmits.set(key, timeout);
    }

    /**
     * Emit campaign status change (launched, paused, completed, etc.)
     * These are immediate (not batched) as they're critical state changes
     * @param {string} campaignId - Campaign ID
     * @param {string} organizationId - Organization ID
     * @param {string} status - New status
     * @param {Object} metadata - Additional metadata
     */
    emitCampaignStatusChange(campaignId, organizationId, status, metadata = {}) {
        const io = this.getIO();
        if (!io) return;

        // Status changes are critical - emit immediately without batching
        io.to(`campaign:${campaignId}`).emit('campaign:status-change', {
            campaignId,
            organizationId,
            status,
            metadata,
            timestamp: new Date().toISOString()
        });

        logInfo('CampaignSocketEmitter', `Emitted status change for campaign ${campaignId}: ${status}`);
    }

    /**
     * Cleanup any pending emits for a campaign
     * Call this when a campaign is deleted or archived
     * @param {string} campaignId - Campaign ID
     */
    cleanup(campaignId) {
        const keys = [`progress-${campaignId}`, `stats-${campaignId}`, `update-${campaignId}`];
        
        keys.forEach(key => {
            if (this.pendingEmits.has(key)) {
                clearTimeout(this.pendingEmits.get(key));
                this.pendingEmits.delete(key);
            }
            this.lastEmitTime.delete(key);
        });

        logDebug('CampaignSocketEmitter', `Cleaned up pending emits for campaign ${campaignId}`);
    }
}

// Export singleton instance
export default new CampaignSocketEmitter();
