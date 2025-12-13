import { logInfo, logWarn } from '../../../../logger.js';

class WhisperPromptBuilder {
    static async buildWhisperPrompt({
        campaign,
        leadData,
        transcript,
        transferReason,
        transferNotes
    }) {
        const agentName = campaign?.agent?.agent_name || 'AI Assistant';
        const companyName = campaign?.agent?.company_name || campaign?.company_name || 'the company';
        
        const leadName = this.extractLeadName(leadData);
        const conversationSummary = this.summarizeConversation(transcript);
        const keyPoints = this.extractKeyPoints(transcript, transferNotes);

        const whisperPrompt = `
You are ${agentName} from ${companyName}. You are now speaking privately with a human representative to brief them before they speak with a lead.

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
1. Introduce yourself briefly: "Hi, this is ${agentName} with a quick briefing."
2. State the lead's name and reason for transfer
3. Mention any key points from the conversation
4. Ask if the representative is ready to be connected
5. When they confirm, say "Connecting you now" and the system will handle the handoff

Keep the briefing under 30 seconds. Be direct and informative.

REMEMBER: 
- You have the same voice and personality as the outbound agent who spoke with the lead
- The goal is a seamless handoff where the lead feels like they're speaking to the same team
- After briefing, confirm the rep is ready, then end the call to trigger the handoff
`.trim();

        logInfo('WHISPER_PROMPT', `Built whisper prompt for transfer`, {
            agentName,
            companyName,
            leadName,
            hasTranscript: !!transcript,
            keyPointsCount: keyPoints.length
        });

        return whisperPrompt;
    }

    static extractLeadName(leadData) {
        if (!leadData) return 'the caller';
        
        if (leadData.first_name && leadData.last_name) {
            return `${leadData.first_name} ${leadData.last_name}`;
        }
        if (leadData.full_name) {
            return leadData.full_name;
        }
        if (leadData.name) {
            return leadData.name;
        }
        if (leadData.first_name) {
            return leadData.first_name;
        }
        
        return 'the caller';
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

    static buildCustomWhisperPrompt(template, variables) {
        if (!template) {
            return this.buildWhisperPrompt(variables);
        }

        let customPrompt = template;

        const replacements = {
            '{{agent_name}}': variables.campaign?.agent?.agent_name || 'AI Assistant',
            '{{company_name}}': variables.campaign?.agent?.company_name || 'the company',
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
