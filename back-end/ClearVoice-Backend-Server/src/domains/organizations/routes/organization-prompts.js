// organization-prompts.js - Organization Prompts API endpoints with Receptionist Support
// Supports prompt management for different agent types including receptionist

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { requirePermission } from '../../../shared/middleware/auth.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

const router = express.Router();

// Supabase configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzkzMDU1MjEsImV4cCI6MjA1NDg4MTUyMX0.BupFX99LZwtFu_6ZYXeHj8pFcZStey6rd9zjT81QJGI';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Apply authentication middleware to all routes
router.use(requirePermission('prompts:manage'));

/**
 * GET /organization-prompts
 * List organization prompts with filtering support
 * Query params:
 * - organization_id: Filter by organization
 * - prompt_name: Filter by prompt name (partial match)
 * - prompt_type: Filter by prompt type (inbound, outbound, receptionist)
 * - agent_type: Filter by agent type (receptionist, campaigns, manual_dials, etc.)
 * - is_active: Filter by active status
 */
router.get('/', async (req, res) => {
    try {
        const { organization_id, prompt_name, prompt_type, agent_type, is_active } = req.query;
        
        let query = supabase.from('organization_prompts').select('*');

        // Apply filters
        if (organization_id) {
            if (organization_id.toLowerCase() === 'null' || organization_id.toLowerCase() === 'system') {
                query = query.is('organization_id', null);
            } else {
                query = query.eq('organization_id', organization_id);
            }
        }
        
        if (prompt_name) {
            query = query.ilike('prompt_name', `%${prompt_name}%`);
        }
        
        if (prompt_type) {
            query = query.eq('prompt_type', prompt_type);
        }
        
        if (agent_type !== undefined) {
            if (agent_type.toLowerCase() === 'null' || agent_type === '') {
                query = query.is('agent_type', null);
            } else {
                query = query.eq('agent_type', agent_type);
            }
        }
        
        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        // Order by created_at descending to show newest first
        query = query.order('created_at', { ascending: false });

        const { data, error } = await query;

        if (error) {
            logError('ORG_PROMPTS', 'Error listing organization prompts:', error);
            return res.status(500).json({ error: error.message });
        }

        res.status(200).json(data);
    } catch (err) {
        logError('ORG_PROMPTS', 'Server error listing organization prompts:', err);
        res.status(500).json({ error: 'Failed to list organization prompts.' });
    }
});

/**
 * POST /organization-prompts
 * Create a new organization prompt
 * For receptionist prompts, ensures prompt_type is 'inbound'
 */
router.post('/', async (req, res) => {
    try {
        const { 
            organization_id = null, 
            prompt_name, 
            prompt_content, 
            prompt_type = 'inbound',
            agent_type = null,
            template_variables = {},
            is_active = true
        } = req.body;

        // Validation
        if (!prompt_name || !prompt_content) {
            return res.status(400).json({ error: 'prompt_name and prompt_content are required.' });
        }

        // For receptionist agent type, ensure prompt_type is 'inbound'
        let finalPromptType = prompt_type;
        if (agent_type === 'receptionist') {
            finalPromptType = 'inbound';
        }

        // Validate receptionist prompts contain necessary placeholders
        if (agent_type === 'receptionist') {
            const requiredPlaceholders = ['{{BUSINESS_NAME}}', '{{RECEPTIONIST_NAME}}'];
            const missingPlaceholders = requiredPlaceholders.filter(
                placeholder => !prompt_content.includes(placeholder)
            );
            
            if (missingPlaceholders.length > 0) {
                logWarn('ORG_PROMPTS', `Receptionist prompt missing placeholders: ${missingPlaceholders.join(', ')}`);
                // Note: This is a warning, not an error, to allow flexibility
            }
        }

        const insertData = {
            organization_id: organization_id === 'null' ? null : organization_id,
            prompt_name,
            prompt_content,
            prompt_type: finalPromptType,
            agent_type: agent_type === '' || agent_type === 'null' ? null : agent_type,
            template_variables,
            is_active
        };

        // If creating an active prompt, deactivate existing ones
        if (is_active) {
            const { error: deactivateError } = await supabase
                .from('organization_prompts')
                .update({ is_active: false })
                .eq('organization_id', insertData.organization_id)
                .eq('prompt_type', insertData.prompt_type)
                .is('agent_type', insertData.agent_type);

            if (deactivateError) {
                logError('ORG_PROMPTS', 'Error deactivating old prompts:', deactivateError);
            }
        }

        const { data, error } = await supabase
            .from('organization_prompts')
            .insert([insertData])
            .select();

        if (error) {
            logError('ORG_PROMPTS', 'Error creating organization prompt:', error);
            if (error.code === '23505') {
                return res.status(409).json({ 
                    error: `A prompt with this name and agent_type already exists for the specified organization.`,
                    details: error.details 
                });
            }
            return res.status(500).json({ error: error.message });
        }

        logInfo('ORG_PROMPTS', `Created organization prompt: ${prompt_name} for org ${organization_id}, agent_type: ${agent_type}`);
        res.status(201).json(data[0]);
    } catch (err) {
        logError('ORG_PROMPTS', 'Server error creating organization prompt:', err);
        res.status(500).json({ error: 'Failed to create organization prompt.' });
    }
});

