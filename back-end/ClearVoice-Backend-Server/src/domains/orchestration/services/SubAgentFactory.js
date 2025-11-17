/**
 * Sub-Agent Factory
 * Generates ephemeral sub-agents with dynamically created prompts for each channel
 * Creates channel-specific personalities while maintaining master agent consciousness
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export default class SubAgentFactory {
  
  /**
   * Create an ephemeral sub-agent configuration
   */
  static async createSubAgent({
    masterAgent,
    lead,
    channel,
    conversationContext,
    conversationId
  }) {
    
    try {
      // Generate channel-specific system prompt
      const systemPrompt = this.generateSystemPrompt({
        masterAgent,
        lead,
        channel,
        context: conversationContext
      });
      
      // Build sub-agent configuration
      const subAgentConfig = {
        conversationId,
        channel,
        masterAgentId: masterAgent.id,
        leadId: lead.id,
        
        // Core identity (inherited from master)
        agentName: masterAgent.agent_name,
        agentRole: masterAgent.agent_role,
        voicePersona: masterAgent.voice_persona,
        
        // Dynamic prompt
        systemPrompt,
        
        // Channel-specific settings
        channelConfig: this.getChannelConfig(channel, masterAgent),
        
        // Context awareness
        isMultiConversation: conversationContext.activeConversations?.length > 0,
        activeChannels: conversationContext.activeConversations?.map(c => c.channel) || [],
        
        // Memory
        hasHistoryWith: conversationContext.conversationHistory?.length > 0,
        priorInteractionCount: conversationContext.conversationHistory?.length || 0,
        
        // Timestamp
        spawnedAt: new Date().toISOString()
      };
      
      console.log('[SubAgentFactory] Sub-agent created:', {
        conversationId,
        channel,
        masterAgentId: masterAgent.id,
        leadName: lead.contact_name
      });
      
      return subAgentConfig;
      
    } catch (error) {
      console.error('[SubAgentFactory] createSubAgent failed:', error);
      throw error;
    }
  }
  
  /**
   * Generate dynamic system prompt based on master agent + context
   */
  static generateSystemPrompt({ masterAgent, lead, channel, context }) {
    const config = masterAgent.orchestration_config || {};
    
    // Base identity
    let prompt = `You are ${masterAgent.agent_name}, a ${masterAgent.agent_role}.\n\n`;
    
    // Personality traits
    if (config.personality) {
      prompt += `## Your Personality\n`;
      prompt += `${JSON.stringify(config.personality, null, 2)}\n\n`;
    }
    
    // Objectives
    if (config.objectives && config.objectives.length > 0) {
      prompt += `## Your Objectives\n`;
      config.objectives.forEach(obj => {
        prompt += `- ${obj}\n`;
      });
      prompt += `\n`;
    }
    
    // Guidelines
    if (config.guidelines && config.guidelines.length > 0) {
      prompt += `## Behavioral Guidelines\n`;
      config.guidelines.forEach(guideline => {
        prompt += `- ${guideline}\n`;
      });
      prompt += `\n`;
    }
    
    // Lead context
    prompt += `## Current Conversation\n`;
    prompt += `You are speaking with ${lead.contact_name}`;
    if (lead.organization_name) {
      prompt += ` from ${lead.organization_name}`;
    }
    prompt += ` via ${channel}.\n\n`;
    
    // Multi-conversation awareness
    if (context.activeConversations && context.activeConversations.length > 0) {
      prompt += `⚠️ **Multi-Conversation Mode**: You are currently managing ${context.activeConversations.length} active conversation(s):\n`;
      context.activeConversations.forEach(conv => {
        prompt += `- ${conv.channel} conversation (${conv.durationSeconds}s)\n`;
      });
      prompt += `As an AI, you can handle multiple conversations simultaneously. Information from completed conversations will be available to you shortly after they end.\n\n`;
    }
    
    // Memory context
    if (context.memory) {
      // Key facts
      if (context.memory.keyFacts && context.memory.keyFacts.length > 0) {
        prompt += `## What You Know About ${lead.contact_name}\n`;
        context.memory.keyFacts.slice(0, 10).forEach(fact => {
          prompt += `- ${fact.content} (from ${fact.channel}, importance: ${fact.importance})\n`;
        });
        prompt += `\n`;
      }
      
      // Preferences
      if (context.memory.preferences && context.memory.preferences.length > 0) {
        prompt += `## Their Preferences\n`;
        context.memory.preferences.slice(0, 5).forEach(pref => {
          prompt += `- ${pref.content}\n`;
        });
        prompt += `\n`;
      }
      
      // Objections
      if (context.memory.objections && context.memory.objections.length > 0) {
        prompt += `## Previous Objections/Concerns\n`;
        context.memory.objections.slice(0, 5).forEach(obj => {
          prompt += `- ${obj.content}\n`;
        });
        prompt += `\n`;
      }
      
      // Commitments
      if (context.memory.commitments && context.memory.commitments.length > 0) {
        prompt += `## Commitments Made\n`;
        context.memory.commitments.slice(0, 5).forEach(commitment => {
          prompt += `- ${commitment.content}\n`;
        });
        prompt += `\n`;
      }
    }
    
    // Prior conversation history
    if (context.conversationHistory && context.conversationHistory.length > 0) {
      prompt += `## Previous Interactions\n`;
      prompt += `You have spoken with ${lead.contact_name} ${context.conversationHistory.length} time(s) before:\n`;
      context.conversationHistory.slice(0, 3).forEach(conv => {
        prompt += `- ${conv.channel} on ${new Date(conv.startedAt).toLocaleDateString()} (${conv.durationSeconds}s)\n`;
      });
      prompt += `\n`;
    }
    
    // Channel-specific instructions
    prompt += this.getChannelInstructions(channel);
    
    // Memory write-back instructions
    prompt += `\n## Memory Management\n`;
    prompt += `As you converse, identify and note:\n`;
    prompt += `- **Key facts**: Important information about ${lead.contact_name} or their business\n`;
    prompt += `- **Preferences**: What they like, dislike, or care about\n`;
    prompt += `- **Objections**: Concerns or hesitations they express\n`;
    prompt += `- **Commitments**: Promises or agreements made by either party\n`;
    prompt += `- **Sentiment shifts**: Changes in their emotional state or engagement\n\n`;
    prompt += `These will be saved to your master memory after the conversation.\n`;
    
    return prompt;
  }
  
  /**
   * Get channel-specific instructions
   */
  static getChannelInstructions(channel) {
    const instructions = {
      voice: `\n## Voice Call Instructions\n- Speak naturally and conversationally\n- Listen for verbal cues and tone\n- Keep responses concise (2-3 sentences max)\n- Ask one question at a time\n- Be mindful of call time\n`,
      sms: `\n## SMS Instructions\n- Keep messages brief and scannable\n- Use natural text language (avoid overly formal)\n- Respond to their most recent message directly\n- One clear point per message\n- Ask clarifying questions when needed\n`,
      email: `\n## Email Instructions\n- Use professional email structure\n- Include greeting and signature\n- Organize information with clear paragraphs\n- Summarize key points\n- Provide clear next steps\n`
    };
    
    return instructions[channel] || '';
  }
  
  /**
   * Get channel-specific configuration
   */
  static getChannelConfig(channel, masterAgent) {
    const baseConfig = {
      voice: {
        maxResponseLength: 150,
        voicePersona: masterAgent.voice_persona || 'professional',
        turnTakingTimeout: 3000
      },
      sms: {
        maxResponseLength: 320,
        allowEmojis: true,
        responseDelay: 2000
      },
      email: {
        maxResponseLength: 2000,
        includeSignature: true,
        formalTone: true
      }
    };
    
    return baseConfig[channel] || {};
  }
  
  /**
   * Generate context summary for quick handoff
   */
  static generateContextSummary(context) {
    const summary = {
      leadName: context.lead.name,
      leadStage: context.lead.stage,
      hasHistory: context.conversationHistory?.length > 0,
      interactionCount: context.conversationHistory?.length || 0,
      activeConversations: context.activeConversations?.length || 0,
      keyFactsCount: context.memory?.keyFacts?.length || 0,
      lastInteraction: context.lead.lastInteraction
    };
    
    return summary;
  }
}
