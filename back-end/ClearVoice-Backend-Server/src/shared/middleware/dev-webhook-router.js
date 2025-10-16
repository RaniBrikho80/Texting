import axios from 'axios';
import { logInfo, logError, logWarn } from '../../../logger.js';

const DEV_ORG_ID = '2285e5ba-7b4a-4c2b-8661-a4336924eec6'; // lojiq Development Team
const DEV_BACKEND_URL = process.env.DEV_BACKEND_URL;
const DEV_WEBHOOK_SECRET = process.env.DEV_WEBHOOK_SECRET;

/**
 * Checks if a request should be routed to the development backend
 * @param {string} organizationId - The organization ID extracted from the webhook
 * @returns {boolean} - True if this is a development org request
 */
export function isDevOrganization(organizationId) {
    return organizationId === DEV_ORG_ID;
}

/**
 * Forwards a webhook request to the development backend
 * @param {object} req - Express request object
 * @param {string} endpoint - The endpoint path to forward to (e.g., '/api/v1/ai-agents/incoming')
 * @returns {Promise<object>} - The response from the dev backend
 */
export async function forwardToDevBackend(req, endpoint) {
    const startTime = Date.now();
    
    if (!DEV_BACKEND_URL) {
        logError('DevWebhookRouter', 'DEV_BACKEND_URL not configured - cannot forward request');
        throw new Error('Development backend URL not configured');
    }

    if (!DEV_WEBHOOK_SECRET) {
        logError('DevWebhookRouter', 'DEV_WEBHOOK_SECRET not configured - cannot forward request');
        throw new Error('Development webhook secret not configured');
    }

    // Remove trailing slash from DEV_BACKEND_URL to avoid double slashes
    const baseUrl = DEV_BACKEND_URL.endsWith('/') ? DEV_BACKEND_URL.slice(0, -1) : DEV_BACKEND_URL;
    const targetUrl = `${baseUrl}${endpoint}`;
    const contentType = req.headers['content-type'] || 'application/json';
    
    // Determine the request payload format based on content type
    let requestData;
    if (contentType.includes('application/x-www-form-urlencoded')) {
        // For form-encoded data (Twilio), re-encode the parsed body
        const URLSearchParams = (await import('url')).URLSearchParams;
        const params = new URLSearchParams();
        
        for (const [key, value] of Object.entries(req.body || {})) {
            params.append(key, value);
        }
        
        requestData = params.toString();
        
        logInfo('DevWebhookRouter', `Forwarding form-encoded request to dev backend`, {
            endpoint,
            targetUrl,
            method: req.method,
            originalPath: req.path,
            bodyKeys: Object.keys(req.body || {}),
            contentType: 'application/x-www-form-urlencoded',
            payloadLength: requestData.length
        });
    } else {
        // For JSON data (Ultravox), send as-is
        requestData = req.body;
        
        logInfo('DevWebhookRouter', `Forwarding JSON request to dev backend`, {
            endpoint,
            targetUrl,
            method: req.method,
            originalPath: req.path,
            bodyKeys: Object.keys(req.body || {}),
            contentType: 'application/json'
        });
    }

    try {
        // Forward the request to the dev backend with authentication header
        const response = await axios({
            method: req.method,
            url: targetUrl,
            data: requestData,
            headers: {
                'Content-Type': contentType,
                'X-Dev-Webhook-Secret': DEV_WEBHOOK_SECRET,
                'X-Original-Path': req.path,
                'X-Forwarded-From': 'production'
            },
            timeout: 30000 // 30 second timeout
        });

        const duration = Date.now() - startTime;
        logInfo('DevWebhookRouter', `Dev backend responded successfully`, {
            endpoint,
            statusCode: response.status,
            duration: `${duration}ms`
        });

        return {
            success: true,
            data: response.data,
            status: response.status,
            headers: response.headers
        };
    } catch (error) {
        const duration = Date.now() - startTime;
        
        logError('DevWebhookRouter', `Failed to forward to dev backend`, {
            endpoint,
            targetUrl,
            error: error.message,
            duration: `${duration}ms`,
            statusCode: error.response?.status,
            responseData: error.response?.data
        });

        throw new Error(`Dev backend forwarding failed: ${error.message}`);
    }
}

/**
 * Validates incoming requests from production backend (when this IS the dev backend)
 * @param {object} req - Express request object
 * @returns {boolean} - True if request is properly authenticated
 */
export function validateDevWebhookRequest(req) {
    const incomingSecret = req.headers['x-dev-webhook-secret'];
    const forwardedFrom = req.headers['x-forwarded-from'];

    if (!DEV_WEBHOOK_SECRET) {
        logWarn('DevWebhookRouter', 'DEV_WEBHOOK_SECRET not configured - cannot validate incoming requests');
        return false;
    }

    if (forwardedFrom !== 'production') {
        logWarn('DevWebhookRouter', 'Request not from production backend', {
            forwardedFrom,
            headers: req.headers
        });
        return false;
    }

    if (incomingSecret !== DEV_WEBHOOK_SECRET) {
        logError('DevWebhookRouter', 'Invalid webhook secret on forwarded request');
        return false;
    }

    return true;
}

/**
 * Logs routing decision for debugging
 * @param {string} organizationId - The organization ID
 * @param {string} endpoint - The endpoint being called
 * @param {boolean} isRouted - Whether it's being routed to dev
 */
export function logRoutingDecision(organizationId, endpoint, isRouted) {
    if (isRouted) {
        logInfo('DevWebhookRouter', `🔀 ROUTING TO DEV BACKEND`, {
            organizationId,
            endpoint,
            devOrgId: DEV_ORG_ID,
            devBackendUrl: DEV_BACKEND_URL
        });
    } else {
        logInfo('DevWebhookRouter', `✅ Processing in production (not dev org)`, {
            organizationId,
            endpoint
        });
    }
}
