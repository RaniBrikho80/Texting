import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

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

async function fixTransferredCallDispositions() {
    try {
        console.log('🔍 Finding calls with transfer_status = "completed" but disposition IS NULL...');
        
        // Get calls that need to be fixed
        const { data: callsToFix, error: selectError } = await supabase
            .from('calls')
            .select('id, call_sid, duration, transfer_status, disposition')
            .eq('transfer_status', 'completed')
            .is('disposition', null);
        
        if (selectError) {
            console.error('❌ Error finding calls to fix:', selectError);
            return;
        }
        
        if (!callsToFix || callsToFix.length === 0) {
            console.log('✅ No calls found that need disposition fix');
            return;
        }
        
        console.log(`📋 Found ${callsToFix.length} calls that need disposition fix:`);
        callsToFix.forEach(call => {
            console.log(`  - Call ID ${call.id} (${call.call_sid}): ${call.duration}s, status: ${call.transfer_status}, disposition: ${call.disposition}`);
        });
        
        // Update the disposition for these calls
        console.log('\n🔧 Updating disposition to "transferred" for these calls...');
        
        const callIds = callsToFix.map(call => call.id);
        const { data: updatedCalls, error: updateError } = await supabase
            .from('calls')
            .update({ disposition: 'transferred' })
            .in('id', callIds)
            .select('id, call_sid, disposition');
        
        if (updateError) {
            console.error('❌ Error updating call dispositions:', updateError);
            return;
        }
        
        console.log(`✅ Successfully updated disposition for ${updatedCalls.length} calls:`);
        updatedCalls.forEach(call => {
            console.log(`  - Call ID ${call.id} (${call.call_sid}): disposition now = ${call.disposition}`);
        });
        
        console.log('\n🎉 Transfer disposition fix completed successfully!');
        
    } catch (error) {
        console.error('💥 Unexpected error:', error);
    }
}

// Run the fix
fixTransferredCallDispositions();