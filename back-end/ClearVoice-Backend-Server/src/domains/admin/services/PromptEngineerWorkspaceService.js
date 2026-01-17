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

class PromptEngineerWorkspaceService {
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
      unreadChats
    ] = await Promise.all([
      this.getPendingConfigCount(organizationId),
      this.getChangeRequestCount(organizationId),
      this.getUnreadChatCount(organizationId)
    ]);

    return {
      pending_configs: pendingConfigs,
      change_requests: changeRequests,
      unread_chats: unreadChats,
      total: pendingConfigs + changeRequests + unreadChats
    };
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
    const { count, error } = await supabase
      .from('campaigns')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('agent_configured', false)
      .not('assigned_prompt_engineer_id', 'is', null);

    if (error) {
      console.error('Error fetching campaign pending count:', error);
      return 0;
    }
    return count || 0;
  }

  async getReceptionistPendingCount(organizationId) {
    const { count, error } = await supabase
      .from('ai_receptionists')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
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
      .from('custom_agents')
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
      .from('prompt_engineer_messages')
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

    const [campaigns, receptionists, customAgents] = await Promise.all([
      type === 'receptionist' || type === 'custom_agent' ? [] : this.getCampaignAgents(organizationId, filters),
      type === 'campaign' || type === 'custom_agent' ? [] : this.getReceptionistAgents(organizationId, filters),
      type === 'campaign' || type === 'receptionist' ? [] : this.getCustomAgents(organizationId, filters)
    ]);

    allAgents.push(...campaigns.map(c => ({ ...c, agent_type: 'campaign' })));
    allAgents.push(...receptionists.map(r => ({ ...r, agent_type: 'receptionist' })));
    allAgents.push(...customAgents.map(a => ({ ...a, agent_type: 'custom_agent' })));

    allAgents.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    if (search) {
      const searchLower = search.toLowerCase();
      return allAgents.filter(agent => 
        agent.name?.toLowerCase().includes(searchLower) ||
        agent.description?.toLowerCase().includes(searchLower)
      );
    }

    return allAgents.slice(offset, offset + limit);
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
        system_prompt,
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
      .from('ai_receptionists')
      .select(`
        id,
        name,
        description,
        status,
        agent_configured,
        configuration_status,
        created_at,
        updated_at,
        system_prompt,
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
      .from('custom_agents')
      .select(`
        id,
        name,
        description,
        status,
        is_configured,
        configuration_status,
        created_at,
        updated_at,
        system_prompt,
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

    return {
      pending_configs: [...campaigns, ...receptionists, ...customAgents],
      change_requests: changeRequests,
      unread_chats: chats
    };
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
      .from('ai_receptionists')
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
      .neq('configuration_status', 'approved')
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching pending receptionists:', error);
      return [];
    }

    return (data || []).map(r => ({ ...r, agent_type: 'receptionist' }));
  }

  async getPendingCustomAgents(organizationId) {
    const { data, error } = await supabase
      .from('custom_agents')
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
      .from('prompt_engineer_messages')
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
}

export default PromptEngineerWorkspaceService;
