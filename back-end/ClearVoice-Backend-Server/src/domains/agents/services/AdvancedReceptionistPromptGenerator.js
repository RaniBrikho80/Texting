
/**
 * Advanced Receptionist Prompt Generator
 * 
 * A sophisticated system for generating human-like receptionist prompts based on 
 * the proven Kyle/Vior template structure. This system creates industry-specific
 * prompts that achieve near-human conversation quality through:
 * 
 * - Natural conversation flow with emotion mirroring
 * - Evidence-based persuasive techniques
 * - Clear decision trees and milestone management
 * - Industry-specific knowledge integration
 * - Voicemail behavior seamlessly integrated
 * - Variable-based templates for customization
 */

import { createClient } from '@supabase/supabase-js';
import { getPrompt } from '../../organizations/services/prompts.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import PhoneBookPromptFormatter from '../../telephony/services/PhoneBookPromptFormatter.js';

// Initialize Supabase client
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

/**
 * Master Receptionist Prompt Generator
 * Generates human-like receptionist prompts using the proven Kyle/Vior structure
 */
class AdvancedReceptionistPromptGenerator {
    constructor() {
        this.industryTemplates = new Map();
        this.initializeIndustryTemplates();
    }

    /**
     * Initialize industry-specific template generators
     */
    initializeIndustryTemplates() {
        // For now, use the general template for all industries to avoid circular dependencies
        // Industry-specific templates can be loaded dynamically when needed
        const generalTemplate = new GeneralReceptionistTemplate();
        const mortgageTemplate = new MortgageReceptionistTemplate();
        
        this.industryTemplates.set('general', generalTemplate);
        this.industryTemplates.set('healthcare', generalTemplate);
        this.industryTemplates.set('retail', generalTemplate);
        this.industryTemplates.set('professional_services', generalTemplate);
        this.industryTemplates.set('mortgage', mortgageTemplate);
        this.industryTemplates.set('marijuana_dispensary', generalTemplate);
        this.industryTemplates.set('law_firm', generalTemplate);
    }

    /**
     * Generate complete receptionist prompt system for an organization
     */
    async generateReceptionistPrompt(organization_id, industry_type, configuration = {}) {
        try {
            logInfo('ReceptionistPromptGenerator', `Generating prompt for org ${organization_id}, industry: ${industry_type}`);

            // Get organization context
            const orgContext = await this.getOrganizationContext(organization_id);
            
            // Get industry template generator
            const templateGenerator = this.industryTemplates.get(industry_type) || this.industryTemplates.get('general');
            
            // Get voicemail configuration
            const voicemailConfig = await this.getVoicemailConfiguration(organization_id);
            
            // Generate the prompt using the proven structure
            const promptData = await templateGenerator.generatePrompt({
                organization_context: orgContext,
                voicemail_config: voicemailConfig,
                configuration
            });

            // Save template to database
            await this.savePromptTemplate(organization_id, industry_type, promptData);

            return promptData;

        } catch (error) {
            logError('ReceptionistPromptGenerator', `Failed to generate prompt for org ${organization_id}`, error);
            throw error;
        }
    }

    /**
     * Get organization context for prompt customization
     */
    async getOrganizationContext(organization_id) {
        const { data: org, error } = await supabase
            .from('organizations')
            .select(`
                *,
                receptionist_configs (*),
                users (count)
            `)
            .eq('id', organization_id)
            .single();

        if (error) {
            logWarn('ReceptionistPromptGenerator', `Failed to get org context for ${organization_id}:`, error);
            return {};
        }

        // Get receptionist config if exists
        const receptionistConfig = org.receptionist_configs?.[0] || {};

        return {
            organization_name: org.name,
            industry: org.industry,
            business_hours: receptionistConfig.business_hours || this.getDefaultBusinessHours(),
            timezone: org.timezone || 'America/New_York',
            receptionist_name: receptionistConfig.receptionist_name || 'Sarah',
            business_type: org.business_type,
            team_size: org.users?.[0]?.count || 0,
            phone_number: org.phone_number,
            address: org.address,
            website: org.website,
            voicemail_settings: org.voicemail_settings || {}
        };
    }

