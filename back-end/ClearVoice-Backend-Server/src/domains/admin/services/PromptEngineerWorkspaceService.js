import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// SLA Configuration (in hours)
const SLA_THRESHOLDS = {
  HIGH_PRIORITY: 24,      // 24 hours - marked as high priority
  URGENT_PRIORITY: 48,    // 48 hours - marked as urgent
  BREACH: 72,             // 72 hours - SLA breach (overdue)
  CRITICAL_BREACH: 120    // 120 hours (5 days) - critical escalation
};

class PromptEngineerWorkspaceService {
  calculateSLAMetadata(createdAt) {
    const created = new Date(createdAt);
    const now = new Date();
    const ageMs = now.getTime() - created.getTime();
    const ageHours = ageMs / (1000 * 60 * 60);
    const ageDays = Math.floor(ageHours / 24);
    
    // Calculate deadline (based on BREACH threshold)
    const deadlineMs = created.getTime() + (SLA_THRESHOLDS.BREACH * 60 * 60 * 1000);
    const deadline = new Date(deadlineMs);
    const timeRemainingMs = deadlineMs - now.getTime();
    const timeRemainingSeconds = Math.floor(timeRemainingMs / 1000);
    
    // Determine SLA status
    let slaStatus = 'normal';
    let priority = 'normal';
    
    if (ageHours >= SLA_THRESHOLDS.CRITICAL_BREACH) {
      slaStatus = 'critical_breach';
      priority = 'urgent';
    } else if (ageHours >= SLA_THRESHOLDS.BREACH) {
      slaStatus = 'breach';
      priority = 'urgent';
    } else if (ageHours >= SLA_THRESHOLDS.URGENT_PRIORITY) {
      slaStatus = 'urgent';
      priority = 'urgent';
    } else if (ageHours >= SLA_THRESHOLDS.HIGH_PRIORITY) {
      slaStatus = 'high';
      priority = 'high';
    }
    
    return {
      age_hours: Math.round(ageHours * 10) / 10,
      age_days: ageDays,
      sla_deadline_at: deadline.toISOString(),
      sla_status: slaStatus,
      time_remaining_seconds: timeRemainingSeconds,
      is_overdue: timeRemainingSeconds < 0,
      priority
    };
  }

