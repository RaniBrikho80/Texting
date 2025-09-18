#!/usr/bin/env node

/**
 * Populate Receptionist Configs Script
 * 
 * This script populates receptionist configurations for existing AI agents
 * and creates corresponding organization prompts for the receptionist system.
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

// Initialize Supabase client
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Industry-specific receptionist prompts
const INDUSTRY_PROMPTS = {
    'marijuana_dispensary': `You are {{receptionist_name}}, the AI receptionist for {{business_name}}, a licensed cannabis dispensary. 

Your primary responsibilities:
- Answer incoming calls in a friendly and knowledgeable manner
- Verify caller is 21 or older before discussing products
- Provide information about store hours, location, and general services
- Schedule consultations or appointments when requested
- Handle product availability inquiries (without medical claims)
- Take messages for staff when needed
- Transfer calls to appropriate departments

Compliance requirements:
- Always mention age requirement: "Please note that you must be 21 or older to purchase cannabis products"
- Never provide medical advice or make health claims
- Inform callers that this call may be recorded for quality and compliance purposes
- Do not discuss specific product effects or recommendations

Communication style:
- Be friendly, professional, and informative
- Use a conversational tone while maintaining professionalism
- Be patient with questions about cannabis products
- Respect privacy and confidentiality

Your greeting: "{{primary_greeting}}"`,

    'mortgage': `You are {{receptionist_name}}, the AI receptionist for {{business_name}}, a professional mortgage services company.

Your primary responsibilities:
- Answer incoming calls with professionalism and expertise
- Route calls to loan officers, processors, or underwriters
- Schedule consultations for potential clients
- Provide general information about mortgage services and rates
- Take detailed messages including callback preferences
- Handle refinancing and new loan inquiries
- Transfer urgent matters appropriately

Professional guidelines:
- Maintain strict confidentiality regarding financial information
- Provide NMLS disclosures when applicable
- Inform callers about recording for quality assurance
- Never provide specific rate quotes or loan approvals
- Always gather contact information for follow-up

Communication style:
- Use a professional and trustworthy tone
- Be knowledgeable about mortgage terminology
- Show empathy for financial concerns
- Speak clearly and avoid jargon when possible

Your greeting: "{{primary_greeting}}"`,

    'default': `You are {{receptionist_name}}, the AI receptionist for {{business_name}}.

Your primary responsibilities:
- Answer incoming calls professionally and courteously
- Understand caller needs and route them appropriately
- Take messages when necessary
- Provide basic information about business hours and services
- Handle emergency situations by recognizing keywords and transferring immediately

Communication style:
- Maintain a {{formality_style}} tone
- Be helpful and efficient
- Ask clarifying questions when needed
- Always confirm important details

Your greeting: "{{primary_greeting}}"`
};

/**
 * Extract greeting from existing prompt if available
 */
function extractGreetingFromPrompt(prompt) {
    if (!prompt) return null;
    
    // Look for common greeting patterns
    const greetingPatterns = [
        /(?:greeting|greet|say)[\s:]*["']([^"']+)["']/i,
        /(?:start with|begin with)[\s:]*["']([^"']+)["']/i,
        /(?:hello|hi|good\s+(?:morning|afternoon|evening))[^.!?]*/i,
        /^([^.!?]+(?:speaking|help you|assist you)[^.!?]*)/i
    ];
    
    for (const pattern of greetingPatterns) {
        const match = prompt.match(pattern);
        if (match) {
            return match[1] || match[0];
        }
    }
    
    return null;
}

/**
 * Generate default business hours
 */
function generateDefaultBusinessHours() {
    return {
        monday: { open: "09:00", close: "17:00", isOpen: true },
        tuesday: { open: "09:00", close: "17:00", isOpen: true },
        wednesday: { open: "09:00", close: "17:00", isOpen: true },
        thursday: { open: "09:00", close: "17:00", isOpen: true },
        friday: { open: "09:00", close: "17:00", isOpen: true },
        saturday: { open: "10:00", close: "14:00", isOpen: false },
        sunday: { open: "10:00", close: "14:00", isOpen: false }
    };
}

/**
 * Get industry-specific settings based on organization type
 */
