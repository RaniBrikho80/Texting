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
 * They focus on detecting CUSTOMER-INITIATED interest signals.
 * Campaign-specific analysis can ADD industry-relevant signals to these rules.
 */
const MANDATORY_BASELINE_RULES = `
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

CUSTOMER-INITIATED INTEREST SIGNALS (any of these = potential deal):
- Customer ASKED a question about the product/service/offer (rates, terms, how it works, timeline, cost, process)
- Customer requested more information or a callback
- Customer shared their current situation voluntarily (current provider, current rate, needs, timeline)
- Customer showed curiosity ("Tell me more", "How does that work?", "What would that look like?")
- Customer expressed conditional interest ("Maybe", "I might be interested", "Possibly")
- Customer agreed to next steps (transfer, callback, email info)

NUANCED REJECTION HANDLING:
- If customer initially rejected ("not interested") BUT THEN later asked questions or showed curiosity = POTENTIAL DEAL
- If customer said "no thanks" but continued the conversation with questions = POTENTIAL DEAL
- The key is: Did they show ANY interest at ANY point, even briefly?

=== NOT A POTENTIAL DEAL ===

- Voicemail or answering machine (no human conversation)
- Pure rejection with immediate hangup and zero engagement
- Customer only gave one-word dismissive answers ("no", "nope", "bye") with no questions
- Wrong number / person not available
- Hostile or aggressive refusal

=== CONFIDENCE SCORING ===

- 70-100: Strong signals (customer asked multiple questions, requested callback, agreed to transfer)
- 50-69: Moderate signals (customer asked a question, showed some curiosity, engaged briefly)
- 40-49: Soft signals (customer showed brief interest before rejecting, or hinted at future interest)
- Below 40: Minimal engagement, mostly rejection but some tiny signal present

=== ANALYSIS FRAMEWORK ===

Ask yourself:
1. Was this a real human conversation or a voicemail/machine?
2. Did the CUSTOMER (not the AI) ask any questions or show curiosity?
3. Did the customer engage in any way beyond passive listening or rejection?

If #1 is voicemail → FALSE
If #2 or #3 is YES → TRUE (even with lower confidence)
If only rejection with zero engagement → FALSE
`;

/**
 * Meta-AI System: Generates campaign-specific potential deal detection prompts
 * that ALWAYS include the mandatory baseline rules.
 * 
 * DESIGN PHILOSOPHY:
 * - The mandatory baseline focuses on customer-initiated interest signals
 * - Campaign context ADDS industry-relevant signals and extraction fields
 * - Voicemails and pure rejections are always filtered out
 * - Confidence threshold is 40 (to catch soft signals)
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

YOUR TASK: Analyze the campaign script and generate ADDITIONAL customer interest signals and extraction fields specific to this campaign type. These ADD to the baseline detection rules.

BASELINE RULES (already handled):
- Voicemails/answering machines are automatically rejected
- Pure rejections with zero engagement are rejected
- Customer-initiated questions or interest signals qualify as potential deals
- Initial rejection followed by curiosity still counts as a potential deal

YOUR JOB: Add campaign-specific signals that indicate CUSTOMER INTEREST for this particular industry/offer.

Return a JSON object with:

1. "additionalPositiveSignals": Array of 3-6 campaign-specific phrases/behaviors that indicate the CUSTOMER is interested FOR THIS CAMPAIGN TYPE.
   Examples for mortgage: ["asked about their current rate", "inquired about refinancing options", "asked how much they could save"]
   Examples for solar: ["asked about savings on electric bill", "asked how solar works", "inquired about cost"]
   Examples for insurance: ["asked about coverage options", "asked about rates", "compared to current provider"]

2. "extractionFields": Array of 3-6 relevant data fields to extract based on the campaign type
   Examples for mortgage: ["loan_type", "current_rate", "property_type", "timeline", "loan_amount"]
   Examples for solar: ["roof_type", "monthly_bill", "homeowner_status", "property_size"]
   Examples for insurance: ["current_provider", "coverage_type", "vehicle_info", "current_premium"]

3. "campaignType": Categorize as one of: "mortgage", "solar", "insurance", "home_services", "financial_services", "healthcare", "appointment_setting", "lead_qualification", or "other"

4. "industryContext": Brief 1-2 sentence description of what this campaign is selling/offering

5. "campaignSpecificHotTriggers": Array of 2-3 phrases from the CUSTOMER that indicate VERY HIGH interest specific to this campaign
   Examples for mortgage: ["ready to refinance", "my rate is too high", "want to lower my payment"]
   Examples for solar: ["my electric bill is too high", "interested in going solar", "want to save on energy"]

REMEMBER: Focus on what the CUSTOMER would say or ask to indicate interest, not what the AI agent says.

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
    model: "anthropic/claude-sonnet-4-5-20250514",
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
                "customer asked questions",
                "customer requested callback",
                "customer showed curiosity",
                "customer shared their situation",
                "customer agreed to next steps",
                "customer expressed conditional interest",
                ...(json.additionalPositiveSignals || [])
              ],
              disqualifiers: [
                "voicemail or answering machine",
                "pure rejection with zero engagement",
                "wrong number",
                "immediate hangup with no conversation",
                "explicit DNC request"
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
                "customer asked questions",
                "customer requested callback",
                "customer showed curiosity",
                "customer shared their situation",
                "customer agreed to next steps",
                "customer expressed conditional interest"
              ],
              disqualifiers: [
                "voicemail or answering machine",
                "pure rejection with zero engagement",
                "wrong number",
                "immediate hangup with no conversation",
                "explicit DNC request"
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

  return `You are analyzing a sales call transcript to identify POTENTIAL DEALS. Your job is to detect genuine customer interest signals while filtering out voicemails, answering machines, and pure rejections.

CORE PHILOSOPHY: A potential deal requires the CUSTOMER to show interest - not just passive listening or one-word dismissals.
${MANDATORY_BASELINE_RULES}${campaignSection}`;
}

/**
 * Build a generic prompt when no campaign-specific context is available.
 */
function buildGenericPrompt() {
  return `You are analyzing a sales call transcript to identify POTENTIAL DEALS. Your job is to detect genuine customer interest signals while filtering out voicemails, answering machines, and pure rejections.

CORE PHILOSOPHY: A potential deal requires the CUSTOMER to show interest - not just passive listening or one-word dismissals.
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

Return your analysis as JSON with:
- potentialDeal: boolean (TRUE only if customer showed interest signals as defined above)
- confidence: integer (0-100) - use the scoring guide above
- reasoning: brief explanation (1-2 sentences) explaining WHY this is or isn't a deal
- dealValue: estimated value/priority ("high", "medium", "low")
- urgency: timeframe urgency ("immediate", "short_term", "long_term", "none")
- painPoints: array of pain points EXPLICITLY STATED by the customer (empty array [] if none stated)
- nextSteps: array of next steps ACTUALLY DISCUSSED in the call (empty array [] if none discussed)
- requestedText: true/false - did the customer ask to receive a text message?
- requestedEmail: true/false - did the customer ask to receive an email?
- requestedCallback: true/false - did the customer ask to be called back?
${extractionFields.length > 0 ? `- customFields: object with extracted values for: ${extractionFields.join(', ')}` : ''}
`;

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: `Transcript:\n${transcript}` }
  ];

  const body = JSON.stringify({
    model: "anthropic/claude-sonnet-4-5-20250514",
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
              customFields: json.customFields || {},
              requestedText: json.requestedText || false,
              requestedEmail: json.requestedEmail || false,
              requestedCallback: json.requestedCallback || false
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
