/**
 * Campaign Monitor Socket.io Event Emitter
 * 
 * This module provides real-time Socket.io event emissions for the Master Admin
 * Live Campaign Monitor dashboard. It emits events when calls are started, updated, or ended.
 */

let ioInstance = null;

/**
 * Initialize the Socket.io instance for campaign monitoring
 * @param {SocketIOServer} io - The Socket.io server instance
 */
export function initializeCampaignMonitorSocket(io) {
    ioInstance = io;
    console.log('[CampaignMonitorSocket] Socket.io instance initialized for campaign monitoring');
}

/**
 * Emit a call started event to master admin monitor room
 * @param {string} callSid - The Twilio call SID
 * @param {string} organization_id - The organization ID
 * @param {Object} callData - Call data object
 */
export function emitCallStarted(callSid, organization_id, callData) {
    if (!ioInstance) {
        return;
    }

    try {
        const event = {
            event_type: 'call_started',
            call_sid: callSid,
            organization_id: organization_id,
            call_data: {
                phone_number: callData.to || callData.phone_number,
                lead_name: callData.lead_name || 'Unknown',
                campaign_id: callData.campaign_id,
                status: callData.status,
                started_at: callData.created_at || new Date().toISOString()
            },
            timestamp: new Date().toISOString()
        };

        ioInstance.to('master-admin:live-monitor').emit('campaign:call:started', event);
    } catch (error) {
        console.error('[CampaignMonitorSocket] Error emitting call started event:', error);
    }
}

/**
 * Emit a call updated event to master admin monitor room
 * @param {string} callSid - The Twilio call SID
 * @param {string} organization_id - The organization ID
 * @param {Object} callData - Updated call data object
 */
export function emitCallUpdated(callSid, organization_id, callData) {
    if (!ioInstance) {
        return;
    }

    try {
        const event = {
            event_type: 'call_updated',
            call_sid: callSid,
            organization_id: organization_id,
            call_data: {
                status: callData.status,
                duration: callData.duration || 0
            },
            timestamp: new Date().toISOString()
        };

        ioInstance.to('master-admin:live-monitor').emit('campaign:call:updated', event);
    } catch (error) {
        console.error('[CampaignMonitorSocket] Error emitting call updated event:', error);
    }
}

/**
 * Emit a call ended event to master admin monitor room
 * @param {string} callSid - The Twilio call SID
 * @param {string} organization_id - The organization ID
 * @param {Object} callData - Final call data object
 */
export function emitCallEnded(callSid, organization_id, callData) {
    if (!ioInstance) {
        return;
    }

    try {
        const event = {
            event_type: 'call_ended',
            call_sid: callSid,
            organization_id: organization_id,
            call_data: {
                status: callData.status,
                duration: callData.duration || 0,
                ended_at: callData.ended_at || new Date().toISOString()
            },
            timestamp: new Date().toISOString()
        };

        ioInstance.to('master-admin:live-monitor').emit('campaign:call:ended', event);
    } catch (error) {
        console.error('[CampaignMonitorSocket] Error emitting call ended event:', error);
    }
}

/**
 * Emit a full stats refresh event with all active calls and metrics
 * @param {Object} stats - Complete statistics object
 */
export function emitStatsRefresh(stats) {
    if (!ioInstance) {
        return;
    }

    try {
        ioInstance.to('master-admin:live-monitor').emit('campaign:stats:refresh', {
            event_type: 'stats_refresh',
            ...stats,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('[CampaignMonitorSocket] Error emitting stats refresh event:', error);
    }
}
