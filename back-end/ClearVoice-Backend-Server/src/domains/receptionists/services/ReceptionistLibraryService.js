import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

/**
 * Receptionist Library Service
 * Manages reusable receptionist agent configurations
 */
class ReceptionistLibraryService {
    constructor(supabase = null) {
        if (!supabase) {
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
            }
            
            this.supabase = createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } else {
            this.supabase = supabase;
        }
    }

    /**
     * Get all library agents for an organization
     */
    async getLibraryAgents(organizationId, approvedOnly = true) {
        try {
            logInfo('ReceptionistLibraryService', `Getting library agents for org ${organizationId}`);

            let query = this.supabase
                .from('receptionist_agent_library')
                .select(`
                    *,
                    voices(id, name, voice_id, description)
                `)
                .eq('organization_id', organizationId);

            if (approvedOnly) {
                query = query.eq('is_approved', true);
            }

            const { data, error } = await query.order('created_at', { ascending: false });

            if (error) {
                throw new Error(`Failed to get library agents: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            logError('ReceptionistLibraryService', `Error getting library agents: ${error.message}`);
            throw error;
        }
    }

    /**
     * Get single library agent by ID
     */
    async getLibraryAgent(libraryId, organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('receptionist_agent_library')
                .select(`
                    *,
                    voices(id, name, voice_id, description)
                `)
                .eq('id', libraryId)
                .eq('organization_id', organizationId)
                .single();

            if (error) {
                throw new Error(`Failed to get library agent: ${error.message}`);
            }

            return data;
        } catch (error) {
            logError('ReceptionistLibraryService', `Error getting library agent: ${error.message}`);
            throw error;
        }
    }

    /**
     * Create new library agent
     */
    async createLibraryAgent(organizationId, userId, agentData) {
        try {
            logInfo('ReceptionistLibraryService', `Creating library agent for org ${organizationId}`);

            if (!agentData.name || !agentData.prompt) {
                throw new Error('Name and prompt are required');
            }

            const libraryEntry = {
                organization_id: organizationId,
                name: agentData.name,
                description: agentData.description || null,
                prompt: agentData.prompt,
                voice_id: agentData.voice_id || null,
                greeting_variations: agentData.greeting_variations || [],
                transfer_settings: agentData.transfer_settings || {},
                business_hours: agentData.business_hours || {},
                created_by: userId,
                is_approved: false
            };

            const { data, error } = await this.supabase
                .from('receptionist_agent_library')
                .insert(libraryEntry)
                .select(`
                    *,
                    voices(id, name, voice_id, description)
                `)
                .single();

            if (error) {
                throw new Error(`Failed to create library agent: ${error.message}`);
            }

            return data;
        } catch (error) {
            logError('ReceptionistLibraryService', `Error creating library agent: ${error.message}`);
            throw error;
        }
    }

    /**
     * Update library agent
     */
    async updateLibraryAgent(libraryId, organizationId, agentData) {
        try {
            logInfo('ReceptionistLibraryService', `Updating library agent ${libraryId}`);

            const updates = {
                ...agentData,
                updated_at: new Date().toISOString()
            };

            const { data, error } = await this.supabase
                .from('receptionist_agent_library')
                .update(updates)
                .eq('id', libraryId)
                .eq('organization_id', organizationId)
                .select(`
                    *,
                    voices(id, name, voice_id, description)
                `)
                .single();

            if (error) {
                throw new Error(`Failed to update library agent: ${error.message}`);
            }

            return data;
        } catch (error) {
            logError('ReceptionistLibraryService', `Error updating library agent: ${error.message}`);
            throw error;
        }
    }

    /**
     * Delete library agent
     */
    async deleteLibraryAgent(libraryId, organizationId) {
        try {
            logInfo('ReceptionistLibraryService', `Deleting library agent ${libraryId}`);

            // Check if any active receptionists are using this library agent
            const { data: activeAgents, error: checkError } = await this.supabase
                .from('legacy_ai_agents')
                .select('agent_id, agent_name')
                .eq('library_agent_id', libraryId)
                .eq('organization_id', organizationId);

            if (checkError) {
                throw new Error(`Failed to check for active agents: ${checkError.message}`);
            }

            if (activeAgents && activeAgents.length > 0) {
                throw new Error(`Cannot delete library agent - ${activeAgents.length} active receptionist(s) are using this configuration`);
            }

            const { error } = await this.supabase
                .from('receptionist_agent_library')
                .delete()
                .eq('id', libraryId)
                .eq('organization_id', organizationId);

            if (error) {
                throw new Error(`Failed to delete library agent: ${error.message}`);
            }

            return { success: true };
        } catch (error) {
            logError('ReceptionistLibraryService', `Error deleting library agent: ${error.message}`);
            throw error;
        }
    }

    /**
     * Increment usage count when library agent is used
     */
    async incrementUsageCount(libraryId) {
        try {
            const { error } = await this.supabase
                .rpc('increment_library_usage', { library_id: libraryId });

            if (error) {
                // If RPC doesn't exist, do it manually
                const { data: current } = await this.supabase
                    .from('receptionist_agent_library')
                    .select('usage_count')
                    .eq('id', libraryId)
                    .single();

                if (current) {
                    await this.supabase
                        .from('receptionist_agent_library')
                        .update({ usage_count: (current.usage_count || 0) + 1 })
                        .eq('id', libraryId);
                }
            }
        } catch (error) {
            // Non-critical, just log
            logError('ReceptionistLibraryService', `Error incrementing usage count: ${error.message}`);
        }
    }

    /**
     * Approve library agent (for prompt engineers)
     */
    async approveLibraryAgent(libraryId, organizationId, userId, notes = null) {
        try {
            logInfo('ReceptionistLibraryService', `Approving library agent ${libraryId}`);

            const { data, error } = await this.supabase
                .from('receptionist_agent_library')
                .update({
                    is_approved: true,
                    approval_notes: notes,
                    updated_at: new Date().toISOString()
                })
                .eq('id', libraryId)
                .eq('organization_id', organizationId)
                .select(`
                    *,
                    voices(id, name, voice_id, description)
                `)
                .single();

            if (error) {
                throw new Error(`Failed to approve library agent: ${error.message}`);
            }

            return data;
        } catch (error) {
            logError('ReceptionistLibraryService', `Error approving library agent: ${error.message}`);
            throw error;
        }
    }

    /**
     * Search library agents
     */
    async searchLibraryAgents(organizationId, searchTerm) {
        try {
            const { data, error } = await this.supabase
                .from('receptionist_agent_library')
                .select(`
                    *,
                    voices(id, name, voice_id, description)
                `)
                .eq('organization_id', organizationId)
                .eq('is_approved', true)
                .or(`name.ilike.%${searchTerm}%,description.ilike.%${searchTerm}%`)
                .order('usage_count', { ascending: false })
                .limit(10);

            if (error) {
                throw new Error(`Failed to search library agents: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            logError('ReceptionistLibraryService', `Error searching library agents: ${error.message}`);
            throw error;
        }
    }
}

export { ReceptionistLibraryService };