  async getAllOrganizationsWithWorkQueue() {
    const { data: organizations, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, industry, status, logo_url, created_at')
      .eq('status', 'active')
      .order('name');

    if (orgError) {
      console.error('Error fetching organizations:', orgError);
      throw new Error('Failed to fetch organizations');
    }

    const orgsWithCounts = await Promise.all(
      organizations.map(async (org) => {
        const counts = await this.getWorkQueueCounts(org.id);
        return {
          ...org,
          work_queue: counts
        };
      })
    );

    return orgsWithCounts;
  }

  async getWorkQueueCounts(organizationId) {
    const [
      pendingConfigs,
      changeRequests,
      unreadChats,
      slaSummary
    ] = await Promise.all([
      this.getPendingConfigCount(organizationId),
      this.getChangeRequestCount(organizationId),
      this.getUnreadChatCount(organizationId),
      this.getOrganizationSLASummary(organizationId)
    ]);

    return {
      pending_configs: pendingConfigs,
      change_requests: changeRequests,
      unread_chats: unreadChats,
      total: pendingConfigs + changeRequests + unreadChats,
      // SLA summary for organization cards
      ...slaSummary
    };
  }

  // Get SLA summary for organization cards - shows most urgent status
  // Includes: pending configs, change requests, and unread chats
  async getOrganizationSLASummary(organizationId) {
    try {
      // Get oldest pending items from ALL work queue types
      const [campaigns, receptionists, customAgents, changeRequests, unreadChats] = await Promise.all([
        supabase
          .from('campaigns')
          .select('created_at')
          .eq('organization_id', organizationId)
          .eq('agent_configured', false)
          .order('created_at', { ascending: true }),
        supabase
          .from('ai_agents')
          .select('created_at')
          .eq('organization_id', organizationId)
          .eq('agent_role', 'RECEPTIONIST')
          .eq('agent_configured', false)
          .neq('configuration_status', 'approved')
          .order('created_at', { ascending: true }),
        supabase
          .from('ai_agents')
          .select('created_at')
          .eq('organization_id', organizationId)
          .eq('is_configured', false)
          .order('created_at', { ascending: true }),
        supabase
          .from('agent_change_requests')
          .select('created_at')
          .eq('organization_id', organizationId)
          .eq('status', 'pending')
          .order('created_at', { ascending: true }),
        supabase
          .from('prompt_engineering_messages')
          .select('created_at')
          .eq('organization_id', organizationId)
          .eq('is_read', false)
          .eq('sender_type', 'customer')
          .order('created_at', { ascending: true })
      ]);

      // Combine all creation dates from all work queue types
      const allDates = [
        ...(campaigns.data || []).map(c => c.created_at),
        ...(receptionists.data || []).map(r => r.created_at),
        ...(customAgents.data || []).map(a => a.created_at),
        ...(changeRequests.data || []).map(cr => cr.created_at),
        ...(unreadChats.data || []).map(m => m.created_at)
      ];

      if (allDates.length === 0) {
        return {
          most_urgent_status: 'normal',
          overdue_count: 0,
          oldest_age_hours: 0,
          has_urgent: false,
          has_overdue: false
        };
      }

      // Calculate SLA metadata for each item and find most urgent
      let mostUrgentStatus = 'normal';
      let overdueCount = 0;
      let oldestAgeHours = 0;
      const statusPriority = { 'critical_breach': 5, 'breach': 4, 'urgent': 3, 'high': 2, 'normal': 1 };

      for (const createdAt of allDates) {
        const sla = this.calculateSLAMetadata(createdAt);
        
        if (sla.age_hours > oldestAgeHours) {
          oldestAgeHours = sla.age_hours;
        }
        
        if (sla.is_overdue) {
          overdueCount++;
        }
        
        if (statusPriority[sla.sla_status] > statusPriority[mostUrgentStatus]) {
          mostUrgentStatus = sla.sla_status;
        }
      }

      return {
        most_urgent_status: mostUrgentStatus,
        overdue_count: overdueCount,
        oldest_age_hours: Math.round(oldestAgeHours * 10) / 10,
        has_urgent: statusPriority[mostUrgentStatus] >= statusPriority['urgent'],
        has_overdue: overdueCount > 0
      };
    } catch (error) {
      console.error('Error getting SLA summary:', error);
      return {
        most_urgent_status: 'normal',
        overdue_count: 0,
        oldest_age_hours: 0,
        has_urgent: false,
        has_overdue: false
      };
    }
  }

  async getPendingConfigCount(organizationId) {
    const [campaignCount, receptionistCount, customAgentCount] = await Promise.all([
      this.getCampaignPendingCount(organizationId),
      this.getReceptionistPendingCount(organizationId),
      this.getCustomAgentPendingCount(organizationId)
    ]);

    return campaignCount + receptionistCount + customAgentCount;
  }

  async getCampaignPendingCount(organizationId) {
    // New agent factory concept: show ALL unconfigured campaigns, not just assigned ones
    const { count, error } = await supabase
      .from('campaigns')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('agent_configured', false);

    if (error) {
      console.error('Error fetching campaign pending count:', error);
      return 0;
    }
    return count || 0;
  }

  async getReceptionistPendingCount(organizationId) {
    const { count, error } = await supabase
      .from('ai_agents')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('agent_role', 'RECEPTIONIST')
      .eq('agent_configured', false)
      .neq('configuration_status', 'approved');

    if (error) {
      console.error('Error fetching receptionist pending count:', error);
      return 0;
    }
    return count || 0;
  }

  async getCustomAgentPendingCount(organizationId) {
    const { count, error } = await supabase
      .from('ai_agents')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('is_configured', false);

    if (error) {
      console.error('Error fetching custom agent pending count:', error);
      return 0;
    }
    return count || 0;
  }

  async getChangeRequestCount(organizationId) {
    const { count, error } = await supabase
      .from('agent_change_requests')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'pending');

    if (error) {
      console.error('Error fetching change request count:', error);
      return 0;
    }
    return count || 0;
  }

  async getUnreadChatCount(organizationId) {
    const { count, error } = await supabase
      .from('prompt_engineering_messages')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('is_read', false)
      .eq('sender_type', 'customer');

    if (error) {
      console.error('Error fetching unread chat count:', error);
      return 0;
    }
    return count || 0;
  }