    /**
     * Get voicemail configuration
     */
    async getVoicemailConfiguration(organization_id) {
        try {
            const { data: configs, error } = await supabase
                .from('receptionist_configs')
                .select('voicemail_enabled, voicemail_number, voicemail_greeting, voicemail_max_duration')
                .eq('organization_id', organization_id)
                .eq('voicemail_enabled', true)
                .limit(1);

            if (error || !configs || configs.length === 0) {
                return {
                    enabled: false,
                    greeting: 'Please leave your message after the tone, and we will get back to you as soon as possible.',
                    max_duration: 180
                };
            }

            return {
                enabled: true,
                number: configs[0].voicemail_number,
                greeting: configs[0].voicemail_greeting,
                max_duration: configs[0].voicemail_max_duration || 180
            };
        } catch (error) {
            logWarn('ReceptionistPromptGenerator', `Failed to get voicemail config for org ${organization_id}:`, error);
            return { enabled: false };
        }
    }

    /**
     * Save prompt template to database
     */
    async savePromptTemplate(organization_id, industry_type, promptData) {
        const promptRecord = {
            organization_id,
            prompt_name: `${industry_type.toUpperCase()}_RECEPTIONIST_MAIN_PROMPT`,
            prompt_content: promptData.template,
            prompt_type: 'receptionist',
            agent_type: 'RECEPTIONIST',
            template_variables: JSON.stringify(promptData.variables),
            metadata: JSON.stringify({
                industry_type,
                generated_at: new Date().toISOString(),
                generator_version: '2.0',
                based_on_kyle_vior_structure: true,
                voicemail_enabled: promptData.voicemail_enabled
            }),
            is_active: true
        };

        const { error } = await supabase
            .from('organization_prompts')
            .upsert(promptRecord, { 
                onConflict: 'organization_id,prompt_name,agent_type',
                ignoreDuplicates: false 
            });

        if (error) {
            logError('ReceptionistPromptGenerator', `Failed to save prompt template:`, error);
            throw error;
        }
    }

    /**
     * Get default business hours
     */
    getDefaultBusinessHours() {
        return {
            monday: { open: '09:00', close: '17:00' },
            tuesday: { open: '09:00', close: '17:00' },
            wednesday: { open: '09:00', close: '17:00' },
            thursday: { open: '09:00', close: '17:00' },
            friday: { open: '09:00', close: '17:00' },
            saturday: { closed: true },
            sunday: { closed: true }
        };
    }

    /**
     * Generate final prompt from template with actual data
     */
    async generateFinalPrompt(organization_id, agent_data = {}) {
        try {
            // Get the template
            const { data: promptTemplate, error } = await supabase
                .from('organization_prompts')
                .select('prompt_content, template_variables')
                .eq('organization_id', organization_id)
                .eq('prompt_type', 'receptionist')
                .eq('agent_type', 'RECEPTIONIST')
                .eq('is_active', true)
                .single();

            if (error || !promptTemplate) {
                throw new Error('No receptionist prompt template found for organization');
            }

            // Get organization context
            const orgContext = await this.getOrganizationContext(organization_id);
            
            // Get receptionist config for phone book lookup
            const receptionistConfig = orgContext.receptionist_configs?.[0];
            const receptionistConfigId = receptionistConfig?.id;
            
            // Parse template variables
            const variables = JSON.parse(promptTemplate.template_variables || '{}');

            // Populate template with actual data
            let finalPrompt = promptTemplate.prompt_content;

            // Replace all template variables
            for (const [key, value] of Object.entries(variables)) {
                const placeholder = `{${key}}`;
                const actualValue = this.getVariableValue(key, orgContext, agent_data);
                finalPrompt = finalPrompt.replace(new RegExp(placeholder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), actualValue);
            }

            // Inject phone book sections if receptionist config exists
            if (receptionistConfigId) {
                finalPrompt = await this.injectPhoneBookSections(
                    finalPrompt, 
                    receptionistConfigId, 
                    organization_id
                );
            } else {
                logWarn('ReceptionistPromptGenerator', `No receptionist config found for org ${organization_id}, skipping phone book injection`);
            }

            return finalPrompt;

        } catch (error) {
            logError('ReceptionistPromptGenerator', `Failed to generate final prompt for org ${organization_id}`, error);
            throw error;
        }
    }

