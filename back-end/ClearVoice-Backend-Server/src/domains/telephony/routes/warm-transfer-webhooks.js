import express from 'express';
import twilio from 'twilio';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import warmTransferOrchestrator, { TRANSFER_PHASES, WHISPER_STATUS } from '../services/WarmTransferOrchestrator.js';

const router = express.Router();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const validateTwilioWebhookSignature = async (req, res, next) => {
    try {
        const twilioSignature = req.headers['x-twilio-signature'];
        
        if (!twilioSignature) {
            logWarn('WARM_TRANSFER_WEBHOOK', 'Missing Twilio webhook signature');
            return res.status(403).send('<Response><Say>Unauthorized</Say><Hangup/></Response>');
        }

        const callSid = req.body.CallSid || req.body.FriendlyName;
        const conferenceSid = req.body.ConferenceSid;
        
        if (!callSid && !conferenceSid) {
            logWarn('WARM_TRANSFER_WEBHOOK', 'Missing CallSid or ConferenceSid in request body');
            return res.status(400).send('<Response><Say>Invalid request</Say><Hangup/></Response>');
        }

        let transferRecord = null;
        
        if (conferenceSid) {
            const { data } = await supabase
                .from('call_transfers')
                .select('id, organization_id, conference_sid, conference_name')
                .eq('conference_sid', conferenceSid)
                .single();
            transferRecord = data;
        }
        
        if (!transferRecord && callSid) {
            const { data: repData } = await supabase
                .from('call_transfers')
                .select('id, organization_id, conference_sid, conference_name')
                .eq('rep_participant_sid', callSid)
                .single();
            
            if (repData) {
                transferRecord = repData;
            } else {
                const { data: leadData } = await supabase
                    .from('call_transfers')
                    .select('id, organization_id, conference_sid, conference_name')
                    .eq('lead_call_sid', callSid)
                    .single();
                transferRecord = leadData;
            }
        }
        
        if (!transferRecord) {
            const { transferId } = req.query;
            if (transferId) {
                const { data } = await supabase
                    .from('call_transfers')
                    .select('id, organization_id, conference_sid, conference_name')
                    .eq('id', transferId)
                    .single();
                transferRecord = data;
            }
        }

        if (!transferRecord) {
            logWarn('WARM_TRANSFER_WEBHOOK', 'Transfer record not found for validation', { 
                callSid,
                conferenceSid,
                transferId: req.query.transferId
            });
            return res.status(404).send('<Response><Say>Transfer not found</Say><Hangup/></Response>');
        }

        const organizationId = transferRecord.organization_id;

        const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('twilio_auth_token')
            .eq('id', organizationId)
            .single();

        if (orgError || !orgData || !orgData.twilio_auth_token) {
            logError('WARM_TRANSFER_WEBHOOK', 'Organization Twilio auth token not found', { organizationId });
            return res.status(500).send('<Response><Say>Configuration error</Say><Hangup/></Response>');
        }

        let authToken = orgData.twilio_auth_token;
        try {
            const { decrypt } = await import('../../../shared/encryption.js');
            if (typeof decrypt === 'function') {
                authToken = decrypt(orgData.twilio_auth_token);
            }
        } catch (decryptError) {
            logDebug('WARM_TRANSFER_WEBHOOK', 'Encryption module not available, using auth token as-is');
        }

        const webhookUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
        
        const isValid = twilio.validateRequest(
            authToken,
            twilioSignature,
            webhookUrl,
            req.body
        );

        if (!isValid) {
            logWarn('WARM_TRANSFER_WEBHOOK', 'Invalid Twilio webhook signature', {
                organizationId,
                url: webhookUrl,
                transferId: transferRecord.id
            });
            return res.status(403).send('<Response><Say>Unauthorized</Say><Hangup/></Response>');
        }

        req.organizationId = organizationId;
        req.transferRecord = transferRecord;
        req.transferId = transferRecord.id;
        next();
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error validating Twilio webhook signature: ${error.message}`, {
            error: error.stack
        });
        res.status(500).send('<Response><Say>Error</Say><Hangup/></Response>');
    }
};

router.post('/conference-status', validateTwilioWebhookSignature, async (req, res) => {
    try {
        const transferId = req.transferId;
        const eventData = req.body;
        const organizationId = req.organizationId;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `Conference status callback received`, {
            transferId,
            event: eventData.StatusCallbackEvent,
            conferenceSid: eventData.ConferenceSid,
            callSid: eventData.CallSid
        });

        await warmTransferOrchestrator.handleConferenceEvent(
            transferId,
            eventData,
            organizationId
        );

        res.status(200).send('<Response></Response>');
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error handling conference status: ${error.message}`, {
            error: error.stack
        });
        res.status(200).send('<Response></Response>');
    }
});

