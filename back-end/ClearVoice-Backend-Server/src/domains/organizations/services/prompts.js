// prompts.js - Centralized system prompts for Ultravox AI Agents
// Refactored for multi-tenancy: Prompts are now fetched based on organization_id.

import { createClient } from '@supabase/supabase-js';

// IMPORTANT ASSUMPTION:
// This module assumes the existence of a database table, let's call it 'organization_prompts',
// with at least the following columns:
// - id (Primary Key)
// - organization_id (ForeignKey to organizations table, NULLABLE for default prompts)
// - prompt_name (String, e.g., 'DEFAULT_OUTBOUND_PROMPT', 'SCHEDULED_CALL_PROMPT')
// - prompt_content (Text, the actual prompt template)
// - created_at, updated_at

// Validate required environment variables
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

/**
 * Internal helper that fetches a prompt record with metadata using the fallback chain.
 * 
 * @private
 * @param {string} promptName - The unique name of the prompt
 * @param {string|number|null} organization_id - The organization ID
 * @param {string|null} agent_type - The agent type
 * @returns {Promise<{prompt_content: string, prompt_injections_enabled: boolean}|null>} - The prompt record with metadata or null
 */
async function fetchPromptRecord(promptName, organization_id, agent_type = null) {
  let promptRecord;
  let error;
  let query;

  // 1. Exact match: organization_id = :orgId AND prompt_name = :promptName AND agent_type = :agentType
  if (organization_id && agent_type) {
    query = supabase
      .from('organization_prompts')
      .select('prompt_content, prompt_injections_enabled')
      .eq('organization_id', organization_id)
      .eq('prompt_name', promptName)
      .eq('agent_type', agent_type)
      .maybeSingle();
    ({ data: promptRecord, error } = await query);
    if (error) console.error(`[Prompts] Error fetching org-specific, agent-specific prompt: ${error.message}`);
    if (promptRecord) {
      console.log(`[Prompts] Found org-specific, agent-specific prompt: '${promptName}' for org '${organization_id}', agent_type '${agent_type}'`);
      return promptRecord;
    }
  }

  // 2. Organization default for prompt name (any agent type): organization_id = :orgId AND prompt_name = :promptName AND agent_type IS NULL
  if (organization_id) {
    query = supabase
      .from('organization_prompts')
      .select('prompt_content, prompt_injections_enabled')
      .eq('organization_id', organization_id)
      .eq('prompt_name', promptName)
      .is('agent_type', null)
      .maybeSingle();
    ({ data: promptRecord, error } = await query);
    if (error) console.error(`[Prompts] Error fetching org-specific, null agent_type prompt: ${error.message}`);
    if (promptRecord) {
      console.log(`[Prompts] Found org-specific, null agent_type prompt: '${promptName}' for org '${organization_id}'`);
      return promptRecord;
    }
  }

  // 3. System default for specific agent type: organization_id IS NULL AND prompt_name = :promptName AND agent_type = :agentType
  if (agent_type) {
    query = supabase
      .from('organization_prompts')
      .select('prompt_content, prompt_injections_enabled')
      .is('organization_id', null)
      .eq('prompt_name', promptName)
      .eq('agent_type', agent_type)
      .maybeSingle();
    ({ data: promptRecord, error } = await query);
    if (error) console.error(`[Prompts] Error fetching system-default, agent-specific prompt: ${error.message}`);
    if (promptRecord) {
      console.log(`[Prompts] Found system-default, agent-specific prompt: '${promptName}', agent_type '${agent_type}'`);
      return promptRecord;
    }
  }

  // 4. System default, generic for prompt name (any agent type): organization_id IS NULL AND prompt_name = :promptName AND agent_type IS NULL
  query = supabase
    .from('organization_prompts')
    .select('prompt_content, prompt_injections_enabled')
    .is('organization_id', null)
    .eq('prompt_name', promptName)
    .is('agent_type', null)
    .maybeSingle();
  ({ data: promptRecord, error } = await query);
  if (error) console.error(`[Prompts] Error fetching system-default, null agent_type prompt: ${error.message}`);
  if (promptRecord) {
    console.log(`[Prompts] Found system-default, null agent_type prompt: '${promptName}'`);
    return promptRecord;
  }

  return null;
}

