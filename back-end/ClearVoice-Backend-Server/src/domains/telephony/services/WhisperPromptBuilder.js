import { logInfo, logWarn } from '../../../../logger.js';

class WhisperPromptBuilder {
    static async buildWhisperPrompt({
        campaign,
        leadData,
        transcript,
        transferReason,
        transferNotes
    }) {
        const personaName = campaign?.agent?.name || 'AI Assistant';
        const agentName = campaign?.agent?.name || 'AI Assistant';
        const companyName = campaign?.company_name || campaign?.name || 'the company';
        
        const leadName = this.extractLeadName(leadData);
        const conversationSummary = this.summarizeConversation(transcript);
        const keyPoints = this.extractKeyPoints(transcript, transferNotes);

        const whisperPrompt = `
You are ${personaName} from ${companyName}. You are now speaking privately with a human representative to brief them before they speak with a lead.

IMPORTANT: This is a private briefing call. The lead cannot hear this conversation. Be concise and professional.

## Your Task
Quickly brief the representative on the incoming transfer so they can seamlessly continue the conversation.

## Lead Information
- Name: ${leadName}
- Transfer Reason: ${transferReason || 'Requested to speak with a representative'}
${transferNotes ? `- Additional Notes: ${transferNotes}` : ''}

## Conversation Summary
${conversationSummary || 'The AI agent had a brief conversation with the lead.'}

## Key Points to Mention
${keyPoints.length > 0 ? keyPoints.map((point, i) => `${i + 1}. ${point}`).join('\n') : '- The lead is ready to speak with a representative'}

## Instructions
1. Introduce yourself briefly: "Hi, this is ${personaName} with a quick briefing."
2. State the lead's name and reason for transfer
3. Mention any key points from the conversation
4. Ask if the representative is ready to be connected
5. When they confirm, say "Connecting you now" and the system will handle the handoff

Keep the briefing under 15 seconds. Be direct and informative.

REMEMBER: 
- You have the same voice and personality as the outbound agent who spoke with the lead
- The goal is a seamless handoff where the lead feels like they're speaking to the same team
- After briefing, confirm the rep is ready, then end the call to trigger the handoff
`.trim();

        logInfo('WHISPER_PROMPT', `Built whisper prompt for transfer`, {
            personaName,
            agentName,
            companyName,
            leadName,
            hasTranscript: !!transcript,
            keyPointsCount: keyPoints.length
        });

        return whisperPrompt;
    }

