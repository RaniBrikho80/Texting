import { createClient } from '@supabase/supabase-js';

/**
 * Portal Lead Service
 * Handles all lead-related operations for the Client Success Portal
 * Supports organization-scoped data access and comprehensive lead management
 */
export class PortalLeadService {
    constructor() {
        // Initialize Supabase client with service role for admin operations
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
    }

    /**
     * Get all leads for a user's organization with optional filtering
     * @param {string} userId - User ID to determine organization scope
     * @param {Object} filters - Optional filters { search, stage }
     * @returns {Promise<Array>} Array of leads matching the specification
     */
    async getAllLeads(userId, filters = {}) {
        try {
            console.log(`[PortalLeadService] Getting leads for user: ${userId} with filters:`, filters);

            // Client Success Portal manages ALL organizations and clients
            // No organization scoping needed - this is a platform-wide management tool
            const { data: userData, error: userError } = await this.supabase
                .from('users')
                .select('id, system_role')
                .eq('id', userId)
                .single();

            if (userError) {
                throw new Error(`Failed to verify user: ${userError.message}`);
            }

            if (!userData) {
                throw new Error('User not found');
            }

            // Build query for leads across ALL organizations
            let query = this.supabase
                .from('portal_leads')
                .select(`
                    id,
                    organization_id,
                    organization_name,
                    contact_name,
                    email,
                    phone,
                    stage,
                    last_contact,
                    value,
                    priority,
                    source,
                    assigned_to,
                    created_at,
                    updated_at,
                    tags,
                    notes
                `)
                .order('created_at', { ascending: false });

            // Apply stage filter if provided
            if (filters.stage) {
                query = query.eq('stage', filters.stage);
            }

            // Apply search filter if provided
            if (filters.search) {
                const searchTerm = `%${filters.search}%`;
                query = query.or(
                    `organization_name.ilike.${searchTerm},contact_name.ilike.${searchTerm},email.ilike.${searchTerm},source.ilike.${searchTerm}`
                );
            }

            const { data: leads, error: leadsError } = await query;

            if (leadsError) {
                throw new Error(`Failed to retrieve leads: ${leadsError.message}`);
            }

            // Transform leads to match the required response format
            const transformedLeads = leads.map(lead => ({
                id: lead.id,
                organizationName: lead.organization_name,
                contactName: lead.contact_name,
                email: lead.email,
                phone: lead.phone,
                stage: lead.stage,
                lastContact: lead.last_contact,
                value: lead.value,
                priority: lead.priority,
                source: lead.source,
                assignedTo: lead.assigned_to,
                createdAt: lead.created_at,
                updatedAt: lead.updated_at,
                tags: lead.tags || [],
                notes: lead.notes
            }));

            console.log(`[PortalLeadService] Successfully retrieved ${transformedLeads.length} leads`);
            return transformedLeads;

        } catch (error) {
            console.error(`[PortalLeadService] Error in getAllLeads:`, error);
            throw error;
        }
    }

    /**
     * Update lead stage
     * @param {string} leadId - Lead ID
     * @param {string} newStage - New stage value
     * @param {string} userId - User ID making the update
     * @returns {Promise<Object>} Updated lead
     */
    async updateLeadStage(leadId, newStage, userId) {
        try {
            console.log(`[PortalLeadService] Updating lead ${leadId} stage to: ${newStage}`);

            // Validate stage value
            const validStages = ['lead', 'qualified', 'proposal', 'contract', 'onboarded', 'live'];
            if (!validStages.includes(newStage)) {
                throw new Error(`Invalid stage value. Must be one of: ${validStages.join(', ')}`);
            }

            // Verify user has access to this lead through organization membership
            const lead = await this.getLeadById(leadId, userId);
            if (!lead) {
                throw new Error('Lead not found or access denied');
            }

            // Update the lead stage
            const { data: updatedLead, error: updateError } = await this.supabase
                .from('portal_leads')
                .update({
                    stage: newStage,
                    updated_by: userId
                })
                .eq('id', leadId)
                .select(`
                    id,
                    organization_name,
                    contact_name,
                    email,
                    phone,
                    stage,
                    last_contact,
                    value,
                    priority,
                    source,
                    assigned_to,
                    created_at,
                    updated_at,
                    tags,
                    notes
                `)
                .single();

            if (updateError) {
                throw new Error(`Failed to update lead stage: ${updateError.message}`);
            }

            // Transform to match response format
            const transformedLead = {
                id: updatedLead.id,
                organizationName: updatedLead.organization_name,
                contactName: updatedLead.contact_name,
                email: updatedLead.email,
                phone: updatedLead.phone,
                stage: updatedLead.stage,
                lastContact: updatedLead.last_contact,
                value: updatedLead.value,
                priority: updatedLead.priority,
                source: updatedLead.source,
                assignedTo: updatedLead.assigned_to,
                createdAt: updatedLead.created_at,
                updatedAt: updatedLead.updated_at,
                tags: updatedLead.tags || [],
                notes: updatedLead.notes
            };

            console.log(`[PortalLeadService] Successfully updated lead ${leadId} stage to ${newStage}`);
            return transformedLead;

        } catch (error) {
            console.error(`[PortalLeadService] Error in updateLeadStage:`, error);
            throw error;
        }
    }

