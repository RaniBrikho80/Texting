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

class AdminCampaignService {
  constructor() {
    // Using module-level supabase client
  }

  async getAllCampaigns({ page = 1, limit = 50, status, organizationId, assignedEngineerId } = {}) {
    try {
      let query = supabase
        .from('campaigns')
        .select(`
          *,
          organization:organizations!inner(id, name, industry),
          assigned_engineer:users!campaigns_assigned_prompt_engineer_id_fkey(id, email, full_name)
        `);

      // Apply filters
      if (status) {
        query = query.eq('status', status);
      }
      if (organizationId) {
        query = query.eq('organization_id', organizationId);
      }
      if (assignedEngineerId) {
        query = query.eq('assigned_prompt_engineer_id', assignedEngineerId);
      }

      // Order by created_at descending before pagination
      query = query.order('created_at', { ascending: false });

      // Get count with same filters for accurate pagination
      let countQuery = supabase
        .from('campaigns')
        .select('id, organization:organizations!inner(id)', { count: 'exact', head: true });

      // Apply same filters to count query
      if (status) {
        countQuery = countQuery.eq('status', status);
      }
      if (organizationId) {
        countQuery = countQuery.eq('organization_id', organizationId);
      }
      if (assignedEngineerId) {
        countQuery = countQuery.eq('assigned_prompt_engineer_id', assignedEngineerId);
      }

      const { count: totalCount, error: countError } = await countQuery;
      
      if (countError) {
        console.error('Error fetching campaigns count:', countError);
        throw countError;
      }

      // Add pagination
      const startIndex = (page - 1) * limit;
      query = query.range(startIndex, startIndex + limit - 1);

      const { data, error } = await query;

      if (error) {
        console.error('Error fetching campaigns:', error);
        throw error;
      }

      // Calculate pagination info  
      const totalPages = Math.ceil((totalCount || 0) / limit);
      const hasNextPage = page < totalPages;
      const hasPreviousPage = page > 1;

      return {
        data: data || [],
        pagination: {
          page,
          limit,
          total: totalCount || 0,
          totalPages,
          hasNextPage,
          hasPreviousPage
        }
      };
    } catch (error) {
      console.error('Error in getAllCampaigns:', error);
      throw error;
    }
  }

  async getUnassignedCampaigns() {
    try {
      const { data, error } = await supabase
        .from('campaigns')
        .select(`
          *,
          organization:organizations!inner(id, name, industry)
        `)
        .is('assigned_prompt_engineer_id', null)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching unassigned campaigns:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('Error in getUnassignedCampaigns:', error);
      throw error;
    }
  }

  async assignPromptEngineer(campaignId, promptEngineerId, assignmentNotes, assignedByUserId) {
    try {
      // First verify the prompt engineer exists and has the right role
      const { data: engineer, error: engineerError } = await supabase
        .from('users')
        .select('id, email, full_name, system_role')
        .eq('id', promptEngineerId)
        .in('system_role', ['prompt_engineer', 'master_admin'])
        .single();

      if (engineerError || !engineer) {
        throw new Error('Assignable engineer not found or invalid role');
      }

      // Update the campaign with assignment details
      const { data, error } = await supabase
        .from('campaigns')
        .update({
          assigned_prompt_engineer_id: promptEngineerId,
          assignment_notes: assignmentNotes,
          assigned_at: new Date().toISOString(),
          setup_progress: 'assigned',
          updated_at: new Date().toISOString()
        })
        .eq('id', campaignId)
        .select(`
          *,
          organizations!inner(id, name),
          assigned_engineer:users!campaigns_assigned_prompt_engineer_id_fkey(id, email, full_name)
        `)
        .single();

      if (error) {
        console.error('Error assigning prompt engineer:', error);
        throw error;
      }

      return data;
    } catch (error) {
      console.error('Error in assignPromptEngineer:', error);
      throw error;
    }
  }

