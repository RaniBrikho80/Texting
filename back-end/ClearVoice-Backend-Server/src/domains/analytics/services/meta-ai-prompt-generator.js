import dotenv from "dotenv";
import https from "https";

dotenv.config();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const HTTP_REFERER = "https://clearaivoice.com";

/**
 * UNIVERSAL DEAL DETECTION PROMPT
 * 
 * This is a generic, inclusive prompt that works across ALL campaigns.
 * It focuses on universal buying signals and engagement patterns rather than
 * campaign-specific criteria.
 * 
 * Philosophy: "If there's ANY chance this could become a deal, flag it."
 */
const UNIVERSAL_DEAL_DETECTION_PROMPT = `You are analyzing a sales call transcript to identify POTENTIAL DEALS. Your job is to be INCLUSIVE and catch anything that could possibly become a business opportunity.

CORE PHILOSOPHY: Better to flag a potential deal and be wrong than to miss a real opportunity.

=== AUTOMATIC POTENTIAL DEAL - FLAG IMMEDIATELY ===

These signals should ALWAYS result in potentialDeal: true regardless of anything else:

1. CALLBACK REQUESTS (ANY form):
   - "Call me back" / "Try again later" / "I'm busy right now"
   - "Can you call tomorrow?" / "Call me next week"
   - "Not a good time" (implies they'd be open at a better time)
   - "I'm driving" / "I'm at work" / "I'm in a meeting"
   - Any mention of calling at a different time

2. FOLLOW-UP INTEREST:
   - "Send me information" / "Email me details"
   - "Let me think about it" (shows consideration)
   - "I need to talk to my spouse/partner"
   - "I'll call you back"
   - Any request for more information

3. ENGAGEMENT SIGNALS:
   - Asked questions about the product/service
   - Shared personal situation or needs
   - Mentioned timeline or timeframe
   - Discussed pricing or costs
   - Mentioned competitors or alternatives
   - Back-and-forth conversation (not just one-word answers)

4. INTEREST INDICATORS:
   - "Tell me more" / "How does that work?"
   - "What are the rates?" / "How much does it cost?"
   - "That sounds interesting" / "That could help"
   - Any positive or curious response
   - Agreed to be transferred or connected

5. SOFT INTEREST:
   - Didn't hang up immediately
   - Listened to the pitch
   - Gave thoughtful responses
   - Mentioned current situation or pain points

=== NOT A DEAL - CLEAR DISQUALIFIERS ===

Only mark as NOT a deal if there are EXPLICIT, UNAMBIGUOUS rejections:

- "Take me off your list" / "Don't call again"
- "I'm not interested and never will be"
- "Wrong number" / "This person doesn't live here"
- Immediately hung up without any conversation
- Explicit request to be removed from calling

=== CONFIDENCE SCORING ===

- 70-100: Strong signals (callback requested, questions asked, agreed to transfer)
- 50-69: Moderate signals (engagement, didn't reject, showed curiosity)
- 40-49: Soft signals (listened, gave responses, didn't hang up)
- Below 40: Only if truly no engagement at all

=== IMPORTANT RULES ===

1. When in doubt, mark as potential deal with lower confidence
2. A short call is NOT automatically disqualified - callbacks are often short
3. "I'm busy" = potential deal (callback opportunity)
4. "Not right now" = potential deal (timing issue, not rejection)
5. Any engagement beyond "not interested, goodbye" = potential deal
6. Back-and-forth conversation = strong engagement signal`;

/**
 * Meta-AI System: Generates an optimized potential deal detection prompt.
 * 
 * NEW APPROACH: Instead of creating campaign-specific restrictive prompts,
 * we generate a UNIVERSAL prompt that works across all campaigns and catches
 * any potential opportunity.
 * 
 * The campaign context is used only to extract relevant fields, not to
 * create restrictive detection criteria.
 * 
 * @param {string} campaignScript - The full AI agent prompt/script for the campaign
 * @param {Object} campaignMetadata - Additional campaign context (name, industry, goals)
 * @returns {Promise<{dealDetectionPrompt: string, confidenceThreshold: number, keyIndicators: string[]}>}
 */
