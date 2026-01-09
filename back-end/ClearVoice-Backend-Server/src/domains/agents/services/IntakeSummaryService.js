import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

class IntakeSummaryService {
  normalizeAgentData(extractedData) {
    if (!extractedData) return null;
    
    const info = extractedData.extractedInfo || extractedData;
    
    return {
      entityType: 'agent',
      agentType: extractedData.agentType || 'receptionist',
      name: extractedData.agentName || info.agentName || 'Unnamed Agent',
      summary: extractedData.summary || '',
      sections: [
        {
          id: 'business_profile',
          title: 'Business Profile',
          icon: 'Building2',
          items: [
            { label: 'Business Type', value: info.businessType },
            { label: 'Industry', value: info.industry },
            { label: 'Business Name', value: info.businessName }
          ].filter(item => item.value)
        },
        {
          id: 'call_handling',
          title: 'Call Handling',
          icon: 'Phone',
          items: [
            { label: 'Call Types', value: info.callTypes, type: 'list' },
            { label: 'Primary Goals', value: info.primaryGoals, type: 'list' }
          ].filter(item => item.value && (Array.isArray(item.value) ? item.value.length > 0 : true))
        },
        {
          id: 'brand_voice',
          title: 'Brand Voice & Personality',
          icon: 'Mic',
          items: [
            { label: 'Brand Voice', value: info.brandVoice },
            { label: 'Personality Traits', value: info.personalityTraits, type: 'list' }
          ].filter(item => item.value)
        },
        {
          id: 'key_information',
          title: 'Key Information',
          icon: 'FileText',
          items: [
            { label: 'Key Details', value: info.keyInformation, type: 'list' }
          ].filter(item => item.value && (Array.isArray(item.value) ? item.value.length > 0 : true))
        },
        {
          id: 'special_instructions',
          title: 'Special Instructions',
          icon: 'AlertCircle',
          items: [
            { label: 'Special Handling', value: info.specialInstructions },
            { label: 'Use Case', value: info.useCase },
            { label: 'Custom Capabilities', value: info.customCapabilities, type: 'list' }
          ].filter(item => item.value && (Array.isArray(item.value) ? item.value.length > 0 : true))
        }
      ].filter(section => section.items.length > 0)
    };
  }

  normalizeCampaignData(extractedData) {
    if (!extractedData) return null;
    
    const info = extractedData.extractedInfo || extractedData;
    
    return {
      entityType: 'campaign',
      name: extractedData.suggestedTitle || 'Unnamed Campaign',
      summary: extractedData.summary || '',
      sections: [
        {
          id: 'campaign_purpose',
          title: 'Campaign Purpose',
          icon: 'Target',
          items: [
            { label: 'Main Goal', value: info.campaignPurpose },
            { label: 'Industry', value: info.industry }
          ].filter(item => item.value)
        },
        {
          id: 'target_audience',
          title: 'Target Audience',
          icon: 'Users',
          items: [
            { label: 'Audience Description', value: info.targetAudience }
          ].filter(item => item.value)
        },
        {
          id: 'agent_goals',
          title: 'AI Agent Goals',
          icon: 'CheckCircle',
          items: [
            { label: 'What the AI Should Accomplish', value: info.agentGoals }
          ].filter(item => item.value)
        },
        {
          id: 'talking_points',
          title: 'Key Talking Points',
          icon: 'MessageSquare',
          items: [
            { label: 'Messages to Convey', value: info.talkingPoints, type: 'list' }
          ].filter(item => item.value && (Array.isArray(item.value) ? item.value.length > 0 : true))
        },
        {
          id: 'tone_personality',
          title: 'Tone & Personality',
          icon: 'Mic',
          items: [
            { label: 'Preferred Tone', value: info.tone }
          ].filter(item => item.value)
        },
        {
          id: 'compliance',
          title: 'Compliance Notes',
          icon: 'Shield',
          items: [
            { label: 'Requirements', value: info.complianceNotes }
          ].filter(item => item.value && item.value !== 'None specified')
        }
      ].filter(section => section.items.length > 0)
    };
  }