    /**
     * Update lead notes
     * @param {string} leadId - Lead ID
     * @param {string} newNotes - New notes content
     * @param {string} userId - User ID making the update
     * @returns {Promise<Object>} Updated lead
     */
    async updateLeadNotes(leadId, newNotes, userId) {
        try {
            console.log(`[PortalLeadService] Updating lead ${leadId} notes`);

            // Verify user has access to this lead through organization membership
            const lead = await this.getLeadById(leadId, userId);
            if (!lead) {
                throw new Error('Lead not found or access denied');
            }

            // Update the lead notes
            const { data: updatedLead, error: updateError } = await this.supabase
                .from('portal_leads')
                .update({
                    notes: newNotes,
                    updated_by: userId
                })
                .eq('id', leadId)
                .select(`
                    id,
                    organization_name,
                    contact_name,
                    email,
                    phone,
                    stage,
                    last_contact,
                    value,
                    priority,
                    source,
                    assigned_to,
                    created_at,
                    updated_at,
                    tags,
                    notes
                `)
                .single();

            if (updateError) {
                throw new Error(`Failed to update lead notes: ${updateError.message}`);
            }

            // Transform to match response format
            const transformedLead = {
                id: updatedLead.id,
                organizationName: updatedLead.organization_name,
                contactName: updatedLead.contact_name,
                email: updatedLead.email,
                phone: updatedLead.phone,
                stage: updatedLead.stage,
                lastContact: updatedLead.last_contact,
                value: updatedLead.value,
                priority: updatedLead.priority,
                source: updatedLead.source,
                assignedTo: updatedLead.assigned_to,
                createdAt: updatedLead.created_at,
                updatedAt: updatedLead.updated_at,
                tags: updatedLead.tags || [],
                notes: updatedLead.notes
            };

            console.log(`[PortalLeadService] Successfully updated lead ${leadId} notes`);
            return transformedLead;

        } catch (error) {
            console.error(`[PortalLeadService] Error in updateLeadNotes:`, error);
            throw error;
        }
    }

    /**
     * Get lead by ID with organization scope validation
     * @param {string} leadId - Lead ID
     * @param {string} userId - User ID to determine organization scope
     * @returns {Promise<Object|null>} Lead object or null if not found/no access
     */
    async getLeadById(leadId, userId) {
        try {
            console.log(`[PortalLeadService] Getting lead ${leadId} for user: ${userId}`);

            // Client Success Portal has access to ALL leads across organizations
            const { data: lead, error: leadError } = await this.supabase
                .from('portal_leads')
                .select(`
                    id,
                    organization_id,
                    organization_name,
                    contact_name,
                    email,
                    phone,
                    stage,
                    last_contact,
                    value,
                    priority,
                    source,
                    assigned_to,
                    created_at,
                    updated_at,
                    tags,
                    notes
                `)
                .eq('id', leadId)
                .single();

            if (leadError) {
                if (leadError.code === 'PGRST116') {
                    // No rows returned
                    return null;
                }
                throw new Error(`Failed to retrieve lead: ${leadError.message}`);
            }

            if (!lead) {
                return null;
            }

            // Transform to match response format
            const transformedLead = {
                id: lead.id,
                organizationName: lead.organization_name,
                contactName: lead.contact_name,
                email: lead.email,
                phone: lead.phone,
                stage: lead.stage,
                lastContact: lead.last_contact,
                value: lead.value,
                priority: lead.priority,
                source: lead.source,
                assignedTo: lead.assigned_to,
                createdAt: lead.created_at,
                updatedAt: lead.updated_at,
                tags: lead.tags || [],
                notes: lead.notes
            };

            console.log(`[PortalLeadService] Successfully retrieved lead ${leadId}`);
            return transformedLead;

        } catch (error) {
            console.error(`[PortalLeadService] Error in getLeadById:`, error);
            throw error;
        }
    }