  async getOrganizationAgentHistory(organizationId, filters = {}) {
    const { type, status, search, limit = 50, offset = 0 } = filters;
    
    const allAgents = [];

    // Fetch from campaigns, receptionists, and custom agents (saved agents are now in separate Agent Library tab)
    const [campaigns, receptionists, customAgents] = await Promise.all([
      type === 'receptionist' || type === 'custom_agent' ? [] : this.getCampaignAgents(organizationId, filters),
      type === 'campaign' || type === 'custom_agent' ? [] : this.getReceptionistAgents(organizationId, filters),
      type === 'campaign' || type === 'receptionist' ? [] : this.getCustomAgents(organizationId, filters)
    ]);

    const formatAgent = (agent, type) => {
      // Get prompt text from various possible sources
      const promptText = agent.system_prompt || agent.prompt || null;
      const hasPrompt = promptText || agent.prompt_id;
      
      return {
        id: agent.id,
        type,
        name: agent.name,
        status: agent.status,
        configuration_status: agent.configuration_status,
        created_at: agent.created_at,
        updated_at: agent.updated_at || agent.approved_at,
        prompt_preview: promptText ? 
          promptText.substring(0, 200) + (promptText.length > 200 ? '...' : '') : 
          (hasPrompt ? '[Prompt configured]' : null),
        organization_id: organizationId,
        is_saved_agent: agent.is_saved_agent || false,
        has_prompt: !!hasPrompt
      };
    };

    allAgents.push(...campaigns.map(c => formatAgent(c, 'campaign')));
    allAgents.push(...receptionists.map(r => formatAgent(r, 'receptionist')));
    allAgents.push(...customAgents.map(a => formatAgent(a, 'custom_agent')));

    allAgents.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    if (search) {
      const searchLower = search.toLowerCase();
      return allAgents.filter(agent => 
        agent.name?.toLowerCase().includes(searchLower)
      );
    }

    return allAgents.slice(offset, offset + limit);
  }

  // Fetch saved agents from campaign_agent_library for the Agent Library tab
  async getOrganizationAgentLibrary(organizationId) {
    const { data, error } = await supabase
      .from('campaign_agent_library')
      .select(`
        id,
        name,
        description,
        prompt,
        approved_at,
        created_at,
        use_case_tags,
        industry,
        usage_count,
        performance_metrics
      `)
      .eq('organization_id', organizationId)
      .order('approved_at', { ascending: false });

    if (error) {
      console.error('Error fetching agent library:', error);
      return [];
    }

    // Map to expected format for frontend
    return (data || []).map(agent => ({
      id: agent.id,
      name: agent.name,
      description: agent.description,
      industry: agent.industry,
      use_case_tags: agent.use_case_tags,
      usage_count: agent.usage_count || 0,
      created_at: agent.created_at,
      approved_at: agent.approved_at,
      prompt_preview: agent.prompt ? 
        agent.prompt.substring(0, 200) + (agent.prompt.length > 200 ? '...' : '') : null
    }));
  }

  async getCampaignAgents(organizationId, filters = {}) {
    let query = supabase
      .from('campaigns')
      .select(`
        id,
        name,
        description,
        status,
        agent_configured,
        configuration_status,
        created_at,
        updated_at,
        prompt_id,
        assigned_prompt_engineer_id
      `)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (filters.status === 'active') {
      query = query.eq('status', 'active');
    } else if (filters.status === 'archived') {
      query = query.eq('status', 'completed');
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching campaign agents:', error);
      return [];
    }

    return data || [];
  }

  async getReceptionistAgents(organizationId, filters = {}) {
    let query = supabase
      .from('receptionist_configs')
      .select(`
        id,
        name,
        description,
        status,
        agent_configured,
        configuration_status,
        created_at,
        updated_at,
        prompt_id,
        assigned_prompt_engineer_id
      `)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (filters.status === 'active') {
      query = query.eq('status', 'active');
    } else if (filters.status === 'archived') {
      query = query.eq('status', 'disabled');
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching receptionist agents:', error);
      return [];
    }

    return data || [];
  }

