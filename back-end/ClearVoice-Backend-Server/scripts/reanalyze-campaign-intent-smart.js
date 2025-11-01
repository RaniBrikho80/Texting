import { createClient } from '@supabase/supabase-js';
import TranscriptAnalysisService from '../src/domains/analytics/services/TranscriptAnalysisService.js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * SMART re-analysis: Only process calls with actual conversation
 * Filters: duration > 20s AND has transcript AND currently marked false
 * This reduces 5,639 calls to ~500-1000 likely candidates
 */
async function smartReanalysis() {
    try {
        console.log('🔄 SMART Re-analysis of campaign transcripts...\n');

        const organizationId = process.argv[2] || 'd5758ed4-3a9e-4ace-8f4e-14a0d8cca47b';
        const campaignId = process.argv[3] || null;
        
        console.log(`📊 Organization ID: ${organizationId}`);
        if (campaignId) {
            console.log(`📊 Campaign ID: ${campaignId}\n`);
        }

        // SMART FILTER: Only calls with actual human conversation
        // - duration > 20 seconds (voicemails are usually < 15s)
        // - has transcript with substance (> 100 chars)
        // - currently marked intent_identified = false
        console.log('📥 Fetching calls with likely human conversations...\n');
        console.log('🔍 Filters:');
        console.log('   • Duration > 20 seconds');
        console.log('   • Transcript length > 100 characters');
        console.log('   • Currently marked: intent_identified = false\n');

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
                .eq('intent_identified', false)  // Only re-analyze calls currently marked false
                .gt('duration', 20)  // Skip short calls (voicemails, hangups)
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

        console.log(`\n✅ Found ${allCalls.length} calls matching filter criteria\n`);

        // Filter for substantial transcripts
        const callsWithTranscripts = allCalls.filter(call => {
            const text = call.transcript || call.summary || '';
            return text.trim().length > 100;
        });

        console.log(`📝 ${callsWithTranscripts.length} calls have substantial transcripts to analyze\n`);

        if (callsWithTranscripts.length === 0) {
            console.log('⚠️  No calls found matching criteria. Nothing to re-analyze.');
            return;
        }

        // Estimate cost and time
        const estimatedMinutes = Math.ceil((callsWithTranscripts.length * 1.2) / 60);
        const estimatedCost = (callsWithTranscripts.length * 0.01).toFixed(2);
        
        console.log('📊 ANALYSIS PLAN:');
        console.log(`   Calls to analyze: ${callsWithTranscripts.length}`);
        console.log(`   Estimated time: ${estimatedMinutes} minutes`);
        console.log(`   Estimated API cost: $${estimatedCost}`);
        console.log('\nStarting analysis in 3 seconds... (Ctrl+C to cancel)\n');
        
        await new Promise(resolve => setTimeout(resolve, 3000));

        // Re-analyze each transcript
        let updatedCount = 0;
        let intentDetectedCount = 0;
        let errorCount = 0;
        let noChangeCount = 0;

        for (let i = 0; i < callsWithTranscripts.length; i++) {
            const call = callsWithTranscripts[i];
            const textToAnalyze = call.transcript || call.summary;

            // Show progress every 50 calls
            if (i % 50 === 0 || i < 5) {
                const progress = ((i / callsWithTranscripts.length) * 100).toFixed(1);
                console.log(`\n[${i + 1}/${callsWithTranscripts.length}] (${progress}%) Call ID ${call.id} (${call.duration}s)`);
            }

            try {
                const analysis = await TranscriptAnalysisService.analyzeIntent(textToAnalyze, 'campaign');

                // Show detailed results for first few calls
                if (i < 5) {
                    console.log(`   Result: ${analysis.intent_identified} (${analysis.intent_confidence}% confidence)`);
                    console.log(`   Reasoning: ${analysis.reasoning}`);
                }

                // Update if different from current value
                if (analysis.intent_identified !== call.intent_identified) {
                    const { error: updateError } = await supabase
                        .from('calls')
                        .update({ intent_identified: analysis.intent_identified })
                        .eq('id', call.id);

                    if (updateError) {
                        console.error(`   ❌ Failed to update call ${call.id}: ${updateError.message}`);
                        errorCount++;
                    } else {
                        updatedCount++;
                        if (analysis.intent_identified) {
                            intentDetectedCount++;
                        }
                        if (i < 5) {
                            console.log(`   ✅ Updated: false → true`);
                        }
                    }
                } else {
                    noChangeCount++;
                }

                // Small delay to avoid rate limits
                await new Promise(resolve => setTimeout(resolve, 100));

            } catch (error) {
                console.error(`   ❌ Analysis failed for call ${call.id}: ${error.message}`);
                errorCount++;
            }
        }

        console.log('\n' + '='.repeat(60));
        console.log('📊 FINAL SUMMARY');
        console.log('='.repeat(60));
        console.log(`Total calls analyzed: ${callsWithTranscripts.length}`);
        console.log(`Calls updated: ${updatedCount}`);
        console.log(`  → Changed to intent=true: ${intentDetectedCount}`);
        console.log(`No change needed: ${noChangeCount}`);
        console.log(`Errors encountered: ${errorCount}`);
        console.log(`\nNew intent detection rate: ${((intentDetectedCount / callsWithTranscripts.length) * 100).toFixed(1)}%`);
        console.log('='.repeat(60));

    } catch (error) {
        console.error('💥 Script failed:', error);
        process.exit(1);
    }
}

smartReanalysis()
    .then(() => {
        console.log('\n✅ Smart re-analysis complete!');
        process.exit(0);
    })
    .catch((error) => {
        console.error('\n💥 Fatal error:', error);
        process.exit(1);
    });
