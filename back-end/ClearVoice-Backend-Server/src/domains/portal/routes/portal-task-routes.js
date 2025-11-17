import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { PortalTaskService } from '../services/PortalTaskService.js';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import { requirePortalAccess } from '../middleware/portalAccessMiddleware.js';

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// Initialize portal task service
const portalTaskService = new PortalTaskService();

// Apply authentication and portal access middleware to all routes
router.use(authenticateToken);
router.use(requirePortalAccess);

// Error handling utility function
const handleError = (res, error, message = 'An error occurred') => {
    console.error(`[PortalTaskRoutes] ${message}:`, error);
    
    // Determine status code based on error type
    let statusCode = 500;
    if (error.message.includes('not found') || error.message.includes('Task not found')) {
        statusCode = 404;
    } else if (error.message.includes('required') || 
               error.message.includes('cannot be empty') ||
               error.message.includes('must be one of') ||
               error.message.includes('must be a valid') ||
               error.message.includes('Priority must be') ||
               error.message.includes('Type must be') ||
               error.message.includes('Due date must be')) {
        statusCode = 400;
    } else if (error.message.includes('User not associated') || 
               error.message.includes('access denied') ||
               error.message.includes('permission denied')) {
        statusCode = 403;
    } else if (error.message.includes('Authentication required')) {
        statusCode = 401;
    }
    
    return res.status(statusCode).json({
        success: false,
        error: message,
        message: error.message || error,
        code: error.code || 'UNKNOWN_ERROR'
    });
};

// Validation utilities
const validateTaskCreateData = (data) => {
    const errors = [];

    if (!data.title || !data.title.trim()) {
        errors.push('Title is required and cannot be empty');
    }

    if (!data.dueDate) {
        errors.push('Due date is required');
    } else {
        const dueDate = new Date(data.dueDate);
        if (isNaN(dueDate.getTime())) {
            errors.push('Due date must be a valid ISO 8601 datetime');
        }
    }

    if (!data.priority || !['low', 'medium', 'high'].includes(data.priority)) {
        errors.push('Priority must be one of: low, medium, high');
    }

    if (!data.type || !['call', 'email', 'meeting', 'follow-up', 'other'].includes(data.type)) {
        errors.push('Type must be one of: call, email, meeting, follow-up, other');
    }

    if (data.leadId) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(data.leadId)) {
            errors.push('leadId must be a valid UUID');
        }
    }

    return errors;
};

const validateTaskUpdateData = (data) => {
    const errors = [];

    if (data.title !== undefined && (!data.title || !data.title.trim())) {
        errors.push('Title cannot be empty');
    }

    if (data.dueDate !== undefined) {
        const dueDate = new Date(data.dueDate);
        if (isNaN(dueDate.getTime())) {
            errors.push('Due date must be a valid ISO 8601 datetime');
        }
    }

    if (data.priority !== undefined && !['low', 'medium', 'high'].includes(data.priority)) {
        errors.push('Priority must be one of: low, medium, high');
    }

    if (data.type !== undefined && !['call', 'email', 'meeting', 'follow-up', 'other'].includes(data.type)) {
        errors.push('Type must be one of: call, email, meeting, follow-up, other');
    }

    if (data.completed !== undefined && typeof data.completed !== 'boolean') {
        errors.push('Completed must be a boolean value');
    }

    if (data.leadId !== undefined && data.leadId) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(data.leadId)) {
            errors.push('leadId must be a valid UUID');
        }
    }

    return errors;
};

// ============================================================================
// PORTAL TASK ROUTES - API v1 Specification
// ============================================================================

/**
 * GET /api/v1/portal/tasks
 * Get all tasks with optional query parameter filtering
 * Requires authentication and portal_tasks:read permission
 */