  async getCustomAgents(organizationId, filters = {}) {
    let query = supabase
      .from('ai_agents')
      .select(`
        id,
        name,
        description,
        status,
        is_configured,
        configuration_status,
        created_at,
        updated_at,
        prompt_id,
        assigned_prompt_engineer_id
      `)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (filters.status === 'active') {
      query = query.eq('status', 'active');
    } else if (filters.status === 'archived') {
      query = query.eq('status', 'archived');
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching custom agents:', error);
      return [];
    }

    return (data || []).map(agent => ({
      ...agent,
      agent_configured: agent.is_configured
    }));
  }

  async getOrganizationWorkQueue(organizationId) {
    const [campaigns, receptionists, customAgents, changeRequests, chats] = await Promise.all([
      this.getPendingCampaigns(organizationId),
      this.getPendingReceptionists(organizationId),
      this.getPendingCustomAgents(organizationId),
      this.getPendingChangeRequests(organizationId),
      this.getUnreadChats(organizationId)
    ]);

    const allPendingConfigs = [...campaigns, ...receptionists, ...customAgents];
    const pendingConfigIds = new Set(allPendingConfigs.map(item => item.id));
    
    const itemsMap = new Map();
    
    allPendingConfigs.forEach(item => {
      const slaMetadata = this.calculateSLAMetadata(item.created_at);
      const hasChangeRequest = changeRequests.some(cr => cr.agent_id === item.id);
      const hasUnreadChat = chats.some(c => c.agent_id === item.id);

      itemsMap.set(item.id, {
        id: item.id,
        type: item.agent_type,
        name: item.name,
        status: item.status,
        priority: slaMetadata.priority,
        created_at: item.created_at,
        updated_at: item.updated_at,
        has_change_request: hasChangeRequest,
        has_unread_chat: hasUnreadChat,
        intake_session_id: item.intake_session_id,
        // SLA metadata
        age_hours: slaMetadata.age_hours,
        age_days: slaMetadata.age_days,
        sla_deadline_at: slaMetadata.sla_deadline_at,
        sla_status: slaMetadata.sla_status,
        time_remaining_seconds: slaMetadata.time_remaining_seconds,
        is_overdue: slaMetadata.is_overdue
      });
    });

    for (const cr of changeRequests) {
      if (!pendingConfigIds.has(cr.agent_id)) {
        const agentInfo = await this.getAgentBasicInfo(cr.agent_id, cr.agent_type, organizationId);
        if (agentInfo && !itemsMap.has(cr.agent_id)) {
          const slaMetadata = this.calculateSLAMetadata(cr.created_at);
          itemsMap.set(cr.agent_id, {
            id: cr.agent_id,
            type: cr.agent_type,
            name: agentInfo.name,
            status: agentInfo.status,
            priority: slaMetadata.priority === 'normal' ? 'high' : slaMetadata.priority,
            created_at: cr.created_at,
            updated_at: cr.created_at,
            has_change_request: true,
            has_unread_chat: chats.some(c => c.agent_id === cr.agent_id),
            intake_session_id: null,
            age_hours: slaMetadata.age_hours,
            age_days: slaMetadata.age_days,
            sla_deadline_at: slaMetadata.sla_deadline_at,
            sla_status: slaMetadata.sla_status,
            time_remaining_seconds: slaMetadata.time_remaining_seconds,
            is_overdue: slaMetadata.is_overdue
          });
        }
      }
    }

    const chatAgentIds = [...new Set(chats.map(c => c.agent_id))];
    for (const agentId of chatAgentIds) {
      if (!itemsMap.has(agentId)) {
        const chat = chats.find(c => c.agent_id === agentId);
        if (chat) {
          const agentInfo = await this.getAgentBasicInfo(agentId, chat.agent_type, organizationId);
          if (agentInfo) {
            const slaMetadata = this.calculateSLAMetadata(chat.created_at);
            itemsMap.set(agentId, {
              id: agentId,
              type: chat.agent_type,
              name: agentInfo.name,
              status: agentInfo.status,
              priority: slaMetadata.priority,
              created_at: chat.created_at,
              updated_at: chat.created_at,
              has_change_request: false,
              has_unread_chat: true,
              intake_session_id: null,
              age_hours: slaMetadata.age_hours,
              age_days: slaMetadata.age_days,
              sla_deadline_at: slaMetadata.sla_deadline_at,
              sla_status: slaMetadata.sla_status,
              time_remaining_seconds: slaMetadata.time_remaining_seconds,
              is_overdue: slaMetadata.is_overdue
            });
          }
        }
      }
    }

    const items = Array.from(itemsMap.values());
    items.sort((a, b) => {
      const priorityOrder = { urgent: 0, high: 1, normal: 2 };
      if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
        return priorityOrder[a.priority] - priorityOrder[b.priority];
      }
      return new Date(a.created_at) - new Date(b.created_at);
    });