/**
 * GET /organization-prompts/receptionist/active
 * Get the active inbound prompt for receptionist agent type
 */
router.get('/receptionist/active', async (req, res) => {
    try {
        const { organization_id } = req.query;

        if (!organization_id) {
            return res.status(400).json({ error: 'organization_id is required.' });
        }

        // Try to find organization-specific active receptionist prompt
        let { data: prompt, error } = await supabase
            .from('organization_prompts')
            .select('*')
            .eq('organization_id', organization_id)
            .eq('agent_type', 'receptionist')
            .eq('prompt_type', 'inbound')
            .eq('is_active', true)
            .maybeSingle();

        if (error) {
            logError('ORG_PROMPTS', 'Error fetching active receptionist prompt:', error);
            return res.status(500).json({ error: error.message });
        }

        // If no organization-specific prompt, try system default
        if (!prompt) {
            ({ data: prompt, error } = await supabase
                .from('organization_prompts')
                .select('*')
                .is('organization_id', null)
                .eq('agent_type', 'receptionist')
                .eq('prompt_type', 'inbound')
                .eq('is_active', true)
                .maybeSingle());

            if (error) {
                logError('ORG_PROMPTS', 'Error fetching system default receptionist prompt:', error);
                return res.status(500).json({ error: error.message });
            }
        }

        if (!prompt) {
            return res.status(404).json({ 
                error: 'No active receptionist prompt found.',
                message: 'Please create a receptionist prompt for this organization.'
            });
        }

        res.status(200).json(prompt);
    } catch (err) {
        logError('ORG_PROMPTS', 'Server error fetching active receptionist prompt:', err);
        res.status(500).json({ error: 'Failed to fetch active receptionist prompt.' });
    }
});

/**
 * GET /organization-prompts/:promptId
 * Get a specific organization prompt by ID
 */
router.get('/:promptId', async (req, res) => {
    try {
        const { promptId } = req.params;

        if (!promptId) {
            return res.status(400).json({ error: 'Prompt ID is required.' });
        }

        const { data, error } = await supabase
            .from('organization_prompts')
            .select('*')
            .eq('id', promptId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') {
                return res.status(404).json({ error: 'Prompt not found.' });
            }
            logError('ORG_PROMPTS', 'Error fetching organization prompt:', error);
            return res.status(500).json({ error: error.message });
        }

        res.status(200).json(data);
    } catch (err) {
        logError('ORG_PROMPTS', 'Server error fetching organization prompt:', err);
        res.status(500).json({ error: 'Failed to fetch organization prompt.' });
    }
});

/**
 * PUT /organization-prompts/:promptId
 * Update an organization prompt
 */