/**
 * Retrieves a prompt for a given organization.
 * Falls back to a system-wide default prompt if an organization-specific one is not found.
 *
 * @param {string} promptName - The unique name of the prompt (e.g., 'DEFAULT_OUTBOUND_PROMPT').
 * @param {string|number|null} organization_id - The ID of the organization. Can be null if fetching a generic prompt not tied to an org initially.
 * @param {string|null} agent_type - The type of agent (e.g., 'SALES_AGENT', 'SUPPORT_AGENT'). Defaults to null.
 * @returns {Promise<string>} - The prompt content.
 * @throws {Error} - If the prompt is not found.
 */
export async function getPrompt(promptName, organization_id, agent_type = null) {
  if (!promptName) {
    throw new Error('Prompt name must be provided.');
  }

  console.log(`[Prompts] Attempting to fetch prompt: '${promptName}', org_id: '${organization_id}', agent_type: '${agent_type}'`);

  const promptRecord = await fetchPromptRecord(promptName, organization_id, agent_type);
  
  if (promptRecord) {
    return promptRecord.prompt_content;
  }

  // If no prompt is found after all checks
  const errorMessage = `[Prompts] CRITICAL: Prompt '${promptName}' not found. Searched for org_id '${organization_id}', agent_type '${agent_type}', and system defaults.`;
  console.error(errorMessage);
  throw new Error(`Prompt '${promptName}' not found. Ensure it is configured in the database.`);
}

/**
 * Retrieves a prompt with metadata (content + prompt_injections_enabled flag) for a given organization.
 * Falls back to a system-wide default prompt if an organization-specific one is not found.
 * 
 * This function preserves the same fallback logic as getPrompt() but returns the full record
 * including the prompt_injections_enabled flag for use in call creation workflows.
 *
 * @param {string} promptName - The unique name of the prompt (e.g., 'DEFAULT_OUTBOUND_PROMPT').
 * @param {string|number|null} organization_id - The ID of the organization.
 * @param {string|null} agent_type - The type of agent (e.g., 'SALES_AGENT', 'SUPPORT_AGENT'). Defaults to null.
 * @returns {Promise<{prompt_content: string, prompt_injections_enabled: boolean}>} - The prompt record with metadata.
 * @throws {Error} - If the prompt is not found.
 */
export async function getPromptWithMetadata(promptName, organization_id, agent_type = null) {
  if (!promptName) {
    throw new Error('Prompt name must be provided.');
  }

  console.log(`[Prompts] Attempting to fetch prompt with metadata: '${promptName}', org_id: '${organization_id}', agent_type: '${agent_type}'`);

  const promptRecord = await fetchPromptRecord(promptName, organization_id, agent_type);
  
  if (promptRecord) {
    // Ensure prompt_injections_enabled has a default value if null/undefined
    return {
      prompt_content: promptRecord.prompt_content,
      prompt_injections_enabled: promptRecord.prompt_injections_enabled ?? true
    };
  }

  // If no prompt is found after all checks
  const errorMessage = `[Prompts] CRITICAL: Prompt '${promptName}' not found. Searched for org_id '${organization_id}', agent_type '${agent_type}', and system defaults.`;
  console.error(errorMessage);
  throw new Error(`Prompt '${promptName}' not found. Ensure it is configured in the database.`);
}

// --- Old hardcoded prompts are removed. ---
// Callers will now need to use `await getPrompt('PROMPT_NAME_HERE', organization_id);`
//
// Example old prompts (for reference of names that need to be in the database):
// DEFAULT_OUTBOUND_PROMPT
// SCHEDULED_CALL_PROMPT
// LOAN_SPECIALIST_INBOUND_PROMPT
// CUSTOMER_SERVICE_INBOUND_PROMPT
// DOC_COLLECTION_PROMPT (if used)

