/**
 * Prompt Management Service
 * Manages organization-scoped prompts in the organization_prompts table
 */

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

class PromptManagementService {
    constructor() {
        this.promptCache = new Map();
        this.cacheExpiry = 600000; // 10 minutes cache
        this._supabase = null; // Lazy initialization
    }

    // Lazy initialize Supabase client
    get supabase() {
        if (!this._supabase) {
            const SUPABASE_URL = process.env.SUPABASE_URL;
            const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
            }
            
            this._supabase = createClient(
                SUPABASE_URL,
                SUPABASE_SERVICE_ROLE_KEY,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        }
        return this._supabase;
    }

    /**
     * Create a new prompt for an organization
     * @param {Object} promptData - Prompt data
     * @param {number} promptData.organization_id - Organization ID
     * @param {string} promptData.prompt_name - Unique prompt name
     * @param {string} promptData.prompt_content - Prompt content
     * @param {string} promptData.prompt_type - Type (inbound/outbound/receptionist)
     * @param {string} promptData.agent_type - Agent type (e.g., 'RECEPTIONIST')
     * @param {Object} promptData.template_variables - Template variables
     * @param {boolean} promptData.is_active - Active status
     * @returns {Object} - Created prompt
     */
    async createPrompt(promptData) {
        try {
            const { organization_id, prompt_name, prompt_content, prompt_type, agent_type, template_variables, is_active = true } = promptData;

            // Validate required fields
            if (!organization_id || !prompt_name || !prompt_content) {
                throw new Error('organization_id, prompt_name, and prompt_content are required');
            }

            // Check if prompt already exists
            const existing = await this.getPrompt(organization_id, prompt_name);
            if (existing) {
                throw new Error(`Prompt ${prompt_name} already exists for organization ${organization_id}`);
            }

            // Create the prompt
            const { data, error } = await this.supabase
                .from('organization_prompts')
                .insert({
                    organization_id,
                    prompt_name,
                    prompt_content,
                    prompt_type,
                    agent_type,
                    template_variables: template_variables || {},
                    is_active,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                })
                .select()
                .single();

            if (error) {
                throw error;
            }

            // Clear cache for this organization
            this.clearOrganizationCache(organization_id);

            logInfo(`Created prompt ${prompt_name} for organization ${organization_id}`);
            return data;
        } catch (error) {
            logError('Error creating prompt:', error);
            throw error;
        }
    }

    /**
     * Update an existing prompt
     * @param {number} organization_id - Organization ID
     * @param {string} prompt_name - Prompt name
     * @param {Object} updates - Fields to update
     * @returns {Object} - Updated prompt
     */
    async updatePrompt(organization_id, prompt_name, updates) {
        try {
            if (!organization_id || !prompt_name) {
                throw new Error('organization_id and prompt_name are required');
            }

            const updateData = {
                ...updates,
                updated_at: new Date().toISOString()
            };

            const { data, error } = await this.supabase
                .from('organization_prompts')
                .update(updateData)
                .eq('organization_id', organization_id)
                .eq('prompt_name', prompt_name)
                .select()
                .single();

            if (error) {
                throw error;
            }

            if (!data) {
                throw new Error(`Prompt ${prompt_name} not found for organization ${organization_id}`);
            }

            // Clear cache for this organization
            this.clearOrganizationCache(organization_id);

            logInfo(`Updated prompt ${prompt_name} for organization ${organization_id}`);
            return data;
        } catch (error) {
            logError('Error updating prompt:', error);
            throw error;
        }
    }

    /**
     * Get a specific prompt by name
     * @param {number} organization_id - Organization ID
     * @param {string} prompt_name - Prompt name
     * @returns {Object|null} - Prompt or null if not found
     */
    async getPrompt(organization_id, prompt_name) {
        try {
            // Check cache first
            const cacheKey = `${organization_id}_${prompt_name}`;
            const cached = this.promptCache.get(cacheKey);
            if (cached && cached.expiry > Date.now()) {
                return cached.prompt;
            }

            const { data, error } = await this.supabase
                .from('organization_prompts')
                .select('*')
                .eq('organization_id', organization_id)
                .eq('prompt_name', prompt_name)
                .single();

            if (error && error.code !== 'PGRST116') { // PGRST116 is "not found"
                throw error;
            }

            // Cache the result (even if null)
            this.promptCache.set(cacheKey, {
                prompt: data,
                expiry: Date.now() + this.cacheExpiry
            });

            return data;
        } catch (error) {
            logError('Error getting prompt:', error);
            return null;
        }
    }

    /**
     * Get the active prompt by name (is_active = true)
     * @param {number} organization_id - Organization ID
     * @param {string} prompt_name - Prompt name
     * @returns {Object|null} - Active prompt or null if not found
     */
    async getActivePrompt(organization_id, prompt_name) {
        try {
            const { data, error } = await this.supabase
                .from('organization_prompts')
                .select('*')
                .eq('organization_id', organization_id)
                .eq('prompt_name', prompt_name)
                .eq('is_active', true)
                .single();

            if (error && error.code !== 'PGRST116') {
                throw error;
            }

            return data;
        } catch (error) {
            logError('Error getting active prompt:', error);
            return null;
        }
    }

    /**
     * List prompts by type for an organization
     * @param {number} organization_id - Organization ID
     * @param {string} prompt_type - Prompt type filter (optional)
     * @param {boolean} activeOnly - Only return active prompts (default: true)
     * @returns {Array} - Array of prompts
     */
    async listPromptsByType(organization_id, prompt_type = null, activeOnly = true) {
        try {
            let query = this.supabase
                .from('organization_prompts')
                .select('*')
                .eq('organization_id', organization_id);

            if (prompt_type) {
                query = query.eq('prompt_type', prompt_type);
            }

            if (activeOnly) {
                query = query.eq('is_active', true);
            }

            query = query.order('created_at', { ascending: false });

            const { data, error } = await query;

            if (error) {
                throw error;
            }

            return data || [];
        } catch (error) {
            logError('Error listing prompts by type:', error);
            return [];
        }
    }