router.get('/tasks', authenticateToken, requirePermission('portal_tasks:read'), async (req, res) => {
    try {
        // Validate authentication
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'User not authenticated'
            });
        }

        const filters = {};
        
        // Optional filters from query parameters
        if (req.query.status) {
            // Validate status value
            const validStatuses = ['all', 'pending', 'completed'];
            if (!validStatuses.includes(req.query.status)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid status parameter',
                    message: `Status must be one of: ${validStatuses.join(', ')}`
                });
            }
            filters.status = req.query.status;
        }
        
        if (req.query.dueDateStart) {
            const startDate = new Date(req.query.dueDateStart);
            if (isNaN(startDate.getTime())) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid dueDateStart parameter',
                    message: 'dueDateStart must be a valid ISO 8601 date'
                });
            }
            filters.dueDateStart = req.query.dueDateStart;
        }
        
        if (req.query.dueDateEnd) {
            const endDate = new Date(req.query.dueDateEnd);
            if (isNaN(endDate.getTime())) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid dueDateEnd parameter',
                    message: 'dueDateEnd must be a valid ISO 8601 date'
                });
            }
            filters.dueDateEnd = req.query.dueDateEnd;
        }
        
        if (req.query.assigneeId) {
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(req.query.assigneeId)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid assigneeId parameter',
                    message: 'assigneeId must be a valid UUID'
                });
            }
            filters.assigneeId = req.query.assigneeId;
        }
        
        if (req.query.leadId) {
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(req.query.leadId)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid leadId parameter',
                    message: 'leadId must be a valid UUID'
                });
            }
            filters.leadId = req.query.leadId;
        }

        const tasks = await portalTaskService.getAllTasks(req.user.id, filters);
        
        res.json({
            success: true,
            data: tasks,
            message: `Found ${tasks.length} tasks`
        });

    } catch (error) {
        return handleError(res, error, 'Failed to get tasks');
    }
});

/**
 * POST /api/v1/portal/tasks
 * Create a new task
 * Requires authentication and portal_tasks:create permission
 */
router.post('/tasks', authenticateToken, requirePermission('portal_tasks:create'), async (req, res) => {
    try {
        // Validate authentication
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'User not authenticated'
            });
        }

        // Validate request body
        const validationErrors = validateTaskCreateData(req.body);
        if (validationErrors.length > 0) {
            return res.status(400).json({
                success: false,
                error: 'Validation failed',
                message: validationErrors.join(', '),
                details: validationErrors
            });
        }

        const newTask = await portalTaskService.createTask(req.body, req.user.id);
        
        res.status(201).json({
            success: true,
            data: newTask,
            message: 'Task created successfully'
        });

    } catch (error) {
        return handleError(res, error, 'Failed to create task');
    }
});

/**
 * PUT /api/v1/portal/tasks/:taskId
 * Update an existing task (partial updates acceptable)
 * Requires authentication and portal_tasks:update permission
 */
router.put('/tasks/:taskId', authenticateToken, requirePermission('portal_tasks:update'), async (req, res) => {
    try {
        // Validate authentication
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'User not authenticated'
            });
        }

        // Validate task ID
        const taskId = req.params.taskId;
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(taskId)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid task ID',
                message: 'Task ID must be a valid UUID'
            });
        }

        // Validate request body for updates
        const validationErrors = validateTaskUpdateData(req.body);
        if (validationErrors.length > 0) {
            return res.status(400).json({
                success: false,
                error: 'Validation failed',
                message: validationErrors.join(', '),
                details: validationErrors
            });
        }

        const updatedTask = await portalTaskService.updateTask(taskId, req.body, req.user.id);
        
        res.json({
            success: true,
            data: updatedTask,
            message: 'Task updated successfully'
        });

    } catch (error) {
        return handleError(res, error, 'Failed to update task');
    }
});

/**
 * GET /api/v1/portal/tasks/:taskId
 * Get a specific task by ID
 * Requires authentication and portal_tasks:read permission
 */
router.get('/tasks/:taskId', authenticateToken, requirePermission('portal_tasks:read'), async (req, res) => {
    try {
        // Validate authentication
        if (!req.user || !req.user.id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required',
                message: 'User not authenticated'
            });
        }

        // Validate task ID
        const taskId = req.params.taskId;
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(taskId)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid task ID',
                message: 'Task ID must be a valid UUID'
            });
        }

        const task = await portalTaskService.getTaskById(taskId, req.user.id);
        
        res.json({
            success: true,
            data: task,
            message: 'Task retrieved successfully'
        });

    } catch (error) {
        return handleError(res, error, 'Failed to get task');
    }
});

export default router;