import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

export class PortalCRMService {
  /**
   * Create a Supabase client with the user's JWT token
   * This ensures RLS policies are enforced at the database level
   * RLS will check if user is Lojiq internal staff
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
   * Get all clients (internal Lojiq CRM - not organization scoped)
   */
  async getClients(filters = {}, userToken) {
    try {
      logDebug('PortalCRMService', 'Getting all CRM clients');

      const supabase = this._getSupabaseClient(userToken);

      let query = supabase
        .from('lojiq_clients')
        .select('*');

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

      logInfo('PortalCRMService', `Retrieved ${enrichedData?.length || 0} CRM clients`);
      return enrichedData;
    } catch (error) {
      logError('PortalCRMService', `Failed to get clients: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get a single client by ID
   */
  async getClientById(clientId, userToken) {
    try {
      logDebug('PortalCRMService', `Getting client ${clientId}`);

      const supabase = this._getSupabaseClient(userToken);

      const { data, error } = await supabase
        .from('lojiq_clients')
        .select('*')
        .eq('id', clientId)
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
  async createClient(clientData, userToken) {
    try {
      logDebug('PortalCRMService', `Creating CRM client`);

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
          .select('*', { count: 'exact', head: true });

        if (countError) {
          logError('PortalCRMService', `Error counting clients: ${countError.message}`);
          throw countError;
        }

        const nextNumber = (count || 0) + 1;
        clientData.client_id = `C${String(nextNumber).padStart(3, '0')}`;
      }

      const { data, error} = await supabase
        .from('lojiq_clients')
        .insert(clientData)
        .select()
        .single();

      if (error) {
        logError('PortalCRMService', `Error creating client: ${error.message}`);
        throw error;
      }

      logInfo('PortalCRMService', `Created CRM client: ${data.client_name} (${data.client_id})`);
      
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
  async updateClient(clientId, updates, userToken, userId, userEmail) {
    try {
      logDebug('PortalCRMService', `Updating client ${clientId} by user ${userEmail}`);

      const supabase = this._getSupabaseClient(userToken);

      // Get the current client data before update to track changes
      const { data: oldClient, error: fetchError } = await supabase
        .from('lojiq_clients')
        .select('*')
        .eq('id', clientId)
        .single();

      if (fetchError) {
        logError('PortalCRMService', `Error fetching client for update: ${fetchError.message}`);
        throw fetchError;
      }

      if (!oldClient) {
        throw new Error('Client not found or access denied');
      }

      // Don't allow updating certain fields
      delete updates.id;
      delete updates.client_id;
      delete updates.days_since_contact; // This is a computed field
      delete updates.created_at;
      delete updates.updated_at;

      const { data: updatedClient, error } = await supabase
        .from('lojiq_clients')
        .update(updates)
        .eq('id', clientId)
        .select()
        .single();

      if (error) {
        logError('PortalCRMService', `Error updating client: ${error.message}`);
        throw error;
      }

      if (!updatedClient) {
        throw new Error('Client not found or access denied');
      }

      // Calculate actual changes by comparing old state to new state
      const fieldChanges = this._calculateFieldChanges(oldClient, updatedClient);

      // Only log audit if there were actual changes
      if (Object.keys(fieldChanges).length > 0) {
        await this._logAudit(
          clientId,
          userId,
          userEmail,
          'update',
          fieldChanges,
          userToken
        );
      }

      logInfo('PortalCRMService', `Updated CRM client: ${updatedClient.client_name} (${updatedClient.client_id}) by ${userEmail}`);
      
      // Add calculated fields
      const enrichedData = this._enrichClientData([updatedClient])[0];
      return enrichedData;
    } catch (error) {
      logError('PortalCRMService', `Failed to update client: ${error.message}`);
      throw error;
    }
  }

  /**
   * Calculate which fields actually changed between old and new client states
   * Compares the complete before and after records from database
   */
  _calculateFieldChanges(oldClient, newClient) {
    const changes = {};
    
    // List of fields we want to track in audit log
    const trackedFields = [
      'client_name', 'contact_person', 'email', 'phone', 
      'status', 'priority', 'current_phase', 'revenue_status',
      'next_action_required', 'action_owner', 'due_date', 'last_contact_date',
      'mrr', 'contract_value', 'blockers_issues', 'notes', 'organization_id'
    ];
    
    for (const field of trackedFields) {
      const oldValue = oldClient[field];
      const newValue = newClient[field];
      
      // Only log if the value actually changed
      // Use JSON.stringify for deep comparison of objects/arrays
      if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
        changes[field] = {
          old: oldValue,
          new: newValue
        };
      }
    }
    
    return changes;
  }

  /**
   * Log an audit trail entry
   */
  async _logAudit(clientId, userId, userEmail, actionType, fieldChanges, userToken) {
    try {
      const supabase = this._getSupabaseClient(userToken);

      const auditEntry = {
        client_id: clientId,
        user_id: userId,
        user_email: userEmail,
        action_type: actionType,
        field_changes: fieldChanges
      };

      const { error } = await supabase
        .from('lojiq_client_audit_log')
        .insert(auditEntry);

      if (error) {
        logError('PortalCRMService', `Error logging audit: ${error.message}`);
        // Don't throw - audit logging failure shouldn't block the main operation
      } else {
        logDebug('PortalCRMService', `Audit log created for client ${clientId}, action: ${actionType}`);
      }
    } catch (error) {
      logError('PortalCRMService', `Failed to log audit: ${error.message}`);
      // Don't throw - audit logging failure shouldn't block the main operation
    }
  }

  /**
   * Get audit history for a client
   */
  async getAuditLog(clientId, userToken) {
    try {
      logDebug('PortalCRMService', `Getting audit log for client ${clientId}`);

      const supabase = this._getSupabaseClient(userToken);

      const { data, error } = await supabase
        .from('lojiq_client_audit_log')
        .select('*')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false });

      if (error) {
        logError('PortalCRMService', `Error fetching audit log: ${error.message}`);
        throw error;
      }

      logInfo('PortalCRMService', `Retrieved ${data?.length || 0} audit log entries for client ${clientId}`);
      return data || [];
    } catch (error) {
      logError('PortalCRMService', `Failed to get audit log: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get all organizations (for linking dropdown)
   */
  async getAllOrganizations(userToken, search = null) {
    try {
      logDebug('PortalCRMService', `Getting all organizations (search: ${search || 'none'})`);

      const supabase = this._getSupabaseClient(userToken);

      let query = supabase
        .from('organizations')
        .select('id, organization_name, logo_url, status')
        .eq('status', 'active')
        .order('organization_name', { ascending: true })
        .limit(100);

      if (search) {
        query = query.ilike('organization_name', `%${search}%`);
      }

      const { data, error } = await query;

      if (error) {
        logError('PortalCRMService', `Error fetching organizations: ${error.message}`);
        throw error;
      }

      logInfo('PortalCRMService', `Retrieved ${data?.length || 0} organizations`);
      return data || [];
    } catch (error) {
      logError('PortalCRMService', `Failed to get organizations: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get organization details for a client (with metrics)
   */
  async getOrganizationDetails(organizationId, userToken) {
    try {
      logDebug('PortalCRMService', `Getting organization details for ${organizationId}`);

      const supabase = this._getSupabaseClient(userToken);

      // Get basic organization info
      const { data: orgData, error: orgError } = await supabase
        .from('organizations')
        .select('id, organization_name, logo_url')
        .eq('id', organizationId)
        .single();

      if (orgError) {
        logError('PortalCRMService', `Error fetching organization: ${orgError.message}`);
        throw orgError;
      }

      if (!orgData) {
        throw new Error('Organization not found');
      }

      // Get total calls count
      const { count: totalCalls, error: callsError } = await supabase
        .from('calls')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', organizationId);

      if (callsError) {
        logError('PortalCRMService', `Error counting calls: ${callsError.message}`);
      }

      // Get total campaigns count
      const { count: totalCampaigns, error: campaignsError } = await supabase
        .from('campaigns')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', organizationId);

      if (campaignsError) {
        logError('PortalCRMService', `Error counting campaigns: ${campaignsError.message}`);
      }

      // Get active users count
      const { count: activeUsers, error: usersError } = await supabase
        .from('organization_users')
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .eq('status', 'active');

      if (usersError) {
        logError('PortalCRMService', `Error counting users: ${usersError.message}`);
      }

      const result = {
        ...orgData,
        metrics: {
          total_calls: totalCalls || 0,
          total_campaigns: totalCampaigns || 0,
          active_users: activeUsers || 0
        }
      };

      logInfo('PortalCRMService', `Retrieved organization: ${orgData.organization_name} with metrics`);
      return result;
    } catch (error) {
      logError('PortalCRMService', `Failed to get organization details: ${error.message}`);
      throw error;
    }
  }

  /**
   * Delete a client
   */
  async deleteClient(clientId, userToken) {
    try {
      logDebug('PortalCRMService', `Deleting client ${clientId}`);

      const supabase = this._getSupabaseClient(userToken);

      const { data, error } = await supabase
        .from('lojiq_clients')
        .delete()
        .eq('id', clientId)
        .select()
        .single();

      if (error) {
        logError('PortalCRMService', `Error deleting client: ${error.message}`);
        throw error;
      }

      if (!data) {
        throw new Error('Client not found or access denied');
      }

      logInfo('PortalCRMService', `Deleted CRM client: ${data.client_name} (${data.client_id})`);
      return data;
    } catch (error) {
      logError('PortalCRMService', `Failed to delete client: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get CRM summary metrics
   */
  async getCRMMetrics(userToken) {
    try {
      logDebug('PortalCRMService', `Getting CRM metrics`);

      const supabase = this._getSupabaseClient(userToken);

      const { data: clients, error } = await supabase
        .from('lojiq_clients')
        .select('*');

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
  async getFilterOptions(userToken) {
    try {
      logDebug('PortalCRMService', `Getting filter options`);

      const supabase = this._getSupabaseClient(userToken);

      const { data: clients, error } = await supabase
        .from('lojiq_clients')
        .select('status, priority, action_owner, revenue_status');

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
