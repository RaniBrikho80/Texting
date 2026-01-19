import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const router = express.Router();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

router.post('/transfer-recording-status', async (req, res) => {
    try {
        const { call_sid, org_id } = req.query;
        const {
            RecordingSid,
            RecordingUrl,
            RecordingStatus,
            RecordingDuration,
            CallSid
        } = req.body;

        logInfo('TRANSFER_RECORDING', 'Recording status callback received', {
            call_sid: call_sid || CallSid,
            org_id,
            RecordingSid,
            RecordingStatus,
            RecordingDuration
        });

        if (RecordingStatus !== 'completed') {
            logDebug('TRANSFER_RECORDING', `Ignoring non-completed recording status: ${RecordingStatus}`);
            return res.status(200).send('OK');
        }

        const callSid = call_sid || CallSid;
        const organizationId = org_id;

        if (!callSid) {
            logWarn('TRANSFER_RECORDING', 'Missing call_sid in recording callback');
            return res.status(400).json({ error: 'Missing call_sid' });
        }

        const recordingUrlWithFormat = RecordingUrl ? `${RecordingUrl}.mp3` : null;
        const recordingDuration = parseInt(RecordingDuration, 10) || 0;

        const { error: updateError } = await supabase
            .from('call_transfers')
            .update({
                transfer_recording_url: recordingUrlWithFormat,
                transfer_recording_duration: recordingDuration,
                transfer_recording_sid: RecordingSid,
                transfer_recording_captured_at: new Date().toISOString()
            })
            .eq('call_sid', callSid)
            .eq('organization_id', organizationId);

        if (updateError) {
            logError('TRANSFER_RECORDING', 'Failed to update call_transfers with recording', {
                error: updateError.message,
                callSid,
                organizationId
            });
            return res.status(500).json({ error: 'Failed to store recording URL' });
        }

        logInfo('TRANSFER_RECORDING', 'Successfully stored transfer recording', {
            callSid,
            organizationId,
            recordingSid: RecordingSid,
            recordingDuration,
            recordingUrl: recordingUrlWithFormat
        });

        res.status(200).send('OK');
    } catch (error) {
        logError('TRANSFER_RECORDING', 'Error processing recording status callback', {
            error: error.message,
            stack: error.stack
        });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/transfer-recording/:callSid', async (req, res) => {
    try {
        const { callSid } = req.params;
        const organizationId = req.headers['x-organization-id'];

        if (!organizationId) {
            return res.status(400).json({ error: 'Missing organization ID' });
        }

        const { data: transfer, error } = await supabase
            .from('call_transfers')
            .select('transfer_recording_url, transfer_recording_duration, transfer_recording_sid, transfer_recording_captured_at')
            .eq('call_sid', callSid)
            .eq('organization_id', organizationId)
            .single();

        if (error || !transfer) {
            return res.status(404).json({ error: 'Transfer recording not found' });
        }

        res.json({
            recordingUrl: transfer.transfer_recording_url,
            recordingDuration: transfer.transfer_recording_duration,
            recordingSid: transfer.transfer_recording_sid,
            capturedAt: transfer.transfer_recording_captured_at
        });
    } catch (error) {
        logError('TRANSFER_RECORDING', 'Error fetching transfer recording', {
            error: error.message
        });
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
