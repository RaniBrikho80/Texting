import dotenv from "dotenv";
import https from "https";
import { createClient } from '@supabase/supabase-js';
import { generateCampaignSpecificDealPrompt, analyzeTranscriptWithCustomPrompt } from './meta-ai-prompt-generator.js';

dotenv.config();

// Validate required environment variables
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(
    supabaseUrl,
    serviceRoleKey,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const HTTP_REFERER = "https://clearaivoice.com"; // Replace with your actual domain or app URL

/**
 * Enhanced campaign-specific transcript analysis using Meta-AI generated prompts
 * This function retrieves or generates a custom analysis prompt for the campaign
 * and uses it to provide more accurate potential deal detection
 * 
 * @param {string} organizationId - Organization ID
 * @param {string} transcript - Call transcript
 * @param {string} agentId - Campaign agent ID (optional)
 * @param {string} promptVersionId - Prompt version ID (optional)
 * @param {string} ultravoxCallId - Ultravox call ID for logging
 * @returns {Promise<Object>} Enhanced analysis with campaign-specific insights
 */
export async function analyzeTranscriptWithAI(organizationId, transcript, agentId = null, promptVersionId = null, ultravoxCallId = null) {
  if (!OPENROUTER_API_KEY) {
    console.warn('OpenRouter API key not configured, using basic analysis');
    return {
      potentialDeal: false,
      confidence: 50,
      reasoning: 'API not configured',
      dealValue: 'medium',
      urgency: 'none',
      painPoints: [],
      nextSteps: [],
      requestedText: false,
      requestedEmail: false,
      requestedCallback: false
    };
  }

  if (!transcript || transcript.length < 20) {
    return {
      potentialDeal: false,
      confidence: 90,
      reasoning: 'Transcript too short',
      dealValue: 'low',
      urgency: 'none',
      painPoints: [],
      nextSteps: [],
      requestedText: false,
      requestedEmail: false,
      requestedCallback: false
    };
  }

  try {
    // Try to get campaign-specific prompt from cache/database
    let customPromptData = null;
    
    if (agentId) {
      // Check if we have a cached Meta-AI prompt for this campaign
      const { data: cachedPrompt } = await supabase
        .from('campaign_deal_prompts')
        .select('*')
        .eq('agent_id', agentId)
        .maybeSingle();

      if (cachedPrompt) {
        customPromptData = {
          dealDetectionPrompt: cachedPrompt.deal_detection_prompt,
          confidenceThreshold: cachedPrompt.confidence_threshold,
          extractionFields: cachedPrompt.extraction_fields || []
        };
        console.log(`[Meta-AI] Using cached prompt for agent ${agentId}`);
      } else {
        // Generate new campaign-specific prompt using Meta-AI
        try {
          // First get the campaign prompt/script
          const { data: campaignPrompt } = await supabase
            .from('organization_prompts')
            .select('prompt_content, prompt_name')
            .eq('id', promptVersionId || agentId)
            .maybeSingle();

          if (campaignPrompt && campaignPrompt.prompt_content) {
            // Get campaign details for context using the prompt_id relationship
            let campaignMetadata = {};
            
            // Find campaign by prompt_id instead of parsing prompt_name
            const { data: campaign } = await supabase
              .from('campaigns')
              .select('id, name, description')
              .eq('prompt_id', promptVersionId || agentId)
              .maybeSingle();
            
            if (campaign) {
              campaignMetadata = {
                name: campaign.name,
                description: campaign.description
              };
            }

            console.log(`[Meta-AI] Generating new campaign-specific prompt for agent ${agentId}`);
            customPromptData = await generateCampaignSpecificDealPrompt(
              campaignPrompt.prompt_content,
              campaignMetadata
            );

            // Cache the generated prompt for future use
            await supabase
              .from('campaign_deal_prompts')
              .insert({
                agent_id: agentId,
                deal_detection_prompt: customPromptData.dealDetectionPrompt,
                confidence_threshold: customPromptData.confidenceThreshold,
                key_indicators: customPromptData.keyIndicators,
                disqualifiers: customPromptData.disqualifiers,
                campaign_type: customPromptData.campaignType,
                extraction_fields: customPromptData.extractionFields,
                organization_id: organizationId
              });

            console.log(`[Meta-AI] Cached new prompt for agent ${agentId}`);
          }
        } catch (metaAiError) {
          console.error(`[Meta-AI] Failed to generate campaign-specific prompt:`, metaAiError.message);
          // Fall through to generic analysis
        }
      }
    }

    // Use custom prompt if available, otherwise fall back to generic
    if (customPromptData) {
      const analysis = await analyzeTranscriptWithCustomPrompt(
        transcript,
        customPromptData.dealDetectionPrompt,
        customPromptData.confidenceThreshold,
        customPromptData.extractionFields || []
      );

      console.log(`[Meta-AI] Campaign-specific analysis for ${ultravoxCallId}:`, {
        potentialDeal: analysis.potentialDeal,
        confidence: analysis.confidence,
        dealValue: analysis.dealValue,
        urgency: analysis.urgency
      });

      return analysis;
    } else {
      // Fall back to generic analysis (original function logic)
      console.log(`[Meta-AI] Using generic analysis for ${ultravoxCallId} (no campaign prompt available)`);
      
      const systemPrompt = `
You are an expert sales call analyst. Your job is to review outbound sales call transcripts and determine if the conversation qualifies as a "Potential Deal".

=== AUTOMATIC DISQUALIFICATION (potentialDeal: false) ===

These scenarios ALWAYS result in potentialDeal: false, regardless of anything else:

1. VOICEMAIL/ANSWERING MACHINE:
   - Transcript shows a recorded greeting ("You've reached...", "Leave a message after the beep", "I'm not available")
   - Only the AI agent is speaking with no human responses
   - Generic voicemail box message
   - One-sided conversation where the "customer" never actually responds
   - Machine-detected or automated response

2. PURE REJECTION WITH ZERO ENGAGEMENT:
   - Customer said "not interested", "no thank you", "I'm good", "don't call me" AND hung up immediately
   - No questions asked, no curiosity shown, no back-and-forth at all
   - Customer refused to engage beyond the rejection

=== WHAT MAKES A POTENTIAL DEAL (potentialDeal: true) ===

A potential deal requires the CUSTOMER to show genuine interest signals. The key question is:
"Did the customer demonstrate curiosity or engagement beyond passive listening?"

✅ CUSTOMER-INITIATED INTEREST SIGNALS (any of these = potential deal):
- Customer ASKED a question about the product/service/offer (rates, terms, how it works, timeline, cost, process)
- Customer requested more information or a callback
- Customer shared their current situation voluntarily (current provider, current rate, needs, timeline)
- Customer showed curiosity ("Tell me more", "How does that work?", "What would that look like?")
- Customer expressed conditional interest ("Maybe", "I might be interested", "Possibly")
- Customer agreed to next steps (transfer, callback, email info)

✅ NUANCED REJECTION HANDLING:
- If customer initially rejected ("not interested") BUT THEN later asked questions or showed curiosity = POTENTIAL DEAL
- If customer said "no thanks" but continued the conversation with questions = POTENTIAL DEAL
- The key is: Did they show ANY interest at ANY point, even briefly?

❌ NOT A POTENTIAL DEAL:
- Voicemail or answering machine (no human conversation)
- Pure rejection with immediate hangup and zero engagement
- Customer only gave one-word dismissive answers ("no", "nope", "bye") with no questions
- Wrong number / person not available
- Hostile or aggressive refusal

=== ANALYSIS FRAMEWORK ===

Ask yourself:
1. Was this a real human conversation or a voicemail/machine?
2. Did the CUSTOMER (not the AI) ask any questions or show curiosity?
3. Did the customer engage in any way beyond passive listening or rejection?

If #1 is voicemail → FALSE
If #2 or #3 is YES → TRUE (even with low confidence)
If only rejection with zero engagement → FALSE

CRITICAL RULES FOR PAIN POINTS AND NEXT STEPS:
- painPoints: ONLY include pain points the customer EXPLICITLY STATED in the conversation. Do NOT infer or assume. If none stated, return an EMPTY ARRAY [].
- nextSteps: ONLY include next steps that were discussed or agreed upon IN THE CONVERSATION. Do NOT invent generic follow-up actions. If none discussed, return an EMPTY ARRAY [].

=== ACTION REQUEST DETECTION ===
Carefully detect if the customer made any of these specific requests during the call:

1. TEXT MESSAGE REQUEST (requestedText: true):
   - Customer asked to receive a text message
   - Customer said "text me", "send me a text", "can you text me the info", "I prefer text"
   - Customer provided phone number specifically for texting
   
2. EMAIL REQUEST (requestedEmail: true):
   - Customer asked to receive information by email
   - Customer said "email me", "send me an email", "can you email that to me"
   - Customer provided their email address for follow-up
   
3. CALLBACK REQUEST (requestedCallback: true):
   - Customer asked to be called back later
   - Customer said "call me back", "can you call me tomorrow", "call me at a better time"
   - Customer said they were busy but wanted a follow-up call
   - Customer asked to schedule a call or appointment

Return JSON with:
- potentialDeal: true/false
- confidence: integer (0-100)
- reasoning: brief explanation (1-2 sentences)
- dealValue: estimated priority ("high", "medium", "low")
- urgency: timeframe ("immediate", "short_term", "long_term", "none")
- painPoints: array of pain points EXPLICITLY STATED by the customer (empty array [] if none stated)
- nextSteps: array of next steps ACTUALLY DISCUSSED in the call (empty array [] if none discussed)
- requestedText: true/false - did the customer ask to receive a text message?
- requestedEmail: true/false - did the customer ask to receive an email?
- requestedCallback: true/false - did the customer ask to be called back?
`;

      const messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Transcript:\n${transcript}` }
      ];

      const body = JSON.stringify({
        model: "anthropic/claude-sonnet-4-5-20250514",
        messages,
        max_tokens: 300,
        temperature: 0.2
      });

      return new Promise((resolve, reject) => {
        const req = https.request(
          OPENROUTER_API_URL,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
              "HTTP-Referer": HTTP_REFERER
            }
          },
          (res) => {
            let data = "";
            res.on("data", (chunk) => { data += chunk; });
            res.on("end", () => {
              if (res.statusCode !== 200) {
                return reject(new Error(`OpenRouter API error: ${res.statusCode} - ${data.substring(0, 500)}`));
              }
              try {
                const parsed = JSON.parse(data);
                const content = parsed.choices?.[0]?.message?.content;
                if (!content) throw new Error("No content in OpenRouter response");
                
                const match = content.match(/\{[\s\S]*\}/);
                const json = match ? JSON.parse(match[0]) : JSON.parse(content);
                
                resolve({
                  potentialDeal: json.potentialDeal || false,
                  confidence: json.confidence || 50,
                  reasoning: json.reasoning || "",
                  dealValue: json.dealValue || "medium",
                  urgency: json.urgency || "none",
                  painPoints: json.painPoints || [],
                  nextSteps: json.nextSteps || [],
                  customFields: {},
                  requestedText: json.requestedText || false,
                  requestedEmail: json.requestedEmail || false,
                  requestedCallback: json.requestedCallback || false
                });
              } catch (err) {
                reject(new Error("Failed to parse response: " + err.message));
              }
            });
          }
        );
        req.on("error", (err) => reject(err));
        req.write(body);
        req.end();
      });
    }
  } catch (error) {
    console.error(`[Meta-AI] Error in campaign-specific analysis:`, error.message);
    // Return safe fallback
    return {
      potentialDeal: false,
      confidence: 50,
      reasoning: `Analysis error: ${error.message}`,
      dealValue: 'medium',
      urgency: 'none',
      painPoints: [],
      nextSteps: [],
      requestedText: false,
      requestedEmail: false,
      requestedCallback: false
    };
  }
}

/**
 * Analyze if an inbound call is legitimate and billable
 */
export async function analyzeInboundCallLegitimacy(transcript, callDuration) {
  if (!OPENROUTER_API_KEY) {
    console.warn('OpenRouter API key not configured, marking call as legitimate');
    return {
      isLegitimate: true,
      confidence: 50,
      reasoning: 'API not configured - defaulting to legitimate',
      billable: callDuration >= 60 // 1 minute minimum
    };
  }

  if (!transcript || transcript.length < 20) {
    return {
      isLegitimate: false,
      confidence: 90,
      reasoning: 'Transcript too short to be a legitimate call',
      billable: false
    };
  }

  const systemPrompt = `
  You are an expert call analyst for a business receptionist service. Analyze this inbound call transcript to determine if it's a legitimate business call that should be billed to the customer.

  A call is LEGITIMATE and BILLABLE if:
  - The caller is seeking business information, services, or support
  - It's a genuine customer inquiry or business-related conversation
  - The caller engaged meaningfully with the receptionist
  - It's not a spam, robocall, wrong number, or prank call
  - The conversation has actual business value

  A call is NOT LEGITIMATE/BILLABLE if:
  - It's clearly spam, telemarketing, or a robocall
  - Wrong number or misdial
  - Prank call or inappropriate content
  - Extremely brief interaction with no business purpose
  - Test calls or technical issues

  Return JSON with:
  - isLegitimate: true/false
  - confidence: integer (0-100)
  - reasoning: brief explanation (1-2 sentences)
  `;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Call Duration: ${callDuration} seconds\n\nTranscript:\n${transcript}` }
  ];

  try {
    const aiResponse = await callOpenRouterAPI(messages);
    const billable = aiResponse.isLegitimate && callDuration >= 60; // Must be legitimate AND >1 minute

    return {
      isLegitimate: aiResponse.isLegitimate,
      confidence: aiResponse.confidence,
      reasoning: aiResponse.reasoning,
      billable
    };
  } catch (error) {
    console.error('Error analyzing call legitimacy:', error.message);
    // Default to legitimate if analysis fails
    return {
      isLegitimate: true,
      confidence: 50,
      reasoning: 'Analysis failed - defaulting to legitimate',
      billable: callDuration >= 60
    };
  }
}

/**
 * Enhanced receptionist call legitimacy analysis with spam detection
 * @param {string} transcript - Call transcript
 * @param {number} callDuration - Call duration in seconds
 * @param {Object} metadata - Additional call metadata
 * @returns {Promise<Object>} Enhanced validation result
 */
export async function analyzeReceptionistCallLegitimacy(transcript, callDuration, metadata = {}) {
  if (!OPENROUTER_API_KEY) {
    console.warn('OpenRouter API key not configured, using fallback validation');
    return _performReceptionistFallbackValidation(transcript, callDuration, metadata);
  }

  if (!transcript || transcript.length < 20) {
    return {
      isLegitimate: false,
      confidence: 0.9,
      reasoning: 'Transcript too short for legitimate business call',
      category: 'short_call',
      billable: false,
      flags: ['short_transcript'],
      spamScore: 0.1
    };
  }

  const systemPrompt = `
  You are an expert call analyst for business receptionist services. Analyze this inbound call transcript to determine if it's a legitimate business call that should be billed to the customer.

  A call is LEGITIMATE and BILLABLE if:
  - The caller is seeking business information, services, or support
  - It's a genuine customer inquiry or business-related conversation
  - The caller engaged meaningfully with the receptionist
  - It shows clear business intent or purpose
  - The conversation has actual business value
  - It's not a spam, robocall, wrong number, or prank call

  A call is NOT LEGITIMATE/BILLABLE if:
  - It's clearly spam, telemarketing, or a robocall
  - Wrong number or misdial
  - Prank call or inappropriate content
  - Extremely brief interaction with no business purpose
  - Test calls or technical issues
  - Automated surveys or marketing calls
  - Calls with no meaningful interaction

  Special considerations for receptionist calls:
  - Business hours vs after-hours calls
  - Repeat callers or known customers
  - Industry-specific call patterns
  - Quality of interaction and engagement

  Return JSON with:
  - isLegitimate: true/false
  - confidence: integer (0-100)
  - reasoning: brief explanation (1-2 sentences)
  - category: call category (business_inquiry, customer_support, spam, wrong_number, etc.)
  - spamScore: spam likelihood (0-1, where 1 is definitely spam)
  - flags: array of relevant flags (short_call, off_hours, repeat_caller, etc.)
  `;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Call Duration: ${callDuration} seconds\nCall Context: ${JSON.stringify(metadata)}\n\nTranscript:\n${transcript}` }
  ];

  try {
    const aiResponse = await callOpenRouterAPI(messages);
    const billable = aiResponse.isLegitimate && callDuration >= 5; // 5 second minimum for receptionist

    return {
      isLegitimate: aiResponse.isLegitimate,
      confidence: aiResponse.confidence,
      reasoning: aiResponse.reasoning,
      category: aiResponse.category || 'unknown',
      billable,
      flags: aiResponse.flags || [],
      spamScore: aiResponse.spamScore || 0,
      processingMethod: 'ai_enhanced_receptionist'
    };
  } catch (error) {
    console.error('Error analyzing receptionist call legitimacy:', error.message);
    // Fall back to rule-based validation
    return _performReceptionistFallbackValidation(transcript, callDuration, metadata);
  }
}

/**
 * Perform rule-based fallback validation for receptionist calls
 * @param {string} transcript - Call transcript
 * @param {number} callDuration - Call duration in seconds
 * @param {Object} metadata - Additional call metadata
 * @returns {Object} Fallback validation result
 */
function _performReceptionistFallbackValidation(transcript, callDuration, metadata) {
  const flags = [];
  let isLegitimate = true;
  let confidence = 0.7;
  let reasoning = 'Fallback receptionist validation - ';
  let spamScore = 0;

  // Duration-based rules
  if (callDuration < 5) {
    isLegitimate = false;
    confidence = 0.9;
    reasoning += 'Call too short for business interaction';
    flags.push('short_duration');
    spamScore = 0.8;
  } else if (callDuration < 10) {
    confidence = 0.6;
    reasoning += 'Very brief interaction';
    flags.push('brief_interaction');
    spamScore = 0.3;
  }

  // Transcript analysis
  if (transcript) {
    const lowerTranscript = transcript.toLowerCase();
    
    // Spam keyword detection
    const spamKeywords = ['telemarketer', 'robocall', 'automated', 'survey', 'marketing', 'promotion'];
    const detectedSpam = spamKeywords.filter(keyword => lowerTranscript.includes(keyword));
    
    if (detectedSpam.length > 0) {
      isLegitimate = false;
      confidence = 0.85;
      reasoning += `Spam indicators: ${detectedSpam.join(', ')}`;
      flags.push('spam_keywords');
      spamScore = 0.9;
    }

    // Business keyword detection
    const businessKeywords = ['appointment', 'service', 'information', 'help', 'question', 'inquiry'];
    const detectedBusiness = businessKeywords.filter(keyword => lowerTranscript.includes(keyword));
    
    if (detectedBusiness.length > 0) {
      confidence = Math.min(confidence + 0.2, 1.0);
      flags.push('business_keywords');
      spamScore = Math.max(spamScore - 0.3, 0);
    }
  }

  // Time-based validation
  if (metadata.call_start_time) {
    const callTime = new Date(metadata.call_start_time);
    const hour = callTime.getHours();
    
    if (hour < 8 || hour > 20) {
      confidence = Math.min(confidence, 0.7);
      reasoning += ', Off-hours call';
      flags.push('off_hours');
    }
  }

  return {
    isLegitimate,
    confidence,
    reasoning,
    category: isLegitimate ? 'business_call' : 'suspicious_call',
    billable: isLegitimate && callDuration >= 5,
    flags,
    spamScore,
    processingMethod: 'rule_based_fallback'
  };
}

/**
 * Enhanced outbound call analysis for better billing accuracy
 * @param {string} transcript - Call transcript
 * @param {number} callDuration - Call duration in seconds
 * @param {Object} metadata - Additional call metadata
 * @returns {Promise<Object>} Enhanced outbound validation result
 */
export async function analyzeEnhancedOutboundCall(transcript, callDuration, metadata = {}) {
  if (!OPENROUTER_API_KEY) {
    console.warn('OpenRouter API key not configured, using fallback validation');
    return _performOutboundFallbackValidation(transcript, callDuration, metadata);
  }

  const systemPrompt = `
  You are an expert call analyst for outbound sales campaigns. Analyze this call transcript to determine if the call reached a human who engaged in conversation, or if it went to voicemail/answering machine.

  A call REACHED A HUMAN and is BILLABLE if:
  - There is clear back-and-forth conversation
  - Human responses and engagement
  - Interactive dialogue, even if brief
  - Person answered and responded to the caller
  - Real-time conversation flow

  A call is VOICEMAIL/NOT BILLABLE if:
  - One-way message left on answering machine
  - Voicemail greeting followed by message
  - No human interaction or response
  - Call went straight to voicemail
  - Busy signal, no answer, or immediate hangup
  - Automated response systems

  Return JSON with:
  - reachedHuman: true/false
  - confidence: integer (0-100)
  - reasoning: brief explanation (1-2 sentences)
  - category: call outcome (human_answered, voicemail, no_answer, busy, failed)
  - billable: true/false
  - interactionQuality: high/medium/low
  `;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Call Duration: ${callDuration} seconds\nAnswered By: ${metadata.answered_by || 'unknown'}\n\nTranscript:\n${transcript}` }
  ];

  try {
    const aiResponse = await callOpenRouterAPI(messages);
    
    return {
      reachedHuman: aiResponse.reachedHuman,
      confidence: aiResponse.confidence,
      reasoning: aiResponse.reasoning,
      category: aiResponse.category || 'unknown',
      billable: aiResponse.reachedHuman && callDuration >= 3,
      interactionQuality: aiResponse.interactionQuality || 'medium',
      processingMethod: 'ai_enhanced_outbound'
    };
  } catch (error) {
    console.error('Error analyzing enhanced outbound call:', error.message);
    return _performOutboundFallbackValidation(transcript, callDuration, metadata);
  }
}

