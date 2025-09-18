import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import smartTransferService from '../services/SmartTransferService.js';

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// SmartTransferService is imported as a singleton instance, no need to instantiate

/**
 * Webhook signature verification middleware
 * Validates that webhooks come from trusted sources
 */
const verifyWebhookSignature = (req, res, next) => {
    try {
        const signature = req.headers['x-webhook-signature'];
        const timestamp = req.headers['x-webhook-timestamp'];
        const webhookSecret = process.env.WEBHOOK_SECRET || 'default-webhook-secret';
        
        if (!signature || !timestamp) {
            logWarn('receptionist-webhooks', 'Missing webhook signature or timestamp', {
                signature: !!signature,
                timestamp: !!timestamp,
                path: req.path
            });
            return res.status(401).json({ error: 'Missing webhook signature or timestamp' });
        }
        
        // Check timestamp to prevent replay attacks (5 minute window)
        const timestampNum = parseInt(timestamp);
        const now = Math.floor(Date.now() / 1000);
        if (Math.abs(now - timestampNum) > 300) {
            logWarn('receptionist-webhooks', 'Webhook timestamp too old', {
                timestamp: timestampNum,
                now: now,
                diff: Math.abs(now - timestampNum)
            });
            return res.status(401).json({ error: 'Webhook timestamp too old' });
        }
        
        // Verify signature
        const payload = JSON.stringify(req.body);
        const expectedSignature = crypto
            .createHmac('sha256', webhookSecret)
            .update(`${timestamp}.${payload}`)
            .digest('hex');
        
        const providedSignature = signature.replace('sha256=', '');
        
        if (!crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(providedSignature))) {
            logError('receptionist-webhooks', 'Invalid webhook signature', {
                path: req.path,
                providedSignature: providedSignature.substring(0, 8) + '...',
                expectedSignature: expectedSignature.substring(0, 8) + '...'
            });
            return res.status(401).json({ error: 'Invalid webhook signature' });
        }
        
        logDebug('receptionist-webhooks', 'Webhook signature verified successfully', {
            path: req.path,
            timestamp: timestampNum
        });
        
        next();
    } catch (error) {
        logError('receptionist-webhooks', 'Error verifying webhook signature', error);
        return res.status(500).json({ error: 'Webhook verification failed' });
    }
};

/**
 * Organization context middleware
 * Extracts organization context from webhook payload
 */
const extractOrganizationContext = async (req, res, next) => {
    try {
        const { organization_id, call_id, agent_id } = req.body;
        
        if (!organization_id) {
            logError('receptionist-webhooks', 'Missing organization_id in webhook payload', req.body);
            return res.status(400).json({ error: 'Missing organization_id in webhook payload' });
        }
        
        // Validate organization exists
        const { data: organization, error: orgError } = await supabase
            .from('organizations')
            .select('id, name, settings')
            .eq('id', organization_id)
            .single();
            
        if (orgError || !organization) {
            logError('receptionist-webhooks', 'Invalid organization_id in webhook', {
                organization_id,
                error: orgError
            });
            return res.status(400).json({ error: 'Invalid organization_id' });
        }
        
        // Add organization context to request
        req.organizationContext = {
            id: organization.id,
            name: organization.name,
            settings: organization.settings || {}
        };
        
        logDebug('receptionist-webhooks', 'Organization context extracted', {
            organization_id: organization.id,
            organization_name: organization.name,
            call_id,
            agent_id
        });
        
        next();
    } catch (error) {
        logError('receptionist-webhooks', 'Error extracting organization context', error);
        return res.status(500).json({ error: 'Failed to extract organization context' });
    }
};

/**
 * Smart Transfer Response Webhook
 * Handles responses from smart transfer screening calls
 */