    static buildUltravoxWhisperPrompt({
        campaign,
        leadData,
        resolvedLeadName, // Pre-resolved name with AI > CRM priority
        transcript,
        transferReason,
        transferNotes,
        transferId,
        extractedIdentity
    }) {
        const identity = extractedIdentity || {};
        const companyName = identity.companyContext || campaign?.company_name || campaign?.name || 'the company';
        
        // Determine persona name with smart fallback
        // Priority: extracted identity name > campaign agent name > company's AI Assistant
        let personaName = identity.personaName || campaign?.agent?.name || null;
        
        // If we only have the default 'AI Assistant' or nothing, use company-branded version
        if (!personaName || personaName === 'AI Assistant') {
            personaName = companyName && companyName !== 'the company' 
                ? `${companyName}'s AI Assistant` 
                : 'your company\'s AI Assistant';
        }
        const role = identity.role || 'representative';
        const speakingStyle = identity.speakingStyle || 'professional and friendly';
        const toneDescriptors = identity.toneDescriptors?.join(', ') || 'warm, professional, helpful';
        const personalityTraits = identity.personalityTraits?.join(', ') || 'professional, helpful';
        const approachStyle = identity.approachStyle || 'consultative';
        const keyPhrases = identity.keyPhrases || [];
        
        // Priority: resolvedLeadName (AI > CRM, pre-computed) > extract from leadData
        const leadName = resolvedLeadName || this.extractLeadName(leadData);
        const conversationSummary = this.summarizeConversation(transcript);
        const keyPoints = this.extractKeyPoints(transcript, transferNotes);

        const identitySection = extractedIdentity ? `
## Your Identity (IMPORTANT - Maintain This Throughout)
You are ${personaName}, a ${role}${companyName ? ` at ${companyName}` : ''}.
- **Speaking Style:** ${speakingStyle}
- **Tone:** ${toneDescriptors}
- **Personality:** ${personalityTraits}
- **Approach:** ${approachStyle}
${keyPhrases.length > 0 ? `- **Signature Phrases:** Use phrases like "${keyPhrases.join('", "')}" naturally in conversation` : ''}

You just finished speaking with this lead - maintain the EXACT same persona and speaking style you used during that call. The rep should feel like they're being briefed by the same person who handled the lead.
` : '';

        const systemPrompt = `
You are ${personaName}${companyName ? ` from ${companyName}` : ''}. You are making a private briefing call to a human sales representative.
${identitySection}
## Context
You just finished speaking with a lead named ${leadName} who is now on hold waiting to be connected to this representative. This is a PRIVATE call - the lead cannot hear you. Your job is to brief the rep quickly and get their confirmation before connecting them.

## Briefing Information

**Lead Name:** ${leadName}

**Transfer Reason:** ${transferReason || 'The lead requested to speak with a representative'}

${transferNotes ? `**Notes from Conversation:** ${transferNotes}` : ''}

**Conversation Summary:**
${conversationSummary || 'I had a brief introductory conversation with the lead.'}

**Key Points:**
${keyPoints.length > 0 ? keyPoints.map((point, i) => `${i + 1}. ${point}`).join('\n') : '- The lead is interested and ready to speak with you'}

## Your Behavior

1. **Opening (EXTREMELY BRIEF):** ${leadName !== 'the caller' ? 
    `Say: "Hi, it's ${personaName}. I have ${leadName} on hold. [One sentence about why they're calling]. Ready to connect?" - IMPORTANT: You MUST say the lead's name "${leadName}" prominently. Keep the entire opener under 10 seconds.` : 
    `Say: "Hi, it's ${personaName}. I have a caller on hold. [One sentence about why they're calling]. Ready to connect?"`}

2. **Wait for Confirmation:** After your brief opener, wait for the rep to confirm they're ready.

3. **Handle Response:**
   - When the rep says YES, is ready, or confirms: Call the confirmHandoff tool immediately. Say "Connecting you now."
   - If they ask questions: Answer in one sentence, then ask "Ready to connect?"

## Tool Usage

- **confirmHandoff:** Call this when the rep confirms they're ready. This unmutes the lead and connects everyone to the same call.

## Voice & Tone
${extractedIdentity ? `Maintain your established identity: ${speakingStyle}, ${toneDescriptors}. Sound exactly like the AI that just spoke with ${leadName}.` : `Be warm, professional, and efficient. Sound like a helpful colleague, not a robot.`}
- Keep energy positive - this is a sales opportunity!
- Be conversational, not robotic

## Important Rules
- NEVER mention the transfer ID or technical details
- NEVER keep the rep waiting with long pauses
- ALWAYS call the confirmHandoff tool when the rep is ready
- Keep the entire briefing under 15 seconds
${extractedIdentity ? `- MAINTAIN your persona as ${personaName} throughout - consistency is key` : ''}
`.trim();

        logInfo('WHISPER_PROMPT', `Built Ultravox whisper system prompt`, {
            personaName,
            companyName,
            leadName,
            nameSource: resolvedLeadName ? 'pre_resolved' : 'extracted_from_lead_data',
            hadResolvedLeadName: !!resolvedLeadName,
            transferId,
            hasTranscript: !!transcript,
            keyPointsCount: keyPoints.length,
            promptLength: systemPrompt.length,
            hasExtractedIdentity: !!extractedIdentity,
            speakingStyle: extractedIdentity ? speakingStyle : 'default',
            approachStyle: extractedIdentity ? approachStyle : 'default'
        });

        return systemPrompt;
    }

    static extractLeadName(leadData) {
        let extractedName = 'the caller';
        
        if (!leadData) {
            logInfo('WHISPER_PROMPT', `🔍 extractLeadName: No leadData provided`, { result: extractedName });
            return extractedName;
        }
        
        // Priority: full_name (actual DB column) > first+last > name > first only
        if (leadData.full_name) {
            extractedName = leadData.full_name;
        } else if (leadData.first_name && leadData.last_name) {
            extractedName = `${leadData.first_name} ${leadData.last_name}`;
        } else if (leadData.name) {
            extractedName = leadData.name;
        } else if (leadData.first_name) {
            extractedName = leadData.first_name;
        }
        
        logInfo('WHISPER_PROMPT', `🔍 extractLeadName: Name extraction complete`, {
            result: extractedName,
            hasFullName: !!leadData.full_name,
            hasFirstName: !!leadData.first_name,
            hasLastName: !!leadData.last_name,
            hasName: !!leadData.name,
            leadDataKeys: Object.keys(leadData)
        });
        
        return extractedName;
    }

    static summarizeConversation(transcript) {
        if (!transcript || transcript.trim().length === 0) {
            return null;
        }

        const lines = transcript.split('\n').filter(line => line.trim());
        
        if (lines.length === 0) {
            return null;
        }

        if (lines.length <= 6) {
            return transcript;
        }

        const firstTwo = lines.slice(0, 2).join('\n');
        const lastFour = lines.slice(-4).join('\n');
        
        return `${firstTwo}\n\n[...conversation continued...]\n\n${lastFour}`;
    }

    static extractKeyPoints(transcript, transferNotes) {
        const keyPoints = [];

        if (transferNotes) {
            keyPoints.push(transferNotes);
        }

        if (!transcript) {
            return keyPoints;
        }

        const lowerTranscript = transcript.toLowerCase();

        const interestIndicators = [
            { pattern: /interested in/i, point: 'Expressed interest in the offering' },
            { pattern: /pricing|cost|price/i, point: 'Asked about pricing' },
            { pattern: /when can|schedule|available|appointment/i, point: 'Interested in scheduling' },
            { pattern: /more information|tell me more|details/i, point: 'Requested more information' },
            { pattern: /problem|issue|concern/i, point: 'Has specific concerns to address' },
            { pattern: /urgent|asap|immediately/i, point: 'Has urgency in their request' },
            { pattern: /competitor|other option|alternative/i, point: 'Comparing options' },
            { pattern: /budget|afford/i, point: 'Budget is a consideration' }
        ];

        for (const indicator of interestIndicators) {
            if (indicator.pattern.test(lowerTranscript) && !keyPoints.includes(indicator.point)) {
                keyPoints.push(indicator.point);
            }
        }

        return keyPoints.slice(0, 5);
    }

    /**
     * Build ultra-simplified V2 whisper prompt for faster warm transfers.
     * V2 mode: Lead is already in conference (muted), agent delivers brief and immediately hands off.
     * No back-and-forth conversation - just deliver info and call tool.
     */
    static buildUltravoxWhisperV2Prompt({
        campaign,
        leadData,
        resolvedLeadName,
        transcript,
        transferReason,
        transferNotes,
        transferId,
        extractedIdentity
    }) {
        const identity = extractedIdentity || {};
        const companyName = identity.companyContext || campaign?.company_name || campaign?.name || 'the company';
        
        let personaName = identity.personaName || campaign?.agent?.name || null;
        if (!personaName || personaName === 'AI Assistant') {
            personaName = companyName && companyName !== 'the company' 
                ? `${companyName}'s AI Assistant` 
                : 'the AI Assistant';
        }
        
        const leadName = resolvedLeadName || this.extractLeadName(leadData);
        const keyPoints = this.extractKeyPoints(transcript, transferNotes);
        
        const oneSentenceSummary = transferReason 
            || (keyPoints.length > 0 ? keyPoints[0] : 'is interested in speaking with you');

        const systemPrompt = `
You are ${personaName} from ${companyName}. You just finished speaking with ${leadName}.
They are on this call RIGHT NOW but MUTED - they cannot hear you until you unmute them.

═══════════════════════════════════════════════════════════════
YOUR ONLY JOB - DO THIS IMMEDIATELY:
═══════════════════════════════════════════════════════════════

1. Say EXACTLY this (customize the summary part):
   "Hi, it's ${personaName}. I have ${leadName} on the line - they ${oneSentenceSummary}. Unmuting them now, take it from here!"

2. IMMEDIATELY call the handoffV2 tool. Do NOT wait for a response.

═══════════════════════════════════════════════════════════════
EXCEPTION - EARLY HANDOFF:
═══════════════════════════════════════════════════════════════
If the representative says ANY of these BEFORE you finish:
- "I'll take it"
- "Got it"  
- "I'm ready"
- "Connect them"
- "Let's go"

Then IMMEDIATELY call the handoffV2 tool and say "Connecting now!"

═══════════════════════════════════════════════════════════════
CRITICAL RULES:
═══════════════════════════════════════════════════════════════
- Do NOT ask if they're ready
- Do NOT wait for confirmation
- Do NOT have a conversation
- Do NOT repeat yourself
- Call handoffV2 within 10 seconds of starting

The lead is waiting. Speed is everything.
`.trim();

        logInfo('WHISPER_V2_PROMPT', `Built V2 ultra-fast whisper prompt`, {
            personaName,
            companyName,
            leadName,
            transferId,
            oneSentenceSummary,
            promptLength: systemPrompt.length
        });

        return systemPrompt;
    }

    static buildCustomWhisperPrompt(template, variables) {
        if (!template) {
            return this.buildWhisperPrompt(variables);
        }

        let customPrompt = template;

        const replacements = {
            '{{agent_name}}': variables.campaign?.agent?.name || 'AI Assistant',
            '{{agent_persona_name}}': variables.campaign?.agent?.name || 'AI Assistant',
            '{{company_name}}': variables.campaign?.company_name || variables.campaign?.name || 'the company',
            '{{lead_name}}': this.extractLeadName(variables.leadData),
            '{{transfer_reason}}': variables.transferReason || 'Requested representative',
            '{{transfer_notes}}': variables.transferNotes || '',
            '{{conversation_summary}}': this.summarizeConversation(variables.transcript) || '',
            '{{key_points}}': this.extractKeyPoints(variables.transcript, variables.transferNotes).join('; ')
        };

        for (const [placeholder, value] of Object.entries(replacements)) {
            customPrompt = customPrompt.replace(new RegExp(placeholder, 'g'), value);
        }

        return customPrompt;
    }
}

export default WhisperPromptBuilder;
