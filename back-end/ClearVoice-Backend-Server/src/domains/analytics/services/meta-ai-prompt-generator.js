import dotenv from "dotenv";
import https from "https";

dotenv.config();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const HTTP_REFERER = "https://clearaivoice.com";

/**
 * MANDATORY BASELINE RULES
 * 
 * These rules are ALWAYS included in every campaign-specific prompt.
 * They ensure we never miss callbacks, engagement, or follow-up opportunities.
 * Campaign-specific analysis can ONLY ADD to these rules, never restrict them.
 */
const MANDATORY_BASELINE_RULES = `
=== MANDATORY BASELINE RULES (CANNOT BE OVERRIDDEN) ===

These signals ALWAYS result in potentialDeal: true, regardless of campaign type or context:

1. CALLBACK REQUESTS (ANY form):
   - "Call me back" / "Try again later" / "I'm busy right now"
   - "Can you call tomorrow?" / "Call me next week"
   - "Not a good time" (implies they'd be open at a better time)
   - "I'm driving" / "I'm at work" / "I'm in a meeting"
   - Any mention of calling at a different time = POTENTIAL DEAL

2. FOLLOW-UP INTEREST:
   - "Send me information" / "Email me details"
   - "Let me think about it" (shows consideration)
   - "I need to talk to my spouse/partner/accountant"
   - "I'll call you back"
   - Any request for more information = POTENTIAL DEAL

3. ENGAGEMENT SIGNALS:
   - Asked questions about the product/service
   - Shared personal situation or needs
   - Back-and-forth conversation (not just one-word answers)
   - Mentioned timeline or timeframe
   - Discussed pricing, costs, or rates = POTENTIAL DEAL

4. SOFT INTEREST:
   - Listened to the pitch without hanging up
   - Gave thoughtful responses
   - Any positive or curious response
   - "Tell me more" / "How does that work?"
   - Agreed to be transferred or connected = POTENTIAL DEAL

=== ONLY DISQUALIFY FOR THESE EXPLICIT REJECTIONS ===

ONLY mark as NOT a deal if there is an EXPLICIT, UNAMBIGUOUS rejection:
- "Take me off your list" / "Don't call again" / "Stop calling"
- "Wrong number" / "This person doesn't live here"
- Immediately hung up without ANY conversation
- Explicit DNC request

=== CONFIDENCE SCORING ===

- 70-100: Strong signals (callback requested, questions asked, agreed to transfer)
- 50-69: Moderate signals (engagement, didn't reject, showed curiosity)
- 40-49: Soft signals (listened, gave responses, didn't hang up immediately)
- Below 40: Only if truly NO engagement at all

=== CRITICAL PHILOSOPHY ===

"If there's ANY chance this could become a deal, flag it."
- When in doubt, mark as potential deal with lower confidence
- A short call is NOT automatically disqualified - callbacks are often short
- "I'm busy" = POTENTIAL DEAL (callback opportunity)
- "Not right now" = POTENTIAL DEAL (timing issue, not rejection)
- Any engagement beyond "not interested, goodbye" = POTENTIAL DEAL
`;

/**
 * Meta-AI System: Generates campaign-specific potential deal detection prompts
 * that ALWAYS include the mandatory baseline rules.
 * 
 * DESIGN PHILOSOPHY:
 * - The mandatory baseline ensures we never miss callbacks, engagement, or follow-ups
 * - Campaign context ADDS relevant signals and extraction fields
 * - Campaign context NEVER restricts or overrides the baseline rules
 * - Confidence threshold is always 40-45 (inclusive)
 * 
 * @param {string} campaignScript - The full AI agent prompt/script for the campaign
 * @param {Object} campaignMetadata - Additional campaign context (name, industry, goals)
 * @returns {Promise<{dealDetectionPrompt: string, confidenceThreshold: number, keyIndicators: string[], disqualifiers: string[], extractionFields: string[]}>}
 */