router.post('/smart-transfer-response', verifyWebhookSignature, extractOrganizationContext, async (req, res) => {
    try {
        const {
            transfer_id,
            call_id,
            response_type,
            response_data,
            recipient_number,
            screening_result,
            timestamp
        } = req.body;
        
        logInfo('receptionist-webhooks', 'Smart transfer response received', {
            transfer_id,
            call_id,
            response_type,
            recipient_number: recipient_number ? recipient_number.substring(0, 6) + '...' : null,
            screening_result,
            organization_id: req.organizationContext.id
        });
        
        // Validate required fields
        if (!transfer_id || !call_id || !response_type) {
            logError('receptionist-webhooks', 'Missing required fields in smart transfer response', {
                transfer_id: !!transfer_id,
                call_id: !!call_id,
                response_type: !!response_type
            });
            return res.status(400).json({ error: 'Missing required fields' });
        }
        
        // Log the smart transfer attempt
        const logResult = await smartTransferService.logTransferAttempt({
            transfer_id,
            call_id,
            organization_id: req.organizationContext.id,
            recipient_number,
            response_type,
            screening_result,
            response_data,
            timestamp: timestamp || new Date().toISOString()
        });
        
        // Handle different response types
        let responseAction = 'continue';
        let metadata = {};
        
        switch (response_type) {
            case 'accepted':
                logInfo('receptionist-webhooks', 'Transfer accepted by recipient', {
                    transfer_id,
                    call_id,
                    organization_id: req.organizationContext.id
                });
                responseAction = 'connect';
                metadata.transfer_status = 'accepted';
                break;
                
            case 'rejected':
                logInfo('receptionist-webhooks', 'Transfer rejected by recipient', {
                    transfer_id,
                    call_id,
                    organization_id: req.organizationContext.id,
                    rejection_reason: response_data?.reason
                });
                responseAction = 'fallback';
                metadata.transfer_status = 'rejected';
                metadata.rejection_reason = response_data?.reason;
                break;
                
            case 'no_answer':
                logInfo('receptionist-webhooks', 'No answer for transfer screening', {
                    transfer_id,
                    call_id,
                    organization_id: req.organizationContext.id
                });
                responseAction = 'fallback';
                metadata.transfer_status = 'no_answer';
                break;
                
            case 'busy':
                logInfo('receptionist-webhooks', 'Recipient busy during transfer screening', {
                    transfer_id,
                    call_id,
                    organization_id: req.organizationContext.id
                });
                responseAction = 'fallback';
                metadata.transfer_status = 'busy';
                break;
                
            default:
                logWarn('receptionist-webhooks', 'Unknown smart transfer response type', {
                    transfer_id,
                    call_id,
                    response_type,
                    organization_id: req.organizationContext.id
                });
                responseAction = 'fallback';
                metadata.transfer_status = 'unknown';
        }
        
        // Store transfer response in database
        const { error: insertError } = await supabase
            .from('smart_transfer_logs')
            .update({
                response_type,
                response_data,
                screening_result,
                response_action: responseAction,
                response_metadata: metadata,
                responded_at: new Date().toISOString()
            })
            .eq('transfer_id', transfer_id)
            .eq('organization_id', req.organizationContext.id);
            
        if (insertError) {
            logError('receptionist-webhooks', 'Failed to update smart transfer log', {
                transfer_id,
                error: insertError
            });
        }
        
        // Return response with action to take
        res.json({
            success: true,
            transfer_id,
            action: responseAction,
            metadata,
            message: `Transfer ${response_type} - ${responseAction} action initiated`
        });
        
    } catch (error) {
        logError('receptionist-webhooks', 'Error processing smart transfer response', {
            error: error.message,
            stack: error.stack,
            body: req.body
        });
        res.status(500).json({ error: 'Failed to process smart transfer response' });
    }
});

/**
 * Call Event Webhook for Ultravox
 * Handles real-time call events from Ultravox for receptionist calls
 */