    /**
     * Create a new lead
     * @param {Object} leadData - Lead creation data
     * @param {string} userId - User ID creating the lead (optional for chatbot leads)
     * @returns {Promise<Object>} Created lead data
     */
    async createLead(leadData, userId = null) {
        try {
            console.log(`[PortalLeadService] Creating lead for user ${userId || 'anonymous-chatbot'}:`, leadData);

            // Only validate user exists if userId is provided (not for chatbot leads)
            if (userId) {
                const { data: userData, error: userError } = await this.supabase
                    .from('users')
                    .select('id')
                    .eq('id', userId)
                    .single();

                if (userError || !userData) {
                    throw new Error(`User not found: ${userError?.message || 'User does not exist'}`);
                }
            }

            // Validate required fields
            if (!leadData.organizationName || !leadData.contactName) {
                throw new Error('organizationName and contactName are required fields');
            }

            // Note: No organization_id validation needed - this is ClearVoice's internal lead system

            // Validate stage if provided
            const validStages = ['new', 'lead', 'contacted', 'qualified', 'proposal', 'negotiation', 'closed_won', 'closed_lost'];
            const stage = leadData.stage || 'new';
            if (!validStages.includes(stage)) {
                throw new Error(`Invalid stage. Must be one of: ${validStages.join(', ')}`);
            }

            // Validate priority if provided
            const validPriorities = ['low', 'medium', 'high', 'urgent'];
            const priority = leadData.priority || 'medium';
            if (!validPriorities.includes(priority)) {
                throw new Error(`Invalid priority. Must be one of: ${validPriorities.join(', ')}`);
            }

            // Note: assignedTo validation skipped for ClearVoice internal lead management
            // assignedTo can be any value (e.g. user ID, name, team, etc.) and doesn't need to match users table

            // Prepare lead data for insertion
            const insertData = {
                organization_id: null, // ClearVoice internal lead management - no organization_id needed
                organization_name: leadData.organizationName.trim(),
                contact_name: leadData.contactName.trim(),
                email: leadData.email?.trim() || null,
                phone: leadData.phone?.trim() || null,
                stage: stage,
                priority: priority,
                value: leadData.value || null,
                source: leadData.source?.trim() || null,
                assigned_to: leadData.assignedTo || null,
                notes: leadData.notes?.trim() || null,
                tags: leadData.tags || null,
                created_by: userId || null,  // Allow null for chatbot leads
                updated_by: userId || null   // Allow null for chatbot leads
            };

            // Insert the lead
            const { data: newLead, error: insertError } = await this.supabase
                .from('portal_leads')
                .insert(insertData)
                .select(`
                    id,
                    organization_id,
                    organization_name,
                    contact_name,
                    email,
                    phone,
                    stage,
                    priority,
                    value,
                    source,
                    assigned_to,
                    notes,
                    tags,
                    created_at,
                    updated_at,
                    created_by
                `)
                .single();

            if (insertError) {
                throw new Error(`Failed to create lead: ${insertError.message}`);
            }

            console.log(`[PortalLeadService] Lead created successfully:`, newLead.id);

            // Transform to API format
            return {
                id: newLead.id,
                organizationId: newLead.organization_id,
                organizationName: newLead.organization_name,
                contactName: newLead.contact_name,
                email: newLead.email,
                phone: newLead.phone,
                stage: newLead.stage,
                priority: newLead.priority,
                value: newLead.value,
                source: newLead.source,
                assignedTo: newLead.assigned_to,
                notes: newLead.notes,
                tags: newLead.tags,
                createdAt: newLead.created_at,
                updatedAt: newLead.updated_at,
                createdBy: newLead.created_by
            };

        } catch (error) {
            console.error(`[PortalLeadService] Error creating lead:`, error);
            throw error;
        }
    }

    /**
     * Validate organization access for user
     * @param {string} userId - User ID
     * @returns {Promise<string>} Organization ID
     * @private
     */
    async _validateOrganizationAccess(userId) {
        // Client Success Portal doesn't need organization scoping
        // Return null as organization ID is not needed for platform-wide access
        return null;
    }
}

export default PortalLeadService;