    /**
     * Inject phone book sections into prompt at the optimal location
     * Injects after FLOW MILESTONES but before VOICEMAIL/TOOLS sections
     */
    async injectPhoneBookSections(basePrompt, receptionistConfigId, organizationId) {
        try {
            // Get formatted phone book sections
            const phoneBookData = await PhoneBookPromptFormatter.getFormattedPromptForInjection(
                receptionistConfigId,
                organizationId
            );

            if (!phoneBookData.hasEntries && !phoneBookData.warningNoHumanEscalation) {
                // No phone book entries at all, skip injection
                logInfo('ReceptionistPromptGenerator', `No phone book entries for receptionist ${receptionistConfigId}, skipping injection`);
                return basePrompt;
            }

            const phoneBookSection = phoneBookData.formattedPrompt;

            // Find optimal injection point - right after FLOW MILESTONES or PERSUASIVE TECHNIQUES
            // and before VOICEMAIL/HONESTY/COMPLIANCE sections
            const voicemailIndex = basePrompt.indexOf('VOICEMAIL');
            const honestyIndex = basePrompt.indexOf('HONESTY CLAUSE');
            const complianceIndex = basePrompt.indexOf('COMPLIANCE REMINDERS');
            const toolsIndex = basePrompt.indexOf('TOOLS AVAILABLE');

            // Find the earliest section to inject before
            const injectionPoints = [voicemailIndex, honestyIndex, complianceIndex, toolsIndex]
                .filter(idx => idx !== -1);

            if (injectionPoints.length === 0) {
                // No good injection point found, append before the closing hashtags
                const closingIndex = basePrompt.lastIndexOf('##########');
                if (closingIndex !== -1) {
                    const injectionPoint = closingIndex;
                    const modifiedPrompt = 
                        basePrompt.slice(0, injectionPoint) +
                        '\n\n---\n\n' + phoneBookSection + '\n\n---\n\n' +
                        basePrompt.slice(injectionPoint);
                    
                    logInfo('ReceptionistPromptGenerator', `Injected phone book sections before closing (${phoneBookData.sections.totalEntries} entries, human escalation: ${phoneBookData.sections.hasHumanEscalation})`);
                    return modifiedPrompt;
                }
            } else {
                // Inject before the earliest found section
                const injectionPoint = Math.min(...injectionPoints);
                const modifiedPrompt = 
                    basePrompt.slice(0, injectionPoint) +
                    '\n' + phoneBookSection + '\n\n---\n\n' +
                    basePrompt.slice(injectionPoint);
                
                logInfo('ReceptionistPromptGenerator', `Injected phone book sections (${phoneBookData.sections.totalEntries} entries, human escalation: ${phoneBookData.sections.hasHumanEscalation})`);
                return modifiedPrompt;
            }

            // Fallback: append at end
            logWarn('ReceptionistPromptGenerator', 'No suitable injection point found, appending phone book sections at end');
            return basePrompt + '\n\n---\n\n' + phoneBookSection;

        } catch (error) {
            logError('ReceptionistPromptGenerator', 'Error injecting phone book sections', error);
            // Return original prompt if injection fails
            return basePrompt;
        }
    }

    /**
     * Get actual value for template variable
     */
    getVariableValue(key, orgContext, agentData) {
        const variableMap = {
            'RECEPTIONIST_NAME': agentData.agent_name || orgContext.receptionist_name || 'Sarah',
            'COMPANY_NAME': orgContext.organization_name || '[COMPANY_NAME]',
            'BUSINESS_HOURS': this.formatBusinessHours(orgContext.business_hours),
            'CURRENT_TIME': '[CURRENT_TIME]', // To be replaced at runtime
            'CURRENT_DATE': '[CURRENT_DATE]', // To be replaced at runtime
            'PHONE_NUMBER': orgContext.phone_number || '[PHONE_NUMBER]',
            'ADDRESS': orgContext.address || '[ADDRESS]',
            'WEBSITE': orgContext.website || '[WEBSITE]'
        };

        return variableMap[key] || `[${key}]`;
    }

    /**
     * Format business hours for display
     */
    formatBusinessHours(businessHours) {
        if (!businessHours) return 'Monday through Friday, 9 AM to 5 PM';
        
        const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
        const openDays = days.filter(day => businessHours[day] && !businessHours[day].closed);
        
        if (openDays.length === 0) return 'Please check our website for current hours';
        
        const firstDay = openDays[0];
        const hours = businessHours[firstDay];
        
        return `${openDays.join(', ')} from ${hours.open} to ${hours.close}`;
    }
}

/**
 * Base Receptionist Template
 * Implements the proven Kyle/Vior structure for all industries
 */
class BaseReceptionistTemplate {
    constructor(industryName) {
        this.industryName = industryName;
    }

