import express from 'express';
import twilio from 'twilio';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import warmTransferOrchestrator, { TRANSFER_PHASES, WHISPER_STATUS, enrichTransferRecord } from '../services/WarmTransferOrchestrator.js';

const router = express.Router();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Use the same APP_BASE_URL that WarmTransferOrchestrator uses to construct webhook URLs
// This is critical for Twilio signature validation - the URL must match exactly
const APP_BASE_URL = process.env.APP_BASE_URL || process.env.DEV_BACKEND_URL || 'https://clearaivoice.com';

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

        // Construct the webhook URL using APP_BASE_URL to match what WarmTransferOrchestrator used
        // when creating the Twilio calls. The URL must match exactly for signature validation.
        const webhookUrl = `${APP_BASE_URL}${req.originalUrl}`;
        
        // Also try the request-derived URL as a fallback (for flexibility across environments)
        const requestDerivedUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
        
        let isValid = twilio.validateRequest(
            authToken,
            twilioSignature,
            webhookUrl,
            req.body
        );
        
        // If APP_BASE_URL validation fails, try with request-derived URL as fallback
        if (!isValid && webhookUrl !== requestDerivedUrl) {
            logDebug('WARM_TRANSFER_WEBHOOK', 'Primary URL validation failed, trying request-derived URL', {
                primaryUrl: webhookUrl,
                fallbackUrl: requestDerivedUrl
            });
            isValid = twilio.validateRequest(
                authToken,
                twilioSignature,
                requestDerivedUrl,
                req.body
            );
        }

        if (!isValid) {
            logWarn('WARM_TRANSFER_WEBHOOK', 'Invalid Twilio webhook signature', {
                organizationId,
                primaryUrl: webhookUrl,
                fallbackUrl: requestDerivedUrl,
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
                
                // Check if the transfer was actually completed - if not, the rep hung up before confirming
                // Use full record fetch and enrichTransferRecord to properly deserialize phase from disposition
                const { data: rawTransferRecord } = await supabase
                    .from('call_transfers')
                    .select('*')
                    .eq('id', transferId)
                    .single();
                
                if (rawTransferRecord) {
                    const transferRecord = enrichTransferRecord(rawTransferRecord);
                    const currentPhase = transferRecord.phase;
                    const isIncomplete = [
                        TRANSFER_PHASES.DIALING_REP,
                        TRANSFER_PHASES.REP_ANSWERED,
                        TRANSFER_PHASES.WHISPER_BRIEFING,
                        TRANSFER_PHASES.BRIEFING_COMPLETE,
                        TRANSFER_PHASES.AWAITING_HANDOFF
                    ].includes(currentPhase);
                    
                    if (isIncomplete) {
                        logWarn('WARM_TRANSFER_WEBHOOK', `Rep hung up before handoff completed - triggering cleanup`, {
                            transferId,
                            callSid: CallSid,
                            phase: currentPhase
                        });
                        await warmTransferOrchestrator.handleTransferFailure(
                            transferId,
                            `Representative hung up during ${currentPhase} phase`,
                            currentPhase,
                            organizationId
                        );
                    } else {
                        logInfo('WARM_TRANSFER_WEBHOOK', `Rep call completed after successful handoff`, {
                            transferId,
                            phase: currentPhase
                        });
                    }
                }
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
        
        logInfo('WARM_TRANSFER_WEBHOOK', `Rep answer TwiML requested - returning brief hold while Ultravox connects`, {
            transferId,
            conferenceName
        });

        if (!conferenceName) {
            return res.status(400).send('<Response><Say>Configuration error</Say><Hangup/></Response>');
        }

        const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Say voice="Polly.Joanna">Please hold while we connect you to our AI briefing assistant.</Say>
    <Pause length="30"/>
</Response>`;

        res.set('Content-Type', 'text/xml');
        res.send(twiml);
    } catch (error) {
        logError('WARM_TRANSFER_WEBHOOK', `Error generating rep answer TwiML: ${error.message}`);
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

        const xmlEscapedConferenceName = conferenceName
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');

        const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Dial>
        <Conference 
            beep="false"
            startConferenceOnEnter="false"
            endConferenceOnExit="false"
            muted="false">
            ${xmlEscapedConferenceName}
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
        
        const { data: rawRecord, error } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .single();

        if (error || !rawRecord) {
            return res.status(404).json({ error: 'Transfer not found' });
        }

        const transferRecord = enrichTransferRecord(rawRecord);

        res.json({
            transferId: transferRecord.id,
            phase: transferRecord.phase,
            transferStatus: transferRecord.transfer_status,
            whisperStatus: transferRecord.whisper_status,
            conferenceSid: transferRecord.conference_sid,
            createdAt: transferRecord.created_at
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

router.post('/confirmHandoff/:transferId?', async (req, res) => {
    try {
        const transferId = req.params.transferId || req.body.transferId;
        const { callId } = req.body;
        
        logInfo('WARM_TRANSFER_WEBHOOK', `confirmHandoff tool called by Ultravox`, {
            transferId,
            transferIdSource: req.params.transferId ? 'url_path' : 'body',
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

        const { data: rawRecord, error: fetchError } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .single();

        if (fetchError || !rawRecord) {
            logError('WARM_TRANSFER_WEBHOOK', 'Transfer not found for confirmHandoff', { transferId });
            return res.status(404).json({ 
                success: false, 
                error: 'Transfer not found',
                message: 'I could not find the transfer record.'
            });
        }

        const transferRecord = enrichTransferRecord(rawRecord);
        const organizationId = transferRecord.organization_id;

        // Use orchestrator's update method to properly serialize the warm transfer state
        await warmTransferOrchestrator.updateTransferRecord(transferId, { 
            phase: 'briefing_complete',
            whisper_status: 'completed',
            briefing_completed_at: new Date().toISOString()
        }, organizationId);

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

        const organizationId = transferRecord.organization_id;

        await warmTransferOrchestrator.handleTransferDecline(transferId, organizationId, reason);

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
            const { data: rawRecord } = await supabase
                .from('call_transfers')
                .select('*')
                .eq('id', transferId)
                .single();

            const transferRecord = enrichTransferRecord(rawRecord);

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

// ============================================================================
// WARM TRANSFER V2 WEBHOOKS - Faster mode with in-conference briefing
// ============================================================================

/**
 * V2: When rep answers, join the conference AND connect Ultravox agent
 * The agent joins the same conference as the muted lead
 */
router.post('/rep-answer-twiml-v2', async (req, res) => {
    try {
        const { transferId, conferenceName } = req.query;
        const { CallSid: repCallSid } = req.body;

        logInfo('WARM_TRANSFER_V2_WEBHOOK', `Rep answered V2 transfer call - joining conference immediately`, {
            transferId,
            conferenceName,
            repCallSid
        });

        if (!transferId || !conferenceName) {
            logError('WARM_TRANSFER_V2_WEBHOOK', 'Missing transferId or conferenceName');
            return res.status(400).send('<Response><Say>Invalid request</Say><Hangup/></Response>');
        }

        const { data: rawRecord, error: fetchError } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .single();

        if (fetchError || !rawRecord) {
            logError('WARM_TRANSFER_V2_WEBHOOK', 'Transfer not found for V2 rep answer', { transferId });
            return res.status(404).send('<Response><Say>Transfer not found</Say><Hangup/></Response>');
        }

        const transferRecord = enrichTransferRecord(rawRecord);
        const organizationId = transferRecord.organization_id;

        await warmTransferOrchestrator.updateTransferRecord(transferId, {
            phase: TRANSFER_PHASES.REP_ANSWERED,
            rep_call_sid: repCallSid
        }, organizationId);

        // Note: &amp; is required for XML encoding in TwiML
        const conferenceStatusCallback = `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/conference-status?transferId=${transferId}&amp;version=2`;

        // V2 FIXED: Rep joins conference IMMEDIATELY - no Stream here
        // A separate agent leg call will be created to join the conference and brief the rep
        const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Dial>
        <Conference 
            statusCallback="${conferenceStatusCallback}"
            statusCallbackEvent="start end join leave"
            beep="false"
            muted="false"
            startConferenceOnEnter="true"
            endConferenceOnExit="true">
            ${conferenceName}
        </Conference>
    </Dial>
</Response>`;

        logInfo('WARM_TRANSFER_V2_WEBHOOK', `V2 rep TwiML generated - rep joins conference directly`, {
            transferId,
            conferenceName
        });

        // Trigger the agent leg creation asynchronously (after rep joins)
        // We do this here to not block TwiML response
        setImmediate(async () => {
            try {
                await warmTransferOrchestrator.createV2AgentLeg(transferId, organizationId, conferenceName);
            } catch (err) {
                logError('WARM_TRANSFER_V2_WEBHOOK', `Error creating V2 agent leg: ${err.message}`, {
                    transferId,
                    error: err.stack
                });
            }
        });

        res.set('Content-Type', 'text/xml');
        res.send(twiml);

    } catch (error) {
        logError('WARM_TRANSFER_V2_WEBHOOK', `Error in V2 rep answer: ${error.message}`, {
            error: error.stack
        });
        res.status(500).send('<Response><Say>Error</Say><Hangup/></Response>');
    }
});