// It is CRITICAL that the 'organization_prompts' table is populated with:
// 1. System-wide default versions of all required prompts (where organization_id is NULL).
// 2. Organization-specific versions of prompts where overrides are needed.

// Example usage (to be implemented in other files):
//
// import { getPrompt } from './prompts.js';
//
// async function someAiAgentLogic(lead, organization_id) {
//   try {
//     const outboundPromptTemplate = await getPrompt('DEFAULT_OUTBOUND_PROMPT', organization_id);
//     // ... then interpolate lead data into outboundPromptTemplate ...
//   } catch (error) {
//     console.error("Failed to get prompt:", error);
//     // Handle error, maybe use a very basic hardcoded fallback if critical
//   }
// }
import express from 'express';
import { requirePermission } from '../../../shared/middleware/auth.js'; // Adjusted path

const masterAdminPromptsRouter = express.Router();

// Supabase client is already initialized at the top of the file

// Apply requirePermission middleware to all routes in this router
masterAdminPromptsRouter.use(requirePermission('prompts:manage'));

// 1. POST / - Create Prompt (relative to where this router is mounted)
masterAdminPromptsRouter.post('/', async (req, res) => {
    const { organization_id = null, prompt_name, prompt_content, agent_type = null } = req.body;

    if (!prompt_name || !prompt_content) {
        return res.status(400).json({ error: 'prompt_name and prompt_content are required.' });
    }

    try {
        const insertData = { organization_id, prompt_name, prompt_content, agent_type };
        // Ensure null is passed if agent_type is explicitly "null" or empty string from body, otherwise use provided value or default null
        if (agent_type === "" || agent_type === "null") {
            insertData.agent_type = null;
        }


        const { data, error } = await supabase
            .from('organization_prompts')
            .insert([insertData])
            .select();

        if (error) {
            console.error('Error creating prompt:', error);
            // Check for unique constraint violation (code 23505 for PostgreSQL)
            if (error.code === '23505') {
                 return res.status(409).json({ error: `A prompt with this name and agent_type (or lack thereof for defaults) already exists for the specified organization (or system). Details: ${error.details}` });
            }
            return res.status(500).json({ error: error.message });
        }

        res.status(201).json(data[0]);
    } catch (err) {
        console.error('Server error creating prompt:', err);
        res.status(500).json({ error: 'Failed to create prompt.' });
    }
});

// 2. GET / - List Prompts
masterAdminPromptsRouter.get('/', async (req, res) => {
    const { organization_id, prompt_name, agent_type } = req.query;
    let query = supabase.from('organization_prompts').select('*');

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
    if (agent_type !== undefined) { // Check if agent_type query param is present
        if (agent_type.toLowerCase() === 'null' || agent_type === '') {
            query = query.is('agent_type', null);
        } else {
            query = query.eq('agent_type', agent_type);
        }
    }


    try {
        const { data, error } = await query;

        if (error) {
            console.error('Error listing prompts:', error);
            return res.status(500).json({ error: error.message });
        }
        res.status(200).json(data);
    } catch (err) {
        console.error('Server error listing prompts:', err);
        res.status(500).json({ error: 'Failed to list prompts.' });
    }
});

// 3. GET /:promptId - Get Specific Prompt
masterAdminPromptsRouter.get('/:promptId', async (req, res) => {
    const { promptId } = req.params;

    if (!promptId) {
        return res.status(400).json({ error: 'Prompt ID is required.' });
    }
    // No need to parse as int, it's a UUID

    try {
        const { data, error } = await supabase
            .from('organization_prompts')
            .select('*')
            .eq('id', promptId) // Use promptId directly as it's a UUID
            .single();

        if (error) {
            if (error.code === 'PGRST116') { // PostgREST error for "Searched for one row, but found 0"
                return res.status(404).json({ error: 'Prompt not found.' });
            }
            console.error('Error fetching prompt:', error);
            return res.status(500).json({ error: error.message });
        }

        if (!data) { // Should be caught by PGRST116, but as a safeguard
             return res.status(404).json({ error: 'Prompt not found.' });
        }

        res.status(200).json(data);
    } catch (err) {
        console.error('Server error fetching prompt:', err);
        res.status(500).json({ error: 'Failed to fetch prompt.' });
    }
});