export async function generateCampaignSpecificDealPrompt(campaignScript, campaignMetadata = {}) {
  if (!OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY not set in environment");
  }

  if (!campaignScript || typeof campaignScript !== "string" || campaignScript.length < 100) {
    throw new Error("Campaign script must be at least 100 characters");
  }

  const metaAISystemPrompt = `You are a Meta-AI assistant that configures deal detection for sales campaigns.

YOUR TASK: Analyze the campaign script and generate ADDITIONAL positive deal signals and extraction fields specific to this campaign type. You are ADDING to the mandatory baseline rules, NOT replacing them.

CRITICAL RULES:
1. You CANNOT create restrictive criteria - only ADD positive signals
2. The mandatory baseline (callbacks, engagement, follow-up) CANNOT be overridden
3. Campaign-specific signals should make detection MORE inclusive, not less
4. Confidence threshold should be 40-45 (very inclusive)

Return a JSON object with:

1. "additionalPositiveSignals": Array of 3-6 campaign-specific phrases/behaviors that indicate interest FOR THIS CAMPAIGN TYPE. These ADD to the baseline.
   Examples for mortgage: ["mentioned current rate", "asked about refinancing", "discussed home value", "mentioned loan timeline"]
   Examples for solar: ["mentioned electric bill", "asked about savings", "discussed roof condition"]
   Examples for insurance: ["asked about coverage", "mentioned current provider", "discussed rates"]

2. "extractionFields": Array of 3-6 relevant data fields to extract based on the campaign type
   Examples for mortgage: ["loan_type", "current_rate", "property_type", "timeline", "loan_amount"]
   Examples for solar: ["roof_type", "monthly_bill", "homeowner_status", "property_size"]
   Examples for insurance: ["current_provider", "coverage_type", "vehicle_info", "current_premium"]

3. "campaignType": Categorize as one of: "mortgage", "solar", "insurance", "home_services", "financial_services", "healthcare", "appointment_setting", "lead_qualification", or "other"

4. "industryContext": Brief 1-2 sentence description of what this campaign is selling/offering

5. "campaignSpecificHotTriggers": Array of 2-3 phrases that indicate VERY HIGH interest specific to this campaign
   Examples for mortgage: ["ready to refinance", "current rate is too high", "want to lower payment"]
   Examples for solar: ["electric bill is too high", "interested in going solar", "want to save on energy"]

REMEMBER: You are ONLY adding positive signals. The mandatory baseline rules handle all the universal deal detection. Your job is to add campaign-specific context that makes us MORE likely to catch deals, not less.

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
    max_tokens: 800,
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

            const campaignSpecificPrompt = buildCampaignSpecificPrompt(json, campaignMetadata);

            resolve({
              dealDetectionPrompt: campaignSpecificPrompt,
              confidenceThreshold: 40,
              keyIndicators: [
                "callback requested",
                "questions asked",
                "engagement shown",
                "information requested",
                "timeline mentioned",
                "transfer accepted",
                "back-and-forth conversation",
                "soft interest expressed",
                ...(json.additionalPositiveSignals || [])
              ],
              disqualifiers: [
                "explicit DNC request",
                "wrong number",
                "immediate hangup with no conversation"
              ],
              campaignType: json.campaignType || 'other',
              extractionFields: json.extractionFields || [],
              industryContext: json.industryContext || '',
              campaignSpecificHotTriggers: json.campaignSpecificHotTriggers || []
            });
          } catch (err) {
            console.error("[Meta-AI] Failed to parse Meta-AI response, using generic prompt:", err.message);
            resolve({
              dealDetectionPrompt: buildGenericPrompt(),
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
 * Build a campaign-specific prompt that combines mandatory baseline rules
 * with campaign-specific additions.
 */
function buildCampaignSpecificPrompt(metaAIResponse, campaignMetadata) {
  const additionalSignals = metaAIResponse.additionalPositiveSignals || [];
  const hotTriggers = metaAIResponse.campaignSpecificHotTriggers || [];
  const industryContext = metaAIResponse.industryContext || '';
  const campaignType = metaAIResponse.campaignType || 'general';

  let campaignSection = '';
  
  if (industryContext || additionalSignals.length > 0 || hotTriggers.length > 0) {
    campaignSection = `

=== CAMPAIGN-SPECIFIC CONTEXT (${campaignType.toUpperCase()}) ===

${industryContext ? `Industry: ${industryContext}` : ''}
${campaignMetadata.name ? `Campaign: ${campaignMetadata.name}` : ''}

${additionalSignals.length > 0 ? `
ADDITIONAL POSITIVE SIGNALS for this campaign (ADDS to mandatory baseline):
${additionalSignals.map(s => `- ${s}`).join('\n')}
` : ''}

${hotTriggers.length > 0 ? `
HIGH-VALUE TRIGGERS (boost confidence if detected):
${hotTriggers.map(t => `- "${t}" = HIGH confidence potential deal`).join('\n')}
` : ''}

Remember: These campaign-specific signals ADD to the mandatory baseline. They do NOT replace or restrict the baseline rules.
`;
  }

  return `You are analyzing a sales call transcript to identify POTENTIAL DEALS. Your job is to be INCLUSIVE and catch anything that could possibly become a business opportunity.

CORE PHILOSOPHY: Better to flag a potential deal and be wrong than to miss a real opportunity.
${MANDATORY_BASELINE_RULES}${campaignSection}`;
}

/**
 * Build a generic inclusive prompt when no campaign-specific context is available.
 */
function buildGenericPrompt() {
  return `You are analyzing a sales call transcript to identify POTENTIAL DEALS. Your job is to be INCLUSIVE and catch anything that could possibly become a business opportunity.

CORE PHILOSOPHY: Better to flag a potential deal and be wrong than to miss a real opportunity.
${MANDATORY_BASELINE_RULES}`;
}

/**
 * Analyze a transcript using the provided campaign-specific prompt.
 * 
 * @param {string} transcript - The call transcript to analyze
 * @param {string} customPrompt - The campaign-specific deal detection prompt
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

  const promptToUse = customPrompt && customPrompt.length > 100 ? customPrompt : buildGenericPrompt();

  const systemPrompt = `${promptToUse}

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
 * Get the mandatory baseline rules directly.
 * Use this when you need the baseline without campaign-specific additions.
 * 
 * @returns {string} The mandatory baseline rules
 */
export function getMandatoryBaselineRules() {
  return MANDATORY_BASELINE_RULES;
}

/**
 * Get the generic inclusive prompt.
 * Use this for campaigns that don't have custom prompts.
 * 
 * @returns {string} The generic deal detection prompt
 */
export function getGenericDealDetectionPrompt() {
  return buildGenericPrompt();
}

/**
 * Get default configuration for deal detection.
 * Use this for campaigns that don't have custom prompts.
 * 
 * @returns {Object} Default deal detection configuration
 */
export function getDefaultDealDetectionConfig() {
  return {
    dealDetectionPrompt: buildGenericPrompt(),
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