router.post('/rep-status', validateTwilioWebhookSignature, async (req, res) => {
    try {
        const transferId = req.transferId;
        const { conferenceName } = req.query;
        const { CallSid, CallStatus, To, From } = req.body;
        const organizationId = req.organizationId;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `Rep status callback received`, {
            transferId,
            callSid: CallSid,
            callStatus: CallStatus,
            conferenceName
        });

        switch (CallStatus) {
            case 'initiated':
                logInfo('WARM_TRANSFER_WEBHOOK', 'Rep call initiated', { transferId, callSid: CallSid });
                break;

            case 'ringing':
                logInfo('WARM_TRANSFER_WEBHOOK', 'Rep phone ringing', { transferId, callSid: CallSid });
                break;

            case 'answered':
            case 'in-progress':
                logInfo('WARM_TRANSFER_WEBHOOK', 'Rep answered call', { transferId, callSid: CallSid });
                await warmTransferOrchestrator.handleRepAnswered(
                    transferId,
                    CallSid,
                    organizationId
                );
                break;

            case 'completed':
                logInfo('WARM_TRANSFER_WEBHOOK', 'Rep call completed', { transferId, callSid: CallSid });
                break;

            case 'busy':
            case 'no-answer':
            case 'failed':
            case 'canceled':
                logWarn('WARM_TRANSFER_WEBHOOK', `Rep call failed: ${CallStatus}`, { transferId, callSid: CallSid });
                await warmTransferOrchestrator.handleTransferFailure(
                    transferId,
                    `Representative call ${CallStatus}`,
                    TRANSFER_PHASES.DIALING_REP,
                    organizationId
                );
                break;

            default:
                logDebug('WARM_TRANSFER_WEBHOOK', `Unhandled rep status: ${CallStatus}`, { transferId });
        }

        res.status(200).send('<Response></Response>');
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error handling rep status: ${error.message}`, {
            error: error.stack
        });
        res.status(200).send('<Response></Response>');
    }
});

router.post('/whisper-complete', validateTwilioWebhookSignature, async (req, res) => {
    try {
        const transferId = req.transferId;
        const { callId, status, ultravoxCallId, endReason } = req.body;
        const organizationId = req.organizationId;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `Whisper call completion callback received`, {
            transferId,
            callId,
            status,
            ultravoxCallId,
            endReason
        });

        if (status === 'completed' || status === 'ended' || endReason) {
            logInfo('WARM_TRANSFER_WEBHOOK', 'Whisper briefing completed, proceeding to handoff', { transferId });
            await warmTransferOrchestrator.handleWhisperComplete(transferId, organizationId);
        }

        res.status(200).json({ success: true });
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error handling whisper complete: ${error.message}`, {
            error: error.stack
        });
        res.status(200).json({ success: true, error: error.message });
    }
});