// 4. PUT /:promptId - Update Prompt
masterAdminPromptsRouter.put('/:promptId', async (req, res) => {
    const { promptId } = req.params;
    const updates = req.body;

    if (!promptId) {
        return res.status(400).json({ error: 'Prompt ID is required.' });
    }
    // No need to parse as int, it's a UUID

    if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No update fields provided.' });
    }

    const allowedUpdates = {};
    if (updates.hasOwnProperty('organization_id')) allowedUpdates.organization_id = updates.organization_id === 'null' || updates.organization_id === null ? null : updates.organization_id;
    if (updates.hasOwnProperty('prompt_name')) allowedUpdates.prompt_name = updates.prompt_name;
    if (updates.hasOwnProperty('prompt_content')) allowedUpdates.prompt_content = updates.prompt_content;
    if (updates.hasOwnProperty('agent_type')) {
        allowedUpdates.agent_type = (updates.agent_type === "" || updates.agent_type === "null" || updates.agent_type === null) ? null : updates.agent_type;
    }
    
    if (Object.keys(allowedUpdates).length === 0) {
        return res.status(400).json({ error: 'No valid update fields provided for organization_prompts.' });
    }
    
    allowedUpdates.updated_at = new Date();

    try {
        const { data, error } = await supabase
            .from('organization_prompts')
            .update(allowedUpdates)
            .eq('id', promptId) // Use promptId directly as it's a UUID
            .select();

        if (error) {
            console.error('Error updating prompt:', error);
            // Check for unique constraint violation (code 23505 for PostgreSQL)
            if (error.code === '23505') {
                 return res.status(409).json({ error: `Update failed. A prompt with the target name and agent_type already exists for the specified organization (or system). Details: ${error.details}` });
            }
            return res.status(500).json({ error: error.message });
        }
        
        if (!data || data.length === 0) {
            return res.status(404).json({ error: 'Prompt not found or no changes made.' });
        }

        res.status(200).json(data[0]);
    } catch (err) {
        console.error('Server error updating prompt:', err);
        res.status(500).json({ error: 'Failed to update prompt.' });
    }
});

// 5. DELETE /:promptId - Delete Prompt
masterAdminPromptsRouter.delete('/:promptId', async (req, res) => {
    const { promptId } = req.params;

    if (!promptId) {
        return res.status(400).json({ error: 'Prompt ID is required.' });
    }
    // No need to parse as int, it's a UUID

    try {
        const { error, count } = await supabase
            .from('organization_prompts')
            .delete({ count: 'exact' })
            .eq('id', promptId); // Use promptId directly as it's a UUID

        if (error) {
            console.error('Error deleting prompt:', error);
            return res.status(500).json({ error: error.message });
        }

        if (count === 0) {
            return res.status(404).json({ error: 'Prompt not found.' });
        }

        res.status(204).send();
    } catch (err) {
        console.error('Server error deleting prompt:', err);
        res.status(500).json({ error: 'Failed to delete prompt.' });
    }
});

// Export the router to be used in index.js
export { masterAdminPromptsRouter };

// Ensure the existing getPrompt function is also exported if it's not already part of a default export
// If getPrompt was the only export, the export style might need adjustment.
// Assuming getPrompt is already correctly exported or will be handled.
// If prompts.js only had `export async function getPrompt...`,
// and now we add `export { masterAdminPromptsRouter }`,
// we might need to explicitly export getPrompt too if it's not a default.
// For now, assuming `export async function getPrompt...` makes it a named export.
// And we are adding another named export `masterAdminPromptsRouter`.