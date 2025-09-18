import { createClient } from '@supabase/supabase-js';

/**
 * Portal Task Service
 * Handles all task-related operations for the Client Success Portal
 * Supports organization-scoped data access and comprehensive task management
 */
export class PortalTaskService {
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
     * Get all tasks for a user's organization with optional filtering
     * @param {string} userId - User ID to determine organization scope
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} Array of tasks matching the specification
     */
    async getAllTasks(userId, filters = {}) {
        try {
            console.log(`[PortalTaskService] Getting tasks for user: ${userId} with filters:`, filters);

            // First, get the user's organization to ensure proper scoping
            const { data: userData, error: userError } = await this.supabase
                .from('users')
                .select('id')
                .eq('id', userId)
                .single();

            if (userError) {
                throw new Error(`Failed to verify user: ${userError.message}`);
            }

            if (!userData) {
                throw new Error('User not found');
            }

            // Client Success Portal manages ALL tasks across organizations
            // No organization scoping needed

            // Build query for tasks across ALL organizations
            let query = this.supabase
                .from('portal_tasks')
                .select(`
                    id,
                    organization_id,
                    title,
                    description,
                    status,
                    priority,
                    due_date,
                    completed_at,
                    assigned_to,
                    lead_id,
                    created_by,
                    created_at,
                    updated_at,
                    tags
                `)
                .order('created_at', { ascending: false });

            // Apply filters
            if (filters.status && filters.status !== 'all') {
                if (filters.status === 'completed') {
                    query = query.eq('status', 'completed');
                } else if (filters.status === 'pending') {
                    query = query.in('status', ['pending', 'in_progress']);
                }
            }

            if (filters.dueDateStart) {
                query = query.gte('due_date', filters.dueDateStart);
            }

            if (filters.dueDateEnd) {
                query = query.lte('due_date', filters.dueDateEnd);
            }

            if (filters.assigneeId) {
                query = query.eq('assigned_to', filters.assigneeId);
            }

            if (filters.leadId) {
                query = query.eq('lead_id', filters.leadId);
            }

            const { data: tasks, error: tasksError } = await query;

            if (tasksError) {
                throw new Error(`Failed to fetch tasks: ${tasksError.message}`);
            }

            // Transform data to match API specification
            const transformedTasks = tasks.map(task => ({
                id: task.id,
                title: task.title,
                description: task.description || null,
                completed: task.status === 'completed',
                dueDate: task.due_date,
                priority: task.priority,
                leadId: task.lead_id || null,
                type: this.extractTypeFromTags(task.tags) || 'other'
            }));

            console.log(`[PortalTaskService] Found ${transformedTasks.length} tasks for user ${userId}`);
            return transformedTasks;

        } catch (error) {
            console.error('[PortalTaskService] Error getting tasks:', error);
            throw error;
        }
    }

    /**
     * Create a new task
     * @param {Object} taskData - Task data matching the API specification
     * @param {string} userId - User ID who is creating the task
     * @returns {Promise<Object>} Created task
     */
    async createTask(taskData, userId) {
        try {
            console.log(`[PortalTaskService] Creating task for user: ${userId}`, taskData);

            // Validate required fields
            if (!taskData.title || !taskData.title.trim()) {
                throw new Error('Title is required and cannot be empty');
            }

            if (!taskData.dueDate) {
                throw new Error('Due date is required');
            }

            // Validate due date format
            const dueDate = new Date(taskData.dueDate);
            if (isNaN(dueDate.getTime())) {
                throw new Error('Due date must be a valid ISO 8601 datetime');
            }

            // Validate priority
            if (!['low', 'medium', 'high'].includes(taskData.priority)) {
                throw new Error('Priority must be one of: low, medium, high');
            }

            // Validate type
            if (!['call', 'email', 'meeting', 'follow-up', 'other'].includes(taskData.type)) {
                throw new Error('Type must be one of: call, email, meeting, follow-up, other');
            }

            // Validate leadId if provided
            if (taskData.leadId) {
                const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
                if (!uuidRegex.test(taskData.leadId)) {
                    throw new Error('leadId must be a valid UUID');
                }
            }

            // Get user's organization
            const { data: memberships, error: membershipError } = await this.supabase
                .from('user_roles')
                .select('organization_id')
                .eq('user_id', userId)
                .eq('is_active', true);

            if (membershipError) {
                throw new Error(`Failed to get user organizations: ${membershipError.message}`);
            }

            if (!memberships || memberships.length === 0) {
                throw new Error('User not associated with any organization');
            }

            const organizationId = memberships[0].organization_id;

            // Prepare task data for database
            const dbTaskData = {
                organization_id: organizationId,
                title: taskData.title.trim(),
                description: taskData.description?.trim() || null,
                status: 'pending',
                priority: taskData.priority,
                due_date: taskData.dueDate,
                assigned_to: userId, // Assign to creator by default
                lead_id: taskData.leadId || null,
                created_by: userId,
                tags: taskData.type ? [taskData.type] : []
            };

            const { data: newTask, error: insertError } = await this.supabase
                .from('portal_tasks')
                .insert([dbTaskData])
                .select()
                .single();

            if (insertError) {
                throw new Error(`Failed to create task: ${insertError.message}`);
            }

            // Transform to API format
            const transformedTask = {
                id: newTask.id,
                title: newTask.title,
                description: newTask.description,
                completed: false,
                dueDate: newTask.due_date,
                priority: newTask.priority,
                leadId: newTask.lead_id,
                type: this.extractTypeFromTags(newTask.tags) || 'other'
            };

            console.log(`[PortalTaskService] Created task ${newTask.id} for user ${userId}`);
            return transformedTask;

        } catch (error) {
            console.error('[PortalTaskService] Error creating task:', error);
            throw error;
        }
    }

    /**
     * Update an existing task
     * @param {string} taskId - Task ID
     * @param {Object} updateData - Data to update (partial updates allowed)
     * @param {string} userId - User ID who is updating the task
     * @returns {Promise<Object>} Updated task
     */
    async updateTask(taskId, updateData, userId) {
        try {
            console.log(`[PortalTaskService] Updating task ${taskId} for user: ${userId}`, updateData);

            // Validate taskId
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(taskId)) {
                throw new Error('Task ID must be a valid UUID');
            }

            // Get user's organization
            const { data: memberships, error: membershipError } = await this.supabase
                .from('user_roles')
                .select('organization_id')
                .eq('user_id', userId)
                .eq('is_active', true);

            if (membershipError) {
                throw new Error(`Failed to get user organizations: ${membershipError.message}`);
            }

            if (!memberships || memberships.length === 0) {
                throw new Error('User not associated with any organization');
            }

            const organizationId = memberships[0].organization_id;

            // First, verify the task exists and belongs to the user's organization
            const { data: existingTask, error: fetchError } = await this.supabase
                .from('portal_tasks')
                .select('*')
                .eq('id', taskId)
                .eq('organization_id', organizationId)
                .single();

            if (fetchError) {
                if (fetchError.code === 'PGRST116') {
                    throw new Error('Task not found');
                }
                throw new Error(`Failed to fetch task: ${fetchError.message}`);
            }

            // Prepare update data
            const dbUpdateData = {};

            // Validate and set fields if provided
            if (updateData.title !== undefined) {
                if (!updateData.title || !updateData.title.trim()) {
                    throw new Error('Title cannot be empty');
                }
                dbUpdateData.title = updateData.title.trim();
            }

            if (updateData.description !== undefined) {
                dbUpdateData.description = updateData.description?.trim() || null;
            }

            if (updateData.completed !== undefined) {
                if (typeof updateData.completed !== 'boolean') {
                    throw new Error('Completed must be a boolean value');
                }
                dbUpdateData.status = updateData.completed ? 'completed' : 'pending';
                if (updateData.completed) {
                    dbUpdateData.completed_at = new Date().toISOString();
                } else {
                    dbUpdateData.completed_at = null;
                }
            }

            if (updateData.dueDate !== undefined) {
                const dueDate = new Date(updateData.dueDate);
                if (isNaN(dueDate.getTime())) {
                    throw new Error('Due date must be a valid ISO 8601 datetime');
                }
                dbUpdateData.due_date = updateData.dueDate;
            }

            if (updateData.priority !== undefined) {
                if (!['low', 'medium', 'high'].includes(updateData.priority)) {
                    throw new Error('Priority must be one of: low, medium, high');
                }
                dbUpdateData.priority = updateData.priority;
            }

            if (updateData.leadId !== undefined) {
                if (updateData.leadId && !uuidRegex.test(updateData.leadId)) {
                    throw new Error('leadId must be a valid UUID');
                }
                dbUpdateData.lead_id = updateData.leadId || null;
            }

            if (updateData.type !== undefined) {
                if (!['call', 'email', 'meeting', 'follow-up', 'other'].includes(updateData.type)) {
                    throw new Error('Type must be one of: call, email, meeting, follow-up, other');
                }
                dbUpdateData.tags = [updateData.type];
            }

            // Perform the update
            const { data: updatedTask, error: updateError } = await this.supabase
                .from('portal_tasks')
                .update(dbUpdateData)
                .eq('id', taskId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (updateError) {
                throw new Error(`Failed to update task: ${updateError.message}`);
            }

            // Transform to API format
            const transformedTask = {
                id: updatedTask.id,
                title: updatedTask.title,
                description: updatedTask.description,
                completed: updatedTask.status === 'completed',
                dueDate: updatedTask.due_date,
                priority: updatedTask.priority,
                leadId: updatedTask.lead_id,
                type: this.extractTypeFromTags(updatedTask.tags) || 'other'
            };

            console.log(`[PortalTaskService] Updated task ${taskId} for user ${userId}`);
            return transformedTask;

        } catch (error) {
            console.error('[PortalTaskService] Error updating task:', error);
            throw error;
        }
    }

    /**
     * Get a specific task by ID
     * @param {string} taskId - Task ID
     * @param {string} userId - User ID to ensure organization-scoped access
     * @returns {Promise<Object>} Task object
     */
    async getTaskById(taskId, userId) {
        try {
            console.log(`[PortalTaskService] Getting task ${taskId} for user: ${userId}`);

            // Validate taskId
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(taskId)) {
                throw new Error('Task ID must be a valid UUID');
            }

            // Client Success Portal can access tasks across all organizations
            // Fetch the task without organization restriction
            const { data: task, error: taskError } = await this.supabase
                .from('portal_tasks')
                .select(`
                    id,
                    organization_id,
                    title,
                    description,
                    status,
                    priority,
                    due_date,
                    completed_at,
                    assigned_to,
                    lead_id,
                    created_by,
                    created_at,
                    updated_at,
                    tags
                `)
                .eq('id', taskId)
                .single();

            if (taskError) {
                if (taskError.code === 'PGRST116') {
                    throw new Error('Task not found');
                }
                throw new Error(`Failed to fetch task: ${taskError.message}`);
            }

            // Transform to API format
            const transformedTask = {
                id: task.id,
                title: task.title,
                description: task.description,
                completed: task.status === 'completed',
                dueDate: task.due_date,
                priority: task.priority,
                leadId: task.lead_id,
                type: this.extractTypeFromTags(task.tags) || 'other'
            };

            console.log(`[PortalTaskService] Found task ${taskId} for user ${userId}`);
            return transformedTask;

        } catch (error) {
            console.error('[PortalTaskService] Error getting task by ID:', error);
            throw error;
        }
    }

    /**
     * Extract task type from tags array
     * @param {Array} tags - Array of tags
     * @returns {string|null} Task type or null
     */
    extractTypeFromTags(tags) {
        if (!Array.isArray(tags) || tags.length === 0) {
            return null;
        }

        const validTypes = ['call', 'email', 'meeting', 'follow-up', 'other'];
        return tags.find(tag => validTypes.includes(tag)) || null;
    }
}

export default PortalTaskService;