/**
 * Perform rule-based fallback validation for outbound calls
 * @param {string} transcript - Call transcript
 * @param {number} callDuration - Call duration in seconds
 * @param {Object} metadata - Additional call metadata
 * @returns {Object} Fallback validation result
 */
function _performOutboundFallbackValidation(transcript, callDuration, metadata) {
  let reachedHuman = true;
  let confidence = 0.7;
  let reasoning = 'Fallback outbound validation - ';
  let category = 'unknown';

  // AMD detection from metadata
  if (metadata.answered_by) {
    switch (metadata.answered_by) {
      case 'machine_start':
      case 'machine_end_beep':
      case 'machine_end_silence':
        reachedHuman = false;
        confidence = 0.85;
        reasoning += 'Answering machine detected';
        category = 'voicemail';
        break;
      case 'human':
        reachedHuman = true;
        confidence = 0.8;
        reasoning += 'Human answered (AMD detected)';
        category = 'human_answered';
        break;
      case 'fax':
        reachedHuman = false;
        confidence = 0.9;
        reasoning += 'Fax machine detected';
        category = 'fax';
        break;
      case 'no_answer':
        reachedHuman = false;
        confidence = 0.9;
        reasoning += 'No answer';
        category = 'no_answer';
        break;
      case 'busy':
        reachedHuman = false;
        confidence = 0.9;
        reasoning += 'Busy signal';
        category = 'busy';
        break;
    }
  }

  // Duration-based rules
  if (callDuration < 3) {
    reachedHuman = false;
    confidence = 0.9;
    reasoning += ', Call too short';
    category = 'failed_call';
  } else if (callDuration < 10 && reachedHuman) {
    confidence = 0.6;
    reasoning += ', Very brief conversation';
    category = 'brief_human_contact';
  }

  return {
    reachedHuman,
    confidence,
    reasoning,
    category,
    billable: reachedHuman && callDuration >= 3,
    interactionQuality: callDuration > 30 ? 'high' : (callDuration > 10 ? 'medium' : 'low'),
    processingMethod: 'rule_based_fallback'
  };
}