    /**
     * Version a prompt (deactivate current and create new version)
     * @param {number} organization_id - Organization ID
     * @param {string} prompt_name - Prompt name
     * @param {string} new_content - New prompt content
     * @param {Object} metadata - Additional metadata for the new version
     * @returns {Object} - New prompt version
     */
    async versionPrompt(organization_id, prompt_name, new_content, metadata = {}) {
        try {
            // Get current prompt
            const currentPrompt = await this.getActivePrompt(organization_id, prompt_name);
            if (!currentPrompt) {
                throw new Error(`Active prompt ${prompt_name} not found for organization ${organization_id}`);
            }

            // Start a transaction-like operation
            // First, deactivate the current prompt
            await this.updatePrompt(organization_id, prompt_name, { is_active: false });

            // Create new version with a timestamp suffix
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const versionedName = `${prompt_name}_v${timestamp}`;

            // Archive the old version with the versioned name
            await this.createPrompt({
                organization_id,
                prompt_name: versionedName,
                prompt_content: currentPrompt.prompt_content,
                prompt_type: currentPrompt.prompt_type,
                agent_type: currentPrompt.agent_type,
                template_variables: currentPrompt.template_variables,
                is_active: false,
                version_of: prompt_name,
                version_number: (currentPrompt.version_number || 0) + 1
            });

            // Update the original prompt with new content
            const updatedPrompt = await this.updatePrompt(organization_id, prompt_name, {
                prompt_content: new_content,
                is_active: true,
                ...metadata,
                version_number: (currentPrompt.version_number || 0) + 1
            });

            logInfo(`Versioned prompt ${prompt_name} for organization ${organization_id}`);
            return updatedPrompt;
        } catch (error) {
            logError('Error versioning prompt:', error);
            throw error;
        }
    }

    /**
     * Get prompt versions history
     * @param {number} organization_id - Organization ID
     * @param {string} prompt_name - Original prompt name
     * @returns {Array} - Array of prompt versions
     */
    async getPromptVersionHistory(organization_id, prompt_name) {
        try {
            const { data, error } = await this.supabase
                .from('organization_prompts')
                .select('*')
                .eq('organization_id', organization_id)
                .or(`prompt_name.eq.${prompt_name},version_of.eq.${prompt_name}`)
                .order('created_at', { ascending: false });

            if (error) {
                throw error;
            }

            return data || [];
        } catch (error) {
            logError('Error getting prompt version history:', error);
            return [];
        }
    }

    /**
     * Bulk create prompts for an organization
     * @param {number} organization_id - Organization ID
     * @param {Array} prompts - Array of prompt objects
     * @returns {Array} - Created prompts
     */
    async bulkCreatePrompts(organization_id, prompts) {
        try {
            const promptsWithMetadata = prompts.map(prompt => ({
                ...prompt,
                organization_id,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                is_active: prompt.is_active !== undefined ? prompt.is_active : true
            }));

            const { data, error } = await this.supabase
                .from('organization_prompts')
                .insert(promptsWithMetadata)
                .select();

            if (error) {
                throw error;
            }

            // Clear cache for this organization
            this.clearOrganizationCache(organization_id);

            logInfo(`Bulk created ${data.length} prompts for organization ${organization_id}`);
            return data;
        } catch (error) {
            logError('Error bulk creating prompts:', error);
            throw error;
        }
    }

    /**
     * Delete a prompt
     * @param {number} organization_id - Organization ID
     * @param {string} prompt_name - Prompt name
     * @returns {boolean} - Success status
     */
    async deletePrompt(organization_id, prompt_name) {
        try {
            const { error } = await this.supabase
                .from('organization_prompts')
                .delete()
                .eq('organization_id', organization_id)
                .eq('prompt_name', prompt_name);

            if (error) {
                throw error;
            }

            // Clear cache for this organization
            this.clearOrganizationCache(organization_id);

            logInfo(`Deleted prompt ${prompt_name} for organization ${organization_id}`);
            return true;
        } catch (error) {
            logError('Error deleting prompt:', error);
            return false;
        }
    }

    /**
     * Search prompts by content
     * @param {number} organization_id - Organization ID
     * @param {string} searchTerm - Search term
     * @returns {Array} - Matching prompts
     */
    async searchPrompts(organization_id, searchTerm) {
        try {
            const { data, error } = await this.supabase
                .from('organization_prompts')
                .select('*')
                .eq('organization_id', organization_id)
                .ilike('prompt_content', `%${searchTerm}%`)
                .order('updated_at', { ascending: false });

            if (error) {
                throw error;
            }

            return data || [];
        } catch (error) {
            logError('Error searching prompts:', error);
            return [];
        }
    }

    /**
     * Clear cache for a specific organization
     * @param {number} organization_id - Organization ID
     */
    clearOrganizationCache(organization_id) {
        const keysToDelete = [];
        for (const [key, value] of this.promptCache.entries()) {
            if (key.startsWith(`${organization_id}_`)) {
                keysToDelete.push(key);
            }
        }
        keysToDelete.forEach(key => this.promptCache.delete(key));
        logInfo(`Cleared cache for organization ${organization_id}`);
    }

    /**
     * Clear entire cache
     */
    clearCache() {
        this.promptCache.clear();
        logInfo('Prompt cache cleared');
    }
}

// Export singleton instance
const promptManagementService = new PromptManagementService();
export default promptManagementService;