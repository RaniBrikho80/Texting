import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../../logger.js';
import BillingService from '../../billing/services/BillingService.js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const billingService = new BillingService();

export async function handleTwilioStatusCallback(req, res) {
    try {
        const {
            CallSid,
            CallStatus,
            CallDuration,
            To,
            From,
            AnsweredBy,
            Direction,
            Timestamp
        } = req.body;

        logInfo('TwilioStatusCallback', `Processing status callback for ${CallSid}: ${CallStatus}`);

        if (CallStatus !== 'completed') {
            logInfo('TwilioStatusCallback', `Ignoring non-completed status: ${CallStatus}`);
            return res.status(200).json({ 
                success: true, 
                message: 'Non-completed status ignored' 
            });
        }

        const { data: call, error: callError } = await supabase
            .from('calls')
            .select('*')
            .eq('call_sid', CallSid)
            .single();

        if (callError || !call) {
            logError('TwilioStatusCallback', `Call not found: ${CallSid}`);
            return res.status(404).json({ 
                error: 'Call not found',
                call_sid: CallSid 
            });
        }

        const duration = parseInt(CallDuration) || 0;
        const ultravoxCallId = call.ultravox_call_id;
        const organizationId = call.organization_id;

        logInfo('TwilioStatusCallback', `Call ${CallSid} - Duration: ${duration}s, Ultravox: ${ultravoxCallId ? 'Yes' : 'No'}`);

        if (!ultravoxCallId) {
            await billTwilioOnly(call, duration, organizationId);
        } else {
            await markPendingUltravoxBilling(call, duration);
        }

        res.status(200).json({
            success: true,
            message: 'Status callback processed',
            call_sid: CallSid,
            billing_strategy: ultravoxCallId ? 'pending_ultravox' : 'twilio_only'
        });

    } catch (error) {
        logError('TwilioStatusCallback', `Error: ${error.message}`);
        res.status(500).json({
            error: 'Failed to process status callback',
            message: error.message
        });
    }
}

async function billTwilioOnly(call, duration, organizationId) {
    try {
        logInfo('TwilioStatusCallback', `Billing Twilio only for call ${call.call_sid} (AMD/voicemail scenario)`);

        if (call.billing_status === 'twilio_only' || call.billing_status === 'fully_billed') {
            logInfo('TwilioStatusCallback', `Call ${call.call_sid} already billed (${call.billing_status})`);
            return;
        }

        const twilioResult = await billingService.recordTwilioUsage(
            organizationId,
            duration,
            {
                call_id: call.id,
                call_sid: call.call_sid,
                campaign_id: call.campaign_id,
                started_at: call.created_at,
                ended_at: call.ended_at,
                scenario: 'amd_voicemail',
                description: 'Twilio call - AMD detected voicemail'
            }
        );

        const twilioChargeCents = twilioResult.totalCostCents;

        await supabase
            .from('calls')
            .update({
                billing_status: 'twilio_only',
                twilio_billed_at: new Date().toISOString(),
                twilio_cost_cents: twilioChargeCents,
                ultravox_sessions_billed: 0,
                total_billed_cost_cents: twilioChargeCents,
                billing_metadata: {
                    twilio_duration_seconds: duration,
                    twilio_charge_cents: twilioChargeCents,
                    billing_completed_at: new Date().toISOString(),
                    scenario: 'amd_voicemail'
                }
            })
            .eq('id', call.id);

        logInfo('TwilioStatusCallback', 
            `✅ Billed Twilio only: ${duration}s = $${(twilioChargeCents / 100).toFixed(4)}`
        );

    } catch (error) {
        logError('TwilioStatusCallback', `Failed to bill Twilio only: ${error.message}`);
        throw error;
    }
}

async function markPendingUltravoxBilling(call, duration) {
    try {
        logInfo('TwilioStatusCallback', `Marking ${call.call_sid} as pending Ultravox billing`);

        if (call.billing_status === 'fully_billed') {
            logInfo('TwilioStatusCallback', `Call ${call.call_sid} already fully billed`);
            return;
        }

        await supabase
            .from('calls')
            .update({
                billing_status: 'pending_ultravox',
                billing_metadata: {
                    ...call.billing_metadata,
                    twilio_duration_seconds: duration,
                    pending_ultravox_billing: true,
                    twilio_callback_received_at: new Date().toISOString()
                }
            })
            .eq('id', call.id);

        logInfo('TwilioStatusCallback', 
            `✅ Marked pending Ultravox billing for call ${call.call_sid}`
        );

    } catch (error) {
        logError('TwilioStatusCallback', `Failed to mark pending: ${error.message}`);
        throw error;
    }
}