export async function generateCampaignSpecificDealPrompt(campaignScript, campaignMetadata = {}) {
  if (!OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY not set in environment");
  }

  if (!campaignScript || typeof campaignScript !== "string" || campaignScript.length < 100) {
    throw new Error("Campaign script must be at least 100 characters");
  }

  const metaAISystemPrompt = `You are a Meta-AI assistant that helps configure deal detection for sales campaigns.

Your task is SIMPLE: Look at the campaign script and identify what custom data fields could be extracted from conversations. The actual deal detection logic is already handled by a universal prompt - you just need to identify extraction opportunities.

DO NOT create restrictive deal detection criteria. The universal prompt handles that.

ONLY return a JSON object with:
1. extractionFields: Array of 3-6 relevant data fields to extract based on the campaign type
   Examples for mortgage: ["loan_type", "current_rate", "property_type", "timeline"]
   Examples for solar: ["roof_type", "monthly_bill", "homeowner_status"]
   Examples for insurance: ["current_provider", "coverage_needs", "vehicle_info"]

2. campaignType: Categorize as "appointment_setting", "direct_sale", "lead_qualification", "event_invitation", or "other"

3. industryContext: A brief 1-2 sentence description of the industry/service for context

That's it. Keep it simple. The deal detection is handled separately.

Return ONLY valid JSON, no markdown or extra text.`;

  const campaignContext = `
Campaign Name: ${campaignMetadata.name || 'Unknown'}
Campaign Description: ${campaignMetadata.description || 'Not provided'}
Industry/Type: ${campaignMetadata.industry || 'General'}

CAMPAIGN AI AGENT SCRIPT:
${campaignScript}
`;

  const messages = [
    { role: "system", content: metaAISystemPrompt },
    { role: "user", content: campaignContext }
  ];

  const body = JSON.stringify({
    model: "openai/gpt-4o-mini",
    messages,
    max_tokens: 500,
    temperature: 0.3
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
              dealDetectionPrompt: UNIVERSAL_DEAL_DETECTION_PROMPT,
              confidenceThreshold: 40,
              keyIndicators: [
                "callback requested",
                "questions asked",
                "engagement shown",
                "information requested",
                "timeline mentioned",
                "transfer accepted",
                "back-and-forth conversation",
                "soft interest expressed"
              ],
              disqualifiers: [
                "explicit DNC request",
                "wrong number",
                "immediate hangup with no conversation"
              ],
              campaignType: json.campaignType || 'other',
              extractionFields: json.extractionFields || [],
              industryContext: json.industryContext || ''
            });
          } catch (err) {
            console.error("[Meta-AI] Failed to parse extraction fields, using defaults:", err.message);
            resolve({
              dealDetectionPrompt: UNIVERSAL_DEAL_DETECTION_PROMPT,
              confidenceThreshold: 40,
              keyIndicators: [
                "callback requested",
                "questions asked",
                "engagement shown",
                "information requested",
                "timeline mentioned",
                "transfer accepted",
                "back-and-forth conversation",
                "soft interest expressed"
              ],
              disqualifiers: [
                "explicit DNC request",
                "wrong number",
                "immediate hangup with no conversation"
              ],
              campaignType: 'other',
              extractionFields: []
            });
          }
        });
      }
    );
    req.on("error", (err) => reject(err));
    req.write(body);
    req.end();
  });
}

/**
 * Use the universal prompt to analyze a transcript for potential deals.
 * 
 * The customPrompt parameter is now ignored - we always use the universal prompt
 * to ensure consistent, inclusive deal detection across all campaigns.
 * 
 * @param {string} transcript - The call transcript to analyze
 * @param {string} customPrompt - IGNORED - kept for API compatibility
 * @param {number} confidenceThreshold - Minimum confidence to mark as potential deal (default: 40)
 * @param {string[]} extractionFields - Custom fields to extract from conversation
 * @returns {Promise<Object>} Analysis result with potential deal determination
 */
export async function analyzeTranscriptWithCustomPrompt(transcript, customPrompt, confidenceThreshold = 40, extractionFields = []) {
  if (!OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY not set in environment");
  }

  if (!transcript || transcript.length < 20) {
    throw new Error("Transcript too short for analysis");
  }

  const systemPrompt = `${UNIVERSAL_DEAL_DETECTION_PROMPT}

CRITICAL RULES FOR PAIN POINTS AND NEXT STEPS:
- painPoints: ONLY include pain points the customer EXPLICITLY STATED in the conversation. Do NOT infer or assume pain points based on campaign type. If the customer did not explicitly mention a problem, pain, or need, return an EMPTY ARRAY [].
- nextSteps: ONLY include next steps that were discussed or agreed upon IN THE CONVERSATION. Do NOT invent generic follow-up actions. If no specific next steps were discussed, return an EMPTY ARRAY [].

Return your analysis as JSON with:
- potentialDeal: boolean (remember: when in doubt, mark TRUE)
- confidence: integer (0-100) - use the scoring guide above
- reasoning: brief explanation (1-2 sentences) explaining WHY this is or isn't a deal
- dealValue: estimated value/priority ("high", "medium", "low")
- urgency: timeframe urgency ("immediate", "short_term", "long_term", "none")
- painPoints: array of pain points EXPLICITLY STATED by the customer (empty array [] if none stated)
- nextSteps: array of next steps ACTUALLY DISCUSSED in the call (empty array [] if none discussed)
${extractionFields.length > 0 ? `- customFields: object with extracted values for: ${extractionFields.join(', ')}` : ''}
`;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Transcript:\n${transcript}` }
  ];

  const body = JSON.stringify({
    model: "openai/gpt-4o-mini",
    messages,
    max_tokens: 500,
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

            if (typeof json.potentialDeal !== "boolean" || typeof json.confidence !== "number") {
              throw new Error("Response missing required fields");
            }

            resolve({
              potentialDeal: json.potentialDeal,
              confidence: json.confidence,
              reasoning: json.reasoning || "",
              dealValue: json.dealValue || "medium",
              urgency: json.urgency || "none",
              painPoints: json.painPoints || [],
              nextSteps: json.nextSteps || [],
              customFields: json.customFields || {}
            });
          } catch (err) {
            reject(new Error("Failed to parse analysis response: " + err.message));
          }
        });
      }
    );
    req.on("error", (err) => reject(err));
    req.write(body);
    req.end();
  });
}

/**
 * Get the universal deal detection prompt directly.
 * Use this when you need the prompt without going through the Meta-AI generation.
 * 
 * @returns {string} The universal deal detection prompt
 */
export function getUniversalDealDetectionPrompt() {
  return UNIVERSAL_DEAL_DETECTION_PROMPT;
}

/**
 * Get default configuration for deal detection.
 * Use this for campaigns that don't have custom prompts.
 * 
 * @returns {Object} Default deal detection configuration
 */
export function getDefaultDealDetectionConfig() {
  return {
    dealDetectionPrompt: UNIVERSAL_DEAL_DETECTION_PROMPT,
    confidenceThreshold: 40,
    keyIndicators: [
      "callback requested",
      "questions asked",
      "engagement shown",
      "information requested",
      "timeline mentioned",
      "transfer accepted",
      "back-and-forth conversation",
      "soft interest expressed"
    ],
    disqualifiers: [
      "explicit DNC request",
      "wrong number",
      "immediate hangup with no conversation"
    ]
  };
}
