import { createClient } from '@supabase/supabase-js';
import TranscriptAnalysisService from '../src/domains/analytics/services/TranscriptAnalysisService.js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Re-analyze campaign call transcripts with updated intent detection logic
 */
async function reanalyzeCampaignIntent() {
    try {
        console.log('🔄 Starting re-analysis of campaign call transcripts...\n');

        // Get the organization ID from command line argument or use default
        const organizationId = process.argv[2] || 'd5758ed4-3a9e-4ace-8f4e-14a0d8cca47b';
        const campaignId = process.argv[3] || null;
        
        console.log(`📊 Organization ID: ${organizationId}`);
        if (campaignId) {
            console.log(`📊 Campaign ID: ${campaignId}\n`);
        } else {
            console.log(`📊 Processing ALL campaigns\n`);
        }

        // Fetch ALL campaign calls with transcripts (no time limit, paginated)
        console.log('📥 Fetching campaign calls with transcripts...');
        
        let allCalls = [];
        let pageSize = 1000;
        let page = 0;
        let hasMore = true;

        while (hasMore) {
            let query = supabase
                .from('calls')
                .select('id, campaign_id, transcript, summary, intent_identified, duration, created_at')
                .eq('organization_id', organizationId)
                .not('campaign_id', 'is', null)
                .order('created_at', { ascending: false })
                .range(page * pageSize, (page + 1) * pageSize - 1);

            if (campaignId) {
                query = query.eq('campaign_id', campaignId);
            }

            const { data: calls, error: fetchError } = await query;

            if (fetchError) {
                throw new Error(`Failed to fetch calls: ${fetchError.message}`);
            }

            allCalls = allCalls.concat(calls);
            console.log(`   Fetched page ${page + 1}: ${calls.length} calls (total: ${allCalls.length})`);

            hasMore = calls.length === pageSize;
            page++;
        }

        console.log(`\n✅ Found ${allCalls.length} total campaign calls\n`);

        // Filter calls that have transcripts
        const callsWithTranscripts = allCalls.filter(call => 
            (call.transcript && call.transcript.trim().length > 50) || 
            (call.summary && call.summary.trim().length > 50)
        );

        console.log(`📝 ${callsWithTranscripts.length} calls have transcripts to analyze\n`);

        if (callsWithTranscripts.length === 0) {
            console.log('⚠️  No calls with transcripts found. Nothing to re-analyze.');
            return;
        }

        // Re-analyze each transcript
        let updatedCount = 0;
        let intentDetectedCount = 0;
        let errorCount = 0;

        for (let i = 0; i < callsWithTranscripts.length; i++) {
            const call = callsWithTranscripts[i];
            const textToAnalyze = call.transcript || call.summary;

            // Show progress every 100 calls
            if (i % 100 === 0 || i < 10) {
                console.log(`\n[${i + 1}/${callsWithTranscripts.length}] Analyzing call ID ${call.id} (duration: ${call.duration}s)...`);
                console.log(`   Current intent_identified: ${call.intent_identified}`);
            }

            try {
                // Analyze with updated logic
                const analysis = await TranscriptAnalysisService.analyzeIntent(textToAnalyze, 'campaign');

                if (i % 100 === 0 || i < 10) {
                    console.log(`   New analysis result: ${analysis.intent_identified} (confidence: ${analysis.intent_confidence}%)`);
                    console.log(`   Reasoning: ${analysis.reasoning}`);
                }

                // Update if different from current value
                if (analysis.intent_identified !== call.intent_identified) {
                    const { error: updateError } = await supabase
                        .from('calls')
                        .update({ 
                            intent_identified: analysis.intent_identified
                        })
                        .eq('id', call.id);

                    if (updateError) {
                        console.error(`   ❌ Failed to update call ${call.id}: ${updateError.message}`);
                        errorCount++;
                    } else {
                        updatedCount++;
                        if (analysis.intent_identified) {
                            intentDetectedCount++;
                        }
                        if (i % 100 === 0 || i < 10) {
                            console.log(`   ✅ Updated database`);
                        }
                    }
                } else {
                    if (i % 100 === 0 || i < 10) {
                        console.log(`   ℹ️  No change needed`);
                    }
                }

                // Small delay to avoid rate limits
                await new Promise(resolve => setTimeout(resolve, 100));

            } catch (error) {
                console.error(`   ❌ Analysis failed for call ${call.id}: ${error.message}`);
                errorCount++;
            }
        }

        console.log('\n' + '='.repeat(60));
        console.log('📊 SUMMARY');
        console.log('='.repeat(60));
        console.log(`Total calls analyzed: ${callsWithTranscripts.length}`);
        console.log(`Calls updated: ${updatedCount}`);
        console.log(`New intent detected: ${intentDetectedCount}`);
        console.log(`Errors encountered: ${errorCount}`);
        console.log(`Overall intent rate: ${((intentDetectedCount / callsWithTranscripts.length) * 100).toFixed(1)}%`);
        console.log('='.repeat(60));

    } catch (error) {
        console.error('💥 Script failed:', error);
        process.exit(1);
    }
}

// Run the script
reanalyzeCampaignIntent()
    .then(() => {
        console.log('\n✅ Re-analysis complete!');
        process.exit(0);
    })
    .catch((error) => {
        console.error('\n💥 Fatal error:', error);
        process.exit(1);
    });
