import dotenv from "dotenv";
import https from "https";
import { createClient } from '@supabase/supabase-js';

dotenv.config();

// Supabase configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzkzMDU1MjEsImV4cCI6MjA1NDg4MTUyMX0.BupFX99LZwtFu_6ZYXeHj8pFcZStey6rd9zjT81QJGI';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const HTTP_REFERER = "https://lojiq.ai";

/**
 * Analyze a campaign call transcript to determine success/failure
 * @param {string} transcript - The call transcript
 * @param {string} campaignType - Type of campaign (e.g., 'mortgage', 'sales', etc.)
 * @returns {Promise<{isSuccess: boolean, confidence: number, reasoning: string}>}
 */
export async function analyzeCampaignTranscript(transcript, campaignType = 'mortgage') {
  if (!OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY not set in environment");
  }
  if (!transcript || typeof transcript !== "string" || transcript.length < 20) {
    throw new Error("Transcript is too short or missing");
  }

  const systemPrompt = `
  You are an expert campaign call analyst. Your job is to review outbound ${campaignType} campaign call transcripts and determine if the conversation was SUCCESSFUL or FAILED.

  SUCCESS criteria:
  - Lead showed genuine interest or engagement
  - Lead asked meaningful questions about the service/product
  - Lead provided contact information or agreed to follow-up
  - Lead expressed positive sentiment or intent to move forward
  - Lead scheduled an appointment or requested more information
  - Conversation lasted a reasonable amount of time with back-and-forth dialogue

  FAILURE criteria:
  - Lead immediately hung up or was hostile
  - Lead showed no interest or engagement
  - Lead explicitly declined or said "not interested"
  - Call went to voicemail (should not be analyzed)
  - Call was too short (under 30 seconds of actual conversation)
  - Lead was confused or couldn't understand the purpose

  Return your answer as a JSON object with:
  - isSuccess: true/false
  - confidence: integer (0-100, how confident you are in this assessment)
  - reasoning: a short explanation (1-2 sentences explaining your decision)

  Be realistic but not overly strict. A lead showing any genuine engagement or interest should be considered a success.
  `;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Campaign Type: ${campaignType}\n\nTranscript:\n${transcript}` }
  ];

  const body = JSON.stringify({
    model: "anthropic/claude-sonnet-4-5-20250514",
    messages,
    max_tokens: 300,
    temperature: 0.1
  });

  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'openrouter.ai',
      port: 443,
      path: '/api/v1/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'HTTP-Referer': HTTP_REFERER,
        'X-Title': 'lojiq Campaign Analysis',
        'Content-Length': Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const response = JSON.parse(data);
          if (response.error) {
            reject(new Error(`OpenRouter API error: ${response.error.message}`));
            return;
          }

          const content = response.choices?.[0]?.message?.content;
          if (!content) {
            reject(new Error('No content in OpenRouter response'));
            return;
          }

          // Strip markdown code blocks if present (some models wrap JSON in ```json ... ```)
          let jsonContent = content.trim();
          if (jsonContent.startsWith('```')) {
            // Remove opening ```json and closing ```
            jsonContent = jsonContent.replace(/^```json?\s*\n?/i, '').replace(/\n?```\s*$/i, '');
          }

          // Parse the JSON response from the AI
          const analysis = JSON.parse(jsonContent);
          
          // Validate the response structure
          if (typeof analysis.isSuccess !== 'boolean' || 
              typeof analysis.confidence !== 'number' || 
              typeof analysis.reasoning !== 'string') {
            reject(new Error('Invalid analysis response structure'));
            return;
          }

          // Ensure confidence is within valid range
          analysis.confidence = Math.max(0, Math.min(100, analysis.confidence));

          resolve(analysis);
        } catch (error) {
          reject(new Error(`Failed to parse OpenRouter response: ${error.message}`));
        }
      });
    });

    req.on('error', (error) => {
      reject(new Error(`OpenRouter request failed: ${error.message}`));
    });

    req.write(body);
    req.end();
  });
}

/**
 * Store campaign call analysis results in the calls table
 * @param {string} callSid - Twilio call SID
 * @param {string} ultravoxCallId - Ultravox call ID
 * @param {Object} analysis - Analysis results
 * @param {string} organizationId - Organization ID
 * @returns {Promise<boolean>} Success status
 */
export async function storeCampaignAnalysis(callSid, ultravoxCallId, analysis, organizationId) {
  try {
    // Update the calls table with analysis results
    const { error } = await supabase
      .from('calls')
      .update({
        campaign_success: analysis.isSuccess,
        campaign_confidence: analysis.confidence,
        campaign_reasoning: analysis.reasoning,
        analyzed_at: new Date().toISOString()
      })
      .eq('call_sid', callSid)
      .eq('organization_id', organizationId);

    if (error) {
      console.error('Error storing campaign analysis:', error);
      return false;
    }

    console.log(`[Campaign Analysis] Stored results for call ${callSid}: ${analysis.isSuccess ? 'SUCCESS' : 'FAILURE'} (${analysis.confidence}%)`);
    return true;
  } catch (error) {
    console.error('Error storing campaign analysis:', error);
    return false;
  }
}

/**
 * Get campaign success rate metrics
 * @param {string} organizationId - Organization ID
 * @param {string} campaignId - Campaign ID
 * @param {Object} filters - Date filters
 * @returns {Promise<Object>} Success rate metrics
 */
export async function getCampaignSuccessMetrics(organizationId, campaignId, filters = {}) {
  try {
    // Get all calls for this campaign that have been analyzed
    let query = supabase
      .from('calls')
      .select(`
        call_sid,
        ultravox_call_id,
        campaign_success,
        campaign_confidence,
        duration,
        created_at,
        leads!inner(campaign_id)
      `)
      .eq('organization_id', organizationId)
      .eq('leads.campaign_id', campaignId)
      .not('campaign_success', 'is', null); // Only analyzed calls

    if (filters.startDate) {
      query = query.gte('created_at', filters.startDate);
    }
    if (filters.endDate) {
      query = query.lte('created_at', filters.endDate);
    }

    const { data: analyzedCalls, error } = await query;

    if (error) {
      throw new Error(`Failed to get campaign calls: ${error.message}`);
    }

    if (!analyzedCalls || analyzedCalls.length === 0) {
      return {
        totalAnalyzed: 0,
        successfulCalls: 0,
        failedCalls: 0,
        successRate: 0,
        averageConfidence: 0
      };
    }

    const totalAnalyzed = analyzedCalls.length;
    const successfulCalls = analyzedCalls.filter(call => call.campaign_success === true).length;
    const failedCalls = totalAnalyzed - successfulCalls;
    const successRate = (successfulCalls / totalAnalyzed) * 100;
    
    const confidenceScores = analyzedCalls
      .filter(call => call.campaign_confidence != null)
      .map(call => call.campaign_confidence);
    
    const averageConfidence = confidenceScores.length > 0 
      ? confidenceScores.reduce((sum, conf) => sum + conf, 0) / confidenceScores.length 
      : 0;

    return {
      totalAnalyzed,
      successfulCalls,
      failedCalls,
      successRate: Math.round(successRate * 100) / 100,
      averageConfidence: Math.round(averageConfidence * 100) / 100
    };

  } catch (error) {
    console.error('Error getting campaign success metrics:', error);
    throw error;
  }
}