/**
 * Analyze if an outbound call reached a human (vs voicemail)
 */
export async function analyzeOutboundCallType(transcript, callDuration) {
  if (!OPENROUTER_API_KEY) {
    console.warn('OpenRouter API key not configured, marking call as human');
    return {
      reachedHuman: true,
      confidence: 50,
      reasoning: 'API not configured - defaulting to human',
      billable: true
    };
  }

  if (!transcript || transcript.length < 10) {
    return {
      reachedHuman: false,
      confidence: 90,
      reasoning: 'Transcript too short - likely voicemail or no answer',
      billable: false
    };
  }

  const systemPrompt = `
  You are an expert call analyst for outbound sales calls. Analyze this call transcript to determine if the call reached a human who engaged in conversation, or if it went to voicemail/answering machine.

  A call REACHED A HUMAN and is BILLABLE if:
  - There is clear back-and-forth conversation
  - Human responses and engagement
  - Interactive dialogue, even if brief
  - Person answered and responded to the caller

  A call is VOICEMAIL/NOT BILLABLE if:
  - One-way message left on answering machine
  - Voicemail greeting followed by message
  - No human interaction or response
  - Call went straight to voicemail
  - Busy signal, no answer, or immediate hangup

  Return JSON with:
  - reachedHuman: true/false
  - confidence: integer (0-100)
  - reasoning: brief explanation (1-2 sentences)
  `;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Call Duration: ${callDuration} seconds\n\nTranscript:\n${transcript}` }
  ];

  try {
    const aiResponse = await callOpenRouterAPI(messages);
    
    return {
      reachedHuman: aiResponse.reachedHuman,
      confidence: aiResponse.confidence,
      reasoning: aiResponse.reasoning,
      billable: aiResponse.reachedHuman
    };
  } catch (error) {
    console.error('Error analyzing outbound call type:', error.message);
    // Default to human if analysis fails (conservative billing)
    return {
      reachedHuman: true,
      confidence: 50,
      reasoning: 'Analysis failed - defaulting to human',
      billable: true
    };
  }
}

/**
 * Helper function to call OpenRouter API (reusable)
 */
async function callOpenRouterAPI(messages) {
  const body = JSON.stringify({
    model: "anthropic/claude-sonnet-4-5-20250514",
    messages,
    max_tokens: 200,
    temperature: 0.1
  });

  return new Promise((resolve, reject) => {
    const req = https.request(
      OPENROUTER_API_URL,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
          "HTTP-Referer": HTTP_REFERER
        }
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => { data += chunk; });
        res.on("end", () => {
          if (res.statusCode !== 200) {
            return reject(new Error(`OpenRouter API error: ${res.statusCode} - ${data.substring(0, 500)}`));
          }
          try {
            const parsed = JSON.parse(data);
            const content = parsed.choices?.[0]?.message?.content;
            if (!content) throw new Error("No content in OpenRouter response");
            
            // Try to parse the model's JSON output
            const match = content.match(/\{[\s\S]*\}/);
            const json = match ? JSON.parse(match[0]) : JSON.parse(content);
            
            resolve(json);
          } catch (err) {
            reject(new Error("Failed to parse OpenRouter response: " + err.message));
          }
        });
      }
    );
    req.on("error", (err) => reject(err));
    req.write(body);
    req.end();
  });
}

// --- Reporting Implementation ---
export async function getPotentialDealsMetrics(organization_id) {
  try {
    if (!organization_id) {
      throw new Error('organization_id is required for org-scoped metrics');
    }
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // Query potential_deals table - removed 'status' column as it doesn't exist
    const { data, error, count } = await supabase
      .from('potential_deals')
      .select('call_datetime, contacted, interested', { count: 'exact' })
      .eq('organization_id', organization_id); // Filter by org

    if (error) {
      console.error('Error fetching potential deals metrics:', error);
      return { // Return zeros on error
        total_created: 0,
        total_converted: 0,
        conversion_rate: 0,
        added_today: 0
      };
    }

    const total = count || 0;
    let added_today = 0;
    let contacted_count = 0;
    let converted_count = 0;

    if (data) {
      data.forEach(deal => {
        // Count deals added today
        if (deal.call_datetime && new Date(deal.call_datetime) >= new Date(twentyFourHoursAgo)) {
          added_today++;
        }
        // Count contacted deals
        if (deal.contacted) {
          contacted_count++;
        }
        // Count converted deals (contacted and interested)
        if (deal.contacted && deal.interested === true) {
          converted_count++;
        }
      });
    }

    const conversion_rate = contacted_count > 0 ? (converted_count / contacted_count) * 100 : 0;

    return {
      total_created: total,
      total_converted: converted_count,
      conversion_rate: Math.round(conversion_rate * 100) / 100, // Round to 2 decimal places
      added_today: added_today
    };

  } catch (err) {
    console.error('Unexpected error calculating potential deals metrics:', err);
    return { // Return zeros on unexpected error
      total_created: 0,
      total_converted: 0,
      conversion_rate: 0,
      added_today: 0
    };
  }
}
