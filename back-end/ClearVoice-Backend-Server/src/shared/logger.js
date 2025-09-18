import {
    LOG_LEVELS,
    CURRENT_LOG_LEVEL,
    DISABLE_HEARTBEAT_LOGS,
    DISABLE_STATUS_BROADCAST_LOGS,
    DISABLE_DEVICE_STATUS_LOGS,
    DISABLE_CLEANUP_LOGS,
    DISABLE_AUTH_LOGS,
    DISABLE_CAMPAIGN_DEBUG_LOGS,
    DISABLE_DID_LOOKUP_LOGS,
    DISABLE_WEBHOOK_DEBUG_LOGS,
    DISABLE_CAMPAIGN_QUEUE_LOGS,
    DISABLE_AUTODIALER_DEBUG_LOGS,
    DISABLE_RECEPTIONIST_DEBUG_LOGS,
    DISABLE_RECEPTIONIST_WEBHOOK_LOGS,
    DISABLE_RECEPTIONIST_SERVICE_LOGS
} from './logging-config.js';

const getLogPrefix = (level, category) => {
    const timestamp = new Date().toISOString();
    
    switch(level) {
        case LOG_LEVELS.CRITICAL:
            return `[${timestamp}] 🔴 CRITICAL [${category}]`;
        case LOG_LEVELS.IMPORTANT:
            return `[${timestamp}] 🟠 IMPORTANT [${category}]`;
        case LOG_LEVELS.INFO:
            return `[${timestamp}] 🔵 INFO [${category}]`;
        case LOG_LEVELS.DEBUG:
            return `[${timestamp}] ⚪ DEBUG [${category}]`;
        case LOG_LEVELS.TRACE:
            return `[${timestamp}] 🔍 TRACE [${category}]`;
        default:
            return `[${timestamp}] [${category}]`;
    }
};

const log = (level, category, message, data = null) => {
    // Skip heartbeat logs if disabled
    if (DISABLE_HEARTBEAT_LOGS && category === 'HEARTBEAT') {
        return;
    }
    
    // Skip status broadcast logs if disabled
    if (DISABLE_STATUS_BROADCAST_LOGS && category === 'BROADCAST') {
        return;
    }
    
    // Skip device status logs if disabled
    if (DISABLE_DEVICE_STATUS_LOGS && category === 'DEVICE') {
        return;
    }
    
    // Skip cleanup logs if disabled
    if (DISABLE_CLEANUP_LOGS && (category === 'CLEANUP' || category === 'CLEANUP_AGENTS')) {
        return;
    }
    
    // Skip authentication logs if disabled
    if (DISABLE_AUTH_LOGS && (category === 'AuthMiddleware' || category === 'AUTH')) {
        return;
    }
    
    // Skip campaign logs if disabled
    if (DISABLE_CAMPAIGN_DEBUG_LOGS && (
        category === 'CAMPAIGN' ||
        category === 'CampaignEngine' ||
        category === 'Campaign' ||
        category === 'Campaign AMD' ||
        category === 'AMD'
    )) {
        return;
    }
    
    // Skip DID lookup logs if disabled
    if (DISABLE_DID_LOOKUP_LOGS && (
        category === 'DID_LOOKUP' ||
        category === 'DIDService' ||
        category === 'Local Presence DID Lookup' ||
        category === 'DIDCallLimitService'
    )) {
        return;
    }
    
    // Skip webhook logs if disabled
    if (DISABLE_WEBHOOK_DEBUG_LOGS && (
        category === 'WEBHOOK' ||
        category === 'Webhook' ||
        category === 'TwilioWebhook' ||
        category === 'CALL_STATUS' ||
        category === 'connect-action' ||
        category.includes('Webhook')
    )) {
        return;
    }
    
    // Skip campaign queue logs if disabled
    if (DISABLE_CAMPAIGN_QUEUE_LOGS && (
        category === 'CAMPAIGN_QUEUE' ||
        category === 'CampaignQueue' ||
        category === 'CALL_CHECK_QUEUE'
    )) {
        return;
    }
    
    // Skip autodialer logs if disabled
    if (DISABLE_AUTODIALER_DEBUG_LOGS && (
        category === 'Autodialer' ||
        category === 'AUTODIALER' ||
        category === 'AutoDialer'
    )) {
        return;
    }
    
    // Skip receptionist logs if disabled
    if (DISABLE_RECEPTIONIST_DEBUG_LOGS && (
        category === 'RECEPTIONIST' ||
        category === 'ReceptionistService' ||
        category === 'Receptionist'
    )) {
        return;
    }
    
    // Skip receptionist webhook logs if disabled
    if (DISABLE_RECEPTIONIST_WEBHOOK_LOGS && (
        category === 'receptionist-webhooks' ||
        category === 'RECEPTIONIST_WEBHOOK' ||
        category.includes('receptionist') && category.includes('webhook')
    )) {
        return;
    }
    
    // Skip receptionist service logs if disabled
    if (DISABLE_RECEPTIONIST_SERVICE_LOGS && (
        category === 'ReceptionistService' ||
        category === 'RECEPTIONIST_SERVICE' ||
        category.includes('ReceptionistService')
    )) {
        return;
    }
    
    if (level <= CURRENT_LOG_LEVEL) {
        const prefix = getLogPrefix(level, category);
        
        if (data) {
            console.log(`${prefix} ${message}`, data);
        } else {
            console.log(`${prefix} ${message}`);
        }
    }
};

// Shorthand methods for different log levels
export const logCritical = (category, message, data = null) => log(LOG_LEVELS.CRITICAL, category, message, data);
export const logImportant = (category, message, data = null) => log(LOG_LEVELS.IMPORTANT, category, message, data);
export const logInfo = (category, message, data = null) => log(LOG_LEVELS.INFO, category, message, data);
export const logDebug = (category, message, data = null) => log(LOG_LEVELS.DEBUG, category, message, data);
export const logTrace = (category, message, data = null) => log(LOG_LEVELS.TRACE, category, message, data);

// Export aliases if used elsewhere (e.g., logError, logWarn)
export const logError = logImportant;
export const logWarn = logImportant;