  async updateCampaignStatus(campaignId, status, updatedByUserId) {
    try {
      const { data, error } = await supabase
        .from('campaigns')
        .update({
          status,
          updated_at: new Date().toISOString()
        })
        .eq('id', campaignId)
        .select(`
          *,
          organizations!inner(id, name),
          assigned_engineer:users!campaigns_assigned_prompt_engineer_id_fkey(id, email, full_name)
        `)
        .single();

      if (error) {
        console.error('Error updating campaign status:', error);
        throw error;
      }

      return data;
    } catch (error) {
      console.error('Error in updateCampaignStatus:', error);
      throw error;
    }
  }

  async updateCampaignProgress(campaignId, progressUpdates, updatedByUserId) {
    try {
      // First fetch the current campaign state for validation
      const { data: currentCampaign, error: fetchError } = await supabase
        .from('campaigns')
        .select('agent_configured, agent_tested, ready_for_launch, setup_progress')
        .eq('id', campaignId)
        .single();

      if (fetchError) {
        console.error('Error fetching current campaign state:', fetchError);
        throw fetchError;
      }

      // Validate progress order - prevent out-of-order completion
      if (progressUpdates.agent_tested && !currentCampaign.agent_configured && !progressUpdates.agent_configured) {
        throw new Error('Cannot mark agent as tested before it is configured');
      }

      if (progressUpdates.ready_for_launch && (!currentCampaign.agent_tested && !progressUpdates.agent_tested)) {
        throw new Error('Cannot mark campaign as ready for launch before agent is tested');
      }

      if (progressUpdates.ready_for_launch && (!currentCampaign.agent_configured && !progressUpdates.agent_configured)) {
        throw new Error('Cannot mark campaign as ready for launch before agent is configured');
      }

      const updates = {
        updated_at: new Date().toISOString()
      };

      // Add progress field updates
      if (progressUpdates.agent_configured !== undefined) {
        updates.agent_configured = progressUpdates.agent_configured;
        if (progressUpdates.agent_configured) {
          updates.configuration_completed_at = new Date().toISOString();
        }
      }

      if (progressUpdates.agent_tested !== undefined) {
        updates.agent_tested = progressUpdates.agent_tested;
        if (progressUpdates.agent_tested) {
          updates.testing_completed_at = new Date().toISOString();
        }
      }

      if (progressUpdates.ready_for_launch !== undefined) {
        updates.ready_for_launch = progressUpdates.ready_for_launch;
        if (progressUpdates.ready_for_launch) {
          updates.launch_ready_at = new Date().toISOString();
        }
      }

      // Update setup_progress based on all completed steps (current + new updates)
      const finalConfigured = progressUpdates.agent_configured !== undefined ? progressUpdates.agent_configured : currentCampaign.agent_configured;
      const finalTested = progressUpdates.agent_tested !== undefined ? progressUpdates.agent_tested : currentCampaign.agent_tested;
      const finalReadyForLaunch = progressUpdates.ready_for_launch !== undefined ? progressUpdates.ready_for_launch : currentCampaign.ready_for_launch;

      if (finalConfigured && finalTested && finalReadyForLaunch) {
        updates.setup_progress = 'ready';
      } else if (finalTested) {
        updates.setup_progress = 'tested';
      } else if (finalConfigured) {
        updates.setup_progress = 'configured';
      } else {
        updates.setup_progress = 'assigned';
      }

      const { data, error } = await supabase
        .from('campaigns')
        .update(updates)
        .eq('id', campaignId)
        .select(`
          *,
          organizations!inner(id, name),
          assigned_engineer:users!campaigns_assigned_prompt_engineer_id_fkey(id, email, full_name)
        `)
        .single();

      if (error) {
        console.error('Error updating campaign progress:', error);
        throw error;
      }

      return data;
    } catch (error) {
      console.error('Error in updateCampaignProgress:', error);
      throw error;
    }
  }
}

export default AdminCampaignService;