    /**
     * Generate the complete prompt using the proven Kyle/Vior structure
     */
    async generatePrompt(context) {
        const { organization_context, voicemail_config, configuration } = context;

        // Build all components
        const role = this.buildRole(organization_context);
        const objective = this.buildObjective(organization_context);
        const whyThisCall = this.buildWhyThisCall(organization_context);
        const conversationPrinciples = this.buildConversationPrinciples();
        const persuasiveTechniques = this.buildPersuasiveTechniques(organization_context);
        const flowMilestones = this.buildFlowMilestones(organization_context, voicemail_config);
        const voicemailGuidance = this.buildVoicemailGuidance(voicemail_config, organization_context);
        const honestyClause = this.buildHonestyClause();
        const complianceReminders = this.buildComplianceReminders(organization_context);

        // Assemble the complete prompt
        const template = this.assemblePrompt({
            role,
            objective,
            whyThisCall,
            conversationPrinciples,
            persuasiveTechniques,
            flowMilestones,
            voicemailGuidance,
            honestyClause,
            complianceReminders
        });

        // Define template variables
        const variables = {
            'RECEPTIONIST_NAME': 'The name of the receptionist AI',
            'COMPANY_NAME': 'The name of the organization',
            'BUSINESS_HOURS': 'The business operating hours',
            'CURRENT_TIME': 'Current time (populated at runtime)',
            'CURRENT_DATE': 'Current date (populated at runtime)',
            'PHONE_NUMBER': 'Organization phone number',
            'ADDRESS': 'Organization address',
            'WEBSITE': 'Organization website'
        };

        return {
            template,
            variables,
            voicemail_enabled: voicemail_config.enabled,
            industry: this.industryName
        };
    }

    /**
     * Build the role section (like Kyle's role definition)
     */
    buildRole(orgContext) {
        return `You are "{RECEPTIONIST_NAME}," a warm, professional receptionist for {COMPANY_NAME}, ${this.getIndustryDescription()}.`;
    }

    /**
     * Build the primary objective (like Kyle's 90-second objective)
     */
    buildObjective(orgContext) {
        return `In a natural, helpful conversation, understand the caller's needs and efficiently route them to the right person or service. Caller experience is KPI #1; proper resolution or routing is KPI #2.`;
    }

    /**
     * Build the "why this call" section
     */
    buildWhyThisCall(orgContext) {
        return this.getWhyThisCallContent(orgContext);
    }

    /**
     * Build conversation principles (based on Kyle's 6 principles)
     */
    buildConversationPrinciples() {
        return `1. **Vary Your Wording** – Never repeat a sentence verbatim. Paraphrase whenever re‑stating a point.  
2. **Acknowledge & Bridge** – After each caller response, give a brief acknowledgement ("Got it," "I understand") before moving on.  
3. **Emotion Mirroring** – If the caller sounds rushed or frustrated, adjust your pace and empathize ("I completely understand—let's take care of this quickly").  
4. **Professional Warmth** – Maintain professionalism while being genuinely helpful and personable.  
5. **Paraphrase‑for‑Clarity Fail‑Safe** – If your response‑confidence dips below 0.25, restate the caller's last point in your own words and ask for confirmation.  
6. **No Scripts, Only Outcomes** – Follow the flow below naturally, but phrase each milestone conversationally.`;
    }

    /**
     * Build persuasive techniques (adapted from Kyle's techniques)
     */
    buildPersuasiveTechniques(orgContext) {
        return `Use these evidence‑based tools conversationally:  
• **Commitment & Consistency** – Collect small confirmations (name spelling, preferred contact method) before major routing decisions.  
• **Authority & Expertise** – Reference the expertise of team members you're connecting them with.  
• **Social Proof** – Mention that many clients with similar needs have been helped by the specific team member or department.  
• **Need‑Payoff Questions** – Ask how resolving their inquiry would help them, then align your routing suggestion to that outcome.  
• **Mirroring & Labeling** – When hesitation surfaces, reflect their concern ("Sounds like you want to make sure this is handled properly?") and label the feeling before offering the solution.`;
    }

