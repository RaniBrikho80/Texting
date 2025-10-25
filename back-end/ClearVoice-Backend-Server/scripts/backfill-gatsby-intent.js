import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../logger.js';
import transcriptAnalysisService from '../src/domains/analytics/services/TranscriptAnalysisService.js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const GATSBY_CAMPAIGN_IDS = [
    '6f6e1923-e0bd-43ba-879e-274d60e64c9d',
    '1dbccec5-8eef-4c92-9375-d6d76de3eee0',
    'df4eaf58-a00d-4b51-9a14-710f3a09a2b1',
    '7f8de501-1b2b-438c-84a0-e943c05b291d'
];

async function backfillGatsbyIntent() {
    try {
        logInfo('BackfillScript', '🚀 Starting Gatsby Cannabis intent backfill...');
        
        let totalProcessed = 0;
        let totalWithIntent = 0;
        let totalAnalyzed = 0;

        for (const campaignId of GATSBY_CAMPAIGN_IDS) {
            logInfo('BackfillScript', `\n📋 Processing campaign: ${campaignId}`);
            
            const { data: calls, error } = await supabase
                .from('calls')
                .select('id, call_sid, summary, transcript, duration, campaign_id')
                .eq('campaign_id', campaignId)
                .gte('duration', 30);
            
            if (error) {
                logError('BackfillScript', `Failed to fetch calls for campaign ${campaignId}:`, error);
                continue;
            }
            
            if (!calls || calls.length === 0) {
                logInfo('BackfillScript', `No calls to process for campaign ${campaignId}`);
                continue;
            }
            
            logInfo('BackfillScript', `Found ${calls.length} calls with duration >= 30s to analyze`);
            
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
                    
                    await new Promise(resolve => setTimeout(resolve, 200));
                    
                } catch (callError) {
                    logError('BackfillScript', `Error processing call ${call.call_sid}:`, callError);
                }
            }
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