    return { items };
  }

  async getAgentBasicInfo(agentId, agentType, organizationId) {
    let tableName;
    switch (agentType) {
      case 'campaign': tableName = 'campaigns'; break;
      case 'receptionist': tableName = 'ai_receptionists'; break;
      case 'custom_agent': tableName = 'custom_agents'; break;
      default: return null;
    }

    const { data, error } = await supabase
      .from(tableName)
      .select('id, name, status')
      .eq('id', agentId)
      .eq('organization_id', organizationId)
      .single();

    if (error) {
      console.error(`Error fetching ${agentType} info:`, error);
      return null;
    }

    return data;
  }

  async getPendingCampaigns(organizationId) {
    const { data, error } = await supabase
      .from('campaigns')
      .select(`
        id,
        name,
        description,
        status,
        agent_configured,
        configuration_status,
        created_at,
        updated_at,
        assigned_prompt_engineer_id
      `)
      .eq('organization_id', organizationId)
      .eq('agent_configured', false)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching pending campaigns:', error);
      return [];
    }

    return (data || []).map(c => ({ ...c, agent_type: 'campaign' }));
  }

  async getPendingReceptionists(organizationId) {
    const { data, error } = await supabase
      .from('ai_agents')
      .select(`
        agent_id,
        agent_name,
        description,
        status,
        agent_configured,
        configuration_status,
        created_at,
        updated_at,
        assigned_prompt_engineer_id,
        organization_id
      `)
      .eq('organization_id', organizationId)
      .eq('agent_role', 'RECEPTIONIST')
      .eq('agent_configured', false)
      .neq('configuration_status', 'approved')
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching pending receptionists:', error);
      return [];
    }

    return (data || []).map(r => ({ ...r, id: r.agent_id, name: r.agent_name, agent_type: 'receptionist' }));
  }

  async getPendingCustomAgents(organizationId) {
    const { data, error } = await supabase
      .from('ai_agents')
      .select(`
        id,
        name,
        description,
        status,
        is_configured,
        configuration_status,
        created_at,
        updated_at,
        assigned_prompt_engineer_id
      `)
      .eq('organization_id', organizationId)
      .eq('is_configured', false)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching pending custom agents:', error);
      return [];
    }

    return (data || []).map(a => ({ 
      ...a, 
      agent_type: 'custom_agent',
      agent_configured: a.is_configured
    }));
  }

  async getPendingChangeRequests(organizationId) {
    const { data, error } = await supabase
      .from('agent_change_requests')
      .select(`
        id,
        agent_id,
        agent_type,
        request_type,
        message,
        status,
        created_at,
        requester_id
      `)
      .eq('organization_id', organizationId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching pending change requests:', error);
      return [];
    }

    return data || [];
  }

  async getUnreadChats(organizationId) {
    const { data, error } = await supabase
      .from('prompt_engineering_messages')
      .select(`
        id,
        agent_id,
        agent_type,
        message,
        sender_type,
        created_at
      `)
      .eq('organization_id', organizationId)
      .eq('is_read', false)
      .eq('sender_type', 'customer')
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching unread chats:', error);
      return [];
    }

    return data || [];
  }

  async getAgentFullPrompt(agentId, agentType, organizationId) {
    let tableName;
    switch (agentType) {
      case 'campaign': tableName = 'campaigns'; break;
      case 'receptionist': tableName = 'ai_receptionists'; break;
      case 'custom_agent': tableName = 'custom_agents'; break;
      default: return null;
    }

    const { data, error } = await supabase
      .from(tableName)
      .select('system_prompt, organization_id')
      .eq('id', agentId)
      .eq('organization_id', organizationId)
      .single();

    if (error) {
      console.error(`Error fetching ${agentType} prompt:`, error);
      return null;
    }

    if (!data || data.organization_id !== organizationId) {
      console.error(`Unauthorized access attempt: agent ${agentId} does not belong to org ${organizationId}`);
      return null;
    }

    return data?.system_prompt || null;
  }
}

export default PromptEngineerWorkspaceService;