router.post('/rep-answer-twiml', validateTwilioWebhookSignature, async (req, res) => {
    try {
        const transferId = req.transferId;
        const { conferenceName } = req.query;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `Rep answer TwiML requested`, {
            transferId,
            conferenceName
        });

        if (!conferenceName) {
            return res.status(400).send('<Response><Say>Configuration error</Say><Hangup/></Response>');
        }

        const { data: transferRecord } = await supabase
            .from('call_transfers')
            .select('*, metadata')
            .eq('id', transferId)
            .single();

        if (!transferRecord) {
            return res.status(404).send('<Response><Say>Transfer not found</Say><Hangup/></Response>');
        }

        const leadData = transferRecord.lead_context || {};
        const leadName = leadData.first_name 
            ? `${leadData.first_name}${leadData.last_name ? ' ' + leadData.last_name : ''}`
            : 'a caller';
        
        const transferReason = transferRecord.metadata?.transfer_reason || '';
        const transferNotes = transferRecord.metadata?.transfer_notes || '';

        let briefingMessage = `Incoming warm transfer. You have ${leadName} on hold.`;
        if (transferReason) {
            briefingMessage += ` Reason: ${transferReason}.`;
        }
        if (transferNotes) {
            briefingMessage += ` Notes: ${transferNotes}.`;
        }
        briefingMessage += ` Press 1 when ready to connect, or press 2 to decline.`;

        const actionUrl = `${process.env.APP_BASE_URL || process.env.DEV_BACKEND_URL}/api/v1/webhooks/warm-transfer/rep-gather-response?transferId=${transferId}&conferenceName=${encodeURIComponent(conferenceName)}`;

        const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Gather numDigits="1" action="${actionUrl}" method="POST" timeout="30">
        <Say voice="Polly.Joanna">${briefingMessage}</Say>
    </Gather>
    <Say voice="Polly.Joanna">No input received. Connecting you now.</Say>
    <Dial>
        <Conference beep="false" startConferenceOnEnter="true" endConferenceOnExit="true">${conferenceName}</Conference>
    </Dial>
</Response>`;

        await supabase
            .from('call_transfers')
            .update({ 
                phase: 'whisper_briefing',
                whisper_status: 'briefing',
                briefing_started_at: new Date().toISOString()
            })
            .eq('id', transferId);

        res.set('Content-Type', 'text/xml');
        res.send(twiml);
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error generating rep answer TwiML: ${error.message}`);
        res.status(500).send('<Response><Say>Error</Say><Hangup/></Response>');
    }
});

router.post('/rep-gather-response', validateTwilioWebhookSignature, async (req, res) => {
    try {
        const transferId = req.transferId;
        const { conferenceName } = req.query;
        const { Digits } = req.body;
        const organizationId = req.organizationId;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `Rep gather response`, {
            transferId,
            conferenceName,
            digits: Digits
        });

        if (Digits === '1') {
            await supabase
                .from('call_transfers')
                .update({ 
                    phase: 'briefing_complete',
                    whisper_status: 'completed',
                    briefing_completed_at: new Date().toISOString()
                })
                .eq('id', transferId);

            await warmTransferOrchestrator.executeHandoff(transferId, organizationId);

            const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Say voice="Polly.Joanna">Connecting you now.</Say>
    <Dial>
        <Conference beep="false" startConferenceOnEnter="true" endConferenceOnExit="true">${conferenceName}</Conference>
    </Dial>
</Response>`;
            res.set('Content-Type', 'text/xml');
            res.send(twiml);
        } else if (Digits === '2') {
            await supabase
                .from('call_transfers')
                .update({ 
                    phase: 'failed',
                    transfer_status: 'declined',
                    failure_reason: 'Representative declined transfer'
                })
                .eq('id', transferId);

            const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Say voice="Polly.Joanna">Transfer declined. Goodbye.</Say>
    <Hangup/>
</Response>`;
            res.set('Content-Type', 'text/xml');
            res.send(twiml);
        } else {
            const actionUrl = `${process.env.APP_BASE_URL || process.env.DEV_BACKEND_URL}/api/v1/webhooks/warm-transfer/rep-gather-response?transferId=${transferId}&conferenceName=${encodeURIComponent(conferenceName)}`;
            const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Gather numDigits="1" action="${actionUrl}" method="POST" timeout="10">
        <Say voice="Polly.Joanna">Invalid input. Press 1 to connect, or 2 to decline.</Say>
    </Gather>
    <Say voice="Polly.Joanna">Connecting you now.</Say>
    <Dial>
        <Conference beep="false" startConferenceOnEnter="true" endConferenceOnExit="true">${conferenceName}</Conference>
    </Dial>
</Response>`;
            res.set('Content-Type', 'text/xml');
            res.send(twiml);
        }
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error handling rep gather response: ${error.message}`);
        res.status(500).send('<Response><Say>Error</Say><Hangup/></Response>');
    }
});