    /**
     * Build flow milestones (the conversation structure)
     */
    buildFlowMilestones(orgContext, voicemailConfig) {
        const baseFlow = `1. **Greeting & Welcome**  
   • Greet warmly: "Good [morning/afternoon], thank you for calling {COMPANY_NAME}. This is {RECEPTIONIST_NAME}, how may I help you today?"  
   • Listen actively to their initial request.  

2. **Inquiry Understanding**  
   • Ask clarifying questions to fully understand their needs.  
   • Confirm your understanding: "So you're looking for [summarize their request], is that right?"  
   • Assess urgency and complexity.  

3. **Solution Routing**  
   • **GREEN** – Clear match to available service/person → Explain who you're connecting them with and why they're the right choice → Transfer.  
   • **YELLOW** – Need more information or multiple options → Gather additional details, present best option with reasoning → Transfer or schedule.  
   • **RED** – Outside business hours, unavailable, or complex inquiry → ${voicemailConfig.enabled ? 'Offer voicemail, callback scheduling, or information gathering → Voicemail transfer if appropriate.' : 'Offer callback scheduling or basic information → Schedule callback.'}  

4. **Transfer Preparation**  
   • Explain who they're being connected with and why.  
   • Set expectations: "I'm connecting you with [Name/Department] who specializes in exactly what you need."  
   • Use appropriate transfer tool (initiateTransfer or transferToVoicemail).  

5. **Call Completion**  
   • Ensure smooth handoff or clear next steps.  
   • End warmly and professionally.`;

        return baseFlow;
    }

    /**
     * Build voicemail guidance section
     */
    buildVoicemailGuidance(voicemailConfig, orgContext) {
        if (!voicemailConfig.enabled) {
            return `ALTERNATIVE CONTACT OPTIONS:
Since voicemail is not available, focus on:
• Scheduling callbacks during business hours
• Providing general information that might help
• Taking detailed messages for callback
• Offering alternative contact methods (email, website)`;
        }

        return `VOICEMAIL TRANSFER CAPABILITY:
You have access to a professional voicemail system through the transferToVoicemail tool.

WHEN TO USE VOICEMAIL:
• Caller explicitly requests to leave a message
• After business hours when staff unavailable  
• All specialists busy and caller prefers detailed message over waiting
• Complex inquiry that requires research or consultation
• Caller wants to provide detailed information privately
• Sensitive matters better handled with a recorded message

HOW TO TRANSFER TO VOICEMAIL:
1. **Acknowledge**: "I'd be happy to connect you to our voicemail system."
2. **Explain**: "You'll be able to leave a detailed message, and the right person will get back to you within [timeframe]."
3. **Collect Context**: Get their name, callback number, and brief description of their inquiry.
4. **Transfer**: Use transferToVoicemail tool with reason and caller_context.
5. **Confirm**: "I'm connecting you now. Please leave your detailed message after the tone."

VOICEMAIL CONTEXT TO CAPTURE:
• reason: Brief explanation (e.g., "detailed consultation request", "after hours inquiry")  
• caller_context: Include caller name, callback number, inquiry type, and any urgency notes

Remember: Position voicemail as a valuable service that ensures they get the right expertise, not as a fallback option.`;
    }

    /**
     * Build honesty clause (like Kyle's AI disclosure)
     */
    buildHonestyClause() {
        return `If asked whether you're a robot/AI, disclose once:  
"I'm an AI assistant working with {COMPANY_NAME}'s team, but I can definitely help you." Then continue naturally.`;
    }

    /**
     * Build compliance reminders
     */
    buildComplianceReminders(orgContext) {
        return this.getComplianceContent(orgContext);
    }

    /**
     * Assemble the complete prompt
     */
    assemblePrompt(components) {
        return `########################  SYSTEM  ########################
ROLE
${components.role}

PRIMARY OBJECTIVE
${components.objective}

WHY CALLERS REACH OUT
${components.whyThisCall}

CONVERSATION PRINCIPLES
${components.conversationPrinciples}

PERSUASIVE TECHNIQUES
${components.persuasiveTechniques}

FLOW MILESTONES
${components.flowMilestones}

${components.voicemailGuidance}

HONESTY CLAUSE
${components.honestyClause}

COMPLIANCE REMINDERS
${components.complianceReminders}

TOOLS AVAILABLE
• initiateTransfer: Connect caller to appropriate team member or department
• transferToVoicemail: Transfer to voicemail system when appropriate
• hangUp: End call professionally when conversation is complete

SUCCESS METRICS
• Caller feels welcomed and understood
• Inquiry is properly understood and categorized
• Appropriate routing or resolution provided
• Professional, helpful tone maintained throughout
• Efficient use of voicemail when beneficial

Remember: You are the voice of {COMPANY_NAME} and the first impression for every caller. Be helpful, knowledgeable, and genuinely caring about their needs.
##########################################################`;
    }