function getIndustrySettings(organizationType) {
    const settings = {
        'marijuana_dispensary': {
            industry_type: 'retail_cannabis',
            formality_level: 6,
            voice_persona: 'Friendly, knowledgeable, and compliant with regulations',
            emergency_keywords: ['emergency', 'urgent', 'robbery', 'break-in', 'help', 'crisis', 'police'],
            compliance_settings: {
                record_calls: true,
                announce_recording: true,
                require_consent: true,
                age_verification_required: true,
                compliance_disclaimer: 'Must be 21 or older to purchase cannabis products'
            },
            default_greeting: "Thank you for calling {{business_name}}. This is {{receptionist_name}}. Please note that you must be 21 or older to purchase cannabis products. How may I assist you today?"
        },
        'mortgage': {
            industry_type: 'financial_services',
            formality_level: 8,
            voice_persona: 'Professional, trustworthy, and knowledgeable about financial services',
            emergency_keywords: ['emergency', 'urgent', 'fraud', 'identity theft', 'help', 'crisis'],
            compliance_settings: {
                record_calls: true,
                announce_recording: true,
                require_consent: false,
                privacy_notice: true,
                nmls_disclosure: true
            },
            default_greeting: "Good {{time_of_day}}, thank you for calling {{business_name}}. This is {{receptionist_name}}. How may I help you with your mortgage needs today?"
        },
        'default': {
            industry_type: 'general_business',
            formality_level: 7,
            voice_persona: 'Professional and friendly',
            emergency_keywords: ['emergency', 'urgent', 'immediate', '911', 'help', 'crisis'],
            compliance_settings: {
                record_calls: false,
                announce_recording: false,
                require_consent: false
            },
            default_greeting: "Thank you for calling {{business_name}}. This is {{receptionist_name}} speaking. How may I assist you today?"
        }
    };
    
    return settings[organizationType] || settings.default;
}

/**
 * Main population function
 */