  async getAgentIntakeSummary(idOrAgentId) {
    try {
      // Try both lookup methods: first by receptionist config ID (primary key), then by agent_id (Ultravox ID)
      // This handles both ReceptionistManager (passes config ID) and ReceptionistManagement (passes agent_id)
      
      // First try: lookup by receptionist_configs primary key (id)
      let { data: config, error: configError } = await supabase
        .from('receptionist_configs')
        .select('intake_session_id')
        .eq('id', idOrAgentId)
        .single();

      // Second try: if first lookup failed, try by agent_id (Ultravox ID)
      if (configError || !config?.intake_session_id) {
        const { data: configByAgentId, error: agentIdError } = await supabase
          .from('receptionist_configs')
          .select('intake_session_id')
          .eq('agent_id', idOrAgentId)
          .single();
        
        if (!agentIdError && configByAgentId?.intake_session_id) {
          config = configByAgentId;
        }
      }

      if (!config?.intake_session_id) {
        return { success: true, data: null, message: 'No intake session linked' };
      }

      const { data: session, error: sessionError } = await supabase
        .from('agent_intake_sessions')
        .select('id, extracted_data, created_at, status, agent_type')
        .eq('id', config.intake_session_id)
        .single();

      if (sessionError || !session?.extracted_data) {
        return { success: true, data: null, message: 'Intake session not found or incomplete' };
      }

      const normalizedData = this.normalizeAgentData(session.extracted_data);
      
      return {
        success: true,
        data: {
          ...normalizedData,
          sessionId: session.id,
          sessionCreatedAt: session.created_at,
          sessionStatus: session.status,
          rawData: session.extracted_data
        }
      };
    } catch (error) {
      console.error('[IntakeSummary] Error fetching agent intake summary:', error);
      return { success: false, error: error.message };
    }
  }

  async getCampaignIntakeSummary(campaignId) {
    try {
      const { data: campaign, error: campaignError } = await supabase
        .from('campaigns')
        .select('intake_session_id')
        .eq('id', campaignId)
        .single();

      if (campaignError || !campaign?.intake_session_id) {
        return { success: true, data: null, message: 'No intake session linked' };
      }

      const { data: session, error: sessionError } = await supabase
        .from('campaign_intake_sessions')
        .select('id, extracted_data, created_at, status')
        .eq('id', campaign.intake_session_id)
        .single();

      if (sessionError || !session?.extracted_data) {
        return { success: true, data: null, message: 'Intake session not found or incomplete' };
      }

      const normalizedData = this.normalizeCampaignData(session.extracted_data);
      
      return {
        success: true,
        data: {
          ...normalizedData,
          sessionId: session.id,
          sessionCreatedAt: session.created_at,
          sessionStatus: session.status,
          rawData: session.extracted_data
        }
      };
    } catch (error) {
      console.error('[IntakeSummary] Error fetching campaign intake summary:', error);
      return { success: false, error: error.message };
    }
  }

  async getIntakeSummaryBySessionId(sessionId, entityType = 'agent') {
    try {
      const tableName = entityType === 'agent' ? 'agent_intake_sessions' : 'campaign_intake_sessions';
      
      const { data: session, error: sessionError } = await supabase
        .from(tableName)
        .select('id, extracted_data, created_at, status, agent_type')
        .eq('id', sessionId)
        .single();

      if (sessionError || !session?.extracted_data) {
        return { success: true, data: null, message: 'Session not found or incomplete' };
      }

      const normalizedData = entityType === 'agent' 
        ? this.normalizeAgentData(session.extracted_data)
        : this.normalizeCampaignData(session.extracted_data);
      
      return {
        success: true,
        data: {
          ...normalizedData,
          sessionId: session.id,
          sessionCreatedAt: session.created_at,
          sessionStatus: session.status,
          rawData: session.extracted_data
        }
      };
    } catch (error) {
      console.error('[IntakeSummary] Error fetching intake summary by session:', error);
      return { success: false, error: error.message };
    }
  }
}

export const intakeSummaryService = new IntakeSummaryService();
export default intakeSummaryService;
