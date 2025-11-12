import { logInfo, logDebug, logWarn } from '../../../shared/logger.js';

/**
 * Active Calls Socket.IO Emitter
 * Handles real-time active calls updates via WebSocket at organization scope
 * Reduces need for aggressive 2-second frontend polling
 */
class ActiveCallsSocketEmitter {
    constructor() {
        // Track last emit time to batch rapid updates
        this.lastEmitTime = new Map();
        this.batchDelay = 400; // Batch updates within 400ms window
        this.pendingEmits = new Map();
    }

    /**
     * Get Socket.IO instance
     * @private
     */
    getIO() {
        if (!global.io) {
            logWarn('ACTIVE_CALLS_SOCKET', '❌ Socket.IO not available (global.io is undefined), skipping emit');
            return null;
        }
        return global.io;
    }

    /**
     * Emit active calls update to all listeners in organization room
     * Batches rapid updates to prevent flooding
     * @param {string} organizationId - Organization ID
     * @param {Array} activeCalls - Array of active call objects
     */
    emitActiveCallsUpdate(organizationId, activeCalls) {
        const io = this.getIO();
        if (!io) return;

        const key = `active-calls-${organizationId}`;
        
        // Clear any pending emit
        if (this.pendingEmits.has(key)) {
            clearTimeout(this.pendingEmits.get(key));
        }

        logInfo('ACTIVE_CALLS_SOCKET', `📋 Batching active calls update for org ${organizationId}: ${activeCalls.length} calls (will emit in ${this.batchDelay}ms)`);

        // Batch updates: only emit after batchDelay ms of inactivity
        const timeout = setTimeout(() => {
            io.to(`org:${organizationId}`).emit('active-calls:update', {
                organizationId,
                activeCalls,
                count: activeCalls.length,
                timestamp: new Date().toISOString()
            });

            this.lastEmitTime.set(key, Date.now());
            this.pendingEmits.delete(key);

            logInfo('ACTIVE_CALLS_SOCKET', `✅ Socket.IO emitted active-calls:update to room org:${organizationId}: ${activeCalls.length} calls`);
        }, this.batchDelay);

        this.pendingEmits.set(key, timeout);
    }

    /**
     * Emit immediate active calls update (no batching)
     * Use for critical state changes that require instant notification
     * @param {string} organizationId - Organization ID
     * @param {Array} activeCalls - Array of active call objects
     */
    emitActiveCallsImmediate(organizationId, activeCalls) {
        const io = this.getIO();
        if (!io) return;

        io.to(`org:${organizationId}`).emit('active-calls:update', {
            organizationId,
            activeCalls,
            count: activeCalls.length,
            timestamp: new Date().toISOString()
        });

        logDebug('ActiveCallsSocketEmitter', `Emitted immediate active calls update for org ${organizationId}: ${activeCalls.length} calls`);
    }

    /**
     * Cleanup any pending emits for an organization
     * Call this when organization is deleted or deactivated
     * @param {string} organizationId - Organization ID
     */
    cleanup(organizationId) {
        const key = `active-calls-${organizationId}`;
        
        if (this.pendingEmits.has(key)) {
            clearTimeout(this.pendingEmits.get(key));
            this.pendingEmits.delete(key);
        }
        this.lastEmitTime.delete(key);

        logDebug('ActiveCallsSocketEmitter', `Cleaned up pending emits for org ${organizationId}`);
    }
}

// Export singleton instance
export default new ActiveCallsSocketEmitter();
