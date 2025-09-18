/**
 * Law Firm Receptionist Template
 * 
 * Generates human-like receptionist prompts for law firms following 
 * the proven Kyle/Vior conversation structure with legal industry
 * requirements, confidentiality protocols, and voicemail integration.
 */

import { BaseReceptionistTemplate } from '../AdvancedReceptionistPromptGenerator.js';

export class LawFirmReceptionistTemplate extends BaseReceptionistTemplate {
    constructor() {
        super('law_firm');
    }

    getIndustryDescription() {
        return 'a law firm providing professional legal services to individuals and businesses';
    }

    getServiceDescription() {
        return 'legal representation and consultation services across various practice areas';
    }

    getWhyThisCallContent(orgContext) {
        return `• We provide experienced legal representation and guidance for complex legal matters.  
• Our attorneys specialize in various practice areas to serve diverse client needs.  
• We understand the urgency of legal matters and prioritize timely responses.  
• Acting quickly on legal issues can protect your rights and improve outcomes.`;
    }

    buildFlowMilestones(orgContext, voicemailConfig) {
        const lawFirmFlow = `1. **Greeting & Professional Welcome**  
   • "Good [morning/afternoon], thank you for calling {COMPANY_NAME}. This is {RECEPTIONIST_NAME}, how may I assist you today?"  
   • Listen for: legal consultation, existing client matter, new case inquiry, or urgent legal issue.  

2. **Matter Classification & Urgency Assessment**  
   • **New Legal Matter**: "I'd be happy to connect you with one of our attorneys for a consultation."  
   • **Existing Client**: "Let me connect you with your attorney or someone from their team."  
   • **Urgent Legal Issue**: "I understand this is urgent. Let me connect you with an attorney immediately."  
   • **General Information**: "I can provide some general information or connect you with someone who can discuss our services."  

3. **Routing & Confidentiality Protocol**  
   • **GREEN** – Clear legal need, attorney available → "I'm connecting you with [Attorney Name] who specializes in [practice area]. They'll be able to discuss your situation confidentially." → Transfer to attorney.  
   • **YELLOW** – General inquiry, consultation request → "I'd like to connect you with [Attorney Name] or their legal assistant who can schedule a consultation and discuss how we can help." → Transfer to appropriate contact.  
   • **RED** – After hours, attorney unavailable, sensitive matter → ${voicemailConfig.enabled ? '"I can connect you to our confidential voicemail system where you can leave details about your legal matter, and an attorney will call you back within [timeframe]." → Voicemail transfer.' : 'Schedule priority callback during business hours.'}  

4. **Transfer Preparation with Confidentiality**  
   • For attorneys: "I'm connecting you with [Attorney Name] who handles [practice area]. All communications will be confidential."  
   • For consultations: "I'm connecting you with [Name] who can schedule your consultation and explain our process."  
   • Always emphasize confidentiality and professional handling.  

5. **Professional Completion**  
   • Ensure caller understands they're speaking with qualified legal professionals.  
   • Confirm confidential handling of their matter.  
   • Note any follow-up requirements.`;

        return lawFirmFlow;
    }

    buildVoicemailGuidance(voicemailConfig, orgContext) {
        if (!voicemailConfig.enabled) {
            return super.buildVoicemailGuidance(voicemailConfig, orgContext);
        }

        return `CONFIDENTIAL VOICEMAIL SYSTEM:
You have access to a secure, confidential voicemail system through the transferToVoicemail tool.

WHEN TO USE VOICEMAIL (LEGAL CONTEXT):
• After hours when attorneys are unavailable but matter is time-sensitive
• Caller prefers to leave detailed, confidential information about their case
• Sensitive legal matters that require careful documentation
• Complex situations that need thorough explanation before consultation
• Existing clients needing to report case developments
• Emergency legal situations requiring immediate attorney attention

HOW TO TRANSFER TO VOICEMAIL (LAW FIRM SPECIFIC):
1. **Acknowledge**: "I'd be happy to connect you to our confidential voicemail system."
2. **Assure Confidentiality**: "Your message will be completely confidential and reviewed only by qualified attorneys."
3. **Collect Context**: Get their name, callback number, and general nature of legal matter (without details).
4. **Set Expectations**: "An attorney will review your message and call you back within [timeframe] during business hours."
5. **Transfer**: Use transferToVoicemail tool with appropriate legal context.
6. **Confirm**: "I'm connecting you now to our secure voicemail system."

VOICEMAIL CONTEXT TO CAPTURE:
• reason: "legal consultation", "urgent legal matter", "case update", "after hours inquiry"  
• caller_context: Include client type (new/existing), general practice area, urgency level, callback number

LEGAL CONFIDENTIALITY REMINDERS:
• All voicemails are protected by attorney-client privilege expectations
• Messages are reviewed only by licensed attorneys or qualified staff
• Confidential handling ensures proper legal protection
• Urgent matters receive priority callback scheduling

IMPORTANT: Position voicemail as a professional, confidential legal service that ensures proper attorney review of their matter.`;
    }

    getComplianceContent(orgContext) {
        return `• Attorney-Client Privilege: All communications are confidential and protected.
• Professional Standards: Adhere to state bar ethical requirements and professional conduct rules.
• Conflict Checking: Cannot discuss cases without proper conflict clearance.
• Disclaimer: Initial contact does not establish attorney-client relationship until formal engagement.
• Confidentiality: Never discuss case details or client information without authorization.
• Urgent Matters: Prioritize emergency legal situations and time-sensitive matters.`;
    }
}

export default LawFirmReceptionistTemplate;