/**
 * V2: Agent leg TwiML - connects to Ultravox via Stream AND joins conference
 * Uses <Start><Stream> to fork audio to Ultravox while being in the conference
 */
router.post('/v2-agent-leg-twiml', async (req, res) => {
    try {
        const { transferId, conferenceName, joinUrl } = req.query;

        logInfo('WARM_TRANSFER_V2_WEBHOOK', `Agent leg TwiML requested`, {
            transferId,
            conferenceName,
            hasJoinUrl: !!joinUrl
        });

        if (!joinUrl || !conferenceName) {
            logError('WARM_TRANSFER_V2_WEBHOOK', 'Missing joinUrl or conferenceName for agent leg TwiML');
            return res.status(400).send('<Response><Say>Error</Say><Hangup/></Response>');
        }

        const decodedJoinUrl = decodeURIComponent(joinUrl);
        const decodedConferenceName = decodeURIComponent(conferenceName);
        
        const xmlEscapedJoinUrl = decodedJoinUrl
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');

        const conferenceStatusCallback = `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/v2-agent-leg-status?transferId=${transferId}`;

        // Use <Start><Stream> to fork audio to Ultravox bidirectionally
        // while <Dial><Conference> puts the call in the conference
        // Audio flows: Conference <-> Twilio Call <-> Stream <-> Ultravox
        const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Start>
        <Stream url="${xmlEscapedJoinUrl}" />
    </Start>
    <Dial>
        <Conference 
            statusCallback="${conferenceStatusCallback}"
            statusCallbackEvent="join leave"
            beep="false"
            muted="false"
            startConferenceOnEnter="false"
            endConferenceOnExit="false">
            ${decodedConferenceName}
        </Conference>
    </Dial>
</Response>`;

        logInfo('WARM_TRANSFER_V2_WEBHOOK', `Agent leg TwiML generated - connecting to Ultravox AND conference`, {
            transferId,
            conferenceName: decodedConferenceName
        });

        res.set('Content-Type', 'text/xml');
        res.send(twiml);

    } catch (error) {
        logError('WARM_TRANSFER_V2_WEBHOOK', `Error in agent leg TwiML: ${error.message}`, {
            error: error.stack
        });
        res.status(500).send('<Response><Say>Error</Say><Hangup/></Response>');
    }
});

/**
 * V2: Agent leg status callback
 */
router.post('/v2-agent-leg-status', async (req, res) => {
    try {
        const { transferId } = req.query;
        const { CallSid, CallStatus } = req.body;

        logInfo('WARM_TRANSFER_V2_WEBHOOK', `Agent leg status update`, {
            transferId,
            agentCallSid: CallSid,
            status: CallStatus
        });

        // Just log the status - we don't need to do anything special here
        // The handoffV2 tool will handle removing the agent from the conference

        res.status(200).send('OK');

    } catch (error) {
        logError('WARM_TRANSFER_V2_WEBHOOK', `Error in agent leg status: ${error.message}`);
        res.status(200).send('OK');
    }
});

/**
 * V2: confirmHandoffV2 - Unmute lead and kick agent from conference
 */
router.post('/confirmHandoffV2/:transferId?', async (req, res) => {
    try {
        const transferId = req.params.transferId || req.body.transferId;
        const { callId } = req.body;

        logInfo('WARM_TRANSFER_V2_WEBHOOK', `handoffV2 tool called by Ultravox`, {
            transferId,
            ultravoxCallId: callId
        });

        if (!transferId) {
            logWarn('WARM_TRANSFER_V2_WEBHOOK', 'Missing transferId in handoffV2 request');
            return res.status(400).json({
                success: false,
                error: 'Missing transferId',
                message: 'Technical issue - connecting anyway.'
            });
        }

        const { data: rawRecord, error: fetchError } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .single();

        if (fetchError || !rawRecord) {
            logError('WARM_TRANSFER_V2_WEBHOOK', 'Transfer not found for handoffV2', { transferId });
            return res.status(404).json({
                success: false,
                error: 'Transfer not found',
                message: 'Transfer not found.'
            });
        }

        const transferRecord = enrichTransferRecord(rawRecord);
        const organizationId = transferRecord.organization_id;

        await warmTransferOrchestrator.updateTransferRecord(transferId, {
            phase: 'briefing_complete',
            whisper_status: 'completed',
            briefing_completed_at: new Date().toISOString()
        }, organizationId);

        await warmTransferOrchestrator.executeHandoffV2(transferId, organizationId);

        logInfo('WARM_TRANSFER_V2_WEBHOOK', `V2 handoff confirmed and executed`, { transferId });

        res.status(200).json({
            success: true,
            message: 'Lead unmuted. You are now disconnected.',
            action: 'v2_handoff_complete'
        });

    } catch (error) {
        logError('WARM_TRANSFER_V2_WEBHOOK', `Error in handoffV2: ${error.message}`, {
            error: error.stack
        });
        res.status(500).json({
            success: false,
            error: error.message,
            message: 'Technical issue - lead should be connected shortly.'
        });
    }
});

export default router;