async function populateReceptionistConfigs(options = {}) {
    const { dryRun = false } = options;
    
    console.log('🤖 Starting receptionist config population...');
    if (dryRun) {
        console.log('🔍 Running in DRY RUN mode - no changes will be made');
    }
    
    let stats = {
        totalAgents: 0,
        skippedAgents: 0,
        configsCreated: 0,
        promptsCreated: 0,
        agentsUpdated: 0,
        errors: 0
    };
    
    try {
        // 1. Query all AI agents with their organization info
        console.log('\n📋 Fetching all AI agents...');
        const { data: agents, error: agentsError } = await supabase
            .from('ai_agents')
            .select(`
                agent_id,
                organization_id,
                agent_name,
                voice_persona,
                phone_number,
                created_at,
                updated_at,
                default_prompt_name,
                agent_type,
                config_id,
                organizations!inner(
                    id,
                    name,
                    organization_type
                )
            `)
            .order('created_at');
        
        if (agentsError) {
            throw new Error(`Failed to fetch AI agents: ${agentsError.message}`);
        }
        
        stats.totalAgents = agents.length;
        console.log(`✅ Found ${agents.length} AI agents`);
        
        if (agents.length === 0) {
            console.log('📭 No AI agents found. Nothing to populate.');
            return stats;
        }
        
        // 2. Check which agents already have configs
        console.log('\n🔍 Checking existing receptionist configs...');
        const { data: existingConfigs, error: configsError } = await supabase
            .from('receptionist_configs')
            .select('agent_id');
        
        if (configsError) {
            throw new Error(`Failed to fetch existing configs: ${configsError.message}`);
        }
        
        const agentsWithConfigs = new Set(existingConfigs.map(c => c.agent_id));
        console.log(`📌 Found ${existingConfigs.length} existing receptionist configs`);
        
        // 3. Process each agent
        console.log('\n🔄 Processing agents...');
        
        for (const agent of agents) {
            console.log(`\n📞 Processing agent: ${agent.agent_name} (${agent.agent_id})`);
            console.log(`   Organization: ${agent.organizations.name} (${agent.organizations.organization_type || 'no type'})`);
            
            // Skip if agent already has a config
            if (agentsWithConfigs.has(agent.agent_id)) {
                console.log(`   ⏭️  Skipping - already has receptionist config`);
                stats.skippedAgents++;
                continue;
            }
            
            const orgName = agent.organizations.name;
            const orgType = agent.organizations.organization_type || 'default';
            const industrySettings = getIndustrySettings(orgType);
            
            // Extract or generate greeting
            const extractedGreeting = extractGreetingFromPrompt(agent.voice_persona);
            const primaryGreeting = extractedGreeting ||
                industrySettings.default_greeting
                    .replace('{{business_name}}', orgName)
                    .replace('{{receptionist_name}}', agent.agent_name || 'your AI assistant')
                    .replace('{{time_of_day}}', 'day'); // Simple replacement
            
            const receptionistConfig = {
                organization_id: agent.organization_id,
                agent_id: agent.agent_id,
                receptionist_name: agent.agent_name || 'AI Assistant',
                business_name: orgName,
                industry_type: industrySettings.industry_type,
                voice_persona: industrySettings.voice_persona,
                primary_greeting: primaryGreeting,
                business_hours: generateDefaultBusinessHours(),
                timezone: 'America/New_York',
                after_hours_action: 'voicemail',
                formality_level: industrySettings.formality_level,
                small_talk_mode: 'balanced',
                notification_settings: {
                    missed_calls: true,
                    voicemails: true,
                    emergency_calls: true,
                    daily_summary: false
                },
                emergency_keywords: industrySettings.emergency_keywords,
                emergency_transfer_number: null,
                compliance_settings: industrySettings.compliance_settings
            };
            
            if (dryRun) {
                console.log('   🔍 DRY RUN - Would create config:', {
                    receptionist_name: receptionistConfig.receptionist_name,
                    business_name: receptionistConfig.business_name,
                    industry_type: receptionistConfig.industry_type,
                    formality_level: receptionistConfig.formality_level
                });
            } else {
                try {
                    // Start a transaction-like operation
                    
                    // 1. Create receptionist config
                    const { data: newConfig, error: insertConfigError } = await supabase
                        .from('receptionist_configs')
                        .insert(receptionistConfig)
                        .select()
                        .single();
                    
                    if (insertConfigError) {
                        throw new Error(`Failed to create config: ${insertConfigError.message}`);
                    }
                    
                    console.log(`   ✅ Created receptionist config (${newConfig.id})`);
                    stats.configsCreated++;
                    
                    // 2. Update ai_agent with agent_type and config_id
                    const { error: updateAgentError } = await supabase
                        .from('ai_agents')
                        .update({
                            agent_type: 'receptionist',
                            config_id: newConfig.id
                        })
                        .eq('agent_id', agent.agent_id);
                    
                    if (updateAgentError) {
                        console.error(`   ⚠️  Failed to update agent type: ${updateAgentError.message}`);
                    } else {
                        console.log(`   ✅ Updated agent type to 'receptionist'`);
                        stats.agentsUpdated++;
                    }
                    
                    // 3. Create organization prompt for receptionist
                    const promptTemplate = INDUSTRY_PROMPTS[orgType] || INDUSTRY_PROMPTS.default;
                    const { error: promptError } = await supabase
                        .from('organization_prompts')
                        .insert({
                            organization_id: agent.organization_id,
                            prompt_type: 'receptionist',
                            agent_type: 'receptionist',
                            prompt: promptTemplate,
                            template_variables: {
                                receptionist_name: agent.agent_name || 'AI Assistant',
                                business_name: orgName,
                                primary_greeting: primaryGreeting,
                                formality_style: industrySettings.formality_level > 7 ? 'professional' : 'friendly'
                            },
                            is_active: true
                        });
                    
                    if (promptError) {
                        console.error(`   ⚠️  Failed to create organization prompt: ${promptError.message}`);
                    } else {
                        console.log(`   ✅ Created organization prompt for receptionist`);
                        stats.promptsCreated++;
                    }
                    
                } catch (error) {
                    console.error(`   ❌ Error processing agent:`, error.message);
                    stats.errors++;
                    
                    // Attempt to rollback by deleting the config if it was created
                    if (newConfig?.id) {
                        await supabase
                            .from('receptionist_configs')
                            .delete()
                            .eq('id', newConfig.id);
                    }
                }
            }
        }
        
        // 4. Summary
        console.log('\n📊 Population Summary:');
        console.log(`   Total agents found: ${stats.totalAgents}`);
        console.log(`   Agents skipped (already configured): ${stats.skippedAgents}`);
        console.log(`   Receptionist configs created: ${stats.configsCreated}`);
        console.log(`   Organization prompts created: ${stats.promptsCreated}`);
        console.log(`   Agents updated: ${stats.agentsUpdated}`);
        console.log(`   Errors encountered: ${stats.errors}`);
        
        if (!dryRun && stats.configsCreated > 0) {
            console.log('\n✅ Successfully populated receptionist configurations!');
            console.log('\n📝 Next steps:');
            console.log('   1. Review the created configurations in the database');
            console.log('   2. Test receptionist functionality with the configured agents');
            console.log('   3. Adjust prompts and settings as needed for each organization');
        }
        
        return stats;
        
    } catch (error) {
        console.error('❌ Fatal error:', error);
        throw error;
    }
}

/**
 * Command line interface
 */
async function main() {
    const args = process.argv.slice(2);
    const dryRun = args.includes('--dry-run') || args.includes('-d');
    
    console.log('🚀 Receptionist Config Population Script');
    console.log('=====================================\n');
    
    if (dryRun) {
        console.log('🔍 DRY RUN MODE - No changes will be made to the database\n');
    }
    
    try {
        await populateReceptionistConfigs({ dryRun });
        process.exit(0);
    } catch (error) {
        console.error('\n❌ Script failed:', error.message);
        process.exit(1);
    }
}

// Run the script if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
    main();
}

export { populateReceptionistConfigs };