router.post('/whisper-twiml', validateTwilioWebhookSignature, async (req, res) => {
    try {
        const transferId = req.transferId;
        const { conferenceName } = req.query;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `Whisper TwiML requested`, {
            transferId,
            conferenceName
        });

        if (!conferenceName) {
            logWarn('WARM_TRANSFER_WEBHOOK', 'Missing conferenceName in whisper TwiML request');
            return res.status(400).send('<Response><Say>Configuration error</Say><Hangup/></Response>');
        }

        const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Dial>
        <Conference 
            beep="false"
            startConferenceOnEnter="false"
            endConferenceOnExit="false"
            muted="false">
            ${conferenceName}
        </Conference>
    </Dial>
</Response>`;

        res.set('Content-Type', 'text/xml');
        res.send(twiml);
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error generating whisper TwiML: ${error.message}`, {
            error: error.stack
        });
        res.status(500).send('<Response><Say>Error</Say><Hangup/></Response>');
    }
});

router.get('/status/:transferId', async (req, res) => {
    try {
        const { transferId } = req.params;
        
        const { data: transferRecord, error } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .single();

        if (error || !transferRecord) {
            return res.status(404).json({ error: 'Transfer not found' });
        }

        res.json({
            transferId: transferRecord.id,
            phase: transferRecord.phase,
            transferStatus: transferRecord.transfer_status,
            whisperStatus: transferRecord.whisper_status,
            conferenceSid: transferRecord.conference_sid,
            createdAt: transferRecord.created_at,
            updatedAt: transferRecord.updated_at
        });
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error fetching transfer status: ${error.message}`);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/whisper-ultravox-twiml', async (req, res) => {
    try {
        const { transferId, joinUrl } = req.query;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `Whisper Ultravox TwiML requested`, {
            transferId,
            hasJoinUrl: !!joinUrl
        });

        if (!joinUrl) {
            logWarn('WARM_TRANSFER_WEBHOOK', 'Missing joinUrl in whisper Ultravox TwiML request');
            return res.status(400).send('<Response><Say>Configuration error</Say><Hangup/></Response>');
        }

        const decodedUrl = decodeURIComponent(joinUrl);
        const xmlEscapedUrl = decodedUrl
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');

        const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Connect>
        <Stream url="${xmlEscapedUrl}" />
    </Connect>
</Response>`;

        res.set('Content-Type', 'text/xml');
        res.send(twiml);
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error generating whisper Ultravox TwiML: ${error.message}`, {
            error: error.stack
        });
        res.status(500).send('<Response><Say>Error</Say><Hangup/></Response>');
    }
});

router.post('/confirmHandoff', async (req, res) => {
    try {
        const { transferId, callId } = req.body;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `confirmHandoff tool called by Ultravox`, {
            transferId,
            ultravoxCallId: callId
        });

        if (!transferId) {
            logWarn('WARM_TRANSFER_WEBHOOK', 'Missing transferId in confirmHandoff request');
            return res.status(400).json({ 
                success: false, 
                error: 'Missing transferId',
                message: 'I could not confirm the handoff due to a technical issue.'
            });
        }

        const { data: transferRecord, error: fetchError } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .single();

        if (fetchError || !transferRecord) {
            logError('WARM_TRANSFER_WEBHOOK', 'Transfer not found for confirmHandoff', { transferId });
            return res.status(404).json({ 
                success: false, 
                error: 'Transfer not found',
                message: 'I could not find the transfer record.'
            });
        }

        const organizationId = transferRecord.organization_id;

        await supabase
            .from('call_transfers')
            .update({ 
                phase: 'briefing_complete',
                whisper_status: 'completed',
                briefing_completed_at: new Date().toISOString()
            })
            .eq('id', transferId);

        await warmTransferOrchestrator.executeHandoff(transferId, organizationId);

        logInfo('WARM_TRANSFER_WEBHOOK', `Handoff confirmed and executed`, { transferId });

        res.status(200).json({ 
            success: true, 
            message: 'Connecting you now. The lead will be unmuted.',
            action: 'handoff_initiated'
        });
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error in confirmHandoff: ${error.message}`, {
            error: error.stack
        });
        res.status(500).json({ 
            success: false, 
            error: error.message,
            message: 'There was a technical issue, but I will try to connect you anyway.'
        });
    }
});