router.post('/call-event', verifyWebhookSignature, extractOrganizationContext, async (req, res) => {
    try {
        const {
            event_type,
            call_id,
            ultravox_call_id,
            agent_id,
            event_data,
            timestamp
        } = req.body;
        
        logInfo('receptionist-webhooks', 'Call event received', {
            event_type,
            call_id,
            ultravox_call_id,
            agent_id,
            organization_id: req.organizationContext.id,
            timestamp
        });
        
        // Validate required fields
        if (!event_type || !call_id) {
            logError('receptionist-webhooks', 'Missing required fields in call event', {
                event_type: !!event_type,
                call_id: !!call_id
            });
            return res.status(400).json({ error: 'Missing required fields' });
        }
        
        // Store call event in database
        const eventId = uuidv4();
        const { error: insertError } = await supabase
            .from('call_events')
            .insert({
                id: eventId,
                call_id,
                ultravox_call_id,
                organization_id: req.organizationContext.id,
                agent_id,
                event_type,
                event_data,
                timestamp: timestamp || new Date().toISOString(),
                created_at: new Date().toISOString()
            });
            
        if (insertError) {
            logError('receptionist-webhooks', 'Failed to store call event', {
                event_id: eventId,
                call_id,
                error: insertError
            });
        }
        
        // Handle specific event types
        let actionTaken = 'logged';
        
        switch (event_type) {
            case 'call_started':
                logInfo('receptionist-webhooks', 'Receptionist call started', {
                    call_id,
                    organization_id: req.organizationContext.id,
                    agent_id
                });
                actionTaken = 'call_tracking_initiated';
                break;
                
            case 'call_ended':
                logInfo('receptionist-webhooks', 'Receptionist call ended', {
                    call_id,
                    organization_id: req.organizationContext.id,
                    duration: event_data?.duration,
                    end_reason: event_data?.end_reason
                });
                actionTaken = 'call_tracking_completed';
                break;
                
            case 'transfer_initiated':
                logInfo('receptionist-webhooks', 'Transfer initiated from receptionist', {
                    call_id,
                    organization_id: req.organizationContext.id,
                    transfer_target: event_data?.transfer_target
                });
                actionTaken = 'transfer_tracking_started';
                break;
                
            case 'intent_detected':
                logInfo('receptionist-webhooks', 'Intent detected in receptionist call', {
                    call_id,
                    organization_id: req.organizationContext.id,
                    intent: event_data?.intent,
                    confidence: event_data?.confidence
                });
                actionTaken = 'intent_logged';
                break;
                
            case 'error_occurred':
                logError('receptionist-webhooks', 'Error in receptionist call', {
                    call_id,
                    organization_id: req.organizationContext.id,
                    error_type: event_data?.error_type,
                    error_message: event_data?.error_message
                });
                actionTaken = 'error_logged';
                break;
                
            default:
                logDebug('receptionist-webhooks', 'Generic call event processed', {
                    event_type,
                    call_id,
                    organization_id: req.organizationContext.id
                });
        }
        
        res.json({
            success: true,
            event_id: eventId,
            action_taken: actionTaken,
            message: `Call event ${event_type} processed successfully`
        });
        
    } catch (error) {
        logError('receptionist-webhooks', 'Error processing call event', {
            error: error.message,
            stack: error.stack,
            body: req.body
        });
        res.status(500).json({ error: 'Failed to process call event' });
    }
});

/**
 * Webhook Health Check
 * Simple endpoint to verify webhook connectivity
 */
router.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        service: 'receptionist-webhooks',
        timestamp: new Date().toISOString(),
        endpoints: {
            smart_transfer_response: '/smart-transfer-response',
            call_event: '/call-event'
        }
    });
});

/**
 * Test Webhook Endpoint (for development)
 * Allows testing webhook functionality without real external calls
 */
if (process.env.NODE_ENV === 'development') {
    router.post('/test', authenticateToken, (req, res) => {
        logInfo('receptionist-webhooks', 'Test webhook called', {
            body: req.body,
            user: req.user?.id,
            timestamp: new Date().toISOString()
        });
        
        res.json({
            success: true,
            message: 'Test webhook received successfully',
            received_data: req.body,
            timestamp: new Date().toISOString()
        });
    });
}

export default router;