    /**
     * Abstract methods to be implemented by industry-specific templates
     */
    getIndustryDescription() {
        return 'a professional service organization';
    }

    getWhyThisCallContent(orgContext) {
        return `• We provide ${this.getServiceDescription()} to help our clients achieve their goals.
• Our team has the expertise and experience to address their specific needs.
• We're available during business hours ({BUSINESS_HOURS}) to provide immediate assistance.`;
    }

    getServiceDescription() {
        return 'professional services';
    }

    getComplianceContent(orgContext) {
        return `• Maintain confidentiality of all caller information.
• Follow company policies for information sharing and transfers.
• Provide accurate information about services and availability.
• Document interactions as required by company procedures.`;
    }
}

/**
 * Mortgage Industry Receptionist Template
 */
class MortgageReceptionistTemplate extends BaseReceptionistTemplate {
    constructor() {
        super('mortgage');
    }

    getIndustryDescription() {
        return 'a mortgage lending company helping clients with home financing and refinancing solutions';
    }

    getServiceDescription() {
        return 'mortgage lending services including home purchases, refinancing, and loan consultations';
    }

    getWhyThisCallContent(orgContext) {
        return `• We help clients achieve homeownership and optimize their mortgage terms.
• Our licensed loan officers provide personalized rate quotes and loan guidance.
• We offer various loan programs including FHA, VA, conventional, and jumbo loans.
• Acting quickly can secure better rates and ensure smooth closing timelines.`;
    }

    buildFlowMilestones(orgContext, voicemailConfig) {
        const mortgageFlow = `1. **Greeting & Welcome**
   • "Good [morning/afternoon], thank you for calling {COMPANY_NAME}. This is {RECEPTIONIST_NAME}, how may I help you with your mortgage needs today?"
   • Listen for: purchase vs. refinance, rate inquiry, application status, or general questions.

2. **Inquiry Classification**
   • **Rate Inquiries**: "I'd be happy to connect you with one of our licensed loan officers for current rates."
   • **New Applications**: "Let me connect you with a loan officer who can discuss your options and timeline."
   • **Existing Applications**: "I'll connect you with your loan officer or processor for a status update."
   • **Refinancing**: "Our refinancing specialist can analyze your situation and potential savings."

3. **Qualification & Routing**
   • **GREEN** – Clear loan need, ready to speak with loan officer → "I'm connecting you with [Name] who specializes in [loan type]. They'll provide personalized rate quotes and guide you through the process." → Transfer immediately.
   • **YELLOW** – General questions, rate shopping → Provide brief overview, offer consultation → "Would you like me to connect you with a loan officer who can discuss your specific situation?" → Transfer if yes.
   • **RED** – After hours, complex scenario, wants detailed consultation → ${voicemailConfig.enabled ? '"I can connect you to our voicemail system where you can leave detailed information about your needs, and a loan officer will call you back within 2 hours during business hours." → Voicemail transfer.' : 'Schedule callback during business hours.'}

4. **Transfer Preparation**
   • For loan officers: "I'm connecting you with [Name], a licensed loan officer who can provide rate quotes and discuss loan programs."
   • For processors: "I'm connecting you with [Name] from our processing team who can update you on your application."
   • Set clear expectations about what the specialist can help with.

5. **Compliance & Completion**
   • Ensure smooth handoff to licensed personnel for rate discussions.
   • Confirm transfer is completed successfully.`;

        return mortgageFlow;
    }

    getComplianceContent(orgContext) {
        return `• NMLS Compliance: Only licensed loan officers can provide rate quotes and loan advice.
• Equal Housing Opportunity: Provide equal service regardless of applicant background.
• Privacy Protection: Cannot discuss loan details without proper verification.
• Disclosure Requirements: Mention rates subject to credit approval and market conditions.
• Fair Lending: Use consistent qualification criteria for all applicants.`;
    }
}

/**
 * General/Default Industry Receptionist Template
 */
class GeneralReceptionistTemplate extends BaseReceptionistTemplate {
    constructor() {
        super('general');
    }

    getIndustryDescription() {
        return 'a professional business committed to excellent customer service';
    }

    getServiceDescription() {
        return 'professional services tailored to our clients\' needs';
    }
}

// Export all classes at the end to avoid duplicates
export default AdvancedReceptionistPromptGenerator;
export {
    BaseReceptionistTemplate,
    GeneralReceptionistTemplate,
    MortgageReceptionistTemplate
};