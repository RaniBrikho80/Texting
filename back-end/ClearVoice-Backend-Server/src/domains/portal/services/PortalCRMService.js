import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

export class PortalCRMService {
  /**
   * Create a Supabase client with the user's JWT token
   * This ensures RLS policies are enforced at the database level
   */
  _getSupabaseClient(userToken) {
    return createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_ANON_KEY,
      {
        global: {
          headers: {
            Authorization: `Bearer ${userToken}`
          }
        },
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );
  }

  /**
   * Calculate days since last contact
   */
  _calculateDaysSinceContact(lastContactDate) {
    if (!lastContactDate) return null;
    const today = new Date();
    const contactDate = new Date(lastContactDate);
    const diffTime = today - contactDate;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  }

  /**
   * Add calculated fields to client records
   */
  _enrichClientData(clients) {
    if (!clients) return [];
    const clientArray = Array.isArray(clients) ? clients : [clients];
    return clientArray.map(client => ({
      ...client,
      days_since_contact: this._calculateDaysSinceContact(client.last_contact_date)
    }));
  }
  /**
   * Get all clients for an organization
   */
  async getClients(organizationId, filters = {}, userToken) {
    try {
      logDebug('PortalCRMService', `Getting clients for organization: ${organizationId}`);

      const supabase = this._getSupabaseClient(userToken);

      let query = supabase
        .from('lojiq_clients')
        .select('*')
        .eq('organization_id', organizationId);

      // Apply filters
      if (filters.status) {
        query = query.eq('status', filters.status);
      }
      if (filters.priority) {
        query = query.eq('priority', filters.priority);
      }
      if (filters.action_owner) {
        query = query.eq('action_owner', filters.action_owner);
      }
      if (filters.revenue_status) {
        query = query.eq('revenue_status', filters.revenue_status);
      }

      // Apply search filter (across multiple fields)
      if (filters.search) {
        const searchTerm = `%${filters.search}%`;
        query = query.or(
          `client_name.ilike.${searchTerm},` +
          `contact_person.ilike.${searchTerm},` +
          `email.ilike.${searchTerm},` +
          `current_phase.ilike.${searchTerm},` +
          `next_action_required.ilike.${searchTerm}`
        );
      }

      // Apply sorting
      if (filters.sort_by && filters.sort_order) {
        query = query.order(filters.sort_by, { ascending: filters.sort_order === 'asc' });
      } else {
        // Default sort by client_name ascending
        query = query.order('client_name', { ascending: true });
      }

      const { data, error } = await query;

      if (error) {
        logError('PortalCRMService', `Error fetching clients: ${error.message}`);
        throw error;
      }

      // Add calculated fields
      const enrichedData = this._enrichClientData(data);

      logInfo('PortalCRMService', `Retrieved ${enrichedData?.length || 0} clients`);
      return enrichedData;
    } catch (error) {
      logError('PortalCRMService', `Failed to get clients: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get a single client by ID
   */
  async getClientById(clientId, organizationId, userToken) {
    try {
      logDebug('PortalCRMService', `Getting client ${clientId} for organization: ${organizationId}`);

      const supabase = this._getSupabaseClient(userToken);

      const { data, error } = await supabase
        .from('lojiq_clients')
        .select('*')
        .eq('id', clientId)
        .eq('organization_id', organizationId)
        .single();

      if (error) {
        logError('PortalCRMService', `Error fetching client: ${error.message}`);
        throw error;
      }

      if (!data) {
        throw new Error('Client not found');
      }

      // Add calculated fields
      const enrichedData = this._enrichClientData([data])[0];
      return enrichedData;
    } catch (error) {
      logError('PortalCRMService', `Failed to get client: ${error.message}`);
      throw error;
    }
  }

  /**
   * Create a new client
   */
  async createClient(clientData, organizationId, userToken) {
    try {
      logDebug('PortalCRMService', `Creating client for organization: ${organizationId}`);

      const supabase = this._getSupabaseClient(userToken);

      // Validate required fields
      if (!clientData.client_name) {
        throw new Error('Client name is required');
      }
      if (!clientData.current_phase) {
        throw new Error('Current phase is required');
      }
      if (!clientData.next_action_required) {
        throw new Error('Next action required is required');
      }

      // Generate client_id if not provided
      if (!clientData.client_id) {
        // Get the count of existing clients to generate next ID
        const { count, error: countError } = await supabase
          .from('lojiq_clients')
          .select('*', { count: 'exact', head: true })
          .eq('organization_id', organizationId);

        if (countError) {
          logError('PortalCRMService', `Error counting clients: ${countError.message}`);
          throw countError;
        }

        const nextNumber = (count || 0) + 1;
        clientData.client_id = `C${String(nextNumber).padStart(3, '0')}`;
      }

      const { data, error} = await supabase
        .from('lojiq_clients')
        .insert({
          organization_id: organizationId,
          ...clientData
        })
        .select()
        .single();

      if (error) {
        logError('PortalCRMService', `Error creating client: ${error.message}`);
        throw error;
      }

      logInfo('PortalCRMService', `Created client: ${data.client_name} (${data.client_id})`);
      
      // Add calculated fields
      const enrichedData = this._enrichClientData([data])[0];
      return enrichedData;
    } catch (error) {
      logError('PortalCRMService', `Failed to create client: ${error.message}`);
      throw error;
    }
  }

  /**
   * Update a client
   */
  async updateClient(clientId, updates, organizationId, userToken) {
    try {
      logDebug('PortalCRMService', `Updating client ${clientId} for organization: ${organizationId}`);

      const supabase = this._getSupabaseClient(userToken);

      // Don't allow updating organization_id or id
      delete updates.organization_id;
      delete updates.id;
      delete updates.client_id;
      delete updates.days_since_contact; // This is a computed field
      delete updates.created_at;
      delete updates.updated_at;

      const { data, error } = await supabase
        .from('lojiq_clients')
        .update(updates)
        .eq('id', clientId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        logError('PortalCRMService', `Error updating client: ${error.message}`);
        throw error;
      }

      if (!data) {
        throw new Error('Client not found or access denied');
      }

      logInfo('PortalCRMService', `Updated client: ${data.client_name} (${data.client_id})`);
      
      // Add calculated fields
      const enrichedData = this._enrichClientData([data])[0];
      return enrichedData;
    } catch (error) {
      logError('PortalCRMService', `Failed to update client: ${error.message}`);
      throw error;
    }
  }

  /**
   * Delete a client
   */
  async deleteClient(clientId, organizationId, userToken) {
    try {
      logDebug('PortalCRMService', `Deleting client ${clientId} for organization: ${organizationId}`);

      const supabase = this._getSupabaseClient(userToken);

      const { data, error } = await supabase
        .from('lojiq_clients')
        .delete()
        .eq('id', clientId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        logError('PortalCRMService', `Error deleting client: ${error.message}`);
        throw error;
      }

      if (!data) {
        throw new Error('Client not found or access denied');
      }

      logInfo('PortalCRMService', `Deleted client: ${data.client_name} (${data.client_id})`);
      return data;
    } catch (error) {
      logError('PortalCRMService', `Failed to delete client: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get CRM summary metrics
   */
  async getCRMMetrics(organizationId, userToken) {
    try {
      logDebug('PortalCRMService', `Getting CRM metrics for organization: ${organizationId}`);

      const supabase = this._getSupabaseClient(userToken);

      const { data: clients, error } = await supabase
        .from('lojiq_clients')
        .select('*')
        .eq('organization_id', organizationId);

      if (error) {
        logError('PortalCRMService', `Error fetching clients for metrics: ${error.message}`);
        throw error;
      }

      // Calculate metrics
      const totalClients = clients.filter(c => c.status !== 'Churned').length;
      const totalMRR = clients
        .filter(c => c.revenue_status === 'Paying - Active' && c.mrr)
        .reduce((sum, c) => sum + parseFloat(c.mrr || 0), 0);
      const clientsOnboarding = clients.filter(c => c.status === 'Onboarding').length;
      const clientsTesting = clients.filter(c => c.status === 'Testing').length;
      const highPriorityClients = clients.filter(c => c.priority === 'High').length;
      const clientsOnHold = clients.filter(c => c.status === 'On Hold').length;

      const metrics = {
        total_clients: totalClients,
        total_mrr: totalMRR,
        clients_onboarding: clientsOnboarding,
        clients_testing: clientsTesting,
        high_priority_clients: highPriorityClients,
        clients_on_hold: clientsOnHold,
        total_contract_value: clients
          .filter(c => c.contract_value)
          .reduce((sum, c) => sum + parseFloat(c.contract_value || 0), 0)
      };

      logInfo('PortalCRMService', `Retrieved CRM metrics: ${JSON.stringify(metrics)}`);
      return metrics;
    } catch (error) {
      logError('PortalCRMService', `Failed to get CRM metrics: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get unique values for dropdown filters
   */
  async getFilterOptions(organizationId, userToken) {
    try {
      logDebug('PortalCRMService', `Getting filter options for organization: ${organizationId}`);

      const supabase = this._getSupabaseClient(userToken);

      const { data: clients, error } = await supabase
        .from('lojiq_clients')
        .select('status, priority, action_owner, revenue_status')
        .eq('organization_id', organizationId);

      if (error) {
        logError('PortalCRMService', `Error fetching filter options: ${error.message}`);
        throw error;
      }

      // Extract unique values
      const statuses = [...new Set(clients.map(c => c.status).filter(Boolean))];
      const priorities = [...new Set(clients.map(c => c.priority).filter(Boolean))];
      const actionOwners = [...new Set(clients.map(c => c.action_owner).filter(Boolean))];
      const revenueStatuses = [...new Set(clients.map(c => c.revenue_status).filter(Boolean))];

      return {
        statuses,
        priorities,
        action_owners: actionOwners,
        revenue_statuses: revenueStatuses
      };
    } catch (error) {
      logError('PortalCRMService', `Failed to get filter options: ${error.message}`);
      throw error;
    }
  }
}

export default PortalCRMService;