router.put('/:promptId', async (req, res) => {
    try {
        const { promptId } = req.params;
        const updates = req.body;

        if (!promptId) {
            return res.status(400).json({ error: 'Prompt ID is required.' });
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No update fields provided.' });
        }

        const allowedUpdates = {};
        
        // Handle organization_id update
        if (updates.hasOwnProperty('organization_id')) {
            allowedUpdates.organization_id = updates.organization_id === 'null' || updates.organization_id === null 
                ? null 
                : updates.organization_id;
        }
        
        // Handle other fields
        if (updates.hasOwnProperty('prompt_name')) allowedUpdates.prompt_name = updates.prompt_name;
        if (updates.hasOwnProperty('prompt_content')) allowedUpdates.prompt_content = updates.prompt_content;
        if (updates.hasOwnProperty('template_variables')) allowedUpdates.template_variables = updates.template_variables;
        if (updates.hasOwnProperty('is_active')) allowedUpdates.is_active = updates.is_active;
        
        // Handle prompt_type - ensure receptionist uses 'inbound'
        if (updates.hasOwnProperty('prompt_type')) {
            allowedUpdates.prompt_type = updates.prompt_type;
        }
        
        // Handle agent_type
        if (updates.hasOwnProperty('agent_type')) {
            allowedUpdates.agent_type = (updates.agent_type === '' || updates.agent_type === 'null' || updates.agent_type === null) 
                ? null 
                : updates.agent_type;
                
            // If updating to receptionist, ensure prompt_type is 'inbound'
            if (allowedUpdates.agent_type === 'receptionist') {
                allowedUpdates.prompt_type = 'inbound';
            }
        }

        if (Object.keys(allowedUpdates).length === 0) {
            return res.status(400).json({ error: 'No valid update fields provided.' });
        }

        allowedUpdates.updated_at = new Date();

        // If activating this prompt, deactivate others of the same type
        if (allowedUpdates.is_active === true) {
            // First, get the current prompt to know its organization and type
            const { data: currentPrompt, error: fetchError } = await supabase
                .from('organization_prompts')
                .select('organization_id, prompt_type, agent_type')
                .eq('id', promptId)
                .single();

            if (fetchError) {
                logError('ORG_PROMPTS', 'Error fetching current prompt:', fetchError);
                return res.status(500).json({ error: fetchError.message });
            }

            // Deactivate other prompts
            const org_id = allowedUpdates.organization_id !== undefined ? allowedUpdates.organization_id : currentPrompt.organization_id;
            const p_type = allowedUpdates.prompt_type !== undefined ? allowedUpdates.prompt_type : currentPrompt.prompt_type;
            const a_type = allowedUpdates.agent_type !== undefined ? allowedUpdates.agent_type : currentPrompt.agent_type;

            const { error: deactivateError } = await supabase
                .from('organization_prompts')
                .update({ is_active: false })
                .eq('organization_id', org_id)
                .eq('prompt_type', p_type)
                .is('agent_type', a_type)
                .neq('id', promptId);

            if (deactivateError) {
                logError('ORG_PROMPTS', 'Error deactivating other prompts:', deactivateError);
            }
        }

        const { data, error } = await supabase
            .from('organization_prompts')
            .update(allowedUpdates)
            .eq('id', promptId)
            .select();

        if (error) {
            logError('ORG_PROMPTS', 'Error updating organization prompt:', error);
            if (error.code === '23505') {
                return res.status(409).json({ 
                    error: 'Update failed. A prompt with this configuration already exists.',
                    details: error.details 
                });
            }
            return res.status(500).json({ error: error.message });
        }

        if (!data || data.length === 0) {
            return res.status(404).json({ error: 'Prompt not found or no changes made.' });
        }

        logInfo('ORG_PROMPTS', `Updated organization prompt: ${promptId}`);
        res.status(200).json(data[0]);
    } catch (err) {
        logError('ORG_PROMPTS', 'Server error updating organization prompt:', err);
        res.status(500).json({ error: 'Failed to update organization prompt.' });
    }
});

/**
 * DELETE /organization-prompts/:promptId
 * Delete an organization prompt
 */
router.delete('/:promptId', async (req, res) => {
    try {
        const { promptId } = req.params;

        if (!promptId) {
            return res.status(400).json({ error: 'Prompt ID is required.' });
        }

        const { error, count } = await supabase
            .from('organization_prompts')
            .delete({ count: 'exact' })
            .eq('id', promptId);

        if (error) {
            logError('ORG_PROMPTS', 'Error deleting organization prompt:', error);
            return res.status(500).json({ error: error.message });
        }

        if (count === 0) {
            return res.status(404).json({ error: 'Prompt not found.' });
        }

        logInfo('ORG_PROMPTS', `Deleted organization prompt: ${promptId}`);
        res.status(204).send();
    } catch (err) {
        logError('ORG_PROMPTS', 'Server error deleting organization prompt:', err);
        res.status(500).json({ error: 'Failed to delete organization prompt.' });
    }
});

export default router;