import { createClient } from '@supabase/supabase-js';

class MeteringService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // In-memory tracking for call metering
        this.callTracking = {
            twilioCallsProcessed: 0,
            ultravoxCallsProcessed: 0,
            meteringFailures: 0,
            lastMeteringCheck: null
        };
        
        // DISABLED: Automatic metering verification was creating phantom usage records
        // this.startMeteringVerification();
        console.log('[MeteringService] ⚠️ Automatic metering verification DISABLED to prevent phantom usage records');
    }

    /**
     * Record successful call metering
     */
    recordMeteringSuccess(source, callId, duration, cost) {
        if (source === 'twilio') {
            this.callTracking.twilioCallsProcessed++;
        } else if (source === 'ultravox') {
            this.callTracking.ultravoxCallsProcessed++;
        }
        
        console.log(`[MeteringService] ✅ Call metered successfully: ${source} call ${callId}, ${duration}s, $${cost.toFixed(4)}`);
    }

    /**
     * Record failed call metering
     */
    recordMeteringFailure(source, callId, error, metadata = {}) {
        this.callTracking.meteringFailures++;
        
        console.error(`[MeteringService] ❌ Call metering failed: ${source} call ${callId}`, {
            error: error.message,
            metadata,
            totalFailures: this.callTracking.meteringFailures
        });
        
        // Log critical metering failure
        console.error(`[MeteringService] 🚨 METERING ALERT: Failed to meter ${source} call ${callId} - manual verification required`);
    }

    // REMOVED: verifyCallMetering() method was creating phantom usage records
    // This method was calling backfillMissingUsageRecords which created fake billing records

    // REMOVED: analyzeMeteringGaps() method was part of phantom record creation system
    // This method identified "missing" usage records that led to automatic fake record creation

    // REMOVED: backfillMissingUsageRecords() method was creating phantom usage records
    // This method was automatically creating fake billing records for calls
    // that it incorrectly identified as missing usage records

    /**
     * Get metering statistics
     */
    getMeteringStats() {
        return {
            callsProcessed: {
                twilio: this.callTracking.twilioCallsProcessed,
                ultravox: this.callTracking.ultravoxCallsProcessed,
                total: this.callTracking.twilioCallsProcessed + this.callTracking.ultravoxCallsProcessed
            },
            failures: this.callTracking.meteringFailures,
            lastVerification: this.callTracking.lastMeteringCheck,
            uptime: process.uptime()
        };
    }

    /**
     * Start periodic metering verification
     */
    // REMOVED: startMeteringVerification() method was creating phantom usage records
    // The background process was automatically creating fake billing records

    /**
     * Manual metering verification for specific call
     */
    async verifySpecificCall(callSid) {
        try {
            console.log(`[MeteringService] 🔍 Verifying metering for specific call: ${callSid}`);
            
            // Get call details
            const { data: call, error: callError } = await this.supabase
                .from('calls')
                .select('*')
                .eq('call_sid', callSid)
                .single();
            
            if (callError) throw callError;
            if (!call) {
                throw new Error(`Call not found: ${callSid}`);
            }
            
            // Get usage records for this call
            const { data: usageRecords, error: usageError } = await this.supabase
                .from('usage_records')
                .select('*')
                .eq('call_id', call.id);
            
            if (usageError) throw usageError;
            
            const hasTwilioRecord = usageRecords.some(record => record.usage_type === 'twilio_call');
            const hasUltravoxRecord = usageRecords.some(record => record.usage_type === 'ultravox_call');
            
            const verification = {
                call_sid: callSid,
                call_status: call.status,
                duration: call.duration,
                twilio_metered: hasTwilioRecord,
                ultravox_metered: hasUltravoxRecord,
                usage_records_count: usageRecords.length,
                metering_complete: hasTwilioRecord && (call.status !== 'completed' || hasUltravoxRecord)
            };
            
            console.log(`[MeteringService] 📋 Call ${callSid} metering status:`, verification);
            
            return verification;
            
        } catch (error) {
            console.error(`[MeteringService] Error verifying call ${callSid}:`, error);
            throw error;
        }
    }
}

export default MeteringService;