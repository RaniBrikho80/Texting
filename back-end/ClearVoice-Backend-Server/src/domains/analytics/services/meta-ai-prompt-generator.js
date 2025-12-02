import dotenv from "dotenv";
import https from "https";

dotenv.config();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const HTTP_REFERER = "https://clearaivoice.com";

/**
 * Meta-AI System: Analyzes a campaign AI agent script and generates an optimized
 * potential deal detection prompt specifically tailored to that campaign's objectives.
 * 
 * This ensures maximum deal capture by creating campaign-specific analysis criteria
 * that align with the campaign's goals, target audience, and conversation patterns.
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

  const metaAISystemPrompt = `
You are a Meta-AI Prompt Engineering Expert specializing in sales conversation analysis. Your job is to analyze an outbound campaign AI agent's script and generate an OPTIMAL potential deal detection prompt that will be used by another AI to analyze call transcripts.

Your goal: Create a highly specific, campaign-tailored prompt that balances deal identification with precision, based on genuine engagement and context.

ANALYSIS PROCESS:
1. Identify the campaign's PRIMARY OBJECTIVE (what defines success for this campaign)
2. Extract KEY SUCCESS INDICATORS from the script (what words, phrases, or patterns indicate interest)
3. Determine DISQUALIFICATION SIGNALS (what indicates this is NOT a potential deal)
4. Define contextual engagement patterns that indicate genuine prospect interest

OUTPUT REQUIREMENTS:
Return a JSON object with:
- dealDetectionPrompt: A complete, ready-to-use system prompt for transcript analysis (500-800 words)
- confidenceThreshold: Recommended threshold (0-100) for marking as potential deal - DEFAULT to 50 for balanced detection
- keyIndicators: Array of 5-8 specific phrases/patterns that indicate a strong lead
- disqualifiers: Array of 3-5 patterns that indicate NOT a deal
- campaignType: Categorize as "appointment_setting", "direct_sale", "lead_qualification", "event_invitation", or "other"
- extractionFields: Array of custom fields to extract (e.g., ["desired_loan_amount", "timeline", "current_mortgage_rate"])

PROMPT ENGINEERING BEST PRACTICES:
- Be SPECIFIC to this campaign's language and objectives
- Include examples of what constitutes interest for THIS campaign
- Focus on GENUINE ENGAGEMENT and CONVERSATION QUALITY rather than arbitrary metrics
- Do NOT include rigid requirements like conversation ratios, minimum yes counts, or mechanical checklists
- Evaluate based on CONTEXT and INTENT, not conversation mechanics
- Account for both explicit interest ("Yes, I'm interested") and implicit signals ("Tell me more", asking questions)
- Consider industry-specific terminology and conversation patterns
- Balance sensitivity (catching all deals) with precision (avoiding false positives)
- Set confidence threshold to 50 by default - only adjust higher for complex, high-value sales cycles
`;

  const campaignContext = `
Campaign Name: ${campaignMetadata.name || 'Unknown'}
Campaign Description: ${campaignMetadata.description || 'Not provided'}
Industry/Type: ${campaignMetadata.industry || 'General'}
Target Audience: ${campaignMetadata.targetAudience || 'General'}

CAMPAIGN AI AGENT SCRIPT:
${campaignScript}
`;

  const messages = [
    { role: "system", content: metaAISystemPrompt },
    { role: "user", content: campaignContext }
  ];

  const body = JSON.stringify({
    model: "openai/gpt-4o",
    messages,
    max_tokens: 1500,
    temperature: 0.4 // Balanced temperature for nuanced yet consistent prompts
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

            // Parse the JSON response from the AI
            const match = content.match(/\{[\s\S]*\}/);
            const json = match ? JSON.parse(match[0]) : JSON.parse(content);

            // Validate required fields
            if (!json.dealDetectionPrompt || !json.confidenceThreshold) {
              throw new Error("Meta-AI response missing required fields");
            }

            resolve({
              dealDetectionPrompt: json.dealDetectionPrompt,
              confidenceThreshold: json.confidenceThreshold,
              keyIndicators: json.keyIndicators || [],
              disqualifiers: json.disqualifiers || [],
              campaignType: json.campaignType || 'other',
              extractionFields: json.extractionFields || []
            });
          } catch (err) {
            reject(new Error("Failed to parse Meta-AI response: " + err.message));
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
 * Use a campaign-specific prompt to analyze a transcript for potential deals
 * 
 * @param {string} transcript - The call transcript to analyze
 * @param {string} customPrompt - The campaign-specific deal detection prompt
 * @param {number} confidenceThreshold - Minimum confidence to mark as potential deal
 * @param {string[]} extractionFields - Custom fields to extract from conversation
 * @returns {Promise<Object>} Analysis result with potential deal determination
 */
export async function analyzeTranscriptWithCustomPrompt(transcript, customPrompt, confidenceThreshold = 50, extractionFields = []) {
  if (!OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY not set in environment");
  }

  if (!transcript || transcript.length < 20) {
    throw new Error("Transcript too short for analysis");
  }

  const systemPrompt = `${customPrompt}

CRITICAL RULES FOR PAIN POINTS AND NEXT STEPS:
- painPoints: ONLY include pain points the customer EXPLICITLY STATED in the conversation. Do NOT infer or assume pain points based on campaign type. If the customer did not explicitly mention a problem, pain, or need, return an EMPTY ARRAY [].
- nextSteps: ONLY include next steps that were discussed or agreed upon IN THE CONVERSATION. Do NOT invent generic follow-up actions. If no specific next steps were discussed, return an EMPTY ARRAY [].

Return your analysis as JSON with:
- potentialDeal: boolean
- confidence: integer (0-100)
- reasoning: brief explanation (1-2 sentences)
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
    max_tokens: 400,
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
