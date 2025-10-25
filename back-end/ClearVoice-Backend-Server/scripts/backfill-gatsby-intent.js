import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../logger.js';
import transcriptAnalysisService from '../src/domains/analytics/services/TranscriptAnalysisService.js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Only process the most recent Gatsby Cannabis Royal Oak campaign
const GATSBY_CAMPAIGN_ID = '6f6e1923-e0bd-43ba-879e-274d60e64c9d';

async function backfillGatsbyIntent() {
    try {
        logInfo('BackfillScript', '🚀 Starting Gatsby Cannabis Royal Oak intent backfill...');
        
        let totalProcessed = 0;
        let totalWithIntent = 0;
        let totalAnalyzed = 0;
        let totalCalls = 0;

        logInfo('BackfillScript', `\n📋 Processing campaign: Gatsby Cannabis Royal Oak`);
        
        // Fetch calls in batches to handle large datasets (10k+ calls)
        const BATCH_SIZE = 1000;
        let offset = 0;
        let hasMore = true;
        
        while (hasMore) {
            const { data: calls, error } = await supabase
                .from('calls')
                .select('id, call_sid, summary, transcript, duration, campaign_id')
                .eq('campaign_id', GATSBY_CAMPAIGN_ID)
                .gte('duration', 30)
                .range(offset, offset + BATCH_SIZE - 1)
                .order('created_at', { ascending: false });
            
            if (error) {
                logError('BackfillScript', `Failed to fetch calls batch at offset ${offset}:`, error);
                break;
            }
            
            if (!calls || calls.length === 0) {
                hasMore = false;
                if (offset === 0) {
                    logInfo('BackfillScript', `No calls to process for campaign`);
                }
                break;
            }
            
            totalCalls += calls.length;
            logInfo('BackfillScript', `Processing batch: ${calls.length} calls (offset ${offset}, total so far: ${totalCalls})`);
            
            for (const call of calls) {
                try {
                    // Prefer full transcript over summary for better analysis quality
                    let textToAnalyze = '';
                    if (call.transcript && call.transcript.trim().length >= 20) {
                        textToAnalyze = call.transcript;
                    } else if (call.summary && call.summary.trim().length >= 20) {
                        textToAnalyze = call.summary;
                    }
                    
                    if (!textToAnalyze) {
                        logWarn('BackfillScript', `Skipping call ${call.call_sid} - no summary or transcript`);
                        
                        await supabase
                            .from('calls')
                            .update({ intent_identified: false })
                            .eq('id', call.id);
                        
                        totalProcessed++;
                        continue;
                    }
                    
                    logInfo('BackfillScript', `Analyzing call ${call.call_sid} (${textToAnalyze.length} chars)`);
                    
                    const analysis = await transcriptAnalysisService.analyzeIntent(textToAnalyze, 'cannabis');
                    
                    const { error: updateError } = await supabase
                        .from('calls')
                        .update({ 
                            intent_identified: analysis.intent_identified,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', call.id);
                    
                    if (updateError) {
                        logError('BackfillScript', `Failed to update call ${call.call_sid}:`, updateError);
                    } else {
                        totalProcessed++;
                        totalAnalyzed++;
                        if (analysis.intent_identified) {
                            totalWithIntent++;
                            logInfo('BackfillScript', `✅ Intent detected for ${call.call_sid}: ${analysis.reasoning}`);
                        } else {
                            logInfo('BackfillScript', `❌ No intent for ${call.call_sid}: ${analysis.reasoning}`);
                        }
                    }
                    
                    // Small delay to avoid rate limits
                    await new Promise(resolve => setTimeout(resolve, 200));
                    
                } catch (callError) {
                    logError('BackfillScript', `Error processing call ${call.call_sid}:`, callError);
                }
            }
            
            // Move to next batch
            offset += BATCH_SIZE;
            
            // Check if we got fewer than BATCH_SIZE results, indicating the last batch
            if (calls.length < BATCH_SIZE) {
                hasMore = false;
            }
            
            logInfo('BackfillScript', `Batch complete. Progress: ${totalProcessed} processed, ${totalAnalyzed} analyzed, ${totalWithIntent} with intent`);
        }
        
        logInfo('BackfillScript', '\n✨ Backfill complete!');
        logInfo('BackfillScript', `📊 Summary:`);
        logInfo('BackfillScript', `   - Total calls processed: ${totalProcessed}`);
        logInfo('BackfillScript', `   - Calls analyzed with AI: ${totalAnalyzed}`);
        logInfo('BackfillScript', `   - Calls with intent identified: ${totalWithIntent}`);
        logInfo('BackfillScript', `   - Intent detection rate: ${totalAnalyzed > 0 ? ((totalWithIntent / totalAnalyzed) * 100).toFixed(1) : 0}%`);
        
    } catch (error) {
        logError('BackfillScript', 'Fatal error during backfill:', error);
        process.exit(1);
    }
}

backfillGatsbyIntent()
    .then(() => {
        logInfo('BackfillScript', '🎉 Script completed successfully');
        process.exit(0);
    })
    .catch((error) => {
        logError('BackfillScript', 'Script failed:', error);
        process.exit(1);
    });
