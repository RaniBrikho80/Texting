import express from 'express';
import {
    handleUltravoxCallCompletion,
    handleUltravoxCallStatus,
    verifyUltravoxWebhookSignature
} from '../webhooks/ultravox-call-completion.js';
import { logInfo } from '../../../../logger.js';

const router = express.Router();

// Log incoming webhook requests (minimal logging for production)
router.use((req, res, next) => {
    // Only log at debug level to reduce noise in production
    // Use DEBUG=ultravox to enable verbose logging
    if (process.env.DEBUG?.includes('ultravox')) {
        console.log('[UltravoxWebhook] Headers:', req.headers);
        console.log('[UltravoxWebhook] Body:', req.body);
    }
    next();
});

/**
 * POST /api/v1/ultravox/webhooks/call-completion
 * Handle call completion webhook from Ultravox
 * This endpoint is called when an Ultravox call ends
 */
router.post('/call-completion', 
    verifyUltravoxWebhookSignature,
    handleUltravoxCallCompletion
);

/**
 * POST /api/v1/ultravox/webhooks/call-status
 * Handle call status updates from Ultravox
 * This endpoint is called during various stages of the call
 */
router.post('/call-status',
    verifyUltravoxWebhookSignature,
    handleUltravoxCallStatus
);

/**
 * GET /api/v1/ultravox/webhooks/health
 * Health check endpoint for webhook service
 */
router.get('/health', (req, res) => {
    res.status(200).json({
        status: 'healthy',
        service: 'ultravox-webhooks',
        timestamp: new Date().toISOString()
    });
});

export default router;