router.post('/declineTransfer', async (req, res) => {
    try {
        const { transferId, callId, reason } = req.body;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `declineTransfer tool called by Ultravox`, {
            transferId,
            ultravoxCallId: callId,
            reason
        });

        if (!transferId) {
            logWarn('WARM_TRANSFER_WEBHOOK', 'Missing transferId in declineTransfer request');
            return res.status(400).json({ 
                success: false, 
                error: 'Missing transferId',
                message: 'I could not process the decline due to a technical issue.'
            });
        }

        const { data: transferRecord, error: fetchError } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .single();

        if (fetchError || !transferRecord) {
            logError('WARM_TRANSFER_WEBHOOK', 'Transfer not found for declineTransfer', { transferId });
            return res.status(404).json({ 
                success: false, 
                error: 'Transfer not found',
                message: 'I could not find the transfer record.'
            });
        }

        await supabase
            .from('call_transfers')
            .update({ 
                phase: 'failed',
                transfer_status: 'declined',
                whisper_status: 'completed',
                failure_reason: reason || 'Representative declined transfer',
                briefing_completed_at: new Date().toISOString()
            })
            .eq('id', transferId);

        logInfo('WARM_TRANSFER_WEBHOOK', `Transfer declined by representative`, { 
            transferId,
            reason: reason || 'No reason provided'
        });

        res.status(200).json({ 
            success: true, 
            message: 'Transfer declined. The lead will be handled gracefully.',
            action: 'transfer_declined'
        });
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error in declineTransfer: ${error.message}`, {
            error: error.stack
        });
        res.status(500).json({ 
            success: false, 
            error: error.message,
            message: 'There was a technical issue processing the decline.'
        });
    }
});

router.post('/whisper-call-status', async (req, res) => {
    try {
        const { transferId } = req.query;
        const { CallStatus, CallSid } = req.body;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `Whisper call status callback`, {
            transferId,
            callStatus: CallStatus,
            callSid: CallSid
        });

        if (CallStatus === 'completed' || CallStatus === 'failed' || CallStatus === 'busy' || CallStatus === 'no-answer') {
            const { data: transferRecord } = await supabase
                .from('call_transfers')
                .select('phase, whisper_status, organization_id')
                .eq('id', transferId)
                .single();

            if (transferRecord && transferRecord.phase === 'whisper_briefing' && transferRecord.whisper_status === 'briefing') {
                logWarn('WARM_TRANSFER_WEBHOOK', `Whisper call ended without tool call, skipping to handoff`, { 
                    transferId,
                    callStatus: CallStatus
                });
                
                await warmTransferOrchestrator.skipToHandoff(transferId, transferRecord.organization_id);
            }
        }

        res.status(200).send('<Response></Response>');
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error handling whisper call status: ${error.message}`, {
            error: error.stack
        });
        res.status(200).send('<Response></Response>');
    